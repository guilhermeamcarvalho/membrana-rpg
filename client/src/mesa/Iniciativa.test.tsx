// A iniciativa rolada por cada um antes do combate: o jogador rola online ou informa o total dos
// dados físicos; o mestre vê todos, começa mesmo assim ou cancela.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type {
  ComandoDaMesa,
  IniciativaEmAndamento,
  RespostaDoComando,
  VagaDeIniciativa,
} from '@membrana/shared';
import { ToastProvider } from '../ui/index.ts';
import { JanelaDeIniciativa, vagasQueRolo } from './Iniciativa.tsx';
import { textoDaIniciativa } from './Registro.tsx';

afterEach(cleanup);

function vaga(
  idDoParticipante: string,
  nome: string,
  extra: Partial<VagaDeIniciativa> & { donoId?: string | null; personagemId?: string | null } = {},
): VagaDeIniciativa {
  const { donoId = null, personagemId = null, ...resto } = extra;
  return {
    participante: {
      id: idDoParticipante,
      tipo: donoId ? 'jogador' : 'npc',
      nome,
      tokenId: null,
      donoId,
      personagemId,
      oculto: false,
      incapacitado: false,
      condicoes: [],
    },
    pronto: false,
    rolagem: null,
    ...resto,
  };
}

const INICIATIVA: IniciativaEmAndamento = {
  modo: 'assistido',
  vagas: [
    vaga('p_davi', 'Davi', { donoId: 'usr_1', personagemId: 'chr_davi', dados: ['d8', 'd6'] }),
    vaga('p_eva', 'Eva', { donoId: 'usr_2', personagemId: 'chr_eva', pronto: true }),
    vaga('p_zumbi', 'Zumbi', {
      dados: ['d6', 'd4'],
      pronto: true,
      rolagem: { total: 7, origem: 'online', dados: [4, 3] },
    }),
  ],
};

function abrir(mestre: boolean, meuId = 'usr_1', resposta: RespostaDoComando = { ok: true }) {
  const enviar = vi.fn<(c: ComandoDaMesa) => Promise<RespostaDoComando>>(() =>
    Promise.resolve(resposta),
  );
  const aoRolarOnline = vi.fn();
  render(
    <ToastProvider>
      <JanelaDeIniciativa
        open
        onClose={() => undefined}
        iniciativa={INICIATIVA}
        mestre={mestre}
        meuId={meuId}
        meuPersonagemId={mestre ? null : 'chr_davi'}
        enviar={enviar}
        aoRolarOnline={aoRolarOnline}
      />
    </ToastProvider>,
  );
  return Object.assign(enviar, { aoRolarOnline });
}

describe('vagasQueRolo', () => {
  it('o mestre rola todas; o jogador só as dos personagens dele', () => {
    expect(vagasQueRolo(INICIATIVA, true, 'usr_9', null)).toHaveLength(3);
    expect(
      vagasQueRolo(INICIATIVA, false, 'usr_1', 'chr_davi').map((v) => v.participante.nome),
    ).toEqual(['Davi']);
  });
});

describe('JanelaDeIniciativa do jogador', () => {
  it('mostra a própria vaga com os dados e os outros só como rolou ou rolando', () => {
    abrir(false);
    const minhas = screen.getByRole('list', { name: 'Iniciativas que você rola' });
    expect(within(minhas).getByText('Davi')).toBeDefined();
    expect(within(minhas).getByText('Físico d8 + Percepção d6')).toBeDefined();
    expect(within(minhas).getByText('Falta rolar')).toBeDefined();
    const outros = screen.getByRole('list', { name: 'Iniciativa dos outros' });
    expect(within(outros).getAllByText('Rolou')).toHaveLength(2);
    expect(screen.getByText(/2 de 3 prontos/)).toBeDefined();
    // Só o mestre começa ou cancela.
    expect(screen.queryByRole('button', { name: /Começar/ })).toBeNull();
  });

  it('rola online', async () => {
    const enviar = abrir(false);
    fireEvent.click(screen.getByRole('button', { name: 'Rolar online a iniciativa de Davi' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'combat.rollInitiative',
        participanteId: 'p_davi',
      });
    });
  });

  it('informa o total dos dados físicos, só entre 2 e 24', async () => {
    const enviar = abrir(false);
    const campo = screen.getByLabelText('Total dos dados físicos de Davi');
    const informar = screen.getByRole('button', { name: 'Informar' });
    fireEvent.change(campo, { target: { value: '30' } });
    expect((informar as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(campo, { target: { value: '13' } });
    fireEvent.click(informar);
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'combat.rollInitiative',
        participanteId: 'p_davi',
        valor: 13,
      });
    });
  });

  it('mostra o aviso quando o servidor recusa', async () => {
    abrir(false, 'usr_1', { ok: false, motivo: 'A iniciativa já foi para o combate.' });
    fireEvent.click(screen.getByRole('button', { name: 'Rolar online a iniciativa de Davi' }));
    expect(await screen.findByText('A iniciativa já foi para o combate.')).toBeDefined();
  });
});

