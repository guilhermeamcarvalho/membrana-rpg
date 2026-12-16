// Barra de perfil de Ordem 2 · Livro de Regras da Mesa v1.2 (Cap. 1, pp. 7–8; Cap. 5, pp. 34–36):
// - Executor: Ímpeto (falhar em teste de Físico enche 1; 1 = +d4 num teste, 3 = +1 passo em um atributo até o fim da cena; máx. 4 no nível 7 com Insistente, que também gasta 2 por uma ação importante extra).
// - Analista: Plano (falhar em teste de Mente enche 1; 1 = +d4 num teste, 3 = revelar próxima informação de um ponto de interesse já investigado, sem teste e sem ação).
// - Vigilante: Reflexo (ser atacado ou surpreendido enche 1; 1 = +d4 em esquiva, 3 = uma ação importante fora do seu turno; máx. 4 no nível 10 com Sentinela, ação fora do turno por 2).
import {
  IMPETO_MAXIMO,
  IMPETO_MAXIMO_TRANSBORDANTE,
  type FichaOp2,
  type PerfilOp2,
} from '../../schemas/ficha-op2.ts';
import { ErroDeRegra } from '../dados.ts';
import { adicionarModificador } from './passos.ts';
import type { AtributoOp2 } from './pericias.ts';
import { falhou, type ExtraDeTeste, type Veredito } from './teste.ts';

export interface RecursoDoPerfilInfo {
  nome: 'Ímpeto' | 'Plano' | 'Reflexo';
  /** Atributo cuja falha enche a barra automaticamente, ou nulo (Vigilante enche quando atacado/surpreendido). */
  atributoQueEnche: AtributoOp2 | null;
  podeSubirAtributo: boolean;
  rotuloTeste: string;
  rotuloEspecial: string;
  descricao: string;
  descricaoEspecial: string;
}

const RECURSOS_POR_PERFIL: Record<PerfilOp2, RecursoDoPerfilInfo> = {
  executor: {
    nome: 'Ímpeto',
    atributoQueEnche: 'fisico',
    podeSubirAtributo: true,
    rotuloTeste: 'Ímpeto',
    rotuloEspecial: 'Gastar 3 · +1 passo',
    descricao:
      'Enche 1 espaço ao falhar em um teste de Físico. Gaste 1 para +d4 em um teste, ou 3 para subir um atributo 1 passo até o fim da cena.',
    descricaoEspecial: 'Um atributo sobe 1 passo até o fim da cena.',
  },
  analista: {
    nome: 'Plano',
    atributoQueEnche: 'mente',
    podeSubirAtributo: false,
    rotuloTeste: 'Plano',
    rotuloEspecial: 'Gastar 3 · revelar pista',
    descricao:
      'Enche 1 espaço ao falhar em um teste de Mente. Gaste 1 para +d4 em um teste, ou 3 para revelar a próxima informação de um ponto já investigado, sem teste nem ação.',
    descricaoEspecial:
      'Escolha um ponto de interesse já investigado: o mestre revela a próxima informação do quadro, sem teste e sem gastar ação.',
  },
  vigilante: {
    nome: 'Reflexo',
    atributoQueEnche: null,
    podeSubirAtributo: false,
    rotuloTeste: 'Reflexo (esquiva)',
    rotuloEspecial: 'Gastar 3 · agir fora do turno',
    descricao:
      'Enche 1 espaço quando é atacado ou surpreendido. Gaste 1 para +d4 em um teste de esquiva, ou 3 para fazer uma ação importante fora do seu turno.',
    descricaoEspecial:
      'Faz uma ação importante fora do seu turno, logo depois da ação que a provocou.',
  },
};

export const recursoDoPerfil = (perfil: PerfilOp2): RecursoDoPerfilInfo =>
  RECURSOS_POR_PERFIL[perfil];

type BarraDaFicha = Pick<FichaOp2, 'perfil' | 'nivel' | 'caminho'>;

/** Insistente, nível 7: Ímpeto transbordante (Cap. 5). */
const transbordante = (f: BarraDaFicha) =>
  f.perfil === 'executor' && f.caminho === 'insistente' && f.nivel >= 7;

/** Sentinela, nível 10: Sempre um passo à frente (Cap. 5). */
const passoAFrente = (f: BarraDaFicha) =>
  f.perfil === 'vigilante' && f.caminho === 'sentinela' && f.nivel >= 10;

/** A barra tem 3 espaços (Cap. 1); só os caminhos Insistente (nível 7) e Sentinela (10) dão 4. */
export const maximoDaBarraDePerfil = (ficha: BarraDaFicha): number =>
  transbordante(ficha) || passoAFrente(ficha) ? IMPETO_MAXIMO_TRANSBORDANTE : IMPETO_MAXIMO;

