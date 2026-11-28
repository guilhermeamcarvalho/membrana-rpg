import { describe, expect, it } from 'vitest';
import { xpParaProximoNivel } from './condicoes.ts';
import { fichaDoDavi } from './exemplos.ts';
import { estaSobrecarregado, imobilizadoPorCarga } from './ficha.ts';

describe('condições, XP e sobrecarga (OP2)', () => {
  it('xpParaProximoNivel calcula 30 × nível atual (mínimo 30)', () => {
    expect(xpParaProximoNivel(0)).toBe(30);
    expect(xpParaProximoNivel(1)).toBe(30);
    expect(xpParaProximoNivel(4)).toBe(120);
  });

  it('estaSobrecarregado e imobilizadoPorCarga verificam limite e dobro de espaços', () => {
    // Davi tem Físico d8 → 5 + 8 = 13 espaços (dobro = 26).
    const base = fichaDoDavi();
    expect(estaSobrecarregado({ ...base, itens: [] })).toBe(false);
    expect(imobilizadoPorCarga({ ...base, itens: [] })).toBe(false);

    const pesado = [{ id: 'a', nome: 'Caixa', descricao: '', espacos: 14 }];
    expect(estaSobrecarregado({ ...base, itens: pesado })).toBe(true);
    expect(imobilizadoPorCarga({ ...base, itens: pesado })).toBe(false);

    const extremo = [{ id: 'b', nome: 'Cofre', descricao: '', espacos: 27 }];
    expect(estaSobrecarregado({ ...base, itens: extremo })).toBe(true);
    expect(imobilizadoPorCarga({ ...base, itens: extremo })).toBe(true);
  });
});
