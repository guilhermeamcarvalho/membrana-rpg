// A mesa de ponta a ponta: o servidor escutando numa porta e clientes Socket.IO de verdade.
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { io as conectarCliente, type Socket } from 'socket.io-client';
import {
  fichaDoDavi,
  ID_OP2,
  rngComSemente,
  type CampanhaNaLista,
  type ComandoDaMesa,
  type EventoDaMesa,
  type EventosDoCliente,
  type EventosDoServidor,
  type RecusaDaConexao,
  type RegistroDeTeste,
  type RespostaDoComando,
  type RespostaDoRegistro,
} from '@membrana/shared';
import { characters } from '../db/schema.ts';
import { appDeTeste, casoDeTeste, mapaDeTeste, pessoaLogada } from '../teste/apoio.ts';

type Cliente = Socket<EventosDoServidor, EventosDoCliente>;
type Pessoa = ReturnType<typeof pessoaLogada>;

let app: FastifyInstance | undefined;
const clientes: Cliente[] = [];
afterEach(async () => {
  for (const c of clientes.splice(0)) c.disconnect();
  await app?.close();
  app = undefined;
});

async function servidor() {
  app = await appDeTeste({ discord: null });
  await app.listen({ port: 0, host: '127.0.0.1' });
  const { port } = app.server.address() as AddressInfo;
  const caso = casoDeTeste(app);
  // Um mapa já na mesa: tokens, props e breu precisam de um mapa.
  const mapa = mapaDeTeste(app, caso.caso, { ativo: true });
  return { a: app, url: `http://127.0.0.1:${String(port)}`, mapa, ...caso };
}

/** Os eventos que chegaram a um cliente, com espera pelo próximo que satisfaça uma condição. */
interface Recebidos {
  cliente: Cliente;
  eventos: EventoDaMesa[];
  /** O primeiro evento (a partir do índice `desde`) que satisfaz a condição; espera se preciso. */
  esperar: (condicao: (e: EventoDaMesa) => boolean, desde?: number) => Promise<EventoDaMesa>;
  emitir: (comando: ComandoDaMesa | Record<string, unknown>) => Promise<RespostaDoComando>;
}

function abrir(
  url: string,
  pessoa: Pessoa | null,
  campanhaId: string | undefined,
  {
    origem,
    transporte = 'websocket',
  }: { origem?: string; transporte?: 'websocket' | 'polling' } = {},
): Recebidos {
  const cliente: Cliente = conectarCliente(url, {
    auth: campanhaId === undefined ? {} : { campanhaId },
    extraHeaders: {
      ...(pessoa && { cookie: `membrana_sessao=${pessoa.cookies.membrana_sessao}` }),
      ...(origem && { origin: origem }),
    },
    transports: [transporte],
    reconnection: false,
    forceNew: true,
  });
  clientes.push(cliente);
  const eventos: EventoDaMesa[] = [];
  const esperando: { condicao: (e: EventoDaMesa) => boolean; pronto: (e: EventoDaMesa) => void }[] =
    [];
  cliente.on('evt', (evento) => {
    eventos.push(evento);
    for (const espera of [...esperando]) {
      if (espera.condicao(evento)) {
        esperando.splice(esperando.indexOf(espera), 1);
        espera.pronto(evento);
      }
    }
  });
  return {
    cliente,
    eventos,
    esperar: (condicao, desde = 0) => {
      const ja = eventos.slice(desde).find(condicao);
      if (ja) return Promise.resolve(ja);
      return new Promise((pronto) => esperando.push({ condicao, pronto }));
    },
    emitir: (comando) => cliente.emitWithAck('cmd', comando as ComandoDaMesa),
  };
}

function conectado(r: Recebidos): Promise<void> {
  return new Promise((pronto, falha) => {
    r.cliente.once('connect', () => {
      pronto();
    });
    r.cliente.once('connect_error', falha);
  });
}

function recusado(r: Recebidos): Promise<RecusaDaConexao> {
  return new Promise((pronto, falha) => {
    r.cliente.once('connect', () => {
      falha(new Error('era para recusar a conexão'));
    });
    r.cliente.once('connect_error', (erro: Error & { data?: RecusaDaConexao }) => {
      if (erro.data) pronto(erro.data);
      else falha(erro);
    });
  });
}

const ehDo = (tipo: EventoDaMesa['type']) => (e: EventoDaMesa) => e.type === tipo;

