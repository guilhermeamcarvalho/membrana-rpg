import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { SessaoProvider } from '../auth/sessao.tsx';
import { ToastProvider } from '../ui/index.ts';
import { Demo } from './Demo.tsx';

function Endereco() {
  const local = useLocation();
  return <output data-testid="endereco">{local.pathname}</output>;
}

function abrirDemo() {
  render(
    <ToastProvider>
      <SessaoProvider>
        <MemoryRouter initialEntries={['/demo']}>
          <Routes>
            <Route path="/demo" element={<Demo />} />
            <Route path="/casos/:id" element={<Endereco />} />
            <Route path="/entrar" element={<Endereco />} />
          </Routes>
        </MemoryRouter>
      </SessaoProvider>
    </ToastProvider>,
  );
}

const CONTAS_RESPOSTA = {
  habilitado: true,
  campanhaId: 'cmp_demo_radio',
  contas: [
    {
      chave: 'mestre',
      nome: 'Mestre Demo',
      email: 'mestre@demo.membrana.app',
      senha: 'demo-membrana-2026',
      papel: 'mestre',
      descricao: 'Controla o caso, o Escudo do mestre, o mapa, salas e pistas.',
      personagem: null,
    },
    {
      chave: 'jogador',
      nome: 'Jogador Demo',
      email: 'jogador@demo.membrana.app',
      senha: 'demo-membrana-2026',
      papel: 'jogador',
      descricao: 'Analista (Acadêmica), nível 1.',
      personagem: 'Clara Mendes',
    },
    {
      chave: 'jogador2',
      nome: 'Jogador Demo 2',
      email: 'jogador2@demo.membrana.app',
      senha: 'demo-membrana-2026',
      papel: 'jogador',
      descricao: 'Executor (Policial), nível 3.',
      personagem: 'Rafael Torres',
    },
  ],
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Demo (/demo)', () => {
  it('mostra as contas prontas, entra como Mestre e restaura o caso', async () => {
    const chamadas: { url: string; method: string; body?: unknown }[] = [];
    let logado = false;

    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => {
      chamadas.push({
        url,
        method: init?.method ?? 'GET',
        body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
      });
      if (url === '/api/me') {
        return Promise.resolve(
          logado
            ? new Response(
                JSON.stringify({
                  usuario: {
                    id: 'usr_demo_mestre',
                    nome: 'Mestre Demo',
                    email: 'mestre@demo.membrana.app',
                  },
                }),
              )
            : new Response(JSON.stringify({ erro: { codigo: 'NAO_AUTENTICADO' } }), {
                status: 401,
              }),
        );
      }
      if (url === '/api/auth/demo' && (init?.method ?? 'GET') === 'GET') {
        return Promise.resolve(new Response(JSON.stringify(CONTAS_RESPOSTA)));
      }
      if (url === '/api/auth/demo/resetar' && init?.method === 'POST') {
        return Promise.resolve(
          new Response(JSON.stringify({ ok: true, campanhaId: 'cmp_demo_radio' })),
        );
      }
      if (url === '/api/auth/demo' && init?.method === 'POST') {
        logado = true;
        return Promise.resolve(
          new Response(
            JSON.stringify({
              campanhaId: 'cmp_demo_radio',
              usuario: { id: 'usr_demo_mestre', nome: 'Mestre Demo' },
            }),
          ),
        );
      }
      return Promise.resolve(new Response('{}', { status: 404 }));
    });

    abrirDemo();

    expect(await screen.findByText('Mestre Demo')).toBeDefined();
    expect(screen.getByText('Jogador Demo')).toBeDefined();
    expect(screen.getByText('mestre@demo.membrana.app')).toBeDefined();
    expect(screen.getByText('jogador@demo.membrana.app')).toBeDefined();
    expect(screen.getByText('jogador2@demo.membrana.app')).toBeDefined();
    // Cada jogador entra pelo nome do personagem dele.
    expect(screen.getByRole('button', { name: 'Entrar com Clara Mendes' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Entrar com Rafael Torres' })).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Restaurar caso demo' }));
    expect(await screen.findByText('Caso demo restaurado')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Entrar como Mestre' }));
    await waitFor(() => {
      expect(screen.getByTestId('endereco').textContent).toBe('/casos/cmp_demo_radio');
    });

    expect(chamadas.find((c) => c.url === '/api/auth/demo' && c.method === 'POST')?.body).toEqual({
      conta: 'mestre',
      manter: true,
    });
  });

  it('mostra aviso quando o modo demo está desligado (404)', async () => {
    vi.stubGlobal('fetch', (url: string) => {
      if (url === '/api/me') {
        return Promise.resolve(
          new Response(JSON.stringify({ erro: { codigo: 'NAO_AUTENTICADO' } }), { status: 401 }),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ erro: { codigo: 'DEMO_DESLIGADA' } }), { status: 404 }),
      );
    });

    abrirDemo();

    expect(await screen.findByText(/O modo demo está desativado neste servidor/)).toBeDefined();
  });
});
