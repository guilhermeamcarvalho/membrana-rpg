import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ItemDaFicha } from '@membrana/shared';
import { EdicaoDoItem } from './EdicaoDoItem.tsx';

afterEach(cleanup);

const JAQUETA: ItemDaFicha = {
  id: 'jaqueta',
  nome: 'Jaqueta',
  descricao: '',
  espacos: 1,
  passivo: { protecao: 1 },
};

function abrir(vestidosDosOutros: number, item: ItemDaFicha = JAQUETA) {
  const aoSalvar = vi.fn();
  render(
    <EdicaoDoItem
      item={item}
      vestidosDosOutros={vestidosDosOutros}
      aoSalvar={aoSalvar}
      aoFechar={vi.fn()}
    />,
  );
  return aoSalvar;
}

describe('edição do item: vestido (Cap. 3)', () => {
  it('a proteção já vem marcada como vestida; com 4 vestidos, não equipa a 5ª', () => {
    const aoSalvar = abrir(4);
    expect(screen.getByLabelText(/^Vestido/)).toHaveProperty('checked', true);
    fireEvent.click(screen.getByLabelText('Equipado (vestido ou empunhado)'));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar item' }));
    expect(screen.getByRole('alert').textContent).toBe(
      'Você já veste 4 itens: tire um antes de vestir este.',
    );
    expect(aoSalvar).not.toHaveBeenCalled();

    // Desmarcado como vestido (empunhado), entra.
    fireEvent.click(screen.getByLabelText(/^Vestido/));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar item' }));
    expect(aoSalvar).toHaveBeenCalledWith(
      expect.objectContaining({ equipado: true, vestido: false }),
    );
  });

  it('com 3 vestidos, a 4ª entra e a marca vai salva', () => {
    const aoSalvar = abrir(3);
    fireEvent.click(screen.getByLabelText('Equipado (vestido ou empunhado)'));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar item' }));
    expect(aoSalvar).toHaveBeenCalledWith(expect.objectContaining({ equipado: true }));
  });
});

describe('edição do item: kit de componentes (Cap. 6)', () => {
  const KIT: ItemDaFicha = {
    id: 'kit',
    nome: 'Kit de componentes ritualísticos',
    descricao: '',
    espacos: 1,
  };

  it('o kit antigo ganha o elemento; voltar a "não é kit" tira a marca', () => {
    const aoSalvar = abrir(0, KIT);
    const kit = screen.getByLabelText('Kit de componentes');
    fireEvent.change(kit, { target: { value: 'sangue' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar item' }));
    expect(aoSalvar).toHaveBeenLastCalledWith(expect.objectContaining({ componentes: 'sangue' }));
    fireEvent.change(kit, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar item' }));
    expect(aoSalvar.mock.lastCall?.[0]).not.toHaveProperty('componentes');
  });
});

describe('edição do item: item amaldiçoado (Cap. 6)', () => {
  const FACA: ItemDaFicha = {
    id: 'faca',
    nome: 'Faca sedenta',
    descricao: 'Dano: RA+2',
    espacos: 1,
    maldicao: { gatilho: 'ao-usar', descricao: 'Sussurra seu nome.' },
  };

  function abrirFaca(ligadosDosOutros: number, nex = 0) {
    const aoSalvar = vi.fn();
    render(
      <EdicaoDoItem
        item={FACA}
        nex={nex}
        ligadosDosOutros={ligadosDosOutros}
        aoSalvar={aoSalvar}
        aoFechar={vi.fn()}
      />,
    );
    return aoSalvar;
  }

  it('ligar-se ao item salva a marca; acima de NEX + 1, recusa', () => {
    const recusa = abrirFaca(1);
    fireEvent.click(screen.getByLabelText(/^Ligado/));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar item' }));
    expect(screen.getByRole('alert').textContent).toBe(
      'Com NEX 0, você se liga a no máximo 1 itens amaldiçoados.',
    );
    expect(recusa).not.toHaveBeenCalled();
    cleanup();

    const aoSalvar = abrirFaca(1, 1);
    fireEvent.click(screen.getByLabelText(/^Ligado/));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar item' }));
    expect(aoSalvar).toHaveBeenCalledWith(expect.objectContaining({ ligado: true }));
  });

  it('item sem maldição não mostra a ligação', () => {
    abrir(0);
    expect(screen.queryByLabelText(/^Ligado/)).toBeNull();
  });
});
