// Itens do mestre (Escudo): o catálogo pronto fica no Escudo, e o mestre cadastra os próprios,
// que valem em todos os casos dele. Entregues a uma ficha, viram um item do inventário
// (`ItemDaFicha`) com tudo o que têm: dados, cargas, efeitos passivos, ações e maldição.
//
// A estrutura (issue 239) é toda opcional: itens antigos, só com nome, espaços e descrição,
// continuam válidos, e a mesa ainda lê o que estiver escrito na descrição deles.
import { z } from 'zod';
import { esquemaDado } from '../sistemas.ts';
import { ErroDeRegra } from '../regras/dados.ts';
import { ELEMENTOS_OP2 } from '../regras/op2/paranormal.ts';
import { IDS_DAS_PERICIAS_OP2 } from '../regras/op2/pericias.ts';
import { lerExpressaoDeDados } from '../regras/rolagem-livre.ts';

/** Quantos dados um item pode ter vinculados (teste, dano, cura...). */
export const MAX_DADOS_DO_ITEM = 4;

const PADRAO_DE_RA_RB = /^\s*(RA|RB)\s*(?:([+\-−])\s*(\d{1,2}))?\s*$/i;

const DADO_INVALIDO = 'Use um dado (d8, 2d6+1) ou a rolagem alta ou baixa com bônus (RA+2, RB).';

/**
 * Lê o dado de um item e devolve a forma limpa. Vale uma expressão de dados (`d8`, `2d6+1`) ou,
 * como no dano das armas do livro (Cap. 3, "Armas"), a rolagem alta ou baixa do teste com um
 * bônus (`RA+2`, `RB`). Lança `ErroDeRegra` com a mensagem quando não é nenhum dos dois.
 */
export function lerDadoDoItem(texto: string): string {
  const raRb = PADRAO_DE_RA_RB.exec(texto);
  if (raRb) {
    const [, qual = '', sinal, numero] = raRb;
    const valor = Number(numero ?? 0);
    if (valor === 0) return qual.toUpperCase();
    return `${qual.toUpperCase()}${sinal === '+' ? '+' : '-'}${String(valor)}`;
  }
  try {
    return lerExpressaoDeDados(texto).expressao;
  } catch (erro) {
    if (erro instanceof ErroDeRegra) throw new ErroDeRegra('expressao', DADO_INVALIDO);
    throw erro;
  }
}

/** Um dado de item, já na forma limpa (`d8`, `2d6+1`, `RA+2`). */
const expressaoDoItem = z
  .string()
  .trim()
  .max(20)
  .transform((texto, ctx) => {
    try {
      return lerDadoDoItem(texto);
    } catch {
      ctx.addIssue({ code: 'custom', message: DADO_INVALIDO });
      return z.NEVER;
    }
  });

export const esquemaDadoDoItem = z
  .object({
    /** Para que serve: Teste, Dano, Cura... */
    rotulo: z
      .string()
      .trim()
      .min(1, { error: 'Diga para que serve o dado (Teste, Dano...).' })
      .max(30),
    expressao: expressaoDoItem,
  })
  .strict();

export type DadoDoItem = z.output<typeof esquemaDadoDoItem>;

/* ---------- Estrutura: cargas, passivo, ações e maldição (issue 239) ---------- */

/** Quantas ações um item pode ter (atacar, curar, rolar...). */
export const MAX_ACOES_DO_ITEM = 4;

export const ALCANCES_DO_ITEM = [
  'corpo-a-corpo',
  '2-quadrados',
  'curto',
  'medio',
  'longo',
] as const;
export type AlcanceDoItem = (typeof ALCANCES_DO_ITEM)[number];

export const NOMES_DOS_ALCANCES: Record<AlcanceDoItem, string> = {
  'corpo-a-corpo': 'Corpo a corpo',
  '2-quadrados': '2 quadrados',
  curto: 'Curto',
  medio: 'Médio',
  longo: 'Longo',
};

export const PROPRIEDADES_DE_ARMA = [
  'leve',
  'discreta',
  'precisa',
  'dispersa',
  'automatica',
  'mira',
  'duas-maos',
  'pesada',
  'barulho',
  'recarga',
  'sonifero',
] as const;
export type PropriedadeDeArma = (typeof PROPRIEDADES_DE_ARMA)[number];

