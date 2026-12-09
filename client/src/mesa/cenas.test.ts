import { describe, expect, it } from 'vitest';
import {
  caminhoDaCena,
  cenasEmArvore,
  descendentesDe,
  nomeDoArquivo,
  semRecolhidas,
  subcenasDe,
} from './cenas.ts';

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

const CASO = [
  cena('rua'),
  cena('hospital', 'rua'),
  cena('necroterio', 'hospital'),
  cena('ala-b', 'hospital'),
  cena('porao'),
];

describe('caminhoDaCena', () => {
  it('vai da raiz até a cena', () => {
    expect(caminhoDaCena(CASO, 'necroterio').map((c) => c.id)).toEqual([
      'rua',
      'hospital',
      'necroterio',
    ]);
    expect(caminhoDaCena(CASO, 'porao').map((c) => c.id)).toEqual(['porao']);
  });

  it('cena fora da lista: vazio; ciclo: para no repetido', () => {
    expect(caminhoDaCena(CASO, 'sumiu')).toEqual([]);
    expect(caminhoDaCena([cena('b', 'c'), cena('c', 'b')], 'b').map((c) => c.id)).toEqual([
      'c',
      'b',
    ]);
  });
});

describe('subcenasDe e descendentesDe', () => {
  it('subcenas: só o nível de baixo', () => {
    expect(subcenasDe(CASO, 'rua').map((c) => c.id)).toEqual(['hospital']);
    expect(subcenasDe(CASO, 'hospital').map((c) => c.id)).toEqual(['necroterio', 'ala-b']);
  });

  it('descendentes: todos os níveis, sem a própria cena, mesmo num ciclo', () => {
    expect([...descendentesDe(CASO, 'rua')].sort()).toEqual(['ala-b', 'hospital', 'necroterio']);
    expect([...descendentesDe([cena('b', 'c'), cena('c', 'b')], 'b')]).toEqual(['c']);
  });
});

describe('semRecolhidas', () => {
  it('esconde o que está dentro da cena recolhida, em qualquer nível', () => {
    const arvore = cenasEmArvore(CASO);
    expect(semRecolhidas(arvore, new Set(['rua'])).map(({ cena: c }) => c.id)).toEqual([
      'rua',
      'porao',
    ]);
    expect(semRecolhidas(arvore, new Set(['hospital'])).map(({ cena: c }) => c.id)).toEqual([
      'rua',
      'hospital',
      'porao',
    ]);
  });
});
