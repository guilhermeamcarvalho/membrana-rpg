// Onde a gaveta arrastável fica: dentro do palco e lembrada neste navegador.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { esquecerPosicao, gravarPosicao, lerPosicao, limitarPosicao } from './posicaoDaGaveta.ts';

const CHAVE = 'membrana:teste-posicao';

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('limitarPosicao', () => {
  const gaveta = { largura: 340, altura: 400 };
  const palco = { largura: 1000, altura: 700 };

  it('deixa como está o que já cabe no palco', () => {
    expect(limitarPosicao({ x: 100, y: 50 }, gaveta, palco)).toEqual({ x: 100, y: 50 });
  });

  it('não deixa a gaveta sair por nenhum lado', () => {
    expect(limitarPosicao({ x: -30, y: -5 }, gaveta, palco)).toEqual({ x: 0, y: 0 });
    expect(limitarPosicao({ x: 900, y: 600 }, gaveta, palco)).toEqual({ x: 660, y: 300 });
  });

  it('gaveta maior que o palco fica encostada no canto de cima e da esquerda', () => {
    expect(limitarPosicao({ x: 50, y: 50 }, { largura: 1200, altura: 900 }, palco)).toEqual({
      x: 0,
      y: 0,
    });
  });

  it('sem o tamanho do palco (ainda não medido), só não deixa negativo', () => {
    expect(limitarPosicao({ x: 80, y: -4 }, gaveta, { largura: 0, altura: 0 })).toEqual({
      x: 80,
      y: 0,
    });
  });
});

describe('a posição guardada', () => {
  it('grava, lê de volta e esquece', () => {
    expect(lerPosicao(CHAVE)).toBeNull();
    gravarPosicao(CHAVE, { x: 120, y: 40 });
    expect(lerPosicao(CHAVE)).toEqual({ x: 120, y: 40 });
    esquecerPosicao(CHAVE);
    expect(lerPosicao(CHAVE)).toBeNull();
  });

  it('ignora o que não é uma posição', () => {
    localStorage.setItem(CHAVE, 'lixo');
    expect(lerPosicao(CHAVE)).toBeNull();
    localStorage.setItem(CHAVE, JSON.stringify({ x: 'a', y: 2 }));
    expect(lerPosicao(CHAVE)).toBeNull();
  });

  it('sem armazenamento (aba anônima), segue sem lembrar e sem quebrar', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    expect(() => {
      gravarPosicao(CHAVE, { x: 1, y: 2 });
      esquecerPosicao(CHAVE);
    }).not.toThrow();
    expect(lerPosicao(CHAVE)).toBeNull();
  });
});
