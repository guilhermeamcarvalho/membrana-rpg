// Carga e itens vestidos (Cap. 3, "Carga e uso"): o limite de espaços, a sobrecarga (−1 passo em
// testes de Físico, anda até 4 quadrados; acima do dobro, não sai do lugar) e o limite de 4 itens
// vestidos que dão benefício ao mesmo tempo.
import type { FichaOp2, ItemDaFicha } from '../../schemas/ficha-op2.ts';
import { faces } from '../dados.ts';

/**
 * Espaços para itens (Cap. 3): 5 + faces(Físico) (d6 → 11, d8 → 13, d10 → 15). Passar do limite
 * deixa sobrecarregado; passar do dobro impede movimento.
 */
export function espacosDeItens(atributos: FichaOp2['atributos']): number {
  return 5 + faces(atributos.fisico);
}

/** Soma dos espaços ocupados pelos itens. */
export function espacosOcupados(itens: readonly Pick<ItemDaFicha, 'espacos'>[]): number {
  return itens.reduce((soma, item) => soma + item.espacos, 0);
}

type Carregando = Pick<FichaOp2, 'atributos' | 'itens'>;

export function estaSobrecarregado(ficha: Carregando): boolean {
  return espacosOcupados(ficha.itens) > espacosDeItens(ficha.atributos);
}

export function imobilizadoPorCarga(ficha: Carregando): boolean {
  return espacosOcupados(ficha.itens) > espacosDeItens(ficha.atributos) * 2;
}

/** Sobrecarregado: "−1 passo em testes de Físico". */
export const PASSOS_DA_SOBRECARGA = 1;

/** Sobrecarregado: "move no máximo 4 quadrados". */
export const QUADRADOS_SOBRECARREGADO = 4;

/** Como a carga pesa: nada, sobrecarregado ou, acima do dobro, sem sair do lugar. */
export type EstadoDaCarga = 'normal' | 'sobrecarregado' | 'imobilizado';

export function estadoDaCarga(ficha: Carregando): EstadoDaCarga {
  if (imobilizadoPorCarga(ficha)) return 'imobilizado';
  return estaSobrecarregado(ficha) ? 'sobrecarregado' : 'normal';
}

/**
 * Quantos quadrados a carga deixa andar no turno: 0 imobilizado, 4 sobrecarregado; nulo quando a
 * carga não limita (vale o movimento normal).
 */
export function quadradosPelaCarga(estado: EstadoDaCarga): number | null {
  if (estado === 'imobilizado') return 0;
  return estado === 'sobrecarregado' ? QUADRADOS_SOBRECARREGADO : null;
}

/** O aviso da ficha e da mesa: "Sobrecarregado: −1 passo em Físico; anda até 4 quadrados." */
export function textoDaCarga(estado: EstadoDaCarga): string | null {
  if (estado === 'imobilizado') {
    return 'Carga acima do dobro do limite: não sai do lugar.';
  }
  return estado === 'sobrecarregado'
    ? `Sobrecarregado: −${String(PASSOS_DA_SOBRECARGA)} passo em Físico; anda até ${String(QUADRADOS_SOBRECARREGADO)} quadrados.`
    : null;
}

/** "Você recebe o benefício de no máximo 4 itens vestidos ao mesmo tempo." */
export const MAX_VESTIDOS = 4;

type Vestivel = Pick<ItemDaFicha, 'vestido' | 'passivo'>;

/**
 * O item é vestido (roupa, proteção, óculos), e não empunhado. Sem a marca (itens de antes dela),
 * vale a proteção: o que reduz dano e não é escudo se veste.
 */
export function itemVestido(item: Vestivel): boolean {
  if (item.vestido !== undefined) return item.vestido;
  return (item.passivo?.protecao ?? 0) > 0 && item.passivo?.escudo !== true;
}

/** Quantos itens vestidos estão equipados. */
export const vestidosEquipados = (itens: readonly (Vestivel & Pick<ItemDaFicha, 'equipado'>)[]) =>
  itens.filter((i) => i.equipado === true && itemVestido(i)).length;
