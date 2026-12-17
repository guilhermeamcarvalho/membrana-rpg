// O limite de ações no turno de combate (Cap. 4, "Ações" e "Movimento"). Fora do combate a mesa é
// livre: investigar, testar e andar não gastam nada. Em combate, o participante da vez tem:
//   - 1 ação importante: investigar um ponto ou fazer um teste. A segunda é recusada;
//   - 1 movimento: o token fica a até MOVIMENTO_POR_TURNO quadrados de onde começou o turno.
// Fora da própria vez, o jogador não anda nem investiga; testar continua livre, porque é como ele
// reage (esquivar, resistir). Ações menores e reações não passam pelo app. O mestre nunca é barrado,
// e quem não está no combate também não.
//
// As condições travam o turno com a automação ligada (#237): Agarrado não se move; Inconsciente não
// age nem se move; Lento faz só um dos dois, a ação importante ou o movimento. Quem mirou (Cap. 3,
// "Mira") também não se move mais no turno. A carga (Cap. 3) também: sobrecarregado anda até 4
// quadrados; acima do dobro do limite, não sai do lugar.
import {
  estadoDaCarga,
  FOLGA_DO_MOVIMENTO,
  migrarFicha,
  MOVIMENTO_POR_TURNO,
  quadradosPelaCarga,
  podeConduzirMesa,
  TURNO_NOVO,
  travasDoTurno,
  type EstadoDoCombate,
  type EventoDaMesaSemSeq,
  type ParticipanteDoCombate,
  type TokenNaMesa,
} from '@membrana/shared';
import { automacaoLigada } from './condicoes.ts';
import { Recusa, type Contexto } from './contexto.ts';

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
):
  | { tipo: 'fora' }
  | { tipo: 'esperando' }
  | { tipo: 'na-vez'; combate: EstadoDoCombate; daVez: ParticipanteDoCombate } {
  if (podeConduzirMesa(ctx.quem, ctx.campanha)) return { tipo: 'fora' };
  const combate = combateAtivo(ctx);
  if (!combate) return { tipo: 'fora' };
  const meus = combate.participantes.filter((p) => ehDoJogador(ctx, p) && escolher(p));
  if (meus.length === 0) return { tipo: 'fora' };
  const daVez = combate.participantes[combate.turnoIndex];
  return daVez && meus.includes(daVez) ? { tipo: 'na-vez', combate, daVez } : { tipo: 'esperando' };
}

/** Escolhe o participante pelo personagem; sem personagem, vale qualquer um do jogador. */
const peloPersonagem = (personagemId: string | null | undefined) => (p: ParticipanteDoCombate) =>
  !personagemId || p.personagemId === null || p.personagemId === personagemId;

/** As condições deixam usar a ação importante? Recusa se não. */
function conferirCondicoesNaAcao(combate: EstadoDoCombate, daVez: ParticipanteDoCombate) {
  if (!automacaoLigada(combate)) return;
  const travas = travasDoTurno(daVez.condicoes);
  if (travas.semAcao) throw new Recusa(`${daVez.nome} está Inconsciente: não age.`);
  if (travas.lento && (combate.turno ?? TURNO_NOVO).inicio !== null) {
    throw new Recusa('Lento: quem andou neste turno não usa a ação importante.');
  }
}

/** A carga de quem é da vez, pela ficha (lida na hora); sem ficha ou sem automação, não pesa. */
function cargaDe(ctx: Contexto, combate: EstadoDoCombate, daVez: ParticipanteDoCombate) {
  if (!automacaoLigada(combate) || !daVez.personagemId) return 'normal';
  const noCaso = ctx.fichaNoCaso(daVez.personagemId);
  return noCaso ? estadoDaCarga(migrarFicha(noCaso.ficha)) : 'normal';
}

/** As condições deixam o token andar? Recusa se não. */
function conferirCondicoesNoMovimento(combate: EstadoDoCombate, daVez: ParticipanteDoCombate) {
  if (!automacaoLigada(combate)) return;
  const travas = travasDoTurno(daVez.condicoes);
  if (travas.semMovimento) {
    const qual = daVez.condicoes.includes('inconsciente') ? 'Inconsciente' : 'Agarrado';
    throw new Recusa(`${daVez.nome} está ${qual}: não se move.`);
  }
  if (travas.lento && (combate.turno ?? TURNO_NOVO).acaoImportante) {
    throw new Recusa('Lento: quem usou a ação importante neste turno não se move.');
  }
}

