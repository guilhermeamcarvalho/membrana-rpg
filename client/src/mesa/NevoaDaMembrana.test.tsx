import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { AreaDeNevoa } from '@membrana/shared';
import { NevoaNasAreas } from './NevoaDaMembrana.tsx';

afterEach(cleanup);

const RETANGULO: AreaDeNevoa = {
  id: 'nva_1',
  forma: { tipo: 'retangulo', x: 100, y: 50, largura: 200, altura: 100 },
  nivel: 60,
};
const TRIANGULO: AreaDeNevoa = {
  id: 'nva_2',
  forma: {
    tipo: 'poligono',
    pontos: [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 0, y: 200 },
    ],
  },
  nivel: 100,
};

describe('névoa por área', () => {
  it('usa a mesma névoa da cena, no lugar da área na tela e na densidade dela', () => {
    // Câmera com o mapa deslocado (10, 20) e no dobro do tamanho.
    render(<NevoaNasAreas areas={[RETANGULO]} camera={{ x: 10, y: 20, escala: 2 }} />);
    const area = screen.getByRole('img', { name: 'Névoa densa' });
    const caixa = area.parentElement;
    expect(caixa?.style.left).toBe('210px');
    expect(caixa?.style.top).toBe('120px');
    expect(caixa?.style.width).toBe('400px');
    expect(caixa?.style.height).toBe('200px');
    // O mesmo desenho da névoa da cena: véu e as duas camadas de nuvem.
    expect(area.className).toContain('mesa-nevoa');
    expect(area.style.getPropertyValue('--nevoa')).toBe('0.6');
    expect(area.querySelectorAll('.mesa-nevoa-camada')).toHaveLength(2);
  });

  it('o polígono é recortado no formato dele, dentro da caixa que o contém', () => {
    render(<NevoaNasAreas areas={[TRIANGULO]} camera={{ x: 0, y: 0, escala: 1 }} />);
    const area = screen.getByRole('img', { name: 'Névoa espessa: a Membrana está por um fio' });
    expect(area.style.clipPath).toBe('polygon(0% 0%, 100% 0%, 0% 100%)');
  });

  it('sem áreas, nada é desenhado', () => {
    const { container } = render(<NevoaNasAreas areas={[]} camera={{ x: 0, y: 0, escala: 1 }} />);
    expect(container.innerHTML).toBe('');
  });
});