export const NOMES_DAS_PROPRIEDADES: Record<PropriedadeDeArma, string> = {
  leve: 'Leve',
  discreta: 'Discreta',
  precisa: 'Precisa',
  dispersa: 'Dispersa',
  automatica: 'Automática',
  mira: 'Mira',
  'duas-maos': 'Duas mãos',
  pesada: 'Pesada',
  barulho: 'Barulho',
  recarga: 'Recarga',
  sonifero: 'Sonífero',
};

export const RECARGAS_DO_ITEM = ['consumivel', 'cena', 'municao'] as const;
export type RecargaDoItem = (typeof RECARGAS_DO_ITEM)[number];

export const NOMES_DAS_RECARGAS: Record<RecargaDoItem, string> = {
  consumivel: 'Consumível (acaba)',
  cena: 'Volta a cada cena',
  municao: 'Munição (recarregar)',
};

const IDS_DOS_ELEMENTOS = ELEMENTOS_OP2.map((e) => e.id) as [string, ...string[]];

/**
 * Os elementos que têm kit de componentes (Cap. 6, "Conjurar"): o Medo não tem, o conjurador é o
 * componente.
 */
export const ELEMENTOS_DOS_COMPONENTES = ['sangue', 'morte', 'conhecimento', 'energia'] as const;
export type ElementoDosComponentes = (typeof ELEMENTOS_DOS_COMPONENTES)[number];

const PADRAO_DO_DANO_DE_ARMA = /^(RA|RB)([+-]\d{1,2})?$/;

const nomeDaAcao = z.string().trim().min(1, { error: 'Dê um nome à ação.' }).max(40);
const periciaDoItem = z.enum(IDS_DAS_PERICIAS_OP2, { error: 'Escolha uma perícia.' });
const dt = z
  .int({ error: 'A DT é um número inteiro.' })
  .min(1, { error: 'A DT vai de 1 a 30.' })
  .max(30, { error: 'A DT vai de 1 a 30.' });

const acaoAtacar = z
  .object({
    tipo: z.literal('atacar'),
    nome: nomeDaAcao,
    pericia: z.enum(['luta', 'pontaria'], { error: 'Ataque é com Luta ou Pontaria.' }),
    alcance: z.enum(ALCANCES_DO_ITEM, { error: 'Escolha o alcance.' }),
    /**
     * Como no livro: a rolagem alta ou baixa do teste, com bônus (RA+2, RB). Só o Sonífero vem sem
     * dano ("—" na tabela do Cap. 3).
     */
    dano: expressaoDoItem
      .refine((d) => PADRAO_DO_DANO_DE_ARMA.test(d), {
        error: 'O dano de um ataque é RA ou RB, com bônus (RA+2).',
      })
      .optional(),
    elemento: z.enum(IDS_DOS_ELEMENTOS).optional(),
    propriedades: z.array(z.enum(PROPRIEDADES_DE_ARMA)).max(PROPRIEDADES_DE_ARMA.length).optional(),
    consomeCarga: z.boolean().optional(),
    /**
     * A rajada da arma Automática (Cap. 3): +d6 no ataque, e a arma fica sem munição até alguém
     * gastar uma ação importante recarregando.
     */
    rajada: z.boolean().optional(),
  })
  .strict()
  .superRefine((acao, ctx) => {
    const sonifero = acao.propriedades?.includes('sonifero') ?? false;
    if (!sonifero && acao.dano === undefined) {
      ctx.addIssue({ code: 'custom', path: ['dano'], message: 'Dê o dano do ataque (RA+2).' });
    }
    if (sonifero && acao.dano !== undefined) {
      ctx.addIssue({ code: 'custom', path: ['dano'], message: 'O Sonífero não causa dano.' });
    }
    if (acao.rajada && !acao.propriedades?.includes('automatica')) {
      ctx.addIssue({
        code: 'custom',
        path: ['rajada'],
        message: 'Só arma Automática faz rajada.',
      });
    }
    if (acao.rajada && !acao.consomeCarga) {
      ctx.addIssue({
        code: 'custom',
        path: ['rajada'],
        message: 'A rajada esvazia a arma: marque que gasta carga.',
      });
    }
  });

