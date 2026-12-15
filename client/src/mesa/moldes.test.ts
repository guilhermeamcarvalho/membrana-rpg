import { describe, expect, it } from 'vitest';
import { moldeDoArrasto, textoDoMolde } from './moldes.ts';

describe('molde pelo arrasto (issue 238)', () => {
  it('o círculo vai do centro ao raio, em quadrados inteiros', () => {
    expect(
      moldeDoArrasto('circulo', { x: 100, y: 100 }, { x: 100 + 2.6 * 50, y: 100 }, 50),
    ).toEqual({ forma: 'circulo', centro: { x: 100, y: 100 }, raio: 3 });
  });

  it('cone e linha apontam para onde o arrasto foi', () => {
    const cone = moldeDoArrasto('cone', { x: 0, y: 0 }, { x: 0, y: 300 }, 50);
    expect(cone).toMatchObject({ forma: 'cone', comprimento: 6 });
    expect(cone && 'direcao' in cone ? cone.direcao : null).toBeCloseTo(Math.PI / 2);
    expect(moldeDoArrasto('linha', { x: 0, y: 0 }, { x: 200, y: 0 }, 50)).toEqual({
      forma: 'linha',
      origem: { x: 0, y: 0 },
      direcao: 0,
      comprimento: 4,
      largura: 1,
    });
  });

  it('um clique parado vira o menor molde; sem grade, nenhum', () => {
    expect(moldeDoArrasto('circulo', { x: 5, y: 5 }, { x: 5, y: 5 }, 50)).toMatchObject({
      raio: 1,
    });
    expect(moldeDoArrasto('circulo', { x: 0, y: 0 }, { x: 50_000, y: 0 }, 50)).toMatchObject({
      raio: 60,
    });
    expect(moldeDoArrasto('cone', { x: 0, y: 0 }, { x: 10, y: 0 }, 0)).toBeNull();
  });

  it('o texto diz o tamanho em quadrados e metros', () => {
    expect(textoDoMolde({ forma: 'circulo', centro: { x: 0, y: 0 }, raio: 3 })).toBe(
      'Círculo · raio 3 (4,5 m)',
    );
    expect(
      textoDoMolde({ forma: 'cone', origem: { x: 0, y: 0 }, direcao: 0, comprimento: 6 }),
    ).toBe('Cone · 6 quadrados (9 m)');
  });
});
