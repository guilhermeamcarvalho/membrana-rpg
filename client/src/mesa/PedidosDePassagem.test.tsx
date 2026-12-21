import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ToastProvider } from '../ui/index.ts';
import { PedidosDePassagem } from './PedidosDePassagem.tsx';

afterEach(cleanup);

const pedido = { id: 'ppd_1', passagemId: 'prt_1', rotulo: 'Escada', autorId: 'bia', em: '' };

describe('PedidosDePassagem', () => {
  it('com o grupo junto, aceitar leva o grupo', () => {
    render(
      <ToastProvider>
        <PedidosDePassagem pedidos={[pedido]} nomes={{ bia: 'Bia' }} enviar={vi.fn()} />
      </ToastProvider>,
    );
    expect(screen.getByRole('button', { name: 'Atravessar com o grupo' })).toBeDefined();
  });

  it('com o grupo dividido (issue 233), aceitar leva só quem pediu', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    render(
      <ToastProvider>
        <PedidosDePassagem pedidos={[pedido]} nomes={{ bia: 'Bia' }} enviar={enviar} dividido />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Deixar Bia atravessar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'portal.resolveRequest',
        pedidoId: 'ppd_1',
        aceitar: true,
      });
    });
  });
});
