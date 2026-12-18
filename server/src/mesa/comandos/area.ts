// Efeito em área no combate (issue 238): declarar → resistir → aplicar → encerrar. Só o mestre
// declara, aplica e encerra; cada alvo resiste pela própria mão (o dono do personagem, ou o mestre
// pelas ameaças), como no ataque: nada rola sozinho, os dados vêm do modal de quem rola.
//   - `combat.areaDeclare`: o mestre escolhe os alvos (o molde sugere), a perícia e a DT da
//     resistência, se o sucesso tira metade ou tudo, e o dano, rolado na hora para todos (Cap. 3,
//     "Itens táticos e explosivos": um dano só, e cada um resiste).
//   - `combat.areaResist`: a resistência de um alvo. O dano dele sai pela ordem do livro (metade,
//     proteção só se o mestre ligou, fraqueza dobra). No modo automático, entra na hora.
//   - `combat.areaApply` / `combat.areaUndo`: o mestre aplica (um ou todos) e desfaz por alvo.
//   - `combat.areaClose`: encerra; com `tirarMolde`, o molde sai do mapa junto.
import {
  calcularDano,
  comCondicao,
  danoDoInabalavel,
  fracoPelaAfinidade,
  protecaoDosRituais,
  type ElementoOp2,
  ErroDeRegra,
  podeConduzirMesa,
  rolarExpressao,
  type AlvoDaArea,
  type EfeitoEmArea,
  type EstadoDoCombate,
  type EventoDaMesaSemSeq,
} from '@membrana/shared';
import { novoId } from '../../db/ids.ts';
import { conferirDados, controla, exigirAutomacao, participante, rolar } from './ataque.ts';
import {
  aplicarNaVida,
  comVidaDaFicha,
  desfazerAjuste,
  exigirCombateAtivo,
  exigirMestre,
} from './combate.ts';
import { automacaoLigada } from './condicoes.ts';
import { Recusa, type Contexto, type Tratadores } from './contexto.ts';

function exigirArea(combate: EstadoDoCombate, areaId: string): EfeitoEmArea {
  const area = combate.area;
  if (!area || area.id !== areaId) throw new Recusa('Essa área já foi encerrada.');
  return area;
}

function alvoDa(area: EfeitoEmArea, participanteId: string): AlvoDaArea {
  const alvo = area.alvos.find((a) => a.participanteId === participanteId);
  if (!alvo) throw new Recusa('Esse participante não está na área.');
  return alvo;
}

/** Grava a área no combate que está agora no estado (aplicar na vida troca o combate). */
function gravarArea(ctx: Contexto, area: EfeitoEmArea | null): EventoDaMesaSemSeq {
  const combate: EstadoDoCombate = { ...exigirCombateAtivo(ctx), area };
  ctx.estado.combate = combate;
  return { type: 'combat.updated', combate };
}

const trocarAlvo = (area: EfeitoEmArea, alvo: AlvoDaArea): EfeitoEmArea => ({
  ...area,
  alvos: area.alvos.map((a) => (a.participanteId === alvo.participanteId ? alvo : a)),
});

/**
 * O dano de um alvo pela ordem do livro (Cap. 4, "Ordem do cálculo"): passou na resistência, metade
 * ou nada; a proteção só quando o mestre ligou (não reduz rituais, fogo e explosões); fraco dobra.
 * Quem resistiu e é fraco: "metade e dobro se cancelam: o dano fica normal" (Cap. 8).
 */
function danoDoAlvo(
  ctx: Contexto,
  combate: EstadoDoCombate,
  area: EfeitoEmArea,
  alvo: AlvoDaArea,
  passou: boolean,
): number {
  if (!area.dano) return 0;
  if (passou && area.sucesso === 'nada') return 0;
  const p = comVidaDaFicha(ctx, participante(combate, alvo.participanteId));
  const dano = calcularDano({
    base: area.dano.total,
    metade: passou && !alvo.fraco,
    // A Armadura de sangue soma a qualquer proteção; o Desacelerar impacto é só contra golpes e tiros.
    protecao: area.protecao
      ? (p.protecao ?? 0) + protecaoDosRituais(combate.rituaisAtivos, p.id, { golpe: false })
      : 0,
    fracoAoElemento: alvo.fraco && !passou,
  });
  // Inabalável (Intuitivo 3): o dano de rituais cai 2, depois de tudo.
  return danoDoInabalavel(dano, area.paranormal === true && p.inabalavel === true);
}

