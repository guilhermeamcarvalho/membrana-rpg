import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  DESARMADO,
  fichaDoDavi,
  PREFERENCIAS_PADRAO,
  type AtaqueNoCombate,
  type EstadoDoCombate,
  type FichaDeAmeaca,
  type ParticipanteDoCombate,
  type TokenNaMesa,
} from '@membrana/shared';
import { aplicarPreferencias } from '../app/preferencias.ts';
import { ToastProvider } from '../ui/index.ts';
import { JanelaDeReacao, JanelaDeResolucao, ModalAtaque } from './Ataque.tsx';

// Sem o giro do modal de rolagem: o Rolar mostra o resultado na hora.
beforeEach(() => {
  aplicarPreferencias({ ...PREFERENCIAS_PADRAO, animacaoDosDados: false });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  aplicarPreferencias(PREFERENCIAS_PADRAO);
});

/** Digita o valor de um dado no modal de rolagem. */
const informar = (rotulo: string, valor: string) => {
  fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });
};

const DAVI = fichaDoDavi();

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
  it('só derrubar: a arma perde 1 passo e o ataque vai não letal', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    comToast(
      <ModalAtaque
        open
        onClose={vi.fn()}
        combate={COMBATE}
        atacanteId="p_davi"
        mestre={false}
        tokens={[token('tok_davi', 25), token('tok_z', 75)]}
        celula={50}
        enviar={enviar}
        ficha={DAVI}
      />,
    );
    fireEvent.click(screen.getByLabelText('Só derrubar (não letal, −1 passo)'));
    fireEvent.click(screen.getByRole('button', { name: 'Atacar' }));
    expect(screen.getByText(/não letal: a 0 PV, o alvo fica Inconsciente/)).toBeTruthy();
    expect(screen.getByText(/Só derrubar: −1 passo/)).toBeTruthy();
    // Luta d8 desce para d6.
    informar('Valor do d8 de Físico', '8');
    informar('Valor do d6 de Luta', '6');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalled();
    });
    expect(enviar.mock.calls[0]?.[0]).toMatchObject({ arma: 1, naoLetal: true });
  });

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
        ficha={DAVI}
      />,
    );
    expect(screen.getByRole('option', { name: /Zumbi · 1 quadrado/ })).toBeTruthy();
    // O jogador não descreve arma: só as da ficha.
    expect(screen.queryByRole('option', { name: 'Outra arma…' })).toBeNull();
    fireEvent.click(screen.getByLabelText('Alvo fraco ao elemento (dobra)'));
    // Atacar abre o modal de rolagem: nada vai antes dos dados.
    fireEvent.click(screen.getByRole('button', { name: 'Atacar' }));
    expect(enviar).not.toHaveBeenCalled();
    expect(screen.getByText(/Ataque com Faca contra Zumbi: Luta.*o dano é a RA \+ 1/)).toBeTruthy();
    informar('Valor do d8 de Físico', '8');
    informar('Valor do d8 de Luta', '7');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'combat.attackDeclare',
        atacanteId: 'p_davi',
        alvoId: 'p_zumbi',
        arma: 1,
        fracoAoElemento: true,
        dados: { valores: [8, 7], origem: 'mao' },
      });
    });
    expect(fechar).toHaveBeenCalled();
  });

  it('Agarrado avisa que só ataca com armas leves (issue 237)', () => {
    const agarrado: EstadoDoCombate = {
      ...COMBATE,
      participantes: COMBATE.participantes.map((p) =>
        p.id === 'p_davi' ? { ...p, condicoes: ['agarrado'] } : p,
      ),
    };
    comToast(
      <ModalAtaque
        open
        onClose={vi.fn()}
        combate={agarrado}
        atacanteId="p_davi"
        mestre={false}
        tokens={[token('tok_davi', 25), token('tok_z', 75)]}
        celula={50}
        enviar={vi.fn()}
        ficha={DAVI}
      />,
    );
    expect(screen.getByText(/Agarrado: só ataca com armas leves/)).toBeTruthy();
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
        ficha={DAVI}
      />,
    );
    expect(screen.getByText('Fora do alcance de Faca.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Atacar' })).toHaveProperty('disabled', true);
  });

  it('o mestre descreve a arma da ameaça (sem a ficha do Escudo, vai sem dados)', async () => {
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
      <JanelaDeReacao
        open
        onClose={vi.fn()}
        combate={COMBATE}
        ataque={ATAQUE}
        enviar={enviar}
        ficha={DAVI}
      />,
    );
    expect(screen.getByText(/ataca com/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Bloquear/ })).toBeNull();
    // A esquiva rola: abre o modal (Físico d8, Acrobacia d6).
    fireEvent.click(screen.getByRole('button', { name: /Esquivar/ }));
    expect(enviar).not.toHaveBeenCalled();
    informar('Valor do d8 de Físico', '5');
    informar('Valor do d6 de Acrobacia', '4');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'combat.attackReact',
        ataqueId: 'atq_1',
        reacao: 'esquivar',
        dados: { valores: [5, 4], origem: 'mao' },
      });
    });
    // Não reagir não rola: vai direto.
    fireEvent.click(screen.getByRole('button', { name: /Não reagir/ }));
    await waitFor(() => {
      expect(enviar).toHaveBeenLastCalledWith({
        type: 'combat.attackReact',
        ataqueId: 'atq_1',
        reacao: 'nenhuma',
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
    // O mestre rola pelo Escudo: Rolar sorteia (Físico d8, Luta d8: 8 e 8) e ele envia.
    vi.spyOn(Math, 'random').mockReturnValue(0.999);
    fireEvent.click(screen.getByRole('button', { name: 'Atacar' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Rolar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Rolar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar resultado' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalled();
    });
    expect(enviar.mock.calls[0]?.[0]).toEqual({
      type: 'combat.attackDeclare',
      atacanteId: 'p_zumbi',
      alvoId: 'p_davi',
      arma: { ...GARRAS, dispersa: false },
      dados: { valores: [8, 8], origem: 'app' },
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
    // Os d4 do Ímpeto e de Em posição entram no modal.
    expect(screen.getAllByLabelText(/Valor do d4/)).toHaveLength(2);
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    fireEvent.click(screen.getByRole('button', { name: 'Rolar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar resultado' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalled();
    });
    expect(enviar.mock.calls[0]?.[0]).toMatchObject({
      alvoId: 'p_cao',
      impeto: true,
      habilidades: ['em-posicao'],
      dados: { origem: 'app' },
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
    // Físico d8, Acrobacia d6 e o d4 do Ímpeto: 5, 3 e 3.
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    fireEvent.click(screen.getByRole('button', { name: 'Rolar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enviar resultado' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'combat.attackReact',
        ataqueId: 'atq_1',
        reacao: 'esquivar',
        impeto: true,
        dados: { valores: [5, 4, 3], origem: 'app' },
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

describe('o modal de rolagem no ataque', () => {
  const ZUMBI: FichaDeAmeaca = {
    fisico: 'd8',
    mente: 'd4',
    emocao: 'd4',
    acrobacia: 'd4',
    luta: 'd10',
    pontaria: 'd4',
    pvMax: 12,
    rd: 1,
  };
  const COM_FICHA_DO_ZUMBI: EstadoDoCombate = {
    ...COMBATE,
    participantes: COMBATE.participantes.map((p) =>
      p.id === 'p_zumbi' ? { ...p, ficha: ZUMBI } : p,
    ),
  };

  it('cancelar a rolagem volta ao ataque sem enviar nada', () => {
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
        ficha={DAVI}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Atacar' }));
    fireEvent.click(screen.getByRole('button', { name: /Cancelar · nada é enviado/ }));
    expect(screen.getByRole('button', { name: 'Atacar' })).toBeTruthy();
    expect(enviar).not.toHaveBeenCalled();
  });

  it('o mestre reage pela ameaça no modal, com os dados do Escudo', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    comToast(
      <JanelaDeReacao
        open
        onClose={vi.fn()}
        combate={COM_FICHA_DO_ZUMBI}
        ataque={{ ...ATAQUE, atacanteId: 'p_davi', alvoId: 'p_zumbi' }}
        enviar={enviar}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Revidar/ }));
    expect(screen.getByText(/Revide contra o ataque de Davi/)).toBeTruthy();
    informar('Valor do d8 de Físico', '3');
    informar('Valor do d10 de Luta', '10');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'combat.attackReact',
        ataqueId: 'atq_1',
        reacao: 'revidar',
        dados: { valores: [3, 10], origem: 'mao' },
      });
    });
  });

  it('as condições de quem ataca descem o dado e aparecem no modal (issue 237)', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    const cego: EstadoDoCombate = {
      ...COMBATE,
      participantes: COMBATE.participantes.map((p) =>
        p.id === 'p_davi' ? { ...p, condicoes: ['cego'] } : p,
      ),
    };
    comToast(
      <ModalAtaque
        open
        onClose={vi.fn()}
        combate={cego}
        atacanteId="p_davi"
        mestre={false}
        tokens={[token('tok_davi', 25), token('tok_z', 75)]}
        celula={50}
        enviar={enviar}
        ficha={DAVI}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Atacar' }));
    expect(screen.getByText('Cego: −2 passos.')).toBeTruthy();
    // O jogador vê, mas não tira.
    expect(screen.queryByRole('checkbox', { name: 'Cego: −2 passos.' })).toBeNull();
    informar('Valor do d8 de Físico', '8');
    informar('Valor do d4 de Luta', '4');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalled();
    });
    // O jogador não tira condição: nada de ignorarCondicoes no comando.
    expect(enviar.mock.lastCall?.[0]).not.toHaveProperty('ignorarCondicoes');
  });

  it('o mestre deixa uma condição de fora daquela rolagem (issue 237)', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    const exposto: EstadoDoCombate = {
      ...COM_FICHA_DO_ZUMBI,
      participantes: COM_FICHA_DO_ZUMBI.participantes.map((p) =>
        p.id === 'p_zumbi' ? { ...p, condicoes: ['exposto'] } : p,
      ),
    };
    comToast(
      <JanelaDeReacao
        open
        onClose={vi.fn()}
        combate={exposto}
        ataque={{ ...ATAQUE, atacanteId: 'p_davi', alvoId: 'p_zumbi' }}
        enviar={enviar}
        mestre
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Revidar/ }));
    const valer = screen.getByRole('checkbox', { name: 'Exposto: −1 passo.' });
    expect(valer).toHaveProperty('checked', true);
    expect(screen.getByLabelText('Valor do d8 de Luta')).toBeTruthy();
    fireEvent.click(valer);
    informar('Valor do d8 de Físico', '3');
    informar('Valor do d10 de Luta', '10');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'combat.attackReact',
        ataqueId: 'atq_1',
        reacao: 'revidar',
        ignorarCondicoes: ['exposto'],
        dados: { valores: [3, 10], origem: 'mao' },
      });
    });
  });

  it('a recusa do servidor deixa o modal aberto para tentar de novo', async () => {
    const enviar = vi
      .fn()
      .mockResolvedValue({ ok: false, motivo: 'Só dá para atacar na sua vez.' });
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
        ficha={DAVI}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Atacar' }));
    informar('Valor do d8 de Físico', '4');
    informar('Valor do d8 de Luta', '4');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
    await waitFor(() => {
      expect(screen.getByText('Só dá para atacar na sua vez.')).toBeTruthy();
    });
    expect(screen.getByRole('button', { name: 'Enviar valores' })).toHaveProperty(
      'disabled',
      false,
    );
  });
});