describe('JanelaDeIniciativa do mestre', () => {
  it('vê o valor de todos, começa mesmo assim e cancela', async () => {
    const enviar = abrir(true, 'usr_9');
    const minhas = screen.getByRole('list', { name: 'Iniciativas que você rola' });
    expect(within(minhas).getByText('7 (4 + 3)')).toBeDefined();
    // Quem já rolou mostra só o resultado; corrigir fica atrás de um botão.
    expect(within(minhas).queryByLabelText('Total dos dados físicos de Zumbi')).toBeNull();
    expect(within(minhas).getAllByRole('button', { name: /^Rolar online/ })).toHaveLength(2);
    expect(screen.getByText(/rola online a iniciativa de quem ainda não rolou/)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Começar mesmo assim' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'combat.startNow' });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar combate' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'combat.cancelInitiative' });
    });
  });

  it('avisa quando não dá para começar', async () => {
    abrir(true, 'usr_9', { ok: false, motivo: 'Sem iniciativa.' });
    fireEvent.click(screen.getByRole('button', { name: 'Começar mesmo assim' }));
    expect(await screen.findByText('Sem iniciativa.')).toBeDefined();
  });
});

describe('corrigir a iniciativa', () => {
  it('abre o campo só ao pedir, salva o valor e fecha', async () => {
    const enviar = abrir(true, 'usr_9');
    fireEvent.click(screen.getByRole('button', { name: 'Corrigir a iniciativa de Zumbi' }));
    const campo = screen.getByLabelText('Total dos dados físicos de Zumbi');
    expect(
      screen.getByRole('button', { name: 'Rolar online a iniciativa de Zumbi' }).textContent,
    ).toContain('Rolar de novo');
    fireEvent.change(campo, { target: { value: '11' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'combat.rollInitiative',
        participanteId: 'p_zumbi',
        valor: 11,
      });
    });
    await waitFor(() => {
      expect(screen.queryByLabelText('Total dos dados físicos de Zumbi')).toBeNull();
    });
  });

  it('cancelar fecha sem mandar nada', () => {
    const enviar = abrir(true, 'usr_9');
    fireEvent.click(screen.getByRole('button', { name: 'Corrigir a iniciativa de Zumbi' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByLabelText('Total dos dados físicos de Zumbi')).toBeNull();
    expect(enviar).not.toHaveBeenCalled();
  });

  it('rolar online avisa quem mostra a animação', () => {
    const enviar = abrir(false);
    fireEvent.click(screen.getByRole('button', { name: 'Rolar online a iniciativa de Davi' }));
    expect(enviar.aoRolarOnline.mock.calls[0]?.[0]).toMatchObject({
      participante: { id: 'p_davi' },
    });
  });
});

describe('textoDaIniciativa', () => {
  it('mostra os dados online ou que foram dados físicos', () => {
    expect(
      textoDaIniciativa({
        participanteId: 'p_davi',
        nome: 'Davi',
        total: 14,
        origem: 'online',
        dados: [8, 6],
        oculto: false,
      }),
    ).toBe('Davi: 14 (8 + 6)');
    expect(
      textoDaIniciativa({
        participanteId: 'p_eva',
        nome: 'Eva',
        total: 9,
        origem: 'informada',
        oculto: false,
      }),
    ).toBe('Eva: 9 (dados físicos)');
  });
});
