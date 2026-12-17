// O teste de uma perícia a partir da ficha, com tudo o que ele mexe: gasta o Ímpeto e as
// habilidades pedidas, rola, aplica a falha crítica e enche o Ímpeto na falha. O servidor chama
// esta função para o resultado oficial (com o sorteio criptográfico) e grava a ficha que ela
// devolve; nada aqui decide pela tela. Referência: docs/regras-do-jogo.md, "Como funciona um teste".
import type { FichaOp2 } from '../../schemas/ficha-op2.ts';
import { ErroDeRegra, rolar, type Rng } from '../dados.ts';
import {
  aplicarFalhaCritica,
  TABELA_FALHA_CRITICA,
  type EfeitoDeFalhaCritica,
} from './falha-critica.ts';
import {
  aplicarPenalidades,
  textoDaPenalidade,
  type PenalidadeDeCondicao,
} from './condicoes-no-combate.ts';
import { montarTeste, type PassosDaAjuda } from './ficha.ts';
import { bonusDoCaminhoNoRitual } from './caminho-paranormal.ts';
import {
  DT_DA_TRANSCENDENCIA,
  passosContraDanoMental,
  perderPdAoTranscender,
  temPassoContraDanoMental,
} from './preco-do-nex.ts';
import { bonusDosItens } from './itens.ts';
import {
  gastarImpetoNoTeste,
  maximoDaBarraDePerfil,
  recursoDoPerfil,
  registrarResultadoNoImpeto,
} from './impeto.ts';
import { aplicarModificador, HABILIDADES_OP2, type Habilidade } from './modificadores.ts';
import { atributoDaPericia, type AtributoOp2, type PericiaOp2 } from './pericias.ts';
import {
  resolverTeste,
  resolverTesteInformado,
  resolverTesteSoVeredito,
  definirDtDoTeste,
  MAX_DADOS_NO_TESTE,
  type ExtraDeTeste,
  type ResultadoDeTeste,
  type TesteOp2,
  type VereditoInformado,
} from './teste.ts';

export interface PedidoDeTesteOp2 {
  periciaId: PericiaOp2;
  /** Sem ela (ou `null`), é o teste livre: sai pendente e o mestre define a DT depois. */
  dt?: number | null | undefined;
  /** Um aliado ajuda: os passos que a perícia dele dá (`passosDaAjuda`). */
  ajuda?: PassosDaAjuda | undefined;
  /** Gasta 1 de Ímpeto para somar um d4. */
  impeto?: boolean | undefined;
  /** Ids das habilidades usadas neste teste, como "gambiarra". */
  habilidades?: readonly string[] | undefined;
  /** Dados a mais que vêm da regra da ação, não do jogador (Força bruta ao Arrombar, #197). */
  extras?: readonly ExtraDeTeste[] | undefined;
  /** Os passos que as condições do combate tiram (#237); o servidor calcula, a tela mostra. */
  penalidades?: readonly PenalidadeDeCondicao[] | undefined;
  /** Outro atributo que o da perícia (o teste do ritual: Emoção + Ocultismo). */
  atributo?: AtributoOp2 | undefined;
  /** Ocultismo sobre o elemento da afinidade: +1 passo (Cap. 6). */
  afinidade?: boolean | undefined;
  /**
   * Disciplina contra dano mental: +1 passo da Mente sã (Intuitivo 1) e +1 da marca do NEX 7
   * (o preço do NEX, Cap. 5), que somam.
   */
  menteSa?: boolean | undefined;
  /** A Disciplina DT 10 de uma transcendência pendente (o preço do NEX, Cap. 5). */
  transcendencia?: boolean | undefined;
  /** Passos que vêm da regra, não do jogador (Rituais eficientes no teste do ritual). */
  passos?: readonly { passos: number; origem: string }[] | undefined;
}

