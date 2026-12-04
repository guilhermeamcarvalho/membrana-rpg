import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { cenaVazia, type EstadoDaCena, type PersonagemNaMesa } from '@membrana/shared';
import { ToastProvider } from '../../ui/index.ts';
import { AcoesDaCenaDoJogador, CenaDoMestre } from './AcoesDaCena.tsx';

afterEach(cleanup);

const PERSONAGENS: PersonagemNaMesa[] = [
  { id: 'chr_davi', donoId: 'usr_bia', nome: 'Davi Rocha', perfil: 'executor' },
  { id: 'chr_edna', donoId: 'usr_caio', nome: 'Edna Moraes', perfil: 'analista' },
];

function jogador(cena: EstadoDaCena, enviar = vi.fn().mockResolvedValue({ ok: true })) {
  render(
    <ToastProvider>
      <AcoesDaCenaDoJogador
        cena={cena}
        personagens={PERSONAGENS}
        meuPersonagemId="chr_davi"
        enviar={enviar}
      />
    </ToastProvider>,
  );
  return enviar;
}

describe('Ações da cena do jogador (RF-34)', () => {
  it('Recapitular manda a fala ao mestre', async () => {
    const enviar = jogador(cenaVazia());
    fireEvent.click(screen.getByRole('button', { name: 'Recapitular' }));
    const janela = screen.getByRole('dialog', { name: 'Recapitular' });
    const enviarAoMestre = within(janela).getByRole('button', { name: 'Enviar ao mestre' });
    expect(enviarAoMestre).toHaveProperty('disabled', true);
    fireEvent.change(within(janela).getByLabelText('Recapitulação'), {
      target: { value: 'O sinal vem de dentro da rádio.' },
    });
    fireEvent.click(enviarAoMestre);
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'scene.recap',
        personagemId: 'chr_davi',
        texto: 'O sinal vem de dentro da rádio.',
      });
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('Compartilhar escolhe o aliado (nunca o próprio personagem)', async () => {
    const enviar = jogador(cenaVazia());
    fireEvent.click(screen.getByRole('button', { name: 'Compartilhar' }));
    const janela = screen.getByRole('dialog', { name: 'Compartilhar' });
    const opcoes = within(janela)
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(opcoes).toEqual(['Edna Moraes']);
    fireEvent.change(within(janela).getByLabelText('O que você explica'), {
      target: { value: 'A lama é do pântano.' },
    });
    fireEvent.click(within(janela).getByRole('button', { name: 'Compartilhar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'scene.share',
        personagemId: 'chr_davi',
        aliadoId: 'chr_edna',
        texto: 'A lama é do pântano.',
      });
    });
  });

  it('depois de um acerto, a ação fica desligada; com pedido na fila, espera o mestre', () => {
    jogador({
      acertos: { recapitular: null, compartilhar: { personagemId: 'chr_edna', em: 'x' } },
      pedidos: [
        { id: 'rcp_1', personagemId: 'chr_davi', autorId: 'usr_bia', texto: 'Oi', em: 'x' },
      ],
    });
    expect(screen.getByRole('button', { name: 'Compartilhar' })).toHaveProperty('disabled', true);
    expect(screen.getByText('Compartilhar: Já deu certo nesta cena.')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Recapitular' })).toHaveProperty('disabled', true);
    expect(screen.getByText('Recapitular: Esperando o mestre.')).toBeDefined();
  });

  it('a recusa do servidor aparece num aviso e a janela continua aberta', async () => {
    jogador(cenaVazia(), vi.fn().mockResolvedValue({ ok: false, motivo: 'Não é o seu turno.' }));
    fireEvent.click(screen.getByRole('button', { name: 'Recapitular' }));
    const janela = screen.getByRole('dialog', { name: 'Recapitular' });
    fireEvent.change(within(janela).getByLabelText('Recapitulação'), {
      target: { value: 'Resumo.' },
    });
    fireEvent.click(within(janela).getByRole('button', { name: 'Enviar ao mestre' }));
    expect(await screen.findByText('Não é o seu turno.')).toBeDefined();
    expect(screen.getByRole('dialog', { name: 'Recapitular' })).toBeDefined();
  });
});

describe('Ações da cena do mestre (RF-34)', () => {
  it('julga a recapitulação, começa outra cena e avisa quando alguém acerta', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    const cena: EstadoDaCena = {
      ...cenaVazia(),
      pedidos: [
        {
          id: 'rcp_1',
          personagemId: 'chr_davi',
          autorId: 'usr_bia',
          texto: 'O zelador mentiu sobre a chave.',
          em: 'x',
        },
      ],
    };
    const { rerender } = render(
      <ToastProvider>
        <CenaDoMestre cena={cena} personagens={PERSONAGENS} enviar={enviar} />
      </ToastProvider>,
    );
    expect(screen.getByText('O zelador mentiu sobre a chave.')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Coerente: rolar Intuição' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'scene.judgeRecap',
        pedidoId: 'rcp_1',
        coerente: true,
      });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Incoerente' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'scene.judgeRecap',
        pedidoId: 'rcp_1',
        coerente: false,
      });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Nova cena' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'scene.reset' });
    });

    rerender(
      <ToastProvider>
        <CenaDoMestre
          cena={{
            acertos: {
              recapitular: { personagemId: 'chr_davi', em: '2026-12-04T20:00:00.000Z' },
              compartilhar: null,
            },
            pedidos: [],
          }}
          personagens={PERSONAGENS}
          enviar={enviar}
        />
      </ToastProvider>,
    );
    expect(await screen.findByText('Recapitular deu certo')).toBeDefined();
    expect(
      screen.getAllByText(/Davi Rocha recapitulou e ganha uma pista nova\. Entregue a pista\./),
    ).toHaveLength(2);
  });
});
