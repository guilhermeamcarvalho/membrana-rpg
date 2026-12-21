// Itens na mesa (issue 240): o que um item equipado faz na ficha (proteção, bônus e penalidades de
// perícia, luz), as ações que dá para usar e as cargas que elas gastam. Funções puras: o servidor
// aplica e grava, a aba Itens mostra o mesmo cálculo.
import type { ItemDaFicha } from '../../schemas/ficha-op2.ts';
import type { AcaoDoItem, DadoDoItem } from '../../schemas/itens.ts';
import { ErroDeRegra, faces, type Dado } from '../dados.ts';
import { itemVestido, MAX_VESTIDOS } from './carga.ts';
import { passivoValendo } from './maos.ts';
import { nomeDaPericia, type PericiaOp2 } from './pericias.ts';
import { beneficioDoItem } from './preco-do-nex.ts';
import type { ExtraDeTeste } from './teste.ts';

/** O que estas regras leem de um item. */
type Item = Pick<
  ItemDaFicha,
  'nome' | 'equipado' | 'vestido' | 'passivo' | 'acoes' | 'dados' | 'cargas' | 'maldicao' | 'ligado'
> & { descricao?: string | undefined };

/** Nas mãos ou no corpo (o jeito de carregar está em maos.ts). */
export const itemEquipado = (item: Pick<ItemDaFicha, 'equipado'>): boolean =>
  item.equipado === true;

export interface BonusDeItem {
  periciaId: PericiaOp2;
  dado: Dado;
  /** O nome do item, para o teste mostrar de onde veio o dado. */
  origem: string;
}

export interface PassivosAtivos {
  /** A maior proteção entre os itens equipados (proteções não se somam). */
  protecao: number;
  escudo: boolean;
  /** O maior alcance de luz entre os itens equipados; 0 sem luz. */
  luzQuadrados: number;
  bonus: BonusDeItem[];
  /** Quantos passos cada perícia desce, somando os itens. */
  penalidades: Partial<Record<PericiaOp2, number>>;
  /** Visão térmica (Óculos de visão térmica): ignora penalidades de escuridão e fumaça (issue 241). */
  visaoTermica: boolean;
  /** Nomes dos itens equipados que têm algum passivo. */
  itens: string[];
}

const EH_ISQUEIRO_OU_CHAMA = /\b(isqueiro|vela|tocha|lamparina)\b/i;
const EH_LUZ_LEVE = /\b(lanterna|celular)\b/i;
const EH_VISAO_TERMICA = /vis[aã]o\s+t[ée]rmica/i;
const TEXTO_VISAO_TERMICA = /anula penalidades por escurid[aã]o/i;

/**
 * Raio da luz acesa emitida pelo personagem (Lanterna 6 q, Celular 3 q, Isqueiro 2 q, issue 241).
 * Quando o item tem ação `alternar` (Acender / Apagar), só ilumina enquanto ligado. E só nas mãos
 * (ou no corpo): a lanterna acesa na mochila não clareia nada.
 */
export function luzAcesaDosItens(itens: readonly Item[]): number {
  let maximo = 0;
  for (const item of itens) {
    if (!beneficioDoItem(item) || !itemEquipado(item)) continue;
    const alternar = (item.acoes ?? []).filter((a) => a.tipo === 'alternar');
    if (alternar.length > 0) {
      const ligada = alternar.some((a) => a.ligado === true);
      if (!ligada) continue;
      if (item.passivo?.luzQuadrados) {
        maximo = Math.max(maximo, item.passivo.luzQuadrados);
      } else if (EH_ISQUEIRO_OU_CHAMA.test(item.nome)) {
        maximo = Math.max(maximo, 2);
      } else if (
        EH_LUZ_LEVE.test(item.nome) ||
        alternar.some((a) => a.ligado === true && /lanterna|acender/i.test(a.nome))
      ) {
        maximo = Math.max(maximo, 3);
      }
      continue;
    }
    if (item.passivo?.luzQuadrados) {
      maximo = Math.max(maximo, item.passivo.luzQuadrados);
    }
  }
  return maximo;
}

