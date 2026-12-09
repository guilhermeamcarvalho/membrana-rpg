// Ferramenta "Passagens" (issue 230): criar pede a cena e o nome, depois o ponto no mapa; a lista
// atravessa, esconde e apaga. O cartão no mapa: o jogador atravessa só a livre.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type {
  ComandoDaMesa,
  MapaNaMesa,
  PassagemNaMesa,
  PassagemParaJogador,
} from '@membrana/shared';
import { ToastProvider } from '../../ui/index.ts';
import type { Ponto } from '../camera.ts';
import { CartaoPassagem } from '../CartaoPassagem.tsx';
import { FerramentaDePassagens } from './Passagens.tsx';

afterEach(cleanup);

const RUA: MapaNaMesa = {
  id: 'map_rua',
  nome: 'Rua',
  imagem: 'mapa:porao',
  largura: 1000,
  altura: 800,
  grade: { celula: 50, deslocamentoX: 0, deslocamentoY: 0 },
};
const CENAS = [
  { id: 'map_rua', nome: 'Rua' },
  { id: 'map_porao', nome: 'Porão' },
];
const ESCADA: PassagemNaMesa = {
  id: 'prt_1',
  destinoMapaId: 'map_porao',
  rotulo: 'Escada para o porão',
  icone: 'escada',
  x: 10,
  y: 20,
  chegada: null,
  trazerGrupo: true,
  oculto: false,
  acesso: 'mestre',
};

function montar(passagens: PassagemNaMesa[] = [], cenas = CENAS) {
  const enviar = vi.fn<(comando: ComandoDaMesa) => Promise<{ ok: true }>>(() =>
    Promise.resolve({ ok: true }),
  );
  let aoClicar: ((ponto: Ponto) => void) | null = null;
  render(
    <ToastProvider>
      <FerramentaDePassagens
        passagens={passagens}
        mapa={RUA}
        cenas={cenas}
        enviar={enviar}
        aoEscolherNoMapa={(cb) => {
          aoClicar = cb;
        }}
      />
    </ToastProvider>,
  );
  return { enviar, clicarNoMapa: (ponto: Ponto) => aoClicar?.(ponto) };
}