function marcarAcaoImportante(
  ctx: Contexto,
  combate: EstadoDoCombate,
  daVez: ParticipanteDoCombate,
): EventoDaMesaSemSeq[] {
  const turno = combate.turno ?? TURNO_NOVO;
  if (turno.acaoImportante) {
    throw new Recusa('Você já usou a ação importante deste turno. Mova-se ou encerre o turno.');
  }
  conferirCondicoesNaAcao(combate, daVez);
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
  return marcarAcaoImportante(ctx, s.combate, s.daVez);
}

/**
 * Uma ação menor que o app só confere a vez (sustentar um ritual, Cap. 6): no combate, na vez de
 * quem age; fora dele, ou para o mestre, livre. Não conta as ações menores.
 */
export function exigirAVez(ctx: Contexto, personagemId: string | null | undefined): void {
  if (situacao(ctx, peloPersonagem(personagemId)).tipo === 'esperando') {
    throw new Recusa('Não é o seu turno. Espere a sua vez no combate.');
  }
}

/**
 * Acelerar ritual (Conduíte 2, Cap. 5): o ritual sai como ação menor, uma vez por rodada. No
 * combate, só na sua vez, e não gasta a ação importante; fora dele, é livre.
 */
export function gastarAcaoMenorDoRitual(
  ctx: Contexto,
  personagemId: string | null | undefined,
): EventoDaMesaSemSeq[] {
  const s = situacao(ctx, peloPersonagem(personagemId));
  if (s.tipo === 'fora') return [];
  if (s.tipo === 'esperando') {
    throw new Recusa('Não é o seu turno. Espere a sua vez no combate.');
  }
  const { combate, daVez } = s;
  const turno = combate.turno ?? TURNO_NOVO;
  if (turno.ritualAcelerado) {
    throw new Recusa('Você já acelerou um ritual nesta rodada.');
  }
  if (automacaoLigada(combate) && travasDoTurno(daVez.condicoes).semAcao) {
    throw new Recusa(`${daVez.nome} está Inconsciente: não age.`);
  }
  const atualizado: EstadoDoCombate = { ...combate, turno: { ...turno, ritualAcelerado: true } };
  ctx.estado.combate = atualizado;
  return [{ type: 'combat.updated', combate: atualizado }];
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
  if (feitas === 0) conferirCondicoesNaAcao(combate, s.daVez);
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
  return s.tipo === 'na-vez' ? marcarAcaoImportante(ctx, s.combate, s.daVez) : [];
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
  conferirCondicoesNoMovimento(combate, s.daVez);
  const turno = combate.turno ?? TURNO_NOVO;
  if (turno.mirou) {
    throw new Recusa('Você mirou neste turno: quem mira não se move até o fim da rodada.');
  }
  const inicio = turno.inicio ?? { x: token.x, y: token.y };
  const pelaCarga = quadradosPelaCarga(cargaDe(ctx, combate, s.daVez));
  if (pelaCarga === 0) {
    throw new Recusa('Carga acima do dobro do limite: você não sai do lugar. Largue algum item.');
  }
  const limite = Math.min(MOVIMENTO_POR_TURNO, pelaCarga ?? MOVIMENTO_POR_TURNO);
  const celula = ctx.estado.mapa?.grade.celula ?? 0;
  if (celula > 0) {
    const quadrados = Math.hypot(destino.x - inicio.x, destino.y - inicio.y) / celula;
    if (quadrados > limite + FOLGA_DO_MOVIMENTO) {
      throw new Recusa(
        pelaCarga === null
          ? `No combate, você anda até ${String(limite)} quadrados por turno.`
          : `Sobrecarregado, você anda até ${String(limite)} quadrados por turno.`,
      );
    }
  }
  if (!gravar || turno.inicio !== null) return [];
  const atualizado: EstadoDoCombate = { ...combate, turno: { ...turno, inicio } };
  ctx.estado.combate = atualizado;
  return [{ type: 'combat.updated', combate: atualizado }];
}
