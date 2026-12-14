import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { RegistroDeTeste } from '@membrana/shared';
import { Resultado } from './Resultado.tsx';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const REGISTRO: RegistroDeTeste = {
  id: 'tst_1',
  campanhaId: 'cmp_1',
  personagemId: 'chr_1',
  personagemNome: 'Davi',
  autor: { id: 'usr_1', nome: 'Gui' },
  periciaId: 'percepcao',
  atributo: 'mente',
  origem: 'virtual',
  resultado: {
    dados: [
      { papel: 'atributo', tipo: 'd6', valor: 5, descartado: false },
      { papel: 'pericia', tipo: 'd6', valor: 4, descartado: false },
    ],
    total: 9,
    dt: 10,
    ra: 5,
    rb: 4,
    veredito: 'falha',
    informado: true,
  },
  falhaCritica: null,
  efeitos: [],
  em: '2026-11-28T15:00:00.000Z',
};

describe('Resultado', () => {
  it('fecha automaticamente após o tempo limite', () => {
    vi.useFakeTimers();
    const aoFechar = vi.fn();

    render(
      <Resultado
        registro={REGISTRO}
        papel="jogador"
        nomesDePersonagens={{ chr_1: 'Davi' }}
        aoFechar={aoFechar}
      />,
    );

    act(() => {
      vi.advanceTimersByTime(7999);
    });
    expect(aoFechar).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(aoFechar).toHaveBeenCalledTimes(1);
  });

  it('pausa o tempo limite enquanto o mouse estiver sobre o card', () => {
    vi.useFakeTimers();
    const aoFechar = vi.fn();

    render(
      <Resultado
        registro={REGISTRO}
        papel="jogador"
        nomesDePersonagens={{ chr_1: 'Davi' }}
        aoFechar={aoFechar}
        tempoLimiteMs={5000}
      />,
    );

    const cartao = screen.getByRole('region', { name: 'Resultado do teste na mesa' });
    fireEvent.mouseEnter(cartao);

    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(aoFechar).not.toHaveBeenCalled();

    fireEvent.mouseLeave(cartao);
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(aoFechar).toHaveBeenCalledTimes(1);
  });
});

describe('Resultado sem DT (teste livre), para o mestre', () => {
  const LIVRE: RegistroDeTeste = {
    ...REGISTRO,
    resultado: {
      ...REGISTRO.resultado,
      dt: null,
      veredito: 'pendente',
    } as RegistroDeTeste['resultado'],
  };

  function montar() {
    const enviar = vi.fn(() => Promise.resolve({ ok: true as const, eventos: [] }));
    render(
      <Resultado
        registro={LIVRE}
        papel="mestre"
        nomesDePersonagens={{}}
        aoFechar={vi.fn()}
        enviar={enviar}
      />,
    );
    return { enviar };
  }

  it('pede a DT ao mestre em vez de dizer que ele mesmo está sendo aguardado', () => {
    montar();
    expect(screen.queryByText(/Aguardando o mestre/)).toBeNull();
    expect(screen.getByText(/Escolha a DT/)).toBeDefined();
  });

  it('a escala do livro num clique, cada DT dizendo se o total passa', () => {
    const { enviar } = montar();
    const escala = screen.getByRole('group', { name: 'DT do teste' });
    // Total 9: passa na Exige atenção (8), falha na Difícil (10).
    expect(screen.getByRole('button', { name: 'DT 8 · Exige atenção: passa' })).toBeDefined();
    const dificil = screen.getByRole('button', { name: 'DT 10 · Difícil: falha' });
    expect(escala.contains(dificil)).toBe(true);
    fireEvent.click(dificil);
    expect(enviar).toHaveBeenCalledWith({ type: 'test.judge', testeId: 'tst_1', dt: 10 });
  });

  it('outra DT, fora da escala, continua possível', () => {
    montar();
    expect(screen.getByRole('spinbutton', { name: 'Outra DT' })).toBeDefined();
  });
});
