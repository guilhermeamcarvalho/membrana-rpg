import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { BlocoDoEscudo, FichaDeAmeaca } from '@membrana/shared';
import { BlocosEditaveis } from './BlocosEditaveis.tsx';

afterEach(cleanup);

const FICHA: FichaDeAmeaca = {
  fisico: 'd8',
  mente: 'd4',
  emocao: 'd6',
  acrobacia: 'd6',
  luta: 'd6',
  pontaria: 'd6',
  pvMax: 8,
  pdMax: 0,
};

function abrirFichaDoZumbi(ficha: FichaDeAmeaca = FICHA) {
  const aoMudar = vi.fn<(b: BlocoDoEscudo[]) => void>();
  render(
    <BlocosEditaveis
      blocos={[{ id: 'blk_1', titulo: 'Zumbi', texto: '', ficha }]}
      rotuloAdicionar="Adicionar ameaça"
      tituloModal="Nova ameaça"
      placeholderTitulo=""
      placeholderTexto=""
      vazio=""
      comFicha
      aoMudar={aoMudar}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Ficha' }));
  return { aoMudar, janela: screen.getByRole('dialog') };
}

/** Os golpes da ficha que o editor mandou salvar. */
const golpesSalvos = (aoMudar: { mock: { calls: BlocoDoEscudo[][][] } }) =>
  aoMudar.mock.calls.at(-1)?.[0]?.[0]?.ficha?.golpes;

describe('golpes da ameaça no Escudo (issue 236)', () => {
  it('adiciona um golpe com nome, dano, bônus e alcance, e salva na ficha', () => {
    const { aoMudar, janela } = abrirFichaDoZumbi();
    fireEvent.click(within(janela).getByRole('button', { name: 'Adicionar golpe' }));
    fireEvent.change(within(janela).getByLabelText('Nome do golpe 1'), {
      target: { value: 'Garras' },
    });
    fireEvent.change(within(janela).getByLabelText('Bônus do golpe 1'), {
      target: { value: '3' },
    });
    fireEvent.change(within(janela).getByLabelText('Alcance do golpe 1'), {
      target: { value: 'curto' },
    });
    fireEvent.click(within(janela).getByRole('button', { name: 'Salvar ficha' }));

    expect(golpesSalvos(aoMudar)).toEqual([
      { nome: 'Garras', base: 'RA', bonus: 3, alcance: 'curto', quadrados: 1 },
    ]);
  });

  it('golpe sem nome não vai para a ficha, e o removido sai', () => {
    const { aoMudar, janela } = abrirFichaDoZumbi({
      ...FICHA,
      golpes: [{ nome: 'Mordida', base: 'RA', bonus: 2, alcance: 'corpo', quadrados: 1 }],
    });
    fireEvent.click(within(janela).getByRole('button', { name: 'Adicionar golpe' }));
    fireEvent.click(within(janela).getByRole('button', { name: 'Remover golpe Mordida' }));
    fireEvent.click(within(janela).getByRole('button', { name: 'Salvar ficha' }));

    expect(golpesSalvos(aoMudar)).toEqual([]);
  });
});
