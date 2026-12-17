// O que cada ritual faz na mesa (Cap. 6, "Conjurar" e as tabelas de rituais):
// - Resistência: "se o ritual afeta alguém contra a vontade, role Emoção + Ocultismo uma vez. O total
//   é a DT de resistência para todos os alvos, que rolam a perícia indicada no ritual." Quem passa
//   evita o efeito ou sofre só metade do dano. Sucesso crítico: a DT sobe +3. Proteção não reduz
//   rituais (Cap. 3).
// - Cura: rituais em você ou em aliados que aceitam não pedem teste.
// - Bônus: os de cena que mexem em arma, proteção ou passos (Arma atroz, Amaldiçoar arma e
//   tecnologia, Ódio incontrolável, Armadura de sangue, Desacelerar impacto). No combate, ficam
//   ativos com o alvo (e a arma) e valem enquanto durarem (bonus-dos-rituais.ts).
// Os rituais que não estão aqui não mexem em números da mesa: o efeito o mestre narra.
import type { PericiaOp2 } from './pericias.ts';
import type { ElementoOp2 } from './paranormal.ts';

/** Sucesso crítico no teste do ritual: a DT de resistência sobe +3 (Cap. 6). */
export const DT_A_MAIS_NO_CRITICO = 3;

/** Um ritual que o alvo resiste: a perícia, o que o sucesso faz, e o dano ou a condição. */
export interface RitualDeResistencia {
  tipo: 'resistencia';
  pericia: PericiaOp2;
  /** Quem passa sofre metade do dano, ou evita o efeito inteiro. */
  sucesso: 'metade' | 'nada';
  /** Quantos alvos; nulo: uma área (ou linha), todos os que estiverem nela. */
  alvos: number | null;
  /** O dano, rolado uma vez para todos. */
  dano?: string;
  /** O elemento do dano: quem é fraco a ele sofre o dobro (Cap. 8). */
  elemento?: ElementoOp2;
  /** A condição de quem falha (id de `CONDICOES_OP2`). */
  condicao?: string;
  /** O que o app não faz sozinho e o mestre precisa saber. */
  aviso?: string;
}

/** Um ritual de cura: o alvo recupera PV, sem teste. */
export interface RitualDeCura {
  tipo: 'cura';
  cura: string;
}

/** Transfusão vital: quem conjura perde até `maximo` PV e os aliados recuperam esse total. */
export interface RitualDeTransfusao {
  tipo: 'transfusao';
  maximo: number;
}

/**
 * Um ritual que dá bônus enquanto dura: na arma de alguém (toque), em alguém (você ou um aliado que
 * aceite) ou em quem conjura (pessoal). Os números saem de `bonus-dos-rituais.ts`.
 */
export interface RitualDeBonus {
  tipo: 'bonus';
  alvo: 'arma' | 'aliado' | 'pessoal';
  /** A arma que o ritual aceita: de corpo a corpo, qualquer uma (não desarmado) ou de tiro. */
  arma?: 'corpo' | 'qualquer' | 'distancia';
  /** Pede o elemento ao conjurar (Amaldiçoar arma: o elemento escolhido ao aprender). */
  elemento?: true;
  /** A arma pode ficar de fora: o ritual vai num aparelho, e o mestre narra. */
  semArma?: true;
  /** O que o app não faz sozinho e o mestre precisa saber. */
  aviso?: string;
}

export type EfeitoDoRitual =
  RitualDeResistencia | RitualDeCura | RitualDeTransfusao | RitualDeBonus;

interface FormasDoEfeito {
  normal: EfeitoDoRitual | null;
  ampliado: EfeitoDoRitual | null;
}

/** A forma ampliada igual à normal, com o que muda. */
function ampliar(normal: RitualDeResistencia, muda?: Partial<RitualDeResistencia>): FormasDoEfeito;
function ampliar(normal: RitualDeCura, muda: Partial<RitualDeCura>): FormasDoEfeito;
function ampliar(normal: RitualDeTransfusao, muda: Partial<RitualDeTransfusao>): FormasDoEfeito;
function ampliar(normal: RitualDeBonus, muda?: Partial<RitualDeBonus>): FormasDoEfeito;
function ampliar(normal: EfeitoDoRitual, muda: Partial<EfeitoDoRitual> = {}): FormasDoEfeito {
  return { normal, ampliado: { ...normal, ...muda } as EfeitoDoRitual };
}

const DECADENCIA: RitualDeResistencia = {
  tipo: 'resistencia',
  pericia: 'vigor',
  sucesso: 'metade',
  alvos: 1,
  dano: '2d6',
  elemento: 'morte',
};

