import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  DESARMADO,
  fichaDoDavi,
  type AtaqueNoCombate,
  type EstadoDoCombate,
  type FichaDeAmeaca,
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

describe('atacar pela HUD (issue 236)', () => {
  const GARRAS = { nome: 'Garras', base: 'RA', bonus: 3, alcance: 'corpo', quadrados: 1 } as const;
  const COM_GOLPES: EstadoDoCombate = {
    ...COMBATE,
    participantes: COMBATE.participantes.map((p) =>
      p.id === 'p_zumbi'
        ? {
            ...p,
            ficha: {
              fisico: 'd8',
              mente: 'd4',
              emocao: 'd4',
              acrobacia: 'd4',
              luta: 'd8',
              pontaria: 'd4',
              pvMax: 8,
              pdMax: 0,
              golpes: [GARRAS],
            },
          }
        : p,
    ),
  };

  it('os golpes da ameaça entram como armas, e o escolhido vai descrito', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    comToast(
      <ModalAtaque
        open
        onClose={vi.fn()}
        combate={COM_GOLPES}
        atacanteId="p_zumbi"
        mestre
        tokens={[]}
        celula={50}
        enviar={enviar}
        golpeInicial={0}
      />,
    );
    expect(screen.getByRole('option', { name: /Garras · RA\+3/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Atacar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalled();
    });
    expect(enviar.mock.calls[0]?.[0]).toEqual({
      type: 'combat.attackDeclare',
      atacanteId: 'p_zumbi',
      alvoId: 'p_davi',
      arma: { ...GARRAS, dispersa: false },
    });
  });

  it('a mira já traz o alvo, e o Ímpeto e a habilidade da ficha vão na rolagem', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    const ficha = { ...fichaDoDavi(), ocupacao: 'Soldado', impeto: 2 };
    const combate: EstadoDoCombate = {
      ...COMBATE,
      participantes: [
        ...COMBATE.participantes,
        {
          ...BASE,
          id: 'p_cao',
          tipo: 'npc',
          nome: 'Cão',
          tokenId: 'tok_c',
          donoId: null,
          personagemId: null,
        },
      ],
    };
    comToast(
      <ModalAtaque
        open
        onClose={vi.fn()}
        combate={combate}
        atacanteId="p_davi"
        mestre={false}
        tokens={[]}
        celula={50}
        enviar={enviar}
        alvoInicial="p_cao"
        ficha={ficha}
        armadosIniciais={{ impeto: true, habilidades: [] }}
      />,
    );
    expect(screen.getByRole('button', { name: /Ímpeto|\+d4/, pressed: true })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Em posição/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Atacar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalled();
    });
    expect(enviar.mock.calls[0]?.[0]).toMatchObject({
      alvoId: 'p_cao',
      impeto: true,
      habilidades: ['em-posicao'],
    });
  });
});

describe('reagir gastando (issue 236)', () => {
  it('o Ímpeto ligado vai na reação que rola; Não reagir não leva gasto', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    comToast(
      <JanelaDeReacao
        open
        onClose={vi.fn()}
        combate={COMBATE}
        ataque={ATAQUE}
        enviar={enviar}
        ficha={{ ...fichaDoDavi(), impeto: 2 }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /\+d4/ }));
    fireEvent.click(screen.getByRole('button', { name: /Esquivar/ }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'combat.attackReact',
        ataqueId: 'atq_1',
        reacao: 'esquivar',
        impeto: true,
      });
    });
    fireEvent.click(screen.getByRole('button', { name: /Não reagir/ }));
    await waitFor(() => {
      expect(enviar).toHaveBeenLastCalledWith({
        type: 'combat.attackReact',
        ataqueId: 'atq_1',
        reacao: 'nenhuma',
      });
    });
  });
});

