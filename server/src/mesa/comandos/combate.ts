// Modo de combate: controle exclusivo do mestre (iniciar, encerrar, avançar/voltar turno,
// gerenciar participantes), além de `combat.finishTurn` para o jogador no próprio turno.
import {
  AJUSTES_DESFAZIVEIS,
  ajustarVida,
  duracoesAoEditar,
  armasDosItens,
  empunhaArmaPesada,
  estadoDaCarga,
  type AjusteDaVida,
  type OpcoesDoAjuste,
  type VidaNoCombate,
  protecaoDosItens,
  migrarFicha,
  PATRULHA,
  podeConduzirMesa,
  rolarEsgotamentoMental,
  temHabilidade,
  temInabalavel,
  conhecePoder,
  TOQUE_DO_TEMPO,
  TURNO_NOVO,
  type AjusteDaVidaNoCombate,
  type EstadoDoCombate,
  type EventoDaMesaSemSeq,
  type FichaOp2,
  type ModoDeAutomacao,
  type ParticipanteDoCombate,
} from '@membrana/shared';
import { novoId } from '../../db/ids.ts';
import { automacaoLigada, passarAVez } from './condicoes.ts';
import { Recusa, type Contexto, type Tratadores } from './contexto.ts';
import { exigirSemCombateEmOutraCena } from './grupo-dividido.ts';
import { cobrarMaldicoesDeFimDeCena } from './itens.ts';
import { pedirSustentacao } from './rituais-ativos.ts';

export function exigirMestre(ctx: Contexto) {
  if (!podeConduzirMesa(ctx.quem, ctx.campanha)) {
    throw new Recusa('Só o mestre controla o modo de combate.');
  }
}

export function exigirCombateAtivo(ctx: Contexto): EstadoDoCombate {
  const c = ctx.estado.combate;
  if (!c || !c.ativo || c.participantes.length === 0) {
    throw new Recusa('Não há combate ativo nesta mesa.');
  }
  return c;
}

/**
 * Quem não tem vez: o incapacitado, menos o personagem que está morrendo, que usa o turno para o
 * Vigor DT 7 (Cap. 4, "0 PV").
 */
export const perdeAVez = (p: ParticipanteDoCombate) => p.incapacitado && !p.morrendo;

function ordenarPorIniciativa(lista: ParticipanteDoCombate[]): ParticipanteDoCombate[] {
  return [...lista].sort((a, b) => {
    if (b.iniciativa !== a.iniciativa) return b.iniciativa - a.iniciativa;
    // Livro v1.2 (p. 27): em empate, personagem de jogador age antes de NPC.
    if (a.tipo !== b.tipo) return a.tipo === 'jogador' ? -1 : 1;
    return 0;
  });
}

/**
 * Participante com personagem (do jogador ou do mestre): PV e PD vêm da ficha, que é a fonte da
 * verdade (#234); armas, proteção e escudo também, lidos dos itens (#235). Sem ficha no caso (ou
 * ameaça), fica com o que veio.
 */
export function comVidaDaFicha(ctx: Contexto, p: ParticipanteDoCombate): ParticipanteDoCombate {
  if (!p.personagemId) return p.tipo === 'npc' ? semPd(p) : p;
  const alvo = ctx.fichaNoCaso(p.personagemId);
  if (!alvo) return p;
  const ficha = migrarFicha(alvo.ficha);
  const { protecao, escudo } = protecaoDosItens(ficha.itens);
  // A morte gravada na ficha vale em qualquer combate.
  const daMorte = ficha.morto ? { morto: true, incapacitado: true } : {};
  return {
    ...p,
    ...daMorte,
    pv: ficha.pv,
    pvMax: ficha.pvMax,
    pd: ficha.pd,
    pdMax: ficha.pdMax,
    // Toque do tempo (Morte II, Cap. 6) entra como um ataque a mais de quem tem o poder.
    armas: [
      ...armasDosItens(ficha.itens),
      ...(conhecePoder(ficha, 'toque-do-tempo') ? [TOQUE_DO_TEMPO] : []),
    ],
    protecao,
    escudo,
    // Lida a cada vez: se a ocupação mudar no meio do combate, a Patrulha acompanha.
    patrulha: temHabilidade(ficha, PATRULHA) || undefined,
    // A afinidade (Cap. 6): o dano do elemento que vence o dela dobra.
    afinidade: ficha.afinidade ?? undefined,
    // Inabalável (Intuitivo 3, Cap. 5): o dano mental e o de rituais caem 2.
    inabalavel: temInabalavel(ficha) || undefined,
    // Arma Pesada empunhada (equipada): −1 passo na esquiva (Cap. 3).
    armaPesada: empunhaArmaPesada(ficha.itens) || undefined,
    // A carga limita o movimento no turno (Cap. 3); o servidor confere pela ficha na hora.
    carga: cargaQuePesa(ficha),
  };
}

