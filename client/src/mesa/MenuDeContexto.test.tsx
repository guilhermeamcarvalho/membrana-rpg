import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MenuDeContexto } from './MenuDeContexto.tsx';
import type { ItemDoMenu } from './menuDoPalco.ts';

afterEach(cleanup);

const ITENS: ItemDoMenu[] = [
  { acao: 'centralizar', rotulo: 'Centralizar', icone: 'target' },
  { acao: 'ocultar', rotulo: 'Ocultar dos jogadores', icone: 'eyeoff' },
];

function abrir() {
  const aoEscolher = vi.fn();
  const aoFechar = vi.fn();
  render(
    <div>
      <button type="button">fora</button>
      <MenuDeContexto
        titulo="Zumbi"
        itens={ITENS}
        posicao={{ left: 100, top: 80 }}
        aoEscolher={aoEscolher}
        aoFechar={aoFechar}
      />
    </div>,
  );
  return { aoEscolher, aoFechar, menu: screen.getByRole('menu', { name: 'Zumbi' }) };
}

describe('menu de contexto (issue 244)', () => {
  it('mostra os itens com o primeiro em foco; escolher manda a ação', () => {
    const { aoEscolher } = abrir();
    const itens = screen.getAllByRole('menuitem');
    expect(itens.map((i) => i.textContent)).toEqual(['Centralizar', 'Ocultar dos jogadores']);
    expect(document.activeElement).toBe(itens[0]);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Ocultar dos jogadores' }));
    expect(aoEscolher).toHaveBeenCalledWith('ocultar');
  });

  it('setas andam entre os itens, dando a volta', () => {
    const { menu } = abrir();
    const itens = screen.getAllByRole('menuitem');
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(itens[1]);
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(itens[0]);
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(itens[1]);
  });

  it('Esc e clique fora fecham', () => {
    const { aoFechar, menu } = abrir();
    fireEvent.keyDown(menu, { key: 'Escape' });
    expect(aoFechar).toHaveBeenCalledTimes(1);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'fora' }));
    expect(aoFechar).toHaveBeenCalledTimes(2);
  });
});
