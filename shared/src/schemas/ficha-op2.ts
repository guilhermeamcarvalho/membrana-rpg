// Ficha de Ordem Paranormal II: guardada como JSON com `versao` e validada na entrada e na saída.
// `.strict()` em todo objeto: campo desconhecido (como um "res" repetido, que quebrou a ficha no
// protótipo) é recusado, em vez de ir parar no banco sem ninguém ver.
import { z } from 'zod';
import { esquemaDado } from '../sistemas.ts';
import {
  camposDaEstruturaDoItem,
  ELEMENTOS_DOS_COMPONENTES,
  esquemaDadoDoItem,
  MAX_DADOS_DO_ITEM,
} from './itens.ts';
import { NEX_DA_AFINIDADE } from '../regras/op2/afinidade.ts';
import { NIVEL_MAXIMO } from './campanha.ts';
import {
  caminhosDoPerfil,
  IDS_DOS_CAMINHOS_DE_PERFIL,
  IDS_DOS_CAMINHOS_PARANORMAIS,
} from '../regras/op2/evolucao.ts';
import { NEX_DO_PASSO, passosPeloNex } from '../regras/op2/caminho-paranormal.ts';
import { PODERES_PARANORMAIS_OP2, RITUAIS_OP2 } from '../regras/op2/paranormal.ts';
import { faltaParaOPoder } from '../regras/op2/poderes.ts';
import { itensLigados, limiteDeItensLigados } from '../regras/op2/preco-do-nex.ts';
import { armasNasMaos } from '../regras/op2/maos.ts';
import {
  IDS_DAS_PERICIAS_OP2,
  IDS_DOS_ATRIBUTOS_OP2,
  PERICIAS_OP2,
  type PericiaOp2,
} from '../regras/op2/pericias.ts';

/**
 * A versão da ficha. 2: as mãos e os vestidos (Cap. 3) passaram a valer; as fichas da versão 1
 * chegam com as armas nas mãos (`daVersao1`).
 */
export const VERSAO_DA_FICHA_OP2 = 2;
export const IMPETO_MAXIMO = 3;
export const IMPETO_MAXIMO_TRANSBORDANTE = 4;

export const PERFIS_OP2 = ['executor', 'analista', 'vigilante'] as const;
export type PerfilOp2 = (typeof PERFIS_OP2)[number];

export const esquemaAlvoDePasso = z.enum([...IDS_DOS_ATRIBUTOS_OP2, ...IDS_DAS_PERICIAS_OP2]);
export type AlvoDePasso = z.infer<typeof esquemaAlvoDePasso>;

/** Efeito que sobe ou desce um dado por um tempo, como "Machucado até o fim da cena". */
export const esquemaModificadorTemporario = z
  .object({
    alvo: esquemaAlvoDePasso,
    /** Quantos passos: −1 desce de d8 para d6; +1 sobe. */
    passos: z
      .int()
      .min(-4)
      .max(4)
      .refine((n) => n !== 0, { error: 'Um modificador muda pelo menos um passo.' }),
    /** De onde veio, para a ficha mostrar: "Machucado (falha crítica)". */
    origem: z.string().trim().min(1).max(80),
    /** Até quando vale. Por enquanto, só até o fim da cena. */
    duracao: z.literal('cena'),
  })
  .strict();
export type ModificadorTemporario = z.infer<typeof esquemaModificadorTemporario>;

export const esquemaItemDaFicha = z
  .object({
    id: z.string().min(1).max(40),
    nome: z.string().trim().min(1, { error: 'Dê um nome ao item.' }).max(80),
    descricao: z.string().max(500).default(''),
    espacos: z.number().min(0).max(20).default(1),
    // Daqui para baixo, tudo opcional (issue 239): as fichas de antes continuam válidas.
    categoria: z.string().trim().max(40).optional(),
    /** Os dados do item do mestre, preservados na entrega (Teste, Dano, Cura...). */
    dados: z.array(esquemaDadoDoItem).max(MAX_DADOS_DO_ITEM).optional(),
    /** Vestido ou empunhado. */
    equipado: z.boolean().optional(),
    /**
     * Item amaldiçoado (com maldição): quem carrega se ligou a ele (Cap. 6). Só ligado ele dá o
     * benefício; no máximo NEX + 1 itens ligados.
     */
    ligado: z.boolean().optional(),
    ...camposDaEstruturaDoItem,
  })
  .strict();