const acaoCurar = z
  .object({
    tipo: z.literal('curar'),
    nome: nomeDaAcao,
    /** `acordar`: quem está morrendo volta a 1 PV e acorda (adrenalina). */
    recurso: z.enum(['pv', 'pd', 'acordar'], { error: 'Escolha o que a cura recupera.' }),
    formula: expressaoDoItem.optional(),
    /** `si`: só em quem usa; `aliado`: em quem usa ou em alguém ao lado. */
    alvo: z.enum(['si', 'aliado']),
    /** Um teste que melhora a cura (Medicina DT 7 → 2d6+2). */
    melhoria: z
      .object({ periciaId: periciaDoItem, dt, formula: expressaoDoItem })
      .strict()
      .optional(),
    consomeCarga: z.boolean().optional(),
  })
  .strict();

const acaoEfeito = z
  .object({
    tipo: z.literal('efeito'),
    nome: nomeDaAcao,
    alvo: z.enum(['unico', 'area']),
    alcance: z.enum(ALCANCES_DO_ITEM).optional(),
    raioQuadrados: z.int().min(1).max(20).optional(),
    /** O teste de quem sofre o efeito; `metade`: passar reduz o dano à metade, em vez de anular. */
    resistencia: z
      .object({ periciaId: periciaDoItem, dt, metade: z.boolean().optional() })
      .strict()
      .optional(),
    dano: expressaoDoItem.optional(),
    condicao: z
      .object({
        condicaoId: z.string().trim().min(1).max(40),
        duracao: z.string().trim().max(40).optional(),
      })
      .strict()
      .optional(),
    consomeCarga: z.boolean().optional(),
  })
  .strict();

const acaoRolar = z
  .object({ tipo: z.literal('rolar'), nome: nomeDaAcao, expressao: expressaoDoItem })
  .strict();

/** Liga e desliga (acender a lanterna); `ligado` é o estado atual. */
const acaoAlternar = z
  .object({ tipo: z.literal('alternar'), nome: nomeDaAcao, ligado: z.boolean().optional() })
  .strict();

export const esquemaAcaoDoItem = z.discriminatedUnion(
  'tipo',
  [acaoAtacar, acaoCurar, acaoEfeito, acaoRolar, acaoAlternar],
  { error: 'Escolha o tipo da ação.' },
);
export type AcaoDoItem = z.output<typeof esquemaAcaoDoItem>;
export type TipoDeAcaoDoItem = AcaoDoItem['tipo'];

export const NOMES_DOS_TIPOS_DE_ACAO: Record<TipoDeAcaoDoItem, string> = {
  atacar: 'Atacar',
  curar: 'Curar',
  efeito: 'Efeito',
  rolar: 'Rolar dado',
  alternar: 'Ligar / desligar',
};

export const esquemaCargasDoItem = z
  .object({
    atual: z.int().min(0, { error: 'As cargas vão de 0 a 99.' }).max(99),
    maxima: z.int().min(1, { error: 'O máximo de cargas vai de 1 a 99.' }).max(99),
    recarga: z.enum(RECARGAS_DO_ITEM).optional(),
  })
  .strict()
  .refine((c) => c.atual <= c.maxima, {
    error: 'As cargas não passam do máximo.',
    path: ['atual'],
  });
export type CargasDoItem = z.output<typeof esquemaCargasDoItem>;

export const esquemaPassivoDoItem = z
  .object({
    /** Redução de dano (proteções não se somam: vale a maior). */
    protecao: z.int().min(0).max(10).optional(),
    /** Escudo: 1 passivo, 3 ao Bloquear; soma com a proteção. */
    escudo: z.boolean().optional(),
    bonusPericia: z.object({ periciaId: periciaDoItem, dado: esquemaDado }).strict().optional(),
    penalidades: z
      .array(z.object({ periciaId: periciaDoItem, passos: z.int().min(1).max(3) }).strict())
      .max(6)
      .optional(),
    /** Quantos quadrados a luz alcança (lanterna). */
    luzQuadrados: z.int().min(1).max(60).optional(),
  })
  .strict();
export type PassivoDoItem = z.output<typeof esquemaPassivoDoItem>;

export const esquemaMaldicaoDoItem = z
  .object({
    gatilho: z.enum(['ao-usar', 'fim-da-cena']),
    descricao: z.string().trim().min(1, { error: 'Descreva a maldição.' }).max(300),
    periciaId: periciaDoItem.optional(),
    dt: dt.optional(),
    danoPd: z.int().min(1).max(20).optional(),
  })
  .strict();
