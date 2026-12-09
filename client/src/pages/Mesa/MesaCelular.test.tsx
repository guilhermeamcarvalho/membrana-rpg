// A mesa no celular (4.15, 4.16, 4.17): a mesma página, com a barra de baixo e a gaveta. O jsdom
// responde à consulta do useCelular como uma tela de 390 px.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type {
  ComandoDaMesa,
  EventoDaMesa,
  ItemDoInventario,
  RespostaDoComando,
  VisaoDaMesa,
} from '@membrana/shared';
import type { PalcoProps } from '../../mesa/Palco.tsx';
import { CONSULTA_DO_CELULAR } from '../../mesa/celular/useCelular.ts';
import { abrir, detalhe, json, personagem, servidor } from '../../teste/apoio.tsx';

type Ouvinte = (...args: unknown[]) => void;

/** Um Socket.IO de mentira, como o do Mesa.test.tsx: dispara eventos e guarda os comandos. */
class SocketFalso {
  connected = false;
  ouvintes = new Map<string, Ouvinte[]>();
  comandos: ComandoDaMesa[] = [];
  connect = vi.fn();
  disconnect = vi.fn();
  on(evento: string, ouvinte: Ouvinte) {
    this.ouvintes.set(evento, [...(this.ouvintes.get(evento) ?? []), ouvinte]);
    return this;
  }
  timeout() {
    return {
      emitWithAck: (_evento: string, comando: ComandoDaMesa): Promise<RespostaDoComando> => {
        this.comandos.push(comando);
        return Promise.resolve({ ok: true });
      },
    };
  }
  disparar(evento: string, ...args: unknown[]) {
    act(() => {
      for (const ouvinte of this.ouvintes.get(evento) ?? []) ouvinte(...args);
    });
  }
  receber(evento: EventoDaMesa) {
    this.disparar('evt', evento);
  }
}

const falso = vi.hoisted(() => ({ sockets: [] as unknown[] }));

vi.mock('socket.io-client', () => ({
  io: () => {
    const socket = new SocketFalso();
    falso.sockets.push(socket);
    return socket;
  },
}));

// O jsdom não tem canvas: o palco vira um marcador.
vi.mock('../../mesa/Palco.tsx', () => ({
  Palco: (props: PalcoProps) => <div data-testid="palco">{props.visao.mapa.nome}</div>,
}));

const socket = () => falso.sockets.at(-1) as SocketFalso;

const visao = (campos: Partial<VisaoDaMesa> = {}): VisaoDaMesa => ({
  papel: 'jogador',
  mapa: {
    id: 'map_1',
    nome: 'Rádio, 2º andar',
    imagem: `${'a'.repeat(64)}.webp`,
    largura: 1000,
    altura: 800,
    grade: { celula: 50, deslocamentoX: 0, deslocamentoY: 0 },
  },
  tokens: [],
  props: [],
  breu: [],
  nevoa: 0,
  nevoaAreas: [],
  pois: [],
  passagens: [],
  pistas: [],
  inventario: [],
  trilha: null,
  ...campos,
});

async function naMesa(estado: VisaoDaMesa, rotas: Parameters<typeof servidor>[0] = {}) {
  servidor({ 'GET /api/campanhas/cmp_1': json(200, { campanha: detalhe() }), ...rotas });
  abrir('/campanhas/cmp_1/mesa');
  await screen.findByText('Conectando à mesa…', undefined, { timeout: 5000 });
  await waitFor(() => {
    expect(falso.sockets.length).toBeGreaterThan(0);
  });
  socket().connected = true;
  socket().disparar('connect');
  socket().receber({ type: 'mesa.estado', estado, seq: 1 });
  await screen.findByTestId('palco');
}

const barra = () => screen.getByRole('navigation', { name: 'Mesa' });
const aba = (nome: string) => within(barra()).getByRole('button', { name: nome });
const nomesDaBarra = () =>
  within(barra())
    .getAllByRole('button')
    .map((b) => b.getAttribute('aria-label'));

