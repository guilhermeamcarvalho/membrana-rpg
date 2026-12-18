import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComandoDaMesa, PortaNaMesa, PortaParaJogador } from '@membrana/shared';
import { CartaoPorta } from './CartaoPorta.tsx';

afterEach(cleanup);

const PORTA_LIVRE: PortaParaJogador = {
  id: 'dor_1',
  rotulo: 'Porta do depósito',
  x: 100,
  y: 100,
  aberta: false,
  acesso: 'livre',
  tranca: null,
  estadoTranca: null,
};

const PORTA_MESTRE: PortaNaMesa = {
  id: 'dor_2',
  rotulo: 'Porta do laboratório',
  x: 200,
  y: 200,
  aberta: false,
  oculto: false,
  acesso: 'mestre',
  salaId: 'rom_1',
  breuIds: ['nev_1'],
  tranca: {
    dados: { quantidade: 2, faces: 6 },
    tentativasMaximas: 6,
    arrombar: { dt: 7, pa: 10 },
  },
  estadoTranca: {
    tipo: 'tranca',
    senha: [2, 4],
    tentativasUsadas: 0,
    emperrada: false,
    progressoArrombar: 0,
    aberta: false,
    historico: [],
  },
};

describe('CartaoPorta (issue 231)', () => {
  it('jogador abre a porta livre enviando door.toggle e vê aviso quando exclusiva do mestre', async () => {
    const enviar = vi.fn<(c: ComandoDaMesa) => Promise<{ ok: true }>>(() =>
      Promise.resolve({ ok: true }),
    );
    const { rerender } = render(
      <CartaoPorta porta={PORTA_LIVRE} nomeDaSala={null} enviar={enviar} aoFechar={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Abrir porta' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'door.toggle', portaId: 'dor_1' });
    });

    rerender(
      <CartaoPorta
        porta={{ ...PORTA_LIVRE, acesso: 'mestre' }}
        nomeDaSala={null}
        enviar={enviar}
        aoFechar={vi.fn()}
      />,
    );
    expect(screen.getByText('Só o mestre abre esta porta.')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Abrir porta' })).toBeNull();
  });

  it('mestre vê vínculos de breu/sala e usa a fechadura antes de abrir', () => {
    const enviar = vi.fn<(c: ComandoDaMesa) => Promise<{ ok: true }>>(() =>
      Promise.resolve({ ok: true }),
    );
    const { rerender } = render(
      <CartaoPorta
        porta={PORTA_MESTRE}
        nomeDaSala="Laboratório"
        enviar={enviar}
        aoFechar={vi.fn()}
      />,
    );
    expect(
      screen.getByText(/Ao abrir, revela: sala Laboratório \+ 1 área de Breu\./),
    ).toBeDefined();
    expect(screen.getByText('Trancada: abra com a chave para abrir a porta.')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Abrir porta' })).toBeNull();

    rerender(
      <CartaoPorta
        porta={{
          ...PORTA_MESTRE,
          aberta: true,
          estadoTranca: {
            tipo: 'tranca',
            senha: [2, 4],
            tentativasUsadas: 0,
            emperrada: false,
            progressoArrombar: 0,
            aberta: true,
            historico: [],
          },
        }}
        nomeDaSala="Laboratório"
        enviar={enviar}
        aoFechar={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: 'Fechar porta' })).toBeDefined();
  });
});
