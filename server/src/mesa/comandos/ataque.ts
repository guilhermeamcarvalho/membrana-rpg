// Fluxo de ataque no combate (#235): declarar → reagir → resolver → aplicar.
//   - `combat.attackDeclare`: quem ataca escolhe o alvo e a arma (da ficha, pelo índice; o mestre
//     também descreve uma na hora). Confere a vez, o alcance no mapa e gasta a ação importante.
//   - `combat.attackReact`: o dono do alvo (ou o mestre) escolhe a reação. O servidor rola tudo:
//     personagens pela ficha (Ímpeto, falha crítica e registro, como `test.resolve`), ameaças pelos
//     dados do Escudo. Resolve com `resolverAtaque` (ordem oficial do dano).
//   - Modo assistido: o resultado espera o "Aplicar" do mestre (`combat.attackApply`), que pode
//     ajustar o valor. Automático: o dano entra na hora. Manual: o fluxo fica desligado.
//   - Ímpeto e habilidades (#236): quem ataca escolhe ao declarar, quem reage ao reagir; são
//     conferidos na hora e gastos na rolagem. Cada reação conta para o alvo (sem limite).
//   - Dados físicos: quem rola na mão informa os valores no próprio comando (quem ataca ao declarar,
//     quem reage ao reagir). O jogador segue o modo da ficha e a opção do caso, como no
//     `test.report`; o mestre informa quando quiser, também pelas ameaças. Os dados do ataque
//     esperam a reação no estado (só o mestre os vê) e entram na resolução no lugar do sorteio.
import {
  type ArmaOp2,
  type DadosInformados,
  alcanceDoAtaque,
  DESARMADO,
  DT_ATAQUE_BLOQUEADO,
  DT_COBERTURA_PARCIAL,
  ehADistancia,
  ErroDeRegra,
  migrarFicha,
  periciaDaReacao,
  podeConduzirMesa,
  prepararTeste,
  reacoesPossiveis,
  registrarTesteInformado,
  type RelatoDeTesteOp2,
  resolverAtaque,
  resolverTeste,
  resolverTesteInformado,
  testarPericia,
  testeDeAmeaca,
  type AtaqueNoCombate,
  type EstadoDoCombate,
  type EventoDaMesaSemSeq,
  type ParticipanteDoCombate,
  type PericiaOp2,
  type RolagemDoAtaque,
} from '@membrana/shared';
import { novoId } from '../../db/ids.ts';
import { aplicarNaVida, comVidaDaFicha, exigirCombateAtivo, exigirMestre } from './combate.ts';
import { Recusa, type Contexto, type Tratadores } from './contexto.ts';
import { exigirCargaDaArma, gastarCargaDaArma } from './itens.ts';
import { gastarAcaoDoTeste } from './turno.ts';

const ehMestre = (ctx: Contexto) => podeConduzirMesa(ctx.quem, ctx.campanha);

/** O que o personagem gasta na rolagem: o Ímpeto e as habilidades, como no `test.resolve`. */
interface GastosDaRolagem {
  impeto?: boolean | undefined;
  habilidades?: string[] | undefined;
}

const temGastos = (g: GastosDaRolagem) => g.impeto === true || (g.habilidades?.length ?? 0) > 0;

/** Só o que foi pedido, sem campos vazios. */
const soOsGastos = (g: GastosDaRolagem): Pick<AtaqueNoCombate, 'impeto' | 'habilidades'> => ({
  ...(g.impeto && { impeto: true }),
  ...(g.habilidades?.length && { habilidades: g.habilidades }),
});

/**
 * Confere antes de rolar se o personagem pode gastar o que pediu nesta perícia (saldo da barra,
 * habilidade da ficha, uso na cena): a recusa vem agora, não no meio da resolução.
 */
function conferirGastos(
  ctx: Contexto,
  p: ParticipanteDoCombate,
  periciaId: PericiaOp2 | null,
  gastos: GastosDaRolagem,
) {
  if (!temGastos(gastos)) return;
  if (!periciaId) throw new Recusa('Esta reação não tem teste: não há onde gastar.');
  const noCaso = p.personagemId ? ctx.fichaNoCaso(p.personagemId) : null;
  if (!noCaso) throw new Recusa(`${p.nome} não tem ficha de personagem para gastar na rolagem.`);
  try {
    prepararTeste(migrarFicha(noCaso.ficha), { periciaId, ...gastos });
  } catch (erro) {
    if (erro instanceof ErroDeRegra) throw new Recusa(erro.message);
    throw erro;
  }
}

