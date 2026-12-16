import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { SeletorDeAjuda } from './SeletorDeAjuda.tsx';

afterEach(cleanup);

describe('SeletorDeAjuda', () => {
  it('os passos vêm da perícia de quem ajuda: sem ajuda, +1 (d6–d8) ou +2 (d10–d12)', () => {
    const aoMudar = vi.fn();
    render(<SeletorDeAjuda valor={null} aoMudar={aoMudar} />);
    const seletor = screen.getByLabelText<HTMLSelectElement>('Ajuda');
    expect(seletor.value).toBe('');
    expect([...seletor.options].map((o) => o.text)).toEqual([
      'Sem ajuda',
      'Ajuda +1 passo (quem ajuda tem d6 ou d8)',
      'Ajuda +2 passos (quem ajuda tem d10 ou d12)',
    ]);

    fireEvent.change(seletor, { target: { value: '2' } });
    fireEvent.change(seletor, { target: { value: '1' } });
    fireEvent.change(seletor, { target: { value: '' } });
    expect(aoMudar.mock.calls).toEqual([[2], [1], [null]]);
  });

  it('mostra a ajuda escolhida', () => {
    render(<SeletorDeAjuda valor={2} aoMudar={vi.fn()} />);
    expect(screen.getByLabelText<HTMLSelectElement>('Ajuda').value).toBe('2');
  });
});
