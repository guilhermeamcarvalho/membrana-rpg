import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { json, MARTA, personagem, servidor } from '../../teste/apoio.tsx';
import { ToastProvider } from '../../ui/index.ts';
import { Grupo } from './Grupo.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Ações de grupo do mestre (#96)', () => {
  it('exibe PV e PD reais, envia sussurro, pede teste a todos e aplica dano/descanso de PD', async () => {
    const davi = personagem(
      { id: 'chr_davi' },
      { nome: 'Davi Rocha', pv: 9, pvMax: 12, pd: 7, pdMax: 12 },
    );
    servidor({
      'GET /api/personagens/chr_davi': json(200, { personagem: davi }),
    });
    const enviar = vi.fn().mockResolvedValue({ ok: true });

    render(
      <ToastProvider>
        <Grupo
          membros={[
            {
              id: MARTA.id,
              nome: MARTA.nome,
              papel: 'jogador',
            },
          ]}
          personagens={[
            { id: 'chr_davi', donoId: MARTA.id, nome: 'Davi Rocha', perfil: 'executor' },
          ]}
          online={[MARTA.id]}
          versaoPersonagens={{}}
          enviar={enviar}
        />
      </ToastProvider>,
    );

    expect(await screen.findByText('PV 9/12')).toBeDefined();
    expect(screen.getByText('PD 7/12')).toBeDefined();
    // PD em azul, como na ficha; as barras finas dizem o mesmo de relance.
    expect(screen.getByText('PD 7/12').className).toContain('blue');
    expect(
      screen.getByRole('meter', { name: 'PV de Davi Rocha' }).getAttribute('aria-valuenow'),
    ).toBe('9');
    expect(
      screen.getByRole('meter', { name: 'PD de Davi Rocha' }).getAttribute('aria-valuenow'),
    ).toBe('7');
    // A bolinha diz o que é.
    expect(
      screen.getByRole('img', { name: 'Jogador na mesa agora' }).getAttribute('title'),
    ).toMatch(/está na mesa/);

    // Sussurrar
    fireEvent.click(screen.getByRole('button', { name: 'Sussurrar para Davi Rocha' }));
    fireEvent.change(screen.getByLabelText('Mensagem secreta para Davi Rocha'), {
      target: { value: 'Você ouve passos atrás da porta.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'chat.send',
        texto: 'Você ouve passos atrás da porta.',
        para: MARTA.id,
      });
    });

    // Pedir teste a todos
    fireEvent.change(screen.getByLabelText('Perícia do teste em grupo'), {
      target: { value: 'ocultismo' },
    });
    // A DT começa vazia: sem ela, não dá para pedir.
    const dtDoGrupo = screen.getByLabelText<HTMLSelectElement>('DT do teste em grupo');
    expect(dtDoGrupo.value).toBe('');
    expect(screen.getByRole('button', { name: 'Pedir a todos' }).hasAttribute('disabled')).toBe(
      true,
    );
    fireEvent.change(dtDoGrupo, { target: { value: '10' } });
    fireEvent.click(screen.getByRole('button', { name: 'Pedir a todos' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'group.requestTest',
        periciaId: 'ocultismo',
        dt: 10,
      });
    });

    // Dano emocional e descanso
    fireEvent.click(screen.getByRole('button', { name: '−d4 PD' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'group.adjustPd', modo: 'd4' });
    });
    fireEvent.click(screen.getByRole('button', { name: '−d6 PD' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'group.adjustPd', modo: 'd6' });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Descanso (+2 PD)' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'group.adjustPd', modo: 'descanso' });
    });
  });

  it('sussurro só para jogador de verdade: o NPC do mestre não tem a opção', async () => {
    const davi = personagem({ id: 'chr_davi' }, { nome: 'Davi Rocha' });
    const vigia = personagem({ id: 'chr_vigia', donoId: 'usr_9' }, { nome: 'Vigia Noturno' });
    servidor({
      'GET /api/personagens/chr_davi': json(200, { personagem: davi }),
      'GET /api/personagens/chr_vigia': json(200, { personagem: vigia }),
    });
    render(
      <ToastProvider>
        <Grupo
          membros={[
            { id: 'usr_9', nome: 'Helena Duarte', papel: 'mestre' },
            { id: MARTA.id, nome: MARTA.nome, papel: 'jogador' },
          ]}
          personagens={[
            { id: 'chr_davi', donoId: MARTA.id, nome: 'Davi Rocha', perfil: 'executor' },
            { id: 'chr_vigia', donoId: 'usr_9', nome: 'Vigia Noturno', perfil: null },
          ]}
          online={[MARTA.id, 'usr_9']}
          versaoPersonagens={{}}
          enviar={vi.fn().mockResolvedValue({ ok: true })}
        />
      </ToastProvider>,
    );
    expect(await screen.findByRole('button', { name: 'Sussurrar para Davi Rocha' })).toBeDefined();
    expect(screen.getByText('Vigia')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Sussurrar para Vigia Noturno' })).toBeNull();
  });
});

describe('grupo dividido no painel Grupo (issue 233)', () => {
  it('a chave, o "Reunir" e, por jogador, onde ele está com ir e puxar', async () => {
    servidor({
      'GET /api/personagens/chr_davi': json(200, { personagem: personagem({ id: 'chr_davi' }) }),
    });
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    render(
      <ToastProvider>
        <Grupo
          membros={[{ id: MARTA.id, nome: MARTA.nome, papel: 'jogador' }]}
          personagens={[
            { id: 'chr_davi', donoId: MARTA.id, nome: 'Davi Rocha', perfil: 'executor' },
          ]}
          online={[MARTA.id]}
          versaoPersonagens={{}}
          enviar={enviar}
          divisao={{
            ligado: true,
            minhaCena: 'porao',
            cenaDe: () => 'rua',
            nomeDaCena: (id) => (id === 'rua' ? 'Rua' : 'Porão'),
            alguemFora: true,
          }}
        />
      </ToastProvider>,
    );

    expect(
      screen.getByRole('switch', { name: 'Permitir grupo dividido' }).getAttribute('aria-checked'),
    ).toBe('true');
    expect(screen.getByText('Em Rua')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Puxar Davi para minha cena' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reunir grupo nesta cena' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'group.pull', usuarioId: MARTA.id });
      expect(enviar).toHaveBeenCalledWith({ type: 'group.reunite' });
    });
  });

  it('sem a divisão, o painel fica como antes', () => {
    servidor({});
    render(
      <ToastProvider>
        <Grupo membros={[]} personagens={[]} online={[]} versaoPersonagens={{}} enviar={vi.fn()} />
      </ToastProvider>,
    );
    expect(screen.queryByRole('switch', { name: 'Permitir grupo dividido' })).toBeNull();
  });
});
