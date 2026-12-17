import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import {
  DESARMADO,
  fichaDoDavi,
  RITUAIS_OP2,
  type EstadoDoCombate,
  type FichaDeAmeaca,
  type ParticipanteDoCombate,
  type TokenNaMesa,
} from '@membrana/shared';
import { ToastProvider } from '../ui/index.ts';
import { HudCombate, type Mira } from './HudCombate.tsx';

afterEach(cleanup);

const FACA = { ...DESARMADO, nome: 'Faca', base: 'RA' as const, bonus: 1 };
const GARRAS = { nome: 'Garras', base: 'RA', bonus: 3, alcance: 'corpo', quadrados: 1 } as const;

const FICHA_ZUMBI: FichaDeAmeaca = {
  fisico: 'd8',
  mente: 'd4',
  emocao: 'd4',
  acrobacia: 'd4',
  luta: 'd8',
  pontaria: 'd4',
  pvMax: 8,
  golpes: [GARRAS],
};

const DAVI: ParticipanteDoCombate = {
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
  armas: [DESARMADO, FACA],
  reacoes: 1,
};
const ZUMBI: ParticipanteDoCombate = {
  ...DAVI,
  id: 'p_zumbi',
  tipo: 'npc',
  nome: 'Zumbi',
  tokenId: 'tok_z',
  donoId: null,
  personagemId: null,
  armas: [],
  reacoes: 0,
  ficha: FICHA_ZUMBI,
};

const combate = (turnoIndex: number, extra: Partial<EstadoDoCombate> = {}): EstadoDoCombate => ({
  ativo: true,
  rodada: 1,
  turnoIndex,
  participantes: [DAVI, ZUMBI],
  turno: { acaoImportante: false, inicio: null },
  ...extra,
});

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

const RITUAL = (() => {
  const r = RITUAIS_OP2.find((x) => x.circulo === 1 && x.elemento !== 'medo');
  if (!r) throw new Error('Sem ritual de 1º círculo nos dados.');
  return r;
})();

function montar(
  c: EstadoDoCombate,
  {
    mestre = false,
    mira = null,
    ficha = { ...fichaDoDavi(), impeto: 2, nex: 1, rituais: [RITUAL.id] },
  }: { mestre?: boolean; mira?: Mira | null; ficha?: ReturnType<typeof fichaDoDavi> | null } = {},
) {
  const enviar = vi.fn().mockResolvedValue({ ok: true });
  const aoMirar = vi.fn();
  render(
    <ToastProvider>
      <HudCombate
        combate={c}
        tokens={[token('tok_davi', 25), token('tok_z', 75)]}
        celula={50}
        mestre={mestre}
        meuId={mestre ? 'usr_m' : 'usr_bia'}
        meuPersonagemId={mestre ? null : 'chr_davi'}
        ficha={ficha}
        celular={false}
        mira={mira}
        aoMirar={aoMirar}
        enviar={enviar}
      />
    </ToastProvider>,
  );
  return { enviar, aoMirar, hud: screen.getByRole('region', { name: 'Turno no combate' }) };
}

