import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type {
  ComandoDaMesa,
  EventoDaMesa,
  FichaOp2,
  MapaDoCaso,
  RespostaDoComando,
  TokenNaMesa,
  VisaoDaMesa,
} from '@membrana/shared';
import { PROPS_PRONTOS } from '@membrana/shared';
import type { PalcoProps } from '../../mesa/Palco.tsx';
import { CHAVE_DA_APRESENTACAO } from '../../mesa/PainelDoTreino.tsx';
import { abrir, detalhe, json, MARTA, personagem, servidor } from '../../teste/apoio.tsx';
import { nomeDoArquivoSemExtensao as nomeDoToken } from '../../mesa/imagens.ts';

type Ouvinte = (...args: unknown[]) => void;

/** Um Socket.IO de mentira: o teste dispara os eventos do servidor e responde os comandos. */
class SocketFalso {
  connected = false;
  ouvintes = new Map<string, Ouvinte[]>();
  comandos: ComandoDaMesa[] = [];
  responder: (comando: ComandoDaMesa) => RespostaDoComando = () => ({ ok: true });
  connect = vi.fn();
  disconnect = vi.fn();
  readonly opcoes: unknown;
  constructor(opcoes: unknown) {
    this.opcoes = opcoes;
  }
  on(evento: string, ouvinte: Ouvinte) {
    this.ouvintes.set(evento, [...(this.ouvintes.get(evento) ?? []), ouvinte]);
    return this;
  }
  timeout() {
    return {
      emitWithAck: (_evento: string, comando: ComandoDaMesa) => {
        this.comandos.push(comando);
        return Promise.resolve(this.responder(comando));
      },
    };
  }
  disparar(evento: string, ...args: unknown[]) {
    act(() => {
      for (const ouvinte of this.ouvintes.get(evento) ?? []) ouvinte(...args);
    });
  }
  conectar() {
    this.connected = true;
    this.disparar('connect');
  }
  receber(evento: EventoDaMesa) {
    this.disparar('evt', evento);
  }
}

const falso = vi.hoisted(() => {
  const guardados: { sockets: unknown[]; palco: unknown } = { sockets: [], palco: null };
  return guardados;
});

vi.mock('socket.io-client', () => ({
  io: (opcoes: unknown) => {
    const socket = new SocketFalso(opcoes);
    falso.sockets.push(socket);
    return socket;
  },
}));

// O jsdom não tem canvas: o palco vira um marcador, e o teste guarda o que a página passou a ele.
vi.mock('../../mesa/Palco.tsx', () => ({
  Palco: (props: PalcoProps) => {
    falso.palco = props;
    return <div data-testid="palco">{props.visao.mapa.nome}</div>;
  },
}));

const socket = () => falso.sockets.at(-1) as SocketFalso;

/** A página aparece antes de o efeito abrir a conexão: espera o socket existir. */
async function conexaoAberta() {
  await screen.findByText('Conectando à mesa…', undefined, { timeout: 5000 });
  await waitFor(() => {
    expect(falso.sockets.length).toBeGreaterThan(0);
  });
}
const palco = () => falso.palco as PalcoProps;

/**
 * As ferramentas do mestre ficam em grupos na barra (issue 245): abre o submenu do grupo e devolve
 * o botão da ferramenta.
 */
async function ferramentaDoGrupo(grupo: string, rotulo: string) {
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(`^${grupo}`) }));
  const submenu = await screen.findByRole('group', { name: grupo });
  return within(submenu).getByRole('button', { name: rotulo });
}

const MAPA = {
  id: 'map_1',
  nome: 'Rádio, 2º andar',
  imagem: `${'a'.repeat(64)}.webp`,
  largura: 1000,
  altura: 800,
  grade: { celula: 50, deslocamentoX: 0, deslocamentoY: 0 },
};

const token = (campos: Partial<TokenNaMesa> = {}): TokenNaMesa => ({
  id: 'tok_1',
  nome: 'Davi',
  imagem: null,
  x: 100,
  y: 100,
  tamanho: 1,
  oculto: false,
  personagemId: 'chr_1',
  donoId: MARTA.id,
  ...campos,
});

