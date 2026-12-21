import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { estadoVazioDaMesa, type ItemNoChao, type PersonagemNaMesa } from '@membrana/shared';
import { CartaoItemNoChao } from './CartaoItemNoChao.tsx';
import { aplicarEvento, MESA_VAZIA } from './estado.ts';

afterEach(() => {
  cleanup();
});

const ITEM_NO_CHAO: ItemNoChao = {
  id: 'drp_1',
  x: 120,
  y: 140,
  largadoPorNome: 'Davi',
  em: '2026-12-21T12:00:00.000Z',
  item: {
    id: 'lanterna',
    nome: 'Lanterna',
    categoria: 'Exploração',
    descricao: 'Ilumina 6 quadrados.',
    espacos: 1,
    cargas: { atual: 1, maxima: 1, recarga: 'cena' },
  },
};

const PERSONAGENS: PersonagemNaMesa[] = [
  { id: 'chr_davi', donoId: 'usr_1', nome: 'Davi', perfil: 'executor' },
  { id: 'chr_eva', donoId: 'usr_2', nome: 'Eva', perfil: 'analista' },
];

describe('CartaoItemNoChao', () => {
  it('jogador pega item e fecha o cartão', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    const aoFechar = vi.fn();
    render(
      <CartaoItemNoChao
        itemNoChao={ITEM_NO_CHAO}
        mestre={false}
        meuPersonagemId="chr_eva"
        personagens={PERSONAGENS}
        enviar={enviar}
        aoFechar={aoFechar}
      />,
    );
    expect(screen.getByText('Largado por Davi.')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Pegar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'item.pickup', itemChaoId: 'drp_1' });
      expect(aoFechar).toHaveBeenCalledOnce();
    });
  });

  it('mestre escolhe personagem e pega item', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    const aoFechar = vi.fn();
    render(
      <CartaoItemNoChao
        itemNoChao={ITEM_NO_CHAO}
        mestre
        meuPersonagemId={null}
        personagens={PERSONAGENS}
        enviar={enviar}
        aoFechar={aoFechar}
      />,
    );
    fireEvent.change(screen.getByRole('combobox', { name: 'Pegar para qual personagem' }), {
      target: { value: 'chr_eva' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Pegar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'item.pickup',
        itemChaoId: 'drp_1',
        personagemId: 'chr_eva',
      });
      expect(aoFechar).toHaveBeenCalledOnce();
    });
  });

  it('jogador sem personagem vê orientação e sem botão Pegar', () => {
    render(
      <CartaoItemNoChao
        itemNoChao={ITEM_NO_CHAO}
        mestre={false}
        meuPersonagemId={null}
        personagens={PERSONAGENS}
        enviar={() => Promise.resolve({ ok: true })}
        aoFechar={() => {}}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Pegar' })).toBeNull();
    expect(
      screen.getByText('Escolha um personagem neste caso para pegar este item.'),
    ).toBeDefined();
  });

  it('aplicarEvento atualiza visao.itensNoChao em item.groundChanged', () => {
    const inicial = {
      ...MESA_VAZIA,
      visao: { ...estadoVazioDaMesa(), papel: 'jogador' as const, inventario: [] },
    };
    const comItem = aplicarEvento(inicial, {
      type: 'item.groundChanged',
      itemChaoId: 'drp_1',
      itemNoChao: ITEM_NO_CHAO,
      seq: 1,
    });
    expect(comItem.visao?.itensNoChao).toEqual([ITEM_NO_CHAO]);
    const semItem = aplicarEvento(comItem, {
      type: 'item.groundChanged',
      itemChaoId: 'drp_1',
      itemNoChao: null,
      seq: 2,
    });
    expect(semItem.visao?.itensNoChao).toEqual([]);
  });
});
