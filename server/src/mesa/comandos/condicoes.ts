// As condições vivas no combate (#237). Com a automação ligada (assistido ou automático):
//   - as condições vencem sozinhas no fim da rodada (Exposto, Surpreendido, "N rodadas");
//   - Paralisado leva a ação importante no começo da vez e sai;
//   - Surpreendido sai depois do primeiro ataque sofrido;
//   - Sangrando (1 PV) e Em chamas (d6) ferem no fim da rodada: no automático, entram na hora
//     (com Desfazer); no assistido, ficam esperando o mestre aplicar ou dispensar;
//   - as condições tiram passos das rolagens de quem as tem (o mestre pode deixar alguma de fora).
// No modo manual, as condições são só etiquetas.
import {
  expirarCondicoes,
  penalidadesContraOAlvo,
  penalidadesNoCombate,
  podeConduzirMesa,
  rolarFaces,
  semCondicao,
  type ContextoDaRolagem,
  type DanoDeFimDeRodada,
  type EstadoDoCombate,
  type EventoDaMesaSemSeq,
  type MudancaDeCondicao,
  type ParticipanteDoCombate,
  type PenalidadeDeCondicao,
} from '@membrana/shared';
import { novoId } from '../../db/ids.ts';
import { aplicarNaVida, avancarTurno, exigirCombateAtivo, exigirMestre } from './combate.ts';
import { Recusa, type Contexto, type Tratadores } from './contexto.ts';
import { fimDaRodadaDosRituais } from './rituais-ativos.ts';

/** A automação do combate está ligada: as condições têm efeito, não são só etiquetas. */
export const automacaoLigada = (combate: EstadoDoCombate | null | undefined) =>
  !!combate?.ativo && (combate.modoAutomacao ?? 'assistido') !== 'manual';

/** Só o mestre deixa uma condição de fora da rolagem. */
export function conferirIgnorar(ctx: Contexto, ignorar: readonly string[] | undefined) {
  if (ignorar?.length && !podeConduzirMesa(ctx.quem, ctx.campanha)) {
    throw new Recusa('Só o mestre deixa uma condição de fora da rolagem.');
  }
}

/** O participante do personagem no combate ativo, se houver. */
export function participanteDoPersonagem(
  ctx: Contexto,
  personagemId: string,
): ParticipanteDoCombate | null {
  const combate = ctx.estado.combate;
  if (!combate?.ativo) return null;
  return combate.participantes.find((p) => p.personagemId === personagemId) ?? null;
}

/** Os passos que as condições de quem rola tiram desta rolagem; nenhum no modo manual. */
export function penalidadesDe(
  ctx: Contexto,
  p: Pick<ParticipanteDoCombate, 'id' | 'condicoes'> | null,
  contexto: ContextoDaRolagem,
  ignorar: readonly string[] = [],
): PenalidadeDeCondicao[] {
  // As condições e os rituais ativos (Ódio incontrolável, Cap. 6).
  return penalidadesNoCombate(ctx.estado.combate, p, contexto, ignorar);
}

/** O que o alvo põe em quem ataca (tiro em quem está Caído); nada no modo manual. */
export function penalidadesPeloAlvo(
  ctx: Contexto,
  alvo: Pick<ParticipanteDoCombate, 'condicoes'>,
  aDistancia: boolean,
  ignorar: readonly string[] = [],
): PenalidadeDeCondicao[] {
  if (!automacaoLigada(ctx.estado.combate)) return [];
  return penalidadesContraOAlvo(alvo.condicoes, { aDistancia }, ignorar);
}

const trocar = (
  combate: EstadoDoCombate,
  id: string,
  mudar: (p: ParticipanteDoCombate) => ParticipanteDoCombate,
): EstadoDoCombate => ({
  ...combate,
  participantes: combate.participantes.map((p) => (p.id === id ? mudar(p) : p)),
});

const eventoDas = (mudancas: MudancaDeCondicao[]): EventoDaMesaSemSeq[] =>
  mudancas.length > 0 ? [{ type: 'combat.conditionsChanged', mudancas }] : [];

