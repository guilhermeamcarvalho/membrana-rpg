// A gaveta compacta do Escudo na mesa: cabeçalho com "Completo", abas Cena, Itens e Pistas,
// ameaças em acordeão com PV rápido e rolagem secreta, relógios numa linha e pistas com a
// visibilidade num toque.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import type {
  EstadoDoCombate,
  NotasDoEscudo,
  ParticipanteDoCombate,
  PistaNaMesa,
} from '@membrana/shared';
import { json, servidor } from '../teste/apoio.tsx';
import { ToastProvider } from '../ui/index.ts';
import { CombateDaMesa } from './CombateDaMesa.tsx';
import { ConteudoDaGavetaDaMesa } from './GavetaDaMesa.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const ZUMBI = {
  id: 'amc_z',
  titulo: 'Zumbi',
  texto: 'Arrasta a perna.',
  ficha: {
    fisico: 'd8' as const,
    mente: 'd4' as const,
    emocao: 'd6' as const,
    acrobacia: 'd4' as const,
    luta: 'd6' as const,
    pontaria: 'd4' as const,
    pvMax: 8,
    pdMax: 4,
  },
};
const VIGIA = { id: 'amc_v', titulo: 'Vigia do portão', texto: '' };

const NOTAS: NotasDoEscudo = {
  regras: [],
  ameacas: [ZUMBI, VIGIA],
  relogios: [{ id: 'rel_1', titulo: 'Ritual', segmentos: 4, preenchidos: 1 }],
  segredos: [],
};

const URL_NOTAS = '/api/campanhas/cmp_1/escudo/notas';

function pista(extra: Partial<PistaNaMesa> = {}): PistaNaMesa {
  return {
    id: 'pst_1',
    titulo: 'Bilhete rasgado',
    texto: '',
    notaMestre: '',
    x: 0,
    y: 0,
    visivel: false,
    descoberta: false,
    ...extra,
  };
}

function participante(extra: Partial<ParticipanteDoCombate> = {}): ParticipanteDoCombate {
  return {
    id: 'cpt_z',
    nome: 'Zumbi',
    tokenId: null,
    donoId: null,
    personagemId: null,
    oculto: false,
    incapacitado: false,
    condicoes: [],
    iniciativa: 10,
    ameacaId: 'amc_z',
    pv: 5,
    pvMax: 8,
    ...extra,
  } as ParticipanteDoCombate;
}

function abrir({
  pistas = [],
  combate = null,
}: { pistas?: PistaNaMesa[]; combate?: EstadoDoCombate | null } = {}) {
  const chamadas = servidor({
    [`GET ${URL_NOTAS}`]: json(200, { notas: NOTAS }),
    [`PUT ${URL_NOTAS}`]: json(200, { notas: NOTAS }),
    'GET /api/me/itens': json(200, { itens: [] }),
  });
  const enviar = vi.fn().mockResolvedValue({ ok: true });
  const aoFechar = vi.fn();
  const aoAbrir = vi.fn();
  const aoAbrirItens = vi.fn();
  render(
    <ToastProvider>
      <MemoryRouter>
        <CombateDaMesa value={combate}>
          <ConteudoDaGavetaDaMesa
            gaveta={{ tipo: 'escudo' }}
            campanhaId="cmp_1"
            caso={null}
            ameacas={NOTAS.ameacas}
            personagens={[{ id: 'chr_davi', donoId: 'usr_1', nome: 'Davi', perfil: null }]}
            pistas={pistas}
            enviar={enviar}
            aoAbrir={aoAbrir}
            aoFechar={aoFechar}
            aoAbrirItens={aoAbrirItens}
          />
        </CombateDaMesa>
      </MemoryRouter>
    </ToastProvider>,
  );
  const gaveta = screen.getByRole('complementary', { name: 'Escudo' });
  return { gaveta, chamadas, enviar, aoFechar, aoAbrir, aoAbrirItens };
}

function combate(p: ParticipanteDoCombate): EstadoDoCombate {
  return { ativo: true, rodada: 1, turnoIndex: 0, participantes: [p] };
}

