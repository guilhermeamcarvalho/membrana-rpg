// Campanha (caso): o que se pode enviar ao criar e ao editar, e o que a API devolve.
import { z } from 'zod';
import type { Papel } from '../permissoes.ts';
import type { TipoDeSistema } from '../sistemas.ts';
import { esquemaNovoConvite } from './convite.ts';
import type { PersonagemEmUso } from './personagem.ts';

const quando = z.iso
  .datetime({ offset: true, error: 'Use uma data e hora válidas.' })
  .transform((s) => new Date(s));

export const MAX_NOME_DO_CASO = 80;
export const MAX_GANCHO = 280;
export const MAX_TIPO_DE_PERSONAGENS = 60;
export const NIVEL_MAXIMO = 10;

export const TONS = {
  'horror-investigativo': 'Horror investigativo',
  suspense: 'Suspense',
  'acao-paranormal': 'Ação paranormal',
} as const;
export type Tom = keyof typeof TONS;

export const FORMATOS = {
  'campanha-curta': 'Campanha curta · 4 a 8 sessões',
  'one-shot': 'One-shot',
  'campanha-longa': 'Campanha longa',
} as const;
export type Formato = keyof typeof FORMATOS;

export const FREQUENCIAS = {
  semanal: 'Semanal',
  quinzenal: 'Quinzenal',
  mensal: 'Mensal',
} as const;
export type Frequencia = keyof typeof FREQUENCIAS;

/** Domingo é 0, como em `Date.getDay()`. */
export const DIAS_DA_SEMANA = [
  'Domingo',
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
] as const;

const chaves = <T extends Record<string, string>>(o: T) =>
  Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];

/** Quando a mesa costuma se reunir. */
export const esquemaAgenda = z.object({
  diaDaSemana: z
    .int({ error: 'Escolha o dia da semana.' })
    .min(0, { error: 'Escolha o dia da semana.' })
    .max(6, { error: 'Escolha o dia da semana.' }),
  horario: z
    .string({ error: 'Escolha o horário.' })
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: 'Use o horário no formato 21:00.' }),
  frequencia: z.enum(chaves(FREQUENCIAS), { error: 'Escolha a frequência.' }),
});
export type Agenda = z.infer<typeof esquemaAgenda>;

/**
 * Os campos de um caso, sem valor padrão. A edição usa estes campos como estão: com padrão,
 * um PATCH só com o nome voltaria as outras opções ao padrão sem ninguém pedir.
 */
const camposDaCampanha = {
  nome: z
    .string()
    .trim()
    .min(1, { error: 'Dê um nome ao caso.' })
    .max(MAX_NOME_DO_CASO, { error: `Use até ${String(MAX_NOME_DO_CASO)} caracteres.` }),
  gancho: z
    .string()
    .trim()
    .max(MAX_GANCHO, { error: `Use até ${String(MAX_GANCHO)} caracteres.` }),
  /** Que personagens o caso pede: texto livre curto, mostrado no dossiê e no convite. */
  tipoDePersonagens: z
    .string()
    .trim()
    .max(MAX_TIPO_DE_PERSONAGENS, {
      error: `Use até ${String(MAX_TIPO_DE_PERSONAGENS)} caracteres.`,
    }),
  sistemaId: z.string().min(1),
  tom: z.enum(chaves(TONS), { error: 'Escolha o tom.' }),
  formato: z.enum(chaves(FORMATOS), { error: 'Escolha o formato.' }),
  nivelInicial: z
    .int({ error: 'Use um número inteiro.' })
    .min(1, { error: 'O nível começa em 1.' })
    .max(NIVEL_MAXIMO, { error: `No máximo nível ${String(NIVEL_MAXIMO)}.` }),
  /** O jogador pode rolar dados de verdade e informar o resultado. */
  dadosFisicos: z.boolean(),
  /** Os jogadores veem as fichas uns dos outros. */
  fichasVisiveis: z.boolean(),
  agenda: esquemaAgenda.nullable(),
  proximaSessao: quando.nullable(),
};