/** A carga que muda o turno: sobrecarregado ou imobilizado; normal fica de fora. */
function cargaQuePesa(ficha: FichaOp2): ParticipanteDoCombate['carga'] {
  const estado = estadoDaCarga(ficha);
  return estado === 'normal' ? undefined : estado;
}

/** Dano (valor negativo) ou cura (positivo) em PV ou PD de um participante, só pelo mestre. */
function ajustarParticipante(
  ctx: Contexto,
  participanteId: string,
  campo: 'pv' | 'pd',
  delta: number,
  origem: string | null,
): EventoDaMesaSemSeq[] {
  exigirMestre(ctx);
  return aplicarNaVida(ctx, participanteId, campo, delta, origem);
}

/**
 * NPCs não têm PD (Cap. 8, "Como ler uma ficha"): quando um efeito pede PD, eles fazem Disciplina.
 * O PD que vier (de uma ficha antiga, de um cliente antigo) sai.
 */
function semPd(p: ParticipanteDoCombate): ParticipanteDoCombate {
  if (p.pd === undefined && p.pdMax === undefined) return p;
  const sem = { ...p };
  delete sem.pd;
  delete sem.pdMax;
  return sem;
}

/** A vida do participante como as regras de `vida.ts` leem. Sem PV (ou PD, no personagem), recusa. */
export function vidaDoParticipante(p: ParticipanteDoCombate): VidaNoCombate {
  const { pv, pvMax } = p;
  // O NPC não tem PD: para as regras, fica em 0 de 0 (nunca Perturbado).
  const pd = p.tipo === 'npc' ? 0 : p.pd;
  const pdMax = p.tipo === 'npc' ? 0 : p.pdMax;
  if (pv === undefined || pvMax === undefined || pd === undefined || pdMax === undefined) {
    throw new Recusa(`${p.nome} não tem PV e PD no combate.`);
  }
  return {
    tipo: p.tipo,
    pv,
    pvMax,
    pd,
    pdMax,
    incapacitado: p.incapacitado,
    condicoes: p.condicoes,
    ...(p.esgotamentoNaCena !== undefined && { esgotamentoNaCena: p.esgotamentoNaCena }),
    ...(p.morrendo && { morrendo: p.morrendo }),
    ...(p.morto && { morto: true }),
  };
}

/** Os campos da vida que um ajuste guarda e o desfazer devolve. */
type CamposDaVida = AjusteDaVidaNoCombate['antes'];

function camposDaVida(v: VidaNoCombate | ParticipanteDoCombate): CamposDaVida {
  return {
    pv: v.pv,
    pd: v.pd,
    incapacitado: v.incapacitado,
    condicoes: v.condicoes,
    ...(v.esgotamentoNaCena !== undefined && { esgotamentoNaCena: v.esgotamentoNaCena }),
    ...(v.morrendo && { morrendo: v.morrendo }),
    ...(v.morto && { morto: true }),
  };
}

/** O participante com a vida nova: os campos opcionais que sumiram saem também. */
function comCampos(p: ParticipanteDoCombate, campos: CamposDaVida): ParticipanteDoCombate {
  const novo: ParticipanteDoCombate = { ...p, ...campos };
  if (campos.esgotamentoNaCena === undefined) delete novo.esgotamentoNaCena;
  if (campos.morrendo === undefined) delete novo.morrendo;
  if (campos.morto === undefined) delete novo.morto;
  // O NPC não tem PD: o 0 que as regras usam não vira campo dele.
  return p.tipo === 'npc' ? semPd(novo) : novo;
}

