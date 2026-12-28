// Notas, relógios e segredos do Escudo do mestre (#92, #93). Só o mestre lê e edita.
import { z } from 'zod';
import { esquemaDado } from '../sistemas.ts';
import type { Dado } from '../regras/dados.ts';
import { ELEMENTOS_OP2, type ElementoOp2 } from '../regras/op2/paranormal.ts';
import { NPCS_PRONTOS } from '../mesa/prontos.ts';
import { esquemaInvestigacaoDoNpc, type InvestigacaoDoNpc } from './investigacao.ts';

export { esquemaInvestigacaoDoNpc, type InvestigacaoDoNpc };

const IDS_DOS_ELEMENTOS_OP2 = ELEMENTOS_OP2.map((e) => e.id) as [ElementoOp2, ...ElementoOp2[]];

export interface FichaDeAmeaca {
  fisico: Dado;
  mente: Dado;
  emocao: Dado;
  acrobacia: Dado;
  luta: Dado;
  pontaria: Dado;
  percepcao?: Dado | undefined;
  furtividade?: Dado | undefined;
  vigor?: Dado | undefined;
  disciplina?: Dado | undefined;
  pvMax: number;
  /** NPCs não têm PD (Cap. 8): quando um efeito pede PD, rolam Disciplina. */
  rd?: number | undefined;
  /** Texto livre: o que não cabe num golpe (dano mental, alvos duplos, efeitos). */
  ataques?: string | undefined;
  /** Os golpes que a mesa rola (#236): cada um vira a arma do ataque. */
  golpes?: GolpeDaAmeaca[] | undefined;
  patamar?: 'capanga' | 'tenente' | 'chefe' | undefined;
  /** O elemento da criatura (Cap. 8, cabeçalho): os golpes dela são desse elemento. */
  elemento?: ElementoOp2 | undefined;
}

/**
 * Um golpe da ameaça (#236, Cap. 8 "Ataques"): o teste é Físico + Luta ou Mente + Pontaria, pelo
 * alcance, e o dano é RA (ou RB) + bônus, como numa arma.
 */
export interface GolpeDaAmeaca {
  nome: string;
  base: 'RA' | 'RB';
  bonus: number;
  alcance: 'corpo' | 'curto' | 'medio' | 'longo';
  /** Corpo a corpo: até quantos quadrados alcança. */
  quadrados: number;
}

export interface BlocoDoEscudo {
  id: string;
  titulo: string;
  texto: string;
  ficha?: FichaDeAmeaca | null | undefined;
  /** A arte do token do NPC: um modelo pronto (`npc:...`) ou uma imagem enviada (`<hash>.webp`). */
  imagem?: string | null | undefined;
  /** O tamanho do token, em células (como no token da mesa). */
  tamanho?: number | undefined;
  /**
   * NPC investigável: o que ele sabe, preparado no Escudo. Cada token dele que entra no mapa
   * ganha o ponto de interesse com uma cópia deste quadro. Sem ele, o NPC não é investigável.
   */
  investigacao?: InvestigacaoDoNpc | null | undefined;
}

/**
 * O que acontece quando um segmento do relógio enche (Cap. 7, "Preparando uma missão": "divida isso em
 * 3 a 5 passos"). A pista é a que o passo deixa ("o relógio anda: a ameaça faz algo novo, e isso deixa
 * uma pista nova"); o `rotulo` é o título dela ao ser ligada, para dizer o que era quando ela some.
 */
export interface PassoDoRelogio {
  texto: string;
  pista?: { pistaId: string; rotulo: string } | undefined;
}

export interface RelogioDoEscudo {
  id: string;
  titulo: string;
  segmentos: number;
  preenchidos: number;
  /** Um por segmento, na ordem: `passos[0]` acontece quando o primeiro segmento enche. */
  passos?: PassoDoRelogio[] | undefined;
}

/**
 * A pista de um passo como o servidor a vê agora: achada (alguém está com ela), pendente ou que
 * sumiu. `mapaId` é a cena onde ela está (nulo: guardada no caso); `aberta` diz se dá para mostrar
 * ou entregar daqui (a cena está aberta na mesa, ou a pista é do caso).
 */
export interface PistaDoPasso {
  estado: 'achado' | 'pendente' | 'sumiu';
  /** "Porão · Pista", "Pista do caso"; vazio quando sumiu. */
  origem: string;
  /** O título da pista; quando sumiu, o rótulo guardado. */
  texto: string;
  mapaId: string | null;
  /** O nome da cena, para o aviso de cena fechada. */
  cena?: string | undefined;
  aberta: boolean;
}

/** As pistas dos passos dos relógios, pelo id da pista. */
export type PistasDosPassos = Record<string, PistaDoPasso>;

