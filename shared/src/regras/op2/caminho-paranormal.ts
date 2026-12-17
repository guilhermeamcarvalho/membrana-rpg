// Caminhos paranormais (Cap. 5, "Caminhos paranormais"): abertos a qualquer perfil. Cada passo custa
// uma escolha de Transcender e exige NEX: 1º passo NEX 2, 2º NEX 4, 3º NEX 6. Um caminho só, junto
// com o de perfil. O que entra nas regras do app:
// - Conduíte: Ampliar ritual (+2 PD, o número de alvos dobra) e Acelerar ritual (+3 PD, conjura
//   como ação menor, uma vez por rodada). Anular ritual fica como lembrete.
// - Flagelador: Poder do flagelo (paga o custo dos rituais com PV, 2 PV por PD). Abraçar a dor e
//   Absorver agonia ficam como lembrete.
// - Graduado: Rituais eficientes (+1 passo no teste do ritual). Saber ampliado e Grimório, lembrete.
// - Intuitivo: Mente sã (+1 passo em Disciplina contra efeitos paranormais e dano mental),
//   Presença poderosa (+d4 no teste do ritual) e Inabalável (dano mental e de rituais cai 2).
// - Lâmina paranormal: Lâmina maldita (Amaldiçoar arma custa 1 PD a menos). O ataque com Emoção +
//   Ocultismo, Gladiador paranormal e Conjuração marcial ficam como lembrete.
// O interlúdio, a escolha de Transcender e o aprender dos rituais não são conferidos.
import type { FichaOp2 } from '../../schemas/ficha-op2.ts';
import {
  CAMINHOS_PARANORMAIS_OP2,
  type CaminhoParanormal,
  type CaminhoParanormalId,
} from './evolucao.ts';
import type { ExtraDeTeste } from './teste.ts';

export type PassoParanormal = 1 | 2 | 3;

/** O NEX que cada passo exige (Cap. 5). */
export const NEX_DO_PASSO: Record<PassoParanormal, number> = { 1: 2, 2: 4, 3: 6 };

/** Quantos passos o NEX alcança: NEX 2 dá 1, NEX 4 dá 2, NEX 6 dá 3. */
export function passosPeloNex(nex: number): number {
  return ([3, 2, 1] as const).find((p) => nex >= NEX_DO_PASSO[p]) ?? 0;
}

/** Conduíte, Ampliar ritual: +2 PD, e o número de alvos dobra. */
export const CUSTO_DO_AMPLIAR_RITUAL = 2;
/** Conduíte, Acelerar ritual: +3 PD, e o ritual sai como ação menor. */
export const CUSTO_DO_ACELERAR_RITUAL = 3;
/** Flagelador, Poder do flagelo: 2 PV por PD. */
export const PV_POR_PD_DO_FLAGELO = 2;
/** Intuitivo, Inabalável: o dano mental e o de rituais caem 2. */
export const REDUCAO_DO_INABALAVEL = 2;
/** Lâmina paranormal, Lâmina maldita: o ritual que fica mais barato. */
export const RITUAL_DA_LAMINA_MALDITA = 'amaldicoar-arma';

type FichaDoCaminho = Partial<Pick<FichaOp2, 'caminhoParanormal' | 'passosParanormais'>>;

/** O caminho paranormal da ficha, com os dados do livro; nulo sem caminho. */
export function caminhoParanormalDa(ficha: FichaDoCaminho): CaminhoParanormal | null {
  if (!ficha.caminhoParanormal) return null;
  return CAMINHOS_PARANORMAIS_OP2.find((c) => c.id === ficha.caminhoParanormal) ?? null;
}

/** As habilidades dos passos que a ficha já deu, em ordem. */
export function passosDoCaminhoParanormal(ficha: FichaDoCaminho) {
  const caminho = caminhoParanormalDa(ficha);
  if (!caminho) return [];
  return caminho.passos.filter((p) => p.passo <= (ficha.passosParanormais ?? 0));
}

/** A ficha tem o passo do caminho (o caminho certo, e chegou a ele). */
export function temPassoParanormal(
  ficha: FichaDoCaminho,
  caminho: CaminhoParanormalId,
  passo: PassoParanormal,
): boolean {
  return ficha.caminhoParanormal === caminho && (ficha.passosParanormais ?? 0) >= passo;
}

/** Mente sã (Intuitivo 1): +1 passo em Disciplina contra efeitos paranormais e dano mental. */
export const temMenteSa = (ficha: FichaDoCaminho): boolean =>
  temPassoParanormal(ficha, 'intuitivo', 1);

/** Inabalável (Intuitivo 3): o dano mental e o de rituais e poderes paranormais caem 2. */
export const temInabalavel = (ficha: FichaDoCaminho): boolean =>
  temPassoParanormal(ficha, 'intuitivo', 3);

/** O dano que sobra para quem é Inabalável: cai 2, sem ficar negativo. */
export function danoDoInabalavel(dano: number, inabalavel: boolean): number {
  return inabalavel ? Math.max(0, dano - REDUCAO_DO_INABALAVEL) : dano;
}

/** O que o caminho dá ao teste do ritual: Rituais eficientes (+1 passo) e Presença poderosa (+d4). */
export function bonusDoCaminhoNoRitual(ficha: FichaDoCaminho): {
  passos: { passos: number; origem: string }[];
  extras: ExtraDeTeste[];
} {
  return {
    passos: temPassoParanormal(ficha, 'graduado', 3)
      ? [{ passos: 1, origem: 'Rituais eficientes' }]
      : [],
    extras: temPassoParanormal(ficha, 'intuitivo', 2)
      ? [{ tipo: 'd4', origem: 'Presença poderosa' }]
      : [],
  };
}

/**
 * Os passos que só a mesa lembra (o app não aplica): aparecem na ficha e na janela de rituais.
 * Os outros entram nas regras.
 */
export const PASSOS_DE_LEMBRETE: ReadonlySet<string> = new Set([
  'conduite:3',
  'flagelador:2',
  'flagelador:3',
  'graduado:1',
  'graduado:2',
  'lamina-paranormal:2',
  'lamina-paranormal:3',
]);

export const ehLembrete = (caminho: CaminhoParanormalId, passo: PassoParanormal): boolean =>
  PASSOS_DE_LEMBRETE.has(`${caminho}:${String(passo)}`);