describe('handshake', () => {
  it('sem cookie válido a conexão é recusada', async () => {
    const { url, caso } = await servidor();
    expect(await recusado(abrir(url, null, caso))).toEqual({
      codigo: 'NAO_AUTENTICADO',
      mensagem: 'Entre na sua conta para continuar.',
    });
    const falso = { id: 'x', nome: 'x', cookies: { membrana_sessao: 'inventado' } };
    expect((await recusado(abrir(url, falso, caso))).codigo).toBe('NAO_AUTENTICADO');
  });

  it('não membro não entra na sala, nem fica sabendo se o caso existe', async () => {
    const { url, caso, estranho, bia } = await servidor();
    const naoEncontrado = { codigo: 'CASO_NAO_ENCONTRADO', mensagem: 'Não encontramos este caso.' };
    expect(await recusado(abrir(url, estranho, caso))).toEqual(naoEncontrado);
    expect(await recusado(abrir(url, bia, 'cmp_que_nao_existe'))).toEqual(naoEncontrado);
    expect(await recusado(abrir(url, bia, undefined))).toEqual(naoEncontrado);
  });

  it('conexão vinda de outro site é recusada', async () => {
    const { url, caso, bia } = await servidor();
    expect((await recusado(abrir(url, bia, caso, { origem: 'https://outro.site' }))).codigo).toBe(
      'ORIGEM_INVALIDA',
    );
    await conectado(abrir(url, bia, caso, { origem: 'http://localhost:5173' }));
  });

  it('também conecta pelo polling (quando o WebSocket não passa)', async () => {
    const { url, caso, bia } = await servidor();
    const r = abrir(url, bia, caso, { transporte: 'polling' });
    await conectado(r);
    expect((await r.esperar(ehDo('mesa.estado'))).type).toBe('mesa.estado');
  });
});