/**
 * Aplica o dano de um alvo que já tem o valor, e grava o ajuste para desfazer. Devolve a área
 * nova e os eventos (a recusa de quem já está em 0 PV ou morto vai para o mestre).
 */
function aplicarNoAlvo(
  ctx: Contexto,
  area: EfeitoEmArea,
  alvo: AlvoDaArea,
): { area: EfeitoEmArea; eventos: EventoDaMesaSemSeq[] } {
  if (alvo.dano === undefined) throw new Recusa('Esse alvo ainda não resistiu.');
  if (alvo.aplicado) throw new Recusa('O dano desse alvo já foi aplicado.');
  if (alvo.dano <= 0) {
    return { area: trocarAlvo(area, { ...alvo, aplicado: { ajusteId: null } }), eventos: [] };
  }
  const eventos = aplicarNaVida(ctx, alvo.participanteId, 'pv', -alvo.dano, area.nome);
  const ajusteId = ctx.estado.combate?.ajustes?.at(-1)?.id ?? null;
  return { area: trocarAlvo(area, { ...alvo, aplicado: { ajusteId } }), eventos };
}

/** O que abre uma área: a declaração do mestre, ou um ritual com resistência. */
export interface PedidoDeArea {
  nome: string;
  moldeId?: string | undefined;
  alvos: readonly { participanteId: string; fraco?: boolean | undefined }[];
  periciaId: EfeitoEmArea['periciaId'];
  dt: number;
  sucesso: EfeitoEmArea['sucesso'];
  protecao: boolean;
  dano?: string | undefined;
  condicaoNaFalha?: string | undefined;
  duracaoCondicao?: string | undefined;
  aviso?: string | undefined;
  /** O elemento do dano (o do ritual): quem tem afinidade vencida por ele é fraco (Cap. 6). */
  elemento?: ElementoOp2 | undefined;
  /** Dano de ritual: o Inabalável sofre 2 a menos. */
  paranormal?: boolean | undefined;
}

/**
 * Abre a área no combate, sem conferir quem manda: confere os alvos, rola o dano (à vista de
 * todos) e, sem teste, já dá o dano cheio a todos (no automático, aplicado na hora).
 */
export function abrirArea(ctx: Contexto, pedido: PedidoDeArea): EventoDaMesaSemSeq[] {
  const combate = exigirCombateAtivo(ctx);
  exigirAutomacao(combate);
  if (combate.area) throw new Recusa('Já há uma área em andamento: encerre-a antes.');
  if (pedido.moldeId && !ctx.estado.moldes?.some((m) => m.id === pedido.moldeId)) {
    throw new Recusa('Esse molde não está mais no mapa.');
  }
  const ids = new Set<string>();
  for (const a of pedido.alvos) {
    participante(combate, a.participanteId);
    if (ids.has(a.participanteId)) throw new Recusa('Um alvo apareceu duas vezes.');
    ids.add(a.participanteId);
  }

  const eventos: EventoDaMesaSemSeq[] = [];
  let dano: EfeitoEmArea['dano'] = null;
  if (pedido.dano) {
    let rolagem;
    try {
      rolagem = rolarExpressao(pedido.dano, ctx.sorteio);
    } catch (erro) {
      if (erro instanceof ErroDeRegra) throw new Recusa(erro.message);
      throw erro;
    }
    dano = { expressao: rolagem.expressao, total: rolagem.total };
    // O dano vai ao registro como uma rolagem da mesa, à vista de todos.
    eventos.push({
      type: 'dice.rolled',
      autorId: ctx.quem.id,
      expressao: rolagem.expressao,
      dados: rolagem.dados,
      total: rolagem.total,
      secreta: false,
    });
  }

  let area: EfeitoEmArea = {
    id: novoId('are'),
    nome: pedido.nome,
    moldeId: pedido.moldeId ?? null,
    periciaId: pedido.periciaId,
    dt: pedido.dt,
    sucesso: pedido.sucesso,
    protecao: pedido.protecao,
    dano,
    alvos: pedido.alvos.map((a) => ({
      participanteId: a.participanteId,
      fraco:
        (a.fraco ?? false) ||
        fracoPelaAfinidade(
          comVidaDaFicha(ctx, participante(combate, a.participanteId)).afinidade,
          pedido.elemento,
        ),
    })),
    ...(pedido.condicaoNaFalha && { condicaoNaFalha: pedido.condicaoNaFalha }),
    ...(pedido.duracaoCondicao && { duracaoCondicao: pedido.duracaoCondicao }),
    ...(pedido.aviso && { aviso: pedido.aviso }),
    ...(pedido.paranormal && { paranormal: true as const }),
  };
  // Sem teste, todos sofrem o dano cheio desde já.
  if (pedido.periciaId === null) {
    area = {
      ...area,
      alvos: area.alvos.map((a) => ({ ...a, dano: danoDoAlvo(ctx, combate, area, a, false) })),
    };
  }
  eventos.unshift(gravarArea(ctx, area));
  if (pedido.periciaId === null && combate.modoAutomacao === 'automatico') {
    eventos.push(...aplicarTodos(ctx, area));
  }
  return eventos;
}

