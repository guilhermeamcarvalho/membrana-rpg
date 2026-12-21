import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ComandoDaMesa, MapaDoCaso, MapaNaMesa, RespostaDoComando } from '@membrana/shared';
import { json, servidor } from '../teste/apoio.tsx';
import { ToastProvider } from '../ui/index.ts';
import { ESPERA_OPACIDADE_GRADE_MS, MapaUpload } from './MapaUpload.tsx';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const MAPA: MapaNaMesa = {
  id: 'map_1',
  nome: 'Hospital',
  imagem: 'hospital',
  largura: 2560,
  altura: 1600,
  grade: { celula: 64, deslocamentoX: 8, deslocamentoY: 4 },
};

function renderizar(mapa: MapaNaMesa | null = MAPA) {
  servidor({ 'GET /api/campanhas/cmp_1/mapas': json(200, { mapas: [] }) });
  const enviadas: ComandoDaMesa[] = [];
  const enviar = vi.fn((comando: ComandoDaMesa): Promise<RespostaDoComando> => {
    enviadas.push(comando);
    return Promise.resolve({ ok: true, eventos: [] });
  });
  render(
    <ToastProvider>
      <MapaUpload campanhaId="cmp_1" mapaNaMesa={mapa} enviar={enviar} />
    </ToastProvider>,
  );
  // A grade vem recolhida: o mestre abre quando quer ajustar.
  fireEvent.click(screen.getByRole('button', { name: 'Ajustar grade da cena ativa' }));
  return { enviar, enviadas };
}

describe('opacidade da grade em MapaUpload', () => {
  it('exibe padrão 20% e envia map.grid pelos atalhos de opacidade', () => {
    const { enviadas } = renderizar();

    const regua = screen.getByLabelText<HTMLInputElement>('Opacidade da grade');
    expect(regua.value).toBe('20');

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Forte' }));
    });
    expect(enviadas).toContainEqual({
      type: 'map.grid',
      grade: { celula: 64, deslocamentoX: 8, deslocamentoY: 4, opacidade: 100 },
    });

    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Oculta' }));
    });
    expect(enviadas).toContainEqual({
      type: 'map.grid',
      grade: { celula: 64, deslocamentoX: 8, deslocamentoY: 4, opacidade: 0 },
    });
  });

  it('envia opacidade após parar de arrastar a régua preservando célula e deslocamento', () => {
    vi.useFakeTimers();
    const { enviadas } = renderizar();

    const regua = screen.getByLabelText('Opacidade da grade');
    fireEvent.change(regua, { target: { value: '65' } });
    expect(enviadas).toHaveLength(0);

    act(() => {
      vi.advanceTimersByTime(ESPERA_OPACIDADE_GRADE_MS);
    });

    expect(enviadas).toEqual([
      {
        type: 'map.grid',
        grade: { celula: 64, deslocamentoX: 8, deslocamentoY: 4, opacidade: 65 },
      },
    ]);
  });
});

const cenaDoCaso = (id: string, nome: string, campos: Partial<MapaDoCaso> = {}): MapaDoCaso => ({
  ...MAPA,
  id,
  nome,
  tipo: 'tatico',
  paiId: null,
  ativo: false,
  criadoEm: '2026-12-01T10:00:00Z',
  ...campos,
});

const RUA = cenaDoCaso('map_rua', 'Rua', { tipo: 'exploracao' });
const HOSPITAL = cenaDoCaso('map_1', 'Hospital', { paiId: 'map_rua', ativo: true });
const NECROTERIO = cenaDoCaso('map_nec', 'Necrotério', { paiId: 'map_1' });
const PORAO = cenaDoCaso('map_porao', 'Porão');

function naArvore(rotas: Parameters<typeof servidor>[0] = {}, mapa: MapaNaMesa | null = MAPA) {
  const chamadas = servidor({
    'GET /api/campanhas/cmp_1/mapas': json(200, { mapas: [RUA, HOSPITAL, NECROTERIO, PORAO] }),
    ...rotas,
  });
  const aoMudarCenas = vi.fn();
  const enviar = vi.fn((): Promise<RespostaDoComando> =>
    Promise.resolve({ ok: true, eventos: [] }),
  );
  render(
    <ToastProvider>
      <MapaUpload
        campanhaId="cmp_1"
        mapaNaMesa={mapa}
        enviar={enviar}
        aoMudarCenas={aoMudarCenas}
      />
    </ToastProvider>,
  );
  return { chamadas, aoMudarCenas, enviar };
}

const nomesNaLista = () =>
  within(screen.getByRole('region', { name: 'Cenas do caso' }))
    .getAllByRole('listitem')
    .map((li) => li.querySelector('b')?.textContent);

