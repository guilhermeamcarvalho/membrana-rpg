// Preferências do Perfil (4.18, RF-82): ficam na conta (users.preferencias) e valem em todo
// aparelho onde a pessoa entrar. O que estiver faltando ou estragado no banco volta ao padrão.
import { z } from 'zod';

export interface Preferencias {
  /** Fuso da agenda e dos horários; nulo usa o do aparelho. */
  fuso: string | null;
  /** Modo de dados dos personagens novos (cada ficha pode mudar depois). */
  modoDados: 'virtual' | 'fisico';
  /** Os dados giram antes de mostrar o resultado. Desliga sozinho com "menos movimento". */
  animacaoDosDados: boolean;
  /** No celular, a Central abre direto na mesa quando o mestre está nela. */
  abrirNaMesa: boolean;
  /** Volume da trilha só para esta pessoa, de 0 a 1 (multiplica o do mestre). */
  volumeDaTrilha: number;
  /** Som curto ao rolar dados e nos avisos. */
  som: boolean;
  /** Os outros jogadores do caso podem ver minhas fichas (se o mestre deixar). O mestre sempre vê. */
  fichasVisiveis: boolean;
  /** Cores da interface: o escuro de sempre ou o claro "papel". O mapa e os documentos não mudam. */
  tema: Tema;
  /** Cor e acabamento dos dados na mesa, na ficha e nas rolagens. */
  estiloDados: EstiloDeDados;
  /** Usa dados 3D com física quando a animação dos dados estiver ativa e houver WebGL. */
  dados3d: boolean;
  /** Quais rolagens 3D aparecem ao vivo na mesa: as de todos os jogadores ou só as próprias. */
  verDadosDosOutros: VisibilidadeDados3d;
  /** Como o modal de rolagem exibe os dados 3D: sobre o mapa ou na bandeja embutida. */
  rolagemNoModal3d: ModoModalDados3d;
  /** Exibe o cartão breve de transição com o título do local ao trocar de cena (#231). */
  transicaoDeCena: boolean;
}

export const TEMAS = ['escuro', 'papel'] as const;
export type Tema = (typeof TEMAS)[number];

export const ESTILOS_DE_DADOS = ['classico', 'osso', 'obsidiana', 'membrana'] as const;
export type EstiloDeDados = (typeof ESTILOS_DE_DADOS)[number];

export const VISIBILIDADES_DADOS_3D = ['todos', 'meus'] as const;
export type VisibilidadeDados3d = (typeof VISIBILIDADES_DADOS_3D)[number];

export const MODOS_MODAL_DADOS_3D = ['mapa', 'bandeja'] as const;
export type ModoModalDados3d = (typeof MODOS_MODAL_DADOS_3D)[number];

export const PREFERENCIAS_PADRAO: Preferencias = {
  fuso: null,
  modoDados: 'virtual',
  animacaoDosDados: true,
  abrirNaMesa: true,
  volumeDaTrilha: 1,
  som: false,
  fichasVisiveis: true,
  tema: 'escuro',
  estiloDados: 'classico',
  dados3d: true,
  verDadosDosOutros: 'todos',
  rolagemNoModal3d: 'mapa',
  transicaoDeCena: true,
};

/** Um fuso que o navegador e o Node conhecem ("America/Sao_Paulo"). */
export function fusoValido(fuso: string): boolean {
  try {
    new Intl.DateTimeFormat('pt-BR', { timeZone: fuso });
    return true;
  } catch {
    return false;
  }
}

const campos = {
  fuso: z.string().max(64).refine(fusoValido, { error: 'Fuso horário desconhecido.' }).nullable(),
  modoDados: z.enum(['virtual', 'fisico']),
  animacaoDosDados: z.boolean(),
  abrirNaMesa: z.boolean(),
  volumeDaTrilha: z.number().min(0).max(1),
  som: z.boolean(),
  fichasVisiveis: z.boolean(),
  tema: z.enum(TEMAS),
  estiloDados: z.enum(ESTILOS_DE_DADOS),
  dados3d: z.boolean(),
  verDadosDosOutros: z.enum(VISIBILIDADES_DADOS_3D),
  rolagemNoModal3d: z.enum(MODOS_MODAL_DADOS_3D),
  transicaoDeCena: z.boolean(),
};

/** Para gravar: só os campos que mudaram. */
export const esquemaPreferencias = z.object(campos).partial().strict();

/** Para ler do banco: campo a campo, o que não servir volta ao padrão. */
export function lerPreferencias(bruto: unknown): Preferencias {
  const lido: Record<string, unknown> =
    bruto && typeof bruto === 'object' ? (bruto as Record<string, unknown>) : {};
  const saida: Record<string, unknown> = { ...PREFERENCIAS_PADRAO };
  for (const [chave, esquema] of Object.entries(campos)) {
    const r = (esquema as z.ZodType).safeParse(lido[chave]);
    if (r.success && lido[chave] !== undefined) saida[chave] = r.data;
  }
  return saida as unknown as Preferencias;
}

/** PATCH /api/perfil: nome, e-mail e preferências; tudo opcional. */
export const esquemaEdicaoDoPerfil = z
  .object({
    nome: z
      .string()
      .trim()
      .min(1, { error: 'Diga como você quer aparecer na mesa.' })
      .max(60, { error: 'Use até 60 caracteres.' }),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(z.email({ error: 'Digite um e-mail válido, como nome@exemplo.com.' })),
    preferencias: esquemaPreferencias,
  })
  .partial()
  .strict();

export type EdicaoDoPerfil = z.input<typeof esquemaEdicaoDoPerfil>;

/** DELETE /api/perfil: a pessoa digita o próprio nome para confirmar. */
export const esquemaExclusaoDaConta = z.object({ nome: z.string().max(200) });

export const confirmaExclusaoDaConta = (digitado: string, nome: string) =>
  digitado.trim() === nome.trim();

/** Fusos que o Perfil oferece primeiro: os do Brasil e de Portugal. Os outros vêm do navegador. */
export const FUSOS_COMUNS: readonly { id: string; nome: string }[] = [
  { id: 'America/Sao_Paulo', nome: 'Brasília (UTC−3)' },
  { id: 'America/Manaus', nome: 'Manaus (UTC−4)' },
  { id: 'America/Rio_Branco', nome: 'Rio Branco (UTC−5)' },
  { id: 'America/Noronha', nome: 'Fernando de Noronha (UTC−2)' },
  { id: 'Europe/Lisbon', nome: 'Lisboa' },
];
