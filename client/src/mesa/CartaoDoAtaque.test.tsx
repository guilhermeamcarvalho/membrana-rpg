import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type {
  AtaqueNoCombate,
  EstadoDoCombate,
  ParticipanteDoCombate,
  UltimoAtaque,
} from '@membrana/shared';
import { ToastProvider } from '../ui/index.ts';
import { CartaoDoAtaque } from './CartaoDoAtaque.tsx';
import type { ReacaoAoAtaque } from './useReacaoAoAtaque.ts';

afterEach(cleanup);

const BASE: ParticipanteDoCombate = {
  id: 'p_clara',
  tipo: 'jogador',
  nome: 'Clara',
  tokenId: null,
  donoId: 'usr_clara',
  personagemId: 'chr_clara',
  iniciativa: 12,
  oculto: false,
  incapacitado: false,
  condicoes: [],
};

const ATAQUE: AtaqueNoCombate = {
  id: 'atq_1',
  atacanteId: 'p_clara',
  alvoId: 'p_bia',
  arma: { nome: 'Canivete', base: 'RA', bonus: 1, alcance: 'corpo', quadrados: 1, dispersa: false },
  distancia: 1.3,
  metade: false,
  bonusDano: 0,
  fracoAoElemento: false,
  cobertura: false,
  reacoes: ['esquivar', 'revidar', 'nenhuma'],
  fase: 'reacao',
};

const ULTIMO: UltimoAtaque = {
  ataqueId: 'atq_1',
  atacanteId: 'p_clara',
  atacanteNome: 'Clara',
  alvoId: 'p_bia',
  alvoNome: 'Bia',
  arma: 'Canivete',
  periciaDoAtaque: 'luta',
  reacao: 'esquivar',
  ataque: {
    total: 6,
    ra: 4,
    rb: 2,
    veredito: 'pendente',
    dados: [
      { tipo: 'd6', valor: 4, descartado: false },
      { tipo: 'd4', valor: 2, descartado: false },
    ],
  },
  defesa: {
    total: 9,
    ra: 5,
    rb: 4,
    veredito: 'sucesso',
    dados: [
      { tipo: 'd8', valor: 5, descartado: false },
      { tipo: 'd6', valor: 4, descartado: false },
    ],
  },
  acertou: false,
  sofreId: null,
  sofreNome: null,
  dt: null,
  calculo: null,
  dano: 0,
  estado: 'sem-dano',
};

const combate = (extra: Partial<EstadoDoCombate>): EstadoDoCombate => ({
  ativo: true,
  rodada: 1,
  turnoIndex: 0,
  participantes: [
    BASE,
    { ...BASE, id: 'p_bia', nome: 'Bia', donoId: 'usr_bia', personagemId: 'chr_bia' },
  ],
  ...extra,
});

function abrir(
  c: EstadoDoCombate,
  quem: { mestre?: boolean; meuId?: string; meuPersonagemId?: string | null } = {},
) {
  const reacao: ReacaoAoAtaque = { adiada: null, noLugar: null, adiar: vi.fn(), abrir: vi.fn() };
  const enviar = vi.fn().mockResolvedValue({ ok: true });
  render(
    <ToastProvider>
      <CartaoDoAtaque
        combate={c}
        mestre={quem.mestre ?? false}
        meuId={quem.meuId ?? 'usr_rafael'}
        meuPersonagemId={quem.meuPersonagemId ?? null}
        reacao={reacao}
        enviar={enviar}
      />
    </ToastProvider>,
  );
  return { reacao, enviar };
}

