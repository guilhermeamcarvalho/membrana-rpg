import { describe, expect, it } from 'vitest';
import {
  calcularDano,
  DT_ATAQUE_BLOQUEADO,
  REDUCAO_ESCUDO_BLOQUEAR,
  REDUCAO_ESCUDO_PASSIVA,
} from './combate.ts';

describe('combate e ordem do dano (v1.2, Cap. 4)', () => {
  it('define os valores de Bloquear com escudo', () => {
    expect(REDUCAO_ESCUDO_PASSIVA).toBe(1);
    expect(REDUCAO_ESCUDO_BLOQUEAR).toBe(3);
    expect(DT_ATAQUE_BLOQUEADO).toBe(7);
  });

  it('segue a ordem oficial: soma → metade (piso) → proteção (mín 0) → dobro de fraqueza', () => {
    expect(calcularDano({ base: 6 })).toBe(6);
    expect(calcularDano({ base: 5, bonusArma: 2, bonusDano: 3 })).toBe(10);
    // Metade antes da proteção, arredondado para baixo: floor(7 / 2) = 3; 3 - 1 = 2.
    expect(calcularDano({ base: 5, bonusArma: 2, metade: true, protecao: 1 })).toBe(2);
    // Proteção nunca deixa o dano negativo, mesmo com fraqueza ao elemento.
    expect(calcularDano({ base: 3, protecao: 5, fracoAoElemento: true })).toBe(0);
    // Fraqueza dobra DEPOIS de tirar a proteção: (8 - 3) * 2 = 10.
    expect(calcularDano({ base: 6, bonusArma: 2, protecao: 3, fracoAoElemento: true })).toBe(10);
    // Combinação completa: floor((7 + 2 + 4) / 2) = 6; 6 - 2 = 4; * 2 = 8.
    expect(
      calcularDano({
        base: 7,
        bonusArma: 2,
        bonusDano: 4,
        metade: true,
        protecao: 2,
        fracoAoElemento: true,
      }),
    ).toBe(8);
  });
});
