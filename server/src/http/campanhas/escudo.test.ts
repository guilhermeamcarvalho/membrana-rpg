// O seletor de cena do Escudo: olhar e preparar uma cena que não está na mesa (`?cena=`).
import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import {
  modeloPadraoDoEscudo,
  type CaminhosDosSegredos,
  type PistasDosPassos,
  type CampanhaDetalhe,
  type MapaNaMesa,
  type PistaDoCaso,
  type PistaNaMesa,
  type PoiNaMesa,
  type SalaNaMesa,
  type TokenNaMesa,
} from '@membrana/shared';
import { appDeTeste, pessoaLogada } from '../../teste/apoio.ts';

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

type Pessoa = ReturnType<typeof pessoaLogada>;

interface CenaNoEscudo {
  mapa: MapaNaMesa | null;
  salas: SalaNaMesa[];
  pois: PoiNaMesa[];
  pistas: PistaNaMesa[];
  pistasDoCaso: PistaDoCaso[];
}

interface Escudo extends CenaNoEscudo {
  tokens: TokenNaMesa[];
  sessao: { numero: number; iniciadaEm: string } | null;
  cenaDaMesa: string | null;
  mapas: { id: string; nome: string; parentMapId: string | null; tipo: string }[];
}

/** Um caso com duas cenas prontas; a primeira (o hospital) está na mesa. */
async function montar() {
  app = await appDeTeste({ discord: null });
  await app.ready();
  const a = app;
  const ana = pessoaLogada(a, 'Ana');
  const criado = await a.inject({
    method: 'POST',
    url: '/api/campanhas',
    cookies: ana.cookies,
    payload: { nome: 'A Ala 13' },
  });
  const caso = criado.json<{ campanha: CampanhaDetalhe }>().campanha.id;
  const pronto = async (id: string) =>
    (
      await a.inject({
        method: 'POST',
        url: `/api/campanhas/${caso}/mapas/prontos`,
        cookies: ana.cookies,
        payload: { id },
      })
    ).json<{ mapa: { id: string } }>().mapa.id;
  const hospital = await pronto('mapa:hospital');
  const porao = await pronto('mapa:porao');
  const comando = (dados: object, cena?: string, quem: Pessoa = ana) =>
    a.inject({
      method: 'POST',
      url: `/api/campanhas/${caso}/escudo/comandos${cena ? `?cena=${cena}` : ''}`,
      cookies: quem.cookies,
      payload: dados,
    });
  const escudo = async (cena?: string) =>
    (
      await a.inject({
        method: 'GET',
        url: `/api/campanhas/${caso}/escudo${cena ? `?cena=${cena}` : ''}`,
        cookies: ana.cookies,
      })
    ).json<Escudo>();
  expect((await comando({ type: 'map.activate', mapaId: hospital })).statusCode).toBe(200);
  return { a, ana, caso, hospital, porao, comando, escudo };
}

const SALA = {
  type: 'room.create',
  nome: 'Corredor',
  area: [
    { x: 10, y: 10 },
    { x: 200, y: 10 },
    { x: 200, y: 200 },
  ],
};