export type ItemDaFicha = z.infer<typeof esquemaItemDaFicha>;

export const esquemaAptidaoDaFicha = z
  .object({
    area: z.string().trim().min(1).max(40),
    dado: esquemaDado,
  })
  .strict();
export type AptidaoDaFicha = z.infer<typeof esquemaAptidaoDaFicha>;

const pericias = z
  .object(
    Object.fromEntries(PERICIAS_OP2.map((p) => [p.id, esquemaDado])) as Record<
      PericiaOp2,
      typeof esquemaDado
    >,
  )
  .strict();

const inteiro = (min: number, max: number, nome: string) =>
  z
    .int({ error: `${nome} precisa ser um número inteiro.` })
    .min(min, { error: `${nome} não pode ser menor que ${String(min)}.` })
    .max(max, { error: `${nome} não pode passar de ${String(max)}.` });

export const esquemaFichaOp2 = z
  .object({
    versao: z.literal(VERSAO_DA_FICHA_OP2),

    // Identidade
    nome: z.string().trim().min(1, { error: 'Dê um nome ao personagem.' }).max(60),
    nivel: inteiro(1, NIVEL_MAXIMO, 'O nível'),
    /** Texto livre na ficha em branco; as conhecidas (Técnico, Acadêmico...) trazem uma habilidade. */
    ocupacao: z.string().trim().max(40),
    perfil: z.enum(PERFIS_OP2, { error: 'Escolha Executor, Analista ou Vigilante.' }),
    idade: inteiro(0, 150, 'A idade').nullable(),
    origem: z.string().trim().max(60),

    // Dados
    atributos: z.object({ fisico: esquemaDado, mente: esquemaDado, emocao: esquemaDado }).strict(),
    pericias,
    modificadores: z.array(esquemaModificadorTemporario).max(20),

    // Recursos
    pv: inteiro(0, 999, 'O PV'),
    pvMax: inteiro(1, 999, 'O PV máximo'),
    pd: inteiro(0, 999, 'O PD'),
    pdMax: inteiro(1, 999, 'O PD máximo'),
    ajustePvPd: inteiro(-2, 2, 'O ajuste entre PV e PD').default(0),
    /**
     * Em quantos níveis acima do 1 os +2 foram para o PV (Cap. 5, "+2 pontos, em PV ou em PD"); os
     * outros foram para o PD. As fichas de antes ficam com 0: tudo no PD, até a pessoa escolher.
     */
    ganhosEmPv: inteiro(0, 9, 'Os níveis com +2 em PV').default(0),
    xp: inteiro(0, 99999, 'O XP').default(0),
    nex: inteiro(0, 10, 'O NEX').default(0),
    /** Barra do perfil (Ímpeto, Plano ou Reflexo): 0 a 3 (4 com Insistente no nível 7 ou Sentinela no 10). */
    impeto: inteiro(0, IMPETO_MAXIMO_TRANSBORDANTE, 'A barra de perfil'),
    /** O atributo que o Ímpeto (Executor) subiu nesta cena (gastando 3), ou nenhum. */
    impetoAtributo: z.enum(IDS_DOS_ATRIBUTOS_OP2).nullable(),
    /** Habilidades de "uma vez por cena" já usadas nesta cena, como "gambiarra". */
    usadasNaCena: z.array(z.string().min(1).max(40)).max(20),
    condicoes: z.array(z.string().min(1).max(40)).max(20).default([]),
    aptidoes: z.array(esquemaAptidaoDaFicha).max(6).default([]),
    /** Escolheu a opção Especializar (uma vez, a partir do nível 3 — Cap. 5): a habilidade da ocupação melhora. */
    especializado: z.boolean().default(false),
    /**
     * O caminho de perfil (Cap. 5), escolhido com a opção Caminho no nível 4 e seguido nos níveis
     * 7 e 10; nenhum até lá. As fichas de antes ficam sem caminho até o jogador escolher.
     */
    caminho: z
      .enum(IDS_DOS_CAMINHOS_DE_PERFIL, { error: 'Esse caminho não existe.' })
      .nullable()
      .default(null),
    /**
     * O caminho paranormal (Cap. 5): um só, aberto a qualquer perfil, junto com o de perfil. Cada
     * passo custa uma escolha de Transcender; `passosParanormais` diz até onde foi (1 a 3).
     */
    caminhoParanormal: z
      .enum(IDS_DOS_CAMINHOS_PARANORMAIS, { error: 'Esse caminho paranormal não existe.' })
      .nullable()
      .default(null),
    /** Os passos do caminho paranormal já tomados: 1º com NEX 2, 2º com NEX 4, 3º com NEX 6. */
    passosParanormais: inteiro(0, 3, 'Os passos do caminho paranormal').default(0),
    /** Marcas permanentes (casa, Cap. 7), pelo nome: "Mão trêmula", "Insônia"... */
    marcas: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
    /**
     * Morreu (v1.2, Cap. 4, "0 PV"): 3 falhas no Vigor ou uma execução, gravado pelo combate. O
     * personagem não entra mais em combate; só o mestre do caso desfaz.
     */
    morto: z.boolean().default(false),
    /**
     * O Esgotamento mental (d12) rolado ao ficar Perturbado (Cap. 4): vale enquanto o PD estiver
     * abaixo da metade (`esgotamentoAtivo`); a Sobrecarga (10) encarece habilidades e rituais.
     */
    esgotamento: z.int().min(1).max(12).nullable().default(null),
    /**
     * A afinidade com um elemento (Cap. 6): com NEX 3+, permanente. Rituais dele custam 1 PD a menos
     * e não pedem kit; os do elemento que vence o seu custam +1, e o dano dele dobra.
     */
    afinidade: z
      .enum(ELEMENTOS_DOS_COMPONENTES, {
        error: 'A afinidade é com Sangue, Morte, Conhecimento ou Energia.',
      })
      .nullable()
      .default(null),
    /**
     * Os rituais que o personagem conhece (#236), pelo id dos 28 do livro (Cap. 6). O limite (a face
     * do dado de Mente) e o NEX de cada círculo ficam com a tela da ficha e com o conjurar.
     */
    rituais: z
      .array(
        z.string().refine((id) => RITUAIS_OP2.some((r) => r.id === id), {
          error: 'Esse ritual não existe.',
        }),
      )
      .max(12, { error: 'No máximo 12 rituais.' })
      .default([]),
    /**
     * Os poderes paranormais (Cap. 6), pelo id dos 12 do livro: o II de um elemento exige o I; o
     * III exige o II e NEX 3. Aprendidos ao Transcender (o Ocultista pode começar com um I).
     */
    poderes: z
      .array(
        z.string().refine((id) => PODERES_PARANORMAIS_OP2.some((p) => p.id === id), {
          error: 'Esse poder não existe.',
        }),
      )
      .max(12)
      .default([]),
    /** A sessão em que usou Adiar a morte (uma vez por sessão); nula se nunca. */
    adiouAMorteNaSessao: z.int().min(0).nullable().default(null),
    /**
     * O preço do NEX (Cap. 5): as Disciplinas DT 10 que as transcendências a partir do NEX 5 ainda
     * pedem. O servidor soma quando o NEX sobe; cada teste tira uma.
     */
    disciplinasDoNex: z.int().min(0).max(20).default(0),
    /** Os PD máximos perdidos nas Disciplinas da transcendência: o recálculo dos máximos os tira. */
    pdPerdidoNoNex: z.int().min(0).max(80).default(0),

    itens: z.array(esquemaItemDaFicha).max(100),
    anotacoes: z.string().max(20000),
    /** Quem rola: o app (virtual) ou o jogador, que informa os valores (físico). */
    modoDados: z.enum(['virtual', 'fisico']),
  })
  .strict()
  .superRefine((f, ctx) => {
    if (f.ganhosEmPv > Math.max(0, f.nivel - 1)) {
      ctx.addIssue({
        code: 'custom',
        path: ['ganhosEmPv'],
        message: 'Os níveis com +2 em PV não podem passar dos níveis acima do 1.',
      });
    }
    if (f.afinidade !== null && f.nex < NEX_DA_AFINIDADE) {
      ctx.addIssue({
        code: 'custom',
        path: ['afinidade'],
        message: `A afinidade vem com NEX ${String(NEX_DA_AFINIDADE)}.`,
      });
    }
    if (f.caminhoParanormal === null && f.passosParanormais > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['passosParanormais'],
        message: 'Escolha o caminho paranormal dos passos.',
      });
    }
    if (f.caminhoParanormal !== null && f.passosParanormais === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['passosParanormais'],
        message: 'O caminho paranormal começa no 1º passo.',
      });
    }
    if (f.passosParanormais > passosPeloNex(f.nex)) {
      const nex = NEX_DO_PASSO[f.passosParanormais as 1 | 2 | 3];
      ctx.addIssue({
        code: 'custom',
        path: ['passosParanormais'],
        message: `O ${String(f.passosParanormais)}º passo do caminho paranormal exige NEX ${String(nex)}.`,
      });
    }
    if (f.pv > f.pvMax) {
      ctx.addIssue({ code: 'custom', path: ['pv'], message: 'O PV não pode passar do máximo.' });
    }
    if (f.pd > f.pdMax) {
      ctx.addIssue({ code: 'custom', path: ['pd'], message: 'O PD não pode passar do máximo.' });
    }
    if (f.impetoAtributo !== null && f.perfil !== 'executor') {
      ctx.addIssue({
        code: 'custom',
        path: ['impetoAtributo'],
        message: 'Apenas o Executor (Ímpeto) sobe atributo gastando 3 espaços da barra.',
      });
    }
    if (f.caminho !== null && !caminhosDoPerfil(f.perfil).some((c) => c.id === f.caminho)) {
      ctx.addIssue({
        code: 'custom',
        path: ['caminho'],
        message: 'Esse caminho é de outro perfil.',
      });
    }
    if (new Set(f.poderes).size !== f.poderes.length) {
      ctx.addIssue({ code: 'custom', path: ['poderes'], message: 'Esse poder já está na ficha.' });
    }
    // Só chega aqui com poderes que existem: o id desconhecido já foi recusado no campo.
    for (const poder of PODERES_PARANORMAIS_OP2.filter((p) => f.poderes.includes(p.id))) {
      const falta = faltaParaOPoder(f, poder);
      if (falta) ctx.addIssue({ code: 'custom', path: ['poderes'], message: falta });
    }
    if (new Set(f.rituais).size !== f.rituais.length) {
      ctx.addIssue({ code: 'custom', path: ['rituais'], message: 'Esse ritual já está na ficha.' });
    }
    if (itensLigados(f.itens) > limiteDeItensLigados(f.nex)) {
      ctx.addIssue({
        code: 'custom',
        path: ['itens'],
        message: `Com NEX ${String(f.nex)}, você se liga a no máximo ${String(limiteDeItensLigados(f.nex))} itens amaldiçoados.`,
      });
    }
    const ids = f.itens.map((i) => i.id);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: 'custom', path: ['itens'], message: 'Dois itens com o mesmo id.' });
    }
  });

