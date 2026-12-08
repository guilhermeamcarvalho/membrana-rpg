// O que o token mostra da vida no combate (issue 234): uma barra de PV para quem tem os números (o
// mestre, de todos; o jogador, do próprio personagem), só a cor do estado para os outros, e o
// aviso de caído/incapacitado. Fora do combate, nada.
import { estadoDeSaude, type EstadoDeSaude, type EstadoDoCombate } from '@membrana/shared';

export interface VidaNoToken {
  /** Fração do PV, de 0 a 1; nula quando o espectador não pode ver os números. */
  fracao: number | null;
  saude: EstadoDeSaude;
  incapacitado: boolean;
}

/** A cor (token do CSS) de cada estado. */
export const COR_DA_SAUDE: Record<EstadoDeSaude, 'green' | 'gold' | 'red-hi'> = {
  ileso: 'green',
  ferido: 'green',
  machucado: 'gold',
  critico: 'red-hi',
  caido: 'red-hi',
};

export function vidaPorToken(
  combate: EstadoDoCombate | null | undefined,
): ReadonlyMap<string, VidaNoToken> {
  const mapa = new Map<string, VidaNoToken>();
  if (!combate?.ativo) return mapa;
  for (const p of combate.participantes) {
    if (!p.tokenId) continue;
    if (p.pv !== undefined && p.pvMax !== undefined && p.pvMax > 0) {
      mapa.set(p.tokenId, {
        fracao: Math.max(0, Math.min(1, p.pv / p.pvMax)),
        saude: estadoDeSaude(p.pv, p.pvMax),
        incapacitado: p.incapacitado,
      });
    } else if (p.saude) {
      mapa.set(p.tokenId, { fracao: null, saude: p.saude, incapacitado: p.incapacitado });
    } else if (p.incapacitado) {
      mapa.set(p.tokenId, { fracao: null, saude: 'caido', incapacitado: true });
    }
  }
  return mapa;
}