/**
 * Grava no combate o que as regras decidiram: o participante novo, o ajuste que pode ser desfeito
 * e o evento do registro. Na ficha, só o que mudou em PV ou PD.
 */
export function gravarNaVida(
  ctx: Contexto,
  participanteId: string,
  campo: 'pv' | 'pd',
  r: AjusteDaVida<VidaNoCombate>,
  origem: string | null,
): EventoDaMesaSemSeq[] {
  const atual = exigirCombateAtivo(ctx);
  const achado = atual.participantes.find((p) => p.id === participanteId);
  if (!achado) throw new Recusa('Participante não encontrado no combate.');
  const p = comVidaDaFicha(ctx, achado);

  const registroId = novoId('aju');
  const depois = comCampos(p, camposDaVida(r.vida));
  const ajustes = [
    ...(atual.ajustes ?? []),
    { id: registroId, participanteId, campo, aplicado: r.aplicado, antes: camposDaVida(p) },
  ].slice(-AJUSTES_DESFAZIVEIS);
  const combate: EstadoDoCombate = {
    ...atual,
    participantes: atual.participantes.map((x) => (x.id === participanteId ? depois : x)),
    ajustes,
  };
  ctx.estado.combate = combate;

  const esgotamento = r.pedeEsgotamento ? rolarEsgotamentoMental(ctx.sorteio) : null;
  const eventos: EventoDaMesaSemSeq[] = [
    { type: 'combat.updated', combate },
    {
      type: 'combat.vitalsChanged',
      registroId,
      participanteId,
      nome: p.nome,
      campo,
      aplicado: r.aplicado,
      origem,
      efeitos: r.efeitos,
      ...(esgotamento && {
        esgotamento: { d12: esgotamento.d12, nome: esgotamento.nome, efeito: esgotamento.efeito },
      }),
    },
  ];
  // Por último: só grava na ficha quando nada mais pode recusar.
  const mudouAMorte = (r.vida.morto ?? false) !== (p.morto ?? false);
  if (p.personagemId && ctx.fichaNoCaso(p.personagemId) && (r.aplicado !== 0 || mudouAMorte)) {
    if (r.aplicado !== 0) ctx.ajustarRecurso?.(p.personagemId, campo, r.aplicado);
    if (mudouAMorte) gravarMorteNaFicha(ctx, p.personagemId, r.vida.morto ?? false);
    gravarEsgotamentoNaFicha(ctx, p.personagemId, esgotamento?.d12, r.efeitos);
    eventos.push({
      type: 'character.changed',
      campanhaId: ctx.campanha.id,
      personagemId: p.personagemId,
      removido: false,
    });
  }
  return eventos;
}

/**
 * O Esgotamento mental fica na ficha (Cap. 4: "vale até os PD voltarem acima da metade"): o d12
 * rolado ao ficar Perturbado entra; ao se recompor, sai.
 */
function gravarEsgotamentoNaFicha(
  ctx: Contexto,
  personagemId: string,
  d12: number | undefined,
  efeitos: readonly string[],
) {
  if (d12 !== undefined)
    ctx.mudarFicha?.(personagemId, (ficha) => ({ ...ficha, esgotamento: d12 }));
  else if (efeitos.includes('recomposto')) {
    ctx.mudarFicha?.(personagemId, (ficha) => ({ ...ficha, esgotamento: null }));
  }
}

/** A morte vai para a ficha: fica depois do combate e barra os próximos (só o mestre desfaz). */
function gravarMorteNaFicha(ctx: Contexto, personagemId: string, morto: boolean) {
  ctx.mudarFicha?.(personagemId, (ficha) => ({ ...ficha, morto }));
}

/** A ficha do personagem diz que ele morreu. */
const fichaMorta = (ctx: Contexto, personagemId: string | null) => {
  const noCaso = personagemId ? ctx.fichaNoCaso(personagemId) : null;
  return noCaso ? migrarFicha(noCaso.ficha).morto : false;
};

/** Quem morreu (pela ficha) não entra em combate novo. */
export function semOsMortos<T extends Pick<ParticipanteDoCombate, 'personagemId'>>(
  ctx: Contexto,
  participantes: readonly T[],
): T[] {
  const vivos = participantes.filter((p) => !fichaMorta(ctx, p.personagemId));
  if (participantes.length > 0 && vivos.length === 0) {
    throw new Recusa('Todos esses participantes estão mortos.');
  }
  return vivos;
}