describe('árvore de cenas (issue 229)', () => {
  it('mostra a árvore com selos e recolhe as subcenas', async () => {
    naArvore();
    expect(await screen.findByText('Necrotério')).toBeDefined();
    expect(nomesNaLista()).toEqual(['Rua', 'Hospital', 'Necrotério', 'Porão']);
    expect(screen.getByText('Exploração')).toBeDefined();
    expect(screen.getByText('Na mesa')).toBeDefined();

    const recolher = screen.getByRole('button', { name: 'Recolher as subcenas de Rua' });
    expect(recolher.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(recolher);
    expect(nomesNaLista()).toEqual(['Rua', 'Porão']);
    fireEvent.click(screen.getByRole('button', { name: 'Abrir as subcenas de Rua' }));
    expect(nomesNaLista()).toEqual(['Rua', 'Hospital', 'Necrotério', 'Porão']);
  });

  it('o + de uma cena abre a Nova cena já dentro dela', async () => {
    naArvore();
    fireEvent.click(await screen.findByRole('button', { name: 'Nova subcena em Hospital' }));
    const modal = await screen.findByRole('dialog', { name: 'Nova cena' });
    expect(
      within(modal).getByLabelText<HTMLSelectElement>('Dentro de qual cena? (opcional)').value,
    ).toBe('map_1');
  });

  it('editar: renomeia, troca o tipo e muda de pai, sem oferecer a própria cena nem as de dentro', async () => {
    const editada = {
      ...HOSPITAL,
      nome: 'Hospital Velho',
      tipo: 'exploracao' as const,
      paiId: 'map_porao',
    };
    const { chamadas, aoMudarCenas } = naArvore({
      'PATCH /api/campanhas/cmp_1/mapas/map_1': json(200, { mapa: editada }),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Hospital' }));
    const modal = await screen.findByRole('dialog', { name: 'Editar cena · Hospital' });
    const pai = within(modal).getByLabelText<HTMLSelectElement>('Dentro de qual cena?');
    expect([...pai.options].map((o) => o.value)).toEqual(['', 'map_rua', 'map_porao']);
    expect(pai.value).toBe('map_rua');

    fireEvent.change(within(modal).getByLabelText('Nome da cena'), {
      target: { value: '  Hospital Velho ' },
    });
    fireEvent.click(
      within(modal).getByRole('button', { name: 'Exploração / fachada (sem grade)' }),
    );
    fireEvent.change(pai, { target: { value: 'map_porao' } });
    fireEvent.click(within(modal).getByRole('button', { name: 'Salvar cena' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(chamadas.find((c) => c.metodo === 'PATCH')?.corpo).toEqual({
      nome: 'Hospital Velho',
      tipo: 'exploracao',
      paiId: 'map_porao',
    });
    expect(nomesNaLista()).toEqual(['Rua', 'Porão', 'Hospital Velho', 'Necrotério']);
    expect(aoMudarCenas).toHaveBeenCalled();
  });

  it('editar sem mudar nada só fecha; nome vazio não sai', async () => {
    const { chamadas } = naArvore();
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Porão' }));
    const modal = await screen.findByRole('dialog', { name: 'Editar cena · Porão' });
    fireEvent.change(within(modal).getByLabelText('Nome da cena'), { target: { value: '  ' } });
    fireEvent.click(within(modal).getByRole('button', { name: 'Salvar cena' }));
    expect(await within(modal).findByText('Dê um nome à cena.')).toBeDefined();
    fireEvent.change(within(modal).getByLabelText('Nome da cena'), { target: { value: 'Porão' } });
    fireEvent.click(within(modal).getByRole('button', { name: 'Salvar cena' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(chamadas.some((c) => c.metodo === 'PATCH')).toBe(false);
  });

  it('apagar uma cena com subcenas avisa, e as subcenas sobem um nível', async () => {
    const { aoMudarCenas } = naArvore(
      { 'DELETE /api/campanhas/cmp_1/mapas/map_rua': json(204) },
      { ...MAPA, id: 'map_porao' },
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Apagar Rua' }));
    const confirmar = await screen.findByRole('dialog', { name: 'Apagar Rua?' });
    expect(within(confirmar).getByText(/A subcena dela sobe um nível/)).toBeDefined();
    fireEvent.click(within(confirmar).getByRole('button', { name: 'Apagar' }));
    await waitFor(() => {
      expect(nomesNaLista()).toEqual(['Hospital', 'Necrotério', 'Porão']);
    });
    expect(aoMudarCenas).toHaveBeenCalled();
  });

  it('cena de exploração na mesa: sem ajuste de grade', async () => {
    naArvore({}, { ...MAPA, tipo: 'exploracao' });
    await screen.findByText('Necrotério');
    expect(screen.queryByRole('button', { name: 'Ajustar grade da cena ativa' })).toBeNull();
  });
});

describe('grupo dividido (issue 233)', () => {
  it('cada cena mostra quem está nela; trocar vira "Ir para esta cena"; cena ocupada não se apaga', async () => {
    servidor({
      'GET /api/campanhas/cmp_1/mapas': json(200, { mapas: [RUA, HOSPITAL, NECROTERIO, PORAO] }),
    });
    const enviadas: ComandoDaMesa[] = [];
    const enviar = vi.fn((comando: ComandoDaMesa): Promise<RespostaDoComando> => {
      enviadas.push(comando);
      return Promise.resolve({ ok: true, eventos: [] });
    });
    render(
      <ToastProvider>
        <MapaUpload
          campanhaId="cmp_1"
          mapaNaMesa={MAPA}
          enviar={enviar}
          dividido
          jogadoresPorCena={
            new Map([['map_porao', [{ id: 'usr_bia', nome: 'Bia Souza', papel: 'jogador' }]]])
          }
        />
      </ToastProvider>,
    );

    await screen.findByText('Necrotério');
    expect(screen.getByText('Você está aqui')).toBeDefined();
    expect(screen.queryByText('Na mesa')).toBeNull();
    expect(screen.getByRole('group', { name: 'Nesta cena: Bia Souza' })).toBeDefined();
    // O porão tem gente: não se apaga; a rua, vazia, sim.
    expect(screen.queryByRole('button', { name: 'Apagar Porão' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Apagar Rua' })).toBeDefined();

    const [primeiro] = screen.getAllByRole('button', { name: 'Ir para esta cena' });
    if (!primeiro) throw new Error('sem botão');
    fireEvent.click(primeiro);
    await waitFor(() => {
      expect(enviadas).toContainEqual({ type: 'map.activate', mapaId: 'map_rua' });
    });
  });
});
