import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ImagemDaPista, limitarVista, zoomEm, ZOOM_MAXIMO } from './ImagemDaPista.tsx';

afterEach(cleanup);

function abrir() {
  render(<ImagemDaPista imagem="pista:carta" titulo="Carta" />);
  fireEvent.click(screen.getByRole('button', { name: 'Ampliar imagem da pista Carta' }));
  const visor = screen.getByLabelText(/^Imagem da pista Carta, zoom/);
  vi.spyOn(visor, 'getBoundingClientRect').mockReturnValue({
    left: 0,
    top: 0,
    width: 400,
    height: 300,
    right: 400,
    bottom: 300,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
  const img = visor.querySelector('img');
  if (!img) throw new Error('sem imagem');
  return { visor, img };
}

const zoom = () => screen.getByLabelText(/^Imagem da pista Carta, zoom/).getAttribute('aria-label');

describe('ImagemDaPista: zoom ao ampliar', () => {
  it('limita o zoom e o deslocamento ao visor', () => {
    expect(limitarVista({ zoom: 9, x: 9999, y: -9999 }, 400, 300)).toEqual({
      zoom: ZOOM_MAXIMO,
      x: 800,
      y: -600,
    });
    expect(limitarVista({ zoom: 0.2, x: 50, y: 50 }, 400, 300)).toEqual({ zoom: 1, x: 0, y: 0 });
    // O ponto sob o cursor fica parado.
    expect(zoomEm({ zoom: 1, x: 0, y: 0 }, 2, { x: 100, y: 0 })).toEqual({
      zoom: 2,
      x: -100,
      y: 0,
    });
  });

  it('botões, teclado, roda, duplo clique e arrasto', () => {
    const { visor, img } = abrir();
    expect(zoom()).toBe('Imagem da pista Carta, zoom 100%');
    const menos = screen.getByRole('button', { name: 'Diminuir zoom' });
    const ajustar = screen.getByRole('button', { name: 'Ajustar à tela' });
    expect(menos.hasAttribute('disabled')).toBe(true);
    expect(ajustar.hasAttribute('disabled')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Aumentar zoom' }));
    expect(zoom()).toBe('Imagem da pista Carta, zoom 125%');
    fireEvent.click(menos);
    expect(zoom()).toBe('Imagem da pista Carta, zoom 100%');

    // Teclado: + amplia, - reduz, 0 volta; outra tecla não faz nada.
    fireEvent.keyDown(visor, { key: '+' });
    fireEvent.keyDown(visor, { key: '=' });
    expect(zoom()).toBe('Imagem da pista Carta, zoom 156%');
    fireEvent.keyDown(visor, { key: '-' });
    expect(zoom()).toBe('Imagem da pista Carta, zoom 125%');
    fireEvent.keyDown(visor, { key: 'a' });
    fireEvent.keyDown(visor, { key: '0' });
    expect(zoom()).toBe('Imagem da pista Carta, zoom 100%');

    // Roda: para cima amplia, para baixo reduz.
    fireEvent.wheel(visor, { deltaY: -100, clientX: 200, clientY: 150 });
    expect(zoom()).toBe('Imagem da pista Carta, zoom 125%');
    fireEvent.wheel(visor, { deltaY: 100, clientX: 200, clientY: 150 });
    expect(zoom()).toBe('Imagem da pista Carta, zoom 100%');

    // Sem zoom, arrastar não mexe.
    fireEvent.pointerDown(visor, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(visor, { pointerId: 1, clientX: 150, clientY: 100 });
    expect(img.style.transform).toBe('translate(0px) scale(1)');

    // Duplo clique no centro: 200%; arrastar move a imagem, até a borda.
    fireEvent.doubleClick(visor, { clientX: 200, clientY: 150 });
    expect(zoom()).toBe('Imagem da pista Carta, zoom 200%');
    visor.setPointerCapture = vi.fn();
    fireEvent.pointerDown(visor, { pointerId: 2, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(visor, { pointerId: 3, clientX: 500, clientY: 100 });
    fireEvent.pointerMove(visor, { pointerId: 2, clientX: 150, clientY: 120 });
    expect(img.style.transform).toBe('translate(50px, 20px) scale(2)');
    fireEvent.pointerMove(visor, { pointerId: 2, clientX: 900, clientY: 120 });
    expect(img.style.transform).toBe('translate(200px, 20px) scale(2)');
    fireEvent.pointerUp(visor, { pointerId: 2 });
    fireEvent.pointerMove(visor, { pointerId: 2, clientX: 0, clientY: 0 });
    expect(img.style.transform).toBe('translate(200px, 20px) scale(2)');

    // Duplo clique ampliado volta ao todo; "Ajustar à tela" também.
    fireEvent.doubleClick(visor, { clientX: 10, clientY: 10 });
    expect(zoom()).toBe('Imagem da pista Carta, zoom 100%');
    fireEvent.click(screen.getByRole('button', { name: 'Aumentar zoom' }));
    fireEvent.click(ajustar);
    expect(zoom()).toBe('Imagem da pista Carta, zoom 100%');

    // Ao fechar e abrir de novo, começa sem zoom.
    fireEvent.click(screen.getByRole('button', { name: 'Aumentar zoom' }));
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ampliar imagem da pista Carta' }));
    expect(zoom()).toBe('Imagem da pista Carta, zoom 100%');
  });
});