export type MaldicaoDoItem = z.output<typeof esquemaMaldicaoDoItem>;

/** As ações, com as regras que dependem de mais de um campo. */
const acoesDoItem = z
  .array(esquemaAcaoDoItem)
  .max(MAX_ACOES_DO_ITEM, { error: `No máximo ${String(MAX_ACOES_DO_ITEM)} ações por item.` })
  .superRefine((acoes, ctx) => {
    acoes.forEach((acao, i) => {
      if (acao.tipo === 'curar' && acao.recurso !== 'acordar' && !acao.formula) {
        ctx.addIssue({
          code: 'custom',
          path: [i, 'formula'],
          message: 'Diga quanto a cura recupera (d6+2).',
        });
      }
    });
  });

/** Os campos da estrutura, iguais no item do mestre e no da ficha. Todos opcionais. */
export const camposDaEstruturaDoItem = {
  /**
   * Vestido (roupa, proteção, óculos), e não empunhado: só 4 vestidos dão benefício ao mesmo tempo
   * (Cap. 3). Sem a marca, vale a proteção (`itemVestido`).
   */
  vestido: z.boolean().optional(),
  cargas: esquemaCargasDoItem.optional(),
  passivo: esquemaPassivoDoItem.optional(),
  acoes: acoesDoItem.optional(),
  maldicao: esquemaMaldicaoDoItem.optional(),
  /** É o kit de componentes deste elemento: sem ele, o ritual do elemento custa +1 PD (Cap. 6). */
  componentes: z
    .enum(ELEMENTOS_DOS_COMPONENTES, { error: 'Esse elemento não tem kit.' })
    .optional(),
};

export interface EstruturaDoItem {
  vestido?: boolean | undefined;
  cargas?: CargasDoItem | undefined;
  passivo?: PassivoDoItem | undefined;
  acoes?: AcaoDoItem[] | undefined;
  maldicao?: MaldicaoDoItem | undefined;
  componentes?: ElementoDosComponentes | undefined;
}

/** Só a estrutura de um item, sem os campos vazios (para copiar de um item para outro). */
export function estruturaDoItem(item: EstruturaDoItem): EstruturaDoItem {
  return {
    ...(item.vestido !== undefined && { vestido: item.vestido }),
    ...(item.cargas && { cargas: item.cargas }),
    ...(item.passivo && { passivo: item.passivo }),
    ...(item.acoes && item.acoes.length > 0 && { acoes: item.acoes }),
    ...(item.maldicao && { maldicao: item.maldicao }),
    ...(item.componentes && { componentes: item.componentes }),
  };
}

export const esquemaItemDoMestre = z
  .object({
    nome: z.string().trim().min(1, { error: 'Dê um nome ao item.' }).max(80),
    /** Agrupa o item no Escudo (Luz, Armas...); vazio fica em "Outros". */
    categoria: z.string().trim().max(40).default(''),
    espacos: z
      .int({ error: 'Os espaços são um número inteiro.' })
      .min(0, { error: 'Os espaços vão de 0 a 20.' })
      .max(20, { error: 'Os espaços vão de 0 a 20.' })
      .default(1),
    descricao: z.string().trim().max(500).default(''),
    /** Os dados ligados ao item: numa arma, o do teste e o do dano. */
    dados: z
      .array(esquemaDadoDoItem)
      .max(MAX_DADOS_DO_ITEM, {
        error: `No máximo ${String(MAX_DADOS_DO_ITEM)} dados por item.`,
      })
      .default([]),
    ...camposDaEstruturaDoItem,
  })
  .strict();

export type DadosDoItemDoMestre = z.input<typeof esquemaItemDoMestre>;

export interface ItemDoMestre extends EstruturaDoItem {
  id: string;
  nome: string;
  categoria: string;
  espacos: number;
  descricao: string;
  dados: DadoDoItem[];
  /** ISO. */
  criadoEm: string;
}

/** Os dados do item numa linha: "Teste: d8 · Dano: RA+2". */
export const textoDosDadosDoItem = (dados: readonly DadoDoItem[]) =>
  dados.map((d) => `${d.rotulo}: ${d.expressao}`).join(' · ');