describe('Gaveta compacta do Escudo', () => {
  it('cabeçalho: Escudo à esquerda, "Completo" ao lado do fechar, sem os botões do rodapé', async () => {
    const { gaveta, aoFechar } = abrir();
    expect(gaveta.classList.contains('compacta')).toBe(true);
    const completo = within(gaveta).getByRole('link', { name: /Completo/ });
    // A seta é o ícone de link externo (nada de emoji no client).
    expect(completo.textContent).toBe('Completo');
    expect(completo.querySelector('svg')).not.toBeNull();
    expect(completo.getAttribute('href')).toBe('/campanhas/cmp_1/escudo');
    expect(completo.getAttribute('target')).toBe('_blank');
    fireEvent.click(within(gaveta).getByRole('button', { name: 'Fechar Escudo' }));
    expect(aoFechar).toHaveBeenCalled();
    await within(gaveta).findByText('Zumbi');
    expect(within(gaveta).queryByText('Itens do Escudo')).toBeNull();
    expect(within(gaveta).queryByText('Escudo completo')).toBeNull();
  });

  it('abas Cena (aberta), Itens e Pistas logo abaixo do cabeçalho', () => {
    const { gaveta } = abrir();
    const abas = within(gaveta).getByRole('tablist', { name: 'Escudo' });
    const nomes = within(abas)
      .getAllByRole('tab')
      .map((a) => a.textContent);
    expect(nomes).toEqual(['Cena', 'Itens', 'Pistas']);
    expect(within(abas).getByRole('tab', { name: 'Cena' }).getAttribute('aria-selected')).toBe(
      'true',
    );
  });

  it('ameaça recolhida: nome, PV compacto e o dado; NPC sem ficha só com o nome, discreto', async () => {
    const { gaveta } = abrir();
    const zumbi = await within(gaveta).findByRole('button', { name: 'Zumbi' });
    expect(zumbi.getAttribute('aria-expanded')).toBe('false');
    expect(within(gaveta).getByText('PV 8/8')).toBeDefined();
    expect(within(gaveta).getByRole('button', { name: 'Rolar Zumbi' })).toBeDefined();
    expect(within(gaveta).queryByText('sem ficha')).toBeNull();
    const vigia = within(gaveta).getByRole('button', { name: 'Vigia do portão' });
    expect(vigia.classList.contains('muted')).toBe(true);
    expect(within(gaveta).queryByRole('button', { name: 'Rolar Vigia do portão' })).toBeNull();
    // Recolhida, a rolagem não aparece.
    expect(within(gaveta).queryByRole('button', { name: 'Rolar em segredo' })).toBeNull();
  });

  it('ameaça aberta: atributos numa linha, a nota, perícia, DT e "Rolar em segredo"', async () => {
    const { gaveta, aoAbrir } = abrir();
    fireEvent.click(await within(gaveta).findByRole('button', { name: 'Zumbi' }));
    expect(
      within(gaveta).getByRole('button', { name: 'Zumbi' }).getAttribute('aria-expanded'),
    ).toBe('true');
    expect(within(gaveta).getByText('FÍS d8 · MEN d4 · EMO d6')).toBeDefined();
    expect(within(gaveta).getByText('Arrasta a perna.')).toBeDefined();
    expect(within(gaveta).getByRole('combobox', { name: 'Perícia da ameaça Zumbi' })).toBeDefined();
    expect(within(gaveta).getByRole('button', { name: 'Rolar em segredo' })).toBeDefined();
    fireEvent.click(within(gaveta).getByRole('button', { name: 'Ficha completa' }));
    expect(aoAbrir).toHaveBeenCalledWith({ tipo: 'ameaca', ameacaId: 'amc_z' });
    // Clicar de novo recolhe.
    fireEvent.click(within(gaveta).getByRole('button', { name: 'Zumbi' }));
    expect(within(gaveta).queryByRole('button', { name: 'Rolar em segredo' })).toBeNull();
  });

  it('o dado também abre a ameaça para rolar', async () => {
    const { gaveta } = abrir();
    fireEvent.click(await within(gaveta).findByRole('button', { name: 'Rolar Zumbi' }));
    expect(within(gaveta).getByRole('button', { name: 'Rolar em segredo' })).toBeDefined();
  });

  it('NPC sem ficha aberto: a nota e o caminho para montar a ficha', async () => {
    const { gaveta } = abrir();
    fireEvent.click(await within(gaveta).findByRole('button', { name: 'Vigia do portão' }));
    expect(within(gaveta).getByText(/Sem ficha de combate/)).toBeDefined();
  });

  it('fora do combate, o − e o + contam o PV ali mesmo, entre 0 e o máximo', async () => {
    const { gaveta, enviar } = abrir();
    const mais = await within(gaveta).findByRole('button', { name: 'Curar 1 PV de Zumbi' });
    expect(mais.hasAttribute('disabled')).toBe(true);
    fireEvent.click(within(gaveta).getByRole('button', { name: 'Tirar 1 PV de Zumbi' }));
    expect(within(gaveta).getByText('PV 7/8')).toBeDefined();
    fireEvent.click(within(gaveta).getByRole('button', { name: 'Curar 1 PV de Zumbi' }));
    expect(within(gaveta).getByText('PV 8/8')).toBeDefined();
    expect(enviar).not.toHaveBeenCalled();
  });

  it('no combate, o PV é o do participante e o − e o + mandam dano e cura', async () => {
    const { gaveta, enviar } = abrir({ combate: combate(participante()) });
    expect(await within(gaveta).findByText('PV 5/8')).toBeDefined();
    fireEvent.click(within(gaveta).getByRole('button', { name: 'Tirar 1 PV de Zumbi' }));
    fireEvent.click(within(gaveta).getByRole('button', { name: 'Curar 1 PV de Zumbi' }));
    expect(enviar).toHaveBeenCalledWith({
      type: 'combat.applyDamage',
      participanteId: 'cpt_z',
      valor: 1,
      tipo: 'pv',
    });
    expect(enviar).toHaveBeenCalledWith({
      type: 'combat.applyHeal',
      participanteId: 'cpt_z',
      valor: 1,
      tipo: 'pv',
    });
  });

  it('no combate, com o participante a 0 PV, o − fica desligado', async () => {
    const { gaveta } = abrir({ combate: combate(participante({ pv: 0 })) });
    const menos = await within(gaveta).findByRole('button', { name: 'Tirar 1 PV de Zumbi' });
    expect(menos.hasAttribute('disabled')).toBe(true);
  });

  it('relógio compacto: título e progresso numa linha, − e + que gravam no Escudo', async () => {
    const { gaveta, chamadas } = abrir();
    const relogio = await within(gaveta).findByRole('group', { name: 'Relógio Ritual' });
    expect(relogio.textContent).toContain('Ritual');
    expect(within(relogio).getByText('1/4')).toBeDefined();
    fireEvent.click(within(relogio).getByRole('button', { name: 'Avançar Ritual' }));
    await waitFor(() => {
      const put = chamadas.find((c) => c.metodo === 'PUT');
      expect(put?.corpo).toMatchObject({ relogios: [{ id: 'rel_1', preenchidos: 2 }] });
    });
    expect(within(relogio).getByText('2/4')).toBeDefined();
  });

  it('aba Itens: os itens do Escudo para entregar a um personagem e o atalho para a aba Itens', async () => {
    const { gaveta, chamadas, aoAbrirItens } = abrir();
    fireEvent.click(within(gaveta).getByRole('tab', { name: 'Itens' }));
    expect(
      within(gaveta).getByRole('combobox', { name: 'Entregar para qual personagem' }),
    ).toBeDefined();
    expect(within(gaveta).getByRole('region', { name: 'Entregar do Escudo' })).toBeDefined();
    await waitFor(() => {
      expect(chamadas.some((c) => c.url === '/api/me/itens')).toBe(true);
    });
    fireEvent.click(within(gaveta).getByRole('button', { name: 'Itens dos personagens' }));
    expect(aoAbrirItens).toHaveBeenCalled();
  });

  it('aba Pistas: as pistas da cena com a visibilidade para os jogadores num toque', () => {
    const { gaveta, enviar } = abrir({
      pistas: [pista(), pista({ id: 'pst_2', titulo: 'Chave', visivel: true })],
    });
    fireEvent.click(within(gaveta).getByRole('tab', { name: 'Pistas' }));
    const mostrar = within(gaveta).getByRole('button', {
      name: 'Visível para os jogadores: Bilhete rasgado',
    });
    expect(mostrar.getAttribute('aria-pressed')).toBe('false');
    expect(
      within(gaveta)
        .getByRole('button', { name: 'Visível para os jogadores: Chave' })
        .getAttribute('aria-pressed'),
    ).toBe('true');
    fireEvent.click(mostrar);
    expect(enviar).toHaveBeenCalledWith({ type: 'clue.update', pistaId: 'pst_1', visivel: true });
  });

  it('aba Pistas vazia: diz que a cena não tem pistas', () => {
    const { gaveta } = abrir();
    fireEvent.click(within(gaveta).getByRole('tab', { name: 'Pistas' }));
    expect(within(gaveta).getByText('Nenhuma pista nesta cena.')).toBeDefined();
  });
});

