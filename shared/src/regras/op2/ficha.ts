// A ponte entre a ficha e as regras: monta o teste de uma perícia e calcula PV e PD máximos.
import type { FichaOp2 } from '../../schemas/ficha-op2.ts';
import { faces, type Dado } from '../dados.ts';
import { idDoTexto } from './modificadores.ts';
import { dadoEfetivo, mudarPasso } from './passos.ts';
import { PASSOS_DA_AFINIDADE } from './afinidade.ts';
import { atributoDaPericia, type AtributoOp2, type PericiaOp2 } from './pericias.ts';
import type { TesteOp2 } from './teste.ts';

// A carga mora em carga.ts; quem importava daqui continua importando.
export * from './carga.ts';

export interface OpcoesDeRecursos {
  nivel?: number;
  ocupacao?: string;
  ajustePvPd?: number;
  /** Em quantos níveis acima do 1 os +2 foram para o PV; os outros vão para o PD. */
  ganhosEmPv?: number;
  /** O NEX: cada ponto acima do inicial é um nível em que transcendeu, sem os +2. */
  nex?: number;
  /** Os PD máximos perdidos nas Disciplinas da transcendência (o preço do NEX, Cap. 5). */
  pdPerdidoNoNex?: number;
  /** O caminho de perfil: a Tropa de choque traz a Casca grossa (Cap. 5). */
  caminho?: FichaOp2['caminho'];
}

/** O caminho que traz a Casca grossa, e o nível dela (Executor, Tropa de choque, Cap. 5). */
export const CAMINHO_DA_CASCA_GROSSA = 'tropa-de-choque';
export const NIVEL_DA_CASCA_GROSSA = 4;

/**
 * Casca grossa (Cap. 5): "+4 PV máximos agora, e +1 PV a cada nível daqui em diante": +4 no
 * nível 4 e +1 por nível acima dele. Sem o caminho, ou antes do 4, nada.
 */
export function pvDaCascaGrossa(caminho: FichaOp2['caminho'] | undefined, nivel: number): number {
  if (caminho !== CAMINHO_DA_CASCA_GROSSA || nivel < NIVEL_DA_CASCA_GROSSA) return 0;
  return 4 + (nivel - NIVEL_DA_CASCA_GROSSA);
}

/** O que cada nível acima do 1 soma, em PV ou em PD, à escolha (Cap. 5, "O que se ganha"). */
export const GANHO_DE_PV_OU_PD_POR_NIVEL = 2;

/**
 * Ordem 2 · Livro de Regras da Mesa v1.2:
 * - PV = 8 + face máxima do dado de Físico; PD = 28 − PV no nível 1, com ajuste opcional de ±2
 *   entre PV e PD (Cap. 1). Ocultista começa com NEX 1 e −2 PD.
 * - A cada nível acima do 1, "+2 pontos, em PV ou em PD" (Cap. 5): `ganhosEmPv` desses níveis
 *   vão para o PV, o resto para o PD.
 * - Quem transcende não ganha os +2 naquele nível, e o NEX sobe 1 (Cap. 5): os níveis sem ganho
 *   são o NEX acima do inicial (0, ou 1 do Ocultista).
 * - O preço do NEX (Cap. 5): quem falhou na Disciplina de uma transcendência perdeu d4 PD máximos.
 * - Casca grossa (Tropa de choque, nível 4): +4 PV máximos e +1 por nível acima do 4.
 */
export function maximosDeRecursos(
  atributos: FichaOp2['atributos'],
  {
    nivel = 1,
    ocupacao = '',
    ajustePvPd = 0,
    ganhosEmPv = 0,
    nex,
    pdPerdidoNoNex = 0,
    caminho = null,
  }: OpcoesDeRecursos = {},
): {
  pvMax: number;
  pdMax: number;
} {
  const ajuste = Math.min(2, Math.max(-2, ajustePvPd));
  const ehOcultista = idDoTexto(ocupacao) === 'ocultista';
  const niveisExtras = Math.max(0, nivel - 1);
  const nexInicial = ehOcultista ? 1 : 0;
  const transcendeu = Math.min(niveisExtras, Math.max(0, (nex ?? nexInicial) - nexInicial));
  const niveisComGanho = niveisExtras - transcendeu;
  const emPv = Math.min(niveisComGanho, Math.max(0, ganhosEmPv));
  const ocultista = ehOcultista ? 2 : 0;

  const pvBase = 8 + faces(atributos.fisico) + ajuste;
  const pdBase = 28 - (8 + faces(atributos.fisico)) - ajuste;

  return {
    pvMax: Math.max(
      1,
      pvBase + GANHO_DE_PV_OU_PD_POR_NIVEL * emPv + pvDaCascaGrossa(caminho, nivel),
    ),
    pdMax: Math.max(
      1,
      pdBase +
        GANHO_DE_PV_OU_PD_POR_NIVEL * (niveisComGanho - emPv) -
        ocultista -
        Math.max(0, pdPerdidoNoNex),
    ),
  };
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
  /** Outro atributo que o da perícia, quando a regra manda (o ritual: Emoção + Ocultismo). */
  atributo?: AtributoOp2 | undefined;
  /** Ocultismo sobre o elemento da afinidade: +1 passo na perícia (Cap. 6). */
  afinidade?: boolean | undefined;
  /** Passos a mais na perícia que vêm da regra (o caminho paranormal: Rituais eficientes, Mente sã). */
  passos?: number | undefined;
}

/** O teste de uma perícia da ficha, já com os modificadores da cena aplicados. */
export function montarTeste(
  ficha: FichaOp2,
  periciaId: PericiaOp2,
  { dt = null, ajuda = null, atributo, afinidade = false, passos: aMais = 0 }: OpcoesDoTeste = {},
): TesteOp2 {
  const pericia = dadoEfetivo(ficha, periciaId);
  const passos = (ajuda ?? 0) + (afinidade ? PASSOS_DA_AFINIDADE : 0) + aMais;
  return {
    atributo: dadoEfetivo(ficha, atributo ?? atributoDaPericia(periciaId)),
    pericia: passos > 0 ? mudarPasso(pericia, passos) : pericia,
    extras: [],
    dt,
    periciaId,
  };
}