describe('o alvo que o ataque sugere', () => {
  const COM_ALIADA: EstadoDoCombate = {
    ...COMBATE,
    participantes: [
      COMBATE.participantes[0] ?? BASE,
      { ...BASE, id: 'p_bia', nome: 'Bia', donoId: 'usr_x', personagemId: 'chr_bia' },
      ...COMBATE.participantes.slice(1),
    ],
  };

  const abrir = (combate: EstadoDoCombate, atacanteId: string) => {
    comToast(
      <ModalAtaque
        open
        onClose={vi.fn()}
        combate={combate}
        atacanteId={atacanteId}
        mestre
        tokens={[]}
        celula={50}
        enviar={vi.fn()}
        ficha={DAVI}
      />,
    );
  };

  it('o jogador ataca o primeiro inimigo, não a aliada que vem antes na lista', () => {
    abrir(COM_ALIADA, 'p_davi');
    expect(screen.getByLabelText<HTMLSelectElement>('Alvo').value).toBe('p_zumbi');
  });

  it('a ameaça ataca o primeiro jogador', () => {
    abrir(COM_ALIADA, 'p_zumbi');
    expect(screen.getByLabelText<HTMLSelectElement>('Alvo').value).toBe('p_davi');
  });

  it('sem ninguém do outro lado, o alvo fica por escolher', () => {
    abrir(
      { ...COMBATE, participantes: COM_ALIADA.participantes.filter((p) => p.tipo === 'jogador') },
      'p_davi',
    );
    expect(screen.getByLabelText<HTMLSelectElement>('Alvo').value).toBe('');
    expect(screen.getByRole('button', { name: 'Atacar' })).toHaveProperty('disabled', true);
  });
});