describe('na sala', () => {
  it('quem entra recebe o estado do jeito que pode ver e a lista de quem está online', async () => {
    const { url, caso, ana, bia } = await servidor();
    const mestre = abrir(url, ana, caso);
    await conectado(mestre);
    const jogadora = abrir(url, bia, caso);
    await conectado(jogadora);

    const estado = await jogadora.esperar(ehDo('mesa.estado'));
    expect(estado).toMatchObject({ type: 'mesa.estado', estado: { papel: 'jogador' } });
    expect(estado).not.toHaveProperty('estado.guia');
    expect(await mestre.esperar(ehDo('mesa.estado'))).toHaveProperty('estado.guia', '');

    const comAsDuas = (e: EventoDaMesa) => e.type === 'presence.changed' && e.online.length === 2;
    for (const r of [mestre, jogadora]) {
      expect(await r.esperar(comAsDuas)).toMatchObject({
        online: [
          { id: ana.id, nome: 'Ana', papel: 'mestre', personagemId: null },
          { id: bia.id, nome: 'Bia', papel: 'jogador' },
        ],
      });
    }
  });

  it('o comando vale para todos; o autor recebe o ack', async () => {
    const { url, caso, ana, bia } = await servidor();
    const mestre = abrir(url, ana, caso);
    const jogadora = abrir(url, bia, caso);
    await Promise.all([conectado(mestre), conectado(jogadora)]);

    expect(await mestre.emitir({ type: 'token.create', nome: 'Vulto', x: 100, y: 100 })).toEqual({
      ok: true,
    });
    const criado = await jogadora.esperar(ehDo('token.changed'));
    if (criado.type !== 'token.changed' || !criado.token) throw new Error('sem token');

    expect(
      await mestre.emitir({ type: 'token.move', tokenId: criado.token.id, x: 300, y: 200 }),
    ).toEqual({ ok: true });
    expect(await jogadora.esperar(ehDo('token.moved'))).toMatchObject({ x: 300, y: 200 });
  });

  it('avisa o servidor (não a sala) de quem entra e de cada comando aceito', async () => {
    const { a, url, caso, bia } = await servidor();
    const avisos: { type: string; userId?: string; autorId?: string; tipos?: string[] }[] = [];
    a.mesa.ouvir((e) => {
      if (e.type === 'mesa.entrou') avisos.push({ type: e.type, userId: e.userId });
      if (e.type === 'mesa.comando') {
        avisos.push({ type: e.type, autorId: e.autorId, tipos: e.eventos.map((x) => x.type) });
      }
    });
    const jogadora = abrir(url, bia, caso);
    await conectado(jogadora);
    expect(await jogadora.emitir({ type: 'chat.send', texto: 'Oi' })).toEqual({ ok: true });
    await jogadora.esperar(ehDo('chat.message'));
    expect(avisos).toEqual([
      { type: 'mesa.entrou', userId: bia.id },
      { type: 'mesa.comando', autorId: bia.id, tipos: ['chat.message'] },
    ]);
    expect(jogadora.eventos.map((e) => e.type)).not.toContain('mesa.comando');
    expect(jogadora.eventos.map((e) => e.type)).not.toContain('mesa.entrou');
  });

  it('comando recusado volta só ao autor, com o motivo', async () => {
    const { url, caso, ana, bia } = await servidor();
    const mestre = abrir(url, ana, caso);
    const jogadora = abrir(url, bia, caso);
    await Promise.all([conectado(mestre), conectado(jogadora)]);
    await mestre.esperar(ehDo('mesa.estado'));

    expect(await jogadora.emitir({ type: 'mist.set', nivel: 20 })).toEqual({
      ok: false,
      motivo: 'Só o mestre mexe na névoa.',
    });
    expect(await jogadora.emitir({ type: 'token.move', tokenId: 'tok_1', x: -1, y: 0 })).toEqual({
      ok: false,
      motivo: 'A posição não pode ser negativa.',
    });
    // O próximo evento que o mestre vê é o da névoa que ele mesmo mudou: nada vazou antes.
    await mestre.emitir({ type: 'mist.set', nivel: 20 });
    const depoisDoEstado = mestre.eventos.filter((e) => e.type !== 'presence.changed');
    expect(depoisDoEstado.map((e) => e.type)).toEqual(['mesa.estado', 'mist.changed']);
  });

  it('o jogador não recebe o token oculto', async () => {
    const { url, caso, ana, bia } = await servidor();
    const mestre = abrir(url, ana, caso);
    const jogadora = abrir(url, bia, caso);
    await Promise.all([conectado(mestre), conectado(jogadora)]);

    await mestre.emitir({ type: 'token.create', nome: 'Sombra', x: 1, y: 1, oculto: true });
    await mestre.emitir({ type: 'mist.set', nivel: 20 });
    await jogadora.esperar(ehDo('mist.changed'));
    expect(mestre.eventos.some((e) => e.type === 'token.changed')).toBe(true);
    expect(JSON.stringify(jogadora.eventos)).not.toContain('Sombra');
  });

  it('os eventos chegam na ordem da sequência', async () => {
    const { url, caso, ana, bia } = await servidor();
    const mestre = abrir(url, ana, caso);
    const jogadora = abrir(url, bia, caso);
    await Promise.all([conectado(mestre), conectado(jogadora)]);
    await jogadora.esperar(ehDo('mesa.estado'));

    const pedidos = Array.from({ length: 20 }, (_, i) =>
      mestre.emitir({ type: 'mist.set', nivel: i + 1 }),
    );
    await Promise.all(pedidos);
    await jogadora.esperar((e) => e.type === 'mist.changed' && e.nivel === 20);

    const seqs = jogadora.eventos.map((e) => e.seq);
    expect(seqs).toEqual([...seqs].sort((a, b) => a - b));
    const niveis = jogadora.eventos.flatMap((e) => (e.type === 'mist.changed' ? [e.nivel] : []));
    expect(niveis).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  });

  it('ao voltar de uma queda, recebe o estado completo', async () => {
    const { url, caso, ana, bia } = await servidor();
    const mestre = abrir(url, ana, caso);
    await conectado(mestre);
    await mestre.emitir({ type: 'token.create', nome: 'Vulto', x: 10, y: 10 });

    const primeira = abrir(url, bia, caso);
    await conectado(primeira);
    primeira.cliente.disconnect();
    await mestre.emitir({ type: 'mist.set', nivel: 30 });

    const segunda = abrir(url, bia, caso);
    await conectado(segunda);
    expect(await segunda.esperar(ehDo('mesa.estado'))).toMatchObject({
      estado: { tokens: [{ nome: 'Vulto' }], nevoa: 30 },
    });
  });

  it('ficha editada numa rota HTTP chega à sala com número de sequência', async () => {
    const { a, url, caso, davi, bia } = await servidor();
    const jogadora = abrir(url, bia, caso);
    await conectado(jogadora);
    await jogadora.esperar(ehDo('mesa.estado'));

    a.mesa.emitir({
      type: 'character.changed',
      campanhaId: caso,
      personagemId: davi,
      removido: false,
    });
    const evento = await jogadora.esperar(ehDo('character.changed'));
    expect(evento).toMatchObject({ personagemId: davi, removido: false });
    expect(evento.seq).toBeGreaterThan(0);
  });

  it('board.ping chega tanto para quem marcou quanto para os outros na sala', async () => {
    const { url, caso, ana, bia } = await servidor();
    const mestre = abrir(url, ana, caso);
    const jogadora = abrir(url, bia, caso);
    await Promise.all([conectado(mestre), conectado(jogadora)]);

    expect(await jogadora.emitir({ type: 'board.ping', x: 180, y: 240 })).toEqual({ ok: true });
    const [noMestre, naJogadora] = await Promise.all([
      mestre.esperar(ehDo('board.pinged')),
      jogadora.esperar(ehDo('board.pinged')),
    ]);
    expect(noMestre).toMatchObject({ type: 'board.pinged', autorId: bia.id, x: 180, y: 240 });
    expect(naJogadora).toMatchObject({ type: 'board.pinged', autorId: bia.id, x: 180, y: 240 });
  });
});