/** Depois do primeiro ataque sofrido, o Surpreendido sai. */
export function tirarSurpreendido(ctx: Contexto, alvoId: string): EventoDaMesaSemSeq[] {
  const combate = ctx.estado.combate;
  const alvo = combate?.participantes.find((p) => p.id === alvoId);
  if (!combate || !alvo || !automacaoLigada(combate) || !alvo.condicoes.includes('surpreendido')) {
    return [];
  }
  ctx.estado.combate = trocar(combate, alvoId, (p) => semCondicao(p, 'surpreendido'));
  return [
    { type: 'combat.updated', combate: ctx.estado.combate },
    ...eventoDas([
      {
        participanteId: alvo.id,
        nome: alvo.nome,
        condicaoId: 'surpreendido',
        motivo: 'sofreu-o-ataque',
      },
    ]),
  ];
}

/**
 * O fim da rodada `rodada`: primeiro o dano de Sangrando e Em chamas, depois saem as condições
 * que venciam nela.
 */
function fimDaRodada(ctx: Contexto, rodada: number): EventoDaMesaSemSeq[] {
  const inicio = ctx.estado.combate;
  if (!inicio || !automacaoLigada(inicio)) return [];
  const eventos: EventoDaMesaSemSeq[] = [];

  const danos: DanoDeFimDeRodada[] = [];
  for (const p of inicio.participantes) {
    if (p.morto) continue;
    if (p.condicoes.includes('sangrando')) {
      danos.push({
        id: novoId('dfr'),
        participanteId: p.id,
        nome: p.nome,
        condicao: 'sangrando',
        valor: 1,
        rodada,
      });
    }
    if (p.condicoes.includes('em-chamas')) {
      const valor = rolarFaces(6, ctx.sorteio);
      danos.push({
        id: novoId('dfr'),
        participanteId: p.id,
        nome: p.nome,
        condicao: 'em-chamas',
        valor,
        rodada,
      });
    }
  }
  if (inicio.modoAutomacao === 'automatico') {
    for (const d of danos) eventos.push(...aplicarDanoContinuo(ctx, d));
  } else if (danos.length > 0 || (inicio.danoContinuo?.length ?? 0) > 0) {
    // Assistido: a fila da rodada anterior sai; a nova espera o mestre.
    ctx.estado.combate = tirarDaFila({ ...inicio, danoContinuo: danos }, () => false);
    eventos.push({ type: 'combat.updated', combate: ctx.estado.combate });
  }

  const atual = ctx.estado.combate ?? inicio;
  const mudancas: MudancaDeCondicao[] = [];
  let mudou = false;
  const participantes: ParticipanteDoCombate[] = [];
  for (const p of atual.participantes) {
    const r = expirarCondicoes(p, rodada);
    for (const condicaoId of r.removidas) {
      mudancas.push({ participanteId: p.id, nome: p.nome, condicaoId, motivo: 'venceu' });
    }
    // Duração de condição que já tinha saído também some.
    const sobrou = Object.keys(r.duracoes).length !== Object.keys(p.duracoes ?? {}).length;
    if (r.removidas.length === 0 && !sobrou) {
      participantes.push(p);
      continue;
    }
    mudou = true;
    const novo: ParticipanteDoCombate = { ...p, condicoes: r.condicoes, duracoes: r.duracoes };
    if (Object.keys(r.duracoes).length === 0) delete novo.duracoes;
    participantes.push(novo);
  }
  if (mudou) {
    ctx.estado.combate = { ...atual, participantes };
    eventos.push({ type: 'combat.updated', combate: ctx.estado.combate }, ...eventoDas(mudancas));
  }
  return eventos;
}

/** Zonas temporárias no mapa (Granada de fumaça, issue 241) expiram ao fim da rodada marcada. */
function expirarMoldes(ctx: Contexto, rodada: number): EventoDaMesaSemSeq[] {
  const moldes = ctx.estado.moldes ?? [];
  if (moldes.length === 0) return [];
  const restantes = moldes.filter((m) => m.ateRodada === undefined || m.ateRodada > rodada);
  if (restantes.length === moldes.length) return [];
  ctx.estado.moldes = restantes;
  return [{ type: 'template.changed', moldes: restantes }];
}

