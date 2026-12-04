// O limite de ações no turno de combate (Cap. 4, "Ações" e "Movimento"). Fora do combate a mesa é
// livre: investigar, testar e andar não gastam nada. Em combate, o participante da vez tem:
//   - 1 ação importante: investigar um ponto ou fazer um teste. A segunda é recusada;
//   - 1 movimento: o token fica a até MOVIMENTO_POR_TURNO quadrados de onde começou o turno.
// Fora da própria vez, o jogador não anda nem investiga; testar continua livre, porque é como ele
// reage (esquivar, resistir). Ações menores e reações não passam pelo app. O mestre nunca é barrado,
// e quem não está no combate também não.
import {
  MOVIMENTO_POR_TURNO,
  podeConduzirMesa,
  TURNO_NOVO,
  type EstadoDoCombate,
  type EventoDaMesaSemSeq,
  type ParticipanteDoCombate,
  type TokenNaMesa,
} from '@membrana/shared';
import { Recusa, type Contexto } from './contexto.ts';

/** Folga do movimento, em quadrados: o token solto no meio da casa não pode custar a jogada. */
const FOLGA_DO_MOVIMENTO = 0.5;

function combateAtivo(ctx: Contexto): EstadoDoCombate | null {
  const c = ctx.estado.combate;
  return c?.ativo && c.participantes.length > 0 ? c : null;
}

/** O participante é do jogador: o próprio dono, ou o dono do personagem dele. */
function ehDoJogador(ctx: Contexto, p: ParticipanteDoCombate): boolean {
  if (p.donoId === ctx.quem.id) return true;
  return p.personagemId !== null && ctx.personagem(p.personagemId)?.donoId === ctx.quem.id;
}

/**
 * A situação do jogador no combate: `fora` (não há combate, é o mestre, ou ele não está na
 * iniciativa), `esperando` (está, mas não é a vez dele) ou `na-vez`.
 */
function situacao(
  ctx: Contexto,
  escolher: (p: ParticipanteDoCombate) => boolean,
): { tipo: 'fora' } | { tipo: 'esperando' } | { tipo: 'na-vez'; combate: EstadoDoCombate } {
  if (podeConduzirMesa(ctx.quem, ctx.campanha)) return { tipo: 'fora' };
  const combate = combateAtivo(ctx);
  if (!combate) return { tipo: 'fora' };
  const meus = combate.participantes.filter((p) => ehDoJogador(ctx, p) && escolher(p));
  if (meus.length === 0) return { tipo: 'fora' };
  const daVez = combate.participantes[combate.turnoIndex];
  return daVez && meus.includes(daVez) ? { tipo: 'na-vez', combate } : { tipo: 'esperando' };
}

/** Escolhe o participante pelo personagem; sem personagem, vale qualquer um do jogador. */
const peloPersonagem = (personagemId: string | null | undefined) => (p: ParticipanteDoCombate) =>
  !personagemId || p.personagemId === null || p.personagemId === personagemId;

function marcarAcaoImportante(ctx: Contexto, combate: EstadoDoCombate): EventoDaMesaSemSeq[] {
  const turno = combate.turno ?? TURNO_NOVO;
  if (turno.acaoImportante) {
    throw new Recusa('Você já usou a ação importante deste turno. Mova-se ou encerre o turno.');
  }
  const atualizado: EstadoDoCombate = { ...combate, turno: { ...turno, acaoImportante: true } };
  ctx.estado.combate = atualizado;
  return [{ type: 'combat.updated', combate: atualizado }];
}

/** Investigar um ponto de interesse: no combate, só na sua vez, e gasta a ação importante. */
export function gastarAcaoImportante(
  ctx: Contexto,
  personagemId: string | null | undefined,
): EventoDaMesaSemSeq[] {
  const s = situacao(ctx, peloPersonagem(personagemId));
  if (s.tipo === 'fora') return [];
  if (s.tipo === 'esperando') {
    throw new Recusa('Não é o seu turno. Espere a sua vez no combate.');
  }
  return marcarAcaoImportante(ctx, s.combate);
}

/**
 * Uma tentativa de Destrancar (#196): no combate, só na sua vez. A primeira do turno gasta a ação
 * importante; as seguintes vêm junto, até `limite` tentativas no turno. Fora do combate, é livre.
 */
export function gastarTentativaDeDestrancar(
  ctx: Contexto,
  personagemId: string,
  limite: number,
): EventoDaMesaSemSeq[] {
  const s = situacao(ctx, peloPersonagem(personagemId));
  if (s.tipo === 'fora') return [];
  if (s.tipo === 'esperando') {
    throw new Recusa('Não é o seu turno. Espere a sua vez no combate.');
  }
  const { combate } = s;
  const turno = combate.turno ?? TURNO_NOVO;
  const feitas = turno.destrancar ?? 0;
  if (feitas === 0 && turno.acaoImportante) {
    throw new Recusa('Você já usou a ação importante deste turno. Mova-se ou encerre o turno.');
  }
  if (feitas >= limite) {
    throw new Recusa(
      `No combate, você faz até ${String(limite)} ${limite === 1 ? 'tentativa' : 'tentativas'} de destrancar por rodada. Tente de novo no próximo turno.`,
    );
  }
  const atualizado: EstadoDoCombate = {
    ...combate,
    turno: { ...turno, acaoImportante: true, destrancar: feitas + 1 },
  };
  ctx.estado.combate = atualizado;
  return [{ type: 'combat.updated', combate: atualizado }];
}

/**
 * Um teste: na sua vez, é a ação importante; fora dela, é uma reação (esquivar, resistir) e passa
 * sem gastar nada.
 */
export function gastarAcaoDoTeste(ctx: Contexto, personagemId: string): EventoDaMesaSemSeq[] {
  const s = situacao(ctx, peloPersonagem(personagemId));
  return s.tipo === 'na-vez' ? marcarAcaoImportante(ctx, s.combate) : [];
}

/**
 * Mover o próprio token no combate: só na sua vez, e até MOVIMENTO_POR_TURNO quadrados de onde ele
 * estava ao começar a andar. `gravar` (o movimento solto, não o arrasto) guarda esse ponto de saída.
 */
export function conferirMovimentoNoTurno(
  ctx: Contexto,
  token: TokenNaMesa,
  destino: { x: number; y: number },
  gravar: boolean,
): EventoDaMesaSemSeq[] {
  const doToken = (p: ParticipanteDoCombate) =>
    p.tokenId === token.id || (p.personagemId !== null && p.personagemId === token.personagemId);
  const s = situacao(ctx, doToken);
  if (s.tipo === 'fora') return [];
  if (s.tipo === 'esperando') {
    throw new Recusa('Não é o seu turno. Espere a sua vez para mover o token.');
  }
  const { combate } = s;
  const turno = combate.turno ?? TURNO_NOVO;
  const inicio = turno.inicio ?? { x: token.x, y: token.y };
  const celula = ctx.estado.mapa?.grade.celula ?? 0;
  if (celula > 0) {
    const quadrados = Math.hypot(destino.x - inicio.x, destino.y - inicio.y) / celula;
    if (quadrados > MOVIMENTO_POR_TURNO + FOLGA_DO_MOVIMENTO) {
      throw new Recusa(
        `No combate, você anda até ${String(MOVIMENTO_POR_TURNO)} quadrados por turno.`,
      );
    }
  }
  if (!gravar || turno.inicio !== null) return [];
  const atualizado: EstadoDoCombate = { ...combate, turno: { ...turno, inicio } };
  ctx.estado.combate = atualizado;
  return [{ type: 'combat.updated', combate: atualizado }];
}
