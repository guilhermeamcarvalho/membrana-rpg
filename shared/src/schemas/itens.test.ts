import { describe, expect, it } from 'vitest';
import { esquemaItemDoMestre, lerDadoDoItem, textoDosDadosDoItem } from './itens.ts';

describe('dados vinculados ao item', () => {
  it('aceita expressão de dados e RA/RB com bônus, já na forma limpa', () => {
    expect(lerDadoDoItem(' d8 ')).toBe('d8');
    expect(lerDadoDoItem('2D6 + 1')).toBe('2d6+1');
    expect(lerDadoDoItem('ra + 2')).toBe('RA+2');
    expect(lerDadoDoItem('RB')).toBe('RB');
    expect(lerDadoDoItem('RA+0')).toBe('RA');
    expect(() => lerDadoDoItem('espada')).toThrow(/Use um dado/);
  });

  it('o item guarda até 4 dados, cada um com para que serve', () => {
    const lido = esquemaItemDoMestre.safeParse({
      nome: 'Facão',
      dados: [
        { rotulo: 'Teste', expressao: 'd8' },
        { rotulo: 'Dano', expressao: 'ra+2' },
      ],
    });
    expect(lido.success && lido.data.dados).toEqual([
      { rotulo: 'Teste', expressao: 'd8' },
      { rotulo: 'Dano', expressao: 'RA+2' },
    ]);
    expect(lido.success && textoDosDadosDoItem(lido.data.dados)).toBe('Teste: d8 · Dano: RA+2');

    const ruim = esquemaItemDoMestre.safeParse({
      nome: 'Facão',
      dados: [{ rotulo: '', expressao: 'xyz' }],
    });
    expect(ruim.success).toBe(false);
    expect(ruim.error?.issues.map((i) => i.message)).toEqual([
      'Diga para que serve o dado (Teste, Dano...).',
      'Use um dado (d8, 2d6+1) ou a rolagem alta ou baixa com bônus (RA+2, RB).',
    ]);

    const demais = esquemaItemDoMestre.safeParse({
      nome: 'Facão',
      dados: Array.from({ length: 5 }, () => ({ rotulo: 'Dano', expressao: 'd6' })),
    });
    expect(demais.error?.issues[0]?.message).toBe('No máximo 4 dados por item.');
  });
});