describe('seletor de cena do Escudo', () => {
  it('olha uma cena fora da mesa: as salas, os pontos e as pistas dela, não os da mesa', async () => {
    const { hospital, porao, comando, escudo } = await montar();
    expect((await comando(SALA)).statusCode).toBe(200);

    const daMesa = await escudo();
    expect(daMesa.mapa?.id).toBe(hospital);
    expect(daMesa.salas.map((s) => s.nome)).toEqual(['Corredor']);

    const doPorao = await escudo(porao);
    expect(doPorao.mapa?.id).toBe(porao);
    expect(doPorao.salas).toEqual([]);
    expect(doPorao.cenaDaMesa).toBe(hospital);
    expect(doPorao.mapas.map((m) => m.id)).toEqual([hospital, porao]);
    expect(doPorao.mapas[0]?.parentMapId).toBeNull();
    expect(typeof doPorao.mapas[0]?.tipo).toBe('string');
  });

  it('prepara uma cena fechada: grava no banco, não mexe na mesa e aparece quando a cena abre', async () => {
    const { a, caso, porao, comando, escudo } = await montar();
    const mesa = a.mesas.obter(caso);
    const seq = mesa.seq;
    const estadoDaMesa = mesa.estado;

    const r = await comando(
      { type: 'poi.create', nome: 'Caldeira', x: 300, y: 300, contextoMestre: 'O bilhete' },
      porao,
    );
    expect(r.statusCode).toBe(200);
    expect(r.json<CenaNoEscudo>().pois.map((p) => p.nome)).toEqual(['Caldeira']);
    expect(r.json<CenaNoEscudo>().mapa?.id).toBe(porao);
    // Nada chegou à mesa: nem evento, nem estado novo.
    expect(mesa.seq).toBe(seq);
    expect(mesa.estado).toBe(estadoDaMesa);
    expect((await escudo()).pois).toEqual([]);
    expect((await escudo(porao)).pois.map((p) => p.nome)).toEqual(['Caldeira']);

    expect((await comando({ type: 'map.activate', mapaId: porao })).statusCode).toBe(200);
    const aberta = await escudo();
    expect(aberta.mapa?.id).toBe(porao);
    expect(aberta.pois).toEqual([
      expect.objectContaining({ nome: 'Caldeira', contextoMestre: 'O bilhete' }),
    ]);
  });

  it('edita e apaga o que já está na cena fechada (sala e pista do mapa)', async () => {
    const { porao, comando, escudo } = await montar();
    const sala = (await comando(SALA, porao)).json<CenaNoEscudo>().salas[0];
    expect(sala?.nome).toBe('Corredor');
    await comando({ type: 'room.update', salaId: sala?.id, nome: 'Galeria' }, porao);
    expect((await escudo(porao)).salas.map((s) => s.nome)).toEqual(['Galeria']);

    const pista = (
      await comando({ type: 'clue.create', titulo: 'Fita', texto: 'Chiado', x: 50, y: 50 }, porao)
    ).json<CenaNoEscudo>().pistas[0];
    expect(pista?.titulo).toBe('Fita');
    expect((await comando({ type: 'clue.delete', pistaId: pista?.id }, porao)).statusCode).toBe(
      200,
    );
    expect((await escudo(porao)).pistas).toEqual([]);
  });

  it('o que é do caso inteiro vai para a mesa; o que não é da cena é recusado', async () => {
    const { a, caso, porao, comando, escudo } = await montar();
    const mesa = a.mesas.obter(caso);

    // Uma pista guardada (sem lugar no mapa) é do caso: vai para a mesa, e o Escudo segue no porão.
    const guardada = await comando(
      { type: 'clue.create', titulo: 'Recibo', texto: 'R$ 13' },
      porao,
    );
    expect(guardada.statusCode).toBe(200);
    expect(guardada.json<CenaNoEscudo>().mapa?.id).toBe(porao);
    expect(guardada.json<CenaNoEscudo>().pistasDoCaso.map((p) => p.titulo)).toEqual(['Recibo']);
    expect(mesa.estado.pistasDoCaso?.map((p) => p.titulo)).toEqual(['Recibo']);
    const idGuardada = mesa.estado.pistasDoCaso?.[0]?.id;
    // Pôr a pista guardada no mapa a levaria para a cena da mesa, não para o porão.
    const noMapa = await comando({ type: 'clue.update', pistaId: idGuardada, x: 5, y: 5 }, porao);
    expect(noMapa.statusCode).toBe(400);
    expect(noMapa.json<{ erro: { mensagem: string } }>().erro.mensagem).toBe(
      'Abra esta cena na mesa para pôr nela uma pista guardada.',
    );

    // Entregar uma pista do mapa do porão, ou pôr um token nele, pede a cena na mesa.
    const doPorao = (
      await comando({ type: 'clue.create', titulo: 'Fita', texto: 'Chiado', x: 50, y: 50 }, porao)
    ).json<CenaNoEscudo>().pistas[0];
    for (const recusado of [
      { type: 'clue.send', pistaId: doPorao?.id, personagemId: 'chr_qualquer' },
      { type: 'clue.store', pistaId: doPorao?.id },
      { type: 'token.create', nome: 'Vulto', x: 10, y: 10 },
    ]) {
      const r = await comando(recusado, porao);
      expect(r.statusCode).toBe(400);
      expect(r.json<{ erro: { mensagem: string } }>().erro.mensagem).toBe(
        'Abra esta cena na mesa para isso.',
      );
    }
    expect((await escudo(porao)).pistas.map((p) => p.titulo)).toEqual(['Fita']);
  });

  it('a cena da mesa pelo ?cena= vale ao vivo, como sem ele', async () => {
    const { a, caso, hospital, comando } = await montar();
    const mesa = a.mesas.obter(caso);
    const seq = mesa.seq;
    expect((await comando(SALA, hospital)).statusCode).toBe(200);
    expect(mesa.seq).toBeGreaterThan(seq);
    expect(mesa.estado.salas.map((s) => s.nome)).toEqual(['Corredor']);
  });

  it('cena de outro caso ou que não existe: 404', async () => {
    const { a, ana, caso, comando } = await montar();
    const outro = await a.inject({
      method: 'POST',
      url: '/api/campanhas',
      cookies: ana.cookies,
      payload: { nome: 'Outro caso' },
    });
    const outroCaso = outro.json<{ campanha: CampanhaDetalhe }>().campanha.id;
    const deFora = (
      await a.inject({
        method: 'POST',
        url: `/api/campanhas/${outroCaso}/mapas/prontos`,
        cookies: ana.cookies,
        payload: { id: 'mapa:igreja' },
      })
    ).json<{ mapa: { id: string } }>().mapa.id;
    for (const cena of [deFora, 'map_nao_existe']) {
      const lido = await a.inject({
        method: 'GET',
        url: `/api/campanhas/${caso}/escudo?cena=${cena}`,
        cookies: ana.cookies,
      });
      expect(lido.statusCode).toBe(404);
      expect((await comando(SALA, cena)).statusCode).toBe(404);
    }
  });
});

