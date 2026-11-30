import { describe, expect, it } from 'vitest';
import { COMANDOS_POR_SEGUNDO, criarBalde, RAJADA_DE_COMANDOS } from './limite.ts';

describe('limite de comandos por conexão', () => {
  it('aceita a rajada inteira e recusa o que passa dela', () => {
    let agora = 0;
    const balde = criarBalde(() => agora);
    for (let i = 0; i < RAJADA_DE_COMANDOS; i++) expect(balde.tirar()).toBe(true);
    expect(balde.tirar()).toBe(false);

    // Depois de um segundo, voltam as fichas de um segundo (sem passar da rajada).
    agora = 1000;
    for (let i = 0; i < COMANDOS_POR_SEGUNDO; i++) expect(balde.tirar()).toBe(true);
    expect(balde.tirar()).toBe(false);
  });

  it('o arrasto do client (20 por segundo) nunca é cortado', () => {
    let agora = 0;
    const balde = criarBalde(() => agora);
    for (let i = 0; i < 20 * 60; i++) {
      agora += 50;
      expect(balde.tirar()).toBe(true);
    }
  });
});