/**
 * O ajuste em si, sem conferir quem manda: o fluxo de ataque (#235) chama daqui quando o modo
 * automático aplica o dano depois da reação do jogador. Em personagem a 0 PV, o dano anota uma
 * falha (ou mata, na execução) em vez de descontar.
 */
export function aplicarNaVida(
  ctx: Contexto,
  participanteId: string,
  campo: 'pv' | 'pd',
  delta: number,
  origem: string | null,
  { custo = false, ...opcoes }: OpcoesDoAjuste & { custo?: boolean } = {},
): EventoDaMesaSemSeq[] {
  const atual = exigirCombateAtivo(ctx);
  const achado = atual.participantes.find((p) => p.id === participanteId);
  if (!achado) throw new Recusa('Participante não encontrado no combate.');
  const p = comVidaDaFicha(ctx, achado);
  if (p.morto) throw new Recusa(`${p.nome} morreu.`);
  if (campo === 'pd' && p.tipo === 'npc') {
    throw new Recusa(`NPCs não têm PD: quando um efeito pede PD, ${p.nome} faz Disciplina.`);
  }
  // Com a automação ligada, qualquer cura estanca o Sangrando (#237).
  const r = ajustarVida(vidaDoParticipante(p), campo, delta, {
    estancaSangramento: automacaoLigada(atual),
    ...opcoes,
  });
  if (r.aplicado === 0 && r.efeitos.length === 0) {
    const nome = campo === 'pv' ? 'PV' : 'PD';
    throw new Recusa(
      delta < 0 ? `${p.nome} já está com 0 ${nome}.` : `${p.nome} já está com o ${nome} máximo.`,
    );
  }
  const eventos = gravarNaVida(ctx, participanteId, campo, r, origem);
  // Dano em quem sustenta um ritual (Cap. 6): Disciplina DT 7 + metade do dano. O que ele mesmo paga
  // (o PD do ritual, o PV do Flagelador) não é dano.
  if (delta < 0 && !custo) eventos.push(...pedirSustentacao(ctx, participanteId, -delta));
  return eventos;
}

/**
 * Desfaz um ajuste de PV/PD, sem conferir quem manda: o mestre pelo combate, ou quem usou o item
 * de cura (issue 240) ao desfazer o uso.
 */
export function desfazerAjuste(ctx: Contexto, registroId: string): EventoDaMesaSemSeq[] {
  const atual = exigirCombateAtivo(ctx);
  const ajustes = atual.ajustes ?? [];
  const ajuste = ajustes.find((a) => a.id === registroId);
  if (!ajuste) throw new Recusa('Esse ajuste não pode mais ser desfeito.');
  const posteriores = ajustes.filter(
    (a) =>
      a.participanteId === ajuste.participanteId && ajustes.indexOf(a) > ajustes.indexOf(ajuste),
  );
  if (posteriores.length > 0) throw new Recusa('Desfaça antes o ajuste mais recente.');
  const p = atual.participantes.find((x) => x.id === ajuste.participanteId);
  if (!p) throw new Recusa('Participante não encontrado no combate.');

  const restaurado = comCampos(p, ajuste.antes);
  const mudouAMorte = (ajuste.antes.morto ?? false) !== (p.morto ?? false);
  const combate: EstadoDoCombate = {
    ...atual,
    participantes: atual.participantes.map((x) => (x.id === p.id ? restaurado : x)),
    ajustes: ajustes.filter((a) => a.id !== ajuste.id),
  };
  ctx.estado.combate = combate;
  const eventos: EventoDaMesaSemSeq[] = [
    { type: 'combat.updated', combate },
    {
      type: 'combat.vitalsUndone',
      registroId: ajuste.id,
      participanteId: p.id,
      nome: p.nome,
    },
  ];
  if ((ajuste.aplicado !== 0 || mudouAMorte) && p.personagemId && ctx.fichaNoCaso(p.personagemId)) {
    if (ajuste.aplicado !== 0) ctx.ajustarRecurso?.(p.personagemId, ajuste.campo, -ajuste.aplicado);
    if (mudouAMorte) gravarMorteNaFicha(ctx, p.personagemId, ajuste.antes.morto ?? false);
    eventos.push({
      type: 'character.changed',
      campanhaId: ctx.campanha.id,
      personagemId: p.personagemId,
      removido: false,
    });
  }
  return eventos;
}

