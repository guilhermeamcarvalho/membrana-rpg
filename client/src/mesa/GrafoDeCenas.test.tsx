import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ConexaoDeCena, MapaDoCaso } from '@membrana/shared';
import { ToastProvider } from '../ui/index.ts';
import { json, servidor } from '../teste/apoio.tsx';
import { GrafoDeCenas } from './GrafoDeCenas.tsx';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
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

describe('GrafoDeCenas (mapa mental, issue 232)', () => {
  it('mostra nós, selo Na mesa, direções bidirecional/mão única e selos clicáveis', () => {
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
    expect(screen.queryByRole('checkbox', { name: 'Ida e volta' })).toBeNull();
    expect(within(palco).getByText('Na mesa')).toBeDefined();
    expect(
      within(palco).getByLabelText('Rua à noite → Casa abandonada: Bidirecional'),
    ).toBeDefined();
    expect(
      within(palco).getByLabelText('Casa abandonada → Porão: Mão única, trancada, oculta'),
    ).toBeDefined();
    expect(
      within(palco).getByRole('button', {
        name: 'Entrada da casa / Sair para a rua (Bidirecional)',
      }),
    ).toBeDefined();
    expect(
      within(palco).getByRole('button', { name: 'Alçapão (Mão única, trancada, oculta)' }),
    ).toBeDefined();

    // Selecionar outro nó e abrir na mesa.
    fireEvent.click(within(palco).getByRole('button', { name: /^Porão$/ }));
    const detalhe = screen.getByRole('region', { name: 'Passagens de Porão' });
    fireEvent.click(within(detalhe).getByRole('button', { name: 'Abrir na mesa' }));
    expect(aoAbrirCena).toHaveBeenCalledWith(CENAS[2]);
  });

  it('conecta cenas clicando no + da origem e no cartão de destino, e desconecta pela pílula', async () => {
    const aoMudarConexoes = vi.fn();
    const chamadas = servidor({
      'POST /api/campanhas/c1/mapas/m1/passagens': json(201, { passagens: [] }),
      'DELETE /api/campanhas/c1/mapas/m1/passagens/p1': json(204),
      'DELETE /api/campanhas/c1/mapas/m2/passagens/p2': json(204),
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

    const opcoesConexao = screen.getByRole('region', { name: 'Opções da próxima conexão' });
    fireEvent.change(within(opcoesConexao).getByLabelText('Rótulo da próxima conexão (opcional)'), {
      target: { value: 'Entrada secreta' },
    });
    fireEvent.click(within(opcoesConexao).getByRole('checkbox', { name: 'Oculta' }));

    const palco = screen.getByRole('region', { name: 'Mapa de conexões entre cenas' });
    fireEvent.click(
      within(palco).getByRole('button', { name: 'Conectar Rua à noite a outra cena' }),
    );
    expect(screen.getByText(/clique na cena de destino/)).toBeDefined();

    fireEvent.click(within(palco).getByRole('button', { name: /^Porão/ }));

    await waitFor(() => {
      expect(chamadas.some((c) => c.metodo === 'POST')).toBe(true);
    });
    expect(chamadas.find((c) => c.metodo === 'POST')?.corpo).toEqual({
      destinoMapaId: 'm3',
      rotulo: 'Entrada secreta',
      bidirecional: false,
      oculto: true,
    });
    expect(aoMudarConexoes).toHaveBeenCalledTimes(1);

    // Selecionar a pílula da conexão e desconectar os dois sentidos.
    fireEvent.click(
      within(palco).getByRole('button', {
        name: 'Entrada da casa / Sair para a rua (Bidirecional)',
      }),
    );
    const detalheAresta = screen.getByRole('region', {
      name: 'Conexão Rua à noite → Casa abandonada',
    });
    fireEvent.click(within(detalheAresta).getByRole('button', { name: 'Desconectar' }));

    await waitFor(() => {
      expect(chamadas.filter((c) => c.metodo === 'DELETE')).toHaveLength(2);
    });
    expect(aoMudarConexoes).toHaveBeenCalledTimes(2);
  });

  it('conecta ao puxar o fio de uma cena até outra e permite arrastar e reorganizar cartões', async () => {
    const aoMudarConexoes = vi.fn();
    const chamadas = servidor({
      'POST /api/campanhas/c1/mapas/m1/passagens': json(201, { passagens: [] }),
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

    const palco = screen.getByRole('region', { name: 'Mapa de conexões entre cenas' });
    const btnPorao = within(palco).getByRole('button', { name: /^Porão$/ });
    const wrapPorao = btnPorao.parentElement;
    if (!wrapPorao) throw new Error('wrapper do nó ausente');
    const alvoX = Number.parseFloat(wrapPorao.style.left) + 50;
    const alvoY = Number.parseFloat(wrapPorao.style.top) + 40;

    // Puxar o conector da Rua à noite até Porão.
    const conectorRua = within(palco).getByRole('button', {
      name: 'Conectar Rua à noite a outra cena',
    });
    fireEvent.pointerDown(conectorRua, { button: 0, clientX: 220, clientY: 75 });
    fireEvent.pointerMove(window, { clientX: alvoX, clientY: alvoY });
    fireEvent.pointerUp(window, { clientX: alvoX, clientY: alvoY });

    await waitFor(() => {
      expect(chamadas.some((c) => c.metodo === 'POST')).toBe(true);
    });
    expect(chamadas.find((c) => c.metodo === 'POST')?.corpo).toEqual({
      destinoMapaId: 'm3',
      bidirecional: false,
      oculto: false,
    });

    // Arrastar o cartão de Porão e depois clicar em Reorganizar.
    const leftInicial = wrapPorao.style.left;
    fireEvent.pointerDown(btnPorao, { button: 0, clientX: alvoX, clientY: alvoY });
    fireEvent.pointerMove(window, { clientX: alvoX + 80, clientY: alvoY + 40 });
    fireEvent.pointerUp(window, { clientX: alvoX + 80, clientY: alvoY + 40 });

    expect(wrapPorao.style.left).not.toBe(leftInicial);
    const btnReorganizar = screen.getByRole('button', { name: 'Reorganizar' });
    fireEvent.click(btnReorganizar);
    expect(wrapPorao.style.left).toBe(leftInicial);
    expect(screen.queryByRole('button', { name: 'Reorganizar' })).toBeNull();
  });

  it('permite arrastar o rótulo da conexão e restaurar a posição com Reorganizar', () => {
    render(
      <ToastProvider>
        <GrafoDeCenas
          campanhaId="c1"
          cenas={CENAS}
          conexoes={CONEXOES}
          aoAbrirCena={vi.fn()}
          aoMudarConexoes={vi.fn()}
        />
      </ToastProvider>,
    );

    const palco = screen.getByRole('region', { name: 'Mapa de conexões entre cenas' });
    const pilula = within(palco).getByRole('button', {
      name: 'Entrada da casa / Sair para a rua (Bidirecional)',
    });
    const leftInicial = pilula.style.left;
    const topInicial = pilula.style.top;
    expect(pilula.className).not.toContain('custom');

    fireEvent.pointerDown(pilula, { button: 0, clientX: 250, clientY: 60 });
    fireEvent.pointerMove(window, { clientX: 330, clientY: 140 });
    fireEvent.pointerUp(window, { clientX: 330, clientY: 140 });

    expect(pilula.style.left).not.toBe(leftInicial);
    expect(pilula.style.top).not.toBe(topInicial);
    expect(pilula.className).toContain('custom');

    const btnReorganizar = screen.getByRole('button', { name: 'Reorganizar' });
    fireEvent.click(btnReorganizar);
    expect(pilula.style.left).toBe(leftInicial);
    expect(pilula.style.top).toBe(topInicial);
    expect(pilula.className).not.toContain('custom');
    expect(screen.queryByRole('button', { name: 'Reorganizar' })).toBeNull();
  });
});