/** Quem pode agir pelo participante: o mestre, o dono do token ou o dono do personagem. */
function controla(ctx: Contexto, p: ParticipanteDoCombate): boolean {
  if (ehMestre(ctx)) return true;
  if (p.donoId === ctx.quem.id) return true;
  return p.personagemId !== null && ctx.personagem(p.personagemId)?.donoId === ctx.quem.id;
}

function participante(combate: EstadoDoCombate, id: string): ParticipanteDoCombate {
  const p = combate.participantes.find((x) => x.id === id);
  if (!p) throw new Recusa('Participante não encontrado no combate.');
  return p;
}

/** Distância em quadrados entre os tokens, de centro a centro; nula sem tokens ou sem mapa. */
function distanciaEntre(
  ctx: Contexto,
  a: ParticipanteDoCombate,
  b: ParticipanteDoCombate,
): number | null {
  const celula = ctx.estado.mapa?.grade.celula ?? 0;
  const ta = ctx.estado.tokens.find((t) => t.id === a.tokenId);
  const tb = ctx.estado.tokens.find((t) => t.id === b.tokenId);
  if (!ta || !tb || celula <= 0) return null;
  return Math.hypot(tb.x - ta.x, tb.y - ta.y) / celula;
}

/** Os dados informados no formato do teste com dados físicos (`test.report`). */
const relatoDos = (dados: DadosInformados): RelatoDeTesteOp2 => ({
  resultado: { modo: 'dados', valores: dados.valores },
  ...(dados.falhaCritica && { falhaCritica: dados.falhaCritica }),
});

function pelaRegra<T>(regra: () => T): T {
  try {
    return regra();
  } catch (erro) {
    if (erro instanceof ErroDeRegra) throw new Recusa(erro.message);
    throw erro;
  }
}

/**
 * Confere, antes de gravar qualquer coisa, se a rolagem pode (ou precisa) vir de dados físicos e se
 * os valores servem para os dados do teste. O jogador segue o modo da ficha e a opção do caso; o
 * mestre rola na mão quando quiser.
 */
function conferirDados(
  ctx: Contexto,
  p: ParticipanteDoCombate,
  periciaId: PericiaOp2,
  gastos: GastosDaRolagem,
  dados: DadosInformados | undefined,
) {
  const noCaso = p.personagemId ? ctx.fichaNoCaso(p.personagemId) : null;
  if (noCaso) {
    const ficha = migrarFicha(noCaso.ficha);
    if (!ehMestre(ctx)) {
      if (!dados && ficha.modoDados === 'fisico') {
        throw new Recusa(
          'Esta ficha está no modo de dados físicos: role na mão e informe os dados.',
        );
      }
      if (dados && ficha.modoDados !== 'fisico') {
        throw new Recusa('Esta ficha está no modo de dados virtuais: quem rola é o app.');
      }
      if (dados && !noCaso.dadosFisicos) {
        throw new Recusa(
          'O mestre deste caso não permite dados físicos. Troque a ficha para dados virtuais.',
        );
      }
    }
    if (dados) {
      pelaRegra(() =>
        registrarTesteInformado(
          ficha,
          { periciaId, dt: null, ...soOsGastos(gastos) },
          relatoDos(dados),
        ),
      );
    }
    return;
  }
  if (!dados || !p.ficha) return;
  if (dados.falhaCritica) throw new Recusa('A ameaça não rola a tabela de falha crítica.');
  const ficha = p.ficha;
  pelaRegra(() => resolverTesteInformado(testeDeAmeaca(ficha, periciaId, null), dados.valores));
}

/** Tem com que rolar: personagem com ficha no caso ou ameaça com os dados do Escudo. */
function podeRolar(ctx: Contexto, p: ParticipanteDoCombate): boolean {
  return (p.personagemId !== null && ctx.fichaNoCaso(p.personagemId) !== null) || !!p.ficha;
}