/** O passo contra dano mental vale só em Disciplina, e só para quem tem Mente sã ou NEX 7 (Cap. 5). */
function conferirMenteSa(ficha: FichaOp2, periciaId: PericiaOp2) {
  if (!temPassoContraDanoMental(ficha)) {
    throw new ErroDeRegra(
      'menteSa',
      `${ficha.nome} não tem passo contra dano mental (Mente sã ou NEX 7).`,
    );
  }
  if (periciaId !== 'disciplina') {
    throw new ErroDeRegra('menteSa', 'O passo contra dano mental vale só em Disciplina.');
  }
}

/** A Disciplina da transcendência: em Disciplina, com uma pendente na ficha. */
function conferirTranscendencia(ficha: FichaOp2, periciaId: PericiaOp2) {
  if (periciaId !== 'disciplina') {
    throw new ErroDeRegra('transcendencia', 'A transcendência pede Disciplina.');
  }
  if (ficha.disciplinasDoNex <= 0) {
    throw new ErroDeRegra('transcendencia', `${ficha.nome} não tem transcendência a testar.`);
  }
}

/**
 * Depois da Disciplina da transcendência: quem falhou perde o d4 de PD máximos. O d4 vem de quem
 * chama (o servidor rola). Outro teste passa direto.
 */
export function comPerdaDaTranscendencia(
  teste: TesteDaFicha,
  pedido: Pick<PedidoDeTesteOp2, 'transcendencia'>,
  rolarD4: () => number,
): TesteDaFicha {
  if (!pedido.transcendencia) return teste;
  const v = teste.resultado.veredito;
  if (v === 'sucesso' || v === 'critico') {
    return { ...teste, efeitos: [...teste.efeitos, 'Transcendência: passou na Disciplina.'] };
  }
  const d4 = rolarD4();
  const ficha = perderPdAoTranscender(teste.ficha, d4);
  const perdeu = teste.ficha.pdMax - ficha.pdMax;
  return {
    ...teste,
    ficha,
    efeitos: [
      ...teste.efeitos,
      `Transcendência: falhou na Disciplina, d4 = ${String(d4)}: −${String(perdeu)} PD máximos.`,
    ],
  };
}

/** O passo da afinidade vale só em Ocultismo, e só para quem tem afinidade (Cap. 6). */
function conferirAfinidade(ficha: FichaOp2, periciaId: PericiaOp2) {
  if (!ficha.afinidade) {
    throw new ErroDeRegra('afinidade', `${ficha.nome} não tem afinidade com um elemento.`);
  }
  if (periciaId !== 'ocultismo') {
    throw new ErroDeRegra('afinidade', 'O passo da afinidade vale só em Ocultismo.');
  }
}

/** O efeito da falha crítica, com o d4 da perda quando houve. */
export interface FalhaCriticaDoTeste extends EfeitoDeFalhaCritica {
  d4?: number;
}

export interface TesteDaFicha {
  /** A ficha depois do teste: Ímpeto, PV, habilidades usadas e efeitos já aplicados. */
  ficha: FichaOp2;
  teste: TesteOp2;
  resultado: ResultadoDeTeste;
  falhaCritica: FalhaCriticaDoTeste | null;
  /** O que mudou na ficha, como a tela e o histórico contam: "Gambiarra usada: −2 PV." */
  efeitos: string[];
}

/** "Gambiarra usada: −2 PV.", ou só "Reflexo usada." quando a habilidade não custa nada. */
export function textoDoUso(hab: Pick<Habilidade, 'nome' | 'custo'>): string {
  const partes: string[] = [];
  if (hab.custo.pv) partes.push(`−${String(hab.custo.pv)} PV`);
  if (hab.custo.pd) partes.push(`−${String(hab.custo.pd)} PD`);
  return partes.length > 0 ? `${hab.nome} usada: ${partes.join(', ')}.` : `${hab.nome} usada.`;
}

/** A linha "Perda" (d8 = 7) da tabela de falha crítica. */
const PERDA = TABELA_FALHA_CRITICA[6];

