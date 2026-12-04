import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type {
  ObjetivoDoCaso,
  RespostaDaLinhaDoTempo,
  RespostaDoDiario,
  RespostaDoQuadro,
} from '@membrana/shared';
import {
  abrir,
  caso,
  detalhe,
  endereco,
  json,
  servidor,
  type Respostas,
} from '../../teste/apoio.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const QUADRO: RespostaDoQuadro = {
  pistas: [
    {
      id: 'pis_1',
      titulo: 'Fita cassete',
      texto: 'Uma voz conta até sete.',
      apresentadaPor: 'Iara',
    },
    { id: 'pis_2', titulo: 'Recibo da rádio', texto: '', apresentadaPor: null },
  ],
  quadro: { posicoes: {}, ligacoes: [], anotacoes: [] },
};

const OBJETIVOS: ObjetivoDoCaso[] = [
  { id: 'obj_1', texto: 'Achar a antena', feito: false },
  { id: 'obj_2', texto: 'Falar com o padre', feito: true },
];

const DIARIO: RespostaDoDiario = {
  sessoes: [
    {
      numero: 1,
      iniciadaEm: '2026-11-20T22:00:00.000Z',
      encerradaEm: '2026-11-21T01:00:00.000Z',
      minhaNota: null,
      resumo: {
        texto: 'O grupo achou a fita.',
        publicadoEm: '2026-11-21T02:00:00.000Z',
        atualizadoEm: '2026-11-21T02:00:00.000Z',
      },
    },
  ],
  pagina: { pagina: 1, paginas: 1, total: 1, porPagina: 5 },
};

const LINHA: RespostaDaLinhaDoTempo = {
  trechos: [
    {
      sessao: {
        numero: 1,
        iniciadaEm: '2026-11-20T22:00:00.000Z',
        encerradaEm: '2026-11-21T01:00:00.000Z',
      },
      eventos: [
        {
          seq: 1,
          type: 'session.started',
          sessao: { numero: 1, iniciadaEm: '2026-11-20T22:00:00.000Z' },
        },
        { seq: 2, type: 'poi.infoRevealed', poiId: 'poi_1', texto: 'A torre está desligada.' },
      ],
    },
  ],
  personagens: [],
  pagina: { pagina: 1, paginas: 1, total: 1, porPagina: 5 },
} as unknown as RespostaDaLinhaDoTempo;

/** c1: Marta joga; c2: Marta é a mestra. */
function servidorDoDossie(extra: Respostas = {}) {
  const jogador = caso({ id: 'c1', nome: 'O Sinal de Santa Ermida' });
  const mestre = caso({
    id: 'c2',
    nome: 'Maré de Concreto',
    papel: 'mestre',
    mestre: { id: 'usr_1', nome: 'Marta' },
  });
  const rotas: Respostas = {
    'GET /api/campanhas': json(200, { campanhas: [jogador, mestre] }),
    'GET /api/campanhas/c1': json(200, { campanha: detalhe(jogador) }),
    'GET /api/campanhas/c2': json(200, { campanha: detalhe(mestre) }),
  };
  for (const id of ['c1', 'c2']) {
    rotas[`GET /api/campanhas/${id}/quadro`] = json(200, QUADRO);
    rotas[`GET /api/campanhas/${id}/objetivos`] = json(200, { objetivos: OBJETIVOS });
    rotas[`GET /api/campanhas/${id}/diario?pagina=1`] = json(200, DIARIO);
    rotas[`GET /api/campanhas/${id}/linha-do-tempo?pagina=1`] = json(200, LINHA);
  }
  return servidor({ ...rotas, ...extra });
}

const abas = () => screen.findByRole('tablist', { name: 'Partes do dossiê' });

