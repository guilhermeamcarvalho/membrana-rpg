// Ataque, reação e dano · Livro de Regras da Mesa v1.2 (Cap. 4, "Combate"; resumo em
// docs/regras-do-jogo.md). Corpo a corpo: Luta contra a reação do alvo (Esquivar com Acrobacia ou
// Revidar com Luta) ou contra DT 7 (sem reação, ou Bloqueando com escudo). À distância: Pontaria
// contra DT 7 (8 contra quem tem Patrulha; 10 com cobertura parcial), sem esquiva nem revide;
// Bloquear ainda vale. O dano segue
// a ordem oficial de `calcularDano`. Alvo indefeso (dormindo, amarrado, desmaiado): corpo a corpo ou
// tiro à queima-roupa (alvo ao seu lado) acerta sem DT, com dano igual à soma dos dois dados do
// teste + bônus da arma; um tiro de mais longe continua contra DT 7.
import {
  calcularDano,
  DT_ATAQUE_BLOQUEADO,
  REDUCAO_ESCUDO_BLOQUEAR,
  REDUCAO_ESCUDO_PASSIVA,
} from './combate.ts';
import type { FichaOp2, ItemDaFicha } from '../../schemas/ficha-op2.ts';
import { itemVestido, MAX_VESTIDOS } from './carga.ts';
import type { Dado } from '../dados.ts';
import type { PenalidadeDeCondicao } from './condicoes-no-combate.ts';
import type { ExtraDeTeste, Veredito } from './teste.ts';
import { comSobrecarga } from './vida.ts';
import { beneficioDoItem } from './preco-do-nex.ts';
import type { ElementoOp2 } from './paranormal.ts';
import {
  textoDosDadosDoItem,
  type AcaoDoItem,
  type AlcanceDoItem,
  type DadoDoItem,
  type PassivoDoItem,
} from '../../schemas/itens.ts';

/** Até onde a arma alcança: corpo a corpo (1 ou 2 quadrados) ou uma faixa de tiro. */
export type AlcanceDaArma = 'corpo' | 'curto' | 'medio' | 'longo';

/** As faixas de tiro em quadrados (Cap. 3, "Armas"; 1 quadrado = 1,5 m). */
export const QUADRADOS_DO_ALCANCE = { curto: 6, medio: 20, longo: 60 } as const;

/** DT do tiro com o alvo em cobertura parcial. */
export const DT_COBERTURA_PARCIAL = 10;

/** Patrulha (Policial, Cap. 1): "tiros contra você precisam de DT 8 em vez de 7". */
export const DT_DO_TIRO_CONTRA_PATRULHA = 8;

/**
 * A DT do ataque quando não há teste oposto (sem reação, ou Bloqueando): corpo a corpo, 7; tiro,
 * 7, ou 8 contra quem tem Patrulha; com cobertura parcial, a DT do tiro sobe para 10.
 */
export function dtDoAtaque(
  arma: Pick<ArmaOp2, 'alcance'>,
  { cobertura = false, patrulha = false }: { cobertura?: boolean; patrulha?: boolean } = {},
): number {
  if (!ehADistancia(arma)) return DT_ATAQUE_BLOQUEADO;
  if (cobertura) return DT_COBERTURA_PARCIAL;
  return patrulha ? DT_DO_TIRO_CONTRA_PATRULHA : DT_ATAQUE_BLOQUEADO;
}

/** Folga, em quadrados, para o vizinho na diagonal (≈1,41) contar como colado. */
const FOLGA_DO_CORPO_A_CORPO = 0.5;

export interface ArmaOp2 {
  nome: string;
  /** O dano parte da rolagem alta (armas) ou da baixa (desarmado). */
  base: 'RA' | 'RB';
  bonus: number;
  alcance: AlcanceDaArma;
  /** Corpo a corpo: 1 quadrado, ou 2 nas armas Longas. Sem uso nas de tiro. */
  quadrados: number;
  /** Dispersa: metade do dano além do alcance curto. */
  dispersa: boolean;
  /** O item de onde a arma veio, quando o ataque gasta carga dele (Rajada). */
  itemId?: string;
  /** Atacar gasta uma carga do item (issue 240). */
  consomeCarga?: boolean;
  /** Rajada da arma Automática (Cap. 3): +d6 no ataque. */
  rajada?: true;
  /** Sonífero (Cap. 3): não causa dano; quem perde faz Vigor DT 10 (dorme ou fica Exposto). */
  sonifero?: true;
  /** Taser (Cap. 3, issue 241): ataque corpo a corpo sem dano + Vigor DT 10. */
  taser?: true;
  /** Precisa (Cap. 3): "quando o ataque é um sucesso crítico, some +d6 ao dano". */
  precisa?: true;
  /** Pesada (Cap. 3): "−1 passo na sua esquiva enquanto empunhar a arma". */
  pesada?: true;
  /** Mira (Cap. 3): "se você não se mover na rodada, a ação menor de mirar dá +1 passo em Pontaria". */
  mira?: true;
  /** O elemento do dano (arma amaldiçoada): quem tem afinidade vencida por ele sofre o dobro. */
  elemento?: ElementoOp2;
  /** O ataque é um poder paranormal (Toque do tempo): paga o PD dele ao declarar. */
  poder?: string;
  /** O dano são só estes d6 (Toque do tempo: 2d6), sem a RA nem a RB. */
  d6DoPoder?: number;
  /** O dano ignora a proteção (e o escudo) do alvo. */
  ignoraProtecao?: true;
}

