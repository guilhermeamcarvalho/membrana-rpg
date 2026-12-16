// Conjurar um ritual (Cap. 6, "Aprender" e "Conjurar"):
// - Círculo e NEX: 1º círculo exige NEX 1; 2º, NEX 2; 3º, NEX 4; 4º, NEX 6. Rituais de Medo, NEX 5.
// - Limite: o personagem conhece no máximo tantos rituais quanto a face do dado de Mente.
// - Custo: o PD do círculo (1º 1 PD ... 4º 4 PD); sem o kit de componentes do elemento, +1 PD; a
//   forma ampliada soma o custo extra dela, desde que o NEX alcance. Sem PD suficiente, não dá.
// - Medo: sem componentes (o conjurador é o componente); depois de conjurar, Disciplina DT 10, e
//   quem falha sofre d6 de dano mental.
// - Sobrecarga (Esgotamento mental 10, Cap. 4): o ritual custa +1 PD.
// - Afinidade (Cap. 6): o ritual do elemento custa 1 PD a menos (mínimo 1) e não pede kit; o do
//   elemento que vence o seu custa +1 PD.
// Na mesa: conjurar paga o custo e gasta a ação; o teste e o efeito estão em efeitos-dos-rituais.ts.
import type { FichaOp2 } from '../../schemas/ficha-op2.ts';
import { ErroDeRegra, faces } from '../dados.ts';
import { ELEMENTOS_OP2, RITUAIS_OP2, type RitualOp2 } from './paranormal.ts';
import { comSobrecarga } from './vida.ts';
import { afinidadeNoRitual, type AfinidadeNoRitual } from './afinidade.ts';

/** O NEX que cada círculo exige. */
export const NEX_DO_CIRCULO: Record<RitualOp2['circulo'], number> = { 1: 1, 2: 2, 3: 4, 4: 6 };

/** Rituais de Medo exigem NEX 5 mesmo no 1º círculo. */
const NEX_DO_MEDO = 5;

export const ritualPorId = (id: string): RitualOp2 | undefined =>
  RITUAIS_OP2.find((r) => r.id === id);

/** O NEX para aprender e conjurar: o do círculo, ou mais se o ritual pede ("(NEX 5)" no uso). */
export function nexMinimoDoRitual(ritual: RitualOp2): number {
  const doUso = /\(NEX (\d+)\)/.exec(ritual.uso);
  return Math.max(
    NEX_DO_CIRCULO[ritual.circulo],
    doUso ? Number(doUso[1]) : 0,
    ritual.elemento === 'medo' ? NEX_DO_MEDO : 0,
  );
}

/**
 * A forma ampliada: "+2 PD, NEX 3: ..." vira { pd: 2, nex: 3 }. Sem NEX no texto, vale o do ritual.
 * Todo ritual do livro tem uma; texto fora desse formato é erro nos dados.
 */
export function formaAmpliada(ritual: RitualOp2): { pd: number; nex: number } {
  const m = /^\+(\d+) PD(?:, NEX (\d+))?/.exec(ritual.ampliado);
  if (!m) throw new Error(`Forma ampliada ilegível em ${ritual.id}.`);
  return { pd: Number(m[1]), nex: m[2] ? Number(m[2]) : nexMinimoDoRitual(ritual) };
}

/** Quantos rituais o personagem pode conhecer: a face do dado de Mente (d6 = 6). */
export const limiteDeRituais = (ficha: Pick<FichaOp2, 'atributos'>): number =>
  faces(ficha.atributos.mente);

/** Disciplina depois de conjurar um ritual de Medo (Cap. 6). */
export const DT_DA_DISCIPLINA_DO_MEDO = 10;
/** Quem falha na Disciplina do Medo sofre d6 de dano mental. */
export const DANO_MENTAL_DO_MEDO = '1d6';

/** O kit que vale para o ritual: o do elemento; o antigo, sem elemento, vale para todos. */
export interface KitDoRitual {
  /** Sem kit que valha: +1 PD. */
  semKit: boolean;
  /** Só vale o kit antigo, sem elemento: a ficha precisa escolher o elemento dele. */
  kitSemElemento: boolean;
}

const ehKitAntigo = (nome: string) =>
  nome
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .includes('componentes');

