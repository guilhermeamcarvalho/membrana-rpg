import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ITENS_PRONTOS, type ItemDaFicha } from '@membrana/shared';
import { EdicaoDoItem } from './EdicaoDoItem.tsx';

afterEach(cleanup);

const JAQUETA: ItemDaFicha = {
  id: 'jaqueta',
  nome: 'Jaqueta',
  descricao: '',
  espacos: 1,
  passivo: { protecao: 1 },
};

/** `n` roupas já vestidas, para encher o limite de 4. */
const vestidos = (n: number): ItemDaFicha[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `roupa_${String(i)}`,
    nome: `Roupa ${String(i)}`,
    descricao: '',
    espacos: 1,
    vestido: true,
    equipado: true,
  }));

function pronto(nome: string, id: string, extra: Partial<ItemDaFicha> = {}): ItemDaFicha {
  const item = ITENS_PRONTOS.find((i) => i.nome === nome);
  if (!item) throw new Error(`sem ${nome}`);
  return { id, ...item, ...extra };
}

function abrir(outrosItens: readonly ItemDaFicha[], item: ItemDaFicha = JAQUETA) {
  const aoSalvar = vi.fn();
  render(
    <EdicaoDoItem item={item} outrosItens={outrosItens} aoSalvar={aoSalvar} aoFechar={vi.fn()} />,
  );
  return aoSalvar;
}

describe('edição do item: vestido (Cap. 3)', () => {
  it('a proteção já vem marcada como vestida; com 4 vestidos, não equipa a 5ª', () => {
    const aoSalvar = abrir(vestidos(4));
    expect(screen.getByLabelText(/^Vestido/)).toHaveProperty('checked', true);
    fireEvent.click(screen.getByLabelText('Vestindo agora'));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar item' }));
    expect(screen.getByRole('alert').textContent).toBe('Você já veste 4 itens: tire um antes.');
    expect(aoSalvar).not.toHaveBeenCalled();

    // Desmarcado como vestido, vira de empunhar: com as mãos livres, entra.
    fireEvent.click(screen.getByLabelText(/^Vestido/));
    expect(screen.getByLabelText('Nas mãos agora')).toHaveProperty('checked', true);
    fireEvent.click(screen.getByRole('button', { name: 'Salvar item' }));
    expect(aoSalvar).toHaveBeenCalledWith(
      expect.objectContaining({ equipado: true, vestido: false }),
    );
  });

  it('com 3 vestidos, a 4ª entra e a marca vai salva', () => {
    const aoSalvar = abrir(vestidos(3));
    fireEvent.click(screen.getByLabelText('Vestindo agora'));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar item' }));
    expect(aoSalvar).toHaveBeenCalledWith(expect.objectContaining({ equipado: true }));
  });
});

describe('edição do item: mãos (Cap. 3)', () => {
  it('a arma de duas mãos não entra com a pistola na mão; o que vai na mochila não tem a marca', () => {
    const pistola = pronto('Pistola / Revólver', 'pistola', { equipado: true });
    const aoSalvar = abrir([pistola], pronto('Fuzil de assalto', 'fuzil'));
    fireEvent.click(screen.getByLabelText('Nas mãos agora'));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar item' }));
    expect(screen.getByRole('alert').textContent).toBe(
      'Mãos ocupadas: guarde Pistola / Revólver antes.',
    );
    expect(aoSalvar).not.toHaveBeenCalled();

    cleanup();
    abrir([], pronto('Kit de primeiros socorros', 'kit'));
    expect(screen.queryByLabelText('Nas mãos agora')).toBeNull();
    expect(screen.queryByLabelText('Vestindo agora')).toBeNull();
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
    const aoSalvar = abrir([], KIT);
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
    abrir([]);
    expect(screen.queryByLabelText(/^Ligado/)).toBeNull();
  });
});
