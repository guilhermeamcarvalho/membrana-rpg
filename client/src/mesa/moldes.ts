// Os moldes de área no palco (issue 238): o arrasto vira o molde (círculo: do centro ao raio; cone e
// linha: da origem para onde aponta), em quadrados inteiros, e o texto que vai junto dele.
import { MAXIMO_DO_MOLDE, type MoldeDeArea } from '@membrana/shared';
import type { Ponto } from './camera.ts';
import { METROS_POR_QUADRADO } from './medicao.ts';

export type FormaDoMolde = MoldeDeArea['forma'];

export const NOMES_DAS_FORMAS: Record<FormaDoMolde, string> = {
  circulo: 'Círculo',
  cone: 'Cone',
  linha: 'Linha',
};

/** A largura da linha, em quadrados: a de um corredor de tiro (o livro não traz linha). */
export const LARGURA_DA_LINHA = 1;

/**
 * O molde que o arrasto desenha, em quadrados inteiros (no mínimo 1, no máximo o do servidor). Nulo
 * sem grade. Um arrasto parado vira o menor molde, apontando para a direita.
 */
export function moldeDoArrasto(
  forma: FormaDoMolde,
  origem: Ponto,
  destino: Ponto,
  celula: number,
): MoldeDeArea | null {
  if (celula <= 0) return null;
  const dx = destino.x - origem.x;
  const dy = destino.y - origem.y;
  const tamanho = Math.min(MAXIMO_DO_MOLDE, Math.max(1, Math.round(Math.hypot(dx, dy) / celula)));
  if (forma === 'circulo') return { forma, centro: origem, raio: tamanho };
  const direcao = dx === 0 && dy === 0 ? 0 : Math.atan2(dy, dx);
  if (forma === 'cone') return { forma, origem, direcao, comprimento: tamanho };
  return { forma, origem, direcao, comprimento: tamanho, largura: LARGURA_DA_LINHA };
}

function numero(valor: number): string {
  const arredondado = Math.round(valor * 10) / 10;
  return Number.isInteger(arredondado)
    ? String(arredondado)
    : arredondado.toFixed(1).replace('.', ',');
}

/** "Círculo · raio 3 (4,5 m)", "Cone · 6 quadrados (9 m)". */
export function textoDoMolde(molde: MoldeDeArea): string {
  const tamanho = molde.forma === 'circulo' ? molde.raio : molde.comprimento;
  const metros = `${numero(tamanho * METROS_POR_QUADRADO)} m`;
  if (molde.forma === 'circulo') return `Círculo · raio ${numero(tamanho)} (${metros})`;
  const unidade = tamanho === 1 ? 'quadrado' : 'quadrados';
  return `${NOMES_DAS_FORMAS[molde.forma]} · ${numero(tamanho)} ${unidade} (${metros})`;
}

/**
 * Onde fica a etiqueta do molde, em pixels: na borda de cima do círculo e na ponta do cone e da
 * linha. Longe do centro e da origem, onde costuma haver um token que a cobriria.
 */
export function ancoraDoMolde(molde: MoldeDeArea, celula: number): Ponto {
  if (molde.forma === 'circulo') {
    return { x: molde.centro.x, y: molde.centro.y - molde.raio * celula };
  }
  const tamanho = molde.comprimento * celula;
  return {
    x: molde.origem.x + Math.cos(molde.direcao) * tamanho,
    y: molde.origem.y + Math.sin(molde.direcao) * tamanho,
  };
}