describe('Precisa, Mira e Pesada (Cap. 3) no ataque', () => {
  const RIFLE = {
    ...FACA,
    nome: 'Rifle',
    bonus: 4,
    alcance: 'longo' as const,
    mira: true as const,
  };
  const ESPADA = { ...FACA, nome: 'Espada', precisa: true as const };
  const comArmas = (
    armas: NonNullable<ParticipanteDoCombate['armas']>,
    turno?: EstadoDoCombate['turno'],
  ): EstadoDoCombate => ({
    ...COMBATE,
    ...(turno && { turno }),
    participantes: COMBATE.participantes.map((p) => (p.id === 'p_davi' ? { ...p, armas } : p)),
  });
  const atacar = (combate: EstadoDoCombate, enviar = vi.fn(), ficha = DAVI) => {
    comToast(
      <ModalAtaque
        open
        onClose={vi.fn()}
        combate={combate}
        atacanteId="p_davi"
        mestre={false}
        tokens={[token('tok_davi', 25), token('tok_z', 75)]}
        celula={50}
        enviar={enviar}
        ficha={ficha}
        armaInicial={1}
      />,
    );
    return enviar;
  };

  it('mirar: +1 passo em Pontaria, e o comando leva a mira', async () => {
    const enviar = atacar(comArmas([DESARMADO, RIFLE]), vi.fn().mockResolvedValue({ ok: true }));
    fireEvent.click(screen.getByLabelText('Mirar antes (ação menor · +1 passo em Pontaria)'));
    // Davi não é Atirador de elite: nada de Disparo letal.
    expect(screen.queryByLabelText(/Disparo letal/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Atacar' }));
    expect(screen.getByText(/Mirou: \+1 passo em Pontaria e não anda mais/)).toBeTruthy();
    // Pontaria d6 sobe para d8.
    informar('Valor do d8 de Físico', '8');
    informar('Valor do d8 de Pontaria', '7');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalled();
    });
    expect(enviar.mock.calls[0]?.[0]).toMatchObject({ arma: 1, mirar: true });
  });

  it('quem já andou no turno não mira; sem arma com Mira, nem aparece', () => {
    atacar(comArmas([DESARMADO, RIFLE], { acaoImportante: false, inicio: { x: 0, y: 0 } }));
    expect(screen.getByLabelText('Mirar antes (ação menor · +1 passo em Pontaria)')).toHaveProperty(
      'disabled',
      true,
    );
    expect(screen.getByText(/Já andou neste turno/)).toBeTruthy();
    cleanup();
    atacar(comArmas([DESARMADO, FACA]));
    expect(screen.queryByLabelText(/Mirar antes/)).toBeNull();
  });

  it('Atirador de elite nível 7: mirar abre o Disparo letal, com o d6 de dano', async () => {
    const atirador = {
      ...DAVI,
      perfil: 'vigilante' as const,
      caminho: 'atirador-de-elite' as const,
      nivel: 7,
    };
    const pistola = { ...FACA, nome: 'Pistola', bonus: 3, alcance: 'curto' as const };
    const enviar = atacar(
      comArmas([DESARMADO, pistola]),
      vi.fn().mockResolvedValue({ ok: true }),
      atirador,
    );
    fireEvent.click(screen.getByLabelText('Mirar antes (ação menor · +1 passo em Pontaria)'));
    fireEvent.click(screen.getByLabelText('Disparo letal (1 PD · +d6 de dano)'));
    fireEvent.click(screen.getByRole('button', { name: 'Atacar' }));
    expect(
      screen.getByText(/Mira de elite: \+1 de dano; Disparo letal: 1 PD, \+d6 de dano/),
    ).toBeTruthy();
    informar('Valor do d8 de Físico', '8');
    informar('Valor do d8 de Pontaria', '7');
    informar('Valor do d6 de Dano · Disparo letal', '4');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalled();
    });
    expect(enviar.mock.calls[0]?.[0]).toMatchObject({
      mirar: true,
      disparoLetal: true,
      dados: { valores: [8, 7], dano: [4], origem: 'mao' },
    });
  });

  it('Arma Precisa: o d6 de dano só é pedido quando o ataque sai crítico', async () => {
    const enviar = atacar(comArmas([DESARMADO, ESPADA]), vi.fn().mockResolvedValue({ ok: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Atacar' }));
    expect(
      screen.getByText(/Arma Precisa: se o ataque for crítico, soma \+d6 ao dano/),
    ).toBeTruthy();
    expect(screen.queryByLabelText('Valor do d6 de Dano · Arma Precisa')).toBeNull();
    informar('Valor do d8 de Físico', '8');
    informar('Valor do d8 de Luta', '8');
    informar('Valor do d6 de Dano · Arma Precisa', '5');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalled();
    });
    expect(enviar.mock.calls[0]?.[0]).toMatchObject({
      dados: { valores: [8, 8], dano: [5], origem: 'mao' },
    });
  });

  it('Pesada empunhada: a esquiva perde 1 passo', () => {
    const combate: EstadoDoCombate = {
      ...COMBATE,
      participantes: COMBATE.participantes.map((p) =>
        p.id === 'p_davi' ? { ...p, armaPesada: true } : p,
      ),
    };
    comToast(
      <JanelaDeReacao
        open
        onClose={vi.fn()}
        combate={combate}
        ataque={ATAQUE}
        enviar={vi.fn()}
        ficha={DAVI}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Esquivar/ }));
    expect(screen.getByText('Arma pesada: −1 passo.')).toBeTruthy();
    // Acrobacia d6 desce para d4.
    expect(screen.getByLabelText('Valor do d4 de Acrobacia')).toBeTruthy();
  });
});

