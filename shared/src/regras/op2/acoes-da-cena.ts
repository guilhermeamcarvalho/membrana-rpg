// Recapitular e Compartilhar (livro v1.1, p. 25, "Ações de investigação"; resumo na p. 4):
// Intuição (ou Pesquisa) DT 10, uma vez por cena com sucesso.
import type { FichaOp2 } from '../../schemas/ficha-op2.ts';
import { faces } from '../dados.ts';
import { dadoEfetivo } from './passos.ts';
import { atributoDaPericia, type PericiaOp2 } from './pericias.ts';

/** Recapitular: o personagem faz Intuição. */
export const PERICIA_DO_RECAPITULAR = 'intuicao' satisfies PericiaOp2;

/** Compartilhar: o aliado faz Pesquisa ou Intuição ("use a melhor dele"). */
export const PERICIAS_DO_COMPARTILHAR = ['pesquisa', 'intuicao'] as const satisfies PericiaOp2[];

/** O que o teste rende em média: atributo e perícia somados, cada dado com (faces + 1) / 2. */
function mediaDoTeste(ficha: FichaOp2, periciaId: PericiaOp2): number {
  const dados = [dadoEfetivo(ficha, atributoDaPericia(periciaId)), dadoEfetivo(ficha, periciaId)];
  return dados.reduce((soma, dado) => soma + (faces(dado) + 1) / 2, 0);
}

/**
 * A perícia do aliado no Compartilhar: a de melhor média (contando os passos da cena). No empate,
 * Pesquisa, a primeira que o livro cita.
 */
export function periciaDoCompartilhar(ficha: FichaOp2): (typeof PERICIAS_DO_COMPARTILHAR)[number] {
  const [pesquisa, intuicao] = PERICIAS_DO_COMPARTILHAR;
  return mediaDoTeste(ficha, intuicao) > mediaDoTeste(ficha, pesquisa) ? intuicao : pesquisa;
}
