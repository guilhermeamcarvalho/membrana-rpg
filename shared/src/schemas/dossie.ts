// O dossiê do caso além do resumo (RF-06): Quadro de pistas (4.06), Diário (4.05), Objetivos e
// Linha do tempo (4.07), e o "Desde a última sessão" da Central (4.08). As sessões são as que o
// mestre abre e encerra na mesa (`session.start` / `session.end`).
import { z } from 'zod';
import type { Pagina } from '../paginacao.ts';
import type { PericiaOp2 } from '../regras/op2/index.ts';
import type { CampanhaNaLista } from './campanha.ts';
import type { EventoDaMesa, PersonagemNaMesa } from './mesa.ts';

/* ---------- Sessões ---------- */

/** Uma sessão de jogo, lida do registro da mesa. */
export interface SessaoDoCaso {
  numero: number;
  /** ISO. */
  iniciadaEm: string;
  /** ISO; nula enquanto a sessão estiver aberta. */
  encerradaEm: string | null;
}

/* ---------- Diário (4.05) ---------- */

export const LIMITE_DO_DIARIO = 20_000;

export const esquemaTextoDoDiario = z
  .object({
    texto: z
      .string()
      .max(LIMITE_DO_DIARIO, { error: `O diário cabe até ${String(LIMITE_DO_DIARIO)} letras.` }),
  })
  .strict();

export const esquemaPublicacaoDoResumo = z.object({ publicado: z.boolean() }).strict();

/**
 * Uma sessão no diário: a anotação de quem pediu (só ela vê) e o resumo do mestre. O jogador só
 * recebe o resumo publicado; o mestre recebe também o rascunho.
 */
export interface SessaoNoDiario extends SessaoDoCaso {
  minhaNota: { texto: string; atualizadoEm: string } | null;
  resumo: {
    texto: string;
    /** ISO; nulo é rascunho (só o mestre vê). */
    publicadoEm: string | null;
    atualizadoEm: string;
  } | null;
}

/** Uma página do diário: as sessões da mais nova para a mais antiga. */
export interface RespostaDoDiario {
  sessoes: SessaoNoDiario[];
  pagina: Pagina;
}

/** Quantas sessões cada página do diário mostra. */
export const SESSOES_POR_PAGINA_DO_DIARIO = 5;

/* ---------- Objetivos (4.07) ---------- */

export interface ObjetivoDoCaso {
  id: string;
  texto: string;
  feito: boolean;
}

const textoDoObjetivo = z
  .string()
  .trim()
  .min(1, { error: 'Escreva o objetivo.' })
  .max(200, { error: 'Até 200 letras.' });

export const esquemaNovoObjetivo = z.object({ texto: textoDoObjetivo }).strict();

export const esquemaEdicaoDeObjetivo = z
  .object({ texto: textoDoObjetivo.optional(), feito: z.boolean().optional() })
  .strict()
  .refine((o) => o.texto !== undefined || o.feito !== undefined, { error: 'Diga o que mudar.' });

/* ---------- Quadro de pistas (4.06) ---------- */

/** Posição no quadro, de 0 a 1 em cada eixo: o quadro muda de tamanho com a tela. */
export interface PosicaoNoQuadro {
  x: number;
  y: number;
}

export interface AnotacaoDoQuadro {
  id: string;
  autorId: string;
  texto: string;
}

/** O que fica salvo por caso: onde cada nota está, os barbantes e as anotações do grupo. */
export interface QuadroDePistas {
  /** Por id da pista (`pst_…`) ou da anotação (`anot_…`). */
  posicoes: Record<string, PosicaoNoQuadro>;
  /** Cada barbante liga duas notas; o par vem sempre em ordem, sem repetir. */
  ligacoes: [string, string][];
  anotacoes: AnotacaoDoQuadro[];
}

export const quadroVazio = (): QuadroDePistas => ({ posicoes: {}, ligacoes: [], anotacoes: [] });

/** Uma pista apresentada ao grupo: só estas vão para o quadro. */
export interface PistaNoQuadro {
  id: string;
  titulo: string;
  texto: string;
  /** Quem apresentou (nome do personagem). */
  apresentadaPor: string | null;
}

export interface RespostaDoQuadro {
  pistas: PistaNoQuadro[];
  quadro: QuadroDePistas;
}

const fracao = z.number().min(0).max(1);
const idDaNota = z.string().min(1).max(64);
const textoDaAnotacao = z
  .string()
  .trim()
  .min(1, { error: 'Escreva a anotação.' })
  .max(280, { error: 'Até 280 letras.' });

export const esquemaOperacaoDoQuadro = z.discriminatedUnion(
  'tipo',
  [
    z.object({ tipo: z.literal('mover'), id: idDaNota, x: fracao, y: fracao }).strict(),
    /** Liga as duas notas; se já estiverem ligadas, desfaz o barbante. */
    z.object({ tipo: z.literal('ligar'), de: idDaNota, para: idDaNota }).strict(),
    z.object({ tipo: z.literal('limparLigacoes') }).strict(),
    z.object({ tipo: z.literal('anotar'), texto: textoDaAnotacao, x: fracao, y: fracao }).strict(),
    z.object({ tipo: z.literal('editarAnotacao'), id: idDaNota, texto: textoDaAnotacao }).strict(),
    z.object({ tipo: z.literal('apagarAnotacao'), id: idDaNota }).strict(),
  ],
  { error: 'Operação desconhecida no quadro.' },
);
export type OperacaoDoQuadro = z.infer<typeof esquemaOperacaoDoQuadro>;

export class RecusaNoQuadro extends Error {}

const par = (a: string, b: string): [string, string] => (a < b ? [a, b] : [b, a]);