describe('Mesa aberta na Central', () => {
  it('a mesa fica aberta enquanto o mestre está conectado', async () => {
    const { a, url, caso, ana, bia } = await servidor();
    const aberta = async () => {
      const r = await a.inject({ method: 'GET', url: '/api/campanhas', cookies: bia.cookies });
      return r.json<{ campanhas: CampanhaNaLista[] }>().campanhas[0]?.mesaAbertaDesde ?? null;
    };
    expect(await aberta()).toBeNull();

    // Só a jogadora na mesa: ainda não está aberta.
    const jogadora = abrir(url, bia, caso);
    await conectado(jogadora);
    expect(await aberta()).toBeNull();

    const mestre = abrir(url, ana, caso);
    await conectado(mestre);
    await jogadora.esperar((e) => e.type === 'presence.changed' && e.online.length === 2);
    const desde = await aberta();
    expect(desde).not.toBeNull();
    expect(Date.now() - new Date(desde ?? 0).getTime()).toBeLessThan(5000);

    const marca = jogadora.eventos.length;
    mestre.cliente.disconnect();
    await jogadora.esperar((e) => e.type === 'presence.changed' && e.online.length === 1, marca);
    expect(await aberta()).toBeNull();
  });
});

describe('ao fechar o servidor', () => {
  it('derruba as conexões sem ficar preso; o cliente vai tentar reconectar', async () => {
    const { a, url, caso, ana, bia } = await servidor();
    const mestre = abrir(url, ana, caso);
    const jogadora = abrir(url, bia, caso);
    await Promise.all([conectado(mestre), conectado(jogadora)]);

    const caiu = new Promise<string>((pronto) => {
      jogadora.cliente.once('disconnect', pronto);
    });
    await a.close();
    app = undefined;
    // Queda de transporte, não "o servidor desconectou você": o cliente tenta voltar sozinho.
    expect(await caiu).toBe('transport close');
  });
});

describe('troca de mapa', () => {
  it('trocar o mapa troca para todos ao mesmo tempo, com o mesmo número', async () => {
    const { a, url, caso, ana, bia, caio } = await servidor();
    const porao = mapaDeTeste(a, caso, { nome: 'Porão', largura: 800, altura: 600 });
    const pessoas = [abrir(url, ana, caso), abrir(url, bia, caso), abrir(url, caio, caso)];
    await Promise.all(pessoas.map(conectado));
    await Promise.all(pessoas.map((p) => p.esperar(ehDo('mesa.estado'))));
    const marcas = pessoas.map((p) => p.eventos.length);

    expect(await pessoas[0]?.emitir({ type: 'map.activate', mapaId: porao.id })).toEqual({
      ok: true,
    });
    const recebidos = await Promise.all(
      pessoas.map((p, i) =>
        p.esperar((e) => e.type === 'mesa.estado' && e.estado.mapa?.id === porao.id, marcas[i]),
      ),
    );
    const seqs = new Set(recebidos.map((e) => e.seq));
    expect(seqs.size).toBe(1);
    for (const evento of recebidos) {
      expect(evento).toMatchObject({ estado: { mapa: { nome: 'Porão', largura: 800 } } });
    }
  });
});

describe('caso excluído', () => {
  it('quem está na mesa recebe o aviso e é desconectado, sem tentar voltar', async () => {
    const { a, url, caso, ana, bia } = await servidor();
    const jogadora = abrir(url, bia, caso);
    await conectado(jogadora);
    await jogadora.esperar(ehDo('mesa.estado'));
    const caiu = new Promise<string>((pronto) => {
      jogadora.cliente.once('disconnect', pronto);
    });

    const r = await a.inject({
      method: 'DELETE',
      url: `/api/campanhas/${caso}`,
      cookies: ana.cookies,
      payload: { nome: 'O Sinal de Santa Ermida' },
    });
    expect(r.statusCode).toBe(204);
    expect(await jogadora.esperar(ehDo('campaign.deleted'))).toMatchObject({ campanhaId: caso });
    expect(await caiu).toBe('io server disconnect');

    // E não entra de novo: o caso não existe mais.
    expect((await recusado(abrir(url, bia, caso))).codigo).toBe('CASO_NAO_ENCONTRADO');
  });
});

describe('arrasto', () => {
  it('os outros veem o arrasto; quem arrasta não recebe o próprio eco', async () => {
    const { url, caso, ana, bia } = await servidor();
    const mestre = abrir(url, ana, caso);
    const jogadora = abrir(url, bia, caso);
    await Promise.all([conectado(mestre), conectado(jogadora)]);
    await mestre.emitir({ type: 'token.create', nome: 'Vulto', x: 100, y: 100 });
    const criado = await mestre.esperar(ehDo('token.changed'));
    if (criado.type !== 'token.changed' || !criado.token) throw new Error('sem token');

    await mestre.emitir({ type: 'token.drag', tokenId: criado.token.id, x: 150, y: 120 });
    await mestre.emitir({ type: 'mist.set', nivel: 20 });
    expect(await jogadora.esperar(ehDo('token.dragging'))).toMatchObject({ x: 150, y: 120 });
    await mestre.esperar(ehDo('mist.changed'));
    expect(mestre.eventos.some((e) => e.type === 'token.dragging')).toBe(false);
  });
});