function exigirQuePossaRolar(ctx: Contexto, p: ParticipanteDoCombate) {
  if (!podeRolar(ctx, p)) {
    throw new Recusa(`${p.nome} não tem ficha para rolar: resolva este ataque à mão.`);
  }
}

/**
 * Rola uma perícia do participante. Personagem: pela ficha, com tudo o que `test.resolve` faz
 * (gasta e ganha Ímpeto, falha crítica, registro). Ameaça: os dados do Escudo, sem gravar nada. Com
 * os dados físicos, valem os valores informados (como no `test.report`), e nada é sorteado.
 */
function rolar(
  ctx: Contexto,
  p: ParticipanteDoCombate,
  periciaId: PericiaOp2,
  dt: number | null,
  gastos: GastosDaRolagem = {},
  dados?: DadosInformados,
): { rolagem: RolagemDoAtaque; eventos: EventoDaMesaSemSeq[]; testeId: string | null } {
  const noCaso = p.personagemId ? ctx.fichaNoCaso(p.personagemId) : null;
  if (p.personagemId && noCaso) {
    const personagemId = p.personagemId;
    const ficha = migrarFicha(noCaso.ficha);
    const pedido = { periciaId, dt, ...soOsGastos(gastos) };
    const teste = pelaRegra(() =>
      dados
        ? registrarTesteInformado(ficha, pedido, relatoDos(dados))
        : testarPericia(ficha, pedido, ctx.sorteio),
    );
    const registro = ctx.gravarTeste({
      personagemId,
      autorId: ctx.quem.id,
      origem: dados ? 'fisico' : 'virtual',
      periciaId,
      teste,
    });
    const { total, ra, rb, veredito } = teste.resultado;
    return {
      rolagem: { total, ra, rb, veredito },
      testeId: registro.id,
      eventos: [
        { type: 'test.resolved', registro },
        { type: 'character.changed', campanhaId: ctx.campanha.id, personagemId, removido: false },
      ],
    };
  }
  // exigirQuePossaRolar já garantiu a ficha da ameaça.
  const ficha = p.ficha;
  if (!ficha) throw new Recusa(`${p.nome} não tem ficha para rolar.`);
  const teste = testeDeAmeaca(ficha, periciaId, dt);
  const { total, ra, rb, veredito } = pelaRegra(() =>
    dados ? resolverTesteInformado(teste, dados.valores) : resolverTeste(teste, ctx.sorteio),
  );
  return { rolagem: { total, ra, rb, veredito }, eventos: [], testeId: null };
}

/** A arma com que o alvo revida: a primeira de corpo a corpo da ficha, ou desarmado. */
const armaDoRevide = (p: ParticipanteDoCombate) =>
  p.armas?.find((a) => a.alcance === 'corpo' && a.nome !== DESARMADO.nome) ?? DESARMADO;

/** Aplica o dano no PV de quem sofre; se não der (sem PV no combate, já em 0), não aplica. */
function aplicarDano(
  ctx: Contexto,
  sofreId: string,
  valor: number,
  origem: string,
): { aplicado: boolean; eventos: EventoDaMesaSemSeq[] } {
  try {
    return { aplicado: true, eventos: aplicarNaVida(ctx, sofreId, 'pv', -valor, origem) };
  } catch (erro) {
    if (erro instanceof Recusa) return { aplicado: false, eventos: [] };
    throw erro;
  }
}

