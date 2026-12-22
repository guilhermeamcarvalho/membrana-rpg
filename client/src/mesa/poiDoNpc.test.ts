import { describe, expect, it } from 'vitest';
import type { TokenNaMesa } from '@membrana/shared';
import { posicaoDoPoi } from './poiDoNpc.ts';

const zelador = { id: 'tok_z', x: 300, y: 200, tamanho: 1 } as TokenNaMesa;

describe('onde fica o ponto de interesse no mapa', () => {
  it('o ponto solto fica onde o mestre pôs', () => {
    expect(posicaoDoPoi({ x: 10, y: 20 }, [zelador], {}, 50)).toEqual({ x: 10, y: 20 });
  });

  it('o ponto do NPC fica no canto de cima, à direita, do token', () => {
    // Raio de 22 (meia célula menos a fresta): o canto, a 45°, fica a 0,7 do raio.
    const { x, y } = posicaoDoPoi({ x: 0, y: 0, tokenId: 'tok_z' }, [zelador], {}, 50) ?? {
      x: 0,
      y: 0,
    };
    expect(x).toBeCloseTo(300 + 22 * Math.SQRT1_2);
    expect(y).toBeCloseTo(200 - 22 * Math.SQRT1_2);
  });

  it('acompanha o token no meio do arrasto', () => {
    const arrastando = { tok_z: { x: 500, y: 500 } };
    const ponto = posicaoDoPoi({ x: 0, y: 0, tokenId: 'tok_z' }, [zelador], arrastando, 50);
    expect(ponto?.x).toBeCloseTo(500 + 22 * Math.SQRT1_2);
  });

  it('sem o token na vista, o ponto do NPC não aparece', () => {
    expect(posicaoDoPoi({ x: 0, y: 0, tokenId: 'tok_sumiu' }, [zelador], {}, 50)).toBeNull();
  });
});
