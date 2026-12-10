// A conta da HUD do turno (issue 236): quem ela conduz, quanto movimento sobra e qual participante está
// sob a mira quando se clica no mapa. O servidor confere tudo de verdade; aqui é para mostrar.
import {
  MOVIMENTO_POR_TURNO,
  type EstadoDoCombate,
  type ParticipanteDoCombate,
  type Ponto,
  type TokenNaMesa,
  type TurnoNoCombate,
} from '@membrana/shared';
import { ehMeu } from './Ataque.tsx';

/**
 * O participante do combate cujo token está sob o clique: o mais perto, até meio token mais um
 * quarto de casa do centro dele (o clique não precisa ser exato). `excetoId`: quem está atacando.
 */
export function participanteNoPonto(
  combate: EstadoDoCombate,
  tokens: readonly TokenNaMesa[],
  ponto: Ponto,
  celula: number,
  excetoId?: string,
): ParticipanteDoCombate | null {
  let melhor: { p: ParticipanteDoCombate; d: number } | null = null;
  for (const p of combate.participantes) {
    if (p.id === excetoId || !p.tokenId) continue;
    const t = tokens.find((x) => x.id === p.tokenId);
    if (!t) continue;
    const d = Math.hypot(ponto.x - t.x, ponto.y - t.y);
    const raio = celula * (Math.max(1, t.tamanho) / 2 + 0.25);
    if (d <= raio && (!melhor || d < melhor.d)) melhor = { p, d };
  }
  return melhor?.p ?? null;
}

/** Quadrados que ainda dá para andar no turno: contados de onde o token começou a se mover. */
export function movimentoRestante(
  turno: TurnoNoCombate,
  token: Pick<TokenNaMesa, 'x' | 'y'> | undefined,
  celula: number,
): number {
  if (!turno.inicio || !token || celula <= 0) return MOVIMENTO_POR_TURNO;
  const andou = Math.hypot(token.x - turno.inicio.x, token.y - turno.inicio.y) / celula;
  return Math.max(0, Math.round(MOVIMENTO_POR_TURNO - andou));
}

/**
 * Quem a HUD conduz: para o jogador, o próprio participante (na vez dele ou esperando); para o
 * mestre, a ameaça ou NPC da vez. Ninguém: a HUD não aparece.
 */
export function quemAHudConduz(
  combate: EstadoDoCombate,
  quem: { mestre: boolean; meuId: string; meuPersonagemId: string | null },
): { participante: ParticipanteDoCombate; naVez: boolean } | null {
  const daVez = combate.participantes[combate.turnoIndex];
  if (quem.mestre) {
    return daVez?.tipo === 'npc' ? { participante: daVez, naVez: true } : null;
  }
  const meu = combate.participantes.find((p) => ehMeu(p, quem.meuId, quem.meuPersonagemId));
  return meu ? { participante: meu, naVez: daVez?.id === meu.id } : null;
}

/**
 * "Atacar este alvo" no menu do token (issue 244): quem a HUD conduz ataca o participante desse
 * token, se pode agora (na vez, sem ataque em andamento, fora do modo manual). Nulo: não oferece.
 */
export function ataquePeloToken(
  combate: EstadoDoCombate,
  token: Pick<TokenNaMesa, 'id'>,
  quem: { mestre: boolean; meuId: string; meuPersonagemId: string | null },
): { atacanteId: string; alvoId: string } | null {
  const conduz = quemAHudConduz(combate, quem);
  if (!conduz?.naVez || conduz.participante.incapacitado) return null;
  if (combate.ataque || combate.modoAutomacao === 'manual') return null;
  const alvo = combate.participantes.find((p) => p.tokenId === token.id);
  if (!alvo || alvo.id === conduz.participante.id) return null;
  return { atacanteId: conduz.participante.id, alvoId: alvo.id };
}