/** Toque do tempo (Morte II, Cap. 6): Luta contra a esquiva, 2d6 de dano ignorando a proteção. */
export const TOQUE_DO_TEMPO: ArmaOp2 = {
  nome: 'Toque do tempo',
  base: 'RB',
  bonus: 0,
  alcance: 'corpo',
  quadrados: 1,
  dispersa: false,
  elemento: 'morte',
  poder: 'toque-do-tempo',
  d6DoPoder: 2,
  ignoraProtecao: true,
};

export const DESARMADO: ArmaOp2 = {
  nome: 'Desarmado',
  base: 'RB',
  bonus: 0,
  alcance: 'corpo',
  quadrados: 1,
  dispersa: false,
};

export const ehADistancia = (arma: Pick<ArmaOp2, 'alcance'>) => arma.alcance !== 'corpo';

const DANO_NO_TEXTO = /Dano:\s*(RA|RB)\s*(?:([+\-−])\s*(\d{1,2}))?/i;
const ALCANCE_NO_TEXTO = /Alcance\s+(curto|m[ée]dio|longo|(\d{1,2})\s*quadrados?)/i;

/**
 * O que o combate lê de um item da ficha. Com a estrutura (issue 239), as ações de atacar e o
 * passivo; sem ela (itens de antes), o que estiver escrito na descrição e nos dados.
 */
export interface ItemParaOCombate {
  id?: string | undefined;
  nome: string;
  descricao: string;
  dados?: readonly DadoDoItem[] | undefined;
  acoes?: readonly AcaoDoItem[] | undefined;
  passivo?: PassivoDoItem | undefined;
  equipado?: boolean | undefined;
  vestido?: boolean | undefined;
  /** Amaldiçoado sem a ligação (Cap. 6), o item não é arma nem protege. */
  maldicao?: ItemDaFicha['maldicao'];
  ligado?: boolean | undefined;
}

/**
 * Lê uma arma do texto de um item da ficha: os dados do catálogo escritos na descrição ("Cat. I ·
 * Alcance curto · Barulho · Dano: RA+3") ou nos dados do item. Sem "Dano: RA/RB", não é arma.
 */
export function armaDoItem(item: ItemParaOCombate): ArmaOp2 | null {
  const dados = item.dados ? textoDosDadosDoItem(item.dados) : '';
  const texto = dados ? `${item.descricao} · ${dados}` : item.descricao;
  const dano = DANO_NO_TEXTO.exec(texto);
  if (!dano) return null;
  const [, base = 'RA', sinal, numero] = dano;
  const valor = Number(numero ?? 0);
  const bonus = sinal === '+' || valor === 0 ? valor : -valor;
  const alcance = ALCANCE_NO_TEXTO.exec(texto);
  const faixa = alcance?.[1]?.toLowerCase();
  const arma: ArmaOp2 = {
    nome: item.nome,
    base: base.toUpperCase() === 'RB' ? 'RB' : 'RA',
    bonus,
    alcance: 'corpo',
    quadrados: 1,
    dispersa: /Dispersa/i.test(texto),
    ...(/\bPrecisa\b/i.test(texto) && { precisa: true }),
    ...(/\bPesada\b/i.test(texto) && { pesada: true }),
    ...(/\bMira\b/i.test(texto) && { mira: true }),
  };
  if (alcance?.[2]) return { ...arma, quadrados: Number(alcance[2]) };
  if (faixa === 'curto' || faixa === 'longo') return { ...arma, alcance: faixa };
  if (faixa) return { ...arma, alcance: 'medio' };
  return arma;
}

type AcaoDeAtacar = Extract<AcaoDoItem, { tipo: 'atacar' }>;

/**
 * A ação é a rajada da arma Automática. As fichas de antes da marca `rajada` (issue 240) tinham a
 * ação "Rajada" automática que gasta carga: ela continua valendo como rajada.
 */
