import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ComandoDaMesa, MapaNaMesa, RespostaDoComando } from '@membrana/shared';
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
  vi.stubGlobal(
    'fetch',
    servidor({
      'GET /api/campanhas/cmp_1/mapas': () => json({ mapas: [] }),
    }),
  );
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