/**
 * Começa o combate com as iniciativas já roladas: na ordem (empate, jogador antes de NPC), com PV,
 * PD, armas e proteção lidos da ficha. Usado pelo início direto e pelo fim da fase de iniciativa.
 */
export function comecarCombate(
  ctx: Contexto,
  participantes: readonly ParticipanteDoCombate[],
  modo: ModoDeAutomacao,
): EventoDaMesaSemSeq[] {
  const ordenados = ordenarPorIniciativa(
    semOsMortos(ctx, participantes).map((p) => comVidaDaFicha(ctx, p)),
  );
  const primeiroAtivo = ordenados.findIndex((p) => !perdeAVez(p));
  const novo: EstadoDoCombate = {
    ativo: true,
    modoAutomacao: modo,
    rodada: 1,
    turnoIndex: primeiroAtivo >= 0 ? primeiroAtivo : 0,
    participantes: ordenados,
    turno: TURNO_NOVO,
  };
  ctx.estado.combate = novo;
  const eventos: EventoDaMesaSemSeq[] = [];
  // Se havia iniciativa sendo rolada, ela acaba aqui.
  if (ctx.estado.iniciativa) {
    ctx.estado.iniciativa = null;
    eventos.push({ type: 'combat.initiativeChanged', iniciativa: null });
  }
  return [
    ...eventos,
    { type: 'combat.updated', combate: novo },
    { type: 'combat.started', rodada: 1, participantes: ordenados.length },
  ];
}

/** A rodada virou: a reação de cada um volta (Cap. 4, "Começo do combate", 3). */
function devolverReacoes(combate: EstadoDoCombate): EstadoDoCombate {
  if (combate.participantes.every((p) => p.reacoes === undefined)) return combate;
  return {
    ...combate,
    participantes: combate.participantes.map((p) => {
      if (p.reacoes === undefined) return p;
      const zerado = { ...p };
      delete zerado.reacoes;
      return zerado;
    }),
  };
}

/**
 * Avança para o próximo turno (pulando incapacitados se houver outros aptos). Turno novo,
 * orçamento novo: a ação importante e o movimento voltam (turno.ts); rodada nova, a reação de
 * todos também.
 */
export function avancarTurno(combate: EstadoDoCombate): {
  combate: EstadoDoCombate;
  mudouRodada: boolean;
} {
  const n = combate.participantes.length;
  const algumAtivo = combate.participantes.some((p) => !perdeAVez(p));
  let idx = combate.turnoIndex;
  let rodada = combate.rodada;
  let mudouRodada = false;

  for (let tentativa = 0; tentativa < n; tentativa++) {
    idx += 1;
    if (idx >= n) {
      idx = 0;
      rodada += 1;
      mudouRodada = true;
    }
    const daVez = combate.participantes[idx];
    if (!algumAtivo || !daVez || !perdeAVez(daVez)) break;
  }

  const seguinte: EstadoDoCombate = { ...combate, rodada, turnoIndex: idx, turno: TURNO_NOVO };
  return { combate: mudouRodada ? devolverReacoes(seguinte) : seguinte, mudouRodada };
}

/** Volta para o turno anterior (decrementando rodada se passar do índice 0, mínimo 1). */
function voltarTurno(combate: EstadoDoCombate): { combate: EstadoDoCombate; mudouRodada: boolean } {
  const n = combate.participantes.length;
  const algumAtivo = combate.participantes.some((p) => !perdeAVez(p));
  let idx = combate.turnoIndex;
  let rodada = combate.rodada;
  let mudouRodada = false;

  for (let tentativa = 0; tentativa < n; tentativa++) {
    idx -= 1;
    if (idx < 0) {
      if (rodada <= 1) {
        idx = 0;
        break;
      }
      idx = n - 1;
      rodada -= 1;
      mudouRodada = true;
    }
    const daVez = combate.participantes[idx];
    if (!algumAtivo || !daVez || !perdeAVez(daVez)) break;
  }

  return {
    combate: { ...combate, rodada, turnoIndex: idx, turno: TURNO_NOVO },
    mudouRodada,
  };
}