function ehRajada(acao: AcaoDeAtacar): boolean {
  if (acao.rajada !== undefined) return acao.rajada;
  return (
    acao.nome.trim().toLowerCase() === 'rajada' &&
    acao.consomeCarga === true &&
    (acao.propriedades?.includes('automatica') ?? false)
  );
}

/** A arma de uma ação de atacar do item. O schema garante o dano em RA/RB com bônus. */
export function armaDaAcao(nome: string, acao: AcaoDeAtacar): ArmaOp2 {
  // "RA+3", "RA-1" ou "RB": a base nas duas letras, o bônus no resto. O Sonífero não tem dano.
  const dano = acao.dano ?? 'RA';
  const base = dano.startsWith('RB') ? 'RB' : 'RA';
  const bonus = Number(dano.slice(2) || 0);
  const alcance: AlcanceDaArma =
    acao.alcance === 'corpo-a-corpo' || acao.alcance === '2-quadrados' ? 'corpo' : acao.alcance;
  return {
    nome,
    base,
    bonus,
    alcance,
    quadrados: acao.alcance === '2-quadrados' ? 2 : 1,
    dispersa: acao.propriedades?.includes('dispersa') ?? false,
    ...(ehRajada(acao) && { rajada: true }),
    ...(acao.propriedades?.includes('sonifero') && { sonifero: true }),
    ...(acao.propriedades?.includes('precisa') && { precisa: true }),
    ...(acao.propriedades?.includes('pesada') && { pesada: true }),
    ...(acao.propriedades?.includes('mira') && { mira: true }),
    ...(acao.elemento && { elemento: acao.elemento as ElementoOp2 }),
  };
}

/** Taser (Cap. 3): ataque corpo a corpo sem dano; acertando, o alvo faz Vigor DT 10. */
export const DT_DO_TASER = 10;

/** Ação de efeito tático no modelo do Taser (corpo a corpo, Vigor, Paralisado). */
export function ehAcaoTaser(acao: AcaoDoItem): acao is Extract<AcaoDoItem, { tipo: 'efeito' }> {
  return (
    acao.tipo === 'efeito' &&
    acao.alvo === 'unico' &&
    acao.alcance === 'corpo-a-corpo' &&
    acao.resistencia?.periciaId === 'vigor' &&
    acao.condicao?.condicaoId === 'paralisado'
  );
}

/** Converte o alcance de um item tático em arma sintética para mira e validação de alcance. */
export function armaDoAlcanceDoItem(nome: string, alcance?: AlcanceDoItem): ArmaOp2 {
  const faixa: AlcanceDaArma =
    !alcance || alcance === 'corpo-a-corpo' || alcance === '2-quadrados' ? 'corpo' : alcance;
  return {
    nome,
    base: 'RB',
    bonus: 0,
    alcance: faixa,
    quadrados: alcance === '2-quadrados' ? 2 : 1,
    dispersa: false,
  };
}

/** O dado a mais que a arma dá ao ataque: a rajada soma +d6 (Cap. 3, "Automática"). */
export function extrasDaArma(arma: Pick<ArmaOp2, 'rajada'>): ExtraDeTeste[] {
  return arma.rajada ? [{ tipo: 'd6', origem: 'Rajada' }] : [];
}

/** O caminho e o nível que as habilidades do Atirador de elite (Cap. 5) pedem. */
type FichaDoAtirador = Pick<FichaOp2, 'caminho' | 'nivel'>;

/**
 * Mira de elite (Atirador de elite, nível 4): "Toda arma de disparo ou arremesso tem a propriedade
 * Mira para você, e mirar também dá +1 de dano."
 */
export const temMiraDeElite = (ficha: FichaDoAtirador | null): boolean =>
  ficha?.caminho === 'atirador-de-elite' && ficha.nivel >= 4;

/** Disparo letal (Atirador de elite, nível 7): "Depois de mirar, gaste 1 PD: o tiro causa +d6 de dano." */
export const temDisparoLetal = (ficha: FichaDoAtirador | null): boolean =>
  ficha?.caminho === 'atirador-de-elite' && ficha.nivel >= 7;

/** O PD que o Disparo letal custa. */
export const CUSTO_DO_DISPARO_LETAL = 1;

/** O Disparo letal com a Sobrecarga (Esgotamento mental 10): +1 PD, como toda habilidade. */
export const custoDoDisparoLetal = (ficha: FichaOp2 | null): number =>
  ficha ? comSobrecarga(ficha, CUSTO_DO_DISPARO_LETAL) : CUSTO_DO_DISPARO_LETAL;

