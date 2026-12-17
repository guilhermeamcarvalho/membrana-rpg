import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { EstadoDoCombate, ParticipanteDoCombate, RitualAtivo } from '@membrana/shared';
import { ToastProvider } from '../ui/index.ts';
import { RituaisAtivosNoCombate } from './RituaisAtivos.tsx';

afterEach(cleanup);

const BASE: Omit<ParticipanteDoCombate, 'id' | 'tipo' | 'nome' | 'donoId' | 'personagemId'> = {
  tokenId: null,
  iniciativa: 10,
  oculto: false,
  incapacitado: false,
  condicoes: [],
};

const ATIVO: RitualAtivo = {
  id: 'rat_1',
  ritualId: 'localizacao',
  ritualNome: 'Localização',
  participanteId: 'p_davi',
  personagemId: 'chr_davi',
  nome: 'Davi',
  duracao: 'sustentada',
  desdeRodada: 1,
  sustentadoNaRodada: 1,
  total: null,
};

const COMBATE: EstadoDoCombate = {
  ativo: true,
  rodada: 2,
  turnoIndex: 0,
  participantes: [
    {
      ...BASE,
      id: 'p_davi',
      tipo: 'jogador',
      nome: 'Davi',
      donoId: 'usr_bia',
      personagemId: 'chr_davi',
    },
    { ...BASE, id: 'p_zumbi', tipo: 'npc', nome: 'Zumbi', donoId: null, personagemId: null },
  ],
  rituaisAtivos: [
    ATIVO,
    {
      ...ATIVO,
      id: 'rat_2',
      ritualId: 'terceiro-olho',
      ritualNome: 'Terceiro olho',
      duracao: 'cena',
    },
  ],
};

function abrir(combate: EstadoDoCombate, quem: { mestre?: boolean; meuId?: string } = {}) {
  const enviar = vi.fn().mockResolvedValue({ ok: true });
  render(
    <ToastProvider>
      <RituaisAtivosNoCombate
        combate={combate}
        mestre={quem.mestre ?? false}
        meuId={quem.meuId ?? 'usr_bia'}
        meuPersonagemId={quem.meuId ? null : 'chr_davi'}
        enviar={enviar}
      />
    </ToastProvider>,
  );
  return enviar;
}

describe('rituais ativos no painel (Cap. 6)', () => {
  it('lista os ativos; quem conjurou sustenta na vez e encerra', async () => {
    const enviar = abrir(COMBATE);
    expect(screen.getByText(/Ainda não sustentado nesta rodada/)).toBeTruthy();
    expect(screen.getByText(/até o fim da cena/)).toBeTruthy();
    // O de cena não tem Sustentar.
    expect(screen.queryByRole('button', { name: 'Sustentar Terceiro olho' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sustentar Localização' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'ritual.sustain', ativoId: 'rat_1' });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Encerrar Terceiro olho' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'ritual.end', ativoId: 'rat_2' });
    });
  });

  it('fora da vez ou já sustentado, o botão trava; outro jogador só vê', () => {
    abrir({ ...COMBATE, turnoIndex: 1 });
    expect(screen.getByRole('button', { name: 'Sustentar Localização' })).toHaveProperty(
      'disabled',
      true,
    );
    cleanup();
    abrir({ ...COMBATE, rituaisAtivos: [{ ...ATIVO, sustentadoNaRodada: 2 }] });
    expect(screen.getByText('Sustentado nesta rodada.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sustentar Localização' })).toHaveProperty(
      'disabled',
      true,
    );
    cleanup();
    abrir(COMBATE, { meuId: 'usr_caio' });
    expect(screen.getByText('Localização')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Sustentar|Encerrar/ })).toBeNull();
  });

  it('dano em quem sustenta: a jogadora rola a Disciplina; o mestre marca o que foi na mão', async () => {
    const comPedido = {
      ...COMBATE,
      sustentacao: [{ id: 'sus_1', participanteId: 'p_davi', nome: 'Davi', dano: 7, dt: 10 }],
    };
    abrir(comPedido);
    expect(
      screen.getByText(/Davi sofreu 7 de dano sustentando um ritual: Disciplina DT 10/),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Rolar Disciplina' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Falhou' })).toBeNull();
    cleanup();
    const enviar = abrir(comPedido, { mestre: true, meuId: 'usr_ana' });
    expect(screen.queryByRole('button', { name: 'Rolar Disciplina' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Falhou' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'ritual.concentrate',
        pedidoId: 'sus_1',
        passou: false,
      });
    });
  });

  it('sem rituais ativos nem Disciplina pendente, nada aparece', () => {
    abrir({ ...COMBATE, rituaisAtivos: [] });
    expect(screen.queryByLabelText('Rituais ativos')).toBeNull();
  });
});
