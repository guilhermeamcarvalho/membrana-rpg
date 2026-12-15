import { describe, expect, it } from 'vitest';
import type { MoldeDeArea } from '../schemas/mesa.ts';
import { ANGULO_DO_CONE, alvosNaArea } from './area.ts';

const CELULA = 50;
/** Um token no centro da casa (cx, cy) da grade, com o tamanho em casas. */
const token = (id: string, cx: number, cy: number, tamanho = 1) => ({
  id,
  x: (cx + 0.5) * CELULA,
  y: (cy + 0.5) * CELULA,
  tamanho,
});
const centro = { x: 10.5 * CELULA, y: 10.5 * CELULA };
const ids = (molde: MoldeDeArea, tokens: ReturnType<typeof token>[]) =>
  alvosNaArea(molde, tokens, CELULA).sort();

describe('alvos de um molde de área (issue 238)', () => {
  it('círculo: pega quem está dentro do raio, não o vizinho de fora', () => {
    const molde: MoldeDeArea = { forma: 'circulo', centro, raio: 3 };
    const tokens = [
      token('meio', 10, 10),
      token('borda', 13, 10), // centro a 3 casas: dentro
      token('fora', 14, 10), // centro a 4 casas: o corpo começa a 3,5, fora
      token('diagonal', 12, 12), // ≈2,83 casas
      token('longe-diagonal', 13, 13), // ≈4,24 casas
    ];
    expect(ids(molde, tokens)).toEqual(['borda', 'diagonal', 'meio']);
  });

  it('círculo: token grande entra se o corpo dele invade a área; o miúdo precisa estar dentro', () => {
    const molde: MoldeDeArea = { forma: 'circulo', centro, raio: 3 };
    // Tamanho 4: raio do corpo 2 casas; centro a 4,5 casas, a borda dele chega a 2,5 da área.
    const grande = { id: 'grande', x: centro.x + 4.5 * CELULA, y: centro.y, tamanho: 4 };
    // Tamanho 0,25: raio do corpo 1/8 de casa; centro a 3,2 casas, fora.
    const miudo = { id: 'miudo', x: centro.x + 3.2 * CELULA, y: centro.y, tamanho: 0.25 };
    const gigante = { id: 'gigante', x: centro.x + 7.5 * CELULA, y: centro.y, tamanho: 10 };
    expect(alvosNaArea(molde, [grande, miudo, gigante], CELULA).sort()).toEqual([
      'gigante',
      'grande',
    ]);
  });

  it('cone: pega quem está à frente, dentro do ângulo e do comprimento', () => {
    expect(ANGULO_DO_CONE).toBe(Math.PI / 2);
    // Origem na borda da casa (10,10), apontando para a direita (ângulo 0).
    const origem = { x: 11 * CELULA, y: 10.5 * CELULA };
    const molde: MoldeDeArea = { forma: 'cone', origem, direcao: 0, comprimento: 6 };
    const tokens = [
      token('frente', 13, 10),
      token('fim', 16, 10), // centro a 5,5 casas da origem
      token('alem', 18, 10), // 7,5 casas
      token('lado-dentro', 14, 12), // 3,5 à frente, 2 de lado: dentro dos 45°
      token('lado-fora', 12, 14), // 1,5 à frente, 4 de lado: fora do ângulo
      token('atras', 8, 10),
    ];
    expect(ids(molde, tokens)).toEqual(['fim', 'frente', 'lado-dentro']);
  });

  it('cone: a direção gira o molde', () => {
    const origem = { x: 10.5 * CELULA, y: 11 * CELULA };
    const paraBaixo: MoldeDeArea = { forma: 'cone', origem, direcao: Math.PI / 2, comprimento: 6 };
    expect(ids(paraBaixo, [token('baixo', 10, 13), token('direita', 14, 10)])).toEqual(['baixo']);
  });

  it('linha: pega quem a faixa cruza, na largura e no comprimento', () => {
    const origem = { x: 11 * CELULA, y: 10.5 * CELULA };
    const molde: MoldeDeArea = { forma: 'linha', origem, direcao: 0, comprimento: 8, largura: 1 };
    const tokens = [
      token('na-faixa', 14, 10),
      token('ponta', 18, 10), // centro a 7,5 casas: dentro
      token('depois', 20, 10), // 9,5: fora
      token('ao-lado', 14, 11), // 1 casa para o lado: o corpo só encosta na faixa
      token('atras', 9, 10),
    ];
    expect(ids(molde, tokens)).toEqual(['na-faixa', 'ponta']);
  });

  it('linha na diagonal acompanha a direção', () => {
    const origem = { x: 10.5 * CELULA, y: 10.5 * CELULA };
    const molde: MoldeDeArea = {
      forma: 'linha',
      origem,
      direcao: Math.PI / 4,
      comprimento: 6,
      largura: 1,
    };
    expect(ids(molde, [token('diag', 13, 13), token('reto', 14, 10)])).toEqual(['diag']);
  });

  it('sem grade não há casas para medir: ninguém', () => {
    const molde: MoldeDeArea = { forma: 'circulo', centro, raio: 3 };
    expect(alvosNaArea(molde, [token('meio', 10, 10)], 0)).toEqual([]);
  });
});