interface ItemDaBusca {
  id: string;
  nome?: string;
  titulo?: string;
  texto: string;
}

interface IndiceDaBusca {
  cenas: {
    mapaId: string;
    nome: string;
    salas: ItemDaBusca[];
    pois: (ItemDaBusca & {
      tokenId: string | null;
      informacoes: { id: string; periciaId: string; nivel: number; texto: string }[];
    })[];
    pistas: ItemDaBusca[];
  }[];
}

describe('busca do Escudo: o que há em todas as cenas do caso', () => {
  it('traz salas, pontos e pistas da cena da mesa e das fechadas, com o texto do mestre', async () => {
    const { a, ana, caso, hospital, porao, comando } = await montar();
    expect((await comando({ ...SALA, nome: 'Corredor' })).statusCode).toBe(200);
    expect(
      (
        await comando(
          { type: 'poi.create', nome: 'Caldeira', x: 300, y: 300, contextoMestre: 'O bilhete' },
          porao,
        )
      ).statusCode,
    ).toBe(200);
    expect(
      (
        await comando(
          { type: 'clue.create', titulo: 'Fita', texto: 'Chiado', x: 50, y: 50, notaMestre: 'Eco' },
          porao,
        )
      ).statusCode,
    ).toBe(200);

    const resposta = await a.inject({
      method: 'GET',
      url: `/api/campanhas/${caso}/escudo/busca`,
      cookies: ana.cookies,
    });
    expect(resposta.statusCode).toBe(200);
    const { cenas } = resposta.json<IndiceDaBusca>();
    expect(cenas.map((c) => c.mapaId)).toEqual([hospital, porao]);
    const [doHospital, doPorao] = cenas;
    expect(doHospital?.salas.map((s) => s.nome)).toEqual(['Corredor']);
    expect(doPorao?.salas).toEqual([]);
    expect(doPorao?.pois.map((p) => p.nome)).toEqual(['Caldeira']);
    expect(doPorao?.pois[0]?.texto).toContain('O bilhete');
    expect(doPorao?.pistas.map((p) => [p.titulo, p.texto])).toEqual([['Fita', 'Chiado Eco']]);
  });

  it('só o mestre do caso lê a busca', async () => {
    const { a, caso } = await montar();
    const bia = pessoaLogada(a, 'Bia');
    const resposta = await a.inject({
      method: 'GET',
      url: `/api/campanhas/${caso}/escudo/busca`,
      cookies: bia.cookies,
    });
    expect(resposta.statusCode).toBeGreaterThanOrEqual(403);
  });
});

