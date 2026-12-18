// Fluxo de ataque no combate (#235): declarar → reagir → resolver → aplicar.
//   - `combat.attackDeclare`: quem ataca escolhe o alvo e a arma (da ficha, pelo índice; o mestre
//     também descreve uma na hora). Confere a vez, o alcance no mapa e gasta a ação importante.
//   - `combat.attackReact`: o dono do alvo (ou o mestre) escolhe a reação. Resolve com
//     `resolverAtaque` (ordem oficial do dano): personagens pela ficha (Ímpeto, falha crítica e
//     registro, como `test.report`), ameaças pelos dados do Escudo.
//   - Modo assistido: o resultado espera o "Aplicar" do mestre (`combat.attackApply`), que pode
//     ajustar o valor. Automático: o dano entra na hora. Manual: o fluxo fica desligado.
//   - O último ataque fica no combate (`ultimoAtaque`) para o cartão do resultado: os dados de
//     cada lado, o desfecho e o que houve com o dano (esperando, aplicado, descartado). Sai quando
//     outro ataque é declarado.
//   - Ímpeto e habilidades (#236): quem ataca escolhe ao declarar, quem reage ao reagir; são
//     conferidos na hora e gastos na rolagem. Cada reação conta para o alvo (sem limite).
//   - Nada rola sozinho: os dados vêm do modal de rolagem de quem rola (no app ou na mão), no
//     próprio comando: quem ataca ao declarar, quem reage ao reagir. O servidor confere e aplica a
//     regra; não sorteia. Os dados do ataque esperam a reação no estado (só o mestre os vê).
//   - Alvo indefeso (v1.2): corpo a corpo ou tiro à queima-roupa acerta sem DT, com o dano da soma
//     dos dois dados; em personagem que está morrendo, o acerto é a execução e mata na hora.
//   - 0 PV (v1.2): `combat.deathSave` é o Vigor DT 7 de quem morre, no turno dele e no lugar de
//     agir; `combat.stabilize` é o mestre marcando a Medicina DT 10 de um aliado.
import {
  type ArmaOp2,
  armaDoRevide,
  bonusDeDanoDosRituais,
  type BonusDoGolpe,
  bonusDoGolpe,
  type DadoDeDano,
  protecaoDosRituais,
  custoDoDisparoLetal,
  fracoPelaAfinidade,
  dadosDeDanoDoAtaque,
  dadosDeDanoPedidos,
  type DadosInformados,
  type ExtraDeTeste,
  type FichaOp2,
  PASSO_DA_MIRA,
  prepararPoder,
  PROTECAO_DA_PELE_DE_CICATRIZ,
  penalidadesDaArmaNaReacao,
  podeMirar,
  temDisparoLetal,
  temMiraDeElite,
  type TesteOp2,
  TURNO_NOVO,
  comCondicao,
  DT_DO_SONIFERO,
  DT_DO_TASER,
  duracaoPadrao,
  extrasDaArma,
  acertoAutomatico,
  alcanceDoAtaque,
  aplicarPenalidades,
  textoDaPenalidade,
  type PenalidadeDeCondicao,
  alvoIndefeso,
  anotarMarcaDeMorte,
  DT_TESTE_DE_MORTE,
  estabilizar,
  DESARMADO,
  dtDoAtaque,
  ehADistancia,
  ErroDeRegra,
  migrarFicha,
  periciaDaReacao,
  podeConduzirMesa,
  prepararTeste,
  penalidadeDoNaoLetal,
  reacoesPossiveis,
  registrarTesteInformado,
  type RelatoDeTesteOp2,
  resolverAtaque,
  resolverTesteInformado,
  testeDeAmeaca,
  type AtaqueNoCombate,
  type EstadoDoCombate,
  type EventoDaMesaSemSeq,
  type ParticipanteDoCombate,
  type PericiaOp2,
  type ResultadoDeTeste,
  type RolagemDoAtaque,
  type UltimoAtaque,
} from '@membrana/shared';
import { novoId } from '../../db/ids.ts';
import {
  aplicarNaVida,
  comVidaDaFicha,
  exigirCombateAtivo,
  exigirMestre,
  gravarNaVida,
  vidaDoParticipante,
} from './combate.ts';
import {
  automacaoLigada,
  conferirIgnorar,
  passarAVez,
  penalidadesDe,
  penalidadesPeloAlvo,
  tirarSurpreendido,
} from './condicoes.ts';
import { Recusa, type Contexto, type Tratadores } from './contexto.ts';
import { exigirCargaDaArma, gastarCargaDaArma, registrarDanoDeItemNaCena } from './itens.ts';
import { gastarAcaoDoTeste } from './turno.ts';

export const ehMestre = (ctx: Contexto) => podeConduzirMesa(ctx.quem, ctx.campanha);

/** O que o personagem gasta na rolagem: o Ímpeto e as habilidades, como no `test.resolve`. */
interface GastosDaRolagem {
  impeto?: boolean | undefined;
  habilidades?: string[] | undefined;
  /** Dados que a arma dá ao ataque (o +d6 da rajada): não são gasto, vêm da regra. */
  extras?: ExtraDeTeste[] | undefined;
}

/** Os dados a mais da regra, para o pedido do teste da ficha. */
const comExtras = (g: GastosDaRolagem) => (g.extras?.length ? { extras: g.extras } : {});

/** O teste da ameaça com os dados a mais da regra. */
const comExtrasNoTeste = (teste: TesteOp2, g: GastosDaRolagem): TesteOp2 =>
  g.extras?.length ? { ...teste, extras: [...teste.extras, ...g.extras] } : teste;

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
export function controla(ctx: Contexto, p: ParticipanteDoCombate): boolean {
  if (ehMestre(ctx)) return true;
  if (p.donoId === ctx.quem.id) return true;
  return p.personagemId !== null && ctx.personagem(p.personagemId)?.donoId === ctx.quem.id;
}