/** O teste montado, com o Ímpeto e as habilidades já gastos, antes de rolar. */
export interface TestePreparado {
  ficha: FichaOp2;
  teste: TesteOp2;
  efeitos: string[];
}

/**
 * Monta o teste do pedido e já gasta o Ímpeto e as habilidades. A ficha usa para saber quais dados
 * pedir no modo físico; o resto do teste sai de `testarPericia` e `registrarTesteInformado`.
 */
export function prepararTeste(ficha: FichaOp2, pedido: PedidoDeTesteOp2): TestePreparado {
  if (pedido.afinidade) conferirAfinidade(ficha, pedido.periciaId);
  if (pedido.menteSa) conferirMenteSa(ficha, pedido.periciaId);
  if (pedido.transcendencia) conferirTranscendencia(ficha, pedido.periciaId);
  const daRegra = [
    ...(pedido.passos ?? []),
    ...(pedido.menteSa ? passosContraDanoMental(ficha) : []),
  ];
  // A transcendência gasta a Disciplina pendente, e a DT é sempre 10.
  let atual = pedido.transcendencia
    ? { ...ficha, disciplinasDoNex: ficha.disciplinasDoNex - 1 }
    : ficha;
  const dt = pedido.transcendencia ? DT_DA_TRANSCENDENCIA : pedido.dt;
  let teste = montarTeste(ficha, pedido.periciaId, {
    ...(dt !== undefined && { dt }),
    ajuda: pedido.ajuda ?? null,
    atributo: pedido.atributo,
    afinidade: pedido.afinidade,
    passos: daRegra.reduce((t, p) => t + p.passos, 0),
  });
  const efeitos: string[] = [];
  if (pedido.afinidade) efeitos.push('Afinidade: +1 passo em Ocultismo.');
  for (const p of daRegra) efeitos.push(`${p.origem}: +${String(p.passos)} passo.`);

  if (pedido.penalidades?.length) {
    teste = aplicarPenalidades(teste, pedido.penalidades);
    efeitos.push(...pedido.penalidades.map(textoDaPenalidade));
  }

  for (const extra of pedido.extras ?? []) {
    teste = { ...teste, extras: [...teste.extras, extra] };
    efeitos.push(`${extra.origem}: +${extra.tipo}.`);
  }

  if (pedido.impeto) {
    const gasto = gastarImpetoNoTeste(atual);
    atual = gasto.ficha;
    teste = { ...teste, extras: [...teste.extras, gasto.extra] };
    efeitos.push(`${gasto.extra.origem} gasto: +d4.`);
  }

  for (const id of new Set(pedido.habilidades ?? [])) {
    const hab = HABILIDADES_OP2.find((h) => h.id === id);
    if (!hab) throw new ErroDeRegra('habilidades', `Habilidade desconhecida: ${id}.`);
    ({ ficha: atual, teste } = aplicarModificador(atual, teste, hab));
    efeitos.push(textoDoUso(hab));
  }

  // O item equipado dá um dado a mais (Kit de perícia), se ainda couber no teste. Só um item:
  // bônus de itens não se somam (Cap. 3).
  for (const extra of bonusDosItens(atual.itens, pedido.periciaId)) {
    if (teste.extras.length >= MAX_DADOS_NO_TESTE - 2) break;
    teste = { ...teste, extras: [...teste.extras, extra] };
    efeitos.push(`${extra.origem}: +${extra.tipo}.`);
  }

  return { ficha: atual, teste, efeitos };
}

/** Acidente (5) e Frustração (6) pedem o d4 da perda. */
export const pedeD4 = (d8: number): boolean => d8 === 5 || d8 === 6;

/**
 * Depois de rolar: aplica a falha crítica (com o d8 e o d4 que `dadosDaFalha` der) e enche o
 * Ímpeto na falha. Vale igual para o sorteio e para os dados físicos.
 */