const visao = (campos: Partial<VisaoDaMesa> = {}): VisaoDaMesa => ({
  papel: 'jogador',
  mapa: MAPA,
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

const MAPA_NA_LISTA: MapaDoCaso = {
  ...MAPA,
  tipo: 'tatico',
  paiId: null,
  ativo: false,
  criadoEm: '2026-11-20T10:00:00Z',
};

function abrirMesa(rotas: Parameters<typeof servidor>[0] = {}) {
  const chamadas = servidor({
    'GET /api/campanhas/cmp_1': json(200, { campanha: detalhe() }),
    ...rotas,
  });
  abrir('/campanhas/cmp_1/mesa');
  return chamadas;
}

/** Abre a mesa, conecta e recebe o estado. */
async function naMesa(estado: VisaoDaMesa, rotas: Parameters<typeof servidor>[0] = {}) {
  const chamadas = abrirMesa(rotas);
  await conexaoAberta();
  socket().conectar();
  socket().receber({ type: 'mesa.estado', estado, seq: 1 });
  return chamadas;
}

beforeEach(() => {
  falso.sockets.length = 0;
  falso.palco = null;
  localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('conexão', () => {
  it('conecta à mesa do caso da URL e mostra o mapa quando o estado chega', async () => {
    await naMesa(visao());
    expect((socket().opcoes as { auth: unknown }).auth).toEqual({ campanhaId: 'cmp_1' });
    expect(await screen.findByTestId('palco')).toHaveProperty('textContent', 'Rádio, 2º andar');
    expect(screen.getByRole('heading', { name: 'O Sinal de Santa Ermida' })).toBeDefined();
    // Fora do combate a mesa é livre: não há "Sua vez".
    expect(screen.queryByText('Sua vez')).toBeNull();
    expect(screen.getByText('Ao vivo')).toBeDefined();
  });

  it('no combate, o jogador vê quando é a vez dele e o que já gastou no turno', async () => {
    const participante = {
      id: 'p_marta',
      tipo: 'jogador' as const,
      nome: 'Marta',
      tokenId: null,
      donoId: 'usr_1',
      personagemId: null,
      iniciativa: 12,
      oculto: false,
      incapacitado: false,
      condicoes: [],
    };
    const combate = { ativo: true, rodada: 1, turnoIndex: 0, participantes: [participante] };
    await naMesa({ ...visao(), combate });
    expect((await screen.findByText('Sua vez')).getAttribute('role')).toBe('status');
    // No aviso do turno; no card da vez, em selos curtos.
    expect(screen.getAllByText('Ação importante livre · anda até 6 quadrados')).toHaveLength(1);
    const card = within(screen.getByRole('list', { name: 'Ordem de iniciativa' })).getByRole(
      'listitem',
    );
    expect(within(card).getByText('Ação livre')).toBeDefined();
    expect(within(card).getByText(/6 quad\./)).toBeDefined();

    socket().receber({
      type: 'combat.updated',
      combate: { ...combate, turno: { acaoImportante: true, inicio: null } },
      seq: 2,
    });
    // Na etiqueta do topo e na pílula da HUD do turno (issue 236); no card, o selo.
    expect(await screen.findAllByText('Ação usada')).toHaveLength(2);
    expect(screen.getByText('✓ Ação usada')).toBeDefined();
    expect(screen.queryByText('Sua vez')).toBeNull();
    expect(screen.getByRole('region', { name: 'Turno no combate' })).toBeDefined();
  });

  it('recusada pelo servidor: diz por quê e leva de volta à Central', async () => {
    abrirMesa();
    await conexaoAberta();
    socket().disparar(
      'connect_error',
      Object.assign(new Error('x'), {
        data: { codigo: 'CASO_NAO_ENCONTRADO', mensagem: 'Não encontramos este caso.' },
      }),
    );
    expect(await screen.findByText('Não encontramos este caso.')).toBeDefined();
    expect(screen.getByRole('link', { name: 'Voltar para a Central' })).toBeDefined();
  });

  it('caiu: avisa com faixa no topo e cartão Reconectando, sem tirar o mapa da tela', async () => {
    await naMesa(visao());
    socket().connected = false;
    socket().disparar('disconnect');
    expect(await screen.findByText(/Conexão com a mesa perdida\./)).toBeDefined();
    expect(screen.getByRole('status', { name: 'Reconectando à mesa' })).toBeDefined();
    expect(screen.getByTestId('palco')).toBeDefined();
    expect(screen.getByText('Sem conexão')).toBeDefined();
  });

  it('offline: enfileira movimentos e mensagens, bloqueia rolagens e reenvia ao reconectar', async () => {
    await naMesa(visao({ tokens: [token({ id: 'tok_1', nome: 'Davi' })] }));
    socket().connected = false;
    socket().disparar('disconnect');

    // Movimento offline vai para a fila (sem ir ao socket enquanto está desconectado).
    await act(async () => {
      await palco().enviar({ type: 'token.move', tokenId: 'tok_1', x: 200, y: 300 });
    });

    // Mensagem offline vai para a fila.
    const campo = screen.getByPlaceholderText(/Mensagem/);
    fireEvent.change(campo, { target: { value: 'Vou checar a mesa de som' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    await waitFor(() => {
      expect((campo as HTMLInputElement).value).toBe('');
    });

    // Rolagem offline é bloqueada com explicação.
    fireEvent.change(campo, { target: { value: '/r 2d6' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    const lateral = screen.getByRole('complementary', { name: 'Chat e registros' });
    expect(await within(lateral).findByRole('alert')).toHaveProperty(
      'textContent',
      expect.stringContaining('Rolagens só voltam com a conexão'),
    );

    const filaLista = await screen.findByLabelText('Ações na fila');
    expect(within(filaLista).getByText('Mover Davi')).toBeDefined();
    expect(within(filaLista).getByText('“Vou checar a mesa de som”')).toBeDefined();
    expect(socket().comandos).toEqual([]);

    // Tentar agora chama socket.connect().
    const botoesTentar = screen.getAllByRole('button', { name: 'Tentar agora' });
    const primeiroBotao = botoesTentar[0];
    if (!primeiroBotao) throw new Error('faltou botão Tentar agora');
    fireEvent.click(primeiroBotao);
    expect(socket().connect).toHaveBeenCalled();

    // Ao reconectar, reenvia a fila na ordem e limpa o aviso.
    socket().conectar();
    await waitFor(() => {
      expect(socket().comandos).toEqual([
        { type: 'token.move', tokenId: 'tok_1', x: 200, y: 300 },
        { type: 'chat.send', texto: 'Vou checar a mesa de som' },
      ]);
    });
    expect(screen.queryByRole('status', { name: 'Reconectando à mesa' })).toBeNull();
  });

  it('sair da página fecha a conexão', async () => {
    await naMesa(visao());
    const s = socket();
    cleanup();
    expect(s.disconnect).toHaveBeenCalled();
  });
});

describe('sem mapa', () => {
  it('jogador: espera o mestre, sem ferramentas', async () => {
    await naMesa(visao({ mapa: null }));
    expect(await screen.findByText('O mestre ainda não pôs um mapa na mesa.')).toBeDefined();
    expect(screen.queryByRole('toolbar', { name: 'Ferramentas' })).toBeNull();
  });

  it('mestre: escolhe um mapa da lista e põe na mesa', async () => {
    await naMesa(visao({ papel: 'mestre', mapa: null }), {
      'GET /api/campanhas/cmp_1/mapas': json(200, { mapas: [MAPA_NA_LISTA] }),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Escolher mapa' }));
    const painel = await screen.findByRole('complementary', { name: 'Mapa e grade' });
    fireEvent.click(await within(painel).findByRole('button', { name: 'Usar na mesa' }));
    await waitFor(() => {
      expect(socket().comandos).toEqual([{ type: 'map.activate', mapaId: 'map_1' }]);
    });
  });
});

describe('trilha da cena (issue 229)', () => {
  const rua: MapaDoCaso = { ...MAPA_NA_LISTA, id: 'map_rua', nome: 'Rua' };
  const hospital: MapaDoCaso = { ...MAPA_NA_LISTA, paiId: 'map_rua', ativo: true };
  const necroterio: MapaDoCaso = {
    ...MAPA_NA_LISTA,
    id: 'map_nec',
    nome: 'Necrotério',
    paiId: 'map_1',
  };

  it('o mestre vê Rua › cena ativa, sobe com um clique e desce para uma subcena', async () => {
    await naMesa(visao({ papel: 'mestre' }), {
      'GET /api/campanhas/cmp_1/mapas': json(200, { mapas: [rua, hospital, necroterio] }),
    });
    const trilha = await screen.findByRole('navigation', { name: 'Trilha da cena' });
    expect(within(trilha).getByText(MAPA.nome).getAttribute('aria-current')).toBe('location');
    fireEvent.click(within(trilha).getByRole('button', { name: 'Rua' }));
    fireEvent.change(within(trilha).getByLabelText('Ir para uma subcena'), {
      target: { value: 'map_nec' },
    });
    await waitFor(() => {
      expect(socket().comandos).toEqual([
        { type: 'map.activate', mapaId: 'map_rua' },
        { type: 'map.activate', mapaId: 'map_nec' },
      ]);
    });
  });

  it('cena solta (sem pai nem subcenas) não mostra trilha; o jogador nunca vê', async () => {
    await naMesa(visao({ papel: 'mestre' }), {
      'GET /api/campanhas/cmp_1/mapas': json(200, { mapas: [{ ...MAPA_NA_LISTA, ativo: true }] }),
    });
    await screen.findByTestId('palco');
    expect(screen.queryByRole('navigation', { name: 'Trilha da cena' })).toBeNull();
    cleanup();

    await naMesa(visao(), {
      'GET /api/campanhas/cmp_1/mapas': json(200, { mapas: [rua, hospital, necroterio] }),
    });
    await screen.findByTestId('palco');
    expect(screen.queryByRole('navigation', { name: 'Trilha da cena' })).toBeNull();
  });
});

describe('mapa e grade (mestre)', () => {
  const doMestre = () =>
    naMesa(visao({ papel: 'mestre' }), {
      'GET /api/campanhas/cmp_1/mapas': json(200, { mapas: [{ ...MAPA_NA_LISTA, ativo: true }] }),
    });

  async function abrirPainel() {
    fireEvent.click(await ferramentaDoGrupo('Mapa e clima', 'Mapa e grade, ferramenta do mestre'));
    return screen.findByRole('complementary', { name: 'Mapa e grade' });
  }

  it('a tecla G abre e fecha a ferramenta', async () => {
    await doMestre();
    await screen.findByTestId('palco');
    fireEvent.keyDown(window, { key: 'g' });
    expect(await screen.findByRole('complementary', { name: 'Mapa e grade' })).toBeDefined();
    fireEvent.keyDown(window, { key: 'g' });
    await waitFor(() => {
      expect(screen.queryByRole('complementary', { name: 'Mapa e grade' })).toBeNull();
    });
  });

  it('o mapa da mesa aparece marcado e sem os botões de usar e apagar', async () => {
    await doMestre();
    const painel = await abrirPainel();
    expect(await within(painel).findByText('Na mesa')).toBeDefined();
    expect(within(painel).queryByRole('button', { name: 'Usar na mesa' })).toBeNull();
    expect(within(painel).queryByRole('button', { name: `Apagar ${MAPA.nome}` })).toBeNull();
  });

  it('ajustar a grade manda o comando com números; recusa aparece no campo', async () => {
    await doMestre();
    const painel = await abrirPainel();
    expect(within(painel).queryByLabelText('Tamanho da célula (px)')).toBeNull();
    fireEvent.click(within(painel).getByRole('button', { name: 'Ajustar grade da cena ativa' }));
    fireEvent.change(within(painel).getByLabelText('Tamanho da célula (px)'), {
      target: { value: '70' },
    });
    fireEvent.change(within(painel).getByLabelText('Deslocamento X'), { target: { value: '12' } });
    socket().responder = () => ({ ok: false, motivo: 'A célula vai de 10 a 500 px.' });
    fireEvent.click(within(painel).getByRole('button', { name: 'Aplicar grade' }));
    expect(await within(painel).findByText('A célula vai de 10 a 500 px.')).toBeDefined();
    expect(socket().comandos).toEqual([
      {
        type: 'map.grid',
        grade: { celula: 70, deslocamentoX: 12, deslocamentoY: 0, opacidade: 20 },
      },
    ]);
  });

  it('mapa acima de 20 MB é barrado antes de enviar, com o aviso do design', async () => {
    const chamadas = await doMestre();
    const painel = await abrirPainel();
    fireEvent.click(within(painel).getByRole('button', { name: 'Nova cena' }));
    const modal = await screen.findByRole('dialog', { name: 'Nova cena' });
    const grande = new File(['x'], 'enorme.jpg', { type: 'image/jpeg' });
    Object.defineProperty(grande, 'size', { value: 21 * 1024 * 1024 });
    fireEvent.change(within(modal).getByLabelText('Arquivo do mapa'), {
      target: { files: [grande] },
    });
    expect(
      await within(modal).findByText('Mapa acima de 20 MB. Reduza para 4096 px.'),
    ).toBeDefined();
    fireEvent.click(within(modal).getByRole('button', { name: 'Salvar no caso' }));
    expect(chamadas.some((c) => c.metodo === 'POST')).toBe(false);
  });

  it('nova cena enviada: salva no caso com o preparo, sem trocar a mesa', async () => {
    const rua: MapaDoCaso = { ...MAPA_NA_LISTA, id: 'map_rua', nome: 'Rua' };
    const novo: MapaDoCaso = { ...MAPA_NA_LISTA, id: 'map_2', nome: 'Porão', paiId: 'map_rua' };
    const chamadas = await naMesa(visao({ papel: 'mestre' }), {
      'GET /api/campanhas/cmp_1/mapas': json(200, { mapas: [rua] }),
      'POST /api/campanhas/cmp_1/mapas': json(201, { mapa: novo }),
    });
    const painel = await abrirPainel();
    await within(painel).findByText('Rua');
    fireEvent.click(within(painel).getByRole('button', { name: 'Nova cena' }));
    const modal = await screen.findByRole('dialog', { name: 'Nova cena' });
    fireEvent.change(within(modal).getByLabelText('Arquivo do mapa'), {
      target: { files: [new File(['x'], 'porao-escuro.jpg', { type: 'image/jpeg' })] },
    });
    // O nome vem do arquivo e dá para trocar.
    expect(within(modal).getByLabelText('Nome da cena')).toHaveProperty('value', 'porao-escuro');
    fireEvent.change(within(modal).getByLabelText('Nome da cena'), { target: { value: 'Porão' } });
    fireEvent.click(within(modal).getByRole('button', { name: /Exploração/ }));
    fireEvent.change(within(modal).getByLabelText('Dentro de qual cena? (opcional)'), {
      target: { value: 'map_rua' },
    });
    fireEvent.click(within(modal).getByLabelText('Começar coberta pelo breu'));
    fireEvent.change(within(modal).getByLabelText('Névoa da Membrana'), {
      target: { value: '40' },
    });
    fireEvent.click(within(modal).getByRole('button', { name: 'Salvar no caso' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Nova cena' })).toBeNull();
    });
    expect(chamadas.find((c) => c.metodo === 'POST')?.corpo).toEqual({
      nome: 'Porão',
      tipo: 'exploracao',
      paiId: 'map_rua',
      passagemNoPai: 'true',
      comecarComBreu: 'true',
      nevoaInicial: '40',
      arquivo: { nome: 'porao-escuro.jpg', tipo: 'image/jpeg' },
    });
    expect(await within(painel).findByText('Porão')).toBeDefined();
    expect(socket().comandos).toEqual([]);
  });
});

describe('imagem solta sobre o mapa (RF-24)', () => {
  const imagem = () => new File(['x'], 'vulto-no-corredor.png', { type: 'image/png' });
  const nome = `${'b'.repeat(64)}.webp`;

  it('mestre: vira um token onde caiu (dentro do mapa)', async () => {
    const chamadas = await naMesa(visao({ papel: 'mestre' }), {
      'POST /api/campanhas/cmp_1/imagens': json(201, { nome }),
    });
    await screen.findByTestId('palco');
    palco().aoSoltarImagem?.(imagem(), { x: 5000, y: 40 });
    await waitFor(() => {
      expect(socket().comandos).toEqual([
        { type: 'token.create', nome: 'vulto-no-corredor', imagem: nome, x: 1000, y: 40 },
      ]);
    });
    expect(chamadas.find((c) => c.metodo === 'POST')?.corpo).toEqual({
      uso: 'token',
      arquivo: { nome: 'vulto-no-corredor.png', tipo: 'image/png' },
    });
  });

  it('jogador: troca a imagem do próprio token', async () => {
    await naMesa(visao({ tokens: [token()] }), {
      'POST /api/campanhas/cmp_1/imagens': json(201, { nome }),
    });
    await screen.findByTestId('palco');
    palco().aoSoltarImagem?.(imagem(), { x: 10, y: 10 });
    await waitFor(() => {
      expect(socket().comandos).toEqual([{ type: 'token.update', tokenId: 'tok_1', imagem: nome }]);
    });
  });

  it('jogador sem token no mapa: avisa e não envia nada', async () => {
    const chamadas = await naMesa(visao({ tokens: [token({ donoId: 'usr_outro' })] }));
    await screen.findByTestId('palco');
    palco().aoSoltarImagem?.(imagem(), { x: 10, y: 10 });
    expect(await screen.findByText('Você ainda não tem um token neste mapa')).toBeDefined();
    expect(chamadas.some((c) => c.metodo === 'POST')).toBe(false);
    expect(socket().comandos).toEqual([]);
  });

  it('o que não é imagem é recusado antes de enviar', async () => {
    await naMesa(visao({ papel: 'mestre' }));
    await screen.findByTestId('palco');
    palco().aoSoltarImagem?.(new File(['x'], 'notas.txt', { type: 'text/plain' }), {
      x: 1,
      y: 1,
    });
    expect(await screen.findByText('Isso não é uma imagem')).toBeDefined();
  });

  it('o nome do token sai do nome do arquivo', () => {
    expect(nomeDoToken('vulto.png')).toBe('vulto');
    expect(nomeDoToken('.png')).toBe('Token');
    expect(nomeDoToken(`${'x'.repeat(80)}.jpg`)).toHaveLength(60);
  });
});

describe('eventos', () => {
  it('a troca de mapa chega como estado completo e o palco mostra o novo', async () => {
    await naMesa(visao());
    await screen.findByText('Rádio, 2º andar');
    const porao = { ...MAPA, id: 'map_2', nome: 'Porão' };
    socket().receber({ type: 'map.activated', mapa: porao, seq: 2 });
    socket().receber({ type: 'mesa.estado', estado: visao({ mapa: porao }), seq: 2 });
    expect(await screen.findByText('Porão')).toBeDefined();
  });
});

describe('sessão de jogo (4.05)', () => {
  it('mestre: começa a sessão; o topo passa a "Em sessão · N na mesa", que lista quem está e encerra', async () => {
    await naMesa(visao({ papel: 'mestre', sessao: null }));
    fireEvent.click(await screen.findByRole('button', { name: 'Começar sessão' }));
    await waitFor(() => {
      expect(socket().comandos).toContainEqual({ type: 'session.start' });
    });

    const sessao = { numero: 1, iniciadaEm: '2026-12-02T22:00:00.000Z' };
    socket().receber({ type: 'session.started', sessao, seq: 2 });
    fireEvent.click(await screen.findByRole('button', { name: /^Em sessão · \d+ na mesa$/ }));
    const menu = screen.getByRole('menu', { name: /^Sessão 1 · / });
    expect(within(menu).getByText('Sessão 1')).toBeDefined();
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Encerrar sessão' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Encerrar sessão' }));
    await waitFor(() => {
      expect(socket().comandos).toContainEqual({ type: 'session.end' });
    });
  });

  it('jogador: vê a sessão aberta e quem está na mesa, sem encerrar', async () => {
    await naMesa(visao({ sessao: { numero: 4, iniciadaEm: '2026-12-02T22:00:00.000Z' } }));
    fireEvent.click(await screen.findByRole('button', { name: /^Em sessão · \d+ na mesa$/ }));
    const quadro = screen.getByRole('dialog', { name: /^Sessão 4 · / });
    expect(within(quadro).getByText('Sessão 4')).toBeDefined();
    expect(within(quadro).queryByRole('menuitem')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Começar sessão' })).toBeNull();
  });
});

describe('caso excluído com a mesa aberta', () => {
  it('avisa que o mestre excluiu o caso, mesmo com a queda logo depois', async () => {
    await naMesa(visao());
    await screen.findByTestId('palco');
    socket().receber({ type: 'campaign.deleted', campanhaId: 'cmp_1', seq: 2 });
    socket().disparar('disconnect', 'io server disconnect');
    expect(await screen.findByText('Caso excluído')).toBeDefined();
    expect(
      screen.getByText('O mestre excluiu este caso. A mesa foi fechada para todos.'),
    ).toBeDefined();
    expect(screen.queryByText('Conexão perdida. Tentando voltar…')).toBeNull();
  });
});

describe('ferramentas de tokens e props (mestre)', () => {
  const doMestre = (rotas: Parameters<typeof servidor>[0] = {}) =>
    naMesa(visao({ papel: 'mestre', tokens: [token()] }), rotas);

  /** O palco de verdade diz onde é o meio da tela; o de mentira, aqui. */
  function meioDaTela(ponto: { x: number; y: number }) {
    const ref = palco().centroRef;
    if (ref) ref.current = ponto;
  }

  it('sem mapa, tokens e props ficam desligados; o mapa, não', async () => {
    await naMesa(visao({ papel: 'mestre', mapa: null }));
    const barra = await screen.findByRole('toolbar', { name: 'Ferramentas' });
    const botao = (nome: string) => within(barra).getByRole('button', { name: nome });
    // Peças (tokens, props e salas) só servem com mapa: o grupo inteiro fica desligado.
    expect(botao('Peças')).toHaveProperty('disabled', true);
    expect(botao('Investigação')).toHaveProperty('disabled', true);
    expect(
      await ferramentaDoGrupo('Mapa e clima', 'Mapa e grade, ferramenta do mestre'),
    ).toHaveProperty('disabled', false);
    const submenu = screen.getByRole('group', { name: 'Mapa e clima' });
    expect(
      within(submenu).getByRole('button', { name: 'Breu, ferramenta do mestre' }),
    ).toHaveProperty('disabled', true);
  });

  it('T abre os tokens; O troca para os props (um painel por vez)', async () => {
    await doMestre();
    await screen.findByTestId('palco');
    fireEvent.keyDown(window, { key: 't' });
    expect(await screen.findByRole('complementary', { name: 'Tokens e NPCs' })).toBeDefined();
    fireEvent.keyDown(window, { key: 'o' });
    expect(await screen.findByRole('complementary', { name: 'Props' })).toBeDefined();
    expect(screen.queryByRole('complementary', { name: 'Tokens e NPCs' })).toBeNull();
  });

  it('novo NPC entra no meio da tela, com o tamanho e oculto', async () => {
    await doMestre();
    await screen.findByTestId('palco');
    meioDaTela({ x: 320, y: 240 });
    fireEvent.keyDown(window, { key: 't' });
    const painel = await screen.findByRole('complementary', { name: 'Tokens e NPCs' });
    fireEvent.click(within(painel).getByRole('button', { name: 'Novo NPC' }));
    const novo = await screen.findByRole('dialog', { name: 'Novo NPC' });
    fireEvent.change(within(novo).getByLabelText('Nome'), { target: { value: ' A Voz ' } });
    fireEvent.change(within(novo).getByLabelText('Tamanho'), { target: { value: '2' } });
    fireEvent.click(within(novo).getByLabelText('Começa oculto'));
    fireEvent.click(within(novo).getByRole('button', { name: 'Pôr no mapa' }));
    await waitFor(() => {
      expect(socket().comandos).toEqual([
        { type: 'token.create', nome: 'A Voz', x: 320, y: 240, tamanho: 2, oculto: true },
      ]);
    });
  });

  it('NPC sem nome não sai; a lista oculta e remove', async () => {
    await doMestre();
    await screen.findByTestId('palco');
    fireEvent.keyDown(window, { key: 't' });
    const painel = await screen.findByRole('complementary', { name: 'Tokens e NPCs' });
    fireEvent.click(within(painel).getByRole('button', { name: 'Novo NPC' }));
    const novo = await screen.findByRole('dialog', { name: 'Novo NPC' });
    fireEvent.click(within(novo).getByRole('button', { name: 'Pôr no mapa' }));
    expect(await within(novo).findByText('Dê um nome.')).toBeDefined();
    fireEvent.click(within(novo).getByRole('button', { name: 'Fechar' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Novo NPC' })).toBeNull();
    });
    fireEvent.click(within(painel).getByRole('button', { name: 'Ocultar Davi' }));
    fireEvent.click(within(painel).getByRole('button', { name: 'Remover Davi' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remover' }));
    await waitFor(() => {
      expect(socket().comandos).toEqual([
        { type: 'token.update', tokenId: 'tok_1', oculto: true },
        { type: 'token.delete', tokenId: 'tok_1' },
      ]);
    });
  });

  it('trazer o grupo: escolhe o ponto no mapa e manda o comando; Esc cancela', async () => {
    await doMestre();
    await screen.findByTestId('palco');
    fireEvent.keyDown(window, { key: 't' });
    const painel = await screen.findByRole('complementary', { name: 'Tokens e NPCs' });
    fireEvent.click(within(painel).getByRole('button', { name: 'Trazer o grupo' }));
    expect(await screen.findByText('Clique no mapa onde o grupo deve ficar.')).toBeDefined();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByText('Clique no mapa onde o grupo deve ficar.')).toBeNull();
    });
    expect(palco().aoEscolherPonto).toBeNull();

    fireEvent.click(within(painel).getByRole('button', { name: 'Trazer o grupo' }));
    await screen.findByText('Clique no mapa onde o grupo deve ficar.');
    act(() => {
      palco().aoEscolherPonto?.({ x: 400, y: 300 });
    });
    await waitFor(() => {
      expect(socket().comandos).toEqual([{ type: 'token.gather', x: 400, y: 300 }]);
    });
    expect(screen.queryByText('Clique no mapa onde o grupo deve ficar.')).toBeNull();
  });

  it('props prontos e imagem própria entram no meio da tela', async () => {
    const nome = `${'d'.repeat(64)}.webp`;
    const chamadas = await doMestre({ 'POST /api/campanhas/cmp_1/imagens': json(201, { nome }) });
    await screen.findByTestId('palco');
    meioDaTela({ x: 100, y: 200 });
    fireEvent.keyDown(window, { key: 'o' });
    const painel = await screen.findByRole('complementary', { name: 'Props' });
    expect(within(painel).getAllByRole('button', { name: /^Pôr .* no mapa$/ })).toHaveLength(
      PROPS_PRONTOS.length,
    );
    fireEvent.click(within(painel).getByRole('button', { name: 'Pôr Contorno no mapa' }));
    fireEvent.change(within(painel).getByLabelText('Imagem do prop'), {
      target: { files: [new File(['x'], 'caixa.png', { type: 'image/png' })] },
    });
    await waitFor(() => {
      expect(socket().comandos).toEqual([
        { type: 'prop.create', imagem: 'pronto:contorno', x: 100, y: 200, tamanho: 2 },
        { type: 'prop.create', imagem: nome, x: 100, y: 200, tamanho: 1 },
      ]);
    });
    expect(chamadas.find((c) => c.metodo === 'POST')?.corpo).toEqual({
      uso: 'prop',
      arquivo: { nome: 'caixa.png', tipo: 'image/png' },
    });
  });

  it('o palco recebe o nome de cada pessoa do caso (para mostrar de quem é o token)', async () => {
    await doMestre();
    await screen.findByTestId('palco');
    await waitFor(() => {
      expect(palco().nomes).toMatchObject({ usr_9: 'Helena Duarte' });
    });
  });
});

describe('arte pronta (mestre)', () => {
  it('NPC de um modelo: o nome vem do modelo e a arte vai no token', async () => {
    await naMesa(visao({ papel: 'mestre' }));
    await screen.findByTestId('palco');
    fireEvent.keyDown(window, { key: 't' });
    const painel = await screen.findByRole('complementary', { name: 'Tokens e NPCs' });
    fireEvent.click(within(painel).getByRole('button', { name: 'Novo NPC' }));
    const novo = await screen.findByRole('dialog', { name: 'Novo NPC' });
    fireEvent.click(within(novo).getByRole('button', { name: 'Escolher modelo' }));
    const modelos = within(novo).getByRole('group', { name: 'Modelos de NPC' });
    fireEvent.change(within(modelos).getByRole('searchbox'), { target: { value: 'cultista' } });
    fireEvent.click(within(modelos).getByRole('button', { name: 'Escolher Cultista' }));
    expect(within(novo).getByLabelText('Nome')).toHaveProperty('value', 'Cultista');
    expect(within(novo).getByRole('button', { name: 'Modelo: Cultista' })).toBeDefined();

    fireEvent.click(within(novo).getByRole('button', { name: 'Pôr no mapa' }));
    await waitFor(() => {
      expect(socket().comandos).toEqual([
        {
          type: 'token.create',
          nome: 'Cultista',
          x: 0,
          y: 0,
          tamanho: 1,
          oculto: false,
          imagem: 'npc:cultista',
        },
      ]);
    });
    // O modelo continua escolhido para pôr outro igual.
    expect(within(novo).getByLabelText('Nome')).toHaveProperty('value', 'Cultista');
  });

  it('nome digitado à mão não é trocado pelo do modelo', async () => {
    await naMesa(visao({ papel: 'mestre' }));
    await screen.findByTestId('palco');
    fireEvent.keyDown(window, { key: 't' });
    const painel = await screen.findByRole('complementary', { name: 'Tokens e NPCs' });
    fireEvent.click(within(painel).getByRole('button', { name: 'Novo NPC' }));
    const novo = await screen.findByRole('dialog', { name: 'Novo NPC' });
    fireEvent.change(within(novo).getByLabelText('Nome'), { target: { value: 'Irmão Caio' } });
    fireEvent.click(within(novo).getByRole('button', { name: 'Escolher modelo' }));
    fireEvent.click(within(novo).getByRole('button', { name: 'Escolher Cultista' }));
    expect(within(novo).getByLabelText('Nome')).toHaveProperty('value', 'Irmão Caio');
  });

  it('mapa pronto: entra no caso e vai para a mesa', async () => {
    const porao: MapaDoCaso = {
      ...MAPA_NA_LISTA,
      id: 'map_9',
      nome: 'Porão',
      imagem: 'mapa:porao',
    };
    const chamadas = await naMesa(visao({ papel: 'mestre', mapa: null }), {
      'GET /api/campanhas/cmp_1/mapas': json(200, { mapas: [] }),
      'POST /api/campanhas/cmp_1/mapas/prontos': json(201, { mapa: porao }),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Escolher mapa' }));
    const painel = await screen.findByRole('complementary', { name: 'Mapa e grade' });
    await within(painel).findByText('Nenhuma cena ainda. Crie a primeira.');
    fireEvent.click(within(painel).getByRole('button', { name: 'Nova cena' }));
    const modal = await screen.findByRole('dialog', { name: 'Nova cena' });
    fireEvent.click(within(modal).getByRole('tab', { name: 'Mapas prontos' }));
    fireEvent.change(within(modal).getByLabelText('Buscar mapa pronto'), {
      target: { value: 'porão' },
    });
    fireEvent.click(within(modal).getByRole('button', { name: /^Porão/ }));
    expect(within(modal).getByLabelText('Nome da cena')).toHaveProperty('value', 'Porão');
    fireEvent.click(within(modal).getByRole('button', { name: 'Salvar e ir para a mesa' }));
    await waitFor(() => {
      expect(socket().comandos).toEqual([{ type: 'map.activate', mapaId: 'map_9' }]);
    });
    expect(chamadas.find((c) => c.url.endsWith('/mapas/prontos'))?.corpo).toEqual({
      id: 'mapa:porao',
      nome: 'Porão',
      tipo: 'tatico',
      nevoaInicial: 0,
    });
    const doCaso = within(painel).getByRole('region', { name: 'Cenas do caso' });
    expect(await within(doCaso).findByText('Porão')).toBeDefined();
  });
});

describe('breu (mestre)', () => {
  const RETANGULO = { tipo: 'retangulo', x: 10, y: 20, largura: 100, altura: 50 } as const;
  const COBERTA = { id: 'nev_1', modo: 'cobrir', forma: RETANGULO } as const;
  const SALA = {
    id: 'sala_1',
    nome: 'Estúdio B',
    notasMestre: '',
    area: [
      { x: 0, y: 0 },
      { x: 200, y: 0 },
      { x: 200, y: 100 },
      { x: 0, y: 100 },
    ],
  };

  async function abrirBreu(campos: Partial<VisaoDaMesa> = {}) {
    await naMesa(visao({ papel: 'mestre', salas: [], ...campos }));
    await screen.findByTestId('palco');
    fireEvent.keyDown(window, { key: 'b' });
    return screen.findByRole('complementary', { name: 'Breu' });
  }

  it('B abre a ferramenta e o palco passa a desenhar; fechar tira o pincel', async () => {
    const painel = await abrirBreu();
    expect(palco().pincelDoBreu).toEqual({ modo: 'cobrir', forma: 'retangulo' });
    fireEvent.click(within(painel).getByRole('button', { name: 'Polígono' }));
    fireEvent.click(within(painel).getByRole('button', { name: 'Revelar' }));
    expect(palco().pincelDoBreu).toEqual({ modo: 'revelar', forma: 'poligono' });
    fireEvent.keyDown(window, { key: 'b' });
    await waitFor(() => {
      expect(palco().pincelDoBreu).toBeNull();
    });
  });

  it('a forma desenhada cobre ou revela, conforme o pincel', async () => {
    const painel = await abrirBreu();
    act(() => {
      palco().aoDesenharBreu?.(RETANGULO);
    });
    fireEvent.click(within(painel).getByRole('button', { name: 'Revelar' }));
    act(() => {
      palco().aoDesenharBreu?.(RETANGULO);
    });
    await waitFor(() => {
      expect(socket().comandos).toEqual([
        { type: 'darkness.add', forma: RETANGULO },
        { type: 'darkness.reveal', forma: RETANGULO },
      ]);
    });
  });

  it('cobrir tudo, desfazer a última e limpar', async () => {
    const painel = await abrirBreu({ breu: [COBERTA] });
    fireEvent.click(within(painel).getByRole('button', { name: 'Cobrir tudo' }));
    fireEvent.click(within(painel).getByRole('button', { name: 'Desfazer a última' }));
    fireEvent.click(within(painel).getByRole('button', { name: 'Limpar breu' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Limpar' }));
    await waitFor(() => {
      expect(socket().comandos).toEqual([
        {
          type: 'darkness.add',
          forma: { tipo: 'retangulo', x: 0, y: 0, largura: 1000, altura: 800 },
        },
        { type: 'darkness.remove', formaId: 'nev_1' },
        { type: 'darkness.remove', tudo: true },
      ]);
    });
  });

  it('sem breu, limpar e desfazer ficam desligados e a legenda não aparece', async () => {
    const painel = await abrirBreu();
    expect(within(painel).getByRole('button', { name: 'Limpar breu' })).toHaveProperty(
      'disabled',
      true,
    );
    expect(screen.queryByText('Breu: jogadores veem preto')).toBeNull();
  });

  it('com breu, a legenda diz que os jogadores veem preto', async () => {
    await naMesa(visao({ papel: 'mestre', breu: [COBERTA] }));
    expect(await screen.findByText('Breu: jogadores veem preto')).toBeDefined();
  });

  it('por sala: a sala sob o breu se revela inteira; à vista, se cobre', async () => {
    const sob = {
      id: 'nev_t',
      modo: 'cobrir',
      forma: { ...RETANGULO, x: 0, y: 0, largura: 1000, altura: 800 },
    } as const;
    const painel = await abrirBreu({ salas: [SALA], breu: [sob] });
    expect(within(painel).getByText('sob o breu')).toBeDefined();
    fireEvent.click(within(painel).getByRole('button', { name: 'Revelar Estúdio B' }));
    await waitFor(() => {
      expect(socket().comandos).toEqual([
        { type: 'darkness.reveal', forma: { tipo: 'poligono', pontos: SALA.area } },
      ]);
    });
  });

  it('jogador: nem a ferramenta nem a legenda', async () => {
    await naMesa(visao({ breu: [COBERTA] }));
    await screen.findByTestId('palco');
    fireEvent.keyDown(window, { key: 'b' });
    expect(screen.queryByRole('complementary', { name: 'Breu' })).toBeNull();
    expect(screen.queryByText('Breu: jogadores veem preto')).toBeNull();
    expect(palco().pincelDoBreu).toBeNull();
  });
});

describe('névoa da Membrana', () => {
  async function abrirNevoa(campos: Partial<VisaoDaMesa> = {}) {
    await naMesa(visao({ papel: 'mestre', ...campos }));
    await screen.findByTestId('palco');
    fireEvent.keyDown(window, { key: 'n' });
    return screen.findByRole('complementary', { name: 'Névoa' });
  }

  it('sem névoa, nada cobre o palco', async () => {
    await naMesa(visao());
    await screen.findByTestId('palco');
    expect(screen.queryByTestId('nevoa')).toBeNull();
  });

  it('o jogador vê a névoa no nível do mestre, e ela acompanha o evento', async () => {
    await naMesa(visao({ nevoa: 60 }));
    const nevoa = await screen.findByRole('img', { name: 'Névoa densa' });
    expect(nevoa.style.getPropertyValue('--nevoa')).toBe('0.6');
    act(() => {
      socket().receber({ type: 'mist.changed', nivel: 0, seq: 99 });
    });
    await waitFor(() => {
      expect(screen.queryByTestId('nevoa')).toBeNull();
    });
  });

  it('o jogador não tem a ferramenta', async () => {
    await naMesa(visao({ nevoa: 20 }));
    await screen.findByTestId('palco');
    fireEvent.keyDown(window, { key: 'n' });
    expect(screen.queryByRole('complementary', { name: 'Névoa' })).toBeNull();
  });

  it('N abre a régua; arrastar manda um nível só, depois de parar', async () => {
    const painel = await abrirNevoa();
    const regua = within(painel).getByRole('slider', { name: 'Névoa da cena inteira' });
    fireEvent.change(regua, { target: { value: '20' } });
    fireEvent.change(regua, { target: { value: '45' } });
    expect(within(painel).getByText('Névoa densa')).toBeDefined();
    await waitFor(() => {
      expect(socket().comandos).toEqual([{ type: 'mist.set', nivel: 45 }]);
    });
  });

  it('os atalhos mandam na hora; a legenda do mestre mostra o nível', async () => {
    const painel = await abrirNevoa({ nevoa: 30 });
    expect(screen.getByText('Névoa fina (30%)')).toBeDefined();
    const atalhos = within(painel).getByRole('group', { name: 'Atalhos da névoa da cena' });
    expect(within(atalhos).getByRole('button', { name: 'Fina' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(within(atalhos).getByRole('button', { name: 'Espessa' }));
    fireEvent.click(within(atalhos).getByRole('button', { name: 'Sem névoa' }));
    await waitFor(() => {
      expect(socket().comandos).toEqual([
        { type: 'mist.set', nivel: 100 },
        { type: 'mist.set', nivel: 0 },
      ]);
    });
  });

  it('por área: com a ferramenta aberta, o mapa desenha a névoa na densidade escolhida', async () => {
    const area = {
      id: 'nva_1',
      forma: { tipo: 'retangulo' as const, x: 0, y: 0, largura: 80, altura: 60 },
      nivel: 60,
    };
    const painel = await abrirNevoa({ nevoaAreas: [area] });
    expect(screen.getByText('Névoa em 1 área')).toBeDefined();
    // O palco recebe o traço: o mapa vira prancheta, como no breu.
    expect(palco().tracoDaNevoa).toBe('retangulo');

    const densidade = within(painel).getByRole('group', { name: 'Densidade da próxima área' });
    fireEvent.click(within(densidade).getByRole('button', { name: 'Espessa' }));
    fireEvent.click(within(painel).getByRole('button', { name: 'Polígono' }));
    await waitFor(() => {
      expect(palco().tracoDaNevoa).toBe('poligono');
    });
    act(() => {
      palco().aoDesenharNevoa?.(area.forma);
    });
    fireEvent.click(within(painel).getByRole('button', { name: 'Área 1: Fina' }));
    fireEvent.click(within(painel).getByRole('button', { name: 'Apagar Área 1' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Apagar' }));
    await waitFor(() => {
      expect(socket().comandos).toEqual([
        { type: 'mist.addArea', forma: area.forma, nivel: 100 },
        { type: 'mist.updateArea', areaId: 'nva_1', nivel: 30 },
        { type: 'mist.removeArea', areaId: 'nva_1' },
      ]);
    });
  });

  it('sem a ferramenta aberta, o mapa não desenha névoa', async () => {
    await naMesa(visao({ papel: 'mestre' }));
    await screen.findByTestId('palco');
    expect(palco().tracoDaNevoa ?? null).toBeNull();
  });

  it('vale sem mapa na mesa', async () => {
    await naMesa(visao({ papel: 'mestre', mapa: null }), {
      'GET /api/campanhas/cmp_1/mapas': json(200, { mapas: [] }),
    });
    const botao = await ferramentaDoGrupo('Mapa e clima', 'Névoa, ferramenta do mestre');
    expect(botao).toHaveProperty('disabled', false);
  });
});

describe('dados, testes, chat e registro na página da Mesa', () => {
  it('mantém o registro ao recarregar e não duplica evento que também chegou ao vivo', async () => {
    const eventoSalvo: EventoDaMesa = {
      type: 'round.started',
      numero: 2,
      seq: 2,
    };
    const falaSalva: EventoDaMesa = {
      type: 'chat.message',
      id: 'msg_1',
      autorId: MARTA.id,
      texto: 'Fala gravada antes do reload',
      para: null,
      narracao: false,
      em: '2026-11-26T21:00:00.000Z',
      seq: 3,
    };
    await naMesa(visao(), {
      'GET /api/campanhas/cmp_1/registro': json(200, {
        eventos: [eventoSalvo, falaSalva],
        personagens: [{ id: 'chr_davi', donoId: MARTA.id, nome: 'Davi Rocha', perfil: 'executor' }],
      }),
    });

    // O mesmo seq 3 chega também pelo Socket.IO: não pode aparecer duas vezes.
    socket().receber(falaSalva);
    expect(await screen.findAllByText('Fala gravada antes do reload')).toHaveLength(1);

    fireEvent.click(screen.getByRole('tab', { name: /Registro/ }));
    expect(await screen.findAllByText(/Rodada 2/)).toHaveLength(1);
    expect(screen.queryByText('Fala gravada antes do reload')).toBeNull();
  });

  it('envia test.resolve na perícia virtual, test.report na física e mostra Resultado no canto', async () => {
    const daviVirtual = personagem();
    await naMesa(visao({ papel: 'mestre' }), {
      'GET /api/campanhas/cmp_1': json(200, {
        campanha: detalhe({
          papel: 'mestre',
          meuPersonagem: { id: daviVirtual.id, nome: daviVirtual.ficha.nome },
        }),
      }),
      'GET /api/campanhas/cmp_1/registro': json(200, {
        eventos: [],
        personagens: [
          {
            id: daviVirtual.id,
            donoId: MARTA.id,
            nome: daviVirtual.ficha.nome,
            perfil: 'executor',
          },
        ],
      }),
      'GET /api/personagens/chr_davi': json(200, { personagem: daviVirtual }),
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Testes da ficha' }));
    const painel = await screen.findByRole('complementary', { name: 'Testes da ficha' });
    fireEvent.click(await within(painel).findByRole('button', { name: /Testar Máquinas/ }));

    await waitFor(() => {
      expect(socket().comandos).toContainEqual({
        type: 'test.resolve',
        personagemId: 'chr_davi',
        periciaId: 'maquinas',
        habilidades: ['gambiarra'],
      });
    });

    socket().receber({
      type: 'test.resolved',
      seq: 5,
      registro: {
        id: 'tst_1',
        personagemId: 'chr_davi',
        personagemNome: 'Davi Rocha',
        campanhaId: 'cmp_1',
        autor: { id: MARTA.id, nome: 'Marta' },
        periciaId: 'maquinas',
        atributo: 'mente',
        origem: 'fisico',
        resultado: {
          dados: [
            { tipo: 'd6', valor: 5, papel: 'atributo', descartado: false },
            { tipo: 'd10', valor: 6, papel: 'pericia', descartado: false },
          ],
          total: 11,
          dt: 7,
          ra: 6,
          rb: 5,
          veredito: 'sucesso',
          informado: true,
        },
        falhaCritica: null,
        efeitos: ['Ímpeto gasto: +d4.'],
        em: '2026-11-26T21:10:00.000Z',
      },
    });

    const cartao = await screen.findByRole('region', { name: 'Resultado do teste na mesa' });
    expect(cartao.className).toContain('mesa-resultado');
    expect(within(cartao).getByText(/Dados físicos/)).toBeDefined();
    fireEvent.click(within(cartao).getByRole('button', { name: 'Fechar resultado' }));
    expect(screen.queryByRole('region', { name: 'Resultado do teste na mesa' })).toBeNull();
  });

  it('o mestre escolhe os próprios dados: no físico, informa o resultado em qualquer ficha', async () => {
    // A ficha do Davi está no modo virtual: o modo do mestre é outro, e só dele.
    const daviVirtual = personagem();
    await naMesa(visao({ papel: 'mestre' }), {
      'GET /api/campanhas/cmp_1': json(200, { campanha: detalhe({ papel: 'mestre' }) }),
      'GET /api/campanhas/cmp_1/registro': json(200, {
        eventos: [],
        personagens: [
          { id: daviVirtual.id, donoId: 'usr_2', nome: daviVirtual.ficha.nome, perfil: null },
        ],
      }),
      'GET /api/personagens/chr_davi': json(200, { personagem: daviVirtual }),
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Testes da ficha' }));
    const painel = await screen.findByRole('complementary', { name: 'Testes da ficha' });
    expect(await within(painel).findByText(/Seus dados de mestre/)).toBeDefined();
    fireEvent.click(within(painel).getByRole('button', { name: /Dados físicos/ }));
    fireEvent.click(within(painel).getByRole('button', { name: /Testar Percepção/ }));

    const modal = await screen.findByRole('dialog');
    // A DT nunca entra sozinha: o teste do mestre sai sem ela, e ele a define depois do total.
    expect(within(modal).queryByText(/^DT \d/)).toBeNull();
    const campos = within(modal).getAllByLabelText(/^Valor do /);
    for (const campo of campos) {
      fireEvent.change(campo, { target: { value: '4' } });
    }
    fireEvent.click(within(modal).getByRole('button', { name: 'Enviar resultado' }));

    await waitFor(() => {
      expect(socket().comandos).toContainEqual({
        type: 'test.report',
        personagemId: 'chr_davi',
        periciaId: 'percepcao',
        resultado: { modo: 'dados', valores: campos.map(() => 4) },
      });
    });
    // A escolha fica guardada para a próxima vez.
    expect(localStorage.getItem('membrana:dados-do-mestre')).toBe('fisico');
  });

  it('no modo de dados físicos abre o modal e envia test.report', async () => {
    const daviFisico = personagem({}, { modoDados: 'fisico' });
    await naMesa(visao(), {
      'GET /api/campanhas/cmp_1': json(200, {
        campanha: detalhe({ meuPersonagem: { id: daviFisico.id, nome: daviFisico.ficha.nome } }),
      }),
      'GET /api/personagens/chr_davi': json(200, { personagem: daviFisico }),
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Testes da ficha' }));
    const painel = await screen.findByRole('complementary', { name: 'Testes da ficha' });
    fireEvent.click(await within(painel).findByRole('button', { name: /Testar Percepção/ }));

    const modal = await screen.findByRole('dialog');
    expect(within(modal).queryByText(/^DT /)).toBeNull();
    const campos = within(modal).getAllByLabelText(/^Valor do /);
    for (const campo of campos) {
      fireEvent.change(campo, { target: { value: '4' } });
    }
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
});

describe('layout recolhível, painel do jogador e quem está na mesa', () => {
  it('recolhe os painéis esquerdo e direito e lembra a escolha ao reabrir', async () => {
    await naMesa(visao());
    expect(await screen.findByRole('complementary', { name: 'Você e o grupo' })).toBeDefined();
    expect(screen.getByRole('complementary', { name: 'Chat e registros' })).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Recolher painel esquerdo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Recolher painel direito' }));

    expect(screen.queryByRole('complementary', { name: 'Você e o grupo' })).toBeNull();
    expect(screen.queryByRole('complementary', { name: 'Chat e registros' })).toBeNull();
    expect(localStorage.getItem('membrana:mesa-paineis')).toBe(
      JSON.stringify({ esquerdo: false, direito: false }),
    );

    cleanup();
    await naMesa(visao());
    expect(await screen.findByRole('button', { name: 'Expandir painel esquerdo' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Expandir painel direito' })).toBeDefined();
    expect(screen.queryByRole('complementary', { name: 'Você e o grupo' })).toBeNull();
  });

  it('mostra PV, PD, Ímpeto e testes rápidos do jogador, e atualiza PV ao receber character.changed', async () => {
    let pvAtual = 17;
    await naMesa(visao(), {
      'GET /api/campanhas/cmp_1': json(200, {
        campanha: detalhe({ meuPersonagem: { id: 'chr_davi', nome: 'Davi Rocha' } }),
      }),
      'GET /api/personagens/chr_davi': () =>
        json(200, { personagem: personagem({}, { pv: pvAtual }) }),
    });

    const esquerdo = await screen.findByRole('complementary', { name: 'Você e o grupo' });
    expect(await within(esquerdo).findByText('17/17')).toBeDefined();
    expect(within(esquerdo).getByText('Testes rápidos')).toBeDefined();

    // O mestre aplica dano e a mesa recebe `character.changed`: o PV muda na hora.
    pvAtual = 8;
    socket().receber({
      type: 'character.changed',
      campanhaId: 'cmp_1',
      personagemId: 'chr_davi',
      removido: false,
      seq: 2,
    });
    expect(await within(esquerdo).findByText('8/17')).toBeDefined();

    // Botão "Teste livre ou dados avulsos" abre o painel de dados avulsos.
    fireEvent.click(within(esquerdo).getByRole('button', { name: 'Teste livre ou dados avulsos' }));
    expect(await screen.findByRole('complementary', { name: 'Dados avulsos' })).toBeDefined();

    // Botão "Testes da ficha" na coluna esquerda abre o painel independente de testes.
    fireEvent.click(within(esquerdo).getByRole('button', { name: 'Testes da ficha' }));
    expect(await screen.findByRole('complementary', { name: 'Testes da ficha' })).toBeDefined();
  });

  it('a aba do mestre abre qualquer ficha da mesa e as ameaças do Escudo', async () => {
    const davi = personagem();
    const vigia = personagem({ id: 'chr_vigia', donoId: 'usr_9' }, { nome: 'Vigia Noturno' });
    await naMesa(visao({ papel: 'mestre' }), {
      'GET /api/campanhas/cmp_1': json(200, { campanha: detalhe({ papel: 'mestre' }) }),
      'GET /api/campanhas/cmp_1/registro': json(200, {
        eventos: [],
        personagens: [
          { id: davi.id, donoId: MARTA.id, nome: davi.ficha.nome, perfil: 'executor' },
          { id: vigia.id, donoId: 'usr_9', nome: 'Vigia Noturno', perfil: null },
        ],
      }),
      'GET /api/personagens/chr_davi': json(200, { personagem: davi }),
      'GET /api/personagens/chr_vigia': json(200, { personagem: vigia }),
      // As ameaças vêm das notas do Escudo, fora do estado da mesa.
      'GET /api/campanhas/cmp_1/escudo/notas': json(200, {
        notas: {
          regras: [],
          ameacas: [
            {
              id: 'amc_z',
              titulo: 'Zumbi',
              texto: 'Arrasta a perna.',
              ficha: {
                fisico: 'd8',
                mente: 'd4',
                emocao: 'd6',
                acrobacia: 'd4',
                luta: 'd6',
                pontaria: 'd4',
                pvMax: 8,
                patamar: 'capanga',
              },
            },
            // Anotado no Escudo sem ficha de combate: aparece também.
            { id: 'amc_d', titulo: 'Delegado', texto: 'Sabe mais do que diz.', ficha: null },
          ],
          relogios: [],
          segredos: [],
        },
      }),
    });

    const fichas = await screen.findByRole('group', { name: 'Fichas da mesa' });
    expect(within(fichas).getByRole('button', { name: 'Grupo' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    // O NPC com ficha completa do mestre aparece marcado; a ameaça, no grupo das ameaças.
    expect(await within(fichas).findByRole('button', { name: 'Vigia · NPC' })).toBeDefined();

    fireEvent.click(within(fichas).getByRole('button', { name: 'Davi' }));
    const [primeiro] = await screen.findAllByRole('button', { name: /^Teste rápido de / });
    // O seletor de modo (virtual ou físico) fica só no painel Dados e testes, não na ficha ao lado.
    expect(screen.queryByRole('group', { name: 'Como rolar os dados' })).toBeNull();
    if (!primeiro) throw new Error('sem teste rápido');
    fireEvent.click(primeiro);
    await waitFor(() => {
      expect(
        socket().comandos.some(
          (c) => c.type === 'test.resolve' && c.personagemId === 'chr_davi' && c.dt === undefined,
        ),
      ).toBe(true);
    });

    fireEvent.click(within(fichas).getByRole('button', { name: 'Zumbi' }));
    expect(await screen.findByText('Arrasta a perna.')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Rolar em segredo' })).toBeDefined();

    // A lista de ameaças recolhe, para não empurrar o resto da barra.
    const cabecaAmeacas = within(fichas).getByRole('button', { name: 'Ameaças (2)' });
    fireEvent.click(cabecaAmeacas);
    expect(cabecaAmeacas.getAttribute('aria-expanded')).toBe('false');
    expect(within(fichas).queryByRole('button', { name: 'Delegado · sem ficha' })).toBeNull();
    fireEvent.click(cabecaAmeacas);

    fireEvent.click(within(fichas).getByRole('button', { name: 'Delegado · sem ficha' }));
    expect(await screen.findByText('Sabe mais do que diz.')).toBeDefined();
    expect(screen.getByText(/Sem ficha de combate/)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Rolar em segredo' })).toBeNull();
  });

  it('fora do combate, o painel mostra quem está na mesa e quem está ausente; o mestre inicia o combate', async () => {
    await naMesa(
      visao({
        papel: 'mestre',
        tokens: [
          {
            id: 'tok_z',
            nome: 'Zumbi',
            imagem: null,
            x: 100,
            y: 100,
            tamanho: 1,
            oculto: false,
            donoId: null,
            personagemId: null,
          },
        ],
      }),
      {
        'GET /api/campanhas/cmp_1': json(200, {
          campanha: detalhe({
            papel: 'mestre',
            membros: [
              { id: 'usr_9', nome: 'Helena Duarte', papel: 'mestre' },
              { id: 'usr_1', nome: 'Marta', papel: 'jogador' },
              { id: 'usr_2', nome: 'Caio', papel: 'jogador' },
              { id: 'usr_3', nome: 'Téo', papel: 'jogador' },
            ],
          }),
        }),
        'GET /api/campanhas/cmp_1/escudo/notas': json(200, {
          notas: {
            regras: [],
            ameacas: [
              {
                id: 'amc_z',
                titulo: 'Zumbi',
                texto: '',
                ficha: {
                  fisico: 'd6',
                  mente: 'd4',
                  emocao: 'd4',
                  acrobacia: 'd6',
                  luta: 'd6',
                  pontaria: 'd4',
                  pvMax: 10,
                  patamar: 'capanga',
                },
              },
            ],
            relogios: [],
            segredos: [],
          },
        }),
      },
    );

    socket().receber({
      type: 'presence.changed',
      online: [
        { id: 'usr_9', nome: 'Helena Duarte', papel: 'mestre', personagemId: null },
        { id: 'usr_1', nome: 'Marta', papel: 'jogador', personagemId: null },
        { id: 'usr_2', nome: 'Caio', papel: 'jogador', personagemId: null },
      ],
      seq: 2,
    });

    // Fora do combate, quem está na mesa fica na aba "Na mesa" do painel esquerdo.
    fireEvent.click(await screen.findByRole('tab', { name: 'Na mesa' }));
    const naMesaLista = await screen.findByRole('list', { name: 'Quem está na mesa' });
    const [martaItem, caioItem, teoItem] = within(naMesaLista).getAllByRole('listitem');
    if (!martaItem || !caioItem || !teoItem) throw new Error('faltou item na lista');
    expect(within(martaItem).getByText('na mesa')).toBeDefined();
    expect(within(caioItem).getByText('na mesa')).toBeDefined();
    expect(within(teoItem).getByText('ausente')).toBeDefined();
    // Fora do combate as ações são livres: ninguém "já agiu" nem espera a vez.
    expect(screen.queryByLabelText('Já agiu')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Iniciar combate' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Iniciar combate' });
    fireEvent.click(within(dialogo).getByRole('button', { name: /pedir iniciativa/i }));
    await waitFor(() => {
      // A ameaça com ficha do Escudo e token no mapa entra na iniciativa.
      const inicio = socket().comandos.find((c) => c.type === 'combat.prepare');
      expect(JSON.stringify(inicio)).toContain('"nome":"Zumbi"');
    });
  });

  it('abas compactas do painel direito incluem Pistas e Itens sem erro', async () => {
    await naMesa(
      visao({
        inventario: [
          {
            pistaId: 'pst_1',
            personagemId: 'chr_davi',
            apresentada: false,
            em: '2026-11-26T20:00:00.000Z',
            titulo: 'Fita 33',
            texto: 'Gravada às 3h33.',
          },
        ],
      }),
    );

    fireEvent.click(await screen.findByRole('tab', { name: /Pistas/ }));
    expect(await screen.findByText('Fita 33')).toBeDefined();

    fireEvent.click(screen.getByRole('tab', { name: 'Itens' }));
    expect(await screen.findByText('Sem personagem em uso')).toBeDefined();
  });

  it('medir (M) e marcar ponto (P): alternam o modo do palco, enviam board.ping e recebem pulso', async () => {
    await naMesa(visao());
    expect(palco().modo).toBe('mover');

    const botaoMover = screen.getByRole('button', { name: 'Mover meu token' });
    const botaoMedir = screen.getByRole('button', { name: 'Medir distância' });
    const botaoMarcar = screen.getByRole('button', { name: 'Marcar um ponto para todos' });
    expect(botaoMover.getAttribute('aria-pressed')).toBe('true');

    fireEvent.keyDown(window, { key: 'm' });
    expect(palco().modo).toBe('medir');
    expect(botaoMedir.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(botaoMarcar);
    expect(palco().modo).toBe('marcar');
    expect(botaoMarcar.getAttribute('aria-pressed')).toBe('true');

    act(() => {
      palco().aoMarcarPonto?.({ x: 140, y: 260 });
    });
    await waitFor(() => {
      expect(socket().comandos).toContainEqual({ type: 'board.ping', x: 140, y: 260 });
    });

    socket().receber({
      type: 'board.pinged',
      autorId: 'usr_9',
      x: 140,
      y: 260,
      seq: 2,
    });
    await waitFor(() => {
      expect(palco().ultimoPulso).toEqual({ seq: 2, autorId: 'usr_9', x: 140, y: 260 });
    });

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(palco().modo).toBe('mover');
  });

  it('modo celular (#80): jogador acessa Você, Dados, Chat e ferramentas do mapa sem controles do mestre', async () => {
    await naMesa(visao({ papel: 'jogador' }));

    expect(screen.getByRole('button', { name: 'Você' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Dados' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Chat' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Mover meu token' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Medir distância' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Marcar um ponto para todos' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Encerrar rodada' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Breu, ferramenta do mestre' })).toBeNull();
  });

  it('mestre: ferramentas Salas (S) e Pontos de interesse (I) criam salas e POIs (#82, #83)', async () => {
    await naMesa(
      visao({
        papel: 'mestre',
        salas: [{ id: 'rom_1', nome: 'Recepção', area: [{ x: 0, y: 0 }], notasMestre: '' }],
        pois: [
          {
            id: 'poi_1',
            salaId: 'rom_1',
            numero: 1,
            nome: 'Balcão',
            descricao: '',
            x: 100,
            y: 120,
            pericias: [],
            informacoes: [],
            desafio: null,
            contextoMestre: '',
          },
        ],
      }),
    );

    fireEvent.click(await ferramentaDoGrupo('Peças', 'Salas, ferramenta do mestre'));
    expect(await screen.findByRole('heading', { name: 'Salas (1)' })).toBeDefined();
    expect(await screen.findByText('Recepção')).toBeDefined();
    const btnAdicionar = screen.getByRole('button', { name: 'Adicionar sala' });
    // Nova sala: nome e traço num modal; Desenhar no mapa fecha o modal e liga o desenho.
    fireEvent.click(btnAdicionar);
    const novaSala = await screen.findByRole('dialog', { name: 'Nova sala' });
    fireEvent.change(within(novaSala).getByLabelText('Nome da sala'), {
      target: { value: 'Arquivo' },
    });
    fireEvent.click(within(novaSala).getByRole('button', { name: 'Desenhar no mapa' }));
    expect(screen.queryByRole('dialog', { name: 'Nova sala' })).toBeNull();
    expect(await screen.findByText('Desenhe no mapa a área da nova sala.')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Editar Recepção' }));
    const modalSala = await screen.findByRole('dialog', { name: 'Editar sala · Recepção' });
    expect(within(modalSala).getByDisplayValue('Recepção')).toBeDefined();
    fireEvent.click(within(modalSala).getByRole('button', { name: 'Concluir' }));
    expect(screen.queryByRole('dialog', { name: 'Editar sala · Recepção' })).toBeNull();
    const btnTamanho = screen.getByRole('button', {
      name: 'Redimensionar área de Recepção',
    });
    fireEvent.click(btnTamanho);
    expect(btnTamanho.getAttribute('aria-pressed')).toBe('true');
    expect(btnAdicionar.getAttribute('aria-pressed')).toBe('false');
    expect(await screen.findByText(/Editando o tamanho de/i)).toBeDefined();

    fireEvent.click(
      await ferramentaDoGrupo('Investigação', 'Pontos de interesse, ferramenta do mestre'),
    );
    expect(await screen.findByText('Balcão')).toBeDefined();

    // Editar o ponto abre o mesmo modal do Escudo, e Concluir fecha.
    fireEvent.click(screen.getByRole('button', { name: 'Editar Balcão' }));
    const modal = await screen.findByRole('dialog', { name: 'Editar ponto 1 · Balcão' });
    expect(within(modal).getByLabelText('Nome do ponto')).toHaveProperty('value', 'Balcão');
    fireEvent.click(within(modal).getByRole('button', { name: 'Concluir' }));
    expect(screen.queryByRole('dialog', { name: 'Editar ponto 1 · Balcão' })).toBeNull();
  });

  it('cartão do ponto de interesse: custos visíveis, só o descoberto e envio de poi.investigate (#85, #86)', async () => {
    await naMesa(
      visao({
        pois: [
          {
            id: 'poi_2',
            numero: 2,
            nome: 'Mesa de som',
            descricao: 'Os faders estão no máximo.',
            x: 445,
            y: 64,
            pericias: [{ periciaId: 'percepcao' }],
            informacoes: [
              { id: 'inf_1', descoberta: true, texto: 'Fita marcada 33.', periciaId: 'percepcao' },
              { id: 'inf_2', descoberta: false },
            ],
            desafio: null,
            tudoDescoberto: false,
          },
        ],
      }),
    );

    act(() => {
      palco().aoAbrirPoi?.('poi_2');
    });

    const cartao = await screen.findByRole('dialog', { name: 'Ponto de interesse: Mesa de som' });
    expect(within(cartao).getByText(/rola o teste \(grátis, não perde PD\)/)).toBeDefined();
    expect(
      within(cartao).getByText(/libera até a face do dado sem rolar \(−1 PD, exige d6\+\)/),
    ).toBeDefined();
    expect(within(cartao).queryByRole('button', { name: /Interagir/ })).toBeNull();
    expect(within(cartao).getByText('Fita marcada 33.')).toBeDefined();
    expect(within(cartao).queryByLabelText('Informação oculta')).toBeNull();
    // O jogador recebe o ponto sem DT nenhuma, e o cartão não inventa uma.
    expect(cartao.textContent).not.toMatch(/\bDT\b/);

    fireEvent.click(within(cartao).getByRole('button', { name: /Investigar/ }));
    await waitFor(() => {
      expect(socket().comandos).toContainEqual({
        type: 'poi.investigate',
        poiId: 'poi_2',
        modo: 'investigar',
        periciaId: 'percepcao',
      });
    });
  });
});

describe('pop-up do resultado', () => {
  it('a rolagem de quem está olhando abre o pop-up; a dos outros, não', async () => {
    await naMesa(visao());

    act(() => {
      socket().receber({
        type: 'dice.rolled',
        seq: 5,
        autorId: 'usr_outro',
        expressao: 'd20',
        dados: [17],
        total: 17,
        secreta: false,
      });
    });
    expect(screen.queryByRole('region', { name: 'Resultado da rolagem' })).toBeNull();

    act(() => {
      socket().receber({
        type: 'dice.rolled',
        seq: 6,
        autorId: MARTA.id,
        expressao: '2d6',
        dados: [3, 5],
        total: 8,
        secreta: false,
      });
    });
    const popup = await screen.findByRole('region', { name: 'Resultado da rolagem' });
    expect(await within(popup).findByText('2d6: 8')).toBeDefined();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: 'Resultado da rolagem' })).toBeNull();
  });

  it('fechar o cartão de resultado dispensa também a revelação do teste', async () => {
    await naMesa(visao());

    act(() => {
      socket().receber({
        type: 'test.resolved',
        seq: 7,
        registro: {
          id: 'tst_7',
          personagemId: 'chr_davi',
          personagemNome: 'Davi Rocha',
          campanhaId: 'cmp_1',
          autor: { id: MARTA.id, nome: 'Marta' },
          periciaId: 'maquinas',
          atributo: 'mente',
          origem: 'virtual',
          resultado: {
            dados: [
              { tipo: 'd6', valor: 5, papel: 'atributo', descartado: false },
              { tipo: 'd10', valor: 6, papel: 'pericia', descartado: false },
            ],
            total: 11,
            dt: 7,
            ra: 6,
            rb: 5,
            veredito: 'sucesso',
            informado: true,
          },
          falhaCritica: null,
          efeitos: [],
          em: '2026-11-26T21:10:00.000Z',
        },
      });
    });

    const cartao = await screen.findByRole('region', { name: 'Resultado do teste na mesa' });
    expect(await screen.findByRole('region', { name: 'Resultado da rolagem' })).toBeDefined();

    fireEvent.click(within(cartao).getByRole('button', { name: 'Fechar resultado' }));
    expect(screen.queryByRole('region', { name: 'Resultado do teste na mesa' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Resultado da rolagem' })).toBeNull();
  });
});

describe('pistas na mesa (#87, #88, #89)', () => {
  it('mestre: ferramenta Pistas (C) cria pista no mapa e envia ou recolhe de um jogador (#87)', async () => {
    await naMesa(
      visao({
        papel: 'mestre',
        pistas: [
          {
            id: 'pst_1',
            titulo: 'Fita 33',
            texto: 'Gravada às 3h33.',
            notaMestre: 'Segredo do mestre',
            x: 100,
            y: 100,
            visivel: false,
            descoberta: false,
          },
        ],
      }),
      {
        'GET /api/campanhas/cmp_1/registro': json(200, {
          eventos: [],
          personagens: [{ id: 'chr_davi', donoId: 'usr_bia', nome: 'Davi', perfil: 'executor' }],
        }),
      },
    );

    fireEvent.click(await ferramentaDoGrupo('Investigação', 'Pistas, ferramenta do mestre'));
    const painel = await screen.findByRole('complementary', { name: 'Pistas' });
    expect(within(painel).getByText('Fita 33')).toBeDefined();

    // Envia para Davi pelo "+ Enviar", que abre a lista de quem ainda não tem.
    expect(within(painel).getByText('Ninguém ainda.')).toBeDefined();
    fireEvent.click(within(painel).getByRole('button', { name: 'Enviar pista Fita 33' }));
    fireEvent.click(within(painel).getByRole('button', { name: 'Enviar pista Fita 33 para Davi' }));
    await waitFor(() => {
      expect(socket().comandos).toContainEqual({
        type: 'clue.send',
        pistaId: 'pst_1',
        personagemId: 'chr_davi',
      });
    });

    // Escolhe ilustração genérica e marca nova pista no mapa.
    fireEvent.click(within(painel).getByRole('button', { name: 'Adicionar pista' }));
    const novaPista = await screen.findByRole('dialog', { name: 'Nova pista' });
    fireEvent.click(within(novaPista).getByRole('button', { name: 'Ilustração genérica' }));
    fireEvent.click(within(novaPista).getByRole('button', { name: /Chave antiga/i }));
    fireEvent.change(within(novaPista).getByLabelText('Título da nova pista'), {
      target: { value: 'Chave do porão' },
    });
    fireEvent.click(within(novaPista).getByRole('button', { name: 'Marcar no mapa da mesa' }));
    expect(screen.queryByRole('dialog', { name: 'Nova pista' })).toBeNull();
    expect(await screen.findByText('Clique no mapa onde a pista deve ficar.')).toBeDefined();
    act(() => {
      palco().aoEscolherPonto?.({ x: 240, y: 180 });
    });
    await waitFor(() => {
      expect(socket().comandos).toContainEqual({
        type: 'clue.create',
        titulo: 'Chave do porão',
        texto: '',
        imagem: 'pista:chave',
        notaMestre: '',
        x: 240,
        y: 180,
        visivel: false,
      });
    });
  });

  it('jogador: abre pista visível no mapa, envia clue.take e vê recusa se estiver longe (#88)', async () => {
    await naMesa(
      visao({
        tokens: [token({ x: 300, y: 300 })],
        pistas: [{ id: 'pst_2', x: 100, y: 100, descoberta: false }],
      }),
    );

    act(() => {
      palco().aoAbrirPista?.('pst_2');
    });
    const cartao = await screen.findByRole('dialog', { name: 'Pista no mapa' });
    expect(
      within(cartao).getByText('Aproxime seu token (até 1 célula) para guardar esta pista.'),
    ).toBeDefined();

    socket().responder = () => ({
      ok: false,
      motivo: 'Seu token está longe demais: chegue a até 1 célula da pista para guardá-la.',
    });
    fireEvent.click(within(cartao).getByRole('button', { name: 'Guardar pista' }));
    expect(await within(cartao).findByRole('alert')).toBeDefined();
    expect(socket().comandos).toContainEqual({ type: 'clue.take', pistaId: 'pst_2' });
  });

  it('jogador: Apresentar ao grupo na aba Pistas envia clue.present e entra no Registro (#89)', async () => {
    await naMesa(
      visao({
        inventario: [
          {
            pistaId: 'pst_1',
            personagemId: 'chr_davi',
            apresentada: false,
            em: '2026-11-27T10:00:00.000Z',
            titulo: 'Fita 33',
            texto: 'Gravada às 3h33.',
            imagem: 'pista:fita-cassete',
          },
        ],
      }),
      {
        'GET /api/campanhas/cmp_1': json(200, {
          campanha: detalhe({ meuPersonagem: { id: 'chr_davi', nome: 'Davi Rocha' } }),
        }),
      },
    );

    fireEvent.click(await screen.findByRole('tab', { name: /Pistas/ }));
    // Amplia a imagem da pista em modal e fecha.
    fireEvent.click(await screen.findByRole('button', { name: 'Ampliar imagem da pista Fita 33' }));
    const modal = await screen.findByRole('dialog', { name: 'Fita 33' });
    fireEvent.click(within(modal).getByRole('button', { name: 'Fechar' }));

    const apresentar = await screen.findByRole('button', { name: 'Apresentar ao grupo' });
    fireEvent.click(apresentar);
    await waitFor(() => {
      expect(socket().comandos).toContainEqual({ type: 'clue.present', pistaId: 'pst_1' });
    });

    act(() => {
      socket().receber({
        type: 'clue.presented',
        seq: 7,
        item: {
          pistaId: 'pst_1',
          personagemId: 'chr_davi',
          apresentada: true,
          em: '2026-11-27T10:02:00.000Z',
          titulo: 'Fita 33',
          texto: 'Gravada às 3h33.',
        },
      });
    });

    // Continua na aba Pistas como apresentada, e entra no Registro.
    expect(await screen.findByText(/apresentada/)).toBeDefined();
    fireEvent.click(screen.getByRole('tab', { name: /Registro/ }));
    expect(await screen.findByText(/compartilhou uma pista/)).toBeDefined();
  });
});

describe('inventário na mesa (#90)', () => {
  it('aba Itens mostra espaços ocupados e aviso quando passa do limite', async () => {
    const davi = personagem(
      { id: 'chr_davi' },
      {
        nome: 'Davi Marins',
        atributos: { fisico: 'd4', mente: 'd8', emocao: 'd8' },
        itens: [
          { id: 'itm_1', nome: 'Lanterna tática', descricao: 'Ilumina até 15 m.', espacos: 2 },
          { id: 'itm_2', nome: 'Caderno', descricao: '', espacos: 2 },
          { id: 'itm_3', nome: 'Câmera', descricao: '', espacos: 2 },
          { id: 'itm_4', nome: 'Gravador', descricao: '', espacos: 2 },
          { id: 'itm_5', nome: 'Canivete', descricao: '', espacos: 2 },
        ],
      },
    );
    await naMesa(visao(), {
      'GET /api/campanhas/cmp_1': json(200, {
        campanha: detalhe({ meuPersonagem: { id: 'chr_davi', nome: 'Davi Marins' } }),
      }),
      'GET /api/personagens/chr_davi': json(200, { personagem: davi }),
    });

    fireEvent.click(await screen.findByRole('tab', { name: 'Itens' }));
    expect(await screen.findByText('Lanterna tática')).toBeDefined();
    expect(screen.getByText('10 / 9 espaços')).toBeDefined();
    expect(screen.getByRole('meter', { name: 'Espaços de itens ocupados' })).toBeDefined();
    expect(
      screen.getByText(
        /Sobrecarregado: −1 passo em Físico; anda até 4 quadrados\. \(10 de 9 espaços\.\)/,
      ),
    ).toBeDefined();
  });

  it('aba Pistas mostra filtros Todas, Minhas e Do grupo e filtra corretamente', async () => {
    await naMesa(
      visao({
        inventario: [
          {
            pistaId: 'pst_1',
            personagemId: 'chr_davi',
            apresentada: false,
            em: '2026-11-27T10:00:00.000Z',
            titulo: 'Chave enferrujada',
            texto: 'Abre o porão.',
          },
          {
            pistaId: 'pst_2',
            personagemId: 'chr_bia',
            apresentada: true,
            em: '2026-11-27T10:01:00.000Z',
            titulo: 'Recorte de jornal',
            texto: 'Fala do incêndio.',
          },
        ],
      }),
      {
        'GET /api/campanhas/cmp_1': json(200, {
          campanha: detalhe({ meuPersonagem: { id: 'chr_davi', nome: 'Davi Marins' } }),
        }),
      },
    );

    fireEvent.click(await screen.findByRole('tab', { name: /Pistas/ }));
    expect(await screen.findByText('Chave enferrujada')).toBeDefined();
    expect(screen.getByText('Recorte de jornal')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Minhas' }));
    expect(screen.getByText('Chave enferrujada')).toBeDefined();
    expect(screen.queryByText('Recorte de jornal')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Do grupo' }));
    expect(screen.queryByText('Chave enferrujada')).toBeNull();
    expect(screen.getByText('Recorte de jornal')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Todas' }));
    expect(screen.getByText('Chave enferrujada')).toBeDefined();
    expect(screen.getByText('Recorte de jornal')).toBeDefined();
  });
});

describe('guia de cena e ações de grupo (#95, #96)', () => {
  it('aba Guia existe só para o mestre e não aparece para jogadores (#95)', async () => {
    await naMesa(visao({ papel: 'jogador' }));
    expect(screen.queryByRole('tab', { name: 'Guia' })).toBeNull();
    cleanup();

    await naMesa(visao({ papel: 'mestre' }));
    expect(await screen.findByRole('tab', { name: 'Guia' })).toBeDefined();
  });

  it('group.testRequested abre o teste para o jogador conectado e envia test.resolve (#96)', async () => {
    await naMesa(visao({ papel: 'jogador' }), {
      'GET /api/campanhas/cmp_1': json(200, {
        campanha: detalhe({ meuPersonagem: { id: 'chr_davi', nome: 'Davi Marins' } }),
      }),
    });

    act(() => {
      socket().receber({
        type: 'group.testRequested',
        seq: 12,
        autorId: 'usr_mestre',
        // O jogador recebe o pedido sem a DT (só o mestre a conhece).
        periciaId: 'percepcao',
      });
    });

    const modal = await screen.findByRole('dialog', { name: 'Teste pedido pelo mestre' });
    fireEvent.click(within(modal).getByRole('button', { name: 'Rolar Percepção' }));

    await waitFor(() => {
      // Sem DT: o servidor usa a do pedido do mestre.
      expect(socket().comandos).toContainEqual({
        type: 'test.resolve',
        personagemId: 'chr_davi',
        periciaId: 'percepcao',
      });
    });
  });
});

describe('ver como jogador, atalhos entre mapas e controle celular (3.16, 3.20, 3.17)', () => {
  it('mestre clica em POI de atalho no palco e dispara map.activate (3.20)', async () => {
    await naMesa(
      visao({
        papel: 'mestre',
        pois: [
          {
            id: 'poi_atalho',
            salaId: null,
            numero: 1,
            nome: 'Entrada da casa',
            descricao: 'Porta de madeira.',
            x: 100,
            y: 100,
            pericias: [],
            informacoes: [],
            desafio: null,
            contextoMestre: 'Leva ao mapa interno',
            destinoMapaId: 'map_casa',
          },
        ],
      }),
    );

    act(() => {
      palco().aoAbrirPoi?.('poi_atalho');
    });

    await waitFor(() => {
      expect(socket().comandos).toContainEqual({
        type: 'map.activate',
        mapaId: 'map_casa',
      });
    });
  });

  it('mestre alterna para "Ver como" e vê a faixa com a projeção do jogador (#97)', async () => {
    await naMesa(
      visao({
        papel: 'mestre',
        tokens: [
          {
            id: 'tok_oculto',
            nome: 'Vulto',
            x: 100,
            y: 100,
            tamanho: 1,
            donoId: null,
            personagemId: null,
            oculto: true,
            imagem: null,
          },
        ],
      }),
      {
        'GET /api/campanhas/cmp_1': json(200, {
          campanha: detalhe({
            papel: 'mestre',
            membros: [
              { id: MARTA.id, nome: MARTA.nome, papel: 'mestre' },
              { id: 'usr_davi', nome: 'Davi Rocha', papel: 'jogador' },
            ],
          }),
        }),
      },
    );

    expect(palco().visao.tokens).toHaveLength(1);
    fireEvent.click(await screen.findByRole('button', { name: 'Visão: Mestre' }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Davi' }));

    expect(await screen.findByText('Vendo como Davi')).toBeDefined();
    expect(palco().visao.papel).toBe('jogador');
    expect(palco().visao.tokens).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao mestre' }));
    expect(screen.queryByText('Vendo como Davi')).toBeNull();
    expect(palco().visao.papel).toBe('mestre');
  });
});

describe('convite pela mesa', () => {
  it('sem jogadores, o mestre copia o link da página do convite (/c/:codigo)', async () => {
    const copiar = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: copiar },
      configurable: true,
    });
    await naMesa(visao({ papel: 'mestre' }), {
      'GET /api/campanhas/cmp_1': json(200, {
        campanha: detalhe({
          papel: 'mestre',
          membros: [{ id: 'usr_1', nome: 'Marta', papel: 'mestre' }],
        }),
      }),
      'POST /api/campanhas/cmp_1/convites': json(201, { convite: { codigo: 'ERMIDA-7K2P' } }),
    });

    fireEvent.click(await screen.findByRole('tab', { name: 'Na mesa' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Copiar link de convite' }));

    await waitFor(() => {
      expect(copiar).toHaveBeenCalledWith(`${window.location.origin}/c/ERMIDA-7K2P`);
    });
  });
});

describe('painéis recolhidos', () => {
  it('com o painel direito recolhido, o painel que abre por cima tem as mesmas abas (o Guia do mestre)', async () => {
    localStorage.setItem(
      'membrana:mesa-paineis',
      JSON.stringify({ esquerdo: true, direito: false }),
    );
    await naMesa(visao({ papel: 'mestre' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Chat' }));

    const lateral = await screen.findByRole('complementary', { name: 'Chat e registros' });
    expect(within(lateral).getByRole('tab', { name: 'Guia' })).toBeDefined();
  });
});

describe('painéis Dados avulsos e Testes da ficha', () => {
  async function montarComDavi(ficha: Partial<FichaOp2> = {}) {
    const davi = personagem({}, ficha);
    await naMesa(visao(), {
      'GET /api/campanhas/cmp_1': json(200, {
        campanha: detalhe({ meuPersonagem: { id: davi.id, nome: davi.ficha.nome } }),
      }),
      'GET /api/personagens/chr_davi': json(200, { personagem: davi }),
    });
  }

  it('Dados avulsos abre só os dados livres, com Rolar em destaque e sem testes da ficha', async () => {
    await montarComDavi();
    fireEvent.click(await screen.findByRole('button', { name: 'Rolar dados' }));
    const painel = await screen.findByRole('complementary', { name: 'Dados avulsos' });
    expect(within(painel).getByRole('button', { name: 'd100' })).toBeDefined();
    expect(within(painel).getByRole('button', { name: 'Rolar' }).className).toContain('red');
    expect(within(painel).queryByRole('group', { name: 'Perícias para testar' })).toBeNull();

    fireEvent.click(within(painel).getByRole('button', { name: 'd20' }));
    await waitFor(() => {
      expect(socket().comandos).toContainEqual({ type: 'dice.roll', expressao: 'd20' });
    });
  });

  it('Testes da ficha abre como aba independente, sem dados avulsos e com busca sem acento', async () => {
    await montarComDavi();
    fireEvent.click(await screen.findByRole('button', { name: 'Testes da ficha' }));
    const painel = await screen.findByRole('complementary', { name: 'Testes da ficha' });
    expect(await within(painel).findByRole('group', { name: 'Como rolar os dados' })).toBeDefined();
    expect(screen.getAllByRole('group', { name: 'Como rolar os dados' })).toHaveLength(1);
    // PV, PD e o recurso do perfil ficam na barra lateral, não aqui.
    expect(within(painel).queryByText(/PV [0-9]+.[0-9]+ · PD/)).toBeNull();
    // Dados avulsos ficam na outra aba.
    expect(within(painel).queryByRole('button', { name: 'd100' })).toBeNull();

    const busca = within(painel).getByRole('searchbox', { name: 'Buscar perícia' });
    fireEvent.change(busca, { target: { value: 'percepcao' } });
    const pericias = within(painel).getByRole('group', { name: 'Perícias para testar' });
    expect(within(pericias).getAllByRole('button')).toHaveLength(1);
    expect(within(pericias).getByRole('button', { name: /Percepção/ })).toBeDefined();
    fireEvent.change(busca, { target: { value: 'xyz' } });
    expect(within(pericias).getByText('Nenhuma perícia com “xyz”.')).toBeDefined();
  });
});

describe('trilha sonora (RF-70 a RF-73)', () => {
  it('o mestre abre a Trilha e toca um ambiente pronto para a mesa', async () => {
    await naMesa(visao({ papel: 'mestre' }), {
      'GET /api/campanhas/cmp_1/faixas': json(200, { faixas: [] }),
    });

    fireEvent.click(await ferramentaDoGrupo('Mapa e clima', 'Trilha sonora, ferramenta do mestre'));
    const painel = await screen.findByRole('complementary', { name: 'Trilha sonora' });
    fireEvent.click(within(painel).getByRole('button', { name: 'Tocar Chuva na janela' }));

    await waitFor(() => {
      expect(socket().comandos).toContainEqual({
        type: 'audio.play',
        faixaId: 'amb:chuva',
        volume: 0.6,
      });
    });
  });

  it('o jogador vê no topo o que toca e controla só o próprio volume', async () => {
    await naMesa({
      ...visao({ papel: 'jogador' }),
      trilha: {
        faixaId: 'amb:drone',
        nome: 'Drone do Outro Lado',
        arquivo: null,
        volume: 0.6,
        iniciadaEm: '2026-11-30T20:00:00.000Z',
      },
    });

    const trilha = await screen.findByRole('group', { name: 'Trilha sonora' });
    expect(within(trilha).getByText('Drone do Outro Lado')).toBeDefined();
    fireEvent.click(within(trilha).getByRole('button', { name: 'Silenciar' }));
    expect(within(trilha).getByRole('button', { name: 'Ouvir' })).toBeDefined();
    expect(JSON.parse(localStorage.getItem('membrana:volume-da-trilha') ?? '{}')).toEqual({
      volume: 1,
      mudo: true,
    });
    // Nada vai para a mesa: o volume de cada um é só dele.
    expect(socket().comandos).toEqual([]);
  });

  it('navegador que bloqueia o som: avisa, e qualquer toque na mesa já libera', async () => {
    const tocar = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error('NotAllowedError'))
      .mockResolvedValue(undefined);
    class AudioFalso {
      loop = false;
      volume = 1;
      currentTime = 0;
      play = tocar;
      pause() {}
      addEventListener() {}
      removeAttribute() {}
    }
    vi.stubGlobal('Audio', AudioFalso);
    await naMesa({
      ...visao({ papel: 'jogador' }),
      trilha: {
        faixaId: 'fx_1',
        nome: 'Tema do caso',
        arquivo: 'faixas/tema.mp3',
        volume: 0.6,
        iniciadaEm: '2026-11-30T20:00:00.000Z',
      },
    });

    const trilha = await screen.findByRole('group', { name: 'Trilha sonora' });
    expect(await within(trilha).findByText('O navegador bloqueou o som')).toBeDefined();
    expect(within(trilha).getByRole('button', { name: 'Ativar som' })).toBeDefined();

    fireEvent.pointerDown(document.body);
    expect(await within(trilha).findByRole('button', { name: 'Silenciar' })).toBeDefined();
    expect(tocar).toHaveBeenCalledTimes(2);
  });
});

describe('atalhos de teclado', () => {
  it('"/" põe o cursor no chat', async () => {
    await naMesa(visao());
    await screen.findByTestId('palco');
    fireEvent.keyDown(window, { key: '/' });
    expect(document.activeElement?.getAttribute('data-atalho')).toBe('chat');
  });

  it('"]" passa o turno do combate, só para o mestre', async () => {
    const combate = {
      ativo: true,
      rodada: 1,
      turnoIndex: 0,
      participantes: [
        {
          id: 'p1',
          tipo: 'npc' as const,
          nome: 'Vulto',
          tokenId: null,
          donoId: null,
          personagemId: null,
          iniciativa: 10,
          oculto: false,
          incapacitado: false,
          condicoes: [],
        },
      ],
    };
    await naMesa({ ...visao({ papel: 'mestre' }), combate });
    await screen.findByTestId('palco');
    fireEvent.keyDown(window, { key: ']' });
    await waitFor(() => {
      expect(socket().comandos).toContainEqual({ type: 'combat.nextTurn' });
    });
  });
});

describe('pistas na aba Guia (RF-53)', () => {
  it('mestre vê visibilidade e posse na Guia e usa Abrir para focar no mapa e Editar para abrir a edição da pista', async () => {
    const pista1 = {
      id: 'pst_1',
      titulo: 'Diário rasgado',
      texto: 'Faltam duas páginas.',
      notaMestre: 'Segredo do porão.',
      x: 320,
      y: 440,
      visivel: true,
      descoberta: true,
    };
    const pista2 = {
      id: 'pst_2',
      titulo: 'Chave enferrujada',
      texto: 'Abre o armário.',
      notaMestre: 'Fica sob o tapete.',
      x: 510,
      y: 260,
      visivel: false,
      descoberta: false,
    };
    await naMesa(
      visao({
        papel: 'mestre',
        pistas: [pista1, pista2],
        inventario: [
          {
            pistaId: 'pst_1',
            personagemId: 'chr_davi',
            apresentada: false,
            em: '2026-12-04T12:00:00Z',
            titulo: pista1.titulo,
            texto: pista1.texto,
          },
        ],
      }),
      {
        'GET /api/campanhas/cmp_1': json(200, { campanha: detalhe({ papel: 'mestre' }) }),
        'GET /api/campanhas/cmp_1/registro': json(200, {
          eventos: [],
          personagens: [
            { id: 'chr_davi', donoId: MARTA.id, nome: 'Davi Rocha', perfil: 'executor' },
          ],
        }),
      },
    );

    const lateral = await screen.findByRole('complementary', { name: 'Chat e registros' });
    fireEvent.click(within(lateral).getByRole('tab', { name: 'Guia' }));

    const secaoPistas = await within(lateral).findByRole('region', { name: 'Pistas da cena' });
    expect(within(secaoPistas).getByText('Diário rasgado')).toBeDefined();
    expect(within(secaoPistas).getByText('Visível')).toBeDefined();
    expect(within(secaoPistas).getByText('Com: Davi Rocha')).toBeDefined();
    expect(within(secaoPistas).getByText('Chave enferrujada')).toBeDefined();
    expect(within(secaoPistas).getByText('Oculta')).toBeDefined();
    expect(within(secaoPistas).getByText('Com ninguém ainda')).toBeDefined();

    fireEvent.click(
      within(secaoPistas).getByRole('button', { name: 'Abrir pista Diário rasgado' }),
    );
    expect(palco().pontoFocado).toMatchObject({ x: 320, y: 440 });
    expect(await screen.findByRole('dialog', { name: 'Pista: Diário rasgado' })).toBeDefined();

    fireEvent.click(
      within(secaoPistas).getByRole('button', { name: 'Editar pista Chave enferrujada' }),
    );
    // Abre a ferramenta Pistas com a edição da pista num modal.
    expect(await screen.findByRole('complementary', { name: 'Pistas' })).toBeDefined();
    const modal = await screen.findByRole('dialog', { name: 'Editar pista · Chave enferrujada' });
    expect(within(modal).getByDisplayValue('Chave enferrujada')).toBeDefined();
    expect(within(modal).getByDisplayValue('Abre o armário.')).toBeDefined();
  });
});

describe('iniciativa rolada por cada um', () => {
  const vagaDoDavi = {
    participante: {
      id: 'p_davi',
      tipo: 'jogador' as const,
      nome: 'Davi',
      tokenId: null,
      donoId: MARTA.id,
      personagemId: null,
      oculto: false,
      incapacitado: false,
      condicoes: [],
    },
    dados: ['d8', 'd6'] as ['d8', 'd6'],
    pronto: false,
    rolagem: null,
  };

  it('rolar online mostra os dados girando, mesmo quando o último valor já começa o combate', async () => {
    await naMesa(visao({ iniciativa: { modo: 'assistido', vagas: [vagaDoDavi] } }));
    const janela = await screen.findByRole('dialog', { name: 'Rolar iniciativa' });
    fireEvent.click(
      within(janela).getByRole('button', { name: 'Rolar online a iniciativa de Davi' }),
    );
    await waitFor(() => {
      expect(socket().comandos).toContainEqual({
        type: 'combat.rollInitiative',
        participanteId: 'p_davi',
      });
    });

    socket().receber({
      type: 'combat.initiativeChanged',
      iniciativa: {
        modo: 'assistido',
        vagas: [
          {
            ...vagaDoDavi,
            pronto: true,
            rolagem: { total: 9, origem: 'online', dados: [5, 4] },
          },
        ],
      },
      seq: 2,
    });
    socket().receber({ type: 'combat.initiativeChanged', iniciativa: null, seq: 3 });

    const revelacao = await screen.findByLabelText('Resultado da rolagem');
    expect(within(revelacao).getByText('Iniciativa · Davi')).toBeDefined();
    expect(screen.queryByRole('dialog', { name: 'Rolar iniciativa' })).toBeNull();
  });

  it('o valor informado à mão não gira dado', async () => {
    await naMesa(visao({ iniciativa: { modo: 'assistido', vagas: [vagaDoDavi] } }));
    await screen.findByRole('dialog', { name: 'Rolar iniciativa' });
    socket().receber({
      type: 'combat.initiativeChanged',
      iniciativa: {
        modo: 'assistido',
        vagas: [{ ...vagaDoDavi, pronto: true, rolagem: { total: 12, origem: 'informada' } }],
      },
      seq: 2,
    });
    expect(await screen.findByText('12 (dados físicos)')).toBeDefined();
    expect(screen.queryByLabelText('Resultado da rolagem')).toBeNull();
  });
});

describe('painel esquerdo em abas', () => {
  it('o jogador tem Ficha, Itens e Na mesa à esquerda; Itens sai da direita', async () => {
    await naMesa(visao());
    const esquerda = await screen.findByRole('complementary', { name: 'Você e o grupo' });
    const abas = within(esquerda).getByRole('tablist', { name: 'Ficha, itens e ordem' });
    expect(
      within(abas)
        .getAllByRole('tab')
        .map((t) => t.textContent),
    ).toEqual(['Ficha', 'Itens', 'Na mesa']);
    const direita = screen.getByRole('complementary', { name: 'Chat e registros' });
    expect(within(direita).queryByRole('tab', { name: 'Itens' })).toBeNull();

    fireEvent.click(within(abas).getByRole('tab', { name: 'Itens' }));
    expect(await within(esquerda).findByText('Sem personagem em uso')).toBeDefined();
  });

  it('quando o combate começa, a aba Ordem abre sozinha', async () => {
    await naMesa(visao());
    const esquerda = await screen.findByRole('complementary', { name: 'Você e o grupo' });
    expect(within(esquerda).getByRole('tab', { name: 'Ficha' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    socket().receber({
      type: 'combat.updated',
      combate: {
        ativo: true,
        rodada: 1,
        turnoIndex: 0,
        participantes: [
          {
            id: 'p_marta',
            tipo: 'jogador',
            nome: 'Marta',
            tokenId: null,
            donoId: 'usr_1',
            personagemId: null,
            iniciativa: 12,
            oculto: false,
            incapacitado: false,
            condicoes: [],
          },
        ],
      },
      seq: 2,
    });
    const ordem = await within(esquerda).findByRole('tab', { name: 'Ordem' });
    expect(ordem.getAttribute('aria-selected')).toBe('true');
    expect(within(esquerda).getByText('Rodada 1')).toBeDefined();
  });
});

describe('barra agrupada, modo ativo, paleta e atalhos (issue 245)', () => {
  it('o grupo abre o submenu; escolher uma ferramenta fecha o submenu e o grupo diz qual está aberta', async () => {
    await naMesa(visao({ papel: 'mestre', tokens: [token()] }));
    await screen.findByTestId('palco');
    const pecas = screen.getByRole('button', { name: 'Peças' });
    fireEvent.click(pecas);
    expect(pecas.getAttribute('aria-expanded')).toBe('true');
    const submenu = screen.getByRole('group', { name: 'Peças' });
    fireEvent.click(within(submenu).getByRole('button', { name: 'Props, ferramenta do mestre' }));
    expect(await screen.findByRole('complementary', { name: 'Props' })).toBeDefined();
    expect(screen.queryByRole('group', { name: 'Peças' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Peças: Props aberta' })).toBeDefined();

    // A tecla continua abrindo direto, sem o submenu.
    fireEvent.keyDown(window, { key: 'i' });
    expect(
      await screen.findByRole('complementary', { name: /^Pontos de interesse/ }),
    ).toBeDefined();
    expect(
      screen.getByRole('button', { name: 'Investigação: Pontos de interesse aberta' }),
    ).toBeDefined();
  });

  it('Esc no submenu fecha só o submenu e devolve o foco ao grupo', async () => {
    await naMesa(visao({ papel: 'mestre' }));
    await screen.findByTestId('palco');
    fireEvent.keyDown(window, { key: 't' });
    await screen.findByRole('complementary', { name: /^Tokens e NPCs/ });
    const grupo = screen.getByRole('button', { name: /^Mapa e clima/ });
    fireEvent.click(grupo);
    const submenu = screen.getByRole('group', { name: 'Mapa e clima' });
    expect(document.activeElement).toBe(
      within(submenu).getByRole('button', { name: 'Mapa e grade, ferramenta do mestre' }),
    );
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(
      within(submenu).getByRole('button', { name: 'Breu, ferramenta do mestre' }),
    );
    fireEvent.keyDown(document.activeElement as HTMLElement, { key: 'Escape' });
    expect(screen.queryByRole('group', { name: 'Mapa e clima' })).toBeNull();
    expect(document.activeElement).toBe(grupo);
    // O painel aberto continua: o Esc foi só do submenu.
    expect(screen.getByRole('complementary', { name: /^Tokens e NPCs/ })).toBeDefined();
  });

  it('Medir mostra a pílula do modo; Sair volta para Mover', async () => {
    await naMesa(visao({ papel: 'jogador' }));
    await screen.findByTestId('palco');
    expect(screen.queryByText('Medindo distância')).toBeNull();
    fireEvent.keyDown(window, { key: 'm' });
    expect(await screen.findByText('Medindo distância')).toBeDefined();
    expect(palco().modo).toBe('medir');
    fireEvent.click(screen.getByRole('button', { name: 'Sair' }));
    await waitFor(() => {
      expect(palco().modo).toBe('mover');
    });
    expect(screen.queryByText('Medindo distância')).toBeNull();
  });

  it('o Breu aberto toma o clique: a pílula avisa, e Sair fecha a ferramenta', async () => {
    await naMesa(visao({ papel: 'mestre' }));
    await screen.findByTestId('palco');
    fireEvent.keyDown(window, { key: 'b' });
    expect(await screen.findByText('Desenhando Breu')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Sair' }));
    await waitFor(() => {
      expect(screen.queryByRole('complementary', { name: 'Breu' })).toBeNull();
    });
    expect(screen.queryByText('Desenhando Breu')).toBeNull();
  });

  it('Ctrl+K: busca sem acento, ↑/↓ escolhem e Enter executa', async () => {
    await naMesa(visao({ papel: 'mestre' }));
    await screen.findByTestId('palco');
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const paleta = await screen.findByRole('dialog', { name: 'Comandos' });
    const busca = within(paleta).getByRole('combobox', { name: 'Buscar comando' });
    expect(document.activeElement).toBe(busca);

    fireEvent.change(busca, { target: { value: 'nevoa' } });
    const opcoes = within(paleta).getAllByRole('option');
    expect(opcoes.map((o) => o.textContent)).toEqual(['NévoaN']);
    fireEvent.keyDown(busca, { key: 'Enter' });
    expect(screen.queryByRole('dialog', { name: 'Comandos' })).toBeNull();
    expect(await screen.findByRole('complementary', { name: 'Névoa' })).toBeDefined();

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    const outra = within(await screen.findByRole('dialog', { name: 'Comandos' }));
    const campo = outra.getByRole('combobox');
    expect(outra.getAllByRole('option')[0]?.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(campo, { key: 'ArrowDown' });
    expect(outra.getAllByRole('option')[1]?.getAttribute('aria-selected')).toBe('true');
    expect(campo.getAttribute('aria-activedescendant')).toBe(outra.getAllByRole('option')[1]?.id);
    fireEvent.keyDown(campo, { key: 'ArrowUp' });
    fireEvent.keyDown(campo, { key: 'ArrowUp' });
    // Sobe do primeiro e dá a volta para o último.
    expect(outra.getAllByRole('option').at(-1)?.getAttribute('aria-selected')).toBe('true');
  });

  it('pela paleta: centralizar num token, enquadrar o mapa e iniciar o combate', async () => {
    await naMesa(visao({ papel: 'mestre', tokens: [token({ x: 300, y: 250 })] }));
    await screen.findByTestId('palco');
    const executar = async (texto: string, opcao: string) => {
      fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
      const paleta = within(await screen.findByRole('dialog', { name: 'Comandos' }));
      fireEvent.change(paleta.getByRole('combobox'), { target: { value: texto } });
      fireEvent.click(paleta.getByRole('option', { name: opcao }));
    };

    await executar('davi', 'Davi');
    await waitFor(() => {
      expect(palco().pontoFocado).toMatchObject({ x: 300, y: 250 });
    });

    const antes = palco().enquadrarSeq ?? 0;
    await executar('enquadrar', 'Enquadrar mapa');
    await waitFor(() => {
      expect(palco().enquadrarSeq).toBe(antes + 1);
    });

    await executar('combate', 'Iniciar combate');
    expect(await screen.findByRole('dialog', { name: 'Iniciar combate' })).toBeDefined();
  });

  it('?: o guia de atalhos, com as teclas do papel de quem abriu', async () => {
    await naMesa(visao({ papel: 'jogador' }));
    await screen.findByTestId('palco');
    fireEvent.keyDown(window, { key: '?' });
    const guia = await screen.findByRole('dialog', { name: 'Atalhos do teclado' });
    expect(within(guia).getByRole('region', { name: 'Navegação' })).toBeDefined();
    expect(within(guia).getByRole('region', { name: 'Ferramentas' })).toBeDefined();
    expect(within(guia).getByRole('region', { name: 'Geral' })).toBeDefined();
    expect(within(guia).queryByRole('region', { name: 'Mestre' })).toBeNull();
    // Mover o mapa: uma linha só, com as duas formas separadas por "ou".
    const navegacao = within(guia).getByRole('region', { name: 'Navegação' });
    const mover = within(navegacao).getByText('Mover o mapa').closest('.guia-atalho');
    expect(mover?.textContent).toBe('Mover o mapaEspaço+arrastarouBotão direito+arrastar');
    fireEvent.click(within(guia).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog', { name: 'Atalhos do teclado' })).toBeNull();

    // O botão de teclado da barra abre o mesmo guia.
    fireEvent.click(screen.getByRole('button', { name: 'Atalhos do teclado' }));
    expect(await screen.findByRole('dialog', { name: 'Atalhos do teclado' })).toBeDefined();
  });

  it('? dentro de um campo de texto não abre o guia', async () => {
    await naMesa(visao({ papel: 'jogador' }));
    await screen.findByTestId('palco');
    const campo = document.createElement('input');
    document.body.append(campo);
    fireEvent.keyDown(campo, { key: '?' });
    expect(screen.queryByRole('dialog', { name: 'Atalhos do teclado' })).toBeNull();
    campo.remove();
  });
});

describe('gaveta sobre a mesa, seguir a vez e Modo Foco (issue 246)', () => {
  const NOTAS = {
    regras: [],
    ameacas: [
      {
        id: 'amc_z',
        titulo: 'Zumbi',
        texto: 'Arrasta a perna.',
        ficha: {
          fisico: 'd8',
          mente: 'd4',
          emocao: 'd6',
          acrobacia: 'd4',
          luta: 'd6',
          pontaria: 'd4',
          pvMax: 8,
        },
      },
    ],
    relogios: [{ id: 'rel_1', titulo: 'Ritual', segmentos: 4, preenchidos: 1 }],
    segredos: [],
  };

  beforeEach(() => {
    localStorage.clear();
  });

  it('C e o botão do topo abrem a ficha do jogador num modal, sem sair da mesa; Esc fecha', async () => {
    const davi = personagem();
    await naMesa(visao({ papel: 'jogador', tokens: [token({ personagemId: davi.id })] }), {
      'GET /api/campanhas/cmp_1': json(200, {
        campanha: detalhe({ meuPersonagem: { id: davi.id, nome: davi.ficha.nome } }),
      }),
      'GET /api/personagens/chr_davi': json(200, { personagem: davi }),
    });
    await screen.findByTestId('palco');
    await screen.findByRole('button', { name: /^Ficha de/ });
    const conexao = socket();

    fireEvent.keyDown(window, { key: 'c' });
    const modal = await screen.findByRole('dialog', { name: `Ficha · ${davi.ficha.nome}` });
    expect(modal).toBeDefined();
    // Não é mais a gaveta lateral.
    expect(screen.queryByRole('complementary', { name: /^Ficha · / })).toBeNull();
    // A mesa segue de pé, com a mesma conexão.
    expect(screen.getByTestId('palco')).toBeDefined();
    expect(socket()).toBe(conexao);

    fireEvent.keyDown(modal, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: /^Ficha · / })).toBeNull();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Ficha de/ }));
    expect(await screen.findByRole('dialog', { name: /^Ficha · / })).toBeDefined();
  });

  it('duplo clique: o jogador abre a ficha do próprio token num modal, não a dos outros', async () => {
    const davi = personagem();
    const meu = token({ personagemId: davi.id });
    const outro = token({ id: 'tok_2', nome: 'Bia', personagemId: 'chr_bia', donoId: 'usr_bia' });
    await naMesa(visao({ papel: 'jogador', tokens: [meu, outro] }), {
      'GET /api/campanhas/cmp_1': json(200, {
        campanha: detalhe({ meuPersonagem: { id: davi.id, nome: davi.ficha.nome } }),
      }),
      'GET /api/personagens/chr_davi': json(200, { personagem: davi }),
    });
    await screen.findByTestId('palco');
    act(() => {
      palco().aoAbrirToken?.(outro);
    });
    expect(screen.queryByRole('dialog', { name: /^Ficha/ })).toBeNull();
    act(() => {
      palco().aoAbrirToken?.(meu);
    });
    expect(await screen.findByRole('dialog', { name: `Ficha · ${davi.ficha.nome}` })).toBeDefined();
    expect(screen.queryByRole('complementary', { name: /^Ficha/ })).toBeNull();
  });

  it('duplo clique: o mestre abre a ficha de qualquer investigador num modal', async () => {
    const davi = personagem();
    const tokenDoDavi = token({ nome: 'Davi', personagemId: davi.id, donoId: 'usr_bia' });
    await naMesa(visao({ papel: 'mestre', tokens: [tokenDoDavi] }), {
      'GET /api/personagens/chr_davi': json(200, { personagem: davi }),
    });
    await screen.findByTestId('palco');
    act(() => {
      palco().aoAbrirToken?.(tokenDoDavi);
    });
    expect(await screen.findByRole('dialog', { name: /^Ficha · Davi/ })).toBeDefined();
    expect(screen.queryByRole('complementary', { name: /^Ficha/ })).toBeNull();
  });

  it('E abre o mini-Escudo do mestre: ameaça na mesma gaveta e relógio que avança', async () => {
    const chamadas = await naMesa(visao({ papel: 'mestre' }), {
      'GET /api/campanhas/cmp_1/escudo/notas': json(200, { notas: NOTAS }),
      'PUT /api/campanhas/cmp_1/escudo/notas': json(200, { notas: NOTAS }),
    });
    await screen.findByTestId('palco');
    fireEvent.keyDown(window, { key: 'e' });
    const escudo = await screen.findByRole('complementary', { name: 'Escudo' });
    // O E não abre mais as Passagens: elas foram para o R.
    expect(screen.queryByRole('complementary', { name: 'Passagens' })).toBeNull();

    fireEvent.click(await within(escudo).findByRole('button', { name: 'Avançar Ritual' }));
    await waitFor(() => {
      const put = chamadas.find((c) => c.metodo === 'PUT');
      expect(put?.corpo).toMatchObject({
        relogios: [{ id: 'rel_1', preenchidos: 2 }],
        ameacas: [{ id: 'amc_z' }],
      });
    });

    // A ameaça abre ali mesmo, em acordeão; a ficha rápida vem pelo "Ficha completa".
    fireEvent.click(within(escudo).getByRole('button', { name: 'Zumbi' }));
    expect(within(escudo).getByText('PV 8/8')).toBeDefined();
    fireEvent.click(within(escudo).getByRole('button', { name: 'Ficha completa' }));
    const ameaca = await screen.findByRole('complementary', { name: 'Zumbi' });
    expect(within(ameaca).getByText('PV 8')).toBeDefined();
    fireEvent.click(within(ameaca).getByRole('button', { name: 'Voltar ao Escudo' }));
    expect(await screen.findByRole('complementary', { name: 'Escudo' })).toBeDefined();

    fireEvent.keyDown(window, { key: 'e' });
    await waitFor(() => {
      expect(screen.queryByRole('complementary', { name: 'Escudo' })).toBeNull();
    });
    fireEvent.keyDown(window, { key: 'r' });
    expect(await screen.findByRole('complementary', { name: /^Passagens/ })).toBeDefined();
  });

  it('duplo clique num NPC com o nome de uma ameaça abre a ficha rápida dela (mestre)', async () => {
    const npc = token({ id: 'tok_z', nome: 'Zumbi', personagemId: null, donoId: null });
    await naMesa(visao({ papel: 'mestre', tokens: [npc] }), {
      'GET /api/campanhas/cmp_1/escudo/notas': json(200, { notas: NOTAS }),
    });
    await screen.findByTestId('palco');
    // As ameaças chegam do Escudo depois da mesa.
    await waitFor(() => {
      act(() => {
        palco().aoAbrirToken?.(npc);
      });
      expect(screen.getByRole('complementary', { name: 'Zumbi' })).toBeDefined();
    });
  });

  it('seguir a vez vem ligado e o botão desliga (e lembra neste navegador)', async () => {
    await naMesa(visao({ papel: 'jogador' }));
    await screen.findByTestId('palco');
    expect(palco().seguirAVez).toBe(true);
    act(() => {
      palco().aoAlternarSeguirAVez?.();
    });
    await waitFor(() => {
      expect(palco().seguirAVez).toBe(false);
    });
    expect(localStorage.getItem('membrana:mesa-seguir-a-vez')).toBe('nao');
  });

  it('H liga o Modo Foco (some o topo, os painéis e a barra) e o botão flutuante restaura', async () => {
    const { container } = { container: document.body };
    await naMesa(visao({ papel: 'mestre' }));
    await screen.findByTestId('palco');
    const raiz = container.querySelector('.mesa');
    expect(raiz?.classList.contains('foco')).toBe(false);

    fireEvent.keyDown(window, { key: 'h' });
    expect(raiz?.classList.contains('foco')).toBe(true);
    const sair = screen.getByRole('button', { name: 'Sair do Modo Foco' });
    fireEvent.click(sair);
    expect(raiz?.classList.contains('foco')).toBe(false);

    // Também pelo menu "Visão ▾" do topo.
    fireEvent.click(screen.getByRole('button', { name: 'Visão: Mestre' }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: /Modo Foco/ }));
    expect(raiz?.classList.contains('foco')).toBe(true);
    fireEvent.keyDown(window, { key: 'h' });
    expect(raiz?.classList.contains('foco')).toBe(false);
  });

  it('as teclas não valem dentro de um campo de texto', async () => {
    await naMesa(visao({ papel: 'mestre' }));
    await screen.findByTestId('palco');
    const campo = document.createElement('input');
    document.body.append(campo);
    fireEvent.keyDown(campo, { key: 'h' });
    fireEvent.keyDown(campo, { key: 'e' });
    expect(document.querySelector('.mesa.foco')).toBeNull();
    expect(screen.queryByRole('complementary', { name: 'Escudo' })).toBeNull();
    campo.remove();
  });
});

describe('topo enxuto e combate na aba Ordem (issue 246)', () => {
  const ZUMBI = {
    id: 'p_zumbi',
    tipo: 'npc' as const,
    nome: 'Zumbi',
    tokenId: null,
    donoId: null,
    personagemId: null,
    iniciativa: 12,
    oculto: false,
    incapacitado: false,
    condicoes: [],
    pv: 10,
    pvMax: 10,
  };
  const combate = { ativo: true, rodada: 3, turnoIndex: 0, participantes: [ZUMBI] };

  it('o topo só mostra a pílula do combate; clicar nela traz a aba Ordem, com os controles', async () => {
    await naMesa(visao({ papel: 'mestre', combate }));
    const esquerda = await screen.findByRole('complementary', { name: 'Grupo e ordem' });
    fireEvent.click(within(esquerda).getByRole('tab', { name: 'Fichas' }));
    const topo = screen.getByRole('banner');
    expect(within(topo).queryByRole('button', { name: /Próximo turno/ })).toBeNull();
    expect(within(topo).queryByRole('button', { name: 'Encerrar combate' })).toBeNull();
    expect(within(topo).queryByLabelText('Automação do combate')).toBeNull();
    expect(within(topo).queryByRole('button', { name: 'Modo Foco' })).toBeNull();

    const pilula = within(topo).getByRole('button', { name: /^Combate · Rodada 3/ });
    expect(pilula.textContent).toBe('Combate · Rodada 3 · Zumbi');
    fireEvent.click(pilula);
    expect(within(esquerda).getByRole('tab', { name: 'Ordem' }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(within(esquerda).getByLabelText('Automação do combate')).toBeDefined();
  });

  it('"Encerrar combate" no rodapé da Ordem pede confirmação e encerra', async () => {
    await naMesa(visao({ papel: 'mestre', combate }));
    const esquerda = await screen.findByRole('complementary', { name: 'Grupo e ordem' });
    fireEvent.click(within(esquerda).getByRole('button', { name: 'Encerrar combate' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Encerrar combate' });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Encerrar combate' }));
    await waitFor(() => {
      expect(socket().comandos).toContainEqual({ type: 'combat.end' });
    });
  });

  it('o dano novo vira um aviso com "Desfazer" (sem botão fixo na Ordem)', async () => {
    await naMesa(visao({ papel: 'mestre', combate }));
    await screen.findByRole('complementary', { name: 'Grupo e ordem' });
    expect(screen.queryByRole('button', { name: /Desfazer ajuste/ })).toBeNull();
    socket().receber({
      type: 'combat.updated',
      combate: {
        ...combate,
        participantes: [{ ...ZUMBI, pv: 7 }],
        ajustes: [
          {
            id: 'aju_1',
            participanteId: 'p_zumbi',
            campo: 'pv',
            aplicado: -3,
            antes: { pv: 10, pd: 0, incapacitado: false, condicoes: [] },
          },
        ],
      },
      seq: 2,
    });
    expect(await screen.findByText('Zumbi: −3 PV')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    await waitFor(() => {
      expect(socket().comandos).toContainEqual({ type: 'combat.undoDamage', registroId: 'aju_1' });
    });
  });
});

describe('treino de mestre (tutorial)', () => {
  it('no caso de treino, a primeira vez abre a apresentação da mesa', async () => {
    await naMesa(visao({ papel: 'mestre' }), {
      'GET /api/campanhas/cmp_1': json(200, { campanha: detalhe({ treino: 'mestre' }) }),
    });
    expect(await screen.findByRole('dialog', { name: 'Bem-vindo à mesa' })).toBeDefined();
  });

  it('a missão da vez aponta o botão Escudo e passa para a próxima quando ele abre', async () => {
    localStorage.setItem(CHAVE_DA_APRESENTACAO, '1');
    await naMesa(visao({ papel: 'mestre' }), {
      'GET /api/campanhas/cmp_1': json(200, { campanha: detalhe({ treino: 'mestre' }) }),
    });
    await screen.findByRole('region', { name: 'Treino de mestre' });
    const dica = screen.getByRole('region', { name: 'Dica do treino' });
    await waitFor(() => {
      expect(within(dica).getByText(/Clique em Escudo, no topo/)).toBeDefined();
    });
    expect(document.querySelector('.tut-anel')).not.toBeNull();
    fireEvent.keyDown(window, { key: 'e' });
    await waitFor(() => {
      const nova = screen.getByRole('region', { name: 'Dica do treino' });
      expect(within(nova).getByText('Narre a abertura')).toBeDefined();
    });
  });

  it('num caso de verdade, não há painel de treino', async () => {
    await naMesa(visao({ papel: 'mestre' }));
    await screen.findByTestId('palco');
    expect(screen.queryByRole('region', { name: 'Treino de mestre' })).toBeNull();
  });
});

describe('treino de jogador (tutorial)', () => {
  const noTreino = {
    'GET /api/campanhas/cmp_1': json(200, {
      campanha: detalhe({
        treino: 'jogador',
        meuPersonagem: { id: 'chr_davi', nome: 'Rita Paiva' },
      }),
    }),
    'GET /api/personagens/chr_davi': json(200, { personagem: personagem() }),
  };

  it('quem joga vê a apresentação do jogador na primeira vez', async () => {
    await naMesa(visao(), noTreino);
    expect(await screen.findByRole('dialog', { name: 'Bem-vindo à mesa' })).toBeDefined();
    expect(screen.getByText(/Você joga com a Rita Paiva/)).toBeDefined();
  });

  it('a primeira missão aponta a ficha e passa para a próxima quando ela abre', async () => {
    localStorage.setItem(`${CHAVE_DA_APRESENTACAO}:jogador`, '1');
    await naMesa(visao(), noTreino);
    await screen.findByRole('region', { name: 'Treino de jogador' });
    await waitFor(() => {
      const dica = screen.getByRole('region', { name: 'Dica do treino' });
      expect(within(dica).getByText(/Toque em Ficha de Rita, no topo/)).toBeDefined();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Ficha de Rita' }));
    await waitFor(() => {
      const dica = screen.getByRole('region', { name: 'Dica do treino' });
      expect(within(dica).getByText('Diga o que a Rita faz')).toBeDefined();
    });
  });
});