const DURACAO_DADO_RODADAS = /^(\d*d\d+(?:[+-]\d+)?)\s*rodadas?$/i;
const DURACAO_FIXA_RODADAS = /^(\d+)\s*rodadas?$/i;

/** Quem falhou na resistência fica com a condição da área (com a automação ligada). */
function condicaoDeQuemFalhou(
  ctx: Contexto,
  area: EfeitoEmArea,
  participanteId: string,
): { eventos: EventoDaMesaSemSeq[]; rodadas?: number } {
  const combate = exigirCombateAtivo(ctx);
  const condicao = area.condicaoNaFalha;
  if (!condicao || !automacaoLigada(combate)) return { eventos: [] };

  const eventos: EventoDaMesaSemSeq[] = [];
  let rodadas: number | undefined;
  const textoDuracao = area.duracaoCondicao?.trim();
  if (textoDuracao) {
    const dado = DURACAO_DADO_RODADAS.exec(textoDuracao);
    if (dado?.[1]) {
      const r = rolarExpressao(dado[1], ctx.sorteio);
      rodadas = Math.max(1, r.total);
      eventos.push({
        type: 'dice.rolled',
        autorId: ctx.quem.id,
        expressao: r.expressao,
        dados: r.dados,
        total: r.total,
        secreta: false,
      });
    } else {
      const fixa = DURACAO_FIXA_RODADAS.exec(textoDuracao);
      if (fixa?.[1]) rodadas = Math.max(1, Number(fixa[1]));
    }
  }

  ctx.estado.combate = {
    ...combate,
    participantes: combate.participantes.map((p) => {
      if (p.id !== participanteId) return p;
      return rodadas !== undefined
        ? comCondicao(p, condicao, combate.rodada, {
            tipo: 'rodadas',
            ateRodada: combate.rodada + rodadas - 1,
          })
        : comCondicao(p, condicao, combate.rodada);
    }),
  };
  eventos.push({ type: 'combat.updated', combate: ctx.estado.combate });
  return { eventos, ...(rodadas !== undefined && { rodadas }) };
}