/** O relógio e o número do passo (1 = o primeiro segmento) que deixa esta pista, se houver. */
export function passoDaPista(
  relogios: readonly RelogioDoEscudo[],
  pistaId: string,
): { relogio: RelogioDoEscudo; numero: number } | null {
  for (const relogio of relogios) {
    const indice = (relogio.passos ?? []).findIndex((p) => p.pista?.pistaId === pistaId);
    if (indice !== -1) return { relogio, numero: indice + 1 };
  }
  return null;
}

/**
 * Um caminho até o segredo (Cap. 7, "A regra das três pistas"): a informação exata de um ponto de
 * interesse ou de um NPC, ou uma pista. Guarda a origem junto do `infoId`, porque os ids das
 * informações não são únicos no caso (a cópia do NPC e a cena duplicada repetem). O `rotulo` é o que
 * o caminho mostrava ao ser ligado: diz o que era quando o ponto, o NPC ou a pista some.
 */
export type CaminhoDoSegredo =
  | { tipo: 'poi'; mapaId: string; poiId: string; infoId: string; rotulo: string }
  | { tipo: 'npc'; npcId: string; infoId: string; rotulo: string }
  | { tipo: 'pista'; pistaId: string; rotulo: string };

/** Cada conclusão de que a história precisa tem pelo menos três caminhos (Cap. 7). */
export const CAMINHOS_POR_SEGREDO = 3;

/** Se dois caminhos apontam a mesma coisa (o rótulo e a cena guardada não contam). */
export function mesmoCaminho(a: CaminhoDoSegredo, b: CaminhoDoSegredo): boolean {
  if (a.tipo === 'poi') return b.tipo === 'poi' && a.poiId === b.poiId && a.infoId === b.infoId;
  if (a.tipo === 'npc') return b.tipo === 'npc' && a.npcId === b.npcId && a.infoId === b.infoId;
  return b.tipo === 'pista' && a.pistaId === b.pistaId;
}

/**
 * Um caminho como o servidor o vê agora: achado (a informação foi descoberta, ou alguém tem a
 * pista), pendente, ou sumiu (o ponto, o NPC, a informação ou a pista não existe mais).
 */
export interface CaminhoResolvido {
  caminho: CaminhoDoSegredo;
  estado: 'achado' | 'pendente' | 'sumiu';
  /** De onde vem: "Porão · Rádio", o nome do NPC, "Pista do caso". Vazio quando sumiu. */
  origem: string;
  /** O texto da informação ou o título da pista; quando sumiu, o rótulo guardado. */
  texto: string;
  periciaId?: string | undefined;
  nivel?: number | undefined;
}

/** Os caminhos de cada segredo, pelo id do segredo. */
export type CaminhosDosSegredos = Record<string, CaminhoResolvido[]>;

export interface SegredoDoEscudo {
  id: string;
  titulo: string;
  texto: string;
  reveladoNaSessao: string | null;
  caminhos?: CaminhoDoSegredo[] | undefined;
}

export interface ItemDoRoteiro {
  id: string;
  texto: string;
  feito: boolean;
}

export interface GuiaDaCena {
  abertura: string;
  roteiro: ItemDoRoteiro[];
}

export interface NotasDoEscudo {
  regras: BlocoDoEscudo[];
  ameacas: BlocoDoEscudo[];
  relogios: RelogioDoEscudo[];
  segredos: SegredoDoEscudo[];
  guia?: GuiaDaCena | undefined;
}

const textoId = z.string().trim().min(1).max(64);
const tituloCurto = z.string().trim().min(1, { error: 'Escreva um título.' }).max(120);
const textoBloco = z.string().max(4000);

export const esquemaGolpeDaAmeaca = z.object({
  nome: z.string().trim().min(1).max(60),
  base: z.enum(['RA', 'RB']),
  bonus: z.int().min(-20).max(40),
  alcance: z.enum(['corpo', 'curto', 'medio', 'longo']),
  quadrados: z.int().min(1).max(5),
});

export const esquemaFichaDeAmeaca = z.object({
  fisico: esquemaDado,
  mente: esquemaDado,
  emocao: esquemaDado,
  acrobacia: esquemaDado,
  luta: esquemaDado,
  pontaria: esquemaDado,
  percepcao: esquemaDado.optional(),
  furtividade: esquemaDado.optional(),
  vigor: esquemaDado.optional(),
  disciplina: esquemaDado.optional(),
  pvMax: z.number().int().min(1).max(999),
  rd: z.number().int().min(0).max(99).optional(),
  ataques: z.string().max(1000).optional(),
  golpes: z.array(esquemaGolpeDaAmeaca).max(6).optional(),
  patamar: z.enum(['capanga', 'tenente', 'chefe']).optional(),
  elemento: z.enum(IDS_DOS_ELEMENTOS_OP2).optional(),
});

// O mesmo que a mesa aceita na imagem do token (schemas/mesa.ts importa este arquivo, então a regra
// fica repetida aqui em vez de importada).
const IDS_DE_NPCS_PRONTOS: ReadonlySet<string> = new Set(NPCS_PRONTOS.map((n) => n.id));
const imagemDoNpc = z
  .string()
  .refine((v) => IDS_DE_NPCS_PRONTOS.has(v) || /^[0-9a-f]{64}\.webp$/.test(v), {
    error: 'Escolha um modelo pronto ou envie uma imagem.',
  });

