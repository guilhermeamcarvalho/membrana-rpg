import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Paginacao } from './Paginacao.tsx';

afterEach(cleanup);

describe('Paginacao', () => {
  it('some com uma página só', () => {
    render(<Paginacao pagina={{ pagina: 1, paginas: 1 }} aoMudar={vi.fn()} />);
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('mostra os números com saltos, marca a atual e troca de página', () => {
    const aoMudar = vi.fn();
    render(
      <Paginacao pagina={{ pagina: 6, paginas: 12 }} aoMudar={aoMudar} rotulo="Páginas do teste" />,
    );
    const barra = screen.getByRole('navigation', { name: 'Páginas do teste' });
    expect(barra.textContent).toContain('…');
    expect(screen.getByRole('button', { name: 'Página 6' }).getAttribute('aria-current')).toBe(
      'page',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Página 6' }));
    expect(aoMudar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Página 12' }));
    fireEvent.click(screen.getByRole('button', { name: /Anterior/ }));
    fireEvent.click(screen.getByRole('button', { name: /Próxima/ }));
    expect(aoMudar.mock.calls).toEqual([[12], [5], [7]]);
  });

  it('desliga tudo enquanto carrega, e as setas nas pontas', () => {
    const { rerender } = render(<Paginacao pagina={{ pagina: 1, paginas: 3 }} aoMudar={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Anterior/ }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: /Próxima/ }).hasAttribute('disabled')).toBe(false);
    rerender(<Paginacao pagina={{ pagina: 2, paginas: 3 }} aoMudar={vi.fn()} carregando />);
    expect(screen.getByRole('button', { name: 'Página 3' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: /Próxima/ }).hasAttribute('disabled')).toBe(true);
  });

  it('compacta marca a barra e mantém o nome das setas para o leitor de tela', () => {
    const aoMudar = vi.fn();
    render(
      <Paginacao pagina={{ pagina: 3, paginas: 5 }} aoMudar={aoMudar} rotulo="Páginas" compacta />,
    );
    expect(screen.getByRole('navigation', { name: 'Páginas' }).classList.contains('compacta')).toBe(
      true,
    );
    expect(screen.getByText('3 de 5')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Próxima/ }));
    expect(aoMudar).toHaveBeenCalledWith(4);
  });
});