/** Dá para mirar com a arma: ela tem Mira, ou é de tiro nas mãos de quem tem Mira de elite. */
export const podeMirar = (
  arma: Pick<ArmaOp2, 'mira' | 'alcance'>,
  ficha: FichaDoAtirador | null,
): boolean => arma.mira === true || (ehADistancia(arma) && temMiraDeElite(ficha));

/** O +1 passo em Pontaria de quem mirou (Cap. 3, "Mira"), como os passos da rolagem. */
export const PASSO_DA_MIRA: PenalidadeDeCondicao = {
  condicaoId: 'mira',
  nome: 'Mirou',
  passos: 1,
  dado: 'pericia',
};

/** Um dado de dano que se rola junto com o ataque e só entra no cálculo do dano. */
export interface DadoDeDano {
  tipo: 'd6';
  origem: string;
  /** Só é pedido se o ataque sair um sucesso crítico (Arma Precisa). */
  soNoCritico?: true;
}

/**
 * Os dados de dano que o ataque pode pedir, nesta ordem: os d6 do poder, o d6 da Arma Precisa (só
 * no crítico), o do Disparo letal, o da Fúria rubra e os dos rituais ativos (`extras`). Os pedidos
 * de fato saem de `dadosDeDanoPedidos`.
 */
export function dadosDeDanoDoAtaque(
  arma: Pick<ArmaOp2, 'precisa' | 'd6DoPoder'> & { nome?: string },
  {
    disparoLetal = false,
    furiaRubra = false,
    extras = [],
  }: {
    disparoLetal?: boolean;
    furiaRubra?: boolean | undefined;
    extras?: readonly DadoDeDano[];
  } = {},
): DadoDeDano[] {
  return [
    ...Array.from({ length: arma.d6DoPoder ?? 0 }, () => ({
      tipo: 'd6' as const,
      origem: arma.nome ?? 'Poder',
    })),
    ...(arma.precisa ? [{ tipo: 'd6', origem: 'Arma Precisa', soNoCritico: true } as const] : []),
    ...(disparoLetal ? [{ tipo: 'd6', origem: 'Disparo letal' } as const] : []),
    // Fúria rubra (Sangue II, Cap. 6): +d6 de dano em todo ataque até o fim da cena.
    ...(furiaRubra ? [{ tipo: 'd6', origem: 'Fúria rubra' } as const] : []),
    ...extras,
  ];
}

/**
 * Os dados de dano que o ataque pede, conforme o teste: o da Arma Precisa só aparece no crítico.
 * Os valores vão em `dados.dano`, nesta ordem.
 */
export const dadosDeDanoPedidos = (dados: readonly DadoDeDano[], critico: boolean): DadoDeDano[] =>
  dados.filter((d) => !d.soNoCritico || critico);

/** Um bônus de dano do golpe, para o cálculo mostrar de onde veio. */
export interface BonusDoGolpe {
  origem: string;
  valor: number;
}

/**
 * Os bônus de dano do golpe: os dados de dano rolados (Arma Precisa, Disparo letal, rituais), o +1
 * da Mira de elite, quando mirou, e os fixos dos rituais ativos (Arma atroz, Ódio incontrolável).
 */
export function bonusDoGolpe(
  dados: readonly DadoDeDano[],
  valores: readonly number[],
  {
    miraDeElite = false,
    fixos = [],
  }: { miraDeElite?: boolean; fixos?: readonly BonusDoGolpe[] } = {},
): BonusDoGolpe[] {
  return [
    ...dados.map((d, i) => ({ origem: d.origem, valor: valores[i] ?? 0 })),
    ...(miraDeElite ? [{ origem: 'Mira de elite', valor: 1 }] : []),
    ...fixos,
  ];
}

/** Os itens equipados (empunhados) têm uma arma Pesada. */
export function empunhaArmaPesada(itens: readonly ItemParaOCombate[]): boolean {
  return itens.some(
    (item) => item.equipado === true && armasDosItens([item]).some((a) => a.pesada),
  );
}

/** Pesada: "−1 passo na sua esquiva enquanto empunhar a arma" (Cap. 3). */
export const PENALIDADE_DA_ARMA_PESADA: PenalidadeDeCondicao = {
  condicaoId: 'arma-pesada',
  nome: 'Arma pesada',
  passos: -1,
  dado: 'pericia',
};

/** O que a arma pesada empunhada tira da esquiva; nada nas outras reações. */
export function penalidadesDaArmaNaReacao(
  defensor: { armaPesada?: boolean | undefined },
  reacao: ReacaoOp2,
  ignorar: readonly string[] = [],
): PenalidadeDeCondicao[] {
  if (reacao !== 'esquivar' || !defensor.armaPesada) return [];
  return ignorar.includes(PENALIDADE_DA_ARMA_PESADA.condicaoId) ? [] : [PENALIDADE_DA_ARMA_PESADA];
}

