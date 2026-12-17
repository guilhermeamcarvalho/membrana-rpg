// O preço do NEX (Cap. 5) e a ligação com itens amaldiçoados (Cap. 6):
// - NEX 3–4: "Pessoas comuns sentem algo errado em você: −1 passo em Persuasão com quem não conhece
//   o paranormal." Na mesa, é um lembrete: o mestre sabe com quem se fala.
// - NEX 5–6: "Cada transcendência nova pede Disciplina DT 10; se falhar, você perde d4 PD máximos."
//   O NEX vale depois de subir, como os requisitos (Cap. 5): quem vai do 4 ao 5 já faz o teste.
//   Cada NEX que sobe na ficha deixa uma Disciplina pendente; a ficha rola pelo app.
// - NEX 7 ou mais: "Você recebe +1 passo contra dano mental": como a Mente sã (Intuitivo 1), em
//   Disciplina contra dano mental; os dois somam.
// - Itens amaldiçoados (todo item com maldição): "para receber o benefício, o personagem precisa
//   carregar o item por uma cena inteira e aceitá-lo. A partir daí, a maldição vale [...] Limite:
//   ninguém se liga a mais itens do que seu NEX + 1." Sem a ligação, o item não dá nada: nem ações,
//   nem passivo, nem arma. A cena inteira não é conferida.
import type { FichaOp2, ItemDaFicha } from '../../schemas/ficha-op2.ts';
import { temMenteSa } from './caminho-paranormal.ts';
import type { PericiaOp2 } from './pericias.ts';

export const NEX_DO_LEMBRETE_DA_PERSUASAO = 3;
export const NEX_DA_DISCIPLINA_AO_TRANSCENDER = 5;
export const DT_DA_TRANSCENDENCIA = 10;
/** O d4 de PD máximos que quem falha na Disciplina da transcendência perde. */
export const PERDA_DA_TRANSCENDENCIA = '1d4';
export const NEX_DO_PASSO_CONTRA_DANO_MENTAL = 7;

/** O lembrete do NEX 3+ no teste de Persuasão; nulo nos outros. */
export function lembreteDaPersuasao(
  ficha: Pick<FichaOp2, 'nex'>,
  periciaId: PericiaOp2,
): string | null {
  if (periciaId !== 'persuasao' || ficha.nex < NEX_DO_LEMBRETE_DA_PERSUASAO) return null;
  return 'NEX 3+: −1 passo em Persuasão com quem não conhece o paranormal (o mestre aplica).';
}

/** Quantas Disciplinas a subida do NEX pede: uma por NEX novo a partir do 5. */
export function disciplinasAoTranscender(nexAntes: number, nexDepois: number): number {
  let n = 0;
  for (let nex = nexAntes + 1; nex <= nexDepois; nex++) {
    if (nex >= NEX_DA_DISCIPLINA_AO_TRANSCENDER) n++;
  }
  return n;
}

/** Quem falhou na Disciplina: o d4 sai dos PD máximos (e do PD, se passar do máximo novo). */
export function perderPdAoTranscender(ficha: FichaOp2, d4: number): FichaOp2 {
  const pdMax = Math.max(1, ficha.pdMax - d4);
  return {
    ...ficha,
    pdMax,
    pd: Math.min(ficha.pd, pdMax),
    pdPerdidoNoNex: ficha.pdPerdidoNoNex + (ficha.pdMax - pdMax),
  };
}

type FichaContraDanoMental = Parameters<typeof temMenteSa>[0] & Partial<Pick<FichaOp2, 'nex'>>;

/** Os passos contra dano mental (em Disciplina): Mente sã e a marca do NEX 7, que somam. */
export function passosContraDanoMental(
  ficha: FichaContraDanoMental,
): { passos: number; origem: string }[] {
  return [
    ...(temMenteSa(ficha) ? [{ passos: 1, origem: 'Mente sã' }] : []),
    ...((ficha.nex ?? 0) >= NEX_DO_PASSO_CONTRA_DANO_MENTAL
      ? [{ passos: 1, origem: 'NEX 7' }]
      : []),
  ];
}

/** Tem algum passo contra dano mental (Mente sã ou NEX 7). */
export const temPassoContraDanoMental = (ficha: FichaContraDanoMental): boolean =>
  passosContraDanoMental(ficha).length > 0;

/** O item é amaldiçoado: tem maldição. */
export const itemAmaldicoado = (item: Pick<ItemDaFicha, 'maldicao'>): boolean =>
  item.maldicao !== undefined;

/** O item dá o benefício: não é amaldiçoado, ou quem carrega se ligou a ele. */
export const beneficioDoItem = (item: {
  maldicao?: ItemDaFicha['maldicao'];
  ligado?: boolean | undefined;
}): boolean => !itemAmaldicoado(item) || item.ligado === true;

/** Quantos itens amaldiçoados dá para ligar: NEX + 1. */
export const limiteDeItensLigados = (nex: number): number => nex + 1;

/** Os itens amaldiçoados a que o personagem está ligado. */
export const itensLigados = (itens: readonly Pick<ItemDaFicha, 'maldicao' | 'ligado'>[]): number =>
  itens.filter((i) => itemAmaldicoado(i) && i.ligado === true).length;