describe('afinidade do alvo no ataque (Cap. 6)', () => {
  const ZUMBI_DE_SANGUE = {
    fisico: 'd8',
    mente: 'd4',
    emocao: 'd4',
    acrobacia: 'd4',
    luta: 'd10',
    pontaria: 'd4',
    pvMax: 12,
    elemento: 'sangue',
  } as const;
  const combateCom = (afinidade: 'sangue' | 'conhecimento', rodada = 1): EstadoDoCombate => ({
    ...COMBATE,
    rodada,
    turnoIndex: 1,
    participantes: [
      { ...BASE, afinidade },
      {
        ...BASE,
        id: 'p_zumbi',
        tipo: 'npc',
        nome: 'Zumbi',
        tokenId: 'tok_z',
        donoId: null,
        personagemId: null,
        ficha: ZUMBI_DE_SANGUE,
      },
    ],
  });
  const abrirAtaque = (combate: EstadoDoCombate) => {
    comToast(
      <ModalAtaque
        open
        onClose={vi.fn()}
        combate={combate}
        atacanteId="p_zumbi"
        mestre
        tokens={[token('tok_davi', 25), token('tok_z', 75)]}
        celula={50}
        enviar={vi.fn().mockResolvedValue({ ok: true })}
      />,
    );
  };

  it('a criatura do elemento da afinidade hesita na 1ª rodada: o mestre é avisado', () => {
    abrirAtaque(combateCom('sangue'));
    expect(screen.getByRole('note').textContent).toContain(
      'Davi tem afinidade com Sangue: na 1ª rodada',
    );
    cleanup();
    abrirAtaque(combateCom('sangue', 2));
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('o elemento que vence a afinidade marca o alvo fraco sozinho', () => {
    abrirAtaque(combateCom('conhecimento'));
    const fraco = screen.getByLabelText<HTMLInputElement>(
      'Alvo fraco ao elemento (dobra · afinidade)',
    );
    expect(fraco.checked).toBe(true);
    expect(fraco.disabled).toBe(true);
    expect(screen.queryByRole('note')).toBeNull();
  });
});

describe('poderes no ataque (Cap. 6)', () => {
  it('Pele de cicatriz: com a reação livre, vira +2 de proteção por 1 PD', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    comToast(
      <JanelaDeReacao
        open
        onClose={vi.fn()}
        combate={COMBATE}
        ataque={ATAQUE}
        enviar={enviar}
        ficha={{ ...DAVI, poderes: ['pele-de-cicatriz'] }}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Pele de cicatriz/ }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'combat.attackReact',
        ataqueId: 'atq_1',
        reacao: 'nenhuma',
        peleDeCicatriz: true,
      });
    });
  });

  it('sem o poder, ou sem reação, a Pele de cicatriz não aparece', () => {
    comToast(
      <JanelaDeReacao
        open
        onClose={vi.fn()}
        combate={COMBATE}
        ataque={ATAQUE}
        enviar={vi.fn()}
        ficha={DAVI}
      />,
    );
    expect(screen.queryByRole('button', { name: /Pele de cicatriz/ })).toBeNull();
    cleanup();
    comToast(
      <JanelaDeReacao
        open
        onClose={vi.fn()}
        combate={COMBATE}
        ataque={{ ...ATAQUE, reacoes: ['nenhuma'] }}
        enviar={vi.fn()}
        ficha={{ ...DAVI, poderes: ['pele-de-cicatriz'] }}
      />,
    );
    expect(screen.queryByRole('button', { name: /Pele de cicatriz/ })).toBeNull();
  });
});

