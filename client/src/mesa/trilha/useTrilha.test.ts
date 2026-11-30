import { describe, expect, it } from 'vitest';
import { segundosTocados, volumeFinal } from './useTrilha.ts';

describe('trilha no navegador', () => {
  it('quem chega no meio começa do ponto certo, dando a volta na música', () => {
    const inicio = '2026-11-30T20:00:00.000Z';
    const agora = Date.parse(inicio) + 75_000;
    expect(segundosTocados(inicio, 60, agora)).toBe(15);
    expect(segundosTocados(inicio, Number.NaN, agora)).toBe(0);
    // Relógio atrasado (iniciada "no futuro"): começa do zero.
    expect(segundosTocados(inicio, 60, Date.parse(inicio) - 5000)).toBe(0);
  });

  it('o volume que sai é o da mesa vezes o de cada um; mudo é zero', () => {
    expect(volumeFinal({ volume: 0.5 }, { volume: 0.5, mudo: false })).toBe(0.25);
    expect(volumeFinal({ volume: 0.8 }, { volume: 1, mudo: true })).toBe(0);
  });
});