export const tratadoresDeArea: Tratadores = {
  'combat.areaDeclare'(ctx, cmd) {
    exigirMestre(ctx);
    return abrirArea(ctx, cmd);
  },

  'combat.areaResist'(ctx, cmd) {
    const combate = exigirCombateAtivo(ctx);
    const area = exigirArea(combate, cmd.areaId);
    const alvo = alvoDa(area, cmd.participanteId);
    const p = participante(combate, alvo.participanteId);
    if (!controla(ctx, p)) throw new Recusa(`Quem resiste é quem joga com ${p.nome}.`);
    if (!area.periciaId) throw new Recusa('Esta área não pede teste.');
    if (alvo.resistencia) throw new Recusa(`${p.nome} já resistiu.`);

    const eventos: EventoDaMesaSemSeq[] = [];
    let resistencia: NonNullable<AlvoDaArea['resistencia']>;
    if (cmd.dados) {
      const dados = conferirDados(ctx, p, area.periciaId, {}, cmd.dados);
      const teste = rolar(ctx, p, area.periciaId, area.dt ?? null, {}, dados);
      eventos.push(...teste.eventos);
      const v = teste.rolagem.veredito;
      resistencia = {
        passou: v === 'sucesso' || v === 'critico',
        total: teste.rolagem.total,
        ...(teste.rolagem.dados && { dados: teste.rolagem.dados }),
      };
    } else {
      // Sem os dados, só o mestre diz como foi (rolado fora do app).
      if (cmd.passou === undefined || !podeConduzirMesa(ctx.quem, ctx.campanha)) {
        throw new Recusa(`Role a resistência de ${p.nome} antes de mandar.`);
      }
      resistencia = { passou: cmd.passou, total: null };
    }

    const atual = exigirCombateAtivo(ctx);
    const resolvido: AlvoDaArea = {
      ...alvo,
      resistencia,
      dano: danoDoAlvo(ctx, atual, area, alvo, resistencia.passou),
    };
    let nova = trocarAlvo(area, resolvido);
    eventos.unshift(gravarArea(ctx, nova));
    if (!resistencia.passou) {
      const daCondicao = condicaoDeQuemFalhou(ctx, nova, alvo.participanteId);
      eventos.push(...daCondicao.eventos);
      if (daCondicao.rodadas !== undefined) {
        nova = trocarAlvo(nova, { ...resolvido, rodadasCondicao: daCondicao.rodadas });
        eventos.push(gravarArea(ctx, nova));
      }
    }
    if (atual.modoAutomacao === 'automatico') {
      const aplicado = aplicarNoAlvo(ctx, nova, resolvido);
      nova = aplicado.area;
      eventos.push(...aplicado.eventos, gravarArea(ctx, nova));
    }
    return eventos;
  },

  'combat.areaApply'(ctx, cmd) {
    exigirMestre(ctx);
    const area = exigirArea(exigirCombateAtivo(ctx), cmd.areaId);
    if (cmd.participanteId) {
      const aplicado = aplicarNoAlvo(ctx, area, alvoDa(area, cmd.participanteId));
      return [...aplicado.eventos, gravarArea(ctx, aplicado.area)];
    }
    const eventos = aplicarTodos(ctx, area);
    if (eventos.length === 0) throw new Recusa('Nenhum alvo esperando para aplicar.');
    return eventos;
  },

  'combat.areaUndo'(ctx, cmd) {
    exigirMestre(ctx);
    const area = exigirArea(exigirCombateAtivo(ctx), cmd.areaId);
    const alvo = alvoDa(area, cmd.participanteId);
    if (!alvo.aplicado) throw new Recusa('O dano desse alvo ainda não foi aplicado.');
    const eventos = alvo.aplicado.ajusteId ? desfazerAjuste(ctx, alvo.aplicado.ajusteId) : [];
    const semAplicar: AlvoDaArea = { ...alvo };
    delete semAplicar.aplicado;
    return [...eventos, gravarArea(ctx, trocarAlvo(area, semAplicar))];
  },

  'combat.areaClose'(ctx, cmd) {
    exigirMestre(ctx);
    const area = exigirArea(exigirCombateAtivo(ctx), cmd.areaId);
    const eventos: EventoDaMesaSemSeq[] = [gravarArea(ctx, null)];
    if (cmd.tirarMolde && area.moldeId) {
      ctx.estado.moldes = (ctx.estado.moldes ?? []).filter((m) => m.id !== area.moldeId);
      eventos.push({ type: 'template.changed', moldes: ctx.estado.moldes });
    }
    return eventos;
  },
};

/** Aplica o dano de todos os alvos que já têm o valor e ainda não foram aplicados. */
function aplicarTodos(ctx: Contexto, inicial: EfeitoEmArea): EventoDaMesaSemSeq[] {
  let area = inicial;
  const eventos: EventoDaMesaSemSeq[] = [];
  let algum = false;
  for (const alvo of inicial.alvos) {
    if (alvo.dano === undefined || alvo.aplicado) continue;
    algum = true;
    try {
      const aplicado = aplicarNoAlvo(ctx, area, alvo);
      area = aplicado.area;
      eventos.push(...aplicado.eventos);
    } catch (erro) {
      // Quem já está em 0 PV ou morto não trava os outros: fica sem aplicar, à vista do mestre.
      if (!(erro instanceof Recusa)) throw erro;
    }
  }
  if (!algum) return [];
  return [...eventos, gravarArea(ctx, area)];
}