describe('rituais ativos no ataque e no revide (Cap. 6)', () => {
  const comRituais: EstadoDoCombate = {
    ...COMBATE,
    rituaisAtivos: [
      {
        id: 'rat_1',
        ritualId: 'arma-atroz',
        ritualNome: 'Arma atroz',
        participanteId: 'p_davi',
        personagemId: 'chr_davi',
        nome: 'Davi',
        duracao: 'cena',
        desdeRodada: 1,
        sustentadoNaRodada: 1,
        total: null,
        arma: 'Faca',
        ampliado: true,
      },
      {
        id: 'rat_2',
        ritualId: 'odio-incontrolavel',
        ritualNome: 'Ódio incontrolável',
        participanteId: 'p_davi',
        personagemId: 'chr_davi',
        nome: 'Davi',
        duracao: 'cena',
        desdeRodada: 1,
        sustentadoNaRodada: 1,
        total: null,
      },
    ],
  };

  it('o golpe com a faca pede o d6 da Arma atroz, soma o Ódio e sobe a Luta', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    comToast(
      <ModalAtaque
        open
        onClose={vi.fn()}
        combate={comRituais}
        atacanteId="p_davi"
        mestre={false}
        tokens={[token('tok_davi', 25), token('tok_z', 75)]}
        celula={50}
        enviar={enviar}
        ficha={DAVI}
        armaInicial={1}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Atacar' }));
    expect(
      screen.getByText(
        /Ódio incontrolável: \+2 de dano; Arma atroz: \+d6 de dano; no crítico, o alvo fica Sangrando/,
      ),
    ).toBeTruthy();
    expect(screen.getByText('Ódio incontrolável: +1 passo.')).toBeTruthy();
    informar('Valor do d8 de Físico', '6');
    // Luta d8 sobe para d10.
    informar('Valor do d10 de Luta', '9');
    informar('Valor do d6 de Dano · Arma atroz', '4');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalled();
    });
    expect(enviar.mock.calls[0]?.[0]).toMatchObject({ dados: { valores: [6, 9], dano: [4] } });
  });

  it('o revide com a faca também pede o d6 da Arma atroz', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    comToast(
      <JanelaDeReacao
        open
        onClose={vi.fn()}
        combate={comRituais}
        ataque={ATAQUE}
        enviar={enviar}
        ficha={DAVI}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Revidar/ }));
    expect(
      screen.getByText(/o empate é seu \(Faca\); Ódio incontrolável: \+2 de dano/),
    ).toBeTruthy();
    informar('Valor do d8 de Físico', '6');
    informar('Valor do d10 de Luta', '9');
    informar('Valor do d6 de Dano · Arma atroz', '3');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'combat.attackReact',
        ataqueId: 'atq_1',
        reacao: 'revidar',
        dados: { valores: [6, 9], dano: [3], origem: 'mao' },
      });
    });
  });
});