export const esquemaNovaCampanha = z.object({
  ...camposDaCampanha,
  gancho: camposDaCampanha.gancho.optional(),
  tipoDePersonagens: camposDaCampanha.tipoDePersonagens.optional(),
  /** Ordem Paranormal II por padrão. */
  sistemaId: camposDaCampanha.sistemaId.default('sys_op2'),
  tom: camposDaCampanha.tom.default('horror-investigativo'),
  formato: camposDaCampanha.formato.default('campanha-curta'),
  nivelInicial: camposDaCampanha.nivelInicial.default(1),
  dadosFisicos: camposDaCampanha.dadosFisicos.default(true),
  fichasVisiveis: camposDaCampanha.fichasVisiveis.default(false),
  agenda: camposDaCampanha.agenda.optional(),
  proximaSessao: camposDaCampanha.proximaSessao.optional(),
  /** Já cria o primeiro convite, na mesma transação. */
  convite: esquemaNovoConvite.optional(),
});

/** Editar: os mesmos campos, todos opcionais e sem padrão; mais encerrar ou reabrir o caso. */
export const esquemaEdicaoDeCampanha = z
  .object({ ...camposDaCampanha, encerrado: z.boolean() })
  .partial()
  .refine((d) => Object.keys(d).length > 0, { error: 'Nada para mudar.' });

/** DELETE /campanhas/:id: o nome do caso, digitado para confirmar. O servidor confere. */
export const esquemaExclusaoDeCampanha = z
  .object({ nome: z.string({ error: 'Digite o nome do caso para confirmar.' }).max(200) })
  .strict();
export type ExclusaoDeCampanha = z.input<typeof esquemaExclusaoDeCampanha>;

/** O nome digitado confere com o do caso (sem diferença de espaços nas pontas). */
export const confirmaExclusao = (digitado: string, nomeDoCaso: string) =>
  digitado.trim() === nomeDoCaso.trim();

export type NovaCampanha = z.input<typeof esquemaNovaCampanha>;
export type EdicaoDeCampanha = z.input<typeof esquemaEdicaoDeCampanha>;

/** Em curso até o mestre encerrar. */
export type SituacaoDoCaso = 'em-curso' | 'encerrado';

/** Um caso na lista de casos de quem pediu. */
export interface CampanhaNaLista {
  id: string;
  numero: number | null;
  nome: string;
  gancho: string | null;
  /** Nome do arquivo da capa (servido em /api/arquivos); nulo usa a capa padrão. */
  capa: string | null;
  tipoDePersonagens: string | null;
  papel: Papel;
  sistema: { id: string; nome: string; tipo: TipoDeSistema };
  /** Quem mestra. Nulo só se o mestre apagou a conta. */
  mestre: { id: string; nome: string } | null;
  situacao: SituacaoDoCaso;
  agenda: Agenda | null;
  proximaSessao: string | null;
  contagens: {
    jogadores: number;
    /** Sessões que o mestre já começou na mesa (4.05). */
    sessoes: number;
    /** Pistas diferentes apresentadas ao grupo. */
    pistas: number;
    /** Pessoas na mesa agora (o mestre conta). */
    online: number;
  };
  /** A mesa ao vivo está aberta (o mestre está conectado) desde quando, em ISO; ou nulo. */
  mesaAbertaDesde: string | null;
}

export interface Membro {
  id: string;
  nome: string;
  papel: Papel;
}

/** Um caso aberto. `convites` só vem para o mestre. */
/** Quem a pessoa aprende a ser no caso de treino. Por enquanto, só o mestre (o jogador vem depois). */
export const PAPEIS_DO_TREINO = ['mestre'] as const;
export type PapelDoTreino = (typeof PAPEIS_DO_TREINO)[number] | 'jogador';
export const esquemaNovoTreino = z.object({ papel: z.enum(PAPEIS_DO_TREINO) }).strict();

export interface CampanhaDetalhe extends CampanhaNaLista {
  tom: Tom;
  formato: Formato;
  nivelInicial: number;
  dadosFisicos: boolean;
  fichasVisiveis: boolean;
  membros: Membro[];
  /**
   * O personagem de quem pediu neste caso. Mesa, celular e ficha leem daqui (o caso vem da URL),
   * nunca de um "personagem em uso" guardado no navegador.
   */
  meuPersonagem: PersonagemEmUso | null;
  convites?: ConviteDoMestre[];
  /** Caso de treino do tutorial: a mesa mostra as tarefas do treino. Nulo num caso de verdade. */
  treino?: PapelDoTreino | null;
}

/** Como o mestre vê um convite: com quem entrou por ele. */
export interface ConviteDoMestre {
  codigo: string;
  vagas: number;
  usados: number;
  expiraEm: string;
  expirado: boolean;
  entraram: { id: string; nome: string; entrouEm: string | null }[];
}
