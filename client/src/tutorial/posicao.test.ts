import { describe, expect, it } from 'vitest';
import { posicionarBalao } from './posicao.ts';

const TELA = { largura: 1000, altura: 800 };
const BALAO = { largura: 300, altura: 120 };

describe('posicionarBalao', () => {
  it('embaixo do alvo, centralizado, quando cabe', () => {
    const r = posicionarBalao({ x: 400, y: 50, largura: 100, altura: 40 }, BALAO, TELA);
    expect(r.lado).toBe('baixo');
    expect(r.y).toBe(50 + 40 + 14);
    expect(r.x).toBe(450 - 150);
  });

  it('em cima, quando o alvo está no pé da tela', () => {
    const r = posicionarBalao({ x: 400, y: 740, largura: 100, altura: 40 }, BALAO, TELA);
    expect(r.lado).toBe('cima');
    expect(r.y).toBe(740 - 14 - 120);
  });

  it('ao lado, quando o alvo é alto demais (um painel inteiro)', () => {
    const esquerda = posicionarBalao({ x: 0, y: 60, largura: 280, altura: 720 }, BALAO, TELA);
    expect(esquerda.lado).toBe('direita');
    expect(esquerda.x).toBe(280 + 14);
    const direita = posicionarBalao({ x: 700, y: 60, largura: 300, altura: 720 }, BALAO, TELA);
    expect(direita.lado).toBe('esquerda');
    expect(direita.x).toBe(700 - 14 - 300);
  });

  it('nunca sai da tela', () => {
    const r = posicionarBalao({ x: 980, y: 10, largura: 20, altura: 20 }, BALAO, TELA);
    expect(r.x).toBe(1000 - 300 - 12);
  });

  it('alvo do tamanho da tela inteira: o balão vai no meio, por cima', () => {
    const r = posicionarBalao({ x: 0, y: 0, largura: 1000, altura: 800 }, BALAO, TELA);
    expect(r.lado).toBe('dentro');
    expect(r.x).toBe(350);
    expect(r.y).toBe(340);
  });
});
