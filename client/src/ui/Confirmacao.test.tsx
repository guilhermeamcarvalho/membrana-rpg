import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useConfirmacao } from './Confirmacao.tsx';

function Tela({ aoExcluir }: { aoExcluir: () => void }) {
  const { confirmar, janela } = useConfirmacao();
  return (
    <>
      <button
        type="button"
        onClick={() => {
          confirmar({
            titulo: 'Excluir a pista?',
            mensagem: 'A carta some.',
            aoConfirmar: aoExcluir,
          });
        }}
      >
        Lixeira
      </button>
      {janela}
    </>
  );
}

describe('useConfirmacao', () => {
  afterEach(cleanup);

  it('só exclui depois de confirmar', () => {
    const aoExcluir = vi.fn();
    render(<Tela aoExcluir={aoExcluir} />);
    fireEvent.click(screen.getByRole('button', { name: 'Lixeira' }));
    expect(screen.getByRole('dialog', { name: 'Excluir a pista?' })).toBeTruthy();
    expect(screen.getByText('Tem certeza? Isso não dá para desfazer.')).toBeTruthy();
    expect(aoExcluir).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    expect(aoExcluir).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('cancelar e Esc fecham sem excluir', () => {
    const aoExcluir = vi.fn();
    render(<Tela aoExcluir={aoExcluir} />);
    fireEvent.click(screen.getByRole('button', { name: 'Lixeira' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Cancelar' })[1] as HTMLElement);
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Lixeira' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(aoExcluir).not.toHaveBeenCalled();
  });
});
