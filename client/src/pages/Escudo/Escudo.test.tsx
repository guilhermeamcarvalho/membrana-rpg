import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fichaDoDavi, modeloPadraoDoEscudo, type EventoDaMesa } from '@membrana/shared';

const ouvintes: ((evento: EventoDaMesa) => void)[] = [];
const socketMock = {
  on: vi.fn((evento: string, cb: (dado: EventoDaMesa) => void) => {
    if (evento === 'evt') ouvintes.push(cb);
  }),
  disconnect: vi.fn(),
};

vi.mock('socket.io-client', () => ({
  io: () => socketMock,
}));

const pedirMock = vi.fn();
vi.mock('../../auth/api.ts', async () => {
  const atual = await vi.importActual<typeof import('../../auth/api.ts')>('../../auth/api.ts');
  return {
    ...atual,
    pedir: (...args: unknown[]) => pedirMock(...args) as Promise<unknown>,
  };
});

import { ToastProvider } from '../../ui/index.ts';
import { Escudo } from './index.tsx';

function dadosIniciais() {
  return {
    campanha: { id: 'cmp_1', nome: 'Caso da Rádio' },
    mapa: {
      id: 'map_1',
      nome: 'Estúdio',
      imagem: 'mapa:radio',
      largura: 1000,
      altura: 800,
      grade: { celula: 50, deslocamentoX: 0, deslocamentoY: 0 },
    },
    salas: [{ id: 'rom_1', nome: 'Cabine', area: [], notasMestre: 'Porta trancada.' }],
    pois: [],
    passagens: [],
    pistas: [],
    inventario: [],
    personagens: [{ id: 'chr_1', donoId: 'usr_1', nome: 'Davi', perfil: 'investigador' }],
  };
}

/** Os cards abrem fechados; a maioria dos testes mexe no conteúdo, então abre todos. */
async function abrirEscudo({ abrirCards = true }: { abrirCards?: boolean } = {}) {
  const tela = renderizarEscudo();
  if (abrirCards) {
    await screen.findByRole('button', { name: 'Mover Grupo' });
    for (const toggle of document.querySelectorAll<HTMLElement>(
      '.escudo-cabeca [aria-expanded="false"]',
    )) {
      fireEvent.click(toggle);
    }
  }
  return tela;
}

