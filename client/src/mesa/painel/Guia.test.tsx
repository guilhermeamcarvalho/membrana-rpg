import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
  modeloPadraoDoEscudo,
  type ItemDoInventario,
  type PistaNaMesa,
  type PoiNaMesa,
  type SalaNaMesa,
} from '@membrana/shared';
import { json, servidor } from '../../teste/apoio.tsx';
import { ToastProvider } from '../../ui/index.ts';
import { Guia } from './Guia.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const SALA: SalaNaMesa = {
  id: 'sal_1',
  nome: 'Estúdio B',
  area: [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
  ],
  notasMestre: 'Microfone ainda captando chiado.',
};

const POI: PoiNaMesa = {
  id: 'poi_1',
  salaId: 'sal_1',
  numero: 1,
  nome: 'Mesa de som',
  descricao: 'Fitas magnéticas espalhadas.',
  x: 40,
  y: 40,
  pericias: [],
  informacoes: [
    {
      id: 'inf_1',
      periciaId: 'percepcao',
      nivel: 1,
      texto: 'Fita marcada 1998',
      descoberta: false,
    },
    { id: 'inf_2', periciaId: 'percepcao', nivel: 2, texto: 'Voz ao fundo', descoberta: true },
  ],
  desafio: { tipo: 'nenhum', descricao: '', dt: 7 },
  contextoMestre: 'Se ligarem o canal 3, a Membrana treme.',
};