describe('dados, testes, chat e registro da sessão', () => {
  it('rolagem secreta e sussurro não chegam aos outros jogadores nem pelo registro HTTP', async () => {
    const { a, url, caso, ana, bia, caio } = await servidor();
    const mestre = abrir(url, ana, caso);
    const jBia = abrir(url, bia, caso);
    const jCaio = abrir(url, caio, caso);
    await Promise.all([conectado(mestre), conectado(jBia), conectado(jCaio)]);
    await Promise.all([mestre, jBia, jCaio].map((p) => p.esperar(ehDo('mesa.estado'))));

    expect(await mestre.emitir({ type: 'dice.roll', expressao: 'd20', secreta: true })).toEqual({
      ok: true,
    });
    expect(
      await mestre.emitir({ type: 'chat.send', texto: 'Segredo para Bia', para: bia.id }),
    ).toEqual({ ok: true });
    expect(await mestre.emitir({ type: 'chat.send', texto: 'Boa noite a todos' })).toEqual({
      ok: true,
    });

    await jCaio.esperar((e) => e.type === 'chat.message' && e.texto === 'Boa noite a todos');
    expect(jCaio.eventos.some((e) => e.type === 'dice.rolled')).toBe(false);
    expect(JSON.stringify(jCaio.eventos)).not.toContain('Segredo para Bia');
    expect(JSON.stringify(jBia.eventos)).toContain('Segredo para Bia');

    // Ao recarregar a página (GET /api/campanhas/:id/registro), cada pessoa só vê o que pode.
    const rCaio = await a.inject({
      method: 'GET',
      url: `/api/campanhas/${caso}/registro`,
      cookies: caio.cookies,
    });
    expect(rCaio.statusCode).toBe(200);
    const regCaio = rCaio.json<RespostaDoRegistro>();
    expect(regCaio.eventos.map((e) => e.type)).toEqual(['chat.message']);
    expect(JSON.stringify(regCaio)).not.toContain('Segredo para Bia');

    const rMestre = await a.inject({
      method: 'GET',
      url: `/api/campanhas/${caso}/registro`,
      cookies: ana.cookies,
    });
    expect(rMestre.json<RespostaDoRegistro>().eventos).toHaveLength(3);
  });

  it('o mesmo teste dá exatamente o mesmo resultado pela ficha HTTP e pela mesa', async () => {
    const appFicha = await appDeTeste({ discord: null, sorteio: rngComSemente(99) });
    await appFicha.ready();
    const casoFicha = casoDeTeste(appFicha);
    const viaHttp = await appFicha.inject({
      method: 'POST',
      url: `/api/personagens/${casoFicha.davi}/testes`,
      cookies: casoFicha.bia.cookies,
      payload: { periciaId: 'maquinas', impeto: true, habilidades: ['gambiarra'] },
    });
    const testeHttp = viaHttp.json<{ teste: RegistroDeTeste }>().teste;
    await appFicha.close();

    app = await appDeTeste({ discord: null, sorteio: rngComSemente(99) });
    await app.listen({ port: 0, host: '127.0.0.1' });
    const { port } = app.server.address() as AddressInfo;
    const casoMesa = casoDeTeste(app);
    const jBia = abrir(`http://127.0.0.1:${String(port)}`, casoMesa.bia, casoMesa.caso);
    const jCaio = abrir(`http://127.0.0.1:${String(port)}`, casoMesa.caio, casoMesa.caso);
    await Promise.all([conectado(jBia), conectado(jCaio)]);

    expect(
      await jBia.emitir({
        type: 'test.resolve',
        personagemId: casoMesa.davi,
        periciaId: 'maquinas',
        impeto: true,
        habilidades: ['gambiarra'],
      }),
    ).toEqual({ ok: true });

    // A Bia é a dona: recebe pela mesa o mesmo que a rota HTTP devolveu a ela.
    const evtBia = await jBia.esperar(ehDo('test.resolved'));
    const evtCaio = await jCaio.esperar(ehDo('test.resolved'));
    await jCaio.esperar(ehDo('character.changed'));
    if (evtBia.type !== 'test.resolved' || evtCaio.type !== 'test.resolved') {
      throw new Error('esperava test.resolved');
    }

    expect(evtBia.registro.resultado).toEqual(testeHttp.resultado);
    expect(evtBia.registro.efeitos).toEqual(testeHttp.efeitos);
    expect(evtBia.registro.falhaCritica).toEqual(testeHttp.falhaCritica);
    // O Caio vê o mesmo total, sem os efeitos do personagem alheio.
    expect(evtCaio.registro.resultado).toEqual(testeHttp.resultado);
    expect(evtCaio.registro.efeitos).toEqual([]);
  });
});