export const tratadoresDeCombate: Tratadores = {
  'combat.start'(ctx, cmd) {
    exigirMestre(ctx);
    exigirSemCombateEmOutraCena(ctx);
    return comecarCombate(ctx, cmd.participantes, cmd.modo ?? 'assistido');
  },

  'combat.end'(ctx) {
    exigirMestre(ctx);
    const atual = exigirCombateAtivo(ctx);
    const rodadaFinal = atual.rodada;
    ctx.estado.combate = null;
    return [
      { type: 'combat.updated', combate: null },
      { type: 'combat.ended', rodada: rodadaFinal },
      ...cobrarMaldicoesDeFimDeCena(ctx, false),
    ];
  },

  'combat.nextTurn'(ctx) {
    exigirMestre(ctx);
    const atual = exigirCombateAtivo(ctx);
    return passarAVez(ctx, atual);
  },

  'combat.prevTurn'(ctx) {
    exigirMestre(ctx);
    const atual = exigirCombateAtivo(ctx);
    const { combate, mudouRodada } = voltarTurno(atual);
    ctx.estado.combate = combate;
    const eventos: EventoDaMesaSemSeq[] = [{ type: 'combat.updated', combate }];
    if (mudouRodada) eventos.push({ type: 'combat.roundChanged', rodada: combate.rodada });
    return eventos;
  },

  'combat.finishTurn'(ctx) {
    const atual = exigirCombateAtivo(ctx);
    const daVez = atual.participantes[atual.turnoIndex];
    const ehDoJogador =
      daVez &&
      (daVez.donoId === ctx.quem.id ||
        (daVez.personagemId !== null &&
          ctx.personagem(daVez.personagemId)?.donoId === ctx.quem.id));
    if (!podeConduzirMesa(ctx.quem, ctx.campanha) && !ehDoJogador) {
      throw new Recusa('Não é o seu turno para encerrar.');
    }
    return passarAVez(ctx, atual);
  },

  'combat.addParticipant'(ctx, cmd) {
    exigirMestre(ctx);
    const atual = exigirCombateAtivo(ctx);
    if (atual.participantes.some((p) => p.id === cmd.participante.id)) {
      throw new Recusa('Este participante já está no combate.');
    }
    if (fichaMorta(ctx, cmd.participante.personagemId)) {
      throw new Recusa(`${cmd.participante.nome} morreu: não entra em combate.`);
    }
    const ativoId = atual.participantes[atual.turnoIndex]?.id;
    const novaLista = ordenarPorIniciativa([
      ...atual.participantes,
      comVidaDaFicha(ctx, cmd.participante),
    ]);
    const novoIdx = ativoId ? novaLista.findIndex((p) => p.id === ativoId) : 0;
    const combate: EstadoDoCombate = {
      ...atual,
      participantes: novaLista,
      turnoIndex: novoIdx >= 0 ? novoIdx : 0,
    };
    ctx.estado.combate = combate;
    return [{ type: 'combat.updated', combate }];
  },

  'combat.removeParticipant'(ctx, cmd) {
    exigirMestre(ctx);
    const atual = exigirCombateAtivo(ctx);
    const idxRemovido = atual.participantes.findIndex((p) => p.id === cmd.id);
    if (idxRemovido < 0) throw new Recusa('Participante não encontrado no combate.');
    const restantes = atual.participantes.filter((p) => p.id !== cmd.id);
    if (restantes.length === 0) {
      ctx.estado.combate = null;
      return [
        { type: 'combat.updated', combate: null },
        { type: 'combat.ended', rodada: atual.rodada },
      ];
    }
    let novoIdx = atual.turnoIndex;
    if (idxRemovido < atual.turnoIndex) novoIdx -= 1;
    if (novoIdx >= restantes.length) novoIdx = 0;
    // Saiu quem estava na vez: o próximo começa o turno do zero.
    const saiuDaVez = idxRemovido === atual.turnoIndex;
    const combate: EstadoDoCombate = {
      ...atual,
      participantes: restantes,
      turnoIndex: novoIdx,
      ...(saiuDaVez && { turno: TURNO_NOVO }),
    };
    ctx.estado.combate = combate;
    return [{ type: 'combat.updated', combate }];
  },

  'combat.updateParticipant'(ctx, cmd) {
    exigirMestre(ctx);
    const atual = exigirCombateAtivo(ctx);
    const alvo = atual.participantes.find((p) => p.id === cmd.id);
    if (!alvo) throw new Recusa('Participante não encontrado no combate.');
    const ativoId = atual.participantes[atual.turnoIndex]?.id;
    const atualizados = atual.participantes.map((p) => {
      if (p.id !== cmd.id) return p;
      const novo: ParticipanteDoCombate = {
        ...p,
        ...(cmd.iniciativa !== undefined && { iniciativa: cmd.iniciativa }),
        ...(cmd.oculto !== undefined && { oculto: cmd.oculto }),
        ...(cmd.incapacitado !== undefined && { incapacitado: cmd.incapacitado }),
        ...(cmd.condicoes !== undefined && { condicoes: cmd.condicoes }),
      };
      // A duração de cada condição (#237): a pedida, a que já tinha, ou a do livro na nova.
      if (cmd.condicoes !== undefined || cmd.duracoes !== undefined) {
        const duracoes = duracoesAoEditar(p, novo.condicoes, cmd.duracoes, atual.rodada);
        if (Object.keys(duracoes).length > 0) novo.duracoes = duracoes;
        else delete novo.duracoes;
      }
      // Reativar à mão é a palavra final do mestre: tira também a morte (o capturado vivo).
      if (cmd.incapacitado === false) {
        delete novo.morto;
        delete novo.morrendo;
      }
      return novo;
    });
    const listaFinal =
      cmd.iniciativa !== undefined ? ordenarPorIniciativa(atualizados) : atualizados;
    const novoIdx = ativoId ? listaFinal.findIndex((p) => p.id === ativoId) : 0;
    const combate: EstadoDoCombate = {
      ...atual,
      participantes: listaFinal,
      turnoIndex: novoIdx >= 0 ? novoIdx : 0,
    };
    ctx.estado.combate = combate;
    const eventos: EventoDaMesaSemSeq[] = [{ type: 'combat.updated', combate }];
    // Reativou um personagem morto: a ficha também deixa de estar morta.
    const personagemId = alvo.personagemId;
    if (cmd.incapacitado === false && fichaMorta(ctx, personagemId) && personagemId) {
      gravarMorteNaFicha(ctx, personagemId, false);
      eventos.push({
        type: 'character.changed',
        campanhaId: ctx.campanha.id,
        personagemId,
        removido: false,
      });
    }
    return eventos;
  },

  'combat.reorder'(ctx, cmd) {
    exigirMestre(ctx);
    const atual = exigirCombateAtivo(ctx);
    const porId = new Map(atual.participantes.map((p) => [p.id, p]));
    const reordenados: ParticipanteDoCombate[] = [];
    for (const pid of cmd.ordem) {
      const p = porId.get(pid);
      if (p) {
        reordenados.push(p);
        porId.delete(pid);
      }
    }
    for (const resto of porId.values()) reordenados.push(resto);
    const ativoId = atual.participantes[atual.turnoIndex]?.id;
    const novoIdx = ativoId ? reordenados.findIndex((p) => p.id === ativoId) : 0;
    const combate: EstadoDoCombate = {
      ...atual,
      participantes: reordenados,
      turnoIndex: novoIdx >= 0 ? novoIdx : 0,
    };
    ctx.estado.combate = combate;
    return [{ type: 'combat.updated', combate }];
  },

  'combat.applyDamage'(ctx, cmd) {
    return ajustarParticipante(ctx, cmd.participanteId, cmd.tipo, -cmd.valor, cmd.origem ?? null);
  },

  'combat.applyHeal'(ctx, cmd) {
    return ajustarParticipante(ctx, cmd.participanteId, cmd.tipo, cmd.valor, null);
  },

  /** Desfaz o último ajuste de PV/PD de um participante (e o que ele disparou sozinho). */
  'combat.undoDamage'(ctx, cmd) {
    exigirMestre(ctx);
    return desfazerAjuste(ctx, cmd.registroId);
  },
};
