// Conjurar um ritual (Cap. 6, "Aprender" e "Conjurar"):
// - Círculo e NEX: 1º círculo exige NEX 1; 2º, NEX 2; 3º, NEX 4; 4º, NEX 6. Rituais de Medo, NEX 5.
// - Limite: o personagem conhece no máximo tantos rituais quanto a face do dado de Mente.
// - Custo: o PD do círculo (1º 1 PD ... 4º 4 PD); sem o kit de componentes, +1 PD; a forma
//   ampliada soma o custo extra dela, desde que o NEX alcance. Sem PD suficiente, não dá.
// Na mesa: conjurar paga o custo e gasta a ação; o teste e o efeito estão em efeitos-dos-rituais.ts.
import type { FichaOp2 } from '../../schemas/ficha-op2.ts';
import { ErroDeRegra, faces } from '../dados.ts';
import { RITUAIS_OP2, type RitualOp2 } from './paranormal.ts';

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

/** Carrega um kit de componentes ritualísticos (o elemento do kit fica com a mesa). */
export function temKitDeComponentes(ficha: Pick<FichaOp2, 'itens'>): boolean {
  return ficha.itens.some((item) =>
    item.nome
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .includes('componentes'),
  );
}

export interface ConjuracaoDoRitual {
  ritual: RitualOp2;
  /** O PD que sai da ficha. */
  custo: number;
  ampliado: boolean;
  /** Sem o kit de componentes: +1 PD. */
  semKit: boolean;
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
  const semKit = !temKitDeComponentes(ficha);
  const custo = ritual.custoPd + (ampliado ? forma.pd : 0) + (semKit ? 1 : 0);
  if (ficha.pd < custo) {
    throw new ErroDeRegra(
      'pd',
      `Sem PD suficiente: ${ritual.nome} custa ${String(custo)} PD${semKit ? ' (sem o kit de componentes)' : ''}.`,
    );
  }
  return { ritual, custo, ampliado, semKit };
}