describe('dois clientes e latência (#78, #80)', () => {
  it('movimento chega ao outro cliente e mover token alheio é recusado', async () => {
    const { url, caso, ana, bia, caio, davi } = await servidor();
    const mestre = abrir(url, ana, caso);
    const jBia = abrir(url, bia, caso);
    const jCaio = abrir(url, caio, caso);
    await Promise.all([conectado(mestre), conectado(jBia), conectado(jCaio)]);
    await Promise.all([mestre, jBia, jCaio].map((p) => p.esperar(ehDo('mesa.estado'))));

    expect(
      await mestre.emitir({
        type: 'token.create',
        nome: 'Davi',
        x: 100,
        y: 100,
        personagemId: davi,
      }),
    ).toEqual({ ok: true });
    const criado = await jBia.esperar(ehDo('token.changed'));
    if (criado.type !== 'token.changed' || !criado.token) throw new Error('esperava token');
    const tokenId = criado.token.id;

    // Bia move o próprio token: mestre e Caio recebem token.moved.
    expect(await jBia.emitir({ type: 'token.move', tokenId, x: 220, y: 180 })).toEqual({
      ok: true,
    });
    const [noMestre, noCaio] = await Promise.all([
      mestre.esperar((e) => e.type === 'token.moved' && e.tokenId === tokenId),
      jCaio.esperar((e) => e.type === 'token.moved' && e.tokenId === tokenId),
    ]);
    expect(noMestre).toMatchObject({ x: 220, y: 180 });
    expect(noCaio).toMatchObject({ x: 220, y: 180 });

    // Caio não pode mover o token de Bia.
    const recusadoCaio = await jCaio.emitir({ type: 'token.move', tokenId, x: 300, y: 300 });
    expect(recusadoCaio.ok).toBe(false);
  });

  it('destino no breu é recusado e NPC entrando ou saindo do breu some e reaparece', async () => {
    const { url, caso, ana, bia, davi } = await servidor();
    const mestre = abrir(url, ana, caso);
    const jogadora = abrir(url, bia, caso);
    await Promise.all([conectado(mestre), conectado(jogadora)]);
    await Promise.all([mestre, jogadora].map((p) => p.esperar(ehDo('mesa.estado'))));

    await mestre.emitir({ type: 'token.create', nome: 'Davi', x: 100, y: 100, personagemId: davi });
    await mestre.emitir({ type: 'token.create', nome: 'Vulto', x: 150, y: 150 });
    const criadoDavi = await jogadora.esperar(
      (e) => e.type === 'token.changed' && e.token?.nome === 'Davi',
    );
    const criadoVulto = await jogadora.esperar(
      (e) => e.type === 'token.changed' && e.token?.nome === 'Vulto',
    );
    if (
      criadoDavi.type !== 'token.changed' ||
      !criadoDavi.token ||
      criadoVulto.type !== 'token.changed' ||
      !criadoVulto.token
    ) {
      throw new Error('esperava tokens');
    }

    // Mestre cobre a metade direita com breu.
    expect(
      await mestre.emitir({
        type: 'darkness.add',
        forma: { tipo: 'retangulo', x: 400, y: 0, largura: 400, altura: 600 },
      }),
    ).toEqual({ ok: true });
    await jogadora.esperar(ehDo('darkness.changed'));

    // Jogadora tenta mover o próprio token para dentro do breu: recusado.
    const fora = await jogadora.emitir({
      type: 'token.move',
      tokenId: criadoDavi.token.id,
      x: 500,
      y: 200,
    });
    expect(fora.ok).toBe(false);

    // Mestre move NPC para o breu -> jogadora recebe token: null; tira -> recebe o token de volta.
    const antesDeSumir = jogadora.eventos.length;
    await mestre.emitir({ type: 'token.move', tokenId: criadoVulto.token.id, x: 500, y: 200 });
    expect(
      await jogadora.esperar(
        (e) => e.type === 'token.changed' && e.tokenId === criadoVulto.token?.id,
        antesDeSumir,
      ),
    ).toMatchObject({ token: null });

    const antesDeVoltar = jogadora.eventos.length;
    await mestre.emitir({ type: 'token.move', tokenId: criadoVulto.token.id, x: 180, y: 180 });
    expect(
      await jogadora.esperar(
        (e) => e.type === 'token.changed' && e.tokenId === criadoVulto.token?.id,
        antesDeVoltar,
      ),
    ).toMatchObject({ token: { nome: 'Vulto', x: 180, y: 180 } });
  });

  it('a névoa sincroniza entre mestre e jogador em tempo real e na reconexão', async () => {
    const { url, caso, ana, bia } = await servidor();
    const mestre = abrir(url, ana, caso);
    const jogadora = abrir(url, bia, caso);
    await Promise.all([conectado(mestre), conectado(jogadora)]);
    await Promise.all([mestre, jogadora].map((p) => p.esperar(ehDo('mesa.estado'))));

    // Névoa muda ao vivo para todos.
    expect(await mestre.emitir({ type: 'mist.set', nivel: 65 })).toEqual({ ok: true });
    expect(await jogadora.esperar(ehDo('mist.changed'))).toMatchObject({ nivel: 65 });

    // Reconexão recebe a névoa atualizada no mesa.estado.
    jogadora.cliente.disconnect();
    const reconectada = abrir(url, bia, caso);
    await conectado(reconectada);
    expect(await reconectada.esperar(ehDo('mesa.estado'))).toMatchObject({
      estado: { nevoa: 65 },
    });
  });

  it('latência de movimento entre dois clientes fica abaixo de 200 ms', async () => {
    const { url, caso, ana, bia, davi } = await servidor();
    const mestre = abrir(url, ana, caso);
    const jogadora = abrir(url, bia, caso);
    await Promise.all([conectado(mestre), conectado(jogadora)]);
    await Promise.all([mestre, jogadora].map((p) => p.esperar(ehDo('mesa.estado'))));

    await mestre.emitir({ type: 'token.create', nome: 'Davi', x: 80, y: 80, personagemId: davi });
    const criado = await jogadora.esperar(ehDo('token.changed'));
    if (criado.type !== 'token.changed' || !criado.token) throw new Error('esperava token');

    const amostras: number[] = [];
    for (let i = 1; i <= 5; i++) {
      const inicio = performance.now();
      const espera = mestre.esperar((e) => e.type === 'token.moved' && e.x === 80 + i * 20);
      expect(
        await jogadora.emitir({
          type: 'token.move',
          tokenId: criado.token.id,
          x: 80 + i * 20,
          y: 80,
        }),
      ).toEqual({ ok: true });
      await espera;
      amostras.push(performance.now() - inicio);
    }

    const media = amostras.reduce((s, v) => s + v, 0) / amostras.length;
    expect(media).toBeLessThan(200);
    expect(Math.max(...amostras)).toBeLessThan(200);
  });

  it('editar sala ou ponto de interesse no Escudo atualiza a mesa ao vivo sem vazar segredos (#82, #83)', async () => {
    const { a, url, caso, ana, bia } = await servidor();
    const mestre = abrir(url, ana, caso);
    const jogadora = abrir(url, bia, caso);
    await Promise.all([conectado(mestre), conectado(jogadora)]);
    await Promise.all([mestre, jogadora].map((p) => p.esperar(ehDo('mesa.estado'))));

    // Criar sala via HTTP do Escudo: só o mestre recebe `room.updated`.
    const resSala = await a.inject({
      method: 'POST',
      url: `/api/campanhas/${caso}/escudo/comandos`,
      cookies: ana.cookies,
      payload: {
        type: 'room.create',
        nome: 'Estúdio B',
        area: [
          { x: 0, y: 0 },
          { x: 200, y: 0 },
          { x: 200, y: 200 },
        ],
        notasMestre: 'SEGREDO-SALA',
      },
    });
    expect(resSala.statusCode).toBe(200);
    const evtSala = await mestre.esperar(ehDo('room.updated'));
    expect(evtSala).toMatchObject({ sala: { nome: 'Estúdio B', notasMestre: 'SEGREDO-SALA' } });

    // Criar POI via HTTP do Escudo: mestre recebe tudo; jogadora recebe só resumo sem contextoMestre.
    const resPoi = await a.inject({
      method: 'POST',
      url: `/api/campanhas/${caso}/escudo/comandos`,
      cookies: ana.cookies,
      payload: {
        type: 'poi.create',
        nome: 'Mesa de som',
        x: 120,
        y: 140,
        contextoMestre: 'SEGREDO-POI',
      },
    });
    expect(resPoi.statusCode).toBe(200);
    const poiId = resPoi.json<{ pois: { id: string }[] }>().pois[0]?.id ?? '';

    const [poiMestre, poiJogadora] = await Promise.all([
      mestre.esperar(ehDo('poi.changed')),
      jogadora.esperar(ehDo('poi.changed')),
    ]);
    expect(poiMestre).toMatchObject({
      poi: { nome: 'Mesa de som', contextoMestre: 'SEGREDO-POI' },
    });
    expect(poiJogadora).toMatchObject({ poi: { id: poiId, numero: 1, nome: 'Mesa de som' } });
    expect(JSON.stringify(jogadora.eventos)).not.toContain('SEGREDO-SALA');
    expect(JSON.stringify(jogadora.eventos)).not.toContain('SEGREDO-POI');

    // Editar nome no Escudo muda na mesa na hora.
    const resEdicao = await a.inject({
      method: 'POST',
      url: `/api/campanhas/${caso}/escudo/comandos`,
      cookies: ana.cookies,
      payload: { type: 'poi.update', poiId, nome: 'Gravador de rolo' },
    });
    expect(resEdicao.statusCode).toBe(200);
    expect(
      await jogadora.esperar((e) => e.type === 'poi.changed' && e.poi?.nome === 'Gravador de rolo'),
    ).toBeDefined();
  });
});

