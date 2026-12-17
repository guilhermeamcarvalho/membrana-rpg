// Afinidade (Cap. 6): com NEX 3 ou mais, num interlúdio, o personagem declara afinidade com um
// elemento, e a escolha é permanente.
// - Benefícios: rituais desse elemento custam 1 PD a menos (mínimo 1) e não precisam de
//   componentes; +1 passo em Ocultismo para entender coisas desse elemento; criaturas desse
//   elemento hesitam (na primeira rodada, não atacam você se houver outro alvo).
// - Custos: rituais do elemento que vence o seu custam 1 PD a mais; você sofre dano dobrado do
//   elemento que vence o seu, como uma criatura.
import { ELEMENTOS_OP2, type ElementoOp2 } from './paranormal.ts';

/** O NEX que a afinidade pede. */
export const NEX_DA_AFINIDADE = 3;

/** O passo a mais em Ocultismo sobre o elemento da afinidade. */
export const PASSOS_DA_AFINIDADE = 1;

/** O elemento que vence este (Morte > Sangue > Conhecimento > Energia > Morte); nulo no Medo. */
export function elementoQueVence(elemento: ElementoOp2): ElementoOp2 | null {
  return ELEMENTOS_OP2.find((e) => e.vence === elemento)?.id ?? null;
}

/** Quem tem afinidade sofre dano dobrado do elemento que vence o seu. */
export function fracoPelaAfinidade(
  afinidade: ElementoOp2 | null | undefined,
  elementoDoDano: ElementoOp2 | null | undefined,
): boolean {
  if (!afinidade || !elementoDoDano) return false;
  return elementoQueVence(afinidade) === elementoDoDano;
}

/** A criatura do elemento da afinidade hesita na primeira rodada (Cap. 6). */
export function hesitaPelaAfinidade(
  afinidade: ElementoOp2 | null | undefined,
  elementoDaCriatura: ElementoOp2 | null | undefined,
  rodada: number,
): boolean {
  return rodada === 1 && !!afinidade && afinidade === elementoDaCriatura;
}

/** O que a afinidade faz com um ritual: do mesmo elemento, do que vence o seu, ou nada. */
export type AfinidadeNoRitual = 'mesma' | 'vencida' | null;

export function afinidadeNoRitual(
  afinidade: ElementoOp2 | null | undefined,
  elementoDoRitual: ElementoOp2 | 'qualquer',
): AfinidadeNoRitual {
  if (!afinidade || elementoDoRitual === 'qualquer') return null;
  if (afinidade === elementoDoRitual) return 'mesma';
  return elementoQueVence(afinidade) === elementoDoRitual ? 'vencida' : null;
}
