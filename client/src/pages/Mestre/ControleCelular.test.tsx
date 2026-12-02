import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ToastProvider } from '../../ui/index.ts';
import { ControleCelular } from './ControleCelular.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Mestre no celular — Controle (#98)', () => {
  it('dispara ações de trilha, NPC e pistas', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });

    render(
      <MemoryRouter>
        <ToastProvider>
          <ControleCelular
            campanhaId="cmp_1"
            trilha={{
              faixaId: 'chuva-na-antena',
              nome: 'chuva-na-antena',
              arquivo: null,
              volume: 0.7,
              iniciadaEm: '2026-11-28T00:00:00.000Z',
            }}
            tokens={[
              {
                id: 'tok_npc',
                nome: 'Vulto',
                x: 50,
                y: 50,
                tamanho: 1,
                donoId: null,
                personagemId: null,
                oculto: true,
                imagem: null,
              },
            ]}
            pistas={[
              {
                id: 'pst_1',
                titulo: 'Fita 33',
                texto: 'Ruído estático',
                notaMestre: 'Segredo',
                x: 20,
                y: 20,
                visivel: false,
                descoberta: false,
                imagem: null,
              },
            ]}
            inventario={[
              {
                pistaId: 'pst_2',
                personagemId: 'chr_1',
                titulo: 'Chave do porão',
                texto: 'Enferrujada',
                imagem: null,
                apresentada: false,
                em: '2026-11-28T00:00:00.000Z',
              },
            ]}
            membros={[]}
            personagens={[]}
            online={[]}
            versaoPersonagens={{}}
            enviar={enviar}
          />
        </ToastProvider>
      </MemoryRouter>,
    );

    // O aviso do que é só computador saiu daqui: é a faixa fixa da mesa no celular (4.17).
    expect(screen.queryByText(/só no computador/)).toBeNull();

    // Rodadas só existem no combate: o celular não tem mais "Encerrar rodada".
    expect(screen.queryByRole('button', { name: 'Encerrar rodada' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Parar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'audio.stop' });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Mostrar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'token.update',
        tokenId: 'tok_npc',
        oculto: false,
      });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Revelar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'clue.update',
        pistaId: 'pst_1',
        visivel: true,
      });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Revogar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'clue.revoke',
        pistaId: 'pst_2',
        personagemId: 'chr_1',
      });
    });
  });
});