describe('troca de personagem com a mesa aberta', () => {
  it('o jogador passa a ver o inventário do personagem novo sem precisar reconectar', async () => {
    const { a, url, caso, ana, caio } = await servidor();
    const { id: sombra } = a.db
      .insert(characters)
      .values({ ownerId: caio.id, campaignId: caso, systemId: ID_OP2, ficha: fichaDoDavi() })
      .returning({ id: characters.id })
      .get();
    const mestre = abrir(url, ana, caso);
    const jogador = abrir(url, caio, caso);
    await Promise.all([conectado(mestre), conectado(jogador)]);
    await jogador.esperar(ehDo('mesa.estado'));

    await mestre.emitir({ type: 'clue.create', titulo: 'Fita', texto: 'Chiado', x: 10, y: 10 });
    const pistaId = a.mesas.obter(caso).estado.pistas[0]?.id ?? '';
    await mestre.emitir({ type: 'clue.send', pistaId, personagemId: sombra });

    const desde = jogador.eventos.length;
    const r = await a.inject({
      method: 'PUT',
      url: `/api/campanhas/${caso}/meu-personagem`,
      cookies: caio.cookies,
      payload: { personagemId: sombra },
    });
    expect(r.statusCode).toBe(200);

    const novo = await jogador.esperar(ehDo('mesa.estado'), desde);
    expect(novo).toMatchObject({ estado: { inventario: [{ pistaId, titulo: 'Fita' }] } });
    // Daqui em diante, os eventos do personagem novo chegam a ele.
    await mestre.emitir({ type: 'clue.update', pistaId, texto: 'Chiado e uma voz' });
    expect(
      await jogador.esperar(
        (e) => e.type === 'clue.received' && e.item.texto === 'Chiado e uma voz',
      ),
    ).toBeDefined();
  });
});