/**
 * As armas que a ficha carrega, sempre começando pelo desarmado. Um item com ações de atacar dá
 * uma arma por ação ("Fuzil (Rajada)"); sem elas, vale o texto do item.
 */
export function armasDosItens(itens: readonly ItemParaOCombate[]): ArmaOp2[] {
  const armas = itens.filter(beneficioDoItem).flatMap((item) => {
    const ataques = (item.acoes ?? []).filter((a): a is AcaoDeAtacar => a.tipo === 'atacar');
    const tasers = (item.acoes ?? []).filter(ehAcaoTaser);
    if (ataques.length === 0 && tasers.length === 0) {
      const arma = armaDoItem(item);
      return arma ? [arma] : [];
    }
    const lista: ArmaOp2[] = [];
    for (const acao of item.acoes ?? []) {
      if (acao.tipo === 'atacar') {
        const arma = armaDaAcao(
          ataques.length === 1 ? item.nome : `${item.nome} (${acao.nome})`,
          acao,
        );
        const precisaId = acao.consomeCarga || item.maldicao?.gatilho === 'fim-da-cena';
        lista.push({
          ...arma,
          ...(precisaId && item.id ? { itemId: item.id } : {}),
          ...(acao.consomeCarga && item.id ? { consomeCarga: true } : {}),
        });
      } else if (ehAcaoTaser(acao)) {
        const arma: ArmaOp2 = {
          nome:
            tasers.length === 1 && ataques.length === 0 ? item.nome : `${item.nome} (${acao.nome})`,
          base: 'RB',
          bonus: 0,
          alcance: 'corpo',
          quadrados: 1,
          dispersa: false,
          taser: true,
          ...(acao.consomeCarga && item.id ? { itemId: item.id, consomeCarga: true } : {}),
        };
        lista.push(arma);
      }
    }
    return lista;
  });
  return [DESARMADO, ...armas];
}

const REDUCAO_NO_TEXTO = /Redu[çc][ãa]o de dano\s*\+?(\d{1,2})/i;
const ehEscudo = (item: { nome: string }) => /^escudo\b/i.test(item.nome.trim());

/**
 * A proteção que os itens dão: a maior redução de dano entre as proteções (não se somam) e se há
 * escudo, que entra à parte (1 passivo, 3 ao Bloquear). O passivo do item vale sobre o texto, e
 * só com o item equipado (issue 240); os itens de antes, só com texto, valem sempre. Dos vestidos,
 * só os 4 primeiros contam (Cap. 3).
 */
export function protecaoDosItens(itens: readonly ItemParaOCombate[]): {
  protecao: number;
  escudo: boolean;
} {
  let protecao = 0;
  let escudo = false;
  let vestidos = 0;
  for (const item of itens) {
    if (item.equipado === true && itemVestido(item) && ++vestidos > MAX_VESTIDOS) continue;
    if (!beneficioDoItem(item)) continue;
    if (item.passivo) {
      if (item.equipado !== true) continue;
      escudo ||= item.passivo.escudo ?? false;
      protecao = Math.max(protecao, item.passivo.protecao ?? 0);
      continue;
    }
    if (ehEscudo(item)) {
      escudo = true;
      continue;
    }
    const reducao = REDUCAO_NO_TEXTO.exec(item.descricao);
    if (reducao) protecao = Math.max(protecao, Number(reducao[1]));
  }
  return { protecao, escudo };
}

/** Como o alvo reage ao ataque. */
export type ReacaoOp2 = 'esquivar' | 'revidar' | 'bloquear' | 'nenhuma';

export const NOMES_DAS_REACOES: Record<ReacaoOp2, string> = {
  esquivar: 'Esquivar',
  revidar: 'Revidar',
  bloquear: 'Bloquear',
  nenhuma: 'Não reagir',
};

/** A perícia do teste de cada reação; sem teste, nula. */
export const periciaDaReacao = (reacao: ReacaoOp2): 'acrobacia' | 'luta' | null =>
  reacao === 'esquivar' ? 'acrobacia' : reacao === 'revidar' ? 'luta' : null;

/**
 * As reações que valem para o alvo. Quem não age (incapacitado, inconsciente) não reage; tiro não
 * se esquiva nem se revida; Bloquear pede escudo; as condições tiram o resto (Cap. 4, p. 29).
 * Uma reação por rodada (Cap. 4, "Turno"): quem já reagiu nesta rodada fica sem reação.
 */