/** Custo do efeito grande da barra (3 espaços; o Sentinela no nível 10 age fora do turno por 2). */
export const custoEspecialDaBarra = (ficha: BarraDaFicha): number =>
  passoAFrente(ficha) ? 2 : IMPETO_MAXIMO;

/** Ímpeto transbordante: "gaste 2 espaços para fazer uma ação importante extra nesta rodada". */
export const CUSTO_DA_ACAO_EXTRA = 2;

export const temAcaoExtraDoImpeto = (ficha: BarraDaFicha): boolean => transbordante(ficha);

/** Mantido para compatibilidade: indica se o perfil usa a barra (todos os 3 perfis usam). */
export const temImpeto = (ficha: FichaOp2): boolean => ficha.perfil.length > 0;

function exigirSaldo(ficha: FichaOp2, quanto: number) {
  const nome = recursoDoPerfil(ficha.perfil).nome;
  if (ficha.impeto < quanto) {
    throw new ErroDeRegra(
      'impeto',
      `${nome} insuficiente: precisa de ${String(quanto)}, tem ${String(ficha.impeto)}.`,
    );
  }
}

/**
 * Depois de um teste: se falhou, Executor enche Ímpeto em testes de Físico e Analista enche Plano
 * em testes de Mente (Cap. 1, pp. 7–8). Sem `atributo` informado, mantém o preenchimento só para o
 * atributo padrão do perfil (não enche se o atributo não corresponder).
 */
export function registrarResultadoNoImpeto(
  ficha: FichaOp2,
  veredito: Veredito,
  atributo?: AtributoOp2,
): FichaOp2 {
  if (!falhou(veredito)) return ficha;
  const alvo = recursoDoPerfil(ficha.perfil).atributoQueEnche;
  if (!alvo) return ficha;
  if (atributo !== undefined && atributo !== alvo) return ficha;
  const max = maximoDaBarraDePerfil(ficha);
  return { ...ficha, impeto: Math.min(max, ficha.impeto + 1) };
}

/** Gasta 1 da barra do perfil: devolve a ficha e o d4 dourado para somar ao teste. */
export function gastarImpetoNoTeste(ficha: FichaOp2): { ficha: FichaOp2; extra: ExtraDeTeste } {
  exigirSaldo(ficha, 1);
  const { nome } = recursoDoPerfil(ficha.perfil);
  return {
    ficha: { ...ficha, impeto: ficha.impeto - 1 },
    extra: { tipo: 'd4', origem: nome },
  };
}

/** Gasta 3 (somente Executor): o atributo sobe 1 passo até o fim da cena. */
export function gastarImpetoNoAtributo(ficha: FichaOp2, atributo: AtributoOp2): FichaOp2 {
  const info = recursoDoPerfil(ficha.perfil);
  if (!info.podeSubirAtributo) {
    const motivo =
      ficha.perfil === 'analista'
        ? 'O Analista gasta 3 de Plano para revelar a próxima informação de um ponto de interesse, não para subir atributo.'
        : 'O Vigilante gasta Reflexo para agir fora do turno, não para subir atributo.';
    throw new ErroDeRegra('impeto', motivo);
  }
  exigirSaldo(ficha, IMPETO_MAXIMO);
  const comMod = adicionarModificador(ficha, {
    alvo: atributo,
    passos: 1,
    origem: info.nome,
    duracao: 'cena',
  });
  return { ...comMod, impeto: ficha.impeto - IMPETO_MAXIMO, impetoAtributo: atributo };
}

/** Insistente nível 7: gasta 2 de Ímpeto por uma ação importante extra nesta rodada. */
export function gastarImpetoNaAcaoExtra(ficha: FichaOp2): FichaOp2 {
  if (!temAcaoExtraDoImpeto(ficha)) {
    throw new ErroDeRegra(
      'impeto',
      'A ação extra por 2 de Ímpeto é do caminho Insistente, a partir do nível 7.',
    );
  }
  exigirSaldo(ficha, CUSTO_DA_ACAO_EXTRA);
  return { ...ficha, impeto: ficha.impeto - CUSTO_DA_ACAO_EXTRA };
}

/**
 * Gasta o efeito especial da barra para Analista (3 de Plano: revela a próxima informação de um
 * ponto de interesse já investigado) ou Vigilante (3 de Reflexo, ou 2 com Sentinela no nível 10:
 * ação importante fora do turno).
 */
export function gastarBarraEspecial(ficha: FichaOp2): FichaOp2 {
  const info = recursoDoPerfil(ficha.perfil);
  if (info.podeSubirAtributo) {
    throw new ErroDeRegra(
      'impeto',
      'Para o Executor, escolha qual atributo subir com 3 de Ímpeto.',
    );
  }
  const custo = custoEspecialDaBarra(ficha);
  exigirSaldo(ficha, custo);
  return { ...ficha, impeto: ficha.impeto - custo };
}