describe('limite de comandos por conexão', () => {
  it('spam de chat é cortado com aviso; a sala não recebe o excesso', async () => {
    const { url, caso, bia, caio } = await servidor();
    const spam = abrir(url, bia, caso);
    const outro = abrir(url, caio, caso);
    await Promise.all([conectado(spam), conectado(outro)]);

    const respostas = await Promise.all(
      Array.from({ length: 80 }, (_, i) =>
        spam.emitir({ type: 'chat.send', texto: `oi ${String(i)}` }),
      ),
    );

    const recusadas = respostas.filter((r) => !r.ok);
    expect(recusadas.length).toBeGreaterThan(0);
    expect(recusadas[0]).toEqual({
      ok: false,
      motivo: 'Muitas ações seguidas. Espere um instante.',
    });
    const aceitas = respostas.length - recusadas.length;
    await outro.esperar((e) => e.type === 'chat.message' && e.texto === 'oi 0');
    expect(outro.eventos.filter((e) => e.type === 'chat.message').length).toBeLessThanOrEqual(
      aceitas,
    );
  });
});

describe('grupo dividido (#233)', () => {
  it('cada um recebe só a sua cena: o porão não vaza para quem ficou na rua', async () => {
    const { a, url, caso, ana, bia, caio } = await servidor();
    const porao = mapaDeTeste(a, caso, { nome: 'Porão', largura: 1000, altura: 800 });
    const mestre = abrir(url, ana, caso);
    const daBia = abrir(url, bia, caso);
    const doCaio = abrir(url, caio, caso);
    await Promise.all([conectado(mestre), conectado(daBia), conectado(doCaio)]);

    const criou = await mestre.emitir({
      type: 'portal.create',
      destinoMapaId: porao.id,
      rotulo: 'Escada',
      x: 300,
      y: 400,
      acesso: 'livre',
    });
    expect(criou).toEqual({ ok: true });
    const evento = await daBia.esperar(ehDo('portal.changed'));
    if (evento.type !== 'portal.changed' || !evento.passagem) throw new Error('sem passagem');
    expect(await mestre.emitir({ type: 'group.split', ativo: true })).toEqual({ ok: true });

    const antes = daBia.eventos.length;
    expect(await daBia.emitir({ type: 'portal.enter', passagemId: evento.passagem.id })).toEqual({
      ok: true,
    });
    const cenaDaBia = await daBia.esperar(ehDo('mesa.estado'), antes);
    expect(cenaDaBia).toMatchObject({ estado: { mapa: { id: porao.id } } });
    // O Caio fica sabendo que alguém mudou de cena (e perde o token do Davi da vista).
    const ligou = await doCaio.esperar(ehDo('group.scenesChanged'));
    await doCaio.esperar(ehDo('group.scenesChanged'), doCaio.eventos.indexOf(ligou) + 1);

    // No porão, a Bia aponta no mapa: o Caio, na rua, não recebe; a conversa chega a todos.
    const doCaioAntes = doCaio.eventos.length;
    expect(await daBia.emitir({ type: 'board.ping', x: 10, y: 10 })).toEqual({ ok: true });
    expect(await daBia.emitir({ type: 'chat.send', texto: 'Desci.' })).toEqual({ ok: true });
    const conversa = await doCaio.esperar(ehDo('chat.message'), doCaioAntes);
    expect(conversa).toMatchObject({ cena: { id: porao.id, nome: 'Porão' } });
    expect(doCaio.eventos.slice(doCaioAntes).map((e) => e.type)).toEqual(['chat.message']);
  });
});
