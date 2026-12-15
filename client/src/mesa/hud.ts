// A conta da HUD do turno (issue 236): quem ela conduz, quanto movimento sobra e qual participante está
// sob a mira quando se clica no mapa. O servidor confere tudo de verdade; aqui é para mostrar.
import {
  alcanceDoAtaque,
  armaDoGolpe,
  FOLGA_DO_MOVIMENTO,
  MOVIMENTO_POR_TURNO,
  travasDoTurno,
  TURNO_NOVO,
  type ArmaOp2,
  type EstadoDoCombate,
  type ParticipanteDoCombate,
  type Ponto,
  type TokenNaMesa,
  type TurnoNoCombate,
} from '@membrana/shared';
import { ehMeu } from './Ataque.tsx';
import type { ArmaDaMira } from './HudCombate.tsx';
import { formatarMedicao, medirDistancia } from './medicao.ts';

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

/** O halo do movimento no turno (issue 238): o token da vez, de onde ele começou a andar e até onde vai, em px. */
export interface AlcanceDoMovimento {
  tokenId: string;
  inicio: Ponto;
  raio: number;
}

/**
 * Onde o token da vez pode chegar neste turno: um círculo de MOVIMENTO_POR_TURNO quadrados em volta de
 * onde ele começou a andar (é o que o servidor confere). Some quando as condições não deixam andar,
 * com a automação ligada, como no servidor: Agarrado e Inconsciente, ou Lento que já agiu.
 */
export function alcanceDoMovimento(
  combate: EstadoDoCombate,
  tokens: readonly TokenNaMesa[],
  celula: number,
): AlcanceDoMovimento | null {
  const daVez = combate.participantes[combate.turnoIndex];
  const token = tokens.find((t) => t.id === daVez?.tokenId);
  if (!daVez || !token || celula <= 0) return null;
  const turno = combate.turno ?? TURNO_NOVO;
  if ((combate.modoAutomacao ?? 'assistido') !== 'manual') {
    const travas = travasDoTurno(daVez.condicoes);
    if (travas.semMovimento || (travas.lento && turno.acaoImportante)) return null;
  }
  return {
    tokenId: token.id,
    inicio: turno.inicio ?? { x: token.x, y: token.y },
    raio: MOVIMENTO_POR_TURNO * celula,
  };
}

/** A etiqueta do arrasto no turno: quantos quadrados já andou e se o destino passou do limite. */
export function rotuloDoMovimento(
  inicio: Ponto,
  ponto: Ponto,
  celula: number,
): { texto: string; fora: boolean } {
  const { quadrados } = medirDistancia(inicio, ponto, celula);
  const fora = quadrados > MOVIMENTO_POR_TURNO + FOLGA_DO_MOVIMENTO;
  const andou = (Math.round(quadrados * 10) / 10).toLocaleString('pt-BR');
  const texto = `${andou} de ${String(MOVIMENTO_POR_TURNO)} quadrados`;
  return { texto: fora ? `${texto} · longe demais` : texto, fora };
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

/**
 * A arma que a mira usa, para desenhar o alcance (issue 238): a da ficha ou o golpe da ameaça. A
 * descrita na hora e a "a escolher" (do menu do token) ainda não têm arma: a mira só mede.
 */
export function armaDaMira(arma: ArmaDaMira, participante: ParticipanteDoCombate): ArmaOp2 | null {
  if (arma.tipo === 'arma') return participante.armas?.[arma.indice] ?? null;
  if (arma.tipo === 'golpe') {
    const golpe = participante.ficha?.golpes?.[arma.indice];
    return golpe ? armaDoGolpe(golpe) : null;
  }
  return null;
}

/**
 * A etiqueta da mira sobre o alvo: a distância em quadrados e metros e, com a arma conhecida, o
 * aviso do alcance (a mesma conta que o servidor faz ao declarar o ataque).
 */
export function textoDaMira(
  arma: ArmaOp2 | null,
  distancia: number,
): { texto: string; aviso: string | null; fora: boolean } {
  const texto = formatarMedicao({ x: 0, y: 0 }, { x: distancia, y: 0 }, 1);
  if (!arma) return { texto, aviso: null, fora: false };
  const alcance = alcanceDoAtaque(arma, distancia);
  if (!alcance.dentro) return { texto, aviso: 'Fora de alcance', fora: true };
  if (alcance.metade) {
    return { texto, aviso: 'Alcance médio: Dispersa causa metade do dano', fora: false };
  }
  return { texto, aviso: null, fora: false };
}