/** Rola, resolve e (no automático) aplica. Deixa o estado do combate pronto e devolve os eventos. */
function resolver(
  ctx: Contexto,
  combate: EstadoDoCombate,
  ataque: AtaqueNoCombate,
  reacao: AtaqueNoCombate['reacoes'][number],
  gastosDaDefesa: GastosDaRolagem = {},
  dadosDaDefesa?: DadosInformados,
): EventoDaMesaSemSeq[] {
  const atacante = comVidaDaFicha(ctx, participante(combate, ataque.atacanteId));
  const alvo = comVidaDaFicha(ctx, participante(combate, ataque.alvoId));
  const periciaDoAtaque: PericiaOp2 = ehADistancia(ataque.arma) ? 'pontaria' : 'luta';
  const periciaDaDefesa = periciaDaReacao(reacao);
  // Confere tudo antes de rolar: um teste de personagem já fica gravado.
  exigirQuePossaRolar(ctx, atacante);
  if (periciaDaDefesa) exigirQuePossaRolar(ctx, alvo);

  const eventos: EventoDaMesaSemSeq[] = [];
  // Teste oposto: a defesa rola primeiro, sem DT; o ataque precisa superá-la (o empate é da
  // defesa); depois a DT da defesa vira o total do ataque, e o teste dela ganha o veredito.
  let defesa: RolagemDoAtaque | null = null;
  let testeDaDefesa: string | null = null;
  if (periciaDaDefesa) {
    const d = rolar(ctx, alvo, periciaDaDefesa, null, gastosDaDefesa, dadosDaDefesa);
    defesa = d.rolagem;
    testeDaDefesa = d.testeId;
    eventos.push(...d.eventos);
  }
  const dtDoAtaque = defesa
    ? defesa.total + 1
    : ehADistancia(ataque.arma) && ataque.cobertura
      ? DT_COBERTURA_PARCIAL
      : DT_ATAQUE_BLOQUEADO;
  const a = rolar(ctx, atacante, periciaDoAtaque, dtDoAtaque, ataque, ataque.dadosFisicos);
  eventos.push(...a.eventos);
  if (testeDaDefesa) {
    const julgado = ctx.julgarTeste(testeDaDefesa, a.rolagem.total);
    if (typeof julgado !== 'string') {
      eventos.push(
        { type: 'test.judged', registro: julgado },
        {
          type: 'character.changed',
          campanhaId: ctx.campanha.id,
          personagemId: julgado.personagemId,
          removido: false,
        },
      );
    }
  }

  const r = resolverAtaque({
    reacao,
    arma: ataque.arma,
    ataque: a.rolagem,
    defesa,
    armaDoDefensor: armaDoRevide(alvo),
    metade: ataque.metade,
    bonusDano: ataque.bonusDano,
    fracoAoElemento: ataque.fracoAoElemento,
    cobertura: ataque.cobertura,
    protecaoDoDefensor: alvo.protecao ?? 0,
    escudoDoDefensor: alvo.escudo ?? false,
    protecaoDoAtacante: atacante.protecao ?? 0,
  });
  const sofreId = r.sofre === 'alvo' ? alvo.id : r.sofre === 'atacante' ? atacante.id : null;
  const sofreNome = r.sofre === 'alvo' ? alvo.nome : r.sofre === 'atacante' ? atacante.nome : null;
  const resolucao = {
    reacao,
    ataque: a.rolagem,
    defesa,
    acertou: r.acertou,
    sofreId,
    dt: defesa ? null : r.dt,
    calculo: r.calculo,
    dano: r.dano,
  };

  const automatico = (combate.modoAutomacao ?? 'assistido') === 'automatico';
  const temDano = sofreId !== null && r.dano > 0;
  // Sem dano, nada a esperar; no assistido, o resultado fica até o mestre aplicar.
  const esperando = temDano && !automatico;
  ctx.estado.combate = {
    ...combate,
    ataque: esperando ? { ...ataque, fase: 'resolvido', resolucao } : null,
  };

  let aplicado = false;
  const depois: EventoDaMesaSemSeq[] = [];
  if (temDano && automatico) {
    const feito = aplicarDano(ctx, sofreId, r.dano, `${atacante.nome} · ${ataque.arma.nome}`);
    aplicado = feito.aplicado;
    depois.push(...feito.eventos);
  }
  if (!aplicado) depois.unshift({ type: 'combat.updated', combate: ctx.estado.combate });

  return [
    ...eventos,
    {
      type: 'combat.attackResolved',
      ataqueId: ataque.id,
      atacanteId: atacante.id,
      atacanteNome: atacante.nome,
      alvoId: alvo.id,
      alvoNome: alvo.nome,
      arma: ataque.arma.nome,
      ...resolucao,
      sofreNome,
      aplicado,
    },
    ...depois,
  ];
}

function exigirAutomacao(combate: EstadoDoCombate) {
  if ((combate.modoAutomacao ?? 'assistido') === 'manual') {
    throw new Recusa('O combate está no modo manual: role e aplique o dano à mão.');
  }
}