describe('HUD do jogador (issue 236)', () => {
  it('na vez: orçamento do turno, armas, rituais, Ímpeto e encerrar turno', () => {
    const { enviar, aoMirar, hud } = montar(combate(0));
    expect(within(hud).getByText('Ação')).toBeTruthy();
    expect(within(hud).getByText('Movimento 6/6')).toBeTruthy();
    expect(within(hud).getByText('Reação usada')).toBeTruthy();

    fireEvent.click(within(hud).getByRole('button', { name: /\+d4/ }));
    fireEvent.click(within(hud).getByRole('button', { name: 'Atacar com Faca' }));
    expect(aoMirar).toHaveBeenCalledWith({
      atacanteId: 'p_davi',
      arma: { tipo: 'arma', indice: 1 },
      impeto: true,
    });

    fireEvent.click(within(hud).getByRole('button', { name: 'Encerrar turno' }));
    expect(enviar).toHaveBeenCalledWith({ type: 'combat.finishTurn' });
  });

  it('com a ação usada e o token já andando, mostra o que sobrou', () => {
    const { hud } = montar(
      combate(0, { turno: { acaoImportante: true, inicio: { x: 25, y: 25 } } }),
    );
    expect(within(hud).getByText('Ação usada')).toBeTruthy();
    expect(within(hud).getByText('Movimento 6/6')).toBeTruthy();
  });

  it('duas faixas: o encerrar no cabeçalho; os ataques, com o desarmado por último, e as habilidades embaixo', () => {
    const { aoMirar, hud } = montar(combate(0));
    const acoes = within(hud).getByRole('group', { name: 'Ações do turno' });
    expect(within(acoes).queryByRole('button', { name: 'Encerrar turno' })).toBeNull();
    const nomes = within(acoes)
      .getAllByRole('button')
      .map((b) => b.getAttribute('aria-label') ?? b.textContent);
    expect(nomes).toEqual(['Atacar com Faca', 'Ataque desarmado', 'Rituais', 'Ímpeto +d4 (2/3)']);

    fireEvent.click(within(acoes).getByRole('button', { name: 'Ataque desarmado' }));
    expect(aoMirar).toHaveBeenCalledWith({
      atacanteId: 'p_davi',
      arma: { tipo: 'arma', indice: 0 },
      impeto: false,
    });
  });

  it('os botões de ataque mostram o nome curto e a dica com o nome inteiro, o alcance e o dano', () => {
    const pistola = {
      ...DESARMADO,
      nome: 'Pistola / Revólver',
      base: 'RA' as const,
      bonus: 3,
      alcance: 'curto' as const,
    };
    const tiro = { ...pistola, nome: 'Fuzil de assalto (Tiro)', alcance: 'medio' as const };
    const rajada = { ...tiro, nome: 'Fuzil de assalto (Rajada)', rajada: true as const };
    const davi = {
      ...DAVI,
      armas: [DESARMADO, { ...FACA, nome: 'Faca / Canivete (Leve)' }, pistola, tiro, rajada],
    };
    const { hud } = montar({ ...combate(0), participantes: [davi, ZUMBI] });
    const faca = within(hud).getByRole('button', { name: 'Atacar com Faca / Canivete (Leve)' });
    expect(faca.textContent).toBe('Faca');
    expect(faca.getAttribute('title')).toBe('Faca / Canivete (Leve) · Corpo a corpo · RA+1');
    expect(
      within(hud).getByRole('button', { name: 'Atacar com Pistola / Revólver' }).textContent,
    ).toBe('Pistola');
    const botaoDaRajada = within(hud).getByRole('button', {
      name: 'Atacar com Fuzil de assalto (Rajada)',
    });
    expect(botaoDaRajada.textContent).toBe('Fuzil · Rajada');
    expect(botaoDaRajada.getAttribute('title')).toBe(
      'Fuzil de assalto (Rajada) · Alcance médio · RA+3 · rajada +d6',
    );
  });

  it('o orçamento do turno é texto, não botão', () => {
    const { hud } = montar(combate(0));
    expect(within(hud).getByText('Ação').closest('button')).toBeNull();
    expect(within(hud).queryByRole('button', { name: /Movimento/ })).toBeNull();
  });

  it('os rituais abrem a janela de conjurar', () => {
    const { hud } = montar(combate(0));
    fireEvent.click(within(hud).getByRole('button', { name: 'Rituais' }));
    expect(screen.getByRole('button', { name: `Conjurar ${RITUAL.nome}` })).toBeTruthy();
  });

  it('com a ação importante já usada, os rituais esmaecem e o clique avisa, sem abrir', async () => {
    const { hud } = montar(combate(0, { turno: { acaoImportante: true, inicio: null } }));
    const rituais = within(hud).getByRole('button', { name: 'Rituais' });
    expect(rituais.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(rituais);
    expect(await screen.findByText('Não dá para conjurar')).toBeTruthy();
    expect(
      screen.getByText('Você já usou a ação importante deste turno. Mova-se ou encerre o turno.'),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: `Conjurar ${RITUAL.nome}` })).toBeNull();
  });

  it('fora da vez: compacta, só a reação', () => {
    const { hud } = montar(combate(1));
    expect(within(hud).getByText('Reação usada')).toBeTruthy();
    expect(within(hud).queryByRole('button', { name: 'Atacar com Faca' })).toBeNull();
    expect(within(hud).queryByRole('button', { name: 'Encerrar turno' })).toBeNull();
  });

  it('com um ataque em andamento, as armas esperam: o clique avisa o porquê e não mira', async () => {
    const { aoMirar, hud } = montar(
      combate(0, { ataque: { id: 'atq_1' } as NonNullable<EstadoDoCombate['ataque']> }),
    );
    const faca = within(hud).getByRole('button', { name: 'Atacar com Faca' });
    expect(faca.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(faca);
    expect(aoMirar).not.toHaveBeenCalled();
    expect(await screen.findByText('Não dá para atacar')).toBeTruthy();
    expect(screen.getByText('Há um ataque esperando resolução: termine-o antes.')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('com a ação importante já usada, o desarmado também avisa', async () => {
    const { aoMirar, hud } = montar(combate(0, { turno: { acaoImportante: true, inicio: null } }));
    fireEvent.click(within(hud).getByRole('button', { name: 'Ataque desarmado' }));
    expect(aoMirar).not.toHaveBeenCalled();
    expect(
      await screen.findByText(
        'Você já usou a ação importante deste turno. Mova-se ou encerre o turno.',
      ),
    ).toBeTruthy();
  });

  it('mirando: a dica e o cancelar; com o alvo escolhido, abre o ataque já preenchido', () => {
    const mira: Mira = { atacanteId: 'p_davi', arma: { tipo: 'arma', indice: 1 }, impeto: false };
    const { aoMirar, hud } = montar(combate(0), { mira });
    expect(within(hud).getByText(/Clique no alvo/)).toBeTruthy();
    fireEvent.click(within(hud).getByRole('button', { name: 'Cancelar mira' }));
    expect(aoMirar).toHaveBeenCalledWith(null);
    cleanup();

    montar(combate(0), { mira: { ...mira, alvoId: 'p_zumbi' } });
    const janela = screen.getByRole('dialog', { name: 'Davi ataca' });
    expect(within(janela).getByRole('combobox', { name: 'Alvo' })).toHaveProperty(
      'value',
      'p_zumbi',
    );
    expect(within(janela).getByRole('combobox', { name: 'Arma' })).toHaveProperty('value', '1');
  });
});

describe('HUD do mestre (issue 236)', () => {
  it('na vez da ameaça: os golpes da ficha e o próximo turno', () => {
    const { enviar, aoMirar, hud } = montar(combate(1), { mestre: true, ficha: null });
    fireEvent.click(within(hud).getByRole('button', { name: 'Atacar com Garras' }));
    expect(aoMirar).toHaveBeenCalledWith({
      atacanteId: 'p_zumbi',
      arma: { tipo: 'golpe', indice: 0 },
      impeto: false,
    });
    fireEvent.click(within(hud).getByRole('button', { name: 'Próximo turno' }));
    expect(enviar).toHaveBeenCalledWith({ type: 'combat.nextTurn' });
  });

  it('ameaça sem golpes: um Atacar que abre a arma descrita', () => {
    const semGolpes = { ...ZUMBI, ficha: { ...FICHA_ZUMBI, golpes: [] } };
    const { aoMirar, hud } = montar(
      { ...combate(1), participantes: [DAVI, semGolpes] },
      { mestre: true, ficha: null },
    );
    fireEvent.click(within(hud).getByRole('button', { name: 'Atacar' }));
    expect(aoMirar).toHaveBeenCalledWith({
      atacanteId: 'p_zumbi',
      arma: { tipo: 'outra' },
      impeto: false,
    });
  });

  it('na vez de um jogador, a HUD do mestre não aparece', () => {
    render(
      <ToastProvider>
        <HudCombate
          combate={combate(0)}
          tokens={[]}
          celula={50}
          mestre
          meuId="usr_m"
          meuPersonagemId={null}
          ficha={null}
          celular={false}
          mira={null}
          aoMirar={vi.fn()}
          enviar={vi.fn()}
        />
      </ToastProvider>,
    );
    expect(screen.queryByRole('region', { name: 'Turno no combate' })).toBeNull();
  });
});

describe('sem mapa para mirar', () => {
  it('sem o token de quem ataca no mapa, a arma abre o ataque direto, com a lista de alvos', () => {
    const enviar = vi.fn();
    const aoMirar = vi.fn();
    render(
      <ToastProvider>
        <HudCombate
          combate={combate(0)}
          tokens={[]}
          celula={0}
          mestre={false}
          meuId="usr_bia"
          meuPersonagemId="chr_davi"
          ficha={null}
          celular={false}
          mira={null}
          aoMirar={aoMirar}
          enviar={enviar}
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Atacar com Faca' }));
    expect(aoMirar).toHaveBeenCalledWith({
      atacanteId: 'p_davi',
      arma: { tipo: 'arma', indice: 1 },
      impeto: false,
      alvoId: null,
    });
  });

  it('com alvo nulo, o ataque abre sem a dica da mira', () => {
    montar(combate(0), {
      mira: {
        atacanteId: 'p_davi',
        arma: { tipo: 'arma', indice: 1 },
        impeto: false,
        alvoId: null,
      },
    });
    expect(screen.queryByText(/Clique no alvo/)).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Davi ataca' })).toBeTruthy();
  });
});

describe('mira vinda do menu do token (issue 244)', () => {
  it('com a arma a escolher, o ataque abre com o alvo e a arma padrão da ficha', () => {
    montar(combate(0), {
      mira: { atacanteId: 'p_davi', arma: { tipo: 'escolher' }, impeto: false, alvoId: 'p_zumbi' },
    });
    const janela = screen.getByRole('dialog', { name: 'Davi ataca' });
    expect(within(janela).getByRole('combobox', { name: 'Alvo' })).toHaveProperty(
      'value',
      'p_zumbi',
    );
    expect(within(janela).getByRole('combobox', { name: 'Arma' })).toHaveProperty('value', '1');
  });
});
