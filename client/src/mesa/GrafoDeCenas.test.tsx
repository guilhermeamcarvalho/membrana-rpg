import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ConexaoDeCena, MapaDoCaso } from '@membrana/shared';
import { ToastProvider } from '../ui/index.ts';
import { json, servidor } from '../teste/apoio.tsx';
import { GrafoDeCenas } from './GrafoDeCenas.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const CENAS: MapaDoCaso[] = [
  {
    id: 'm1',
    nome: 'Rua à noite',
    imagem: 'mapa:rua',
    largura: 2560,
    altura: 1600,
    grade: { celula: 80, deslocamentoX: 0, deslocamentoY: 0, opacidade: 25 },
    tipo: 'exploracao',
    paiId: null,
    ativo: true,
    criadoEm: '2026-12-01T20:00:00.000Z',
  },
  {
    id: 'm2',
    nome: 'Casa abandonada',
    imagem: 'mapa:casa',
    largura: 2240,
    altura: 1600,
    grade: { celula: 80, deslocamentoX: 0, deslocamentoY: 0, opacidade: 25 },
    tipo: 'tatico',
    paiId: 'm1',
    ativo: false,
    criadoEm: '2026-12-01T20:05:00.000Z',
  },
  {
    id: 'm3',
    nome: 'Porão',
    imagem: 'mapa:porao',
    largura: 1920,
    altura: 1440,
    grade: { celula: 80, deslocamentoX: 0, deslocamentoY: 0, opacidade: 25 },
    tipo: 'tatico',
    paiId: 'm2',
    ativo: false,
    criadoEm: '2026-12-01T20:10:00.000Z',
  },
];

const CONEXOES: ConexaoDeCena[] = [
  {
    id: 'p1',
    origemMapaId: 'm1',
    destinoMapaId: 'm2',
    rotulo: 'Entrada da casa',
    icone: 'entrada',
    oculto: false,
    trancada: false,
    acesso: 'mestre',
  },
  {
    id: 'p2',
    origemMapaId: 'm2',
    destinoMapaId: 'm1',
    rotulo: 'Sair para a rua',
    icone: 'saida',
    oculto: false,
    trancada: false,
    acesso: 'mestre',
  },
  {
    id: 'p3',
    origemMapaId: 'm2',
    destinoMapaId: 'm3',
    rotulo: 'Alçapão',
    icone: 'escada',
    oculto: true,
    trancada: true,
    acesso: 'mestre',
  },
];

describe('GrafoDeCenas (issue 232)', () => {
  it('mostra nós, selo Na mesa, direções bidirecional/mão única e selos trancada/oculta', () => {
    const aoAbrirCena = vi.fn();
    render(
      <ToastProvider>
        <GrafoDeCenas
          campanhaId="c1"
          cenas={CENAS}
          conexoes={CONEXOES}
          aoAbrirCena={aoAbrirCena}
          aoMudarConexoes={vi.fn()}
        />
      </ToastProvider>,
    );

    const palco = screen.getByRole('region', { name: 'Mapa de conexões entre cenas' });
    expect(within(palco).getByText('Na mesa')).toBeDefined();
    expect(
      within(palco).getByLabelText('Rua à noite → Casa abandonada: Bidirecional'),
    ).toBeDefined();
    expect(
      within(palco).getByLabelText('Casa abandonada → Porão: Mão única, trancada, oculta'),
    ).toBeDefined();
    expect(within(palco).getByLabelText('Alçapão (Mão única, trancada, oculta)')).toBeDefined();

    // Selecionar outro nó e abrir.
    fireEvent.click(within(palco).getByRole('button', { name: /Porão/ }));
    const detalhe = screen.getByRole('region', { name: 'Passagens de Porão' });
    fireEvent.click(within(detalhe).getByRole('button', { name: 'Abrir na mesa' }));
    expect(aoAbrirCena).toHaveBeenCalledWith(CENAS[2]);
  });

  it('conecta cenas pelo formulário e remove passagem existente', async () => {
    const aoMudarConexoes = vi.fn();
    const chamadas = servidor({
      'POST /api/campanhas/c1/mapas/m1/passagens': json(201, { passagens: [] }),
      'DELETE /api/campanhas/c1/mapas/m1/passagens/p1': json(204),
    });

    render(
      <ToastProvider>
        <GrafoDeCenas
          campanhaId="c1"
          cenas={CENAS}
          conexoes={CONEXOES}
          aoAbrirCena={vi.fn()}
          aoMudarConexoes={aoMudarConexoes}
        />
      </ToastProvider>,
    );

    const form = screen.getByRole('form', { name: 'Nova conexão entre cenas' });
    fireEvent.change(within(form).getByLabelText('De'), { target: { value: 'm1' } });
    fireEvent.change(within(form).getByLabelText('Para'), { target: { value: 'm3' } });
    fireEvent.change(within(form).getByLabelText('Rótulo (opcional)'), {
      target: { value: 'Entrada secreta' },
    });
    fireEvent.click(within(form).getByRole('checkbox', { name: 'Oculta dos jogadores' }));
    fireEvent.click(within(form).getByRole('button', { name: 'Conectar cenas' }));

    await waitFor(() => {
      expect(chamadas.some((c) => c.metodo === 'POST')).toBe(true);
    });
    expect(chamadas.find((c) => c.metodo === 'POST')?.corpo).toEqual({
      destinoMapaId: 'm3',
      rotulo: 'Entrada secreta',
      bidirecional: true,
      oculto: true,
    });
    expect(aoMudarConexoes).toHaveBeenCalledTimes(1);

    const detalhe = screen.getByRole('region', { name: 'Passagens de Rua à noite' });
    fireEvent.click(
      within(detalhe).getByRole('button', { name: 'Remover passagem Entrada da casa' }),
    );

    await waitFor(() => {
      expect(chamadas.some((c) => c.metodo === 'DELETE')).toBe(true);
    });
    expect(aoMudarConexoes).toHaveBeenCalledTimes(2);
  });
});