function concluirTeste(
  { ficha, teste, efeitos }: TestePreparado,
  atributo: AtributoOp2,
  resultado: ResultadoDeTeste,
  dadosDaFalha: (() => { d8: number; d4?: number | undefined }) | null,
): TesteDaFicha {
  let atual = ficha;
  let falhaCritica: FalhaCriticaDoTeste | null = null;
  if (resultado.veredito === 'falhaCritica' && dadosDaFalha) {
    const { d8, d4 } = dadosDaFalha();
    if (d8 === PERDA.d8 && atual.itens.length > 0) {
      // Quem perde escolhe o item: a ficha fica como está e a pessoa risca um na aba Itens.
      falhaCritica = { ...PERDA, descricao: 'Perde um item: escolha qual tirar na aba Itens.' };
    } else {
      const perda = pedeD4(d8) ? d4 : undefined;
      const aplicada = aplicarFalhaCritica(atual, d8, perda === undefined ? {} : { d4: perda });
      atual = aplicada.ficha;
      falhaCritica = perda === undefined ? aplicada.efeito : { ...aplicada.efeito, d4: perda };
    }
    efeitos.push(`Falha crítica (${falhaCritica.nome}): ${falhaCritica.descricao}`);
  }

  const impetoAntes = atual.impeto;
  atual = registrarResultadoNoImpeto(atual, resultado.veredito, atributo);
  if (atual.impeto > impetoAntes) {
    const nomeBarra = recursoDoPerfil(atual.perfil).nome;
    const maxBarra = maximoDaBarraDePerfil(atual);
    efeitos.push(`${nomeBarra} +1 (${String(atual.impeto)}/${String(maxBarra)}).`);
  }

  return { ficha: atual, teste, resultado, falhaCritica, efeitos };
}

export function testarPericia(ficha: FichaOp2, pedido: PedidoDeTesteOp2, rng: Rng): TesteDaFicha {
  const preparado = prepararTeste(ficha, pedido);
  const resultado = resolverTeste(preparado.teste, rng);
  return concluirTeste(preparado, atributoDoPedido(pedido), resultado, () => {
    const d8 = rolar('d8', rng);
    return pedeD4(d8) ? { d8, d4: rolar('d4', rng) } : { d8 };
  });
}

/** O que o jogador informa depois de rolar na mão (dados físicos). */
export interface RelatoDeTesteOp2 {
  /** Os valores de cada dado, na ordem de `dadosDoTeste`, ou só o veredito. */
  resultado: { modo: 'dados'; valores: number[] } | ({ modo: 'veredito' } & VereditoInformado);
  /** Na falha crítica: o d8 da tabela e, em Acidente e Frustração, o d4 da perda. */
  falhaCritica?: { d8: number; d4?: number | undefined } | undefined;
}

/**
 * O teste com dados físicos: o jogador rolou e informa os valores (ou só o veredito). Gasta o
 * Ímpeto e as habilidades, aplica a falha crítica com o d8 e o d4 informados e enche o Ímpeto,
 * igual ao teste rolado pelo servidor (RF-87).
 */
export function registrarTesteInformado(
  ficha: FichaOp2,
  pedido: PedidoDeTesteOp2,
  relato: RelatoDeTesteOp2,
): TesteDaFicha {
  const preparado = prepararTeste(ficha, pedido);
  const resultado =
    relato.resultado.modo === 'dados'
      ? resolverTesteInformado(preparado.teste, relato.resultado.valores)
      : resolverTesteSoVeredito(preparado.teste, relato.resultado);

  const falha = relato.falhaCritica;
  if (resultado.veredito !== 'falhaCritica') {
    if (falha) throw new ErroDeRegra('falhaCritica', 'Só a falha crítica pede o d8 da tabela.');
  } else {
    if (!falha) {
      throw new ErroDeRegra('falhaCritica.d8', 'Falha crítica: role o d8 e informe o resultado.');
    }
    if (!Number.isInteger(falha.d8) || falha.d8 < 1 || falha.d8 > 8) {
      throw new ErroDeRegra('falhaCritica.d8', 'O d8 vai de 1 a 8.');
    }
    if (pedeD4(falha.d8)) {
      const d4 = falha.d4;
      if (d4 === undefined) {
        throw new ErroDeRegra('falhaCritica.d4', 'Este efeito pede o d4: role e informe o valor.');
      }
      if (!Number.isInteger(d4) || d4 < 1 || d4 > 4) {
        throw new ErroDeRegra('falhaCritica.d4', 'O d4 vai de 1 a 4.');
      }
    }
  }
  return concluirTeste(
    preparado,
    atributoDoPedido(pedido),
    resultado,
    () => falha as NonNullable<typeof falha>,
  );
}

