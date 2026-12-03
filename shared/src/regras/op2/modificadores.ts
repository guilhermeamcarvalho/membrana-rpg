// Habilidades de ocupação que somam dado extra (+d4) em testes de perícia, conforme
// Ordem 2 · Livro de Regras da Mesa v1.1 (Cap. 1, pp. 8–9).
import type { FichaOp2, PerfilOp2 } from '../../schemas/ficha-op2.ts';
import { ErroDeRegra, type Dado } from '../dados.ts';
import { IDS_DAS_PERICIAS_OP2, nomeDaPericia, PERICIAS_OP2, type PericiaOp2 } from './pericias.ts';
import { MAX_DADOS_NO_TESTE, type TesteOp2 } from './teste.ts';

export interface Habilidade {
  id: string;
  nome: string;
  /** O dado que soma ao teste, dourado. */
  dado: Dado;
  pericias: readonly PericiaOp2[];
  custo: { pv?: number; pd?: number };
  /** "cena": uma vez por cena. `null`: sem limite. */
  limite: 'cena' | null;
  /** Condição ou nota curta exibida no cartão da ficha, quando o bônus depende de contexto. */
  condicao?: string;
  /** Quem tem: uma ocupação (id sem acento, e o nome para as mensagens) ou um perfil. */
  de:
    | { ocupacao: string; nomeDaOcupacao: string; aliases?: readonly string[] }
    | { perfil: PerfilOp2 };
}

const PERICIAS_DE_MENTE = PERICIAS_OP2.filter((p) => p.atributo === 'mente').map(
  (p) => p.id,
) as readonly PericiaOp2[];

/** Acadêmico: em um teste de Mente, gaste 2 PD para somar +d4. */
export const FOCO_MENTAL = {
  id: 'foco-mental',
  nome: 'Foco mental',
  dado: 'd4',
  pericias: PERICIAS_DE_MENTE,
  custo: { pd: 2 },
  limite: null,
  de: { ocupacao: 'academico', nomeDaOcupacao: 'Acadêmico', aliases: ['cientista'] },
} as const satisfies Habilidade;

/** Artista: +d4 em testes de Enganação. */
export const LINGUA_DE_PRATA = {
  id: 'lingua-de-prata',
  nome: 'Língua de prata',
  dado: 'd4',
  pericias: ['enganacao'],
  custo: {},
  limite: null,
  de: { ocupacao: 'artista', nomeDaOcupacao: 'Artista' },
} as const satisfies Habilidade;

/** Atleta: +d4 em testes de Acrobacia e Atletismo que não sejam ataques nem esquivas. */
export const FOLEGO = {
  id: 'folego',
  nome: 'Fôlego',
  dado: 'd4',
  pericias: ['acrobacia', 'atletismo'],
  custo: {},
  limite: null,
  condicao: 'Exceto ataques e esquivas.',
  de: { ocupacao: 'atleta', nomeDaOcupacao: 'Atleta' },
} as const satisfies Habilidade;

/** Criminoso: +d4 em testes de Crime. */
export const MAO_LEVE = {
  id: 'mao-leve',
  nome: 'Mão leve',
  dado: 'd4',
  pericias: ['crime'],
  custo: {},
  limite: null,
  de: { ocupacao: 'criminoso', nomeDaOcupacao: 'Criminoso' },
} as const satisfies Habilidade;

/** Gente do campo: +d4 em Sobrevivência para rastrear e se orientar. */
export const TRILHAS_E_RUMOS = {
  id: 'trilhas-e-rumos',
  nome: 'Trilhas e rumos',
  dado: 'd4',
  pericias: ['sobrevivencia'],
  custo: {},
  limite: null,
  condicao: 'Para rastrear e se orientar.',
  de: { ocupacao: 'gente do campo', nomeDaOcupacao: 'Gente do campo' },
} as const satisfies Habilidade;

/** Investigador: uma vez por cena, ao examinar um ponto de interesse, some +d4. */
export const FARO = {
  id: 'faro',
  nome: 'Faro',
  dado: 'd4',
  pericias: IDS_DAS_PERICIAS_OP2,
  custo: {},
  limite: 'cena',
  condicao: 'Ao examinar um ponto de interesse (sem informação nova, não perde 1 PD).',
  de: { ocupacao: 'investigador', nomeDaOcupacao: 'Investigador' },
} as const satisfies Habilidade;

/** Policial: +d4 em Percepção para notar uma emboscada. */
export const PATRULHA = {
  id: 'patrulha',
  nome: 'Patrulha',
  dado: 'd4',
  pericias: ['percepcao'],
  custo: {},
  limite: null,
  condicao: 'Para notar uma emboscada.',
  de: { ocupacao: 'policial', nomeDaOcupacao: 'Policial' },
} as const satisfies Habilidade;

/** Soldado: na primeira rodada de um combate, seu primeiro ataque recebe +d4. */
export const EM_POSICAO = {
  id: 'em-posicao',
  nome: 'Em posição',
  dado: 'd4',
  pericias: ['luta', 'pontaria'],
  custo: {},
  limite: 'cena',
  condicao: 'No primeiro ataque da primeira rodada de combate.',
  de: { ocupacao: 'soldado', nomeDaOcupacao: 'Soldado' },
} as const satisfies Habilidade;

