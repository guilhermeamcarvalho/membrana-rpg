import { describe, expect, it } from 'vitest';
import type { TokenNaMesa } from '@membrana/shared';
import { DIAGONAL_DO_MARCADOR } from './camadas/MarcadorDePoi.tsx';
import { marcadorDoPoi } from './poiDoNpc.ts';

const zelador = { id: 'tok_z', x: 300, y: 200, tamanho: 1 } as TokenNaMesa;
// Raio de 22 (meia célula de 50 menos a fresta): o canto, a 45°, fica a 0,7 do raio.
const RAIO = 22;
const doNpc = { x: 0, y: 0, tokenId: 'tok_z' };

describe('o marcador do ponto de interesse no mapa', () => {
  it('o ponto solto fica onde o mestre pôs, proporcional à célula do mapa e ao zoom', () => {
    const solto = (zoom: number, celula = 50) =>
      marcadorDoPoi({ x: 10, y: 20 }, [zelador], {}, celula, zoom);
    expect(solto(1)).toMatchObject({ x: 10, y: 20 });
    // Na tela, o losango mede 0,7 célula, no zoom que for.
    const naTela = (zoom: number, celula = 50) =>
      (solto(zoom, celula)?.escala ?? 0) * DIAGONAL_DO_MARCADOR;
    expect(naTela(1)).toBeCloseTo(0.7 * 50);
    expect(naTela(2)).toBeCloseTo(2 * 0.7 * 50);
    expect(naTela(1, 100)).toBeCloseTo(0.7 * 100);
    // Bem afastado, o mesmo mínimo do selo do NPC.
    expect(naTela(0.1)).toBeCloseTo(18);
  });

  it('o ponto do NPC fica no canto de cima, à direita, do token', () => {
    const marcador = marcadorDoPoi(doNpc, [zelador], {}, 50, 1);
    expect(marcador?.x).toBeCloseTo(300 + RAIO * Math.SQRT1_2);
    expect(marcador?.y).toBeCloseTo(200 - RAIO * Math.SQRT1_2);
  });

  it('acompanha o token no meio do arrasto', () => {
    const arrastando = { tok_z: { x: 500, y: 500 } };
    expect(marcadorDoPoi(doNpc, [zelador], arrastando, 50, 1)?.x).toBeCloseTo(
      500 + RAIO * Math.SQRT1_2,
    );
  });

  it('cresce e encolhe com o zoom, proporcional ao token', () => {
    // Na tela, o losango mede 1,6 raio do token, no zoom que for.
    const naTela = (zoom: number) =>
      (marcadorDoPoi(doNpc, [zelador], {}, 50, zoom)?.escala ?? 0) * DIAGONAL_DO_MARCADOR;
    expect(naTela(1)).toBeCloseTo(1.6 * RAIO);
    expect(naTela(2)).toBeCloseTo(2 * 1.6 * RAIO);
    // Token maior, selo maior.
    const grande = { ...zelador, tamanho: 2 };
    const raioGrande = 47;
    expect(
      (marcadorDoPoi(doNpc, [grande], {}, 50, 1)?.escala ?? 0) * DIAGONAL_DO_MARCADOR,
    ).toBeCloseTo(1.6 * raioGrande);
  });

  it('com o zoom muito afastado, não some: fica com um mínimo para dar o clique', () => {
    const naTela =
      (marcadorDoPoi(doNpc, [zelador], {}, 50, 0.1)?.escala ?? 0) * DIAGONAL_DO_MARCADOR;
    expect(naTela).toBeCloseTo(18);
  });

  it('sem o token na vista, o ponto do NPC não aparece', () => {
    expect(marcadorDoPoi({ x: 0, y: 0, tokenId: 'tok_sumiu' }, [zelador], {}, 50, 1)).toBeNull();
  });
});
