// A ponte entre a ficha e as regras: monta o teste de uma perícia e calcula PV e PD máximos.
import type { FichaOp2, ItemDaFicha } from '../../schemas/ficha-op2.ts';
import { faces, type Dado } from '../dados.ts';
import { idDoTexto } from './modificadores.ts';
import { dadoEfetivo, mudarPasso } from './passos.ts';
import { atributoDaPericia, type PericiaOp2 } from './pericias.ts';
import type { TesteOp2 } from './teste.ts';

export interface OpcoesDeRecursos {
  nivel?: number;
  ocupacao?: string;
  ajustePvPd?: number;
}

/**
 * Ordem 2 · Livro de Regras da Mesa v1.2 (Cap. 1, p. 11):
 * PV = 8 + face máxima do dado de Físico; PD = 28 − PV no nível 1, com ajuste opcional de ±2
 * entre PV e PD. A cada nível após o 1º, +2 pontos em PV ou PD (padrão +1 PV / +1 PD; nível 2
 * soma 30 entre PV e PD). Ocultista começa com −2 PD.
 */
export function maximosDeRecursos(
  atributos: FichaOp2['atributos'],
  { nivel = 1, ocupacao = '', ajustePvPd = 0 }: OpcoesDeRecursos = {},
): {
  pvMax: number;
  pdMax: number;
} {
  const ajuste = Math.min(2, Math.max(-2, ajustePvPd));
  const niveisExtras = Math.max(0, nivel - 1);
  const bonusPvNivel = Math.floor(niveisExtras);
  const bonusPdNivel = Math.ceil(niveisExtras);
  const ocultista = idDoTexto(ocupacao) === 'ocultista' ? 2 : 0;

  const pvBase = 8 + faces(atributos.fisico) + ajuste;
  const pdBase = 28 - (8 + faces(atributos.fisico)) - ajuste;

  return {
    pvMax: Math.max(1, pvBase + bonusPvNivel),
    pdMax: Math.max(1, pdBase + bonusPdNivel - ocultista),
  };
}

/**
 * Espaços para itens (Ordem 2, p. 18): 5 + faces(Físico) (d6 → 11, d8 → 13, d10 → 15).
 * Passar do limite deixa sobrecarregado; passar do dobro impede movimento.
 */
export function espacosDeItens(atributos: FichaOp2['atributos']): number {
  return 5 + faces(atributos.fisico);
}

/** Soma dos espaços ocupados pelos itens (padrão 1 se o item for antigo sem o campo). */
export function espacosOcupados(itens: readonly Pick<ItemDaFicha, 'espacos'>[]): number {
  return itens.reduce((soma, item) => soma + item.espacos, 0);
}

export function estaSobrecarregado(ficha: Pick<FichaOp2, 'atributos' | 'itens'>): boolean {
  return espacosOcupados(ficha.itens) > espacosDeItens(ficha.atributos);
}

export function imobilizadoPorCarga(ficha: Pick<FichaOp2, 'atributos' | 'itens'>): boolean {
  return espacosOcupados(ficha.itens) > espacosDeItens(ficha.atributos) * 2;
}

/**
 * Ajuda (Cap. 4): "Gaste sua ação e escolha uma perícia que faça sentido para ajudar, em que você
 * tenha pelo menos d6. Quem recebe a ajuda sobe 1 passo no teste (sua perícia d6 ou d8) ou 2
 * passos (d10 ou d12). Várias ajudas no mesmo teste não se somam; vale a melhor."
 */
export const PASSOS_DA_AJUDA = [1, 2] as const;
export type PassosDaAjuda = (typeof PASSOS_DA_AJUDA)[number];

/** Quantos passos a perícia de quem ajuda dá: d4 não ajuda; d6–d8, 1; d10–d12, 2. */
export function passosDaAjuda(dadoDeQuemAjuda: Dado): PassosDaAjuda | null {
  const f = faces(dadoDeQuemAjuda);
  if (f < 6) return null;
  return f < 10 ? 1 : 2;
}

export interface OpcoesDoTeste {
  /** A DT que o mestre definiu; sem ela, o teste sai sem veredito e o mestre a define depois. */
  dt?: number | null | undefined;
  /** Um aliado ajuda: os passos que a perícia dele dá (`passosDaAjuda`). */
  ajuda?: PassosDaAjuda | null | undefined;
}

/** O teste de uma perícia da ficha, já com os modificadores da cena aplicados. */
export function montarTeste(
  ficha: FichaOp2,
  periciaId: PericiaOp2,
  { dt = null, ajuda = null }: OpcoesDoTeste = {},
): TesteOp2 {
  const pericia = dadoEfetivo(ficha, periciaId);
  return {
    atributo: dadoEfetivo(ficha, atributoDaPericia(periciaId)),
    pericia: ajuda ? mudarPasso(pericia, ajuda) : pericia,
    extras: [],
    dt,
    periciaId,
  };
}