const atributoDoPedido = (pedido: PedidoDeTesteOp2): AtributoOp2 =>
  pedido.atributo ?? atributoDaPericia(pedido.periciaId);

/** O teste do ritual (Cap. 6, "Conjurar"): Emoção + Ocultismo, sem DT (o total é a DT). */
export const PERICIA_DO_RITUAL: PericiaOp2 = 'ocultismo';
export const ATRIBUTO_DO_RITUAL: AtributoOp2 = 'emocao';

/**
 * O pedido do teste do ritual: Emoção + Ocultismo, com o que mais o personagem gastar e o que o
 * caminho paranormal da ficha dá (Rituais eficientes: +1 passo; Presença poderosa: +d4).
 */
export function pedidoDoRitual(
  ficha: Pick<FichaOp2, 'caminhoParanormal' | 'passosParanormais'>,
  pedido: Omit<PedidoDeTesteOp2, 'periciaId' | 'atributo' | 'dt' | 'ajuda'> = {},
): PedidoDeTesteOp2 {
  const caminho = bonusDoCaminhoNoRitual(ficha);
  const extras = [...(pedido.extras ?? []), ...caminho.extras];
  const passos = [...(pedido.passos ?? []), ...caminho.passos];
  return {
    ...pedido,
    ...(extras.length > 0 && { extras }),
    ...(passos.length > 0 && { passos }),
    periciaId: PERICIA_DO_RITUAL,
    atributo: ATRIBUTO_DO_RITUAL,
    dt: null,
  };
}

/**
 * O teste do ritual com os dados informados (Cap. 6, "Conjurar", 3). A falha crítica dele não usa a
 * tabela do Cap. 4: "o PD já foi gasto e o ritual sai errado", e o mestre escolhe como.
 */
export function registrarTesteDoRitual(
  ficha: FichaOp2,
  pedido: PedidoDeTesteOp2,
  valores: readonly number[],
): TesteDaFicha {
  const preparado = prepararTeste(ficha, pedido);
  const resultado = resolverTesteInformado(preparado.teste, [...valores]);
  if (resultado.veredito === 'falhaCritica') {
    preparado.efeitos.push('Falha crítica: o ritual sai errado, e o mestre escolhe como.');
  }
  return concluirTeste(preparado, atributoDoPedido(pedido), resultado, null);
}

/**
 * O mestre define a DT de um teste rolado sem ela: decide o veredito (`definirDtDoTeste`) e aplica
 * na ficha o que esse veredito aplicaria (Executor enche Ímpeto na falha de Físico; Analista enche
 * Plano na falha de Mente).
 */
export function julgarTesteLivre(
  ficha: FichaOp2,
  resultado: ResultadoDeTeste,
  dt: number,
  atributo?: AtributoOp2,
): { ficha: FichaOp2; resultado: ResultadoDeTeste; efeitos: string[] } {
  const julgado = definirDtDoTeste(resultado, dt);
  const atual = registrarResultadoNoImpeto(ficha, julgado.veredito, atributo);
  const nomeBarra = recursoDoPerfil(atual.perfil).nome;
  const maxBarra = maximoDaBarraDePerfil(atual);
  const efeitos =
    atual.impeto > ficha.impeto
      ? [`${nomeBarra} +1 (${String(atual.impeto)}/${String(maxBarra)}).`]
      : [];
  return { ficha: atual, resultado: julgado, efeitos };
}