/** Técnico (inclui mecânico, eletricista, engenheiro, inventor): +d4 em testes de Máquinas e Tecnologia. */
export const GAMBIARRA = {
  id: 'gambiarra',
  nome: 'Gambiarra',
  dado: 'd4',
  pericias: ['maquinas', 'tecnologia'],
  custo: {},
  limite: null,
  de: { ocupacao: 'tecnico', nomeDaOcupacao: 'Técnico', aliases: ['mecanico'] },
} as const satisfies Habilidade;

/** Trabalhador braçal: em testes para sustentar ou arrombar, +d4 no teste e sem gastar o PV de esforço. */
export const FORCA_BRUTA = {
  id: 'forca-bruta',
  nome: 'Força bruta',
  dado: 'd4',
  pericias: ['atletismo'],
  custo: {},
  limite: null,
  condicao: 'Para sustentar ou arrombar (sem gastar o PV de esforço).',
  de: { ocupacao: 'trabalhador bracal', nomeDaOcupacao: 'Trabalhador braçal' },
} as const satisfies Habilidade;

export const HABILIDADES_OP2: readonly Habilidade[] = [
  FOCO_MENTAL,
  LINGUA_DE_PRATA,
  FOLEGO,
  MAO_LEVE,
  TRILHAS_E_RUMOS,
  FARO,
  PATRULHA,
  EM_POSICAO,
  GAMBIARRA,
  FORCA_BRUTA,
];

/** "Técnico" → "tecnico": o id de uma ocupação digitada. */
export const idDoTexto = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

export function temHabilidade(ficha: FichaOp2, hab: Habilidade): boolean {
  if ('perfil' in hab.de) return ficha.perfil === hab.de.perfil;
  const id = idDoTexto(ficha.ocupacao);
  return id === hab.de.ocupacao || (hab.de.aliases?.includes(id) ?? false);
}

/** As habilidades de teste que a ficha tem, pela ocupação e pelo perfil. */
export function habilidadesDaFicha(ficha: FichaOp2): Habilidade[] {
  return HABILIDADES_OP2.filter((h) => temHabilidade(ficha, h));
}

/**
 * Passiva incondicional (sem custo de PV/PD, sem limite por cena e sem condição situacional):
 * entra automaticamente em todo teste das suas perícias (Língua de prata, Mão leve, Gambiarra).
 */
export function ehHabilidadePassiva(hab: Habilidade): boolean {
  return (
    hab.limite === null && (hab.custo.pv ?? 0) === 0 && (hab.custo.pd ?? 0) === 0 && !hab.condicao
  );
}

/** "Máquinas ou Tecnologia". */
function listaDePericias(pericias: readonly PericiaOp2[]): string {
  const nomes = pericias.map(nomeDaPericia);
  return nomes.length > 1
    ? `${nomes.slice(0, -1).join(', ')} ou ${String(nomes.at(-1))}`
    : nomes.join('');
}

/**
 * Usa a habilidade num teste: confere se a ficha tem a habilidade, se vale para a perícia, se
 * ainda dá para usar nesta cena e se há PV ou PD para pagar. Devolve a ficha já paga e o teste
 * com o dado a mais.
 */
export function aplicarModificador(
  ficha: FichaOp2,
  teste: TesteOp2,
  hab: Habilidade,
): { ficha: FichaOp2; teste: TesteOp2 } {
  if (!temHabilidade(ficha, hab)) {
    const dono = 'perfil' in hab.de ? `do perfil ${hab.de.perfil}` : `de ${hab.de.nomeDaOcupacao}`;
    throw new ErroDeRegra('habilidade', `${hab.nome} é uma habilidade ${dono}.`);
  }
  if (!teste.periciaId || !hab.pericias.includes(teste.periciaId)) {
    throw new ErroDeRegra('periciaId', `${hab.nome} só vale em ${listaDePericias(hab.pericias)}.`);
  }
  if (hab.limite === 'cena' && ficha.usadasNaCena.includes(hab.id)) {
    throw new ErroDeRegra('habilidade', `${hab.nome} já foi usada nesta cena.`);
  }
  const custoPv = hab.custo.pv ?? 0;
  const custoPd = hab.custo.pd ?? 0;
  if (ficha.pv < custoPv) {
    throw new ErroDeRegra(
      'pv',
      `${hab.nome} custa ${String(custoPv)} PV, e só há ${String(ficha.pv)}.`,
    );
  }
  if (ficha.pd < custoPd) {
    throw new ErroDeRegra(
      'pd',
      `${hab.nome} custa ${String(custoPd)} PD, e só há ${String(ficha.pd)}.`,
    );
  }
  if (teste.extras.length >= MAX_DADOS_NO_TESTE - 2) {
    throw new ErroDeRegra('extras', 'O teste já tem o máximo de dados.');
  }

  return {
    ficha: {
      ...ficha,
      pv: ficha.pv - custoPv,
      pd: ficha.pd - custoPd,
      usadasNaCena: hab.limite === 'cena' ? [...ficha.usadasNaCena, hab.id] : ficha.usadasNaCena,
    },
    teste: { ...teste, extras: [...teste.extras, { tipo: hab.dado, origem: hab.nome }] },
  };
}
