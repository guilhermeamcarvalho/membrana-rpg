import { describe, expect, it } from 'vitest';
import { cenasEmArvore, nomeDoArquivo } from './cenas.ts';

const cena = (id: string, paiId: string | null = null) => ({ id, nome: id, paiId });

describe('cenasEmArvore', () => {
  it('põe o pai antes dos filhos, com o nível de cada um', () => {
    const arvore = cenasEmArvore([
      cena('necroterio', 'hospital'),
      cena('rua'),
      cena('hospital', 'rua'),
      cena('porao'),
    ]);
    expect(arvore.map(({ cena: c, nivel }) => `${c.id}:${String(nivel)}`)).toEqual([
      'rua:0',
      'hospital:1',
      'necroterio:2',
      'porao:0',
    ]);
  });

  it('cena com pai fora da lista vai para a raiz; ciclo não some', () => {
    const arvore = cenasEmArvore([cena('a', 'sumiu'), cena('b', 'c'), cena('c', 'b')]);
    expect(arvore.map(({ cena: c }) => c.id).sort()).toEqual(['a', 'b', 'c']);
    expect(arvore.find(({ cena: c }) => c.id === 'a')?.nivel).toBe(0);
  });
});

describe('nomeDoArquivo', () => {
  it('tira a extensão e corta em 60 caracteres', () => {
    expect(nomeDoArquivo('porao-da-radio.jpg')).toBe('porao-da-radio');
    expect(nomeDoArquivo(`${'x'.repeat(70)}.png`)).toHaveLength(60);
  });
});