export function reacoesPossiveis(alvo: {
  aDistancia: boolean;
  escudo: boolean;
  incapacitado: boolean;
  condicoes: readonly string[];
  /** Já gastou a reação desta rodada (revidou, esquivou ou bloqueou). */
  jaReagiu?: boolean | undefined;
  /** Fúria rubra (Cap. 6): até o fim da cena, não pode esquivar. */
  furiaRubra?: boolean | undefined;
}): ReacaoOp2[] {
  const c = new Set(alvo.condicoes);
  if (alvo.incapacitado || alvo.jaReagiu || c.has('inconsciente')) return ['nenhuma'];
  const lista: ReacaoOp2[] = [];
  const semEsquiva =
    c.has('cego') || c.has('paralisado') || c.has('surpreendido') || alvo.furiaRubra === true;
  if (!alvo.aDistancia && !semEsquiva) lista.push('esquivar');
  if (!alvo.aDistancia && !c.has('surpreendido')) lista.push('revidar');
  if (alvo.escudo) lista.push('bloquear');
  lista.push('nenhuma');
  return lista;
}

/**
 * O alvo está ao alcance? Corpo a corpo: colado (ou a 2 quadrados nas Longas). Tiro: dentro da
 * faixa da arma; a Dispersa vai até o médio, com metade do dano além do curto.
 */
export function alcanceDoAtaque(
  arma: ArmaOp2,
  distancia: number,
): { dentro: boolean; metade: boolean } {
  if (arma.alcance === 'corpo') {
    return { dentro: distancia <= arma.quadrados + FOLGA_DO_CORPO_A_CORPO, metade: false };
  }
  const curto = QUADRADOS_DO_ALCANCE.curto;
  if (arma.dispersa) {
    return { dentro: distancia <= QUADRADOS_DO_ALCANCE.medio, metade: distancia > curto };
  }
  return { dentro: distancia <= QUADRADOS_DO_ALCANCE[arma.alcance], metade: false };
}

/**
 * Os anéis de alcance da arma, para a mira no mapa (issue 238): a borda até onde `alcanceDoAtaque`
 * aceita, em quadrados. A Dispersa tem dois: dano cheio até o curto, metade até o médio.
 */
export function aneisDoAlcance(arma: ArmaOp2): { quadrados: number; metade: boolean }[] {
  if (arma.alcance === 'corpo') {
    return [{ quadrados: arma.quadrados + FOLGA_DO_CORPO_A_CORPO, metade: false }];
  }
  if (arma.dispersa) {
    return [
      { quadrados: QUADRADOS_DO_ALCANCE.curto, metade: false },
      { quadrados: QUADRADOS_DO_ALCANCE.medio, metade: true },
    ];
  }
  return [{ quadrados: QUADRADOS_DO_ALCANCE[arma.alcance], metade: false }];
}

/** O que importa de um teste rolado para resolver o ataque. */
export interface RolagemDoAtaque {
  total: number;
  ra: number;
  rb: number;
  veredito: Veredito;
  /** Os dados de cada lado, para o cartão do resultado mostrar "4 + 2" (o descartado riscado). */
  dados?: { tipo: Dado; valor: number; descartado: boolean }[];
  /** Os passos que as condições tiraram desta rolagem (#237): "Cego: −2 passos.". */
  penalidades?: string[];
}

/**
 * O alvo está indefeso (Cap. 4, "Situações comuns")? Quem não age: incapacitado ou Inconsciente.
 * Amarrado ou dormindo fora do combate, o mestre marca como incapacitado.
 */
export const alvoIndefeso = (alvo: { incapacitado: boolean; condicoes: readonly string[] }) =>
  alvo.incapacitado || alvo.condicoes.includes('inconsciente');

/** O id da penalidade de "só derrubar", para o mestre poder deixá-la de fora como as condições. */
export const ID_NAO_LETAL = 'nao-letal';

/**
 * Dano não letal (Cap. 4): "Antes de atacar, diga que quer só derrubar. Com armas, o ataque sofre
 * −1 passo; desarmado, não." Desarmado é o golpe que causa só a RB.
 */
export function penalidadeDoNaoLetal(
  arma: Pick<ArmaOp2, 'base'>,
  ignorar: readonly string[] = [],
): PenalidadeDeCondicao[] {
  if (arma.base === 'RB' || ignorar.includes(ID_NAO_LETAL)) return [];
  return [{ condicaoId: ID_NAO_LETAL, nome: 'Só derrubar', passos: -1, dado: 'pericia' }];
}