describe('abas do dossiê', () => {
  it('mostram quantas pistas e objetivos abertos, e a aba fica na URL', async () => {
    servidorDoDossie();
    abrir('/casos/c1');

    const lista = await abas();
    await waitFor(() => {
      expect(within(lista).getByRole('tab', { name: /Quadro de pistas/ }).textContent).toContain(
        '2',
      );
    });
    expect(within(lista).getByRole('tab', { name: /Objetivos/ }).textContent).toContain('1');
    expect(within(lista).getByRole('tab', { name: 'Resumo' }).getAttribute('aria-selected')).toBe(
      'true',
    );

    fireEvent.click(within(lista).getByRole('tab', { name: /Linha do tempo/ }));
    expect(endereco()).toBe('/casos/c1?aba=linha-do-tempo');
    expect(await screen.findByText('Revelado: A torre está desligada.')).toBeDefined();
    expect(screen.getByText('Sessão 1 começou')).toBeDefined();
  });

  it('clicar em duas pistas liga as duas com barbante', async () => {
    const chamadas = servidorDoDossie({
      'POST /api/campanhas/c1/quadro': json(200, {
        ...QUADRO,
        quadro: { ...QUADRO.quadro, ligacoes: [['pis_1', 'pis_2']] },
      }),
    });
    abrir('/casos/c1?aba=quadro');

    const quadro = await screen.findByRole('group', { name: 'Quadro de pistas' });
    fireEvent.click(within(quadro).getByRole('button', { name: 'Fita cassete' }));
    expect(screen.getByText(/ligar com “Fita cassete”/)).toBeDefined();
    fireEvent.click(within(quadro).getByRole('button', { name: 'Recibo da rádio' }));

    expect(
      await within(quadro).findByRole('button', { name: 'Fita cassete, 1 ligação' }),
    ).toBeDefined();
    expect(chamadas.find((c) => c.metodo === 'POST')?.corpo).toEqual({
      tipo: 'ligar',
      de: 'pis_1',
      para: 'pis_2',
    });
  });

  it('o jogador lê o resumo publicado e salva a própria anotação ao sair do campo', async () => {
    const chamadas = servidorDoDossie({
      'PUT /api/campanhas/c1/diario/1/nota': json(200, {
        texto: 'Desconfio do padre.',
        atualizadoEm: '2026-11-22T10:00:00.000Z',
      }),
    });
    abrir('/casos/c1?aba=diario');

    expect(await screen.findByText('O grupo achou a fita.')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Publicar para o grupo' })).toBeNull();
    const campo = screen.getByRole('textbox', { name: /Sua anotação/ });
    fireEvent.change(campo, { target: { value: 'Desconfio do padre.' } });
    fireEvent.blur(campo);

    expect(await screen.findByText(/Salvo às/)).toBeDefined();
    expect(chamadas.find((c) => c.metodo === 'PUT')?.corpo).toEqual({
      texto: 'Desconfio do padre.',
    });
  });

  it('o jogador só lê os objetivos; o mestre marca e adiciona', async () => {
    servidorDoDossie();
    abrir('/casos/c1?aba=objetivos');
    expect(await screen.findByText('Achar a antena')).toBeDefined();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByLabelText('Novo objetivo')).toBeNull();
    cleanup();

    const chamadas = servidorDoDossie({
      'PATCH /api/campanhas/c2/objetivos/obj_1': json(200, {
        objetivo: { ...OBJETIVOS[0], feito: true },
      }),
      'POST /api/campanhas/c2/objetivos': json(201, {
        objetivo: { id: 'obj_3', texto: 'Subir na torre', feito: false },
      }),
    });
    abrir('/casos/c2?aba=objetivos');

    fireEvent.click(await screen.findByRole('checkbox', { name: 'Achar a antena' }));
    expect(await screen.findByText('Todos os objetivos foram cumpridos.')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Novo objetivo'), {
      target: { value: 'Subir na torre' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));

    expect(await screen.findByRole('checkbox', { name: 'Subir na torre' })).toBeDefined();
    expect(chamadas.filter((c) => c.metodo !== 'GET').map((c) => c.metodo)).toEqual([
      'PATCH',
      'POST',
    ]);
  });
});
