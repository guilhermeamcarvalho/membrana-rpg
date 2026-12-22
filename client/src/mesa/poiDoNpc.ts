// Onde fica e de que tamanho é o marcador de um ponto de interesse no mapa. Os dois crescem e
// encolhem com o zoom, como o resto do mapa, com um mínimo na tela para ainda dar o clique:
// - o ponto solto mede uma fração da célula da grade, onde o mestre o pôs;
// - o ponto preso a um NPC (uma pessoa para investigar) anda com o token: o "?" fica no canto de
//   cima, à direita, do token, como um selo proporcional a ele, e segue o token até no arrasto.
import type { TokenNaMesa } from '@membrana/shared';
import type { Ponto } from './camera.ts';
import { DIAGONAL_DO_MARCADOR } from './camadas/MarcadorDePoi.tsx';
import { raioDoToken } from './Tokens.tsx';

/** O losango do selo mede isto em raios do token. */
const SELO_EM_RAIOS = 1.6;
/** O losango do ponto solto mede isto em células da grade. */
const PONTO_EM_CELULAS = 0.7;
/** Menor diagonal do losango na tela, em pixels: com o zoom bem afastado, ainda dá para clicar. */
const MINIMO_NA_TELA = 18;

/** A escala do losango para medir `noMapa` pixels do mapa neste zoom (nunca menos que o mínimo). */
const escalaPara = (noMapa: number, zoom: number) =>
  Math.max(MINIMO_NA_TELA, noMapa * zoom) / DIAGONAL_DO_MARCADOR;

/**
 * Onde o marcador do ponto fica no mapa e o tamanho do losango (1 = o tamanho base, em pixels de
 * tela); nulo quando o token dele não está na vista. `zoom` é a escala da câmera.
 */
export function marcadorDoPoi(
  poi: { x: number; y: number; tokenId?: string | null | undefined },
  tokens: readonly TokenNaMesa[],
  arrastando: Readonly<Record<string, Ponto>>,
  celula: number,
  zoom: number,
): (Ponto & { escala: number }) | null {
  if (!poi.tokenId) {
    return { x: poi.x, y: poi.y, escala: escalaPara(PONTO_EM_CELULAS * celula, zoom) };
  }
  const token = tokens.find((t) => t.id === poi.tokenId);
  if (!token) return null;
  const centro = arrastando[token.id] ?? token;
  const raio = raioDoToken(token, celula);
  const canto = raio * Math.SQRT1_2;
  return {
    x: centro.x + canto,
    y: centro.y - canto,
    escala: escalaPara(SELO_EM_RAIOS * raio, zoom),
  };
}