/** Tiro à queima-roupa: o alvo está ao seu lado (vizinho, inclusive na diagonal). */
export const aQueimaRoupa = (distancia: number | null) =>
  distancia !== null && distancia <= 1 + FOLGA_DO_CORPO_A_CORPO;

/**
 * O ataque acerta sem teste? Só contra alvo indefeso, no corpo a corpo ou à queima-roupa. Sem o
 * mapa (distância nula), o tiro não conta como queima-roupa: vai contra DT 7.
 */
export function acertoAutomatico(
  arma: Pick<ArmaOp2, 'alcance'>,
  distancia: number | null,
  indefeso: boolean,
): boolean {
  if (!indefeso) return false;
  return !ehADistancia(arma) || aQueimaRoupa(distancia);
}

/** O cálculo do dano, passo a passo, para mostrar na mesa. */
export interface CalculoMostrado {
  base: number;
  /** De onde veio a base: a RA, a RB ou a soma dos dois dados (acerto automático). */
  baseDe: 'RA' | 'RB' | 'dados';
  bonusArma: number;
  bonusDano: number;
  metade: boolean;
  /** Proteção do alvo, já com o escudo (1 passivo, 3 ao Bloquear); nula quando é segredo. */
  protecao: number | null;
  fracoAoElemento: boolean;
  /** Os bônus de dano do golpe que valeram (Precisa no crítico, Mira de elite, Disparo letal). */
  doGolpe?: { origem: string; valor: number }[];
  total: number;
}

export interface EntradaDoAtaque {
  reacao: ReacaoOp2;
  arma: ArmaOp2;
  /** Pele de cicatriz (Cap. 6): +2 de proteção contra este golpe. */
  protecaoDoPoder?: number;
  ataque: RolagemDoAtaque;
  /** O teste da reação (Esquivar ou Revidar); nulo nas outras. */
  defesa: RolagemDoAtaque | null;
  /** Revidar: a arma com que o alvo devolve. Sem ela, desarmado. */
  armaDoDefensor?: ArmaOp2;
  metade?: boolean;
  bonusDano?: number;
  fracoAoElemento?: boolean;
  /** Tiro contra alvo em cobertura parcial: DT 10. */
  cobertura?: boolean;
  /** O alvo tem Patrulha (Policial): tiro contra DT 8. */
  patrulhaDoAlvo?: boolean;
  protecaoDoDefensor?: number;
  escudoDoDefensor?: boolean;
  protecaoDoAtacante?: number;
  /** Alvo indefeso no corpo a corpo ou à queima-roupa: acerta sem DT (`acertoAutomatico`). */
  automatico?: boolean;
  /** Os bônus de dano do golpe de quem ataca (`bonusDoGolpe`); os de crítico só valem nele. */
  bonusDoGolpe?: readonly BonusDoGolpe[];
  /** Revidar: os bônus de dano do golpe de quem revida (Fúria rubra, rituais ativos). */
  bonusDoRevide?: readonly BonusDoGolpe[];
  /** Revidar: quem ataca é fraco ao elemento da arma de quem revida (afinidade, Cap. 6). */
  fracoNoRevide?: boolean;
}

export interface ResolucaoDoAtaque {
  /** O ataque acertou o alvo. */
  acertou: boolean;
  /** Quem sofre o dano: o alvo, o atacante (revide vencedor) ou ninguém. */
  sofre: 'alvo' | 'atacante' | null;
  /** A DT do ataque, quando não foi um teste oposto. */
  dt: number | null;
  calculo: CalculoMostrado | null;
  dano: number;
}

const ehCritico = (r: RolagemDoAtaque) => r.veredito === 'critico';

/**
 * Quem vence o teste oposto (Cap. 4): "Em empate, vence quem estava defendendo"; "quem tira
 * crítico vence, qualquer que seja o total. Se os dois tirarem, vence quem defende".
 */
function oposto(ataque: RolagemDoAtaque, defesa: RolagemDoAtaque): 'ataque' | 'defesa' {
  if (ataque.veredito === 'falhaCritica' || ehCritico(defesa)) return 'defesa';
  if (ehCritico(ataque)) return 'ataque';
  return ataque.total > defesa.total ? 'ataque' : 'defesa';
}