/** O dano de fim de rodada no PV; sem PV no combate (ou já morto), não entra. */
function aplicarDanoContinuo(ctx: Contexto, d: DanoDeFimDeRodada): EventoDaMesaSemSeq[] {
  const origem = d.condicao === 'sangrando' ? 'Sangrando' : 'Em chamas';
  try {
    return aplicarNaVida(ctx, d.participanteId, 'pv', -d.valor, origem);
  } catch (erro) {
    if (erro instanceof Recusa) return [];
    throw erro;
  }
}

/** O começo da vez: Paralisado perde a ação importante e sai. */
function inicioDaVez(ctx: Contexto): EventoDaMesaSemSeq[] {
  const combate = ctx.estado.combate;
  const daVez = combate?.participantes[combate.turnoIndex];
  if (!combate || !daVez || !automacaoLigada(combate) || !daVez.condicoes.includes('paralisado')) {
    return [];
  }
  const turno = combate.turno ?? { acaoImportante: false, inicio: null };
  ctx.estado.combate = {
    ...trocar(combate, daVez.id, (p) => semCondicao(p, 'paralisado')),
    turno: { ...turno, acaoImportante: true },
  };
  return [
    { type: 'combat.updated', combate: ctx.estado.combate },
    ...eventoDas([
      {
        participanteId: daVez.id,
        nome: daVez.nome,
        condicaoId: 'paralisado',
        motivo: 'perdeu-a-acao',
      },
    ]),
  ];
}

/** Passa a vez: o turno seguinte, a virada da rodada (com o fim dela) e o começo da nova vez. */
export function passarAVez(ctx: Contexto, atual: EstadoDoCombate): EventoDaMesaSemSeq[] {
  const { combate, mudouRodada } = avancarTurno(atual);
  ctx.estado.combate = combate;
  const eventos: EventoDaMesaSemSeq[] = [{ type: 'combat.updated', combate }];
  if (mudouRodada) {
    eventos.push({ type: 'combat.roundChanged', rodada: combate.rodada });
    eventos.push(...fimDaRodada(ctx, atual.rodada));
    eventos.push(...fimDaRodadaDosRituais(ctx, atual.rodada));
    eventos.push(...expirarMoldes(ctx, atual.rodada));
  }
  eventos.push(...inicioDaVez(ctx));
  return eventos;
}

function tirarDaFila(combate: EstadoDoCombate, ids: (id: string) => boolean): EstadoDoCombate {
  const fila = (combate.danoContinuo ?? []).filter((d) => !ids(d.id));
  const novo: EstadoDoCombate = { ...combate, danoContinuo: fila };
  if (fila.length === 0) delete novo.danoContinuo;
  return novo;
}

export const tratadoresDeCondicoes: Tratadores = {
  'combat.ongoingApply'(ctx, cmd) {
    exigirMestre(ctx);
    const combate = exigirCombateAtivo(ctx);
    const dano = combate.danoContinuo?.find((d) => d.id === cmd.id);
    if (!dano) throw new Recusa('Esse dano já foi aplicado ou dispensado.');
    ctx.estado.combate = tirarDaFila(combate, (id) => id === cmd.id);
    const origem = dano.condicao === 'sangrando' ? 'Sangrando' : 'Em chamas';
    // Aqui a recusa vai para o mestre (sem PV no combate, já morto): melhor do que sumir.
    return aplicarNaVida(ctx, dano.participanteId, 'pv', -dano.valor, origem);
  },

  'combat.ongoingDismiss'(ctx, cmd) {
    exigirMestre(ctx);
    const combate = exigirCombateAtivo(ctx);
    ctx.estado.combate = tirarDaFila(combate, (id) => cmd.id === undefined || id === cmd.id);
    return [{ type: 'combat.updated', combate: ctx.estado.combate }];
  },
};
