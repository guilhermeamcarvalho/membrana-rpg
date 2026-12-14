// Onde o balão do tutorial fica em relação ao que ele aponta: embaixo, em cima ou ao lado, sem
// cobrir o alvo e sem sair da tela. Puro, para testar sem layout.
import type { Retangulo } from './alvo.ts';

export interface Tamanho {
  largura: number;
  altura: number;
}

export type LadoDoBalao = 'baixo' | 'cima' | 'direita' | 'esquerda' | 'dentro';

/** Espaço entre o alvo e o balão (onde fica a seta). */
export const DISTANCIA = 14;
/** Folga mínima até a borda da tela. */
const MARGEM = 12;

const limitar = (valor: number, min: number, max: number) => Math.max(min, Math.min(max, valor));

export function posicionarBalao(
  alvo: Retangulo,
  balao: Tamanho,
  tela: Tamanho,
): { x: number; y: number; lado: LadoDoBalao } {
  const centroX = alvo.x + alvo.largura / 2;
  const centroY = alvo.y + alvo.altura / 2;
  const xCentrado = limitar(
    centroX - balao.largura / 2,
    MARGEM,
    tela.largura - balao.largura - MARGEM,
  );
  const yCentrado = limitar(
    centroY - balao.altura / 2,
    MARGEM,
    tela.altura - balao.altura - MARGEM,
  );

  const embaixo = alvo.y + alvo.altura + DISTANCIA;
  if (embaixo + balao.altura + MARGEM <= tela.altura) {
    return { x: xCentrado, y: embaixo, lado: 'baixo' };
  }
  const emCima = alvo.y - DISTANCIA - balao.altura;
  if (emCima >= MARGEM) return { x: xCentrado, y: emCima, lado: 'cima' };

  const aDireita = alvo.x + alvo.largura + DISTANCIA;
  if (aDireita + balao.largura + MARGEM <= tela.largura) {
    return { x: aDireita, y: yCentrado, lado: 'direita' };
  }
  const aEsquerda = alvo.x - DISTANCIA - balao.largura;
  if (aEsquerda >= MARGEM) return { x: aEsquerda, y: yCentrado, lado: 'esquerda' };

  // O alvo ocupa a tela toda (o mapa): o balão fica no meio, por cima dele.
  return {
    x: (tela.largura - balao.largura) / 2,
    y: (tela.altura - balao.altura) / 2,
    lado: 'dentro',
  };
}