beforeEach(() => {
  falso.sockets.length = 0;
  localStorage.clear();
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    matches: consulta === CONSULTA_DO_CELULAR,
    media: consulta,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('mesa no celular: jogador (4.15)', () => {
  it('a barra tem Mapa, Ficha, Teste, Pistas e Chat, sem os painéis do computador', async () => {
    await naMesa(visao());
    expect(nomesDaBarra()).toEqual(['Mapa', 'Ficha', 'Teste', 'Pistas', 'Chat']);
    expect(aba('Mapa').getAttribute('aria-pressed')).toBe('true');
    expect(screen.queryByRole('complementary', { name: 'Você e o grupo' })).toBeNull();
    expect(screen.queryByRole('complementary', { name: 'Chat e registros' })).toBeNull();
    // A faixa do que é só computador é do mestre (4.17).
    expect(screen.queryByText(/só se editam no computador/)).toBeNull();
    // No mapa, só Mover, Medir e Marcar: Dados é a aba Teste.
    const ferramentas = screen.getByRole('toolbar', { name: 'Ferramentas do jogador' });
    expect(within(ferramentas).getAllByRole('button')).toHaveLength(3);
  });

  it('as cinco abas continuam clicáveis com a gaveta aberta ou fechada', async () => {
    await naMesa(visao());
    for (const nome of ['Ficha', 'Teste', 'Pistas', 'Chat']) {
      fireEvent.click(aba(nome));
      expect(screen.getByRole('region', { name: nome })).toBeDefined();
      expect(aba(nome).getAttribute('aria-pressed')).toBe('true');
    }
    // Mapa recolhe a gaveta; tocar de novo na aba aberta também.
    fireEvent.click(aba('Mapa'));
    expect(screen.queryByRole('region', { name: 'Chat' })).toBeNull();
    fireEvent.click(aba('Teste'));
    fireEvent.click(aba('Teste'));
    expect(screen.queryByRole('region', { name: 'Teste' })).toBeNull();
    expect(aba('Mapa').getAttribute('aria-pressed')).toBe('true');
  });

  it('a alça da gaveta volta ao mapa', async () => {
    await naMesa(visao());
    fireEvent.click(aba('Pistas'));
    fireEvent.click(screen.getByRole('button', { name: 'Recolher pistas e voltar ao mapa' }));
    expect(screen.queryByRole('region', { name: 'Pistas' })).toBeNull();
    expect(aba('Mapa').getAttribute('aria-pressed')).toBe('true');
  });

  it('a tecla / abre a gaveta do chat', async () => {
    await naMesa(visao());
    fireEvent.keyDown(window, { key: '/' });
    expect(await screen.findByRole('region', { name: 'Chat' })).toBeDefined();
  });
});

describe('mesa no celular: gavetas (4.16)', () => {
  it('Teste: a perícia num seletor; com dados físicos, informa no modal em tela cheia', async () => {
    const daviFisico = personagem({}, { modoDados: 'fisico' });
    await naMesa(visao(), {
      'GET /api/campanhas/cmp_1': json(200, {
        campanha: detalhe({ meuPersonagem: { id: daviFisico.id, nome: daviFisico.ficha.nome } }),
      }),
      'GET /api/personagens/chr_davi': json(200, { personagem: daviFisico }),
    });

    fireEvent.click(aba('Teste'));
    const gaveta = screen.getByRole('region', { name: 'Teste' });
    fireEvent.change(await within(gaveta).findByRole('combobox', { name: 'Perícia para testar' }), {
      target: { value: 'percepcao' },
    });
    // O jogador não escolhe DT: o teste sai sem ela e o mestre decide.
    expect(within(gaveta).queryByRole('combobox', { name: /DT/ })).toBeNull();
    fireEvent.click(within(gaveta).getByRole('button', { name: /Testar Percepção/ }));

    const modal = await screen.findByRole('dialog');
    expect(modal.className).toContain('cheia');
    const campos = within(modal).getAllByLabelText(/^Valor do /);
    for (const campo of campos) fireEvent.change(campo, { target: { value: '4' } });
    fireEvent.click(within(modal).getByRole('button', { name: 'Enviar resultado' }));

    await waitFor(() => {
      expect(socket().comandos).toContainEqual({
        type: 'test.report',
        personagemId: 'chr_davi',
        periciaId: 'percepcao',
        resultado: { modo: 'dados', valores: campos.map(() => 4) },
      });
    });
  });

  it('Pistas: Minhas apresenta ao grupo, Do grupo lista as apresentadas, Itens à parte', async () => {
    const item = (campos: Pick<ItemDoInventario, 'pistaId' | 'titulo' | 'apresentada'>) => ({
      personagemId: 'chr_davi',
      em: '2026-11-26T20:00:00.000Z',
      texto: '',
      ...campos,
    });
    await naMesa(
      visao({
        inventario: [
          item({ pistaId: 'pst_1', titulo: 'Fita 33', apresentada: false }),
          item({ pistaId: 'pst_2', titulo: 'Chave do arquivo', apresentada: true }),
        ],
      }),
      {
        'GET /api/campanhas/cmp_1': json(200, {
          campanha: detalhe({ meuPersonagem: { id: 'chr_davi', nome: 'Davi Rocha' } }),
        }),
      },
    );

    fireEvent.click(aba('Pistas'));
    const gaveta = screen.getByRole('region', { name: 'Pistas' });
    fireEvent.click(within(gaveta).getByRole('button', { name: 'Apresentar ao grupo' }));
    await waitFor(() => {
      expect(socket().comandos).toContainEqual({ type: 'clue.present', pistaId: 'pst_1' });
    });

    fireEvent.click(within(gaveta).getByRole('tab', { name: /Do grupo/ }));
    expect(within(gaveta).getByText('Chave do arquivo')).toBeDefined();
    expect(within(gaveta).queryByText('Fita 33')).toBeNull();

    fireEvent.click(within(gaveta).getByRole('tab', { name: 'Itens' }));
    expect(within(gaveta).queryByText('Chave do arquivo')).toBeNull();
  });

  it('Chat: o campo de escrever fica na gaveta, com o Registro numa aba ao lado', async () => {
    await naMesa(visao());
    fireEvent.click(aba('Chat'));
    const gaveta = screen.getByRole('region', { name: 'Chat' });
    expect(within(gaveta).getByRole('tab', { name: 'Chat' })).toBeDefined();
    expect(within(gaveta).getByRole('tab', { name: 'Registro' })).toBeDefined();
    expect(gaveta.querySelector('[data-atalho="chat"]')).not.toBeNull();
  });
});

describe('mesa no celular: mestre (4.17)', () => {
  async function naMesaDoMestre() {
    await naMesa(visao({ papel: 'mestre' }), {
      'GET /api/campanhas/cmp_1': json(200, { campanha: detalhe({ papel: 'mestre' }) }),
    });
  }

  it('Mapa, Controle, Guia, Pistas e Chat, com a faixa do que é só computador', async () => {
    await naMesaDoMestre();
    expect(nomesDaBarra()).toEqual(['Mapa', 'Controle', 'Guia', 'Pistas', 'Chat']);
    expect(
      screen.getByText('Névoa, salas, props e mapa só se editam no computador.'),
    ).toBeDefined();
  });

  it('as ferramentas de preparar a cena não aparecem nem abrem pela tecla', async () => {
    await naMesaDoMestre();
    const ferramentas = screen.getByRole('toolbar', { name: 'Ferramentas' });
    expect(within(ferramentas).queryByRole('button', { name: /Breu/ })).toBeNull();
    expect(within(ferramentas).queryByRole('button', { name: /Névoa/ })).toBeNull();
    expect(within(ferramentas).getByRole('button', { name: 'Rolar dados' })).toBeDefined();
    fireEvent.keyDown(window, { key: 'b' });
    expect(screen.queryByRole('complementary', { name: 'Breu' })).toBeNull();
  });

  it('Controle abre na gaveta', async () => {
    await naMesaDoMestre();
    fireEvent.click(aba('Controle'));
    const gaveta = screen.getByRole('region', { name: 'Controle' });
    expect(within(gaveta).getByRole('region', { name: 'Trilha' })).toBeDefined();
  });
});