describe('Ferramenta de passagens', () => {
  it('nova passagem: escolhe a cena (o nome vem dela), depois o lugar no mapa', async () => {
    const { enviar, clicarNoMapa } = montar();
    fireEvent.click(screen.getByRole('button', { name: 'Nova passagem' }));
    const modal = screen.getByRole('dialog', { name: 'Nova passagem' });
    // A cena que está na mesa não é destino.
    const destino = within(modal).getByRole('combobox', { name: 'Leva a qual cena?' });
    expect(within(destino).queryByRole('option', { name: 'Rua' })).toBeNull();

    fireEvent.click(within(modal).getByRole('button', { name: 'Escolher o lugar no mapa' }));
    expect(within(modal).getByText('Escolha a cena para onde a passagem leva.')).toBeTruthy();

    fireEvent.change(destino, { target: { value: 'map_porao' } });
    expect(within(modal).getByRole('textbox', { name: /Nome da passagem/ })).toHaveProperty(
      'value',
      'Porão',
    );
    fireEvent.click(within(modal).getByRole('button', { name: 'Livre' }));
    fireEvent.click(within(modal).getByRole('button', { name: 'Escolher o lugar no mapa' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Nova passagem' })).toBeNull();
    });
    expect(enviar).not.toHaveBeenCalled();

    clicarNoMapa({ x: 120, y: 340 });
    expect(enviar).toHaveBeenCalledWith({
      type: 'portal.create',
      destinoMapaId: 'map_porao',
      rotulo: 'Porão',
      icone: 'porta',
      acesso: 'livre',
      oculto: false,
      trazerGrupo: true,
      criarVolta: true,
      x: 120,
      y: 340,
    });
  });

  it('sem outra cena no caso, explica em vez de oferecer a passagem', () => {
    montar([], [{ id: 'map_rua', nome: 'Rua' }]);
    expect(screen.getByText('Só há esta cena')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Nova passagem' })).toBeNull();
  });

  it('a lista diz para onde leva, esconde e atravessa', () => {
    const { enviar } = montar([ESCADA]);
    expect(screen.getByText('Porão')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Visível para os jogadores' }));
    expect(enviar).toHaveBeenCalledWith({
      type: 'portal.update',
      passagemId: 'prt_1',
      oculto: true,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Atravessar' }));
    expect(enviar).toHaveBeenCalledWith({ type: 'portal.enter', passagemId: 'prt_1' });
  });

  it('editar manda só a configuração, sem pedir o lugar de novo', async () => {
    const { enviar } = montar([ESCADA]);
    fireEvent.click(screen.getByRole('button', { name: 'Editar passagem Escada para o porão' }));
    const modal = screen.getByRole('dialog', { name: /Editar passagem/ });
    expect(within(modal).queryByRole('checkbox', { name: /passagem de volta/ })).toBeNull();
    fireEvent.click(within(modal).getByRole('checkbox', { name: 'Escondida dos jogadores' }));
    fireEvent.click(within(modal).getByRole('button', { name: 'Salvar passagem' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'portal.update',
        passagemId: 'prt_1',
        destinoMapaId: 'map_porao',
        rotulo: 'Escada para o porão',
        icone: 'escada',
        acesso: 'mestre',
        oculto: true,
        trazerGrupo: true,
      });
    });
  });
});

describe('Cartão da passagem', () => {
  const doJogador = (acesso: PassagemParaJogador['acesso']): PassagemParaJogador => ({
    id: 'prt_1',
    rotulo: 'Escada para o porão',
    icone: 'escada',
    x: 10,
    y: 20,
    acesso,
  });

  function abrir(passagem: PassagemNaMesa | PassagemParaJogador, destino: string | null = null) {
    const enviar = vi.fn<(comando: ComandoDaMesa) => Promise<{ ok: true }>>(() =>
      Promise.resolve({ ok: true }),
    );
    const aoFechar = vi.fn();
    render(
      <CartaoPassagem
        passagem={passagem}
        nomeDoDestino={destino}
        enviar={enviar}
        aoFechar={aoFechar}
      />,
    );
    return { enviar, aoFechar };
  }

  it('o jogador atravessa a livre e fecha o cartão', async () => {
    const { enviar, aoFechar } = abrir(doJogador('livre'));
    fireEvent.click(screen.getByRole('button', { name: 'Atravessar' }));
    expect(enviar).toHaveBeenCalledWith({ type: 'portal.enter', passagemId: 'prt_1' });
    await waitFor(() => {
      expect(aoFechar).toHaveBeenCalled();
    });
  });

  it('na do mestre e na de pedir, o jogador não tem botão e sabe o porquê', () => {
    abrir(doJogador('mestre'));
    expect(screen.getByText('Só o mestre abre esta passagem.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Atravessar' })).toBeNull();
    cleanup();
    abrir(doJogador('pedir'));
    expect(screen.getByText('Peça ao mestre para atravessar esta passagem.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Atravessar' })).toBeNull();
  });

  it('o mestre vê para onde leva e atravessa qualquer uma', () => {
    abrir(ESCADA, 'Porão');
    expect(screen.getByText('Porão')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Atravessar' })).toBeTruthy();
  });

  it('a recusa do servidor aparece no cartão', async () => {
    const enviar = vi.fn(() =>
      Promise.resolve({ ok: false as const, motivo: 'Esse mapa não existe mais.' }),
    );
    render(
      <CartaoPassagem passagem={ESCADA} nomeDoDestino="Porão" enviar={enviar} aoFechar={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Atravessar' }));
    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      'Esse mapa não existe mais.',
    );
  });
});