function renderizarEscudo(endereco = '/campanhas/cmp_1/escudo') {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[endereco]}>
        <Routes>
          <Route path="/campanhas/:id/escudo" element={<Escudo />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

describe('Escudo do mestre', () => {
  beforeEach(() => {
    ouvintes.length = 0;
    pedirMock.mockReset();
    socketMock.on.mockClear();
    socketMock.disconnect.mockClear();
    pedirMock.mockResolvedValue(dadosIniciais());
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  const trilhas = () => [...document.querySelectorAll<HTMLElement>('.escudo-trilha')];
  const naTrilha = (i: number, nome: string) =>
    within(trilhas()[i] ?? document.body).queryByRole('button', { name: `Mover ${nome}` });

  it('muda os cards de lugar pelas setas da alça, mantém o card fechado e restaura', async () => {
    await abrirEscudo();
    const alcaGrupo = await screen.findByRole('button', { name: 'Mover Grupo' });
    expect(naTrilha(0, 'Grupo')).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Restaurar arrumação' })).toBeNull();

    alcaGrupo.focus();
    fireEvent.keyDown(alcaGrupo, { key: 'ArrowRight' });
    expect(naTrilha(1, 'Grupo')).not.toBeNull();
    expect(screen.getByText('Grupo: coluna 2, posição 1.')).toBeDefined();
    // Mudou de coluna: a alça continua com o foco, para seguir nas setas.
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Mover Grupo');
    fireEvent.keyDown(document.activeElement ?? alcaGrupo, { key: 'ArrowUp' });
    expect(screen.getByText('Grupo já está no limite.')).toBeDefined();

    // Fechado, o card continua fechado depois de mudar de lugar.
    const salas = screen.getByRole('button', { name: /^Salas \(1\)/ });
    fireEvent.click(salas);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Mover Salas' }), { key: 'ArrowDown' });
    expect(screen.getByRole('button', { name: /^Salas \(1\)/ }).getAttribute('aria-expanded')).toBe(
      'false',
    );
    expect(window.localStorage.getItem('membrana:escudo-arrumacao:cmp_1')).toContain(
      'escudo-grupo',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Restaurar arrumação' }));
    expect(naTrilha(0, 'Grupo')).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Restaurar arrumação' })).toBeNull();
  });

  it('arrasta um card para cima de outro, em outra coluna, com a marca de onde ele cai', async () => {
    await abrirEscudo();
    const alcaRegras = await screen.findByRole('button', { name: 'Mover Regras na mão' });
    expect(naTrilha(2, 'Regras na mão')).not.toBeNull();
    fireEvent.dragStart(alcaRegras);
    const grupo = screen.getByRole('button', { name: 'Mover Grupo' }).closest('section');
    if (!grupo) throw new Error('sem o card do grupo');
    fireEvent.dragOver(grupo, { clientY: 0 });
    expect(document.querySelector('.escudo-marca')).not.toBeNull();
    fireEvent.drop(grupo);
    expect(document.querySelector('.escudo-marca')).toBeNull();
    const primeiraColuna = within(trilhas()[0] ?? document.body).getAllByRole('button', {
      name: /^Mover /,
    });
    expect(primeiraColuna[0]?.getAttribute('aria-label')).toBe('Mover Regras na mão');

    // Arrastar e desistir (soltar fora): nada muda e a marca some.
    fireEvent.dragStart(screen.getByRole('button', { name: 'Mover Salas' }));
    fireEvent.dragOver(trilhas()[1] ?? document.body);
    expect(document.querySelector('.escudo-marca')).not.toBeNull();
    fireEvent.dragEnd(screen.getByRole('button', { name: 'Mover Salas' }));
    expect(document.querySelector('.escudo-marca')).toBeNull();
    expect(naTrilha(0, 'Salas')).not.toBeNull();

    // No fim de outra coluna (a área vazia embaixo dos cards).
    fireEvent.dragStart(screen.getByRole('button', { name: 'Mover Salas' }));
    fireEvent.dragOver(trilhas()[1] ?? document.body);
    fireEvent.drop(trilhas()[1] ?? document.body);
    const segunda = within(trilhas()[1] ?? document.body).getAllByRole('button', {
      name: /^Mover /,
    });
    expect(segunda.at(-1)?.getAttribute('aria-label')).toBe('Mover Salas');
  });

  it('recolhe e expande seções como dropdown e cria pista via modal com mini-mapa', async () => {
    await abrirEscudo({ abrirCards: false });
    const toggleSalas = await screen.findByRole('button', { name: /Salas \(1\)/i });
    // Ao abrir o escudo, todas as seções vêm fechadas (Itens também).
    expect(screen.queryByText('Cabine')).toBeNull();
    for (const secao of [
      /^Grupo/,
      /^Salas/,
      /^Pistas/,
      /^Pontos de interesse/,
      /^Ameaças e NPCs/,
      /^Itens$/,
    ]) {
      expect(screen.getByRole('button', { name: secao }).getAttribute('aria-expanded')).toBe(
        'false',
      );
    }

    // Expande e recolhe o dropdown de Salas.
    fireEvent.click(toggleSalas);
    expect(toggleSalas.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('Cabine')).toBeDefined();
    fireEvent.click(toggleSalas);
    expect(screen.queryByText('Cabine')).toBeNull();
    fireEvent.click(toggleSalas);
    fireEvent.click(screen.getByRole('button', { name: /^Pistas/ }));

    // Abre o modal de Nova pista e cria uma pista escolhendo posição no mini-mapa.
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar pista' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nova pista' });
    fireEvent.change(within(dialog).getByLabelText('Título da nova pista'), {
      target: { value: 'Carta rasgada' },
    });
    const minimapa = within(dialog).getByRole('button', { name: /Posição da pista no mapa/i });
    vi.spyOn(minimapa, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 200,
      height: 160,
      right: 200,
      bottom: 160,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    fireEvent.click(minimapa, { clientX: 50, clientY: 40 });

    pedirMock.mockResolvedValueOnce({
      mapa: dadosIniciais().mapa,
      salas: dadosIniciais().salas,
      pois: [],
      passagens: [],
      pistas: [
        {
          id: 'pst_1',
          titulo: 'Carta rasgada',
          texto: '',
          notaMestre: '',
          x: 250,
          y: 200,
          visivel: false,
          descoberta: false,
        },
      ],
      inventario: [],
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Criar pista' }));

    await waitFor(() => {
      expect(pedirMock).toHaveBeenCalledWith(
        '/api/campanhas/cmp_1/escudo/comandos',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({
            type: 'clue.create',
            titulo: 'Carta rasgada',
            texto: '',
            notaMestre: '',
            x: 250,
            y: 200,
            visivel: false,
          }),
        }),
      );
    });
    expect(await screen.findByText('Carta rasgada')).toBeDefined();
  });

  it('pistas do caso: cria sem lugar no mapa, põe no mapa, guarda de volta e sincroniza', async () => {
    const mapaPista = {
      id: 'pst_mapa',
      titulo: 'Bilhete',
      texto: '3h33',
      notaMestre: '',
      x: 100,
      y: 100,
      visivel: false,
      descoberta: false,
    };
    pedirMock.mockResolvedValue({ ...dadosIniciais(), pistas: [mapaPista], pistasDoCaso: [] });
    await abrirEscudo();
    await screen.findByRole('button', { name: /^Pistas \(1\)/ });
    expect(screen.getByText('Pistas do caso (0)')).toBeDefined();

    // Cria só no caso: sem posição, sem tamanho nem visibilidade.
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar pista' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nova pista' });
    fireEvent.change(within(dialog).getByLabelText('Título da nova pista'), {
      target: { value: 'Carta anônima' },
    });
    fireEvent.click(within(dialog).getByLabelText('Só no caso, sem lugar no mapa'));
    expect(within(dialog).queryByRole('button', { name: /Posição da pista no mapa/i })).toBeNull();
    expect(within(dialog).queryByLabelText('Já colocar visível no mapa')).toBeNull();
    const doCaso = { id: 'pst_caso', titulo: 'Carta anônima', texto: '', notaMestre: '' };
    pedirMock.mockResolvedValueOnce({
      ...dadosIniciais(),
      pistas: [mapaPista],
      pistasDoCaso: [doCaso],
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Criar pista' }));
    await waitFor(() => {
      expect(pedirMock).toHaveBeenCalledWith(
        '/api/campanhas/cmp_1/escudo/comandos',
        expect.objectContaining({
          body: JSON.stringify({
            type: 'clue.create',
            titulo: 'Carta anônima',
            texto: '',
            notaMestre: '',
          }),
        }),
      );
    });
    expect(await screen.findByText('Pistas do caso (1)')).toBeDefined();
    expect(screen.getByRole('button', { name: /^Pistas \(2\)/ })).toBeDefined();
    expect(screen.getByText('No caso')).toBeDefined();

    // Pôr no mapa: vai para o centro do mapa aberto.
    pedirMock.mockResolvedValueOnce({ ...dadosIniciais(), pistas: [mapaPista], pistasDoCaso: [] });
    fireEvent.click(screen.getByRole('button', { name: 'Pôr pista Carta anônima no mapa' }));
    await waitFor(() => {
      expect(pedirMock).toHaveBeenCalledWith(
        '/api/campanhas/cmp_1/escudo/comandos',
        expect.objectContaining({
          body: JSON.stringify({ type: 'clue.update', pistaId: 'pst_caso', x: 500, y: 400 }),
        }),
      );
    });

    // Guardar no caso, a partir de uma pista do mapa.
    pedirMock.mockResolvedValueOnce({ ...dadosIniciais(), pistas: [], pistasDoCaso: [] });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar pista Bilhete no caso' }));
    await waitFor(() => {
      expect(pedirMock).toHaveBeenCalledWith(
        '/api/campanhas/cmp_1/escudo/comandos',
        expect.objectContaining({
          body: JSON.stringify({ type: 'clue.store', pistaId: 'pst_mapa' }),
        }),
      );
    });
    await screen.findByText('Pistas do caso (0)');

    // Pela mesa ao vivo: chega, muda e sai.
    const emitir = ouvintes[0];
    act(() => {
      emitir?.({
        type: 'clue.caseChanged',
        seq: 7,
        pistaId: 'pst_vivo',
        pista: { ...doCaso, id: 'pst_vivo', titulo: 'Foto' },
      });
    });
    expect(await screen.findByText('Foto')).toBeDefined();
    act(() => {
      emitir?.({
        type: 'clue.caseChanged',
        seq: 8,
        pistaId: 'pst_vivo',
        pista: { ...doCaso, id: 'pst_vivo', titulo: 'Foto rasgada' },
      });
    });
    expect(await screen.findByText('Foto rasgada')).toBeDefined();
    expect(screen.getByText('Pistas do caso (1)')).toBeDefined();
    act(() => {
      emitir?.({ type: 'clue.caseChanged', seq: 9, pistaId: 'pst_vivo', pista: null });
    });
    expect(await screen.findByText('Pistas do caso (0)')).toBeDefined();
  });

  it('sem mapa aberto, a pista nova só pode ficar no caso', async () => {
    pedirMock.mockResolvedValue({ ...dadosIniciais(), mapa: null });
    await abrirEscudo();
    fireEvent.click(await screen.findByRole('button', { name: 'Adicionar pista' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nova pista' });
    const soNoCaso = within(dialog).getByLabelText<HTMLInputElement>(
      'Só no caso, sem lugar no mapa',
    );
    expect(soNoCaso.checked).toBe(true);
    expect(soNoCaso.disabled).toBe(true);
    expect(within(dialog).getByText(/Sem mapa aberto/)).toBeDefined();
  });

  it('cartão da pista compacto: título no topo, um toggle de visibilidade, só quem tem e "+ Enviar"', async () => {
    const pista = {
      id: 'pst_1',
      titulo: 'Recibo do hotel Estrela do Norte',
      texto: '',
      imagem: 'pista:carta',
      notaMestre: '',
      x: 100,
      y: 100,
      visivel: false,
      descoberta: false,
    };
    const carga = {
      ...dadosIniciais(),
      personagens: [
        { id: 'chr_1', donoId: 'usr_1', nome: 'Davi', perfil: 'investigador' },
        { id: 'chr_2', donoId: 'usr_2', nome: 'Lia', perfil: 'executor' },
      ],
      pistas: [pista],
      inventario: [
        {
          pistaId: 'pst_1',
          personagemId: 'chr_1',
          apresentada: false,
          em: '2026-01-01T00:00:00.000Z',
          titulo: pista.titulo,
          texto: '',
          imagem: 'pista:carta',
        },
      ],
    };
    pedirMock.mockResolvedValue(carga);
    await abrirEscudo();
    const titulo = await screen.findByText('Recibo do hotel Estrela do Norte');
    expect(titulo.className).toContain('pista-cartao-titulo');
    const cartao = titulo.closest('.pista-cartao');
    if (!(cartao instanceof HTMLElement)) throw new Error('sem cartão');

    // Um só controle de visibilidade, sem a caixa repetida.
    expect(within(cartao).queryByRole('checkbox')).toBeNull();
    const toggle = within(cartao).getByRole('button', {
      name: 'Oculta no mapa para os jogadores: Recibo do hotel Estrela do Norte',
    });
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    pedirMock.mockResolvedValueOnce({ ...carga, pistas: [{ ...pista, visivel: true }] });
    fireEvent.click(toggle);
    await waitFor(() => {
      expect(pedirMock).toHaveBeenCalledWith(
        '/api/campanhas/cmp_1/escudo/comandos',
        expect.objectContaining({
          body: JSON.stringify({ type: 'clue.update', pistaId: 'pst_1', visivel: true }),
        }),
      );
    });

    // A miniatura é a própria imagem clicável.
    const imagem = within(cartao).getByRole('button', {
      name: 'Ampliar imagem da pista Recibo do hotel Estrela do Norte',
    });
    expect(imagem.className).toContain('miniatura');

    // Só quem tem aparece; "+ Enviar" abre a lista de quem ainda não tem.
    expect(await within(cartao).findByText('Davi · guardada')).toBeDefined();
    expect(within(cartao).queryByText('Lia')).toBeNull();
    const maisEnviar = within(cartao).getByRole('button', {
      name: 'Enviar pista Recibo do hotel Estrela do Norte',
    });
    fireEvent.click(maisEnviar);
    expect(maisEnviar.getAttribute('aria-expanded')).toBe('true');
    expect(
      within(cartao).queryByRole('button', {
        name: 'Enviar pista Recibo do hotel Estrela do Norte para Davi',
      }),
    ).toBeNull();
    pedirMock.mockResolvedValueOnce(carga);
    fireEvent.click(
      within(cartao).getByRole('button', {
        name: 'Enviar pista Recibo do hotel Estrela do Norte para Lia',
      }),
    );
    await waitFor(() => {
      expect(pedirMock).toHaveBeenCalledWith(
        '/api/campanhas/cmp_1/escudo/comandos',
        expect.objectContaining({
          body: JSON.stringify({ type: 'clue.send', pistaId: 'pst_1', personagemId: 'chr_2' }),
        }),
      );
    });

    // Editar e remover viram ícones com dica, no rodapé.
    const editar = within(cartao).getByRole('button', {
      name: 'Editar pista Recibo do hotel Estrela do Norte',
    });
    expect(editar.getAttribute('title')).toBe('Editar');
    expect(editar.closest('.pista-cartao-rodape')).not.toBeNull();
  });

  it('sincroniza em tempo real quando chegam eventos da mesa pelo socket', async () => {
    await abrirEscudo();
    await screen.findByRole('button', { name: /Pistas \(0\)/i });

    const emitir = ouvintes[0];
    expect(emitir).toBeDefined();
    act(() => {
      emitir?.({
        type: 'clue.changed',
        seq: 5,
        pistaId: 'pst_live',
        pista: {
          id: 'pst_live',
          titulo: 'Chave ao vivo',
          texto: 'Encontrada na mesa.',
          notaMestre: '',
          x: 10,
          y: 10,
          visivel: true,
          descoberta: true,
        },
      });
    });

    expect(await screen.findByText('Chave ao vivo')).toBeDefined();
    expect(screen.getByRole('button', { name: /Pistas \(1\)/i })).toBeDefined();
  });

  it('card de sala mostra contagem de POIs, cria sala via modal, edita e confirma remoção', async () => {
    const comPoi = {
      ...dadosIniciais(),
      pois: [
        {
          id: 'poi_1',
          salaId: 'rom_1',
          nome: 'Mesa de som',
          x: 50,
          y: 50,
          descricao: '',
          contextoMestre: '',
          informacoes: [],
        },
      ],
    };
    pedirMock.mockResolvedValue(comPoi);
    await abrirEscudo();

    expect(await screen.findByText('1 POI')).toBeDefined();

    // Editar abre o modal da sala: muda as notas e salva, e o modal fecha.
    fireEvent.click(screen.getByRole('button', { name: 'Editar Cabine' }));
    const modalSala = await screen.findByRole('dialog', { name: 'Editar sala · Cabine' });
    fireEvent.change(within(modalSala).getByLabelText('Notas secretas'), {
      target: { value: 'Chave atrás do painel.' },
    });
    pedirMock.mockResolvedValueOnce({
      ...comPoi,
      salas: [{ id: 'rom_1', nome: 'Cabine', area: [], notasMestre: 'Chave atrás do painel.' }],
    });
    fireEvent.click(within(modalSala).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Editar sala · Cabine' })).toBeNull();
    });
    expect(pedirMock).toHaveBeenCalledWith(
      '/api/campanhas/cmp_1/escudo/comandos',
      expect.objectContaining({
        body: JSON.stringify({
          type: 'room.update',
          salaId: 'rom_1',
          nome: 'Cabine',
          notasMestre: 'Chave atrás do painel.',
        }),
      }),
    );

    // Abre o modal de Nova sala e cria uma sala.
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar sala' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nova sala' });
    fireEvent.change(within(dialog).getByLabelText('Nome da nova sala'), {
      target: { value: 'Porão' },
    });
    pedirMock.mockResolvedValueOnce({
      ...comPoi,
      salas: [...comPoi.salas, { id: 'rom_2', nome: 'Porão', area: [], notasMestre: '' }],
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Adicionar sala no mapa' }));
    expect(await screen.findByText('Porão')).toBeDefined();

    // Ver sala no mapa abre o modal com a prévia do mapa e o link para a mesa.
    fireEvent.click(screen.getByRole('button', { name: 'Ver Cabine no mapa' }));
    const modalMapa = await screen.findByRole('dialog', { name: 'Sala no mapa · Cabine' });
    expect(
      within(modalMapa).getByRole('link', { name: 'Abrir na mesa' }).getAttribute('href'),
    ).toBe('/campanhas/cmp_1/mesa?sala=rom_1');
    fireEvent.click(within(modalMapa).getByRole('button', { name: 'Fechar' }));

    // Remover pede confirmação (Cancelar volta sem apagar).
    fireEvent.click(screen.getByRole('button', { name: 'Remover sala Cabine' }));
    const confirmacao = await screen.findByRole('dialog', { name: 'Remover a sala Cabine?' });
    fireEvent.click(
      within(confirmacao).getAllByRole('button', { name: 'Cancelar' })[0] as HTMLElement,
    );
    expect(screen.queryByRole('dialog', { name: 'Remover a sala Cabine?' })).toBeNull();
    expect(screen.getByText('Cabine')).toBeDefined();
  });

  it('avança relógio, marca segredo na sessão, vira escudo e restaura modelo (#92, #93)', async () => {
    await abrirEscudo();
    expect(await screen.findByText('A Membrana afina')).toBeDefined();
    expect(screen.getByText('0/6 segmentos')).toBeDefined();

    pedirMock.mockResolvedValue({ notas: {} });
    fireEvent.click(screen.getByRole('button', { name: 'Avançar A Membrana afina' }));
    expect(screen.getByText('1/6 segmentos')).toBeDefined();
    expect(await screen.findByText('Salvo')).toBeDefined();

    // Marca segredo como revelado na sessão 3.
    fireEvent.click(
      screen.getByRole('button', { name: 'Editar O transmissor nunca foi desligado' }),
    );
    const modalSegredo = await screen.findByRole('dialog', {
      name: 'Editar segredo · O transmissor nunca foi desligado',
    });
    fireEvent.change(within(modalSegredo).getByLabelText('Revelado na sessão'), {
      target: { value: '3' },
    });
    fireEvent.click(within(modalSegredo).getByRole('button', { name: 'Salvar' }));
    expect(screen.getByText('Revelado na sessão 3')).toBeDefined();

    // Virar o escudo oculta salas/segredos e deixa só Regras na mão.
    fireEvent.click(screen.getByRole('button', { name: 'Virar o escudo' }));
    expect(screen.queryByText('A Membrana afina')).toBeNull();
    expect(screen.getByText(/Escudo virado/)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Mais' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Desvirar escudo' }));
    expect(screen.getByText('A Membrana afina')).toBeDefined();

    // Restaurar modelo, no menu "Mais", volta relógio para 0/6.
    expect(screen.queryByRole('button', { name: 'Restaurar modelo' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mais' }));
    const mais = screen.getByRole('menu', { name: 'Mais ações do Escudo' });
    fireEvent.click(within(mais).getByRole('menuitem', { name: 'Restaurar modelo' }));
    expect(screen.queryByRole('menu', { name: 'Mais ações do Escudo' })).toBeNull();
    const restaurar = await screen.findByRole('dialog', { name: 'Restaurar o modelo do escudo?' });
    fireEvent.click(within(restaurar).getByRole('button', { name: 'Restaurar modelo' }));
    expect(await screen.findByText('0/6 segmentos')).toBeDefined();

    // Montar ficha completa abre modal no próprio Escudo.
    fireEvent.click(screen.getByRole('button', { name: 'Montar ficha completa' }));
    const modalFicha = await screen.findByRole('dialog', { name: 'Montar ficha completa' });
    expect(within(modalFicha).getByRole('button', { name: 'Criar personagem' })).toBeDefined();
    fireEvent.click(within(modalFicha).getByRole('button', { name: 'Fechar' }));
  });

  it('edita ponto, pista e ameaça em modais, sem abrir nada embaixo do cartão', async () => {
    const poi = {
      id: 'poi_mesa',
      salaId: null,
      numero: 1,
      nome: 'Mesa de som',
      x: 50,
      y: 50,
      descricao: '',
      contextoMestre: '',
      pericias: [],
      informacoes: [],
      desafio: null,
    };
    const pista = {
      id: 'pst_fita',
      titulo: 'Fita 33',
      texto: 'Gravada às 3h33.',
      notaMestre: '',
      x: 10,
      y: 10,
      visivel: false,
      descoberta: false,
    };
    pedirMock.mockResolvedValue({ ...dadosIniciais(), pois: [poi], pistas: [pista] });
    await abrirEscudo();

    // Ponto: o contexto digitado é salvo ao concluir, e o modal fecha.
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Mesa de som' }));
    const modalPoi = await screen.findByRole('dialog', { name: 'Editar ponto 1 · Mesa de som' });
    const contexto = within(modalPoi).getByLabelText('Contexto do mestre (secreto)');
    contexto.focus();
    fireEvent.change(contexto, { target: { value: 'O fader 3 está quebrado.' } });
    fireEvent.click(within(modalPoi).getByRole('button', { name: 'Concluir' }));
    await waitFor(() => {
      expect(pedirMock).toHaveBeenCalledWith(
        '/api/campanhas/cmp_1/escudo/comandos',
        expect.objectContaining({
          body: expect.stringContaining('"contextoMestre":"O fader 3 está quebrado."') as string,
        }),
      );
    });
    expect(screen.queryByRole('dialog', { name: 'Editar ponto 1 · Mesa de som' })).toBeNull();

    // Pista: a edição abre num modal.
    fireEvent.click(screen.getByRole('button', { name: 'Editar pista Fita 33' }));
    const modalPista = await screen.findByRole('dialog', { name: 'Editar pista · Fita 33' });
    expect(within(modalPista).getByLabelText('Texto para o jogador')).toBeDefined();
    fireEvent.click(within(modalPista).getByRole('button', { name: 'Concluir' }));
    expect(screen.queryByRole('dialog', { name: 'Editar pista · Fita 33' })).toBeNull();

    // Ameaça: rascunho no modal; Cancelar não muda nada, Salvar grava nas notas.
    fireEvent.click(screen.getByRole('button', { name: 'Editar Vulto na estática' }));
    let modalAmeaca = await screen.findByRole('dialog', { name: 'Editar Vulto na estática' });
    fireEvent.change(within(modalAmeaca).getByLabelText('Nome'), {
      target: { value: 'Vulto no corredor' },
    });
    fireEvent.click(within(modalAmeaca).getByRole('button', { name: 'Cancelar' }));
    expect(screen.getByText('Vulto na estática')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Editar Vulto na estática' }));
    modalAmeaca = await screen.findByRole('dialog', { name: 'Editar Vulto na estática' });
    fireEvent.change(within(modalAmeaca).getByLabelText('Nome'), {
      target: { value: 'Vulto no corredor' },
    });
    pedirMock.mockResolvedValueOnce({ notas: {} });
    fireEvent.click(within(modalAmeaca).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Vulto no corredor')).toBeDefined();
    expect(screen.queryByRole('dialog', { name: 'Editar Vulto na estática' })).toBeNull();
  });

  it('perícias e informações numa seção só: cada perícia com as informações embaixo e a pista falsa', async () => {
    const poi = {
      id: 'poi_gaveta',
      salaId: null,
      numero: 1,
      nome: 'Gaveta',
      x: 50,
      y: 50,
      descricao: '',
      contextoMestre: '',
      pericias: [{ periciaId: 'percepcao' }, { periciaId: 'pesquisa' }],
      informacoes: [
        {
          id: 'inf_1',
          periciaId: 'percepcao',
          nivel: 10,
          texto: 'Chave sob o tampo',
          descoberta: false,
        },
        {
          id: 'inf_2',
          periciaId: 'percepcao',
          nivel: 6,
          texto: 'Arranhões no cadeado',
          descoberta: true,
        },
      ],
      desafio: null,
    };
    pedirMock.mockResolvedValue({ ...dadosIniciais(), pois: [poi] });
    await abrirEscudo();
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Gaveta' }));
    const modal = await screen.findByRole('dialog', { name: 'Editar ponto 1 · Gaveta' });

    // Percepção agrupa as duas informações, da menor DT para a maior.
    const percepcao = within(modal).getByLabelText('Perícia Percepção');
    expect(within(percepcao).getByText(/2 informações/)).toBeDefined();
    const textos = within(percepcao)
      .getAllByRole('checkbox')
      .filter((c) => !c.getAttribute('aria-label'))
      .map((c) => c.closest('label')?.textContent ?? '');
    expect(textos[0]).toContain('Arranhões no cadeado');
    expect(textos[1]).toContain('Chave sob o tampo');
    // Percepção tem informação: não sai. Pesquisa não tem: é pista falsa e pode sair.
    expect(
      within(percepcao).queryByRole('button', { name: 'Remover perícia Percepção' }),
    ).toBeNull();
    const pesquisa = within(modal).getByLabelText('Perícia Pesquisa');
    expect(within(pesquisa).getByText(/pista falsa/)).toBeDefined();
    expect(
      within(pesquisa).getByRole('button', { name: 'Remover perícia Pesquisa' }),
    ).toBeDefined();

    // "+ Sem informação" oferece a perícia escolhida como pista falsa (desligado se já está).
    const semInfo = within(modal).getByRole('button', { name: '+ Sem informação' });
    expect(semInfo.hasAttribute('disabled')).toBe(true);
    fireEvent.change(within(modal).getByLabelText('Perícia da informação'), {
      target: { value: 'crime' },
    });
    fireEvent.click(semInfo);
    await waitFor(() => {
      expect(pedirMock).toHaveBeenCalledWith(
        '/api/campanhas/cmp_1/escudo/comandos',
        expect.objectContaining({
          body: JSON.stringify({
            type: 'poi.update',
            poiId: 'poi_gaveta',
            pericias: [
              { periciaId: 'percepcao' },
              { periciaId: 'pesquisa' },
              { periciaId: 'crime' },
            ],
          }),
        }),
      );
    });

    // "Teste oculto" esconde a perícia dos jogadores.
    fireEvent.click(within(percepcao).getByLabelText('Ocultar dos jogadores o teste de Percepção'));
    await waitFor(() => {
      expect(pedirMock).toHaveBeenCalledWith(
        '/api/campanhas/cmp_1/escudo/comandos',
        expect.objectContaining({
          body: JSON.stringify({
            type: 'poi.update',
            poiId: 'poi_gaveta',
            pericias: [{ periciaId: 'percepcao', oculta: true }, { periciaId: 'pesquisa' }],
          }),
        }),
      );
    });
  });

  it('esconde e revela um ponto de interesse dos jogadores', async () => {
    const poi = {
      id: 'poi_alcapao',
      salaId: null,
      numero: 1,
      nome: 'Alçapão',
      x: 50,
      y: 50,
      descricao: '',
      contextoMestre: '',
      pericias: [],
      informacoes: [],
      desafio: null,
    };
    pedirMock.mockResolvedValue({ ...dadosIniciais(), pois: [poi] });
    await abrirEscudo();

    const ocultar = await screen.findByRole('button', { name: 'Ocultar Alçapão' });
    pedirMock.mockResolvedValueOnce({ ...dadosIniciais(), pois: [{ ...poi, oculto: true }] });
    fireEvent.click(ocultar);
    await waitFor(() => {
      expect(pedirMock).toHaveBeenCalledWith(
        '/api/campanhas/cmp_1/escudo/comandos',
        expect.objectContaining({
          body: JSON.stringify({ type: 'poi.update', poiId: 'poi_alcapao', oculto: true }),
        }),
      );
    });
    expect(await screen.findByText('Oculto')).toBeDefined();

    pedirMock.mockResolvedValueOnce({ ...dadosIniciais(), pois: [poi] });
    fireEvent.click(screen.getByRole('button', { name: 'Revelar Alçapão' }));
    await waitFor(() => {
      expect(pedirMock).toHaveBeenCalledWith(
        '/api/campanhas/cmp_1/escudo/comandos',
        expect.objectContaining({
          body: JSON.stringify({ type: 'poi.update', poiId: 'poi_alcapao', oculto: false }),
        }),
      );
    });
  });

  it('mostra PV e PD do grupo só para ler e acompanha a ficha ao vivo (RF-61)', async () => {
    const davi = {
      id: 'chr_1',
      donoId: 'usr_1',
      nome: 'Davi',
      perfil: 'investigador',
      pv: 10,
      pvMax: 12,
      pd: 5,
      pdMax: 6,
    };
    const ficha = { ...fichaDoDavi(), nome: 'Davi', pv: 4, pvMax: 12, pd: 2, pdMax: 6 };
    pedirMock.mockImplementation((url: string) =>
      Promise.resolve(
        url === '/api/personagens/chr_1'
          ? { personagem: { id: 'chr_1', donoId: 'usr_1', ficha } }
          : { ...dadosIniciais(), grupo: [davi] },
      ),
    );
    await abrirEscudo();

    const item = await screen.findByRole('listitem', { name: 'Davi' });
    expect(within(item).getByText('10/12')).toBeDefined();
    expect(within(item).getByText('5/6')).toBeDefined();
    // Só leitura: nada de botão para mexer no PV ou no PD.
    expect(within(item).queryByRole('button')).toBeNull();

    act(() => {
      for (const ouvir of ouvintes) {
        ouvir({
          type: 'character.changed',
          seq: 2,
          campanhaId: 'cmp_1',
          personagemId: 'chr_1',
          removido: false,
        });
      }
    });
    await waitFor(() => {
      expect(
        within(screen.getByRole('listitem', { name: 'Davi' })).getByText('4/12'),
      ).toBeDefined();
    });
    expect(within(screen.getByRole('listitem', { name: 'Davi' })).getByText('2/6')).toBeDefined();

    // Saiu do caso: some do grupo.
    act(() => {
      for (const ouvir of ouvintes) {
        ouvir({
          type: 'character.changed',
          seq: 3,
          campanhaId: 'cmp_1',
          personagemId: 'chr_1',
          removido: true,
        });
      }
    });
    expect(screen.queryByRole('listitem', { name: 'Davi' })).toBeNull();
    expect(screen.getByText('Nenhum personagem no caso ainda.')).toBeDefined();
  });

  it('a prévia do livro acompanha o editor na hora e continua aberta depois de salvar (RF-63)', async () => {
    const poi = {
      id: 'poi_mesa',
      salaId: null,
      numero: 1,
      nome: 'Mesa de som',
      x: 50,
      y: 50,
      descricao: '',
      contextoMestre: '',
      pericias: [{ periciaId: 'percepcao' }],
      informacoes: [
        {
          id: 'inf_1',
          periciaId: 'percepcao',
          nivel: 8,
          texto: 'O fader 3 está solto.',
          descoberta: false,
        },
      ],
      desafio: null,
    };
    pedirMock.mockResolvedValue({ ...dadosIniciais(), pois: [poi] });
    await abrirEscudo();
    fireEvent.click(await screen.findByRole('button', { name: 'Editar Mesa de som' }));
    const modal = await screen.findByRole('dialog', { name: 'Editar ponto 1 · Mesa de som' });

    expect(within(modal).queryByRole('region', { name: /Prévia do ponto/ })).toBeNull();
    fireEvent.click(within(modal).getByRole('button', { name: 'Prévia do livro' }));
    const previa = within(modal).getByRole('region', {
      name: 'Prévia do ponto no formato do livro',
    });
    expect(within(previa).getByText('O fader 3 está solto.')).toBeDefined();
    // Sem contexto, o bloco do mestre não aparece.
    expect(within(previa).queryByText('Só para o mestre')).toBeNull();

    // Digitar já muda a prévia, antes de salvar.
    const contexto = within(modal).getByLabelText('Contexto do mestre (secreto)');
    contexto.focus();
    fireEvent.change(contexto, { target: { value: 'A fita está atrás do painel.' } });
    expect(within(previa).getByText('A fita está atrás do painel.')).toBeDefined();
    fireEvent.change(within(modal).getByLabelText('Nome do ponto'), {
      target: { value: 'Mesa velha' },
    });
    expect(within(previa).getByRole('heading', { name: '1 Mesa velha' })).toBeDefined();

    // O servidor confirma a mudança: a edição remonta, mas a prévia segue aberta.
    act(() => {
      for (const ouvir of ouvintes) {
        ouvir({
          type: 'poi.changed',
          poiId: poi.id,
          poi: { ...poi, nome: 'Mesa velha', contextoMestre: 'A fita está atrás do painel.' },
        } as EventoDaMesa);
      }
    });
    const modalDepois = await screen.findByRole('dialog', { name: 'Editar ponto 1 · Mesa velha' });
    expect(
      within(modalDepois).getByRole('region', { name: 'Prévia do ponto no formato do livro' }),
    ).toBeDefined();
    expect(within(modalDepois).getByRole('button', { name: 'Esconder prévia' })).toBeDefined();
  });

  it('configura tranca no EditorPoi a partir de modelo pronto, mostra senha e dispara ações de mestre (issue 195)', async () => {
    const poiInicial = {
      id: 'poi_cofre',
      salaId: 'rom_1',
      numero: 1,
      nome: 'Cofre',
      x: 50,
      y: 50,
      descricao: '',
      contextoMestre: '',
      pericias: [],
      informacoes: [],
      desafio: null,
    };
    const poiComTranca = {
      ...poiInicial,
      desafio: {
        tipo: 'tranca',
        tranca: {
          dados: { quantidade: 3, faces: 8 },
          tentativasMaximas: 10,
          arrombar: { dt: 10, pa: 25 },
        },
      },
      estadoDesafio: {
        tipo: 'tranca',
        senha: [2, 7, 4],
        tentativasUsadas: 0,
        emperrada: false,
        progressoArrombar: 0,
        aberta: false,
        historico: [],
      },
    };
    pedirMock.mockResolvedValue({ ...dadosIniciais(), pois: [poiInicial] });
    await abrirEscudo();

    fireEvent.click(await screen.findByRole('button', { name: 'Editar Cofre' }));
    fireEvent.change(screen.getByLabelText('Modelo pronto de tranca'), { target: { value: '3' } });

    pedirMock.mockResolvedValueOnce({ ...dadosIniciais(), pois: [poiComTranca] });
    fireEvent.click(screen.getByRole('button', { name: '+ Adicionar tranca' }));

    await waitFor(() => {
      expect(pedirMock).toHaveBeenCalledWith(
        '/api/campanhas/cmp_1/escudo/comandos',
        expect.objectContaining({
          body: JSON.stringify({
            type: 'poi.update',
            poiId: 'poi_cofre',
            desafio: {
              tipo: 'tranca',
              tranca: {
                dados: { quantidade: 3, faces: 8 },
                tentativasMaximas: 10,
                arrombar: { dt: 10, pa: 25 },
              },
            },
          }),
        }),
      );
    });

    expect(await screen.findByText(/2 · 7 · 4/)).toBeDefined();

    pedirMock.mockResolvedValueOnce({
      ...dadosIniciais(),
      pois: [
        { ...poiComTranca, estadoDesafio: { ...poiComTranca.estadoDesafio, senha: [6, 1, 8] } },
      ],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sortear de novo' }));
    expect(await screen.findByText(/6 · 1 · 8/)).toBeDefined();

    pedirMock.mockResolvedValueOnce({
      ...dadosIniciais(),
      pois: [{ ...poiComTranca, estadoDesafio: { ...poiComTranca.estadoDesafio, aberta: true } }],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir com a chave' }));
    expect(await screen.findByText('Aberta')).toBeDefined();
  });

  it('edita título e segmentos de um relógio em modal, mantendo o progresso limitado ao novo total (issue 218)', async () => {
    await abrirEscudo();
    expect(await screen.findByText('A Membrana afina')).toBeDefined();
    expect(screen.getByText('0/6 segmentos')).toBeDefined();

    pedirMock.mockResolvedValue({ notas: {} });
    const btnAvancar = screen.getByRole('button', { name: 'Avançar A Membrana afina' });
    for (let i = 0; i < 5; i += 1) {
      fireEvent.click(btnAvancar);
    }
    expect(screen.getByText('5/6 segmentos')).toBeDefined();

    // Cancelar com rascunho não altera nem dispara salvamento.
    fireEvent.click(screen.getByRole('button', { name: 'Editar A Membrana afina' }));
    const modalCancelar = await screen.findByRole('dialog', {
      name: 'Editar relógio · A Membrana afina',
    });
    fireEvent.change(within(modalCancelar).getByLabelText('Título do relógio'), {
      target: { value: 'Título descartado' },
    });
    fireEvent.change(within(modalCancelar).getByLabelText('Segmentos'), {
      target: { value: '4' },
    });
    const chamadasAntesCancelar = pedirMock.mock.calls.length;
    fireEvent.click(within(modalCancelar).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog', { name: 'Editar relógio · A Membrana afina' })).toBeNull();
    expect(pedirMock.mock.calls.length).toBe(chamadasAntesCancelar);
    expect(screen.getByText('A Membrana afina')).toBeDefined();
    expect(screen.getByText('5/6 segmentos')).toBeDefined();

    // Editar título e aumentar segmentos; título vazio bloqueia Salvar.
    fireEvent.click(screen.getByRole('button', { name: 'Editar A Membrana afina' }));
    const modalEditar = await screen.findByRole('dialog', {
      name: 'Editar relógio · A Membrana afina',
    });
    const inputTitulo = within(modalEditar).getByLabelText<HTMLInputElement>('Título do relógio');
    const selectSegmentos = within(modalEditar).getByLabelText<HTMLSelectElement>('Segmentos');
    expect(inputTitulo.value).toBe('A Membrana afina');
    expect(selectSegmentos.value).toBe('6');

    fireEvent.change(inputTitulo, { target: { value: '   ' } });
    expect(
      within(modalEditar).getByRole('button', { name: 'Salvar' }).hasAttribute('disabled'),
    ).toBe(true);

    fireEvent.change(inputTitulo, { target: { value: 'Sinal no rádio' } });
    fireEvent.change(selectSegmentos, { target: { value: '8' } });
    fireEvent.click(within(modalEditar).getByRole('button', { name: 'Salvar' }));

    expect(screen.queryByRole('dialog', { name: 'Editar relógio · A Membrana afina' })).toBeNull();
    expect(screen.getByText('Sinal no rádio')).toBeDefined();
    expect(screen.getByText('5/8 segmentos')).toBeDefined();

    const ultimoPutAumentar = pedirMock.mock.calls.at(-1);
    expect(ultimoPutAumentar?.[0]).toBe('/api/campanhas/cmp_1/escudo/notas');
    const corpoAumentar = JSON.parse((ultimoPutAumentar?.[1] as { body: string }).body) as {
      relogios: { id: string; titulo: string; segmentos: number; preenchidos: number }[];
    };
    expect(corpoAumentar.relogios[0]).toMatchObject({
      titulo: 'Sinal no rádio',
      segmentos: 8,
      preenchidos: 5,
    });

    // Diminuir segmentos abaixo do progresso atual limita preenchidos ao novo total.
    fireEvent.click(screen.getByRole('button', { name: 'Editar Sinal no rádio' }));
    const modalReduzir = await screen.findByRole('dialog', {
      name: 'Editar relógio · Sinal no rádio',
    });
    fireEvent.change(within(modalReduzir).getByLabelText('Segmentos'), {
      target: { value: '4' },
    });
    expect(
      within(modalReduzir).getByText(/O progresso atual \(5\) será ajustado para 4\./),
    ).toBeDefined();
    fireEvent.click(within(modalReduzir).getByRole('button', { name: 'Salvar' }));

    expect(screen.queryByRole('dialog', { name: 'Editar relógio · Sinal no rádio' })).toBeNull();
    expect(screen.getByText('4/4 segmentos')).toBeDefined();
    expect(
      screen.getByRole('button', { name: 'Avançar Sinal no rádio' }).hasAttribute('disabled'),
    ).toBe(true);

    const ultimoPutReduzir = pedirMock.mock.calls.at(-1);
    const corpoReduzir = JSON.parse((ultimoPutReduzir?.[1] as { body: string }).body) as {
      relogios: { id: string; titulo: string; segmentos: number; preenchidos: number }[];
    };
    expect(corpoReduzir.relogios[0]).toMatchObject({
      titulo: 'Sinal no rádio',
      segmentos: 4,
      preenchidos: 4,
    });
  });

  it('organiza as 8 abas em trilhas verticais sem afetar os outros painéis ao recolher', async () => {
    const { container } = await abrirEscudo();
    const toggleSalas = await screen.findByRole('button', { name: /Salas \(1\)/i });

    const grade = container.querySelector('.escudo-grade');
    expect(grade?.classList.contains('cols-3')).toBe(true);
    expect(container.querySelectorAll('.escudo-trilha')).toHaveLength(3);
    expect(container.querySelectorAll('.escudo-coluna')).toHaveLength(8);

    fireEvent.click(toggleSalas);
    expect(toggleSalas.getAttribute('aria-expanded')).toBe('false');
    expect(
      screen.getByRole('button', { name: /Pistas \(0\)/i }).getAttribute('aria-expanded'),
    ).toBe('true');
  });
});

describe('seletor de cena do Escudo', () => {
  const mapas = [
    { id: 'map_1', nome: 'Estúdio', parentMapId: null, tipo: 'tatico' },
    { id: 'map_2', nome: 'Porão', parentMapId: null, tipo: 'tatico' },
    { id: 'map_3', nome: 'Túnel', parentMapId: 'map_2', tipo: 'tatico' },
  ];
  const daMesa = () => ({ ...dadosIniciais(), mapas, cenaDaMesa: 'map_1' });
  const doPorao = () => ({
    ...daMesa(),
    mapa: { ...dadosIniciais().mapa, id: 'map_2', nome: 'Porão' },
    salas: [{ id: 'rom_9', nome: 'Caldeira', area: [], notasMestre: '' }],
  });
  const leituras = () =>
    pedirMock.mock.calls.map(([url]) => url as string).filter((u) => !u.includes('/comandos'));

  beforeEach(() => {
    ouvintes.length = 0;
    pedirMock.mockReset();
    pedirMock.mockImplementation((url: string) =>
      Promise.resolve(url.includes('cena=map_2') ? doPorao() : daMesa()),
    );
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  const seletor = () => screen.getByRole<HTMLSelectElement>('combobox', { name: 'Cena' });

  it('lista as cenas do caso, as de dentro sob a de cima, e marca a que está na mesa', async () => {
    await abrirEscudo();
    const opcoes = [...seletor().options].map((o) => o.textContent);
    expect(opcoes).toEqual(['Cena da mesa (ao vivo)', 'Estúdio · na mesa', 'Porão', '— Túnel']);
    expect(seletor().value).toBe('');
    expect(screen.queryByText(/Preparando/)).toBeNull();
  });

  it('escolher uma cena fora da mesa carrega a cena, mostra a faixa e manda os comandos para ela', async () => {
    await abrirEscudo();
    fireEvent.change(seletor(), { target: { value: 'map_2' } });

    expect(await screen.findByText('Caldeira')).toBeDefined();
    expect(leituras()).toContain('/api/campanhas/cmp_1/escudo?cena=map_2');
    expect(
      screen.getByText(
        'Preparando «Porão», fora da mesa. Os jogadores só veem quando a cena abrir.',
      ),
    ).toBeDefined();
    expect(seletor().value).toBe('map_2');

    // Editar a sala do porão vai com a cena no endereço do comando.
    fireEvent.click(screen.getByRole('button', { name: 'Editar Caldeira' }));
    const modal = await screen.findByRole('dialog', { name: 'Editar sala · Caldeira' });
    fireEvent.change(within(modal).getByLabelText('Notas secretas'), {
      target: { value: 'Vapor quente.' },
    });
    fireEvent.click(within(modal).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => {
      expect(pedirMock).toHaveBeenCalledWith(
        '/api/campanhas/cmp_1/escudo/comandos?cena=map_2',
        expect.objectContaining({ method: 'POST' }),
      );
    });

    // Voltar à cena da mesa tira a cena do endereço e a faixa some.
    fireEvent.click(screen.getByRole('button', { name: 'Voltar à cena da mesa' }));
    expect(await screen.findByText('Cabine')).toBeDefined();
    expect(screen.queryByText(/Preparando/)).toBeNull();
    expect(seletor().value).toBe('');
  });

  it('abre já na cena do endereço, e o que acontece na mesa não entra nela', async () => {
    renderizarEscudo('/campanhas/cmp_1/escudo?cena=map_2');
    await screen.findByRole('button', { name: 'Mover Grupo' });
    expect(leituras()[0]).toBe('/api/campanhas/cmp_1/escudo?cena=map_2');
    expect(screen.getByRole('button', { name: /^Salas \(1\)/ })).toBeDefined();
    expect(screen.getByRole('button', { name: /Pistas \(0\)/i })).toBeDefined();

    act(() => {
      ouvintes[0]?.({
        type: 'clue.changed',
        seq: 5,
        pistaId: 'pst_live',
        pista: {
          id: 'pst_live',
          titulo: 'Chave ao vivo',
          texto: 'Encontrada na mesa.',
          notaMestre: '',
          x: 10,
          y: 10,
          visivel: true,
          descoberta: true,
        },
      });
    });
    expect(screen.queryByText('Chave ao vivo')).toBeNull();
    expect(screen.getByRole('button', { name: /Pistas \(0\)/i })).toBeDefined();
  });

  it('uma cena que não abre (apagada) oferece voltar à cena da mesa', async () => {
    pedirMock.mockImplementation((url: string) =>
      url.includes('cena=map_9') ? Promise.reject(new Error('404')) : Promise.resolve(daMesa()),
    );
    renderizarEscudo('/campanhas/cmp_1/escudo?cena=map_9');
    expect(
      await screen.findByText('Esta cena não abriu: ela pode ter sido apagada do caso.'),
    ).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar à cena da mesa' }));
    expect(await screen.findByRole('combobox', { name: 'Cena' })).toBeDefined();
    expect(screen.queryByText(/Esta cena não abriu/)).toBeNull();
  });
});

describe('modo sessão do Escudo', () => {
  const sessao = { numero: 3, iniciadaEm: '2026-12-22T20:00:00.000Z' };
  const mapas = [
    { id: 'map_1', nome: 'Estúdio', parentMapId: null, tipo: 'tatico' },
    { id: 'map_2', nome: 'Porão', parentMapId: null, tipo: 'tatico' },
  ];
  const notas = {
    ...modeloPadraoDoEscudo(),
    ameacas: [
      { id: 'amc_1', titulo: 'Vulto', texto: '' },
      { id: 'amc_2', titulo: 'Guarda', texto: '' },
    ],
  };
  const vulto = {
    id: 'tok_1',
    nome: 'Vulto',
    imagem: null,
    x: 100,
    y: 100,
    tamanho: 1,
    oculto: false,
    personagemId: null,
    donoId: null,
  };
  const comSessao = (s: typeof sessao | null) => ({
    ...dadosIniciais(),
    mapas,
    cenaDaMesa: 'map_1',
    notas,
    tokens: [],
    sessao: s,
  });

  beforeEach(() => {
    ouvintes.length = 0;
    pedirMock.mockReset();
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  const chave = () => screen.getByRole('button', { name: 'Modo sessão' });
  const card = (nome: RegExp) => screen.getByRole('button', { name: nome });
  const aberto = (nome: RegExp) => card(nome).getAttribute('aria-expanded') === 'true';
  const emitir = (evento: EventoDaMesa) => {
    act(() => {
      for (const ouvir of ouvintes) ouvir(evento);
    });
  };

  it('sem sessão fica no preparo; com sessão entra sozinho, mostra o selo e abre os cards de jogo', async () => {
    pedirMock.mockResolvedValue(comSessao(null));
    renderizarEscudo();
    await screen.findByRole('button', { name: 'Mover Grupo' });
    expect(chave().getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByText(/em andamento/)).toBeNull();
    expect(aberto(/^Grupo \(/)).toBe(false);

    // O mestre abre Salas no preparo; a sessão começa na mesa.
    fireEvent.click(card(/^Salas \(1\)/));
    emitir({ type: 'session.started', seq: 7, sessao });

    expect(screen.getByText('Sessão 3 em andamento')).toBeDefined();
    expect(chave().getAttribute('aria-pressed')).toBe('true');
    for (const nome of [/^Grupo \(/, /^Ameaças e NPCs/, /^Pistas \(/, /^Segredos/, /^Regras/]) {
      expect(aberto(nome)).toBe(true);
    }
    for (const nome of [/^Salas \(1\)/, /^Pontos de interesse/, /^Itens/]) {
      expect(aberto(nome)).toBe(false);
    }

    // Acabou a sessão: os cards voltam como estavam antes de entrar.
    emitir({ type: 'session.ended', seq: 8, numero: 3, em: '2026-12-22T23:00:00.000Z' });
    expect(screen.queryByText(/em andamento/)).toBeNull();
    expect(aberto(/^Salas \(1\)/)).toBe(true);
    expect(aberto(/^Grupo \(/)).toBe(false);
  });

  it('a chave desliga e liga na mão, e volta ao automático quando a sessão muda', async () => {
    pedirMock.mockResolvedValue(comSessao(sessao));
    renderizarEscudo();
    await screen.findByText('Sessão 3 em andamento');

    fireEvent.click(chave());
    expect(chave().getAttribute('aria-pressed')).toBe('false');
    expect(screen.queryByText(/em andamento/)).toBeNull();
    expect(aberto(/^Grupo \(/)).toBe(false);
    expect(window.localStorage.getItem('membrana:escudo-modo-sessao:cmp_1')).toBe(
      JSON.stringify({ ligado: false, sessao: 3 }),
    );

    // A sessão fecha e outra abre: a escolha da sessão 3 não vale mais.
    emitir({ type: 'session.ended', seq: 8, numero: 3, em: '2026-12-22T23:00:00.000Z' });
    expect(chave().getAttribute('aria-pressed')).toBe('false');
    emitir({ type: 'session.started', seq: 9, sessao: { ...sessao, numero: 4 } });
    expect(screen.getByText('Sessão 4 em andamento')).toBeDefined();

    // Sem sessão, ligada na mão: o selo diz só "Modo sessão".
    emitir({ type: 'session.ended', seq: 10, numero: 4, em: '2026-12-23T01:00:00.000Z' });
    fireEvent.click(chave());
    expect(chave().getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('.escudo-selo-sessao')?.textContent).toBe('Modo sessão');
  });

  it('a escolha guardada vale ao reabrir o Escudo na mesma sessão', async () => {
    window.localStorage.setItem(
      'membrana:escudo-modo-sessao:cmp_1',
      JSON.stringify({ ligado: false, sessao: 3 }),
    );
    pedirMock.mockResolvedValue(comSessao(sessao));
    renderizarEscudo();
    await screen.findByRole('button', { name: 'Mover Grupo' });
    expect(chave().getAttribute('aria-pressed')).toBe('false');
  });

  it('preparando outra cena, o modo sessão não vale e a chave fica desabilitada', async () => {
    pedirMock.mockImplementation((url: string) =>
      Promise.resolve(
        url.includes('cena=map_2')
          ? { ...comSessao(sessao), mapa: { ...dadosIniciais().mapa, id: 'map_2', nome: 'Porão' } }
          : comSessao(sessao),
      ),
    );
    renderizarEscudo('/campanhas/cmp_1/escudo?cena=map_2');
    await screen.findByRole('button', { name: 'Mover Grupo' });
    expect(chave().hasAttribute('disabled')).toBe(true);
    expect(chave().getAttribute('title')).toBe('Volte à cena da mesa');
    expect(screen.queryByText(/em andamento/)).toBeNull();
  });

  it('os NPCs do mapa vêm primeiro, e os tokens da mesa entram ao vivo', async () => {
    pedirMock.mockResolvedValue(comSessao(sessao));
    renderizarEscudo();
    await screen.findByText('Sessão 3 em andamento');
    expect(screen.getByRole('button', { name: 'Fora de cena (2)' })).toBeDefined();
    expect(screen.getByText('Nenhum deles está no mapa desta cena.')).toBeDefined();

    emitir({ type: 'token.changed', seq: 7, tokenId: 'tok_1', token: vulto });
    expect(screen.getByText('· 1 no mapa')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Fora de cena (1)' })).toBeDefined();

    emitir({ type: 'token.changed', seq: 8, tokenId: 'tok_1', token: null });
    expect(screen.getByRole('button', { name: 'Fora de cena (2)' })).toBeDefined();
  });
});

describe('busca do Escudo', () => {
  const mapas = [
    { id: 'map_1', nome: 'Estúdio', parentMapId: null, tipo: 'tatico' },
    { id: 'map_2', nome: 'Porão', parentMapId: null, tipo: 'tatico' },
  ];
  const notas = {
    ...modeloPadraoDoEscudo(),
    ameacas: [
      { id: 'amc_1', titulo: 'Vulto', texto: '' },
      { id: 'amc_2', titulo: 'Guarda noturno', texto: 'Ronda o corredor.' },
    ],
  };
  const daMesa = () => ({
    ...dadosIniciais(),
    mapas,
    cenaDaMesa: 'map_1',
    notas,
    tokens: [],
    sessao: null,
  });
  const doPorao = () => ({
    ...daMesa(),
    mapa: { ...dadosIniciais().mapa, id: 'map_2', nome: 'Porão' },
    salas: [{ id: 'rom_9', nome: 'Caldeira', area: [], notasMestre: 'Vapor quente.' }],
  });
  const indice = {
    cenas: [
      {
        mapaId: 'map_1',
        nome: 'Estúdio',
        salas: [{ id: 'rom_1', nome: 'Cabine', texto: 'Porta trancada.' }],
        pois: [],
        pistas: [],
      },
      {
        mapaId: 'map_2',
        nome: 'Porão',
        salas: [{ id: 'rom_9', nome: 'Caldeira', texto: 'Vapor quente.' }],
        pois: [],
        pistas: [],
      },
    ],
  };
  const item = (id: string, nome: string, categoria: string) => ({
    id,
    nome,
    categoria,
    espacos: 1,
    descricao: '',
    dados: [],
    criadoEm: '2026-12-01T10:00:00.000Z',
  });

  beforeEach(() => {
    ouvintes.length = 0;
    pedirMock.mockReset();
    pedirMock.mockImplementation((url: string) => {
      if (url.endsWith('/escudo/busca')) return Promise.resolve(indice);
      if (url === '/api/me/itens') {
        return Promise.resolve({
          itens: [item('itm_1', 'Facão', 'Armas'), item('itm_2', 'Lanterna tática', 'Luz')],
        });
      }
      return Promise.resolve(url.includes('cena=map_2') ? doPorao() : daMesa());
    });
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  const campo = () => screen.getByRole('combobox', { name: 'Buscar no Escudo' });
  const acesa = (chave: string) =>
    document.querySelector(`[data-busca="${chave}"]`)?.classList.contains('escudo-acende');

  it('Ctrl+K abre a busca; uma sala de outra cena leva à cena, abre o card e acende a sala', async () => {
    renderizarEscudo();
    await screen.findByRole('button', { name: 'Mover Grupo' });
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(await screen.findByRole('dialog', { name: 'Buscar no Escudo' })).toBeDefined();

    // Sem acento: "porao" acha o que há na cena Porão.
    fireEvent.change(campo(), { target: { value: 'porao vapor' } });
    expect(screen.getByRole('option', { name: /Caldeira/ })).toBeDefined();
    fireEvent.keyDown(campo(), { key: 'Enter' });

    expect(screen.queryByRole('dialog', { name: 'Buscar no Escudo' })).toBeNull();
    expect(await screen.findByText(/Preparando «Porão»/)).toBeDefined();
    await waitFor(() => {
      expect(acesa('sala:rom_9')).toBe(true);
    });
    expect(screen.getByRole('button', { name: /^Salas \(1\)/ }).getAttribute('aria-expanded')).toBe(
      'true',
    );
  });

  it('o botão abre a busca; um NPC fora de cena abre o grupo e acende', async () => {
    pedirMock.mockImplementation((url: string) => {
      if (url.endsWith('/escudo/busca')) return Promise.resolve(indice);
      if (url === '/api/me/itens') return Promise.resolve({ itens: [] });
      return Promise.resolve({
        ...daMesa(),
        sessao: { numero: 1, iniciadaEm: '2026-12-22T20:00:00.000Z' },
      });
    });
    renderizarEscudo();
    await screen.findByText('Sessão 1 em andamento');
    expect(
      screen.getByRole('button', { name: 'Fora de cena (2)' }).getAttribute('aria-expanded'),
    ).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    await screen.findByRole('dialog', { name: 'Buscar no Escudo' });
    fireEvent.change(campo(), { target: { value: 'corredor' } });
    fireEvent.click(screen.getByRole('option', { name: /Guarda noturno/ }));

    await waitFor(() => {
      expect(acesa('npc:amc_2')).toBe(true);
    });
    expect(
      screen.getByRole('button', { name: 'Fora de cena (2)' }).getAttribute('aria-expanded'),
    ).toBe('true');
  });

  it('um item de outra categoria troca a categoria do card de Itens e acende', async () => {
    renderizarEscudo();
    await screen.findByRole('button', { name: 'Mover Grupo' });
    fireEvent.keyDown(window, { key: 'K', metaKey: true });
    await screen.findByRole('dialog', { name: 'Buscar no Escudo' });
    fireEvent.change(campo(), { target: { value: 'lanterna' } });
    fireEvent.keyDown(campo(), { key: 'Enter' });

    await waitFor(() => {
      expect(acesa('item:itm_2')).toBe(true);
    });
    expect(
      screen.getByRole<HTMLSelectElement>('combobox', { name: 'Categoria para consultar' }).value,
    ).toBe('Luz');
  });

  it('com o escudo virado, a busca não abre', async () => {
    renderizarEscudo();
    await screen.findByRole('button', { name: 'Mover Grupo' });
    fireEvent.click(screen.getByRole('button', { name: 'Virar o escudo' }));
    expect(screen.queryByRole('button', { name: 'Buscar' })).toBeNull();
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByRole('dialog', { name: 'Buscar no Escudo' })).toBeNull();
    expect(pedirMock).not.toHaveBeenCalledWith('/api/campanhas/cmp_1/escudo/busca');
  });
});

describe('caminhos do segredo no Escudo', () => {
  const caminho = {
    tipo: 'poi' as const,
    mapaId: 'map_1',
    poiId: 'poi_radio',
    infoId: 'inf_1',
    rotulo: 'Estúdio · Rádio · A fita ainda gira.',
  };
  const resolvido = (estado: 'achado' | 'pendente') => ({
    caminho,
    estado,
    origem: 'Estúdio · Rádio',
    texto: 'A fita ainda gira.',
    periciaId: 'tecnologia',
    nivel: 8,
  });
  const comCaminho = () => {
    const modelo = modeloPadraoDoEscudo();
    return {
      ...dadosIniciais(),
      notas: { ...modelo, segredos: modelo.segredos.map((s) => ({ ...s, caminhos: [caminho] })) },
      caminhos: { seg_1: [resolvido('pendente')] },
    };
  };
  const emitir = (evento: EventoDaMesa) => {
    act(() => {
      for (const ouvir of ouvintes) ouvir(evento);
    });
  };

  beforeEach(() => {
    ouvintes.length = 0;
    pedirMock.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('mostra os caminhos que vieram do servidor e relê quando a mesa entrega ou descobre algo', async () => {
    pedirMock.mockImplementation((url: string) =>
      Promise.resolve(
        url.endsWith('/escudo/caminhos')
          ? { caminhos: { seg_1: [resolvido('achado')] } }
          : comCaminho(),
      ),
    );
    await abrirEscudo();
    expect(screen.getByRole('button', { name: '1 de 3 caminhos · 0 achados' })).toBeDefined();
    expect(screen.getByText('Faltam 2 caminhos')).toBeDefined();

    emitir({ type: 'clue.revoked', seq: 5, pistaId: 'pst_1', personagemId: 'chr_1' });
    expect(await screen.findByRole('button', { name: '1 de 3 caminhos · 1 achado' })).toBeDefined();
    expect(pedirMock).toHaveBeenCalledWith('/api/campanhas/cmp_1/escudo/caminhos');
  });

  it('sem caminho ligado, os eventos da mesa não pedem os caminhos', async () => {
    pedirMock.mockResolvedValue(dadosIniciais());
    await abrirEscudo();
    expect(screen.getByRole('button', { name: '0 de 3 caminhos · 0 achados' })).toBeDefined();
    emitir({ type: 'clue.revoked', seq: 5, pistaId: 'pst_1', personagemId: 'chr_1' });
    await new Promise((r) => setTimeout(r, 400));
    expect(pedirMock).not.toHaveBeenCalledWith('/api/campanhas/cmp_1/escudo/caminhos');
  });

  it('liga a informação de um ponto pela janela e grava no segredo', async () => {
    const indice = {
      cenas: [
        {
          mapaId: 'map_1',
          nome: 'Estúdio',
          salas: [],
          pois: [
            {
              id: 'poi_radio',
              nome: 'Rádio',
              texto: '',
              tokenId: null,
              informacoes: [
                { id: 'inf_1', periciaId: 'tecnologia', nivel: 8, texto: 'A fita ainda gira.' },
              ],
            },
          ],
          pistas: [],
        },
      ],
    };
    pedirMock.mockImplementation((url: string, opcoes?: { method?: string; body?: string }) => {
      if (url.endsWith('/escudo/busca')) return Promise.resolve(indice);
      if (opcoes?.method === 'PUT') {
        return Promise.resolve({
          notas: JSON.parse(opcoes.body ?? '{}') as unknown,
          caminhos: { seg_1: [resolvido('pendente')] },
        });
      }
      return Promise.resolve(dadosIniciais());
    });
    await abrirEscudo();
    fireEvent.click(screen.getByRole('button', { name: '0 de 3 caminhos · 0 achados' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ligar caminho' }));
    const janela = await screen.findByRole('dialog', { name: /^Ligar caminho · / });
    fireEvent.click(within(janela).getByRole('button', { name: /A fita ainda gira/ }));

    await waitFor(() => {
      const put = pedirMock.mock.calls.find(
        ([url, o]) =>
          url === '/api/campanhas/cmp_1/escudo/notas' &&
          (o as { method?: string } | undefined)?.method === 'PUT',
      );
      expect(put).toBeDefined();
      const notas = JSON.parse((put?.[1] as { body: string }).body) as {
        segredos: { caminhos?: unknown[] }[];
      };
      expect(notas.segredos[0]?.caminhos).toEqual([caminho]);
    });
    expect(
      within(janela)
        .getByRole('button', { name: /A fita ainda gira/ })
        .getAttribute('aria-pressed'),
    ).toBe('true');
  });
});
