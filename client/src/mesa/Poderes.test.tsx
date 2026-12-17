import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  fichaDoDavi,
  type EstadoDoCombate,
  type FichaOp2,
  type ParticipanteDoCombate,
} from '@membrana/shared';
import { ToastProvider } from '../ui/index.ts';
import { JanelaDePoderes } from './Poderes.tsx';

afterEach(cleanup);

const PARTICIPANTE: Omit<
  ParticipanteDoCombate,
  'id' | 'tipo' | 'nome' | 'donoId' | 'personagemId'
> = { tokenId: null, iniciativa: 10, oculto: false, incapacitado: false, condicoes: [] };

const COMBATE: EstadoDoCombate = {
  ativo: true,
  rodada: 1,
  turnoIndex: 0,
  participantes: [
    {
      ...PARTICIPANTE,
      id: 'p_davi',
      tipo: 'jogador',
      nome: 'Davi',
      donoId: 'usr_bia',
      personagemId: 'chr_davi',
    },
    {
      ...PARTICIPANTE,
      id: 'p_zumbi',
      tipo: 'npc',
      nome: 'Zumbi',
      donoId: null,
      personagemId: null,
    },
    {
      ...PARTICIPANTE,
      id: 'p_vulto',
      tipo: 'npc',
      nome: 'Vulto',
      donoId: null,
      personagemId: null,
    },
  ],
};

function abrir(ficha: FichaOp2, combate: EstadoDoCombate | null = null) {
  const enviar = vi.fn().mockResolvedValue({ ok: true });
  const fechar = vi.fn();
  render(
    <ToastProvider>
      <JanelaDePoderes
        open
        onClose={fechar}
        ficha={ficha}
        personagemId="chr_davi"
        combate={combate}
        enviar={enviar}
      />
    </ToastProvider>,
  );
  return { enviar, fechar };
}

describe('usar poderes pela mesa (Cap. 6)', () => {
  it('mostra o custo e usa o poder; os do ataque dizem onde ficam', async () => {
    const { enviar, fechar } = abrir({
      ...fichaDoDavi(),
      poderes: ['pele-de-cicatriz', 'furia-rubra', 'passo-lento', 'toque-do-tempo'],
    });
    expect(screen.getAllByText(/Ação \+ 2 PD/).length).toBeGreaterThan(0);
    expect(screen.getByText('Aparece na janela da reação quando você for atacado.')).toBeTruthy();
    expect(screen.getByText('Escolha Toque do tempo entre os ataques.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Usar Toque do tempo' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Usar Fúria rubra' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'power.use',
        poderId: 'furia-rubra',
        personagemId: 'chr_davi',
      });
    });
    expect(fechar).toHaveBeenCalled();
  });

  it('sem PD, o botão trava e diz por quê', () => {
    abrir({ ...fichaDoDavi(), pd: 0, poderes: ['faisca'] });
    expect(screen.getByRole('button', { name: 'Usar Faísca' })).toHaveProperty('disabled', true);
    expect(screen.getByText('Sem PD suficiente: Faísca custa 1 PD.')).toBeTruthy();
  });

  it('Faísca no combate: escolhe um alvo, ou o aparelho', async () => {
    const { enviar } = abrir({ ...fichaDoDavi(), poderes: ['faisca'] }, COMBATE);
    fireEvent.click(screen.getByRole('button', { name: 'Usar Faísca' }));
    fireEvent.click(screen.getByLabelText('Zumbi'));
    expect(screen.getByLabelText('Vulto')).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', { name: 'Usar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'power.use',
        poderId: 'faisca',
        personagemId: 'chr_davi',
        alvos: ['p_zumbi'],
      });
    });
  });

  it('Descarga: todos na área, aliados inclusive', async () => {
    const { enviar } = abrir(
      { ...fichaDoDavi(), nex: 3, poderes: ['faisca', 'desvio', 'descarga'] },
      COMBATE,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Usar Descarga' }));
    fireEvent.click(screen.getByLabelText('Zumbi'));
    fireEvent.click(screen.getByLabelText('Davi'));
    fireEvent.click(screen.getByRole('button', { name: 'Usar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith(
        expect.objectContaining({ poderId: 'descarga', alvos: ['p_zumbi', 'p_davi'] }),
      );
    });
  });
});