/**
 * Óculos de visão térmica vestido (dentro do limite de 4 vestidos) e ligado: anula penalidades
 * por escuridão e fumaça (issue 241).
 */
export function visaoTermicaAtiva(itens: readonly Item[]): boolean {
  let vestidos = 0;
  for (const item of itens) {
    if (!itemEquipado(item)) continue;
    if (itemVestido(item) && ++vestidos > MAX_VESTIDOS) continue;
    if (!beneficioDoItem(item)) continue;
    const ehTermica =
      EH_VISAO_TERMICA.test(item.nome) || TEXTO_VISAO_TERMICA.test(item.descricao ?? '');
    if (!ehTermica) continue;
    const alternar = (item.acoes ?? []).filter((a) => a.tipo === 'alternar');
    if (alternar.length === 0 || alternar.some((a) => a.ligado !== false)) return true;
  }
  return false;
}

/**
 * Os efeitos passivos dos itens nas mãos e no corpo, já combinados (o que só vai na mochila vale
 * por ser carregado). Dos vestidos, só os 4 primeiros contam ("o benefício de no máximo 4 itens
 * vestidos ao mesmo tempo", Cap. 3).
 */
export function passivosAtivos(itens: readonly Item[]): PassivosAtivos {
  const ativos: PassivosAtivos = {
    protecao: 0,
    escudo: false,
    luzQuadrados: 0,
    bonus: [],
    penalidades: {},
    visaoTermica: visaoTermicaAtiva(itens),
    itens: [],
  };
  let vestidos = 0;
  for (const item of itens) {
    const passivo = item.passivo;
    if (!passivoValendo(item)) continue;
    if (itemVestido(item) && ++vestidos > MAX_VESTIDOS) continue;
    if (!passivo) continue;
    // O peso do item amaldiçoado vale sempre; o benefício, só com a ligação (Cap. 6).
    for (const p of passivo.penalidades ?? []) {
      ativos.penalidades[p.periciaId] = (ativos.penalidades[p.periciaId] ?? 0) + p.passos;
    }
    if (!beneficioDoItem(item)) continue;
    ativos.itens.push(item.nome);
    ativos.protecao = Math.max(ativos.protecao, passivo.protecao ?? 0);
    ativos.escudo ||= passivo.escudo ?? false;
    ativos.luzQuadrados = Math.max(ativos.luzQuadrados, passivo.luzQuadrados ?? 0);
    if (passivo.bonusPericia) {
      ativos.bonus.push({ ...passivo.bonusPericia, origem: item.nome });
    }
  }
  return ativos;
}

/** Quantos passos os itens equipados tiram de uma perícia. */
export const penalidadeDosItens = (itens: readonly Item[], periciaId: PericiaOp2): number =>
  passivosAtivos(itens).penalidades[periciaId] ?? 0;

/**
 * O dado a mais que os itens equipados dão a um teste da perícia. "Bônus de itens não se somam:
 * num mesmo teste, só um item dá bônus" (Cap. 3, "Itens gerais"): vale o maior dado; no empate,
 * o primeiro item da lista. Vazio quando nenhum item ajuda.
 */
export function bonusDosItens(itens: readonly Item[], periciaId: PericiaOp2): ExtraDeTeste[] {
  let melhor: BonusDeItem | null = null;
  for (const b of passivosAtivos(itens).bonus) {
    if (b.periciaId !== periciaId) continue;
    if (!melhor || faces(b.dado) > faces(melhor.dado)) melhor = b;
  }
  return melhor ? [{ tipo: melhor.dado, origem: melhor.origem }] : [];
}

/** Os passivos numa lista curta, para o topo da aba Itens: "Proteção 2", "Furtividade −1". */
export function textoDosPassivos(ativos: PassivosAtivos): string[] {
  const partes: string[] = [];
  if (ativos.protecao > 0) partes.push(`Proteção ${String(ativos.protecao)}`);
  if (ativos.escudo) partes.push('Escudo');
  if (ativos.luzQuadrados > 0) partes.push(`Luz ${String(ativos.luzQuadrados)} quadrados`);
  if (ativos.visaoTermica) partes.push('Visão térmica (ignora escuridão e fumaça)');
  for (const b of ativos.bonus) partes.push(`${nomeDaPericia(b.periciaId)} +${b.dado}`);
  for (const [id, passos] of Object.entries(ativos.penalidades)) {
    partes.push(`${nomeDaPericia(id as PericiaOp2)} −${String(passos)}`);
  }
  return partes;
}

