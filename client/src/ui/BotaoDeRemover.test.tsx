import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { BotaoDeRemover, EspacoDoRemover } from './index.ts';

afterEach(cleanup);

describe('BotaoDeRemover', () => {
  it('diz o que apaga, com a dica, e chama ao clicar', () => {
    const aoClicar = vi.fn();
    render(<BotaoDeRemover rotulo="Apagar Porão" dica="Apagar cena" onClick={aoClicar} />);
    const botao = screen.getByRole('button', { name: 'Apagar Porão' });
    expect(botao.getAttribute('title')).toBe('Apagar cena');
    fireEvent.click(botao);
    expect(aoClicar).toHaveBeenCalledOnce();
  });

  it('enquanto apaga, pulsa e ignora cliques; sem dica, a dica é o rótulo', () => {
    const aoClicar = vi.fn();
    render(<BotaoDeRemover rotulo="Apagar Rua" carregando onClick={aoClicar} />);
    const botao = screen.getByRole('button', { name: 'Apagar Rua' });
    expect(botao.className).toBe('btn-remover carregando');
    expect(botao.getAttribute('aria-busy')).toBe('true');
    expect(botao.getAttribute('title')).toBe('Apagar Rua');
    fireEvent.click(botao);
    expect(aoClicar).not.toHaveBeenCalled();
  });

  it('o espaço só guarda o lugar', () => {
    const { container } = render(<EspacoDoRemover />);
    expect(container.querySelector('.btn-remover-espaco')?.getAttribute('aria-hidden')).toBe(
      'true',
    );
    expect(screen.queryByRole('button')).toBeNull();
  });
});