describe('Guia de cena na mesa (#95)', () => {
  it('edita abertura, nota da sala e ponto em modais e gerencia o checklist do roteiro', async () => {
    const notasIniciais = {
      ...modeloPadraoDoEscudo(),
      guia: {
        abertura: 'A chuva bate forte nas janelas do estúdio.',
        roteiro: [{ id: 'rot_1', texto: 'Apresentar o chiado no rádio', feito: false }],
      },
    };
    const chamadas = servidor({
      'GET /api/campanhas/cmp_1/escudo': json(200, { notas: notasIniciais }),
      'PUT /api/campanhas/cmp_1/escudo/notas': json(200, { notas: notasIniciais }),
    });
    const enviar = vi.fn().mockResolvedValue({ ok: true });

    render(
      <ToastProvider>
        <Guia campanhaId="cmp_1" salas={[SALA]} pois={[POI]} enviar={enviar} />
      </ToastProvider>,
    );

    expect(await screen.findByText('A chuva bate forte nas janelas do estúdio.')).toBeDefined();
    expect(screen.getByText('Microfone ainda captando chiado.')).toBeDefined();
    expect(screen.getByText('1/2 reveladas')).toBeDefined();

    // Marcar item no checklist salva via PUT /escudo/notas
    fireEvent.click(screen.getByRole('checkbox', { name: 'Apresentar o chiado no rádio' }));
    await waitFor(() => {
      expect(chamadas.some((c) => c.metodo === 'PUT' && c.url.endsWith('/escudo/notas'))).toBe(
        true,
      );
    });

    // Adicionar nova etapa no roteiro
    fireEvent.change(screen.getByLabelText('Nova etapa do roteiro'), {
      target: { value: 'Revelar a fita 33' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));
    expect(await screen.findByText('Revelar a fita 33')).toBeDefined();

    // Editar a abertura abre um modal; Salvar grava nas notas do Escudo.
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Abertura da cena' })).getByRole('button', {
        name: 'Editar',
      }),
    );
    const modalAbertura = await screen.findByRole('dialog', { name: 'Editar abertura' });
    fireEvent.change(within(modalAbertura).getByLabelText('Texto de abertura da cena'), {
      target: { value: 'O rádio liga sozinho.' },
    });
    fireEvent.click(within(modalAbertura).getByRole('button', { name: 'Salvar abertura' }));
    await waitFor(() => {
      expect(
        chamadas.some(
          (c) => c.metodo === 'PUT' && JSON.stringify(c.corpo).includes('O rádio liga sozinho.'),
        ),
      ).toBe(true);
    });
    expect(screen.queryByRole('dialog', { name: 'Editar abertura' })).toBeNull();

    // Editar nota da sala abre um modal e envia room.update
    fireEvent.click(screen.getByRole('button', { name: 'Editar nota' }));
    const modalSala = await screen.findByRole('dialog', { name: 'Nota da sala · Estúdio B' });
    fireEvent.change(within(modalSala).getByLabelText('Nota do mestre da sala'), {
      target: { value: 'A porta tranca sozinha.' },
    });
    fireEvent.click(within(modalSala).getByRole('button', { name: 'Salvar nota' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'room.update',
        salaId: 'sal_1',
        notasMestre: 'A porta tranca sozinha.',
      });
    });
    expect(screen.queryByRole('dialog', { name: 'Nota da sala · Estúdio B' })).toBeNull();

    // Editar o ponto abre o mesmo modal do Escudo; o nome salva ao concluir.
    fireEvent.click(screen.getByRole('button', { name: 'Editar Mesa de som' }));
    const modalPoi = await screen.findByRole('dialog', { name: 'Editar ponto 1 · Mesa de som' });
    const nome = within(modalPoi).getByLabelText('Nome do ponto');
    nome.focus();
    fireEvent.change(nome, { target: { value: 'Console de áudio' } });
    fireEvent.click(within(modalPoi).getByRole('button', { name: 'Concluir' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'poi.update',
          poiId: 'poi_1',
          nome: 'Console de áudio',
        }),
      );
    });
    expect(screen.queryByRole('dialog', { name: /Editar ponto/ })).toBeNull();
  });

  it('lista as pistas da cena com visibilidade, posse e atalhos Abrir e Editar (RF-53)', async () => {
    const notasIniciais = modeloPadraoDoEscudo();
    servidor({
      'GET /api/campanhas/cmp_1/escudo': json(200, { notas: notasIniciais }),
    });
    const pistas: PistaNaMesa[] = [
      {
        id: 'pst_1',
        titulo: 'Fita 33',
        texto: 'Gravação de 1998.',
        notaMestre: 'Escondida no gravador.',
        x: 120,
        y: 240,
        visivel: true,
        descoberta: true,
      },
      {
        id: 'pst_2',
        titulo: 'Bilhete queimado',
        texto: 'Resto de endereço.',
        notaMestre: '',
        x: 300,
        y: 400,
        visivel: false,
        descoberta: false,
      },
    ];
    const inventario: ItemDoInventario[] = [
      {
        pistaId: 'pst_1',
        personagemId: 'chr_davi',
        apresentada: true,
        em: '2026-12-04T12:00:00Z',
        titulo: 'Fita 33',
        texto: 'Gravação de 1998.',
      },
    ];
    const aoAbrirPista = vi.fn();
    const aoEditarPista = vi.fn();

    const { rerender } = render(
      <ToastProvider>
        <Guia
          campanhaId="cmp_1"
          salas={[SALA]}
          pois={[POI]}
          pistas={pistas}
          inventario={inventario}
          nomesDePersonagens={{ chr_davi: 'Davi Rocha' }}
          enviar={vi.fn().mockResolvedValue({ ok: true })}
          aoAbrirPista={aoAbrirPista}
          aoEditarPista={aoEditarPista}
        />
      </ToastProvider>,
    );

    const secaoPistas = await screen.findByRole('region', { name: 'Pistas da cena' });
    expect(within(secaoPistas).getByText('Fita 33')).toBeDefined();
    expect(within(secaoPistas).getByText('Visível')).toBeDefined();
    expect(within(secaoPistas).getByText('Com: Davi Rocha (apresentada)')).toBeDefined();
    expect(within(secaoPistas).getByText('Bilhete queimado')).toBeDefined();
    expect(within(secaoPistas).getByText('Oculta')).toBeDefined();
    expect(within(secaoPistas).getByText('Com ninguém ainda')).toBeDefined();

    fireEvent.click(within(secaoPistas).getByRole('button', { name: 'Abrir pista Fita 33' }));
    expect(aoAbrirPista).toHaveBeenCalledWith('pst_1');

    fireEvent.click(
      within(secaoPistas).getByRole('button', { name: 'Editar pista Bilhete queimado' }),
    );
    expect(aoEditarPista).toHaveBeenCalledWith('pst_2');

    rerender(
      <ToastProvider>
        <Guia
          campanhaId="cmp_1"
          salas={[SALA]}
          pois={[POI]}
          pistas={[]}
          enviar={vi.fn().mockResolvedValue({ ok: true })}
        />
      </ToastProvider>,
    );
    expect(within(secaoPistas).getByText('Nenhuma pista cadastrada neste mapa.')).toBeDefined();
  });
});