/**
 * O kit de componentes do ritual (Cap. 6, "Componentes"): cada elemento tem o seu. O Medo não tem
 * componentes; o ritual de qualquer elemento (Amaldiçoar arma) aceita o kit de qualquer um.
 */
export function kitDoRitual(
  ficha: Pick<FichaOp2, 'itens'> & Partial<Pick<FichaOp2, 'afinidade'>>,
  ritual: RitualOp2,
): KitDoRitual {
  // O Medo não tem componentes; com afinidade, o ritual do elemento não precisa deles.
  if (
    ritual.elemento === 'medo' ||
    afinidadeNoRitual(ficha.afinidade, ritual.elemento) === 'mesma'
  ) {
    return { semKit: false, kitSemElemento: false };
  }
  const doElemento = ficha.itens.some(
    (item) =>
      item.componentes !== undefined &&
      (ritual.elemento === 'qualquer' || item.componentes === ritual.elemento),
  );
  if (doElemento) return { semKit: false, kitSemElemento: false };
  const antigo = ficha.itens.some((item) => !item.componentes && ehKitAntigo(item.nome));
  return { semKit: !antigo, kitSemElemento: antigo };
}

/** O nome do elemento do ritual, para os avisos: "Sangue". */
export const nomeDoElementoDoRitual = (ritual: RitualOp2): string =>
  ELEMENTOS_OP2.find((e) => e.id === ritual.elemento)?.nome ?? 'qualquer elemento';

export interface ConjuracaoDoRitual {
  ritual: RitualOp2;
  /** O PD que sai da ficha. */
  custo: number;
  ampliado: boolean;
  /** Sem o kit de componentes do elemento: +1 PD. */
  semKit: boolean;
  /** Valeu o kit antigo, sem elemento. */
  kitSemElemento: boolean;
  /** Sobrecarga (Esgotamento mental 10): +1 PD. */
  sobrecarga: boolean;
  /** Ritual de Medo: depois, Disciplina DT 10. */
  medo: boolean;
  /** Da afinidade (−1 PD) ou do elemento que vence o dela (+1 PD); nulo sem efeito. */
  afinidade: AfinidadeNoRitual;
}

/**
 * Confere se a ficha conjura o ritual agora (conhece, tem NEX, tem PD) e calcula o custo. Não
 * mexe na ficha: quem chama desconta o PD.
 */
export function prepararConjuracao(
  ficha: FichaOp2,
  ritualId: string,
  opcoes: { ampliado?: boolean | undefined } = {},
): ConjuracaoDoRitual {
  const ritual = ritualPorId(ritualId);
  if (!ritual || !ficha.rituais.includes(ritual.id)) {
    throw new ErroDeRegra('ritualId', `${ficha.nome} não conhece esse ritual.`);
  }
  const nexMinimo = nexMinimoDoRitual(ritual);
  if (ficha.nex < nexMinimo) {
    throw new ErroDeRegra('ritualId', `${ritual.nome} exige NEX ${String(nexMinimo)}.`);
  }
  const ampliado = opcoes.ampliado === true;
  const forma = formaAmpliada(ritual);
  if (ampliado) {
    if (ficha.nex < forma.nex) {
      throw new ErroDeRegra('ampliado', `A forma ampliada exige NEX ${String(forma.nex)}.`);
    }
  }
  const { semKit, kitSemElemento } = kitDoRitual(ficha, ritual);
  const afinidade = afinidadeNoRitual(ficha.afinidade, ritual.elemento);
  const base = ritual.custoPd + (ampliado ? forma.pd : 0);
  const comAfinidade =
    afinidade === 'mesma' ? Math.max(1, base - 1) : afinidade === 'vencida' ? base + 1 : base;
  const semSobrecarga = comAfinidade + (semKit ? 1 : 0);
  const custo = comSobrecarga(ficha, semSobrecarga);
  const sobrecarga = custo > semSobrecarga;
  if (ficha.pd < custo) {
    throw new ErroDeRegra(
      'pd',
      `Sem PD suficiente: ${ritual.nome} custa ${String(custo)} PD${semKit ? ` (sem o kit de ${nomeDoElementoDoRitual(ritual)})` : ''}${sobrecarga ? ' (com a Sobrecarga)' : ''}.`,
    );
  }
  return {
    ritual,
    custo,
    ampliado,
    semKit,
    kitSemElemento,
    sobrecarga,
    medo: ritual.elemento === 'medo',
    afinidade,
  };
}
