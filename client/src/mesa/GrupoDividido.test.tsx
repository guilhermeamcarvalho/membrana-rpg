import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Membro, RespostaDoComando } from '@membrana/shared';
import { ToastProvider } from '../ui/index.ts';
import {
  AvisoDoGrupoDividido,
  CenaDoJogador,
  ChaveDoGrupoDividido,
  JogadoresNaCena,
  SeloDaCena,
} from './GrupoDividido.tsx';

afterEach(cleanup);

function comEnviar(resposta: RespostaDoComando = { ok: true }) {
  return vi.fn((): Promise<RespostaDoComando> => Promise.resolve(resposta));
}

const jogador = (id: string, nome: string): Membro => ({ id, nome, papel: 'jogador' });

describe('JogadoresNaCena', () => {
  it('mostra até quatro rostos e o resto em "+N"', () => {
    const cinco = ['Bia', 'Caio', 'Duda', 'Edu', 'Fê'].map((n) => jogador(n, n));
    render(<JogadoresNaCena jogadores={cinco} />);
    expect(
      screen.getByRole('group', { name: 'Nesta cena: Bia, Caio, Duda, Edu, Fê' }),
    ).toBeDefined();
    expect(screen.getAllByRole('img')).toHaveLength(4);
    expect(screen.getByText('+1')).toBeDefined();
  });

  it('cena vazia não mostra nada', () => {
    const { container } = render(<JogadoresNaCena jogadores={[]} />);
    expect(container.innerHTML).toBe('');
  });
});

describe('SeloDaCena', () => {
  it('diz de que cena veio; sem cena, nada', () => {
    const { container, rerender } = render(<SeloDaCena cena={{ id: 'p', nome: 'Porão' }} />);
    expect(screen.getByTitle('Veio de Porão').textContent).toBe('Porão');
    rerender(<SeloDaCena />);
    expect(container.innerHTML).toBe('');
  });
});

describe('AvisoDoGrupoDividido', () => {
  it('diz quem está onde e reúne o grupo', async () => {
    const enviar = comEnviar();
    render(
      <ToastProvider>
        <AvisoDoGrupoDividido
          resumo={{
            cenaId: 'porao',
            aqui: [jogador('bia', 'Bia')],
            fora: [{ cenaId: 'rua', nome: 'Rua', jogadores: [jogador('caio', 'Caio')] }],
          }}
          nomeDaCena="Porão"
          enviar={enviar}
        />
      </ToastProvider>,
    );
    expect(screen.getByRole('status').textContent).toContain(
      'Visualizando Porão · 1 jogador aqui, 1 em Rua',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reunir grupo nesta cena' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'group.reunite' });
    });
  });

  it('sem resumo (todos juntos), não aparece', () => {
    const { container } = render(
      <AvisoDoGrupoDividido resumo={null} nomeDaCena="Rua" enviar={comEnviar()} />,
    );
    expect(container.innerHTML).toBe('');
  });

  it('a recusa vira aviso', async () => {
    render(
      <ToastProvider>
        <AvisoDoGrupoDividido
          resumo={{ cenaId: 'porao', aqui: [], fora: [] }}
          nomeDaCena="Porão"
          enviar={comEnviar({ ok: false, motivo: 'Há um combate em Rua: encerre-o antes.' })}
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reunir grupo nesta cena' }));
    expect(await screen.findByText('Há um combate em Rua: encerre-o antes.')).toBeDefined();
  });
});

describe('ChaveDoGrupoDividido', () => {
  it('liga e desliga pela chave', async () => {
    const enviar = comEnviar();
    const { rerender } = render(
      <ToastProvider>
        <ChaveDoGrupoDividido ligado={false} enviar={enviar} />
      </ToastProvider>,
    );
    const chave = screen.getByRole('switch', { name: 'Permitir grupo dividido' });
    expect(chave.getAttribute('aria-checked')).toBe('false');
    fireEvent.click(chave);
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'group.split', ativo: true });
    });

    rerender(
      <ToastProvider>
        <ChaveDoGrupoDividido ligado enviar={enviar} />
      </ToastProvider>,
    );
    expect(screen.getByText(/Desligar reúne todos aqui/)).toBeDefined();
    fireEvent.click(screen.getByRole('switch', { name: 'Permitir grupo dividido' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'group.split', ativo: false });
    });
  });
});

describe('CenaDoJogador', () => {
  const nomeDaCena = (id: string) => ({ rua: 'Rua', porao: 'Porão' })[id] ?? id;

  it('em outra cena: ir até lá ou puxar para a minha', async () => {
    const enviar = comEnviar();
    render(
      <ToastProvider>
        <CenaDoJogador
          nome="Davi"
          usuarioId="bia"
          cenaId="rua"
          nomeDaCena={nomeDaCena}
          minhaCena="porao"
          enviar={enviar}
        />
      </ToastProvider>,
    );
    expect(screen.getByText('Em Rua')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Ir para a cena de Davi' }));
    fireEvent.click(screen.getByRole('button', { name: 'Puxar Davi para minha cena' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'map.activate', mapaId: 'rua' });
      expect(enviar).toHaveBeenCalledWith({ type: 'group.pull', usuarioId: 'bia' });
    });
  });

  it('na mesma cena (ou em nenhuma), só o nome', () => {
    const { rerender } = render(
      <ToastProvider>
        <CenaDoJogador
          nome="Davi"
          usuarioId="bia"
          cenaId="porao"
          nomeDaCena={nomeDaCena}
          minhaCena="porao"
          enviar={comEnviar()}
        />
      </ToastProvider>,
    );
    expect(screen.getByText('Aqui: Porão')).toBeDefined();
    expect(screen.queryByRole('button')).toBeNull();
    rerender(
      <ToastProvider>
        <CenaDoJogador
          nome="Davi"
          usuarioId="bia"
          cenaId={null}
          nomeDaCena={nomeDaCena}
          minhaCena="porao"
          enviar={comEnviar()}
        />
      </ToastProvider>,
    );
    expect(screen.getByText('Em nenhuma cena')).toBeDefined();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
