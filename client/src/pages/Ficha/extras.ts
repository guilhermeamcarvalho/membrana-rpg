// Os dados a mais de um teste pela ficha: o d4 do Ímpeto e os das habilidades (Gambiarra). A
// pessoa "arma" o bônus no cartão dele; o teste seguinte leva o bônus se ele valer para a perícia.
// Quem decide de verdade é o servidor; aqui é a prévia e o pedido.
import {
  DT_DA_TRANSCENDENCIA,
  ehHabilidadePassiva,
  habilidadesDaFicha,
  lembreteDaPersuasao,
  montarTeste,
  nomeDaPericia,
  recursoDoPerfil,
  passosContraDanoMental,
  temImpeto,
  temPassoContraDanoMental,
  type Dado,
  type FichaOp2,
  type Habilidade,
  type PassosDaAjuda,
  type PedidoDeTeste,
  type PericiaOp2,
} from '@membrana/shared';

export interface Armados {
  /** "Gastar 1 · +d4" ligado. */
  impeto: boolean;
  /** Ids das habilidades ligadas para o próximo teste. */
  habilidades: readonly string[];
  /** +1 passo em Ocultismo para entender o elemento da afinidade (Cap. 6). */
  afinidade?: boolean;
  /**
   * Contra dano mental, em Disciplina: a Mente sã (Intuitivo 1) e a marca do NEX 7 (Cap. 5),
   * +1 passo cada.
   */
  menteSa?: boolean;
}

export const NADA_ARMADO: Armados = { impeto: false, habilidades: [] };

/** O passo da afinidade vai neste teste: armado, em Ocultismo, e a ficha tem afinidade. */
export function comAfinidade(ficha: FichaOp2, periciaId: PericiaOp2, armados: Armados): boolean {
  return armados.afinidade === true && periciaId === 'ocultismo' && ficha.afinidade !== null;
}

/** Os passos contra dano mental vão neste teste: armados, em Disciplina, e a ficha os tem. */
export function comMenteSa(ficha: FichaOp2, periciaId: PericiaOp2, armados: Armados): boolean {
  return armados.menteSa === true && periciaId === 'disciplina' && temPassoContraDanoMental(ficha);
}

/** Dá para usar agora: não foi usada nesta cena (se for de uma vez por cena) e há PV e PD. */
export function habilidadeDisponivel(ficha: FichaOp2, hab: Habilidade): boolean {
  const usada = hab.limite === 'cena' && ficha.usadasNaCena.includes(hab.id);
  return !usada && ficha.pv >= (hab.custo.pv ?? 0) && ficha.pd >= (hab.custo.pd ?? 0);
}

export interface BonusDaPericia {
  tipo: Dado;
  /** "Ímpeto", "Gambiarra". */
  origem: string;
  /** Vai no próximo teste desta perícia. Desligado: só está disponível. */
  armado: boolean;
  /** Id da habilidade (o Ímpeto não tem). */
  habilidade?: string;
}

/** Os bônus que aparecem na linha da perícia: o Ímpeto ligado e as habilidades que valem nela. */
export function bonusDaPericia(
  ficha: FichaOp2,
  periciaId: PericiaOp2,
  armados: Armados,
): BonusDaPericia[] {
  const bonus: BonusDaPericia[] = [];
  if (armados.impeto && temImpeto(ficha) && ficha.impeto >= 1) {
    bonus.push({ tipo: 'd4', origem: recursoDoPerfil(ficha.perfil).nome, armado: true });
  }
  for (const hab of habilidadesDaFicha(ficha)) {
    if (!hab.pericias.includes(periciaId) || !habilidadeDisponivel(ficha, hab)) continue;
    bonus.push({
      tipo: hab.dado,
      origem: hab.nome,
      armado: ehHabilidadePassiva(hab) || armados.habilidades.includes(hab.id),
      habilidade: hab.id,
    });
  }
  return bonus;
}

