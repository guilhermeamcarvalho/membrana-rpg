import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  DESARMADO,
  type AtaqueNoCombate,
  type EstadoDoCombate,
  type ParticipanteDoCombate,
  type TokenNaMesa,
} from '@membrana/shared';
import { ToastProvider } from '../ui/index.ts';
import { JanelaDeReacao, JanelaDeResolucao, ModalAtaque } from './Ataque.tsx';

afterEach(cleanup);

const BASE: ParticipanteDoCombate = {
  id: 'p_davi',
  tipo: 'jogador',
  nome: 'Davi',
  tokenId: 'tok_davi',
  donoId: 'usr_bia',
  personagemId: 'chr_davi',
  iniciativa: 12,
  oculto: false,
  incapacitado: false,
  condicoes: [],
};

const FACA = { ...DESARMADO, nome: 'Faca', base: 'RA' as const, bonus: 1 };

const COMBATE: EstadoDoCombate = {
  ativo: true,
  rodada: 1,
  turnoIndex: 0,
  participantes: [
    { ...BASE, armas: [DESARMADO, FACA] },
    {
      ...BASE,
      id: 'p_zumbi',
      tipo: 'npc',
      nome: 'Zumbi',
      tokenId: 'tok_z',
      donoId: null,
      personagemId: null,
    },
  ],
};

const token = (id: string, x: number): TokenNaMesa =>
  ({
    id,
    x,
    y: 25,
    nome: id,
    tamanho: 1,
    oculto: false,
    donoId: null,
    imagem: null,
  }) as TokenNaMesa;

function comToast(ui: React.ReactNode) {
  render(<ToastProvider>{ui}</ToastProvider>);
}

describe('janela de atacar', () => {
  it('escolhe a arma da ficha, mostra a distância e manda o ataque', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    const fechar = vi.fn();
    comToast(
      <ModalAtaque
        open
        onClose={fechar}
        combate={COMBATE}
        atacanteId="p_davi"
        mestre={false}
        tokens={[token('tok_davi', 25), token('tok_z', 75)]}
        celula={50}
        enviar={enviar}
      />,
    );
    expect(screen.getByRole('option', { name: /Zumbi · 1 quadrado/ })).toBeTruthy();
    // O jogador não descreve arma: só as da ficha.
    expect(screen.queryByRole('option', { name: 'Outra arma…' })).toBeNull();
    fireEvent.click(screen.getByLabelText('Alvo fraco ao elemento (dobra)'));
    fireEvent.click(screen.getByRole('button', { name: 'Atacar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'combat.attackDeclare',
        atacanteId: 'p_davi',
        alvoId: 'p_zumbi',
        arma: 1,
        fracoAoElemento: true,
      });
    });
    expect(fechar).toHaveBeenCalled();
  });

  it('fora do alcance trava o botão', () => {
    comToast(
      <ModalAtaque
        open
        onClose={vi.fn()}
        combate={COMBATE}
        atacanteId="p_davi"
        mestre={false}
        tokens={[token('tok_davi', 25), token('tok_z', 525)]}
        celula={50}
        enviar={vi.fn()}
      />,
    );
    expect(screen.getByText('Fora do alcance de Faca.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Atacar' })).toHaveProperty('disabled', true);
  });

  it('o mestre descreve a arma da ameaça', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    comToast(
      <ModalAtaque
        open
        onClose={vi.fn()}
        combate={COMBATE}
        atacanteId="p_zumbi"
        mestre
        tokens={[]}
        celula={50}
        enviar={enviar}
      />,
    );
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Garras' } });
    fireEvent.change(screen.getByLabelText('Bônus'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Atacar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalled();
    });
    expect(enviar.mock.calls[0]?.[0]).toMatchObject({
      atacanteId: 'p_zumbi',
      alvoId: 'p_davi',
      arma: { nome: 'Garras', base: 'RA', bonus: 2, alcance: 'corpo' },
    });
  });
});

const ATAQUE: AtaqueNoCombate = {
  id: 'atq_1',
  atacanteId: 'p_zumbi',
  alvoId: 'p_davi',
  arma: { ...FACA, nome: 'Garras' },
  distancia: 1,
  metade: false,
  bonusDano: 0,
  fracoAoElemento: false,
  cobertura: false,
  reacoes: ['esquivar', 'revidar', 'nenhuma'],
  fase: 'reacao',
};

describe('reação e resolução', () => {
  it('o alvo escolhe a reação', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    comToast(
      <JanelaDeReacao open onClose={vi.fn()} combate={COMBATE} ataque={ATAQUE} enviar={enviar} />,
    );
    expect(screen.getByText(/ataca com/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Bloquear/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Esquivar/ }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'combat.attackReact',
        ataqueId: 'atq_1',
        reacao: 'esquivar',
      });
    });
  });

  it('o mestre confere o cálculo, ajusta e aplica; ou descarta', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    const resolvido: AtaqueNoCombate = {
      ...ATAQUE,
      fase: 'resolvido',
      resolucao: {
        reacao: 'nenhuma',
        ataque: { total: 12, ra: 7, rb: 5, veredito: 'sucesso' },
        defesa: null,
        acertou: true,
        sofreId: 'p_davi',
        dt: 7,
        calculo: {
          base: 7,
          baseDe: 'RA',
          bonusArma: 1,
          bonusDano: 0,
          metade: false,
          protecao: 2,
          fracoAoElemento: false,
          total: 6,
        },
        dano: 6,
      },
    };
    comToast(<JanelaDeResolucao combate={COMBATE} ataque={resolvido} enviar={enviar} />);
    expect(screen.getByText('Ataque 12 contra DT 7')).toBeTruthy();
    expect(screen.getByText('(RA 7 + arma 1) → − proteção 2 = 6')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Dano em Davi'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar −4 PV' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'combat.attackApply',
        ataqueId: 'atq_1',
        valor: 4,
      });
    });
    const [descartar] = screen.getAllByRole('button', { name: 'Descartar' });
    if (!descartar) throw new Error('sem Descartar');
    fireEvent.click(descartar);
    await waitFor(() => {
      expect(enviar).toHaveBeenLastCalledWith({ type: 'combat.attackCancel', ataqueId: 'atq_1' });
    });
  });
});