describe('caminhos do segredo: o que leva a cada segredo, e o que já foi achado', () => {
  const INFOS = [
    { id: 'inf_1', periciaId: 'tecnologia', nivel: 8, texto: 'A fita ainda gira.' },
    { id: 'inf_2', periciaId: 'tecnologia', nivel: 12, texto: 'Alguém trocou a fita.' },
  ];

  /** Um ponto com duas informações numa cena fechada (o porão), e o segredo ligado a elas. */
  async function comCaminhos() {
    const montado = await montar();
    const { a, ana, caso, porao, comando } = montado;
    const criado = await comando(
      {
        type: 'poi.create',
        nome: 'Rádio',
        x: 300,
        y: 300,
        pericias: [{ periciaId: 'tecnologia' }],
        informacoes: INFOS,
      },
      porao,
    );
    const poiId = criado.json<CenaNoEscudo>().pois[0]?.id ?? '';
    const caminho = (infoId: string) => ({
      tipo: 'poi',
      mapaId: porao,
      poiId,
      infoId,
      rotulo: `Rádio · ${infoId}`,
    });
    const notas = {
      ...modeloPadraoDoEscudo(),
      segredos: [
        {
          ...modeloPadraoDoEscudo().segredos[0],
          caminhos: [caminho('inf_1'), caminho('inf_2')],
        },
      ],
    };
    const salvo = await a.inject({
      method: 'PUT',
      url: `/api/campanhas/${caso}/escudo/notas`,
      cookies: ana.cookies,
      payload: notas,
    });
    const caminhos = async () =>
      (
        await a.inject({
          method: 'GET',
          url: `/api/campanhas/${caso}/escudo/caminhos`,
          cookies: ana.cookies,
        })
      ).json<{ caminhos: CaminhosDosSegredos }>().caminhos;
    return { ...montado, poiId, salvo, caminhos };
  }

  it('o PUT das notas e o GET do Escudo trazem os caminhos resolvidos, mesmo de cena fechada', async () => {
    const { salvo, escudo } = await comCaminhos();
    expect(salvo.statusCode).toBe(200);
    const doPut = salvo.json<{ caminhos: CaminhosDosSegredos }>().caminhos['seg_1'];
    expect(doPut?.map((c) => [c.estado, c.origem, c.texto, c.nivel])).toEqual([
      ['pendente', 'Porão · Rádio', 'A fita ainda gira.', 8],
      ['pendente', 'Porão · Rádio', 'Alguém trocou a fita.', 12],
    ]);
    const doGet = (await escudo()) as Escudo & { caminhos: CaminhosDosSegredos };
    expect(doGet.caminhos['seg_1']?.map((c) => c.estado)).toEqual(['pendente', 'pendente']);
  });

  it('a informação descoberta vira achada; o ponto apagado faz o caminho sumir', async () => {
    const { porao, poiId, comando, caminhos } = await comCaminhos();
    const descoberta = INFOS.map((i) => (i.id === 'inf_1' ? { ...i, descoberta: true } : i));
    expect(
      (await comando({ type: 'poi.update', poiId, informacoes: descoberta }, porao)).statusCode,
    ).toBe(200);
    expect((await caminhos())['seg_1']?.map((c) => c.estado)).toEqual(['achado', 'pendente']);

    expect((await comando({ type: 'poi.delete', poiId }, porao)).statusCode).toBe(200);
    expect((await caminhos())['seg_1']?.map((c) => [c.estado, c.texto])).toEqual([
      ['sumiu', 'Rádio · inf_1'],
      ['sumiu', 'Rádio · inf_2'],
    ]);
  });

  it('a busca traz as informações e o token de cada ponto, para ligar o caminho', async () => {
    const { a, ana, caso, porao } = await comCaminhos();
    const { cenas } = (
      await a.inject({
        method: 'GET',
        url: `/api/campanhas/${caso}/escudo/busca`,
        cookies: ana.cookies,
      })
    ).json<IndiceDaBusca>();
    const radio = cenas.find((c) => c.mapaId === porao)?.pois[0];
    expect(radio?.tokenId).toBeNull();
    expect(radio?.informacoes).toEqual([
      { id: 'inf_1', periciaId: 'tecnologia', nivel: 8, texto: 'A fita ainda gira.' },
      { id: 'inf_2', periciaId: 'tecnologia', nivel: 12, texto: 'Alguém trocou a fita.' },
    ]);
  });

  it('só o mestre do caso lê os caminhos', async () => {
    const { a, caso } = await montar();
    const bia = pessoaLogada(a, 'Bia');
    const resposta = await a.inject({
      method: 'GET',
      url: `/api/campanhas/${caso}/escudo/caminhos`,
      cookies: bia.cookies,
    });
    expect(resposta.statusCode).toBeGreaterThanOrEqual(403);
  });
});

