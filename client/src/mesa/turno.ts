// O turno de combate visto pelo jogador: se é a vez dele e o que já gastou (o servidor confere de
// verdade em server/src/mesa/comandos/turno.ts; aqui é só para mostrar).
import {
  MOVIMENTO_POR_TURNO,
  quadradosPelaCarga,
  TURNO_NOVO,
  type EstadoDoCombate,
  type ParticipanteDoCombate,
  type TurnoNoCombate,
} from '@membrana/shared';

/** É a vez do jogador: o participante da vez é dele, ou do personagem dele. */
export function ehMinhaVez(
  combate: EstadoDoCombate | null | undefined,
  meuId: string,
  meuPersonagemId: string | null,
): boolean {
  if (!combate?.ativo) return false;
  const daVez = combate.participantes[combate.turnoIndex];
  if (!daVez) return false;
  return (
    daVez.donoId === meuId || (meuPersonagemId !== null && daVez.personagemId === meuPersonagemId)
  );
}

/** O que o participante da vez já gastou; combate salvo antes do limite conta como turno novo. */
export const turnoAtual = (combate: EstadoDoCombate): TurnoNoCombate => combate.turno ?? TURNO_NOVO;

/**
 * Quantos quadrados o participante anda no turno: 6, ou menos pela carga (Cap. 3: sobrecarregado
 * anda 4; acima do dobro, 0). Como no servidor, a carga só pesa com a automação ligada.
 */
export function quadradosDoTurno(
  combate: Pick<EstadoDoCombate, 'modoAutomacao'>,
  p: Pick<ParticipanteDoCombate, 'carga'> | undefined,
): number {
  if ((combate.modoAutomacao ?? 'assistido') === 'manual') return MOVIMENTO_POR_TURNO;
  return quadradosPelaCarga(p?.carga ?? 'normal') ?? MOVIMENTO_POR_TURNO;
}

/** Uma linha curta sobre o turno: "Ação importante livre · anda até 6 quadrados". */
export function resumoDoTurno(turno: TurnoNoCombate, quadrados = MOVIMENTO_POR_TURNO): string {
  const acao = turno.acaoImportante ? 'Ação importante usada' : 'Ação importante livre';
  return `${acao} · anda até ${String(quadrados)} quadrados`;
}