const EFEITOS: Readonly<Record<string, FormasDoEfeito>> = {
  // Conhecimento
  enfeiticar: ampliar({ tipo: 'resistencia', pericia: 'disciplina', sucesso: 'nada', alvos: 1 }),
  perturbacao: ampliar(
    { tipo: 'resistencia', pericia: 'disciplina', sucesso: 'nada', alvos: 1 },
    { alvos: 2 },
  ),
  'controle-mental': ampliar(
    {
      tipo: 'resistencia',
      pericia: 'disciplina',
      sucesso: 'nada',
      alvos: 1,
      aviso: 'O alvo repete a Disciplina no fim de cada rodada.',
    },
    { alvos: 3 },
  ),
  // Energia
  luz: {
    normal: null,
    ampliado: {
      tipo: 'resistencia',
      pericia: 'vigor',
      sucesso: 'nada',
      alvos: null,
      condicao: 'cego',
      aviso: 'Cego por 1 rodada: o mestre tira a condição no fim dela.',
    },
  },
  eletrocussao: ampliar(
    {
      tipo: 'resistencia',
      pericia: 'vigor',
      sucesso: 'metade',
      alvos: 1,
      dano: '2d6',
      elemento: 'energia',
      condicao: 'exposto',
    },
    { alvos: null },
  ),
  'amaldicoar-tecnologia': ampliar({
    tipo: 'bonus',
    alvo: 'arma',
    arma: 'distancia',
    semArma: true,
    aviso:
      'Na arma: +1 de dano e não gasta carga na cena. Num aparelho (Aprimorado, +d6) ou em duas melhorias (ampliado), o mestre narra.',
  }),
  'chamas-do-caos': ampliar(
    {
      tipo: 'resistencia',
      pericia: 'acrobacia',
      sucesso: 'metade',
      alvos: null,
      dano: '2d6',
      elemento: 'energia',
      aviso: 'Só o Explodir causa dano; Moldar e Apagar não pedem alvos.',
    },
    { dano: '3d6', condicao: 'em-chamas' },
  ),
  'contencao-fantasmagorica': ampliar(
    {
      tipo: 'resistencia',
      pericia: 'acrobacia',
      sucesso: 'nada',
      alvos: 1,
      condicao: 'agarrado',
      aviso:
        'No fim de cada rodada, quem está preso pode tentar Atletismo contra o teste do ritual.',
    },
    { alvos: 3 },
  ),
  // Morte
  cicatrizacao: ampliar({ tipo: 'cura', cura: '2d6' }, { cura: '3d6' }),
  // Ampliada, vai a alcance curto, sem tocar: some o aviso do toque.
  decadencia: {
    normal: {
      ...DECADENCIA,
      aviso: 'Toque: em quem não quer ser tocado, antes vença Luta contra a esquiva dele.',
    },
    ampliado: DECADENCIA,
  },
  'desacelerar-impacto': ampliar({
    tipo: 'bonus',
    alvo: 'aliado',
    aviso:
      'A proteção sobe +2 contra golpes e tiros (não contra rituais, fogo ou queda). Ampliado, o dano de queda o mestre narra.',
  }),
  'ancora-temporal': ampliar(
    {
      tipo: 'resistencia',
      pericia: 'disciplina',
      sucesso: 'nada',
      alvos: 1,
      aviso:
        'Cada tentativa de se afastar mais de 2 quadrados custa d6 de dano; o alvo repete a Disciplina no fim de cada rodada.',
    },
    { condicao: 'lento' },
  ),
  // Sangue
  'arma-atroz': ampliar({ tipo: 'bonus', alvo: 'arma', arma: 'corpo' }),
  'armadura-de-sangue': ampliar({ tipo: 'bonus', alvo: 'pessoal' }),
  'odio-incontrolavel': ampliar({
    tipo: 'bonus',
    alvo: 'aliado',
    aviso: 'Não consegue recuar de uma luta: o mestre lembra.',
  }),
  'transfusao-vital': ampliar({ tipo: 'transfusao', maximo: 10 }, { maximo: 15 }),
  descarnar: ampliar(
    {
      tipo: 'resistencia',
      pericia: 'vigor',
      sucesso: 'metade',
      alvos: 1,
      dano: '3d6',
      elemento: 'sangue',
      condicao: 'sangrando',
    },
    { dano: '4d6' },
  ),
  'ferver-sangue': ampliar(
    {
      tipo: 'resistencia',
      pericia: 'vigor',
      sucesso: 'metade',
      alvos: 1,
      dano: '2d6',
      elemento: 'sangue',
      condicao: 'exposto',
      aviso:
        'Sustentado: no fim de cada rodada, de novo (até 3 rodadas); passando duas vezes seguidas, acaba.',
    },
    { alvos: 2 },
  ),
  // Qualquer elemento
  'amaldicoar-arma': ampliar({
    tipo: 'bonus',
    alvo: 'arma',
    arma: 'qualquer',
    elemento: true,
    aviso: 'Ampliado, dura até o próximo interlúdio: fora do combate, o mestre lembra.',
  }),
};

/** O efeito do ritual na forma pedida, ou nulo quando o mestre narra. */
export function efeitoDoRitual(ritualId: string, ampliado: boolean): EfeitoDoRitual | null {
  const formas = EFEITOS[ritualId];
  if (!formas) return null;
  return ampliado ? formas.ampliado : formas.normal;
}

/** Os rituais com efeito na mesa, para conferir os dados. */
export const RITUAIS_COM_EFEITO: readonly string[] = Object.keys(EFEITOS);

/** A DT de resistência que o teste do ritual dá: o total, +3 no sucesso crítico. */
export const dtDoRitual = (total: number, critico: boolean): number =>
  total + (critico ? DT_A_MAIS_NO_CRITICO : 0);
