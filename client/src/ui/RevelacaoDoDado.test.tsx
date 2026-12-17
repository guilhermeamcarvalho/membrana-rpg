import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { RegistroDeTeste } from '@membrana/shared';
import { ProvedorDados3d } from '../dados3d/index.ts';
import {
  RevelacaoDoDado,
  revelacaoDaIniciativa,
  revelacaoDaRolagem,
  revelacaoDoTeste,
} from './RevelacaoDoDado.tsx';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const registro = (origem: 'virtual' | 'fisico' = 'virtual'): RegistroDeTeste => ({
  id: 'tst_1',
  personagemId: 'chr_1',
  personagemNome: 'Davi',
  campanhaId: 'cmp_1',
  autor: { id: 'usr_1', nome: 'Bia' },
  periciaId: 'luta',
  atributo: 'fisico',
  origem,
  resultado: {
    dados: [
      { tipo: 'd6', valor: 2, papel: 'atributo', descartado: false },
      { tipo: 'd4', valor: 1, papel: 'pericia', descartado: false },
    ],
    total: 3,
    dt: 7,
    ra: 2,
    rb: 1,
    veredito: 'falha',
    informado: origem === 'fisico',
  },
  falhaCritica: null,
  efeitos: [],
  em: '2026-11-27T12:00:00.000Z',
});

describe('RevelacaoDoDado', () => {
  it('gira, para no total e anuncia o veredito com a DT', () => {
    render(<RevelacaoDoDado revelacao={revelacaoDoTeste(registro())} aoFechar={vi.fn()} />);
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('');

    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(status.textContent).toBe('Luta · Físico: 3, Falha contra DT 7');
    expect(screen.getByText('Falha')).toBeDefined();
    expect(screen.getByText('DT 7')).toBeDefined();
    expect(screen.getByRole('img', { name: 'd4 de perícia: 1', hidden: true })).toBeDefined();
  });

  it('dados físicos aparecem direto, sem giro', () => {
    render(<RevelacaoDoDado revelacao={revelacaoDoTeste(registro('fisico'))} aoFechar={vi.fn()} />);
    expect(screen.getByRole('status').textContent).toBe('Luta · Físico: 3, Falha contra DT 7');
  });

  it('rolagem livre mostra o total e cada dado, sem veredito', () => {
    const revelacao = revelacaoDaRolagem({
      chave: 1,
      expressao: '2d6+1',
      dados: [3, 5],
      total: 9,
    });
    render(<RevelacaoDoDado revelacao={revelacao} aoFechar={vi.fn()} />);
    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(screen.getByRole('status').textContent).toBe('2d6+1: 9');
    expect(screen.getByRole('img', { name: 'd6 de atributo: 5', hidden: true })).toBeDefined();
    expect(screen.queryByText(/DT/)).toBeNull();
  });

  it('rolagem secreta (/rs) exibe selo discreto de Rolagem secreta', () => {
    const revelacao = revelacaoDaRolagem({
      chave: 2,
      expressao: 'd20',
      dados: [18],
      total: 18,
      secreta: true,
    });
    render(<RevelacaoDoDado revelacao={revelacao} aoFechar={vi.fn()} />);
    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(screen.getByText('Rolagem secreta')).toBeDefined();
  });

  it('com WebGL ativo, aguarda o assentamento 3D (ou limite de segurança) antes de mostrar o resultado', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
      (() => ({})) as unknown as HTMLCanvasElement['getContext'],
    );
    const revelacao = revelacaoDaRolagem({
      chave: 99,
      expressao: '2d6',
      dados: [4, 5],
      total: 9,
      secreta: true,
    });

    render(
      <ProvedorDados3d>
        <RevelacaoDoDado revelacao={revelacao} aoFechar={vi.fn()} />
      </ProvedorDados3d>,
    );

    // Enquanto os dados 3D rolam no palco, o cartão central ainda não cobre a tela.
    expect(screen.queryByRole('region', { name: 'Resultado da rolagem' })).toBeNull();

    act(() => {
      vi.advanceTimersByTime(4600);
    });

    expect(screen.getByRole('status').textContent).toBe('2d6: 9');
    expect(screen.getByText('Rolagem secreta')).toBeDefined();
  });

  it('some sozinho depois de alguns segundos, e antes com Esc ou um clique', () => {
    const aoFechar = vi.fn();
    const { unmount } = render(
      <RevelacaoDoDado revelacao={revelacaoDoTeste(registro())} aoFechar={aoFechar} />,
    );
    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect(aoFechar).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(4600);
    });
    expect(aoFechar).toHaveBeenCalledTimes(1);
    unmount();

    const porTecla = vi.fn();
    render(<RevelacaoDoDado revelacao={revelacaoDoTeste(registro())} aoFechar={porTecla} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(porTecla).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('Clique ou Esc para fechar'));
    expect(porTecla).toHaveBeenCalledTimes(2);
  });

  it('fecha automaticamente mesmo com o cursor sobre o quadrado central', () => {
    const aoFechar = vi.fn();
    render(<RevelacaoDoDado revelacao={revelacaoDoTeste(registro())} aoFechar={aoFechar} />);

    fireEvent.mouseEnter(screen.getByRole('region', { name: 'Resultado da rolagem' }));

    act(() => {
      vi.advanceTimersByTime(700);
    });
    act(() => {
      vi.advanceTimersByTime(4600);
    });
    expect(aoFechar).toHaveBeenCalledTimes(1);
  });
});

describe('revelacaoDaIniciativa', () => {
  it('Físico e Percepção com o tipo de cada dado; sem tipo conhecido, só o número', () => {
    const r = revelacaoDaIniciativa({
      chave: 'p_davi',
      nome: 'Davi',
      tipos: ['d8', 'd3'],
      dados: [5, 2],
      total: 7,
    });
    expect(r.titulo).toBe('Iniciativa · Davi');
    expect(r.girar).toBe(true);
    expect(r.dados.map((d) => [d.tipo, d.valor, d.rotulo])).toEqual([
      ['d8', 5, 'Físico'],
      [null, 2, 'Percepção'],
    ]);
    const semTipos = revelacaoDaIniciativa({
      chave: 'x',
      nome: 'Zumbi',
      tipos: undefined,
      dados: [1, 1],
      total: 2,
    });
    expect(semTipos.dados.map((d) => d.tipo)).toEqual([null, null]);
  });
});