describe('Mover o mini-Escudo', () => {
  /** Arrasta pela alça (o cabeçalho) de um ponto a outro. */
  function arrastar(alca: Element, de: [number, number], para: [number, number]) {
    fireEvent.pointerDown(alca, { button: 0, clientX: de[0], clientY: de[1] });
    fireEvent.pointerMove(window, { clientX: para[0], clientY: para[1] });
    fireEvent.pointerUp(window, { clientX: para[0], clientY: para[1] });
  }

  const alcaDe = (gaveta: HTMLElement) => within(gaveta).getByRole('heading', { name: 'Escudo' });

  it('arrastando pelo cabeçalho, o Escudo vai para onde for solto', () => {
    const { gaveta } = abrir();
    expect(gaveta.style.left).toBe('');
    arrastar(alcaDe(gaveta), [100, 100], [160, 130]);
    expect(gaveta.style.left).toBe('60px');
    expect(gaveta.style.top).toBe('30px');
    expect(gaveta.style.right).toBe('auto');
    expect(gaveta.classList.contains('movida')).toBe(true);
  });

  it('fechado e aberto de novo, volta ao último lugar', () => {
    const { gaveta } = abrir();
    arrastar(alcaDe(gaveta), [10, 10], [90, 50]);
    cleanup();
    const { gaveta: denovo } = abrir();
    expect(denovo.style.left).toBe('80px');
    expect(denovo.style.top).toBe('40px');
  });

  it('os botões e o link do cabeçalho não arrastam', () => {
    const { gaveta } = abrir();
    const fechar = within(gaveta).getByRole('button', { name: 'Fechar Escudo' });
    arrastar(fechar, [10, 10], [90, 50]);
    arrastar(within(gaveta).getByRole('link', { name: /Completo/ }), [10, 10], [90, 50]);
    expect(gaveta.style.left).toBe('');
  });

  it('só o botão principal do mouse arrasta', () => {
    const { gaveta } = abrir();
    fireEvent.pointerDown(alcaDe(gaveta), { button: 2, clientX: 0, clientY: 0 });
    fireEvent.pointerMove(window, { clientX: 50, clientY: 50 });
    fireEvent.pointerUp(window);
    expect(gaveta.style.left).toBe('');
  });

  it('duplo clique no cabeçalho devolve o Escudo ao canto e esquece o lugar', () => {
    const { gaveta } = abrir();
    arrastar(alcaDe(gaveta), [10, 10], [90, 50]);
    fireEvent.doubleClick(alcaDe(gaveta));
    expect(gaveta.style.left).toBe('');
    cleanup();
    expect(abrir().gaveta.style.left).toBe('');
  });
});
