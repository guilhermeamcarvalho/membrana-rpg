import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { TransicaoDeCena } from './TransicaoDeCena.tsx';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('TransicaoDeCena (issue 231)', () => {
  it('não exibe cartão na abertura inicial, mostra trilha pai + cena ao trocar e some depois', () => {
    vi.useFakeTimers();
    const { rerender } = render(
      <TransicaoDeCena mapa={{ id: 'm1', nome: 'Entrada', paiNome: null }} ativa={true} />,
    );
    expect(screen.queryByRole('status')).toBeNull();

    rerender(
      <TransicaoDeCena
        mapa={{ id: 'm2', nome: 'Subsolo — Ala B', paiNome: 'Hospital' }}
        ativa={true}
      />,
    );
    const status = screen.getByRole('status');
    expect(status.textContent).toContain('HOSPITAL');
    expect(status.textContent).toContain('Subsolo — Ala B');

    act(() => {
      vi.advanceTimersByTime(1300);
    });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('respeita quando a transição está desativada pela preferência', () => {
    const { rerender } = render(
      <TransicaoDeCena mapa={{ id: 'm1', nome: 'Rua', paiNome: null }} ativa={false} />,
    );
    rerender(<TransicaoDeCena mapa={{ id: 'm2', nome: 'Porão', paiNome: 'Casa' }} ativa={false} />);
    expect(screen.queryByRole('status')).toBeNull();
  });
});