/**
 * Aplica a operação de `autorId` num quadro novo (o de entrada não muda). `existe` diz se o id é
 * de uma nota no quadro (pista apresentada ou anotação). Anotação só o autor edita ou apaga.
 */
export function aplicarNoQuadro(
  quadro: QuadroDePistas,
  op: OperacaoDoQuadro,
  autorId: string,
  existe: (id: string) => boolean,
  novoId: () => string,
): QuadroDePistas {
  const exigirNota = (id: string) => {
    if (!existe(id)) throw new RecusaNoQuadro('Essa nota não está mais no quadro.');
  };
  const daAnotacao = (id: string) => {
    const anotacao = quadro.anotacoes.find((a) => a.id === id);
    if (!anotacao) throw new RecusaNoQuadro('Essa anotação não existe mais.');
    if (anotacao.autorId !== autorId) {
      throw new RecusaNoQuadro('Só quem escreveu mexe nesta anotação.');
    }
  };

  switch (op.tipo) {
    case 'mover':
      exigirNota(op.id);
      return { ...quadro, posicoes: { ...quadro.posicoes, [op.id]: { x: op.x, y: op.y } } };
    case 'ligar': {
      if (op.de === op.para) throw new RecusaNoQuadro('Escolha outra nota para ligar.');
      exigirNota(op.de);
      exigirNota(op.para);
      const [a, b] = par(op.de, op.para);
      const jaLigadas = quadro.ligacoes.some(([x, y]) => x === a && y === b);
      return {
        ...quadro,
        ligacoes: jaLigadas
          ? quadro.ligacoes.filter(([x, y]) => !(x === a && y === b))
          : [...quadro.ligacoes, [a, b]],
      };
    }
    case 'limparLigacoes':
      return { ...quadro, ligacoes: [] };
    case 'anotar': {
      const id = novoId();
      return {
        ...quadro,
        anotacoes: [...quadro.anotacoes, { id, autorId, texto: op.texto }],
        posicoes: { ...quadro.posicoes, [id]: { x: op.x, y: op.y } },
      };
    }
    case 'editarAnotacao':
      daAnotacao(op.id);
      return {
        ...quadro,
        anotacoes: quadro.anotacoes.map((a) => (a.id === op.id ? { ...a, texto: op.texto } : a)),
      };
    case 'apagarAnotacao': {
      daAnotacao(op.id);
      const posicoes = Object.fromEntries(
        Object.entries(quadro.posicoes).filter(([chave]) => chave !== op.id),
      );
      return {
        posicoes,
        anotacoes: quadro.anotacoes.filter((a) => a.id !== op.id),
        ligacoes: quadro.ligacoes.filter(([x, y]) => x !== op.id && y !== op.id),
      };
    }
  }
}

/** As notas ligadas a `id` (para a lista do celular: "Ligada a: …"). */
export function ligadasA(quadro: QuadroDePistas, id: string): string[] {
  return quadro.ligacoes.flatMap(([a, b]) => (a === id ? [b] : b === id ? [a] : []));
}

/* ---------- Linha do tempo (4.07) ---------- */

/** Os acontecimentos que entram na linha do tempo: sessões, pistas, revelações e cenas. */
export const TIPOS_DA_LINHA_DO_TEMPO = [
  'session.started',
  'session.ended',
  'clue.presented',
  'poi.infoRevealed',
  'map.activated',
] as const satisfies readonly EventoDaMesa['type'][];

export interface TrechoDaLinhaDoTempo {
  /** A sessão; nulo para o que aconteceu fora de uma sessão aberta. */
  sessao: SessaoDoCaso | null;
  eventos: EventoDaMesa[];
}

/** Uma página da linha do tempo: os trechos (sessões) do mais novo para o mais antigo. */
export interface RespostaDaLinhaDoTempo {
  trechos: TrechoDaLinhaDoTempo[];
  /** Para dizer quem apresentou cada pista. */
  personagens: PersonagemNaMesa[];
  pagina: Pagina;
}

/** Quantos trechos (sessões) cada página da linha do tempo mostra. */
export const TRECHOS_POR_PAGINA_DA_LINHA = 5;

/* ---------- Desde a última sessão (4.08) ---------- */

export interface ResumoDaSessao {
  campanhaId: string;
  nomeDoCaso: string;
  sessao: SessaoDoCaso;
  /** Pistas apresentadas ao grupo na sessão. */
  pistas: { titulo: string; por: string | null }[];
  /** Mapas que foram para a mesa (mudanças de cena), na ordem. */
  cenas: string[];
  /** Testes da ficha feitos pela mesa, com quem testou e a perícia. */
  testes: { personagem: string; periciaId: PericiaOp2 }[];
  /** Informações de pontos de interesse reveladas a quem está vendo. */
  revelacoes: number;
  /** O resumo do mestre, se ele já publicou no diário. */
  resumoPublicado: string | null;
}

export interface RespostaDosResumos {
  resumos: ResumoDaSessao[];
}

/* ---------- Notificações do sino (4.20) ---------- */

/** Uma pista nova: entregue pelo mestre a um personagem seu, ou apresentada ao grupo por outro. */
export interface PistaNova {
  tipo: 'recebida' | 'apresentada';
  /** Estável entre pedidos: o client lembra quais já viu. */
  id: string;
  campanha: { id: string; nome: string };
  titulo: string;
  /** Quem apresentou (nome do personagem); nulo quando foi o mestre que entregou. */
  por: string | null;
  /** ISO. */
  em: string;
}

export interface RespostaDasNotificacoes {
  pistas: PistaNova[];
  /** Casos em curso em que a pessoa joga e o mestre está na mesa agora. */
  mesas: CampanhaNaLista[];
}