describe('dados físicos no ataque', () => {
  const ZUMBI: FichaDeAmeaca = {
    fisico: 'd8',
    mente: 'd4',
    emocao: 'd4',
    acrobacia: 'd4',
    luta: 'd10',
    pontaria: 'd4',
    pvMax: 12,
    pdMax: 0,
    rd: 1,
  };
  const COM_FICHA_DO_ZUMBI: EstadoDoCombate = {
    ...COMBATE,
    participantes: COMBATE.participantes.map((p) =>
      p.id === 'p_zumbi' ? { ...p, ficha: ZUMBI } : p,
    ),
  };
  const fisica = { ...fichaDoDavi(), modoDados: 'fisico' as const };
  const informar = (rotulo: string, valor: string) => {
    fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });
  };

  it('a ficha em dados físicos pede os dados do ataque e os manda no comando', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    comToast(
      <ModalAtaque
        open
        onClose={vi.fn()}
        combate={COMBATE}
        atacanteId="p_davi"
        mestre={false}
        tokens={[]}
        celula={50}
        enviar={enviar}
        ficha={fisica}
      />,
    );
    // O jogador segue o modo da ficha: não há a escolha do mestre.
    expect(screen.queryByLabelText(/Rolar na mão/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Atacar' }));
    expect(enviar).not.toHaveBeenCalled();
    informar('Valor do d8 de Físico', '8');
    informar('Valor do d8 de Luta', '7');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar resultado' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'combat.attackDeclare',
        atacanteId: 'p_davi',
        alvoId: 'p_zumbi',
        arma: 1,
        dadosFisicos: { valores: [8, 7] },
      });
    });
  });

  it('cancelar os dados volta ao ataque sem enviar nada', () => {
    const enviar = vi.fn();
    comToast(
      <ModalAtaque
        open
        onClose={vi.fn()}
        combate={COMBATE}
        atacanteId="p_davi"
        mestre={false}
        tokens={[]}
        celula={50}
        enviar={enviar}
        ficha={fisica}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Atacar' }));
    fireEvent.click(screen.getByRole('button', { name: /Cancelar · nada é enviado/ }));
    expect(screen.getByRole('button', { name: 'Atacar' })).toBeTruthy();
    expect(enviar).not.toHaveBeenCalled();
  });

  it('o mestre escolhe rolar na mão pela ameaça e informa os dados do Escudo', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    comToast(
      <ModalAtaque
        open
        onClose={vi.fn()}
        combate={COM_FICHA_DO_ZUMBI}
        atacanteId="p_zumbi"
        mestre
        tokens={[]}
        celula={50}
        enviar={enviar}
      />,
    );
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Garras' } });
    fireEvent.click(screen.getByLabelText(/Rolar na mão/));
    fireEvent.click(screen.getByRole('button', { name: 'Atacar' }));
    informar('Valor do d8 de Físico', '6');
    informar('Valor do d10 de Luta', '9');
    expect(screen.getByText(/Total 15/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar resultado' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalled();
    });
    expect(enviar.mock.calls[0]?.[0]).toMatchObject({
      atacanteId: 'p_zumbi',
      dadosFisicos: { valores: [6, 9] },
    });
  });

  it('o valor fora do dado da ameaça trava o envio', () => {
    comToast(
      <ModalAtaque
        open
        onClose={vi.fn()}
        combate={COM_FICHA_DO_ZUMBI}
        atacanteId="p_zumbi"
        mestre
        tokens={[]}
        celula={50}
        enviar={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByLabelText(/Rolar na mão/));
    fireEvent.click(screen.getByRole('button', { name: 'Atacar' }));
    informar('Valor do d8 de Físico', '9');
    informar('Valor do d10 de Luta', '9');
    expect(screen.getByRole('alert').textContent).toMatch(/d8 vai de 1 a 8/);
    expect(screen.getByRole('button', { name: 'Enviar resultado' })).toHaveProperty(
      'disabled',
      true,
    );
  });

  it('o jogador em dados físicos informa os dados da reação; Não reagir vai direto', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    comToast(
      <JanelaDeReacao
        open
        onClose={vi.fn()}
        combate={COMBATE}
        ataque={ATAQUE}
        enviar={enviar}
        ficha={fisica}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Esquivar/ }));
    expect(enviar).not.toHaveBeenCalled();
    informar('Valor do d8 de Físico', '5');
    informar('Valor do d6 de Acrobacia', '4');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar resultado' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'combat.attackReact',
        ataqueId: 'atq_1',
        reacao: 'esquivar',
        dadosFisicos: { valores: [5, 4] },
      });
    });
    fireEvent.click(screen.getByRole('button', { name: /Não reagir/ }));
    await waitFor(() => {
      expect(enviar).toHaveBeenLastCalledWith({
        type: 'combat.attackReact',
        ataqueId: 'atq_1',
        reacao: 'nenhuma',
      });
    });
  });

  it('o mestre reage pela ameaça rolando na mão', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    comToast(
      <JanelaDeReacao
        open
        onClose={vi.fn()}
        combate={COM_FICHA_DO_ZUMBI}
        ataque={{ ...ATAQUE, atacanteId: 'p_davi', alvoId: 'p_zumbi' }}
        enviar={enviar}
        mestre
      />,
    );
    fireEvent.click(screen.getByLabelText(/Rolar na mão/));
    fireEvent.click(screen.getByRole('button', { name: /Revidar/ }));
    informar('Valor do d8 de Físico', '3');
    informar('Valor do d10 de Luta', '10');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar resultado' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'combat.attackReact',
        ataqueId: 'atq_1',
        reacao: 'revidar',
        dadosFisicos: { valores: [3, 10] },
      });
    });
  });
});