describe('passos do relógio: a pista que cada passo deixa, onde está e se dá para entregar', () => {
  it('as notas e o GET dos caminhos dizem a cena da pista e se ela está aberta na mesa', async () => {
    const { a, ana, caso, porao, comando, escudo } = await montar();
    const pistaDe = async (dados: object, cena?: string) => {
      const r = (
        await comando({ type: 'clue.create', texto: '', ...dados }, cena)
      ).json<CenaNoEscudo>();
      return (
        [...r.pistas, ...r.pistasDoCaso].find(
          (p) => p.titulo === (dados as { titulo: string }).titulo,
        )?.id ?? ''
      );
    };
    const naMesa = await pistaDe({ titulo: 'Fita', x: 50, y: 50 });
    const noPorao = await pistaDe({ titulo: 'Vela', x: 50, y: 50 }, porao);
    const doCaso = await pistaDe({ titulo: 'Bilhete' });
    const passo = (pistaId: string) => ({ texto: '', pista: { pistaId, rotulo: pistaId } });
    const notas = {
      ...modeloPadraoDoEscudo(),
      relogios: [
        {
          id: 'rel_1',
          titulo: 'A Membrana afina',
          segmentos: 4,
          preenchidos: 0,
          passos: [{ texto: 'As luzes piscam' }, passo(naMesa), passo(noPorao), passo(doCaso)],
        },
      ],
    };
    const salvo = await a.inject({
      method: 'PUT',
      url: `/api/campanhas/${caso}/escudo/notas`,
      cookies: ana.cookies,
      payload: notas,
    });
    expect(salvo.statusCode).toBe(200);
    const doPut = salvo.json<{ pistasDosPassos: PistasDosPassos }>().pistasDosPassos;
    expect(doPut[naMesa]).toMatchObject({ estado: 'pendente', texto: 'Fita', aberta: true });
    expect(doPut[noPorao]).toMatchObject({ mapaId: porao, cena: 'Porão', aberta: false });
    expect(doPut[doCaso]).toMatchObject({ mapaId: null, origem: 'Pista do caso', aberta: true });
    const { tamanhoDaMesa } = (await escudo(porao)) as Escudo & {
      tamanhoDaMesa: { largura: number; altura: number } | null;
    };
    expect(tamanhoDaMesa?.largura).toBeGreaterThan(0);

    expect((await comando({ type: 'map.activate', mapaId: porao })).statusCode).toBe(200);
    const relido = (
      await a.inject({
        method: 'GET',
        url: `/api/campanhas/${caso}/escudo/caminhos`,
        cookies: ana.cookies,
      })
    ).json<{ pistasDosPassos: PistasDosPassos }>().pistasDosPassos;
    expect(relido[noPorao]?.aberta).toBe(true);
    expect(relido[naMesa]?.aberta).toBe(false);
  });
});

describe('modo sessão: o Escudo sabe da sessão e dos tokens da cena', () => {
  it('traz a sessão aberta da mesa e os tokens da cena mostrada', async () => {
    const { porao, comando, escudo } = await montar();
    expect((await escudo()).sessao).toBeNull();
    expect((await comando({ type: 'session.start' })).statusCode).toBe(200);
    expect((await escudo()).sessao).toMatchObject({ numero: 1 });

    expect(
      (await comando({ type: 'token.create', nome: 'Vulto', x: 100, y: 100 })).statusCode,
    ).toBe(200);
    expect((await escudo()).tokens.map((t) => t.nome)).toEqual(['Vulto']);
    // Outra cena: os tokens dela (nenhum), e a sessão continua a da mesa.
    const doPorao = await escudo(porao);
    expect(doPorao.tokens).toEqual([]);
    expect(doPorao.sessao).toMatchObject({ numero: 1 });
  });
});