/** "d6 de atributo e d10 de perícia", "d6 de atributo, d10 de perícia e d4 de Gambiarra". */
function emLista(partes: string[]): string {
  return partes.length > 1
    ? `${partes.slice(0, -1).join(', ')} e ${String(partes.at(-1))}`
    : partes.join('');
}

export interface OpcoesDaPrevia {
  /** A DT que o mestre escolheu; sem ela, o teste sai sem veredito e o mestre a define depois. */
  dt?: number | null;
  /** Os passos que a perícia de quem ajuda dá; nulo sem ajuda. */
  ajuda: PassosDaAjuda | null;
  armados: Armados;
  /** A Disciplina da transcendência (o preço do NEX, Cap. 5): DT 10, sem os passos armados. */
  transcendencia?: boolean;
}

/** A prévia do teste de uma perícia: os dados que vão rolar, já com a cena, a Ajuda e os bônus. */
export function previaDoTeste(ficha: FichaOp2, periciaId: PericiaOp2, opcoes: OpcoesDaPrevia) {
  const transcendencia = opcoes.transcendencia === true && periciaId === 'disciplina';
  const afinidade = comAfinidade(ficha, periciaId, opcoes.armados);
  const menteSa = !transcendencia && comMenteSa(ficha, periciaId, opcoes.armados);
  const contraDanoMental = menteSa ? passosContraDanoMental(ficha) : [];
  const passos = contraDanoMental.reduce((n, p) => n + p.passos, 0);
  const dt = transcendencia ? DT_DA_TRANSCENDENCIA : opcoes.dt;
  const teste = montarTeste(ficha, periciaId, { dt, ajuda: opcoes.ajuda, afinidade, passos });
  const bonus = bonusDaPericia(ficha, periciaId, opcoes.armados);
  const armados = bonus.filter((b) => b.armado);
  const descricao = `${transcendencia ? 'Transcender, ' : ''}Testar ${nomeDaPericia(periciaId)}: ${emLista(
    [
      `${teste.atributo} de atributo`,
      `${teste.pericia} de perícia`,
      ...armados.map((b) => `${b.tipo} de ${b.origem}`),
    ],
  )}${afinidade ? ' (+1 passo da afinidade)' : ''}${
    menteSa
      ? ` (+${String(passos)} ${passos > 1 ? 'passos' : 'passo'} contra dano mental: ${contraDanoMental.map((p) => p.origem).join(' e ')})`
      : ''
  }`;
  const lembrete = lembreteDaPersuasao(ficha, periciaId);
  const pedido: PedidoDeTeste = {
    periciaId,
    ...(typeof dt === 'number' && { dt }),
    ...(opcoes.ajuda !== null && { ajuda: opcoes.ajuda }),
    ...(armados.some((b) => !b.habilidade) && { impeto: true }),
    ...(armados.some((b) => b.habilidade) && {
      habilidades: armados.flatMap((b) => (b.habilidade ? [b.habilidade] : [])),
    }),
    ...(afinidade && { afinidade: true }),
    ...(menteSa && { menteSa: true }),
    ...(transcendencia && { transcendencia: true }),
  };
  return { teste, bonus, armados, descricao, pedido, lembrete };
}

/**
 * Depois do teste: o Ímpeto desliga (vale para qualquer perícia, então foi gasto); a habilidade
 * que não valia para a perícia testada continua ligada.
 */
export function depoisDoTeste(armados: Armados, pedido: PedidoDeTeste): Armados {
  const usadas = pedido.habilidades ?? [];
  return {
    impeto: false,
    habilidades: armados.habilidades.filter((h) => !usadas.includes(h)),
    ...(armados.afinidade !== undefined && {
      afinidade: armados.afinidade && !pedido.afinidade,
    }),
    ...(armados.menteSa !== undefined && {
      menteSa: armados.menteSa && !pedido.menteSa,
    }),
  };
}