describe('cartão do ataque', () => {
  it('durante: quem só assiste vê quem ataca quem e por quem a mesa espera, sem botões', () => {
    abrir(combate({ ataque: ATAQUE }));
    const cartao = screen.getByRole('region', { name: 'Ataque em andamento' });
    expect(cartao.textContent).toMatch(/Clara ataca Bia/);
    expect(cartao.textContent).toMatch(/Canivete · 1,3 quadrados/);
    expect(cartao.textContent).toMatch(/Esperando a reação de Bia…/);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('durante: quem joga com o alvo reage daqui', () => {
    const { reacao } = abrir(combate({ ataque: ATAQUE }), { meuId: 'usr_bia' });
    expect(screen.getByText('Escolha a sua reação.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reagir' }));
    expect(reacao.abrir).toHaveBeenCalledWith('atq_1');
  });

  it('durante: o mestre reage no lugar do jogador ou descarta', async () => {
    const { reacao, enviar } = abrir(combate({ ataque: ATAQUE }), { mestre: true, meuId: 'usr_m' });
    expect(screen.queryByRole('button', { name: 'Reagir' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Reagir no lugar' }));
    expect(reacao.abrir).toHaveBeenCalledWith('atq_1');
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'combat.attackCancel', ataqueId: 'atq_1' });
    });
  });

  it('depois: os dois lados, o desfecho com o porquê; o × fecha', () => {
    abrir(combate({ ultimoAtaque: ULTIMO }));
    const cartao = screen.getByRole('region', { name: 'Resultado do ataque' });
    expect(cartao.textContent).toMatch(/Clara → Bia · Canivete/);
    expect(cartao.textContent).toMatch(/Clara · Luta4 \+ 26/);
    expect(cartao.textContent).toMatch(/Bia · Esquiva5 \+ 49/);
    expect(screen.getByRole('status').textContent).toBe(
      'ErrouA esquiva de Bia venceu (9 contra 6).',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Fechar o resultado do ataque' }));
    expect(screen.queryByRole('region', { name: 'Resultado do ataque' })).toBeNull();
  });

  it('depois: o acerto mostra o cálculo e o que houve com o dano', () => {
    abrir(
      combate({
        ultimoAtaque: {
          ...ULTIMO,
          acertou: true,
          sofreId: 'p_bia',
          sofreNome: 'Bia',
          dano: 3,
          calculo: {
            base: 4,
            baseDe: 'RA',
            bonusArma: 1,
            bonusDano: 0,
            metade: false,
            protecao: null,
            fracoAoElemento: false,
            total: 3,
          },
          estado: 'esperando',
        },
      }),
    );
    expect(screen.getByRole('status').textContent).toBe('Acertou3 de dano em Bia.');
    expect(screen.getByText('(RA 4 + arma 1) → − proteção = 3')).toBeTruthy();
    expect(screen.getByText('Esperando o mestre aplicar o dano.')).toBeTruthy();
  });

  it('depois: o dardo Sonífero pede o Vigor do alvo; o mestre marca o que rolou na mão', async () => {
    const dardo = (resistencia?: { passou: boolean; total: number | null }) =>
      combate({
        ultimoAtaque: {
          ...ULTIMO,
          arma: 'Disparador de dardos',
          acertou: true,
          sofreId: 'p_bia',
          sofreNome: 'Bia',
          sonifero: resistencia ? { resistencia } : {},
        },
      });
    abrir(dardo(), { meuId: 'usr_bia', meuPersonagemId: 'chr_bia' });
    expect(screen.getByRole('status').textContent).toMatch(/Bia faz Vigor DT 10/);
    expect(screen.getByRole('button', { name: 'Rolar Vigor' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Passou' })).toBeNull();
    cleanup();

    const { enviar } = abrir(dardo(), { mestre: true, meuId: 'usr_m' });
    fireEvent.click(screen.getByRole('button', { name: 'Falhou' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'combat.soniferoResist',
        ataqueId: 'atq_1',
        passou: false,
      });
    });
    cleanup();

    abrir(dardo({ passou: false, total: 6 }), { mestre: true, meuId: 'usr_m' });
    expect(screen.getByRole('status').textContent).toMatch(/Bia falhou no Vigor \(6\): dorme/);
    expect(screen.queryByRole('button', { name: 'Falhou' })).toBeNull();
  });

  it('depois: o choque do Taser pede o Vigor DT 10 e aceita Falha crítica pelo mestre', async () => {
    const taser = (resistencia?: {
      passou: boolean;
      falhaCritica?: boolean;
      total: number | null;
    }) =>
      combate({
        ultimoAtaque: {
          ...ULTIMO,
          arma: 'Taser',
          acertou: true,
          sofreId: 'p_bia',
          sofreNome: 'Bia',
          taser: resistencia ? { resistencia } : {},
        },
      });
    abrir(taser(), { meuId: 'usr_bia', meuPersonagemId: 'chr_bia' });
    expect(screen.getByRole('status').textContent).toMatch(/Bia faz Vigor DT 10/);
    expect(screen.getByRole('button', { name: 'Rolar Vigor' })).toBeTruthy();
    cleanup();

    const { enviar } = abrir(taser(), { mestre: true, meuId: 'usr_m' });
    fireEvent.click(screen.getByRole('button', { name: 'Falha crítica' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'combat.taserResist',
        ataqueId: 'atq_1',
        passou: false,
        falhaCritica: true,
      });
    });
    cleanup();

    abrir(taser({ passou: false, falhaCritica: true, total: 2 }), { mestre: true, meuId: 'usr_m' });
    expect(screen.getByRole('status').textContent).toMatch(
      /Bia teve falha crítica no Vigor \(2\): fica Caído e Inconsciente/,
    );
  });
});
