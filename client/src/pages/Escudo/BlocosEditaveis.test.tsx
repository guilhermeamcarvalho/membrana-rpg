import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { BlocoDoEscudo } from '@membrana/shared';
import { BlocosEditaveis } from './BlocosEditaveis.tsx';

afterEach(cleanup);

function montar(blocos: BlocoDoEscudo[]) {
  const aoMudar = vi.fn<(b: BlocoDoEscudo[]) => void>();
  render(
    <BlocosEditaveis
      blocos={blocos}
      rotuloAdicionar="Adicionar regra"
      tituloModal="Nova regra na mão"
      placeholderTitulo=""
      placeholderTexto=""
      vazio="Nenhum bloco de regra extra."
      aoMudar={aoMudar}
    />,
  );
  return aoMudar;
}

const ultimo = (aoMudar: { mock: { calls: BlocoDoEscudo[][][] } }) =>
  aoMudar.mock.calls.at(-1)?.[0];

describe('blocos de texto do Escudo (Regras na mão)', () => {
  it('cria um bloco com título e conteúdo, sem ficha', () => {
    const aoMudar = montar([]);
    expect(screen.getByText('Nenhum bloco de regra extra.')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar regra' }));
    const janela = screen.getByRole('dialog', { name: 'Nova regra na mão' });
    fireEvent.change(within(janela).getByLabelText('Título'), { target: { value: 'Queda' } });
    fireEvent.change(within(janela).getByLabelText('Conteúdo'), {
      target: { value: ' 1d6 a cada 3 m ' },
    });
    fireEvent.click(within(janela).getByRole('button', { name: 'Adicionar regra' }));
    expect(ultimo(aoMudar)).toEqual([
      { id: expect.stringMatching(/^blk_/) as unknown, titulo: 'Queda', texto: '1d6 a cada 3 m' },
    ]);
  });

  it('edita o título e o conteúdo e remove com confirmação', () => {
    const aoMudar = montar([{ id: 'blk_1', titulo: 'Queda', texto: '1d6' }]);
    expect(screen.queryByRole('button', { name: 'Ficha' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Editar Queda' }));
    const janela = screen.getByRole('dialog', { name: 'Editar Queda' });
    fireEvent.change(within(janela).getByLabelText('Título'), { target: { value: 'Queda alta' } });
    fireEvent.click(within(janela).getByRole('button', { name: 'Salvar' }));
    expect(ultimo(aoMudar)).toEqual([{ id: 'blk_1', titulo: 'Queda alta', texto: '1d6' }]);

    fireEvent.click(screen.getByRole('button', { name: 'Remover Queda' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remover' }));
    expect(ultimo(aoMudar)).toEqual([]);
  });
});