const ehDanoDeArma = (d: DadoDoItem) => /^R[AB]/.test(d.expressao);

/**
 * O que dá para fazer com o item: as ações dele ou, num item sem ações (os do mestre feitos antes
 * da estrutura), um "rolar" para cada dado que não seja dano de arma (RA/RB).
 */
export function acoesUsaveis(item: Pick<Item, 'acoes' | 'dados'>): AcaoDoItem[] {
  if (item.acoes && item.acoes.length > 0) return item.acoes;
  return (item.dados ?? [])
    .filter((d) => !ehDanoDeArma(d))
    .map((d) => ({ tipo: 'rolar', nome: d.rotulo, expressao: d.expressao }));
}

/** Se usar a ação gasta uma carga do item. */
export const acaoGastaCarga = (acao: AcaoDoItem): boolean =>
  'consomeCarga' in acao && acao.consomeCarga === true;

/** Se o item ainda tem carga para a ação (itens sem cargas sempre têm). */
export const temCargaPara = (item: Pick<Item, 'cargas'>, acao: AcaoDoItem): boolean =>
  !acaoGastaCarga(acao) || !item.cargas || item.cargas.atual > 0;

/** Gasta uma carga. Sem carga, recusa com a mensagem para a tela. */
export function gastarCarga<T extends Pick<Item, 'nome' | 'cargas'>>(item: T): T {
  if (!item.cargas) return item;
  if (item.cargas.atual <= 0) {
    throw new ErroDeRegra('cargas', `${item.nome} está sem carga.`);
  }
  return { ...item, cargas: { ...item.cargas, atual: item.cargas.atual - 1 } };
}

/** Devolve uma carga (desfazer um uso), sem passar do máximo. */
export function devolverCarga<T extends Pick<Item, 'cargas'>>(item: T): T {
  if (!item.cargas) return item;
  const atual = Math.min(item.cargas.atual + 1, item.cargas.maxima);
  return { ...item, cargas: { ...item.cargas, atual } };
}

/** Recarrega `quantidade` cargas, ou até o máximo quando ela não vem. */
export function recarregar<T extends Pick<Item, 'nome' | 'cargas'>>(
  item: T,
  quantidade?: number,
): T {
  if (!item.cargas) throw new ErroDeRegra('cargas', `${item.nome} não tem cargas.`);
  const { atual, maxima } = item.cargas;
  const nova = quantidade === undefined ? maxima : Math.min(atual + quantidade, maxima);
  return { ...item, cargas: { ...item.cargas, atual: nova } };
}

/** Itens que voltam a cada cena (Taser) e estão abaixo do máximo. */
const voltaNaCena = (item: Pick<Item, 'cargas'>) =>
  item.cargas?.recarga === 'cena' && item.cargas.atual < item.cargas.maxima;

/** Nova cena: recarrega os itens que voltam a cada cena. Devolve os nomes recarregados. */
export function recarregarItensDaCena<T extends Pick<Item, 'nome' | 'cargas'>>(
  itens: readonly T[],
): { itens: T[]; recarregados: string[] } {
  const recarregados = itens.filter(voltaNaCena).map((i) => i.nome);
  return {
    itens: itens.map((i) => (voltaNaCena(i) ? recarregar(i) : i)),
    recarregados,
  };
}

/** Liga ou desliga uma ação de alternar (acender a lanterna). */
export function alternarLigado<T extends Pick<Item, 'nome' | 'acoes'>>(
  item: T,
  acaoIndex: number,
): T {
  const acoes = item.acoes ?? [];
  const acao = acoes[acaoIndex];
  if (acao?.tipo !== 'alternar') {
    throw new ErroDeRegra('acaoIndex', `${item.nome} não tem essa ação de ligar e desligar.`);
  }
  return {
    ...item,
    acoes: acoes.map((a, i) => (i === acaoIndex ? { ...acao, ligado: acao.ligado !== true } : a)),
  };
}