export function participante(combate: EstadoDoCombate, id: string): ParticipanteDoCombate {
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

/** A rolagem como o combate guarda: o total, a RA, a RB, o veredito e cada dado. */
const rolagemDo = (
  r: ResultadoDeTeste,
  penalidades: readonly PenalidadeDeCondicao[],
): RolagemDoAtaque => ({
  total: r.total,
  ra: r.ra,
  rb: r.rb,
  veredito: r.veredito,
  dados: r.dados.map(({ tipo, valor, descartado }) => ({ tipo, valor, descartado })),
  ...(penalidades.length > 0 && { penalidades: penalidades.map(textoDaPenalidade) }),
});

/** Só as penalidades que houver, para o pedido do teste da ficha. */
const comAs = (penalidades: readonly PenalidadeDeCondicao[]) =>
  penalidades.length > 0 ? { penalidades } : {};

/** Os dados no formato do teste informado (`test.report`). */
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
 * Confere, antes de gravar qualquer coisa, se vieram os dados e se os valores servem para os dados
 * do teste (a faixa de cada dado, o d8 da falha crítica). Devolve os dados conferidos.
 */
export function conferirDados(
  ctx: Contexto,
  p: ParticipanteDoCombate,
  periciaId: PericiaOp2,
  gastos: GastosDaRolagem,
  dados: DadosInformados | undefined,
  penalidades: readonly PenalidadeDeCondicao[] = [],
): DadosInformados {
  return conferirDadosDoTeste(ctx, p, periciaId, gastos, dados, penalidades).dados;
}

/** Como `conferirDados`, e diz se o teste saiu crítico (o d6 da Arma Precisa só vem nele). */
function conferirDadosDoTeste(
  ctx: Contexto,
  p: ParticipanteDoCombate,
  periciaId: PericiaOp2,
  gastos: GastosDaRolagem,
  dados: DadosInformados | undefined,
  penalidades: readonly PenalidadeDeCondicao[] = [],
): { dados: DadosInformados; critico: boolean } {
  exigirQuePossaRolar(ctx, p);
  if (!dados) throw new Recusa(`Role os dados de ${p.nome} antes de mandar.`);
  const noCaso = p.personagemId ? ctx.fichaNoCaso(p.personagemId) : null;
  if (noCaso) {
    const { resultado } = pelaRegra(() =>
      registrarTesteInformado(
        migrarFicha(noCaso.ficha),
        { periciaId, dt: null, ...soOsGastos(gastos), ...comExtras(gastos), ...comAs(penalidades) },
        relatoDos(dados),
      ),
    );
    return { dados, critico: resultado.veredito === 'critico' };
  }
  if (dados.falhaCritica) throw new Recusa('A ameaça não rola a tabela de falha crítica.');
  // Quem chega aqui tem os dados do Escudo (`exigirQuePossaRolar`).
  const ficha = p.ficha as NonNullable<typeof p.ficha>;
  const teste = comExtrasNoTeste(
    aplicarPenalidades(testeDeAmeaca(ficha, periciaId, null), penalidades),
    gastos,
  );
  const resultado = pelaRegra(() => resolverTesteInformado(teste, dados.valores));
  return { dados, critico: resultado.veredito === 'critico' };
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
 * O teste de uma perícia do participante com os dados do modal. Personagem: pela ficha, com tudo o
 * que `test.report` faz (gasta e ganha Ímpeto, falha crítica, registro). Ameaça: os dados do Escudo,
 * sem gravar nada.
 */
export function rolar(
  ctx: Contexto,
  p: ParticipanteDoCombate,
  periciaId: PericiaOp2,
  dt: number | null,
  gastos: GastosDaRolagem,
  dados: DadosInformados,
  penalidades: readonly PenalidadeDeCondicao[] = [],
): { rolagem: RolagemDoAtaque; eventos: EventoDaMesaSemSeq[]; testeId: string | null } {
  const noCaso = p.personagemId ? ctx.fichaNoCaso(p.personagemId) : null;
  if (p.personagemId && noCaso) {
    const personagemId = p.personagemId;
    const ficha = migrarFicha(noCaso.ficha);
    const pedido = {
      periciaId,
      dt,
      ...soOsGastos(gastos),
      ...comExtras(gastos),
      ...comAs(penalidades),
    };
    const teste = pelaRegra(() => registrarTesteInformado(ficha, pedido, relatoDos(dados)));
    const registro = ctx.gravarTeste({
      personagemId,
      autorId: ctx.quem.id,
      origem: dados.origem === 'mao' ? 'fisico' : 'virtual',
      periciaId,
      teste,
    });
    return {
      rolagem: rolagemDo(teste.resultado, penalidades),
      testeId: registro.id,
      eventos: [
        { type: 'test.resolved', registro, doAtaque: true },
        { type: 'character.changed', campanhaId: ctx.campanha.id, personagemId, removido: false },
      ],
    };
  }
  // exigirQuePossaRolar já garantiu a ficha da ameaça.
  const ficha = p.ficha;
  if (!ficha) throw new Recusa(`${p.nome} não tem ficha para rolar.`);
  const teste = comExtrasNoTeste(
    aplicarPenalidades(testeDeAmeaca(ficha, periciaId, dt), penalidades),
    gastos,
  );
  const resultado = pelaRegra(() => resolverTesteInformado(teste, dados.valores));
  return { rolagem: rolagemDo(resultado, penalidades), eventos: [], testeId: null };
}

/**
 * Mira (Cap. 3) e Disparo letal (Atirador de elite, Cap. 5), conferidos antes de rolar: a arma tem
 * Mira (ou é de tiro com Mira de elite), quem mira na própria vez ainda não andou nela, e o
 * Disparo letal pede ter mirado, o caminho no nível 7 e 1 PD.
 */
function conferirMira(
  ctx: Contexto,
  combate: EstadoDoCombate,
  atacante: ParticipanteDoCombate,
  arma: ArmaOp2,
  cmd: { mirar?: boolean | undefined; disparoLetal?: boolean | undefined },
): { mirou: boolean; disparoLetal: boolean; ficha: FichaOp2 | null } {
  const noCaso = atacante.personagemId ? ctx.fichaNoCaso(atacante.personagemId) : null;
  const ficha = noCaso ? migrarFicha(noCaso.ficha) : null;
  const mirou = cmd.mirar === true;
  const disparoLetal = cmd.disparoLetal === true;
  if (mirou) {
    if (!podeMirar(arma, ficha)) throw new Recusa(`${arma.nome} não tem Mira.`);
    const daVez = combate.participantes[combate.turnoIndex]?.id === atacante.id;
    if (daVez && (combate.turno ?? TURNO_NOVO).inicio !== null) {
      throw new Recusa('Quem já andou neste turno não mira: a Mira pede ficar parado na rodada.');
    }
  }
  if (disparoLetal) {
    if (!mirou) throw new Recusa('O Disparo letal vem depois de mirar.');
    if (!temDisparoLetal(ficha)) {
      throw new Recusa('Disparo letal é do caminho Atirador de elite, a partir do nível 7.');
    }
    if ((ficha?.pd ?? 0) < custoDoDisparoLetal(ficha)) {
      throw new Recusa(`O Disparo letal custa ${String(custoDoDisparoLetal(ficha))} PD.`);
    }
  }
  return { mirou, disparoLetal, ficha };
}

/** O PD do poder que um participante usa (pela ficha), conferido: conhece e tem PD. */
function custoDoPoderDoAlvo(ctx: Contexto, p: ParticipanteDoCombate, poderId: string): number {
  const noCaso = p.personagemId ? ctx.fichaNoCaso(p.personagemId) : null;
  if (!noCaso) throw new Recusa(`${p.nome} não tem esse poder.`);
  try {
    return prepararPoder(migrarFicha(noCaso.ficha), poderId).pd;
  } catch (erro) {
    if (erro instanceof ErroDeRegra) throw new Recusa(erro.message);
    throw erro;
  }
}

/** A arma que é um poder (Toque do tempo): o PD dele, conferido; 0 nas armas comuns. */
function conferirPoderDaArma(ctx: Contexto, atacante: ParticipanteDoCombate, arma: ArmaOp2) {
  return arma.poder ? custoDoPoderDoAlvo(ctx, atacante, arma.poder) : 0;
}

/** Quem mirou na própria vez fica parado até o fim dela. */
function marcarMira(ctx: Contexto, atacanteId: string): EventoDaMesaSemSeq[] {
  const combate = ctx.estado.combate;
  if (combate?.participantes[combate.turnoIndex]?.id !== atacanteId) return [];
  const atualizado: EstadoDoCombate = {
    ...combate,
    turno: { ...(combate.turno ?? TURNO_NOVO), mirou: true },
  };
  ctx.estado.combate = atualizado;
  return [{ type: 'combat.updated', combate: atualizado }];
}

/** Confere os dados de dano que vieram com o teste: um por dado pedido, de 1 a 6. */
function conferirDadosDeDano(
  pedidos: readonly DadoDeDano[],
  valores: readonly number[],
  semDano = 'Este ataque não rola dado de dano.',
) {
  if (
    valores.length !== pedidos.length ||
    valores.some((v) => !Number.isInteger(v) || v < 1 || v > 6)
  ) {
    const quais = pedidos.map((d) => d.origem).join(' e ');
    throw new Recusa(
      pedidos.length > 0 ? `Role também o d6 de dano (${quais}), de 1 a 6.` : semDano,
    );
  }
}

/** O revide de quem defende (Cap. 4): os bônus de dano da arma dele e se quem ataca é fraco. */
export interface RevideDoDefensor {
  bonus: BonusDoGolpe[];
  fraco: boolean;
  /** Arma atroz na arma do revide, com sucesso crítico: quem ataca fica Sangrando. */
  sangra: boolean;
}

/**
 * O revide com os dados de dano conferidos: os da arma de quem revida, como num ataque (a Arma
 * Precisa no crítico, a Fúria rubra) e os dos rituais ativos nela e nele (Cap. 6).
 */
function revideDe(
  ctx: Contexto,
  combate: EstadoDoCombate,
  defensor: ParticipanteDoCombate,
  atacante: ParticipanteDoCombate,
  dados: DadosInformados,
  critico: boolean,
): RevideDoDefensor {
  const comFicha = comVidaDaFicha(ctx, defensor);
  const arma = armaDoRevide(comFicha);
  const doRitual = bonusDeDanoDosRituais(combate.rituaisAtivos, defensor.id, arma);
  const pedidos = dadosDeDanoPedidos(
    dadosDeDanoDoAtaque(arma, { furiaRubra: defensor.furiaRubra === true, extras: doRitual.dados }),
    critico,
  );
  const valores = dados.dano ?? [];
  conferirDadosDeDano(pedidos, valores);
  const afinidade = comVidaDaFicha(ctx, atacante).afinidade;
  return {
    bonus: bonusDoGolpe(pedidos, valores, { fixos: doRitual.fixos }),
    fraco:
      fracoPelaAfinidade(afinidade, arma.elemento ?? comFicha.ficha?.elemento) ||
      fracoPelaAfinidade(afinidade, doRitual.elemento),
    sangra: doRitual.sangraNoCritico,
  };
}

/** Aplica o dano no PV de quem sofre; se não der (sem PV no combate, já em 0), não aplica. */
function aplicarDano(
  ctx: Contexto,
  sofreId: string,
  valor: number,
  origem: string,
  opcoes: { execucao: boolean; naoLetal: boolean },
): { aplicado: boolean; eventos: EventoDaMesaSemSeq[] } {
  try {
    return {
      aplicado: true,
      eventos: aplicarNaVida(ctx, sofreId, 'pv', -Math.max(1, valor), origem, opcoes),
    };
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
  defesaPedida: {
    gastos: GastosDaRolagem;
    dados: DadosInformados;
    penalidades: PenalidadeDeCondicao[];
    revide?: RevideDoDefensor | undefined;
  } | null = null,
): EventoDaMesaSemSeq[] {
  const atacante = comVidaDaFicha(ctx, participante(combate, ataque.atacanteId));
  const alvo = comVidaDaFicha(ctx, participante(combate, ataque.alvoId));
  const periciaDoAtaque: PericiaOp2 = ehADistancia(ataque.arma) ? 'pontaria' : 'luta';
  const periciaDaDefesa = periciaDaReacao(reacao);
  // Confere tudo antes de rolar: um teste de personagem já fica gravado.
  exigirQuePossaRolar(ctx, atacante);
  if (periciaDaDefesa) exigirQuePossaRolar(ctx, alvo);
  const dadosDoAtaque = ataque.dados;
  // Um ataque guardado antes do modal de rolagem não tem os dados: o mestre descarta e refaz.
  if (!dadosDoAtaque) {
    throw new Recusa('Esse ataque foi declarado sem os dados: descarte e declare de novo.');
  }
  if (periciaDaDefesa && !defesaPedida) {
    throw new Recusa(`Role os dados de ${alvo.nome} antes de mandar.`);
  }

  const eventos: EventoDaMesaSemSeq[] = [];
  // Teste oposto: a defesa rola primeiro, sem DT; o ataque precisa superá-la (o empate é da
  // defesa); depois a DT da defesa vira o total do ataque, e o teste dela ganha o veredito.
  let defesa: RolagemDoAtaque | null = null;
  let testeDaDefesa: string | null = null;
  if (periciaDaDefesa && defesaPedida) {
    const d = rolar(
      ctx,
      alvo,
      periciaDaDefesa,
      null,
      defesaPedida.gastos,
      defesaPedida.dados,
      defesaPedida.penalidades,
    );
    defesa = d.rolagem;
    testeDaDefesa = d.testeId;
    eventos.push(...d.eventos);
  }
  const dtDoTeste = defesa
    ? defesa.total + 1
    : dtDoAtaque(ataque.arma, {
        cobertura: ataque.cobertura,
        patrulha: alvo.patrulha ?? false,
      });
  const a = rolar(
    ctx,
    atacante,
    periciaDoAtaque,
    dtDoTeste,
    { ...ataque, extras: extrasDaArma(ataque.arma) },
    dadosDoAtaque,
    ataque.penalidades ?? [],
  );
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
    patrulhaDoAlvo: alvo.patrulha ?? false,
    bonusDoGolpe: ataque.bonusDoGolpe ?? [],
    protecaoDoDefensor: alvo.protecao ?? 0,
    // Pele de cicatriz e os rituais ativos (Armadura de sangue, Desacelerar impacto) somam.
    protecaoDoPoder:
      (ataque.peleDeCicatriz ? PROTECAO_DA_PELE_DE_CICATRIZ : 0) +
      protecaoDosRituais(combate.rituaisAtivos, alvo.id, { golpe: true }),
    escudoDoDefensor: alvo.escudo ?? false,
    protecaoDoAtacante:
      (atacante.protecao ?? 0) +
      protecaoDosRituais(combate.rituaisAtivos, atacante.id, { golpe: true }),
    automatico: ataque.automatico ?? false,
    bonusDoRevide: defesaPedida?.revide?.bonus ?? [],
    fracoNoRevide: defesaPedida?.revide?.fraco ?? false,
  });
  // A execução: acertar quem morria, com golpe corpo a corpo ou à queima-roupa, mata na hora.
  const execucao =
    (ataque.execucao ?? false) &&
    !ataque.arma.sonifero &&
    !ataque.arma.taser &&
    r.acertou &&
    r.sofre === 'alvo';
  // O dardo Sonífero ou Taser que acerta não fere: o alvo faz o Vigor (combat.soniferoResist / combat.taserResist).
  const sonifero = (ataque.arma.sonifero ?? false) && r.acertou && r.sofre === 'alvo';
  const taser = (ataque.arma.taser ?? false) && r.acertou && r.sofre === 'alvo';
  // O dano não letal é o do golpe de quem ataca: o revide do alvo fere normalmente.
  const naoLetal = (ataque.naoLetal ?? false) && r.sofre === 'alvo';
  const sofreId = r.sofre === 'alvo' ? alvo.id : r.sofre === 'atacante' ? atacante.id : null;
  // Arma atroz (Cap. 6): o sucesso crítico com a arma deixa quem sofre Sangrando.
  const sangra =
    (r.sofre === 'alvo' &&
      !sonifero &&
      !taser &&
      ataque.sangraNoCritico === true &&
      a.rolagem.veredito === 'critico') ||
    (r.sofre === 'atacante' &&
      defesaPedida?.revide?.sangra === true &&
      defesa?.veredito === 'critico');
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
    ...(ataque.automatico && { automatico: true }),
    ...(execucao && { execucao: true }),
    ...(naoLetal && { naoLetal: true }),
    ...(sangra && { sangrando: true }),
  };

  const automatico = (combate.modoAutomacao ?? 'assistido') === 'automatico';
  const temDano = sofreId !== null && (r.dano > 0 || execucao);
  // Sem dano, nada a esperar; no assistido, o resultado fica até o mestre aplicar.
  const esperando = temDano && !automatico;
  const base = {
    ataqueId: ataque.id,
    atacanteId: atacante.id,
    atacanteNome: atacante.nome,
    alvoId: alvo.id,
    alvoNome: alvo.nome,
    arma: ataque.arma.nome,
    periciaDoAtaque: periciaDoAtaque === 'pontaria' ? 'pontaria' : 'luta',
    ...resolucao,
    sofreNome,
    ...(sonifero && { sonifero: {} }),
    ...(taser && { taser: {} }),
  } satisfies Omit<UltimoAtaque, 'estado' | 'valorAplicado'>;
  const ultimo: UltimoAtaque =
    temDano && automatico
      ? { ...base, estado: 'aplicado', valorAplicado: r.dano }
      : { ...base, estado: temDano ? 'esperando' : 'sem-dano' };
  ctx.estado.combate = {
    ...combate,
    ...(sangra &&
      sofreId && {
        participantes: combate.participantes.map((p) =>
          p.id === sofreId ? comCondicao(p, 'sangrando', combate.rodada) : p,
        ),
      }),
    ataque: esperando ? { ...ataque, fase: 'resolvido', resolucao } : null,
    ultimoAtaque: ultimo,
  };

  let aplicado = false;
  const depois: EventoDaMesaSemSeq[] = [];
  if (temDano && automatico) {
    const feito = aplicarDano(ctx, sofreId, r.dano, `${atacante.nome} · ${ataque.arma.nome}`, {
      execucao,
      naoLetal,
    });
    aplicado = feito.aplicado;
    depois.push(...feito.eventos);
    if (aplicado && sofreId === alvo.id) {
      registrarDanoDeItemNaCena(ctx, atacante.personagemId, ataque.arma.itemId);
    }
    // Sem PV no combate (ou já em 0), o automático não aplica: o cartão diz.
    if (!aplicado) {
      ctx.estado.combate = {
        ...ctx.estado.combate,
        ultimoAtaque: { ...base, estado: 'nao-aplicado' },
      };
    }
  }
  if (!aplicado) depois.unshift({ type: 'combat.updated', combate: ctx.estado.combate });
  // Depois do primeiro ataque sofrido, o Surpreendido sai (#237).
  depois.push(...tirarSurpreendido(ctx, alvo.id));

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

export function exigirAutomacao(combate: EstadoDoCombate) {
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
    if (alvo.morto) throw new Recusa(`${alvo.nome} já morreu.`);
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
    const gastos = soOsGastos(cmd);
    const periciaDoAtaque = ehADistancia(arma) ? 'pontaria' : 'luta';
    conferirGastos(ctx, atacante, periciaDoAtaque, gastos);
    const mira = conferirMira(ctx, inicio, atacante, arma, cmd);
    const custoDoPoder = conferirPoderDaArma(ctx, atacante, arma);
    // Os rituais ativos na arma e em quem ataca (Cap. 6): dados e bônus de dano, o elemento.
    const doRitual = bonusDeDanoDosRituais(inicio.rituaisAtivos, atacante.id, arma);
    // As condições de quem ataca e o alvo Caído sob tiro tiram passos (#237).
    conferirIgnorar(ctx, cmd.ignorarCondicoes);
    const penalidades = [
      ...penalidadesDe(
        ctx,
        atacante,
        { periciaId: periciaDoAtaque, ataque: true },
        cmd.ignorarCondicoes,
      ),
      ...penalidadesPeloAlvo(ctx, alvo, ehADistancia(arma), cmd.ignorarCondicoes),
      ...(cmd.naoLetal ? penalidadeDoNaoLetal(arma, cmd.ignorarCondicoes) : []),
      ...(mira.mirou && !cmd.ignorarCondicoes?.includes(PASSO_DA_MIRA.condicaoId)
        ? [PASSO_DA_MIRA]
        : []),
    ];
    const { dados, critico } = conferirDadosDoTeste(
      ctx,
      atacante,
      periciaDoAtaque,
      { ...gastos, extras: extrasDaArma(arma) },
      cmd.dados,
      penalidades,
    );
    // Os dados de dano vêm junto, um valor por dado, de 1 a 6: o do Disparo letal sempre, o da
    // Arma Precisa só quando o ataque sai crítico (Cap. 3).
    const dadosDeDano = dadosDeDanoPedidos(
      dadosDeDanoDoAtaque(arma, {
        disparoLetal: mira.disparoLetal,
        furiaRubra: atacante.furiaRubra === true,
        extras: doRitual.dados,
      }),
      critico,
    );
    const valoresDoDano = dados.dano ?? [];
    conferirDadosDeDano(dadosDeDano, valoresDoDano);
    const doGolpe = bonusDoGolpe(dadosDeDano, valoresDoDano, {
      miraDeElite: mira.mirou && temMiraDeElite(mira.ficha),
      fixos: doRitual.fixos,
    });
    // A arma que gasta carga (Rajada) precisa de carga; ela sai no fim, quando nada mais recusa.
    // Amaldiçoar tecnologia: a arma não fica sem munição na cena.
    const cargaDe =
      arma.consomeCarga && arma.itemId && atacante.personagemId && !doRitual.semCarga
        ? { personagemId: atacante.personagemId, itemId: arma.itemId }
        : null;
    if (cargaDe) exigirCargaDaArma(ctx, cargaDe.personagemId, cargaDe.itemId);

    // Na vez do jogador, atacar é a ação importante (turno.ts); o mestre nunca é barrado.
    const doTurno =
      !mestre && atacante.personagemId ? gastarAcaoDoTeste(ctx, atacante.personagemId) : [];
    // Quem mirou na própria vez não se move mais nela (turno.ts).
    const daMira = mira.mirou ? marcarMira(ctx, atacante.id) : [];
    // O Disparo letal custa 1 PD (+1 com a Sobrecarga), pago ao declarar.
    const doDisparo = mira.disparoLetal
      ? aplicarNaVida(ctx, atacante.id, 'pd', -custoDoDisparoLetal(mira.ficha), 'Disparo letal', {
          custo: true,
        })
      : [];
    // O poder do ataque (Toque do tempo) paga o PD dele ao declarar.
    const doPoder =
      custoDoPoder > 0
        ? aplicarNaVida(ctx, atacante.id, 'pd', -custoDoPoder, `Poder: ${arma.nome}`, {
            custo: true,
          })
        : [];
    const combate = ctx.estado.combate ?? inicio;

    // Alvo indefeso no corpo a corpo ou à queima-roupa: sem DT; em quem morre, é a execução.
    const automatico = acertoAutomatico(arma, distancia, alvoIndefeso(alvo));
    // Quem só quer derrubar não executa: o dano não letal nunca passa de 0 PV.
    const execucao =
      !cmd.naoLetal && automatico && alvo.tipo === 'jogador' && alvo.morrendo !== undefined;
    const ataque: AtaqueNoCombate = {
      id: novoId('atq'),
      atacanteId: atacante.id,
      alvoId: alvo.id,
      arma,
      distancia: distancia === null ? null : Math.round(distancia * 10) / 10,
      metade: alcance?.metade ?? false,
      bonusDano: cmd.bonusDano ?? 0,
      // Fraco pela afinidade (Cap. 6): o elemento da arma ou da criatura vence o do alvo.
      // Amaldiçoar arma: o elemento da maldição também conta.
      fracoAoElemento:
        (cmd.fracoAoElemento ?? false) ||
        fracoPelaAfinidade(alvo.afinidade, arma.elemento ?? atacante.ficha?.elemento) ||
        fracoPelaAfinidade(alvo.afinidade, doRitual.elemento),
      cobertura: cmd.cobertura ?? false,
      reacoes: reacoesPossiveis({
        aDistancia: ehADistancia(arma),
        escudo: alvo.escudo ?? false,
        incapacitado: alvo.incapacitado,
        condicoes: alvo.condicoes,
        jaReagiu: (alvo.reacoes ?? 0) > 0,
        furiaRubra: alvo.furiaRubra === true,
      }),
      ...gastos,
      dados,
      ...(penalidades.length > 0 && { penalidades }),
      ...(automatico && { automatico: true }),
      ...(execucao && { execucao: true }),
      ...(cmd.naoLetal && { naoLetal: true }),
      ...(mira.mirou && { mirou: true }),
      ...(doGolpe.length > 0 && { bonusDoGolpe: doGolpe }),
      ...(doRitual.sangraNoCritico && { sangraNoCritico: true }),
      fase: 'reacao',
    };
    const carga = () =>
      cargaDe ? gastarCargaDaArma(ctx, cargaDe.personagemId, cargaDe.itemId) : [];
    const antes = [...doTurno, ...daMira, ...doDisparo, ...doPoder];
    // Sem reação possível (caído, tiro sem escudo), resolve na hora.
    if (ataque.reacoes.length === 1) {
      return [
        ...antes,
        ...resolver(ctx, { ...combate, ultimoAtaque: null }, ataque, 'nenhuma'),
        ...carga(),
      ];
    }
    const comAtaque: EstadoDoCombate = { ...combate, ataque, ultimoAtaque: null };
    ctx.estado.combate = comAtaque;
    return [...antes, { type: 'combat.updated', combate: comAtaque }, ...carga()];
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
    conferirIgnorar(ctx, cmd.ignorarCondicoes);
    const penalidades = periciaDaDefesa
      ? [
          ...penalidadesDe(
            ctx,
            alvo,
            { periciaId: periciaDaDefesa, esquiva: cmd.reacao === 'esquivar' },
            cmd.ignorarCondicoes,
          ),
          // A arma Pesada empunhada tira 1 passo da esquiva (Cap. 3).
          ...penalidadesDaArmaNaReacao(comVidaDaFicha(ctx, alvo), cmd.reacao, cmd.ignorarCondicoes),
        ]
      : [];
    let defesa: Parameters<typeof resolver>[4] = null;
    if (periciaDaDefesa) {
      const { dados, critico } = conferirDadosDoTeste(
        ctx,
        alvo,
        periciaDaDefesa,
        gastos,
        cmd.dados,
        penalidades,
      );
      const revide =
        cmd.reacao === 'revidar'
          ? revideDe(ctx, combate, alvo, participante(combate, ataque.atacanteId), dados, critico)
          : undefined;
      if (!revide) conferirDadosDeDano([], dados.dano ?? [], 'A esquiva não rola dado de dano.');
      defesa = { gastos, dados, penalidades, revide };
    }
    if (!periciaDaDefesa && cmd.dados) {
      throw new Recusa(
        `${cmd.reacao === 'nenhuma' ? 'Sem reação' : 'Bloquear não rola'}: não há dados a informar.`,
      );
    }
    // Pele de cicatriz (Sangue I, Cap. 6): a reação vira +2 de proteção contra este golpe, por 1 PD.
    const pele = cmd.peleDeCicatriz === true;
    let base = combate;
    const doPoder: EventoDaMesaSemSeq[] = [];
    if (pele) {
      if (cmd.reacao !== 'nenhuma') {
        throw new Recusa(
          'Pele de cicatriz já é a reação: não dá para esquivar, revidar ou bloquear junto.',
        );
      }
      if (ataque.reacoes.length < 2) throw new Recusa(`${alvo.nome} está sem reação.`);
      const custo = custoDoPoderDoAlvo(ctx, alvo, 'pele-de-cicatriz');
      doPoder.push(
        ...aplicarNaVida(ctx, alvo.id, 'pd', -custo, 'Poder: Pele de cicatriz', { custo: true }),
      );
      base = ctx.estado.combate ?? combate;
    }
    // A reação da rodada (Cap. 4, "Turno"): gasta, o alvo fica sem reação até a rodada virar.
    const comReacao: EstadoDoCombate =
      cmd.reacao === 'nenhuma' && !pele
        ? base
        : {
            ...base,
            participantes: base.participantes.map((p) =>
              p.id === alvo.id ? { ...p, reacoes: (p.reacoes ?? 0) + 1 } : p,
            ),
          };
    return [
      ...doPoder,
      ...resolver(
        ctx,
        comReacao,
        pele ? { ...ataque, peleDeCicatriz: true } : ataque,
        cmd.reacao,
        defesa,
      ),
    ];
  },

  'combat.attackApply'(ctx, cmd) {
    exigirMestre(ctx);
    const combate = exigirCombateAtivo(ctx);
    const ataque = exigirAtaque(combate, cmd.ataqueId, 'resolvido');
    const resolucao = ataque.resolucao;
    const valor = cmd.valor ?? resolucao?.dano ?? 0;
    const ultimo = combate.ultimoAtaque;
    ctx.estado.combate = {
      ...combate,
      ataque: null,
      ...(ultimo?.ataqueId === ataque.id && {
        ultimoAtaque: { ...ultimo, estado: 'aplicado', valorAplicado: Math.max(0, valor) },
      }),
    };
    const sofreId = resolucao?.sofreId;
    const execucao = resolucao?.execucao ?? false;
    const naoLetal = resolucao?.naoLetal ?? false;
    if (!sofreId || (valor <= 0 && !execucao)) {
      return [{ type: 'combat.updated', combate: ctx.estado.combate }];
    }
    const atacante = participante(combate, ataque.atacanteId);
    if ((valor > 0 || execucao) && sofreId === ataque.alvoId) {
      registrarDanoDeItemNaCena(ctx, atacante.personagemId, ataque.arma.itemId);
    }
    // Aqui a recusa vai para o mestre (sem PV no combate, já em 0): melhor do que sumir.
    return aplicarNaVida(
      ctx,
      sofreId,
      'pv',
      -Math.max(1, valor),
      `${atacante.nome} · ${ataque.arma.nome}`,
      { execucao, naoLetal },
    );
  },

  'combat.deathSave'(ctx, cmd) {
    const combate = exigirCombateAtivo(ctx);
    const p = comVidaDaFicha(ctx, participante(combate, cmd.participanteId));
    if (!p.morrendo) throw new Recusa(`${p.nome} não está morrendo.`);
    if (!controla(ctx, p)) throw new Recusa(`Quem rola é quem joga com ${p.nome}.`);
    if (combate.participantes[combate.turnoIndex]?.id !== p.id) {
      throw new Recusa(`O Vigor de ${p.nome} é no turno dele.`);
    }

    const eventos: EventoDaMesaSemSeq[] = [];
    let passou: boolean;
    if (cmd.dados) {
      const dados = conferirDados(ctx, p, 'vigor', {}, cmd.dados);
      const teste = rolar(ctx, p, 'vigor', DT_TESTE_DE_MORTE, {}, dados);
      eventos.push(...teste.eventos);
      passou = teste.rolagem.veredito === 'sucesso' || teste.rolagem.veredito === 'critico';
    } else {
      // Sem os dados, só o mestre diz como foi (rolado fora do app).
      if (cmd.passou === undefined || !ehMestre(ctx)) {
        throw new Recusa(`Role o Vigor de ${p.nome} antes de mandar.`);
      }
      passou = cmd.passou;
    }

    const marca = anotarMarcaDeMorte(vidaDoParticipante(p), passou);
    const origem = `Vigor DT ${String(DT_TESTE_DE_MORTE)} · ${passou ? 'passou' : 'falhou'}`;
    eventos.push(
      ...gravarNaVida(
        ctx,
        p.id,
        'pv',
        { vida: marca.vida, aplicado: 0, efeitos: marca.efeitos, pedeEsgotamento: false },
        origem,
      ),
    );

    // O teste é no lugar de agir: a vez passa.
    // Passa como qualquer vez: o fim da rodada e o começo da vez seguinte (#237) vêm junto.
    eventos.push(...passarAVez(ctx, ctx.estado.combate ?? combate));
    return eventos;
  },

  'combat.soniferoResist'(ctx, cmd) {
    const combate = exigirCombateAtivo(ctx);
    const ultimo = combate.ultimoAtaque;
    if (!ultimo || ultimo.ataqueId !== cmd.ataqueId || !ultimo.sonifero) {
      throw new Recusa('Esse dardo não pede mais o Vigor.');
    }
    if (ultimo.sonifero.resistencia) throw new Recusa(`${ultimo.alvoNome} já fez o Vigor.`);
    const alvo = comVidaDaFicha(ctx, participante(combate, ultimo.alvoId));
    if (!controla(ctx, alvo)) throw new Recusa(`Quem rola é quem joga com ${alvo.nome}.`);

    const eventos: EventoDaMesaSemSeq[] = [];
    let resistencia: { passou: boolean; total: number | null };
    if (cmd.dados) {
      const dados = conferirDados(ctx, alvo, 'vigor', {}, cmd.dados);
      const teste = rolar(ctx, alvo, 'vigor', DT_DO_SONIFERO, {}, dados);
      eventos.push(...teste.eventos);
      const v = teste.rolagem.veredito;
      resistencia = { passou: v === 'sucesso' || v === 'critico', total: teste.rolagem.total };
    } else {
      // Sem os dados, só o mestre diz como foi (rolado fora do app).
      if (cmd.passou === undefined || !ehMestre(ctx)) {
        throw new Recusa(`Role o Vigor de ${alvo.nome} antes de mandar.`);
      }
      resistencia = { passou: cmd.passou, total: null };
    }

    // Falhou: dorme até o fim da cena (Inconsciente, até o mestre tirar). Passou: Exposto por 1
    // rodada. No modo manual, as condições são etiquetas: o mestre põe à mão.
    const atual = ctx.estado.combate ?? combate;
    const condicao = resistencia.passou ? 'exposto' : 'inconsciente';
    ctx.estado.combate = {
      ...atual,
      participantes: automacaoLigada(atual)
        ? atual.participantes.map((p) =>
            p.id === alvo.id ? comCondicao(p, condicao, atual.rodada) : p,
          )
        : atual.participantes,
      ultimoAtaque: { ...ultimo, sonifero: { resistencia } },
    };
    return [...eventos, { type: 'combat.updated', combate: ctx.estado.combate }];
  },

  'combat.taserResist'(ctx, cmd) {
    const combate = exigirCombateAtivo(ctx);
    const ultimo = combate.ultimoAtaque;
    if (!ultimo || ultimo.ataqueId !== cmd.ataqueId || !ultimo.taser) {
      throw new Recusa('Esse choque não pede mais o Vigor.');
    }
    if (ultimo.taser.resistencia) throw new Recusa(`${ultimo.alvoNome} já fez o Vigor.`);
    const alvo = comVidaDaFicha(ctx, participante(combate, ultimo.alvoId));
    if (!controla(ctx, alvo)) throw new Recusa(`Quem rola é quem joga com ${alvo.nome}.`);

    const eventos: EventoDaMesaSemSeq[] = [];
    let resistencia: { passou: boolean; falhaCritica?: boolean; total: number | null };
    if (cmd.dados) {
      const dados = conferirDados(ctx, alvo, 'vigor', {}, cmd.dados);
      const teste = rolar(ctx, alvo, 'vigor', DT_DO_TASER, {}, dados);
      eventos.push(...teste.eventos);
      const v = teste.rolagem.veredito;
      resistencia = {
        passou: v === 'sucesso' || v === 'critico',
        ...(v === 'falhaCritica' && { falhaCritica: true }),
        total: teste.rolagem.total,
      };
    } else {
      if (cmd.passou === undefined || !ehMestre(ctx)) {
        throw new Recusa(`Role o Vigor de ${alvo.nome} antes de mandar.`);
      }
      const falhaCritica = !cmd.passou && cmd.falhaCritica === true;
      resistencia = {
        passou: cmd.passou,
        ...(falhaCritica && { falhaCritica: true }),
        total: null,
      };
    }

    const atual = ctx.estado.combate ?? combate;
    ctx.estado.combate = {
      ...atual,
      participantes:
        automacaoLigada(atual) && !resistencia.passou
          ? atual.participantes.map((p) => {
              if (p.id !== alvo.id) return p;
              if (resistencia.falhaCritica) {
                return comCondicao(
                  comCondicao(p, 'caido', atual.rodada, { tipo: 'manual' }),
                  'inconsciente',
                  atual.rodada,
                  { tipo: 'manual' },
                );
              }
              return comCondicao(
                comCondicao(
                  p,
                  'paralisado',
                  atual.rodada,
                  duracaoPadrao('paralisado', atual.rodada),
                ),
                'caido',
                atual.rodada,
                { tipo: 'manual' },
              );
            })
          : atual.participantes,
      ultimoAtaque: { ...ultimo, taser: { resistencia } },
    };
    return [...eventos, { type: 'combat.updated', combate: ctx.estado.combate }];
  },

  'combat.stabilize'(ctx, cmd) {
    exigirMestre(ctx);
    const combate = exigirCombateAtivo(ctx);
    const p = comVidaDaFicha(ctx, participante(combate, cmd.participanteId));
    if (!p.morrendo) throw new Recusa(`${p.nome} não está morrendo.`);
    const r = estabilizar(vidaDoParticipante(p));
    return gravarNaVida(
      ctx,
      p.id,
      'pv',
      { vida: r.vida, aplicado: 0, efeitos: r.efeitos, pedeEsgotamento: false },
      'Medicina DT 10',
    );
  },

  'combat.attackCancel'(ctx, cmd) {
    exigirMestre(ctx);
    const combate = exigirCombateAtivo(ctx);
    if (!combate.ataque || combate.ataque.id !== cmd.ataqueId) {
      throw new Recusa('Esse ataque não está mais em andamento.');
    }
    const ultimo = combate.ultimoAtaque;
    const semAtaque: EstadoDoCombate = {
      ...combate,
      ataque: null,
      ...(ultimo?.ataqueId === cmd.ataqueId && {
        ultimoAtaque: { ...ultimo, estado: 'descartado' },
      }),
    };
    ctx.estado.combate = semAtaque;
    return [{ type: 'combat.updated', combate: semAtaque }];
  },
};