export type FichaOp2 = z.infer<typeof esquemaFichaOp2>;
export type FichaOp2Entrada = z.input<typeof esquemaFichaOp2>;

/** A versão escrita na ficha guardada; indefinida quando não há. */
export const versaoDaFicha = (json: unknown): unknown =>
  typeof json === 'object' && json !== null && 'versao' in json ? json.versao : undefined;

/**
 * Da versão 1 para a 2: na 1, "equipado" não mudava nada e quase ninguém marcava as armas; na 2,
 * só a arma nas mãos ataca (Cap. 3). As armas vão para as mãos, até as duas encherem.
 */
export const daVersao1 = (ficha: FichaOp2): FichaOp2 => ({
  ...ficha,
  itens: armasNasMaos(ficha.itens),
});

/**
 * Lê uma ficha guardada, de qualquer versão, e devolve a versão atual validada. Cada versão antiga
 * tem aqui o seu passo de conversão; a ficha só grava a versão nova quando é salva de novo, e a
 * marca da versão impede que o passo rode duas vezes.
 */
export function migrarFicha(json: unknown): FichaOp2 {
  const versao = versaoDaFicha(json);
  if (versao === 1 && typeof json === 'object') {
    return daVersao1(esquemaFichaOp2.parse({ ...json, versao: VERSAO_DA_FICHA_OP2 }));
  }
  if (versao !== VERSAO_DA_FICHA_OP2) {
    throw new Error(
      `Versão de ficha desconhecida: ${versao === undefined ? 'nenhuma' : JSON.stringify(versao)}`,
    );
  }
  return esquemaFichaOp2.parse(json);
}