function exigirAtaque(combate: EstadoDoCombate, ataqueId: string, fase: AtaqueNoCombate['fase']) {
  const ataque = combate.ataque;
  if (!ataque || ataque.id !== ataqueId)
    throw new Recusa('Esse ataque não está mais em andamento.');
  if (ataque.fase !== fase) {
    throw new Recusa(
      fase === 'reacao' ? 'Esse ataque já foi resolvido.' : 'Esse ataque ainda espera a reação.',
    );
  }
  return ataque;
}

export const tratadoresDeAtaque: Tratadores = {
  'combat.setMode'(ctx, cmd) {
    exigirMestre(ctx);
    const atual = exigirCombateAtivo(ctx);
    // Ao desligar a automação, o ataque em andamento sai: o mestre segue à mão.
    const combate: EstadoDoCombate = {
      ...atual,
      modoAutomacao: cmd.modo,
      ...(cmd.modo === 'manual' && { ataque: null }),
    };
    ctx.estado.combate = combate;
    return [{ type: 'combat.updated', combate }];
  },

  'combat.attackDeclare'(ctx, cmd) {
    const inicio = exigirCombateAtivo(ctx);
    exigirAutomacao(inicio);
    if (inicio.ataque) throw new Recusa('Há um ataque esperando resolução: termine-o antes.');
    const atacante = comVidaDaFicha(ctx, participante(inicio, cmd.atacanteId));
    const alvo = comVidaDaFicha(ctx, participante(inicio, cmd.alvoId));
    if (atacante.id === alvo.id) throw new Recusa('Escolha outro alvo.');
    if (atacante.incapacitado) throw new Recusa(`${atacante.nome} está incapacitado.`);

    const mestre = ehMestre(ctx);
    if (!mestre) {
      if (!controla(ctx, atacante)) throw new Recusa('Você só ataca com o seu personagem.');
      if (inicio.participantes[inicio.turnoIndex]?.id !== atacante.id) {
        throw new Recusa('Só dá para atacar na sua vez.');
      }
    }
    let arma: ArmaOp2;
    if (typeof cmd.arma === 'number') {
      const daFicha = (atacante.armas ?? [DESARMADO])[cmd.arma];
      if (!daFicha) throw new Recusa('Essa arma não está na ficha.');
      arma = daFicha;
    } else {
      if (!mestre) throw new Recusa('Escolha uma arma da sua ficha.');
      arma = cmd.arma;
    }

    const distancia = distanciaEntre(ctx, atacante, alvo);
    const alcance = distancia === null ? null : alcanceDoAtaque(arma, distancia);
    if (alcance && distancia !== null && !alcance.dentro) {
      const quadrados = (Math.round(distancia * 10) / 10).toLocaleString('pt-BR');
      throw new Recusa(
        `${alvo.nome} está fora do alcance de ${arma.nome} (${quadrados} quadrados).`,
      );
    }
    exigirQuePossaRolar(ctx, atacante);
    const gastos = soOsGastos(cmd);
    const periciaDoAtaque = ehADistancia(arma) ? 'pontaria' : 'luta';
    conferirGastos(ctx, atacante, periciaDoAtaque, gastos);
    conferirDados(ctx, atacante, periciaDoAtaque, gastos, cmd.dadosFisicos);
    // A arma que gasta carga (Rajada) precisa de carga; ela sai no fim, quando nada mais recusa.
    const cargaDe =
      arma.consomeCarga && arma.itemId && atacante.personagemId
        ? { personagemId: atacante.personagemId, itemId: arma.itemId }
        : null;
    if (cargaDe) exigirCargaDaArma(ctx, cargaDe.personagemId, cargaDe.itemId);

    // Na vez do jogador, atacar é a ação importante (turno.ts); o mestre nunca é barrado.
    const doTurno =
      !mestre && atacante.personagemId ? gastarAcaoDoTeste(ctx, atacante.personagemId) : [];
    const combate = ctx.estado.combate ?? inicio;

    const ataque: AtaqueNoCombate = {
      id: novoId('atq'),
      atacanteId: atacante.id,
      alvoId: alvo.id,
      arma,
      distancia: distancia === null ? null : Math.round(distancia * 10) / 10,
      metade: alcance?.metade ?? false,
      bonusDano: cmd.bonusDano ?? 0,
      fracoAoElemento: cmd.fracoAoElemento ?? false,
      cobertura: cmd.cobertura ?? false,
      reacoes: reacoesPossiveis({
        aDistancia: ehADistancia(arma),
        escudo: alvo.escudo ?? false,
        incapacitado: alvo.incapacitado,
        condicoes: alvo.condicoes,
      }),
      ...gastos,
      ...(cmd.dadosFisicos && { dadosFisicos: cmd.dadosFisicos }),
      fase: 'reacao',
    };
    const carga = () =>
      cargaDe ? gastarCargaDaArma(ctx, cargaDe.personagemId, cargaDe.itemId) : [];
    // Sem reação possível (caído, tiro sem escudo), resolve na hora.
    if (ataque.reacoes.length === 1) {
      return [...doTurno, ...resolver(ctx, combate, ataque, 'nenhuma'), ...carga()];
    }
    const comAtaque: EstadoDoCombate = { ...combate, ataque };
    ctx.estado.combate = comAtaque;
    return [...doTurno, { type: 'combat.updated', combate: comAtaque }, ...carga()];
  },

  'combat.attackReact'(ctx, cmd) {
    const combate = exigirCombateAtivo(ctx);
    exigirAutomacao(combate);
    const ataque = exigirAtaque(combate, cmd.ataqueId, 'reacao');
    const alvo = participante(combate, ataque.alvoId);
    if (!controla(ctx, alvo)) throw new Recusa(`Quem reage é quem joga com ${alvo.nome}.`);
    if (!ataque.reacoes.includes(cmd.reacao)) throw new Recusa('Essa reação não vale aqui.');
    const gastos = soOsGastos(cmd);
    const periciaDaDefesa = periciaDaReacao(cmd.reacao);
    conferirGastos(ctx, alvo, periciaDaDefesa, gastos);
    if (periciaDaDefesa) {
      conferirDados(ctx, alvo, periciaDaDefesa, gastos, cmd.dadosFisicos);
    } else if (cmd.dadosFisicos) {
      throw new Recusa(
        `${cmd.reacao === 'nenhuma' ? 'Sem reação' : 'Bloquear não rola'}: não há dados a informar.`,
      );
    }
    // A reação conta para o alvo até a próxima vez dele (sem limite: Cap. 4, "quando provocada").
    const comReacao: EstadoDoCombate =
      cmd.reacao === 'nenhuma'
        ? combate
        : {
            ...combate,
            participantes: combate.participantes.map((p) =>
              p.id === alvo.id ? { ...p, reacoes: (p.reacoes ?? 0) + 1 } : p,
            ),
          };
    return resolver(ctx, comReacao, ataque, cmd.reacao, gastos, cmd.dadosFisicos);
  },

  'combat.attackApply'(ctx, cmd) {
    exigirMestre(ctx);
    const combate = exigirCombateAtivo(ctx);
    const ataque = exigirAtaque(combate, cmd.ataqueId, 'resolvido');
    const resolucao = ataque.resolucao;
    const valor = cmd.valor ?? resolucao?.dano ?? 0;
    ctx.estado.combate = { ...combate, ataque: null };
    const sofreId = resolucao?.sofreId;
    if (!sofreId || valor <= 0) {
      return [{ type: 'combat.updated', combate: ctx.estado.combate }];
    }
    const atacante = participante(combate, ataque.atacanteId);
    // Aqui a recusa vai para o mestre (sem PV no combate, já em 0): melhor do que sumir.
    return aplicarNaVida(ctx, sofreId, 'pv', -valor, `${atacante.nome} · ${ataque.arma.nome}`);
  },

  'combat.attackCancel'(ctx, cmd) {
    exigirMestre(ctx);
    const combate = exigirCombateAtivo(ctx);
    if (!combate.ataque || combate.ataque.id !== cmd.ataqueId) {
      throw new Recusa('Esse ataque não está mais em andamento.');
    }
    const semAtaque: EstadoDoCombate = { ...combate, ataque: null };
    ctx.estado.combate = semAtaque;
    return [{ type: 'combat.updated', combate: semAtaque }];
  },
};
