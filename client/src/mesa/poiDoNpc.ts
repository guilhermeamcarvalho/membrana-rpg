// O ponto de interesse preso a um NPC (uma pessoa para investigar) anda com o token: o "?" fica no
// canto de cima, à direita, do token, como um selo, e segue o token até no meio do arrasto.
import type { TokenNaMesa } from '@membrana/shared';
import type { Ponto } from './camera.ts';
import { raioDoToken } from './Tokens.tsx';

/** Onde o marcador do ponto fica no mapa; nulo quando o token dele não está na vista. */
export function posicaoDoPoi(
  poi: { x: number; y: number; tokenId?: string | null | undefined },
  tokens: readonly TokenNaMesa[],
  arrastando: Readonly<Record<string, Ponto>>,
  celula: number,
): Ponto | null {
  if (!poi.tokenId) return { x: poi.x, y: poi.y };
  const token = tokens.find((t) => t.id === poi.tokenId);
  if (!token) return null;
  const centro = arrastando[token.id] ?? token;
  const canto = raioDoToken(token, celula) * Math.SQRT1_2;
  return { x: centro.x + canto, y: centro.y - canto };
}