function calcular(
  rolagem: RolagemDoAtaque,
  arma: ArmaOp2,
  extras: { metade: boolean; bonusDano: number; protecao: number; fracoAoElemento: boolean },
  somaDosDados = false,
  doGolpe: readonly BonusDoGolpe[] = [],
): CalculoMostrado {
  // No acerto automático, o dano parte da soma dos dois dados do teste (a RA e a RB).
  const baseDe = somaDosDados ? 'dados' : arma.base;
  // O poder com dano próprio (Toque do tempo) não parte da rolagem: só os d6 dele.
  const base = arma.d6DoPoder
    ? 0
    : somaDosDados
      ? rolagem.ra + rolagem.rb
      : arma.base === 'RA'
        ? rolagem.ra
        : rolagem.rb;
  // Os bônus do golpe entram com os bônus de dano, no passo 1 da ordem do cálculo.
  // (O d6 da Arma Precisa só chega aqui se o ataque foi crítico: só então ele é pedido.)
  const valem = doGolpe.map(({ origem, valor }) => ({ origem, valor }));
  const total = calcularDano({
    base,
    bonusArma: arma.bonus,
    bonusDano: extras.bonusDano + valem.reduce((soma, b) => soma + b.valor, 0),
    metade: extras.metade,
    protecao: extras.protecao,
    fracoAoElemento: extras.fracoAoElemento,
  });
  return {
    base,
    baseDe,
    bonusArma: arma.bonus,
    ...extras,
    ...(valem.length > 0 && { doGolpe: valem }),
    total,
  };
}

/**
 * Resolve o ataque já rolado: quem acerta, quem sofre e quanto. O dardo Sonífero não causa dano
 * (Cap. 3): quando acerta, o alvo é que faz o Vigor DT 10 (`DT_DO_SONIFERO`), à parte.
 */
export function resolverAtaque(e: EntradaDoAtaque): ResolucaoDoAtaque {
  const r = resolverComDano(e);
  if ((e.arma.sonifero || e.arma.taser) && r.sofre === 'alvo') {
    return { ...r, calculo: null, dano: 0 };
  }
  return r;
}

/** O Vigor de quem o dardo Sonífero acertou (Cap. 3): falhou, dorme até o fim da cena; passou, Exposto por 1 rodada. */
export const DT_DO_SONIFERO = 10;

function resolverComDano(e: EntradaDoAtaque): ResolucaoDoAtaque {
  const escudo = e.escudoDoDefensor ?? false;
  const reducaoDoEscudo =
    e.reacao === 'bloquear' ? REDUCAO_ESCUDO_BLOQUEAR : escudo ? REDUCAO_ESCUDO_PASSIVA : 0;
  const noAlvo = {
    metade: e.metade ?? false,
    bonusDano: e.bonusDano ?? 0,
    // Toque do tempo ignora a proteção; Pele de cicatriz soma +2 a ela.
    protecao: e.arma.ignoraProtecao
      ? 0
      : (e.protecaoDoDefensor ?? 0) + reducaoDoEscudo + (e.protecaoDoPoder ?? 0),
    fracoAoElemento: e.fracoAoElemento ?? false,
  };
  const doGolpe = e.bonusDoGolpe ?? [];

  if (e.automatico) {
    const calculo = calcular(e.ataque, e.arma, noAlvo, true, doGolpe);
    return { acertou: true, sofre: 'alvo', dt: null, calculo, dano: calculo.total };
  }

  const oposta = e.reacao === 'esquivar' || e.reacao === 'revidar';
  if (oposta && e.defesa) {
    const vencedor = oposto(e.ataque, e.defesa);
    if (vencedor === 'ataque') {
      const calculo = calcular(e.ataque, e.arma, noAlvo, false, doGolpe);
      return { acertou: true, sofre: 'alvo', dt: null, calculo, dano: calculo.total };
    }
    // A defesa venceu (também no empate): na esquiva, ninguém sofre; no revide, ela fere.
    if (e.reacao === 'revidar') {
      const calculo = calcular(
        e.defesa,
        e.armaDoDefensor ?? DESARMADO,
        {
          metade: false,
          bonusDano: 0,
          protecao: e.protecaoDoAtacante ?? 0,
          fracoAoElemento: e.fracoNoRevide ?? false,
        },
        false,
        e.bonusDoRevide ?? [],
      );
      return { acertou: false, sofre: 'atacante', dt: null, calculo, dano: calculo.total };
    }
    return { acertou: false, sofre: null, dt: null, calculo: null, dano: 0 };
  }

  const dt = dtDoAtaque(e.arma, {
    cobertura: e.cobertura ?? false,
    patrulha: e.patrulhaDoAlvo ?? false,
  });
  const acertou =
    e.ataque.veredito !== 'falhaCritica' && (ehCritico(e.ataque) || e.ataque.total >= dt);
  if (!acertou) return { acertou: false, sofre: null, dt, calculo: null, dano: 0 };
  const calculo = calcular(e.ataque, e.arma, noAlvo, false, doGolpe);
  return { acertou: true, sofre: 'alvo', dt, calculo, dano: calculo.total };
}