export const esquemaBlocoDoEscudo = z.object({
  id: textoId,
  titulo: tituloCurto,
  texto: textoBloco,
  ficha: esquemaFichaDeAmeaca.nullable().optional(),
  imagem: imagemDoNpc.nullable().optional(),
  tamanho: z
    .number()
    .min(0.25, { error: 'O tamanho vai de 0,25 a 10 células.' })
    .max(10, { error: 'O tamanho vai de 0,25 a 10 células.' })
    .optional(),
  investigacao: esquemaInvestigacaoDoNpc.nullable().optional(),
});

export const esquemaPassoDoRelogio = z.object({
  texto: z.string().max(500),
  pista: z
    .object({ pistaId: textoId, rotulo: z.string().max(300) })
    .strict()
    .optional(),
});

export const esquemaRelogioDoEscudo = z
  .object({
    id: textoId,
    titulo: tituloCurto,
    segmentos: z.number().int().min(2).max(12),
    preenchidos: z.number().int().min(0).max(12),
    passos: z.array(esquemaPassoDoRelogio).max(12).optional(),
  })
  .refine((r) => r.preenchidos <= r.segmentos, {
    error: 'Os segmentos preenchidos não podem passar do total.',
    path: ['preenchidos'],
  })
  .refine((r) => (r.passos?.length ?? 0) <= r.segmentos, {
    error: 'O relógio tem um passo por segmento, no máximo.',
    path: ['passos'],
  });

const rotuloDoCaminho = z.string().max(300);

export const esquemaCaminhoDoSegredo = z.discriminatedUnion('tipo', [
  z
    .object({
      tipo: z.literal('poi'),
      mapaId: textoId,
      poiId: textoId,
      infoId: textoId,
      rotulo: rotuloDoCaminho,
    })
    .strict(),
  z
    .object({ tipo: z.literal('npc'), npcId: textoId, infoId: textoId, rotulo: rotuloDoCaminho })
    .strict(),
  z.object({ tipo: z.literal('pista'), pistaId: textoId, rotulo: rotuloDoCaminho }).strict(),
]);

export const esquemaSegredoDoEscudo = z.object({
  id: textoId,
  titulo: tituloCurto,
  texto: textoBloco,
  reveladoNaSessao: z.string().trim().min(1).max(40).nullable(),
  caminhos: z
    .array(esquemaCaminhoDoSegredo)
    .max(12, { error: 'Um segredo tem no máximo 12 caminhos.' })
    .optional(),
});

export const esquemaItemDoRoteiro = z.object({
  id: textoId,
  texto: z.string().trim().min(1).max(300),
  feito: z.boolean(),
});

export const esquemaGuiaDaCena = z.object({
  abertura: textoBloco,
  roteiro: z.array(esquemaItemDoRoteiro).max(50),
});

export const esquemaNotasDoEscudo = z.object({
  regras: z.array(esquemaBlocoDoEscudo).max(40),
  ameacas: z.array(esquemaBlocoDoEscudo).max(60),
  relogios: z.array(esquemaRelogioDoEscudo).max(20),
  segredos: z.array(esquemaSegredoDoEscudo).max(60),
  guia: esquemaGuiaDaCena.optional(),
});

export function modeloPadraoDoEscudo(): NotasDoEscudo {
  return {
    regras: [
      {
        id: 'reg_dt',
        titulo: 'Dificuldades de referência',
        texto:
          'Trivial 4 · Fácil 6 · Padrão 7 · Atenção 8 · Difícil 10 · Muito difícil 13 · Quase impossível 16. Crítico: dois dados iguais com 6+. Falha crítica: todos em 1 (+ d8).',
      },
      {
        id: 'reg_impeto',
        titulo: 'Barras de perfil',
        texto:
          'Executor (Ímpeto, falha em Físico): 1 = +d4, 3 = atributo +1 passo na cena. Analista (Plano, falha em Mente): 1 = +d4, 3 = revela próxima pista do ponto. Vigilante (Reflexo, atacado/surpreendido): 1 = +d4 esquiva, 3 = ação importante fora do turno.',
      },
    ],
    ameacas: [
      {
        id: 'amc_1',
        titulo: 'Vulto na estática',
        texto: 'Reage a som alto. Aparência distorce perto de microfones ligados.',
      },
    ],
    relogios: [
      {
        id: 'rel_1',
        titulo: 'A Membrana afina',
        segmentos: 6,
        preenchidos: 0,
      },
    ],
    segredos: [
      {
        id: 'seg_1',
        titulo: 'O transmissor nunca foi desligado',
        texto: 'A fita de 1998 ainda roda em loop no porão.',
        reveladoNaSessao: null,
      },
    ],
  };
}
