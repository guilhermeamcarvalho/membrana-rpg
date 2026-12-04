// Dossiê do caso (4.05 a 4.08): sessões abertas pelo mestre na mesa, diário, objetivos, quadro de
// pistas, linha do tempo e o resumo da Central.
import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import {
  SESSOES_POR_PAGINA_DO_DIARIO,
  TRECHOS_POR_PAGINA_DA_LINHA,
  type ComandoDaMesa,
  type ObjetivoDoCaso,
  type RespostaDaLinhaDoTempo,
  type RespostaDoDiario,
  type RespostaDoQuadro,
  type RespostaDosResumos,
} from '@membrana/shared';
import { appDeTeste, casoDeTeste, mapaDeTeste } from '../../teste/apoio.ts';

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function montar() {
  app = await appDeTeste({ discord: null });
  await app.ready();
  const caso = casoDeTeste(app);
  mapaDeTeste(app, caso.caso, { ativo: true });
  const a = app;
  const mesa = () => a.mesas.obter(caso.caso);
  /** Um comando na mesa ao vivo, como se viesse do socket; falha no teste se for recusado. */
  const naMesa = (quem: { id: string }, comando: ComandoDaMesa) => {
    const r = mesa().aplicar(quem, comando);
    if (!r.ok) throw new Error(r.motivo);
    return r;
  };
  type Pessoa = (typeof caso)['ana'];
  const pedir = (
    quem: Pessoa,
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    caminho: string,
    payload?: unknown,
  ) =>
    a.inject({
      method,
      url: `/api/campanhas/${caso.caso}${caminho}`,
      cookies: quem.cookies,
      ...(payload !== undefined && { payload: payload as object }),
    });
  return { a, ...caso, mesa, naMesa, pedir };
}

/** Uma pista que a Bia (Davi) recebeu do mestre e apresentou ao grupo. */
function pistaApresentada(m: Awaited<ReturnType<typeof montar>>, titulo: string) {
  m.naMesa(m.ana, { type: 'clue.create', titulo, texto: 'Chiado', x: 10, y: 10 });
  const pistaId = m.mesa().estado.pistas.at(-1)?.id ?? '';
  m.naMesa(m.ana, { type: 'clue.send', pistaId, personagemId: m.davi });
  m.naMesa(m.bia, { type: 'clue.present', pistaId });
  return pistaId;
}

describe('sessões de jogo na mesa', () => {
  it('só o mestre abre e encerra; a numeração continua de onde parou', async () => {
    const m = await montar();
    expect(m.mesa().aplicar(m.bia, { type: 'session.start' })).toMatchObject({
      ok: false,
      motivo: 'Só o mestre abre e encerra a sessão.',
    });
    m.naMesa(m.ana, { type: 'session.start' });
    expect(m.mesa().aplicar(m.ana, { type: 'session.start' })).toMatchObject({ ok: false });
    m.naMesa(m.ana, { type: 'session.end' });
    expect(m.mesa().aplicar(m.ana, { type: 'session.end' })).toMatchObject({
      ok: false,
      motivo: 'Nenhuma sessão aberta agora.',
    });
    const { eventos } = m.naMesa(m.ana, { type: 'session.start' });
    expect(eventos[0]).toMatchObject({ type: 'session.started', sessao: { numero: 2 } });
  });
});

describe('diário', () => {
  it('cada um vê a própria nota; o resumo do mestre só aparece para todos depois de publicado', async () => {
    const m = await montar();
    m.naMesa(m.ana, { type: 'session.start' });
    m.naMesa(m.ana, { type: 'session.end' });

    expect((await m.pedir(m.bia, 'PUT', '/diario/1/nota', { texto: 'Anselmo?' })).statusCode).toBe(
      200,
    );
    expect(
      (await m.pedir(m.bia, 'PUT', '/diario/1/resumo', { texto: 'Eu mando' })).statusCode,
    ).toBe(403);
    await m.pedir(m.ana, 'PUT', '/diario/1/resumo', { texto: 'O grupo achou a fita.' });

    const daBia = (await m.pedir(m.bia, 'GET', '/diario')).json<RespostaDoDiario>();
    expect(daBia.sessoes).toHaveLength(1);
    expect(daBia.sessoes[0]).toMatchObject({
      numero: 1,
      minhaNota: { texto: 'Anselmo?' },
      resumo: null,
    });
    // A nota da Bia é dela: o Caio não vê.
    const doCaio = (await m.pedir(m.caio, 'GET', '/diario')).json<RespostaDoDiario>();
    expect(doCaio.sessoes[0]?.minhaNota).toBeNull();
    // O mestre vê o rascunho.
    const daAna = (await m.pedir(m.ana, 'GET', '/diario')).json<RespostaDoDiario>();
    expect(daAna.sessoes[0]?.resumo).toMatchObject({
      texto: 'O grupo achou a fita.',
      publicadoEm: null,
    });

    expect(
      (await m.pedir(m.ana, 'POST', '/diario/1/publicar', { publicado: true })).statusCode,
    ).toBe(200);
    const depois = (await m.pedir(m.bia, 'GET', '/diario')).json<RespostaDoDiario>();
    expect(depois.sessoes[0]?.resumo?.texto).toBe('O grupo achou a fita.');
  });

  it('sessão que não existe é 404; quem não é do caso não lê', async () => {
    const m = await montar();
    expect((await m.pedir(m.bia, 'PUT', '/diario/9/nota', { texto: 'x' })).statusCode).toBe(404);
    expect((await m.pedir(m.estranho, 'GET', '/diario')).statusCode).toBe(404);
  });

  it('não publica resumo vazio', async () => {
    const m = await montar();
    m.naMesa(m.ana, { type: 'session.start' });
    const r = await m.pedir(m.ana, 'POST', '/diario/1/publicar', { publicado: true });
    expect(r.statusCode).toBe(400);
    expect(r.json<{ erro: { codigo: string } }>().erro.codigo).toBe('RESUMO_VAZIO');
  });
});

describe('objetivos', () => {
  it('o mestre cria, marca e apaga; o jogador só lê', async () => {
    const m = await montar();
    expect((await m.pedir(m.bia, 'POST', '/objetivos', { texto: 'x' })).statusCode).toBe(403);
    const criado = await m.pedir(m.ana, 'POST', '/objetivos', { texto: 'Achar Anselmo' });
    expect(criado.statusCode).toBe(201);
    const { objetivo } = criado.json<{ objetivo: ObjetivoDoCaso }>();

    await m.pedir(m.ana, 'PATCH', `/objetivos/${objetivo.id}`, { feito: true });
    const lidos = (await m.pedir(m.bia, 'GET', '/objetivos')).json<{
      objetivos: ObjetivoDoCaso[];
    }>();
    expect(lidos.objetivos).toEqual([{ id: objetivo.id, texto: 'Achar Anselmo', feito: true }]);

    expect((await m.pedir(m.bia, 'DELETE', `/objetivos/${objetivo.id}`)).statusCode).toBe(403);
    expect((await m.pedir(m.ana, 'DELETE', `/objetivos/${objetivo.id}`)).statusCode).toBe(204);
    expect(
      (await m.pedir(m.ana, 'GET', '/objetivos')).json<{ objetivos: unknown[] }>().objetivos,
    ).toEqual([]);
  });
});

describe('quadro de pistas', () => {
  it('só as pistas apresentadas; posições, barbantes e anotações ficam salvos', async () => {
    const m = await montar();
    const fita = pistaApresentada(m, 'Fita 33');
    const recorte = pistaApresentada(m, 'Recorte de jornal');
    // Guardada, mas não apresentada: fica fora do quadro.
    m.naMesa(m.ana, { type: 'clue.create', titulo: 'Segredo', texto: '', x: 1, y: 1 });
    const segredo = m.mesa().estado.pistas.at(-1)?.id ?? '';
    m.naMesa(m.ana, { type: 'clue.send', pistaId: segredo, personagemId: m.davi });
    m.a.mesas.salvarTudo();

    const inicial = (await m.pedir(m.caio, 'GET', '/quadro')).json<RespostaDoQuadro>();
    expect(inicial.pistas.map((p) => p.titulo)).toEqual(['Fita 33', 'Recorte de jornal']);
    expect(inicial.pistas[0]?.apresentadaPor).toBe('Davi Rocha');

    await m.pedir(m.caio, 'POST', '/quadro', { tipo: 'mover', id: fita, x: 0.1, y: 0.2 });
    await m.pedir(m.bia, 'POST', '/quadro', { tipo: 'ligar', de: fita, para: recorte });
    const anotado = await m.pedir(m.bia, 'POST', '/quadro', {
      tipo: 'anotar',
      texto: 'Quem troca as fitas?',
      x: 0.5,
      y: 0.5,
    });
    const anotacaoId = anotado.json<RespostaDoQuadro>().quadro.anotacoes[0]?.id ?? '';

    // Outra pessoa não apaga a anotação da Bia.
    const recusa = await m.pedir(m.caio, 'POST', '/quadro', {
      tipo: 'apagarAnotacao',
      id: anotacaoId,
    });
    expect(recusa.statusCode).toBe(400);
    // Pista não apresentada não entra.
    expect(
      (await m.pedir(m.bia, 'POST', '/quadro', { tipo: 'mover', id: segredo, x: 0, y: 0 }))
        .statusCode,
    ).toBe(400);

    const salvo = (await m.pedir(m.ana, 'GET', '/quadro')).json<RespostaDoQuadro>();
    expect(salvo.quadro.posicoes[fita]).toEqual({ x: 0.1, y: 0.2 });
    expect(salvo.quadro.ligacoes).toHaveLength(1);
    expect(salvo.quadro.anotacoes).toEqual([
      { id: anotacaoId, autorId: m.bia.id, texto: 'Quem troca as fitas?' },
    ]);
    expect((await m.pedir(m.estranho, 'GET', '/quadro')).statusCode).toBe(404);
  });
});

describe('linha do tempo e resumo da sessão', () => {
  it('a linha do tempo mostra as pistas apresentadas por sessão', async () => {
    const m = await montar();
    pistaApresentada(m, 'Antes de tudo');
    m.naMesa(m.ana, { type: 'session.start' });
    pistaApresentada(m, 'Fita 33');
    m.naMesa(m.ana, { type: 'session.end' });
    m.naMesa(m.ana, { type: 'session.start' });
    pistaApresentada(m, 'Recorte de jornal');

    const { trechos } = (
      await m.pedir(m.caio, 'GET', '/linha-do-tempo')
    ).json<RespostaDaLinhaDoTempo>();
    const pistasPorTrecho = trechos.map((t) => ({
      sessao: t.sessao?.numero ?? null,
      pistas: t.eventos.flatMap((e) => (e.type === 'clue.presented' ? [e.item.titulo] : [])),
    }));
    // Da mais recente para a mais antiga.
    expect(pistasPorTrecho).toEqual([
      { sessao: 2, pistas: ['Recorte de jornal'] },
      { sessao: 1, pistas: ['Fita 33'] },
      { sessao: null, pistas: ['Antes de tudo'] },
    ]);
    expect(trechos[1]?.sessao?.encerradaEm).not.toBeNull();
  });

  it('diário e linha do tempo vêm em páginas numeradas, da sessão mais nova à mais antiga', async () => {
    const m = await montar();
    const sessoes = SESSOES_POR_PAGINA_DO_DIARIO + 2;
    for (let i = 0; i < sessoes; i += 1) {
      m.naMesa(m.ana, { type: 'session.start' });
      m.naMesa(m.ana, { type: 'session.end' });
    }
    await m.pedir(m.bia, 'PUT', '/diario/1/nota', { texto: 'Primeira sessão' });

    const diario = (await m.pedir(m.bia, 'GET', '/diario')).json<RespostaDoDiario>();
    expect(diario.sessoes.map((s) => s.numero)).toEqual([7, 6, 5, 4, 3]);
    expect(diario.pagina).toEqual({
      pagina: 1,
      paginas: 2,
      total: sessoes,
      porPagina: SESSOES_POR_PAGINA_DO_DIARIO,
    });
    const segunda = (await m.pedir(m.bia, 'GET', '/diario?pagina=2')).json<RespostaDoDiario>();
    expect(segunda.sessoes.map((s) => s.numero)).toEqual([2, 1]);
    // As notas vêm com as sessões da página.
    expect(segunda.sessoes[1]?.minhaNota?.texto).toBe('Primeira sessão');
    expect(
      (await m.pedir(m.bia, 'GET', '/diario?pagina=9')).json<RespostaDoDiario>().pagina.pagina,
    ).toBe(2);

    const linha = (
      await m.pedir(m.bia, 'GET', '/linha-do-tempo?pagina=2')
    ).json<RespostaDaLinhaDoTempo>();
    expect(linha.pagina).toMatchObject({
      pagina: 2,
      paginas: 2,
      porPagina: TRECHOS_POR_PAGINA_DA_LINHA,
    });
    expect(linha.trechos.map((t) => t.sessao?.numero)).toEqual([2, 1]);
  });

  it('o resumo da última sessão encerrada aparece para todos os membros', async () => {
    const m = await montar();
    m.naMesa(m.ana, { type: 'session.start' });
    pistaApresentada(m, 'Fita 33');
    m.naMesa(m.ana, { type: 'session.end' });
    await m.pedir(m.ana, 'PUT', '/diario/1/resumo', { texto: 'Acharam a fita.' });
    await m.pedir(m.ana, 'POST', '/diario/1/publicar', { publicado: true });
    // A sessão 2 ainda está aberta: o resumo continua sendo o da 1.
    m.naMesa(m.ana, { type: 'session.start' });

    for (const quem of [m.ana, m.bia, m.caio]) {
      const r = await m.a.inject({
        method: 'GET',
        url: '/api/campanhas/resumos',
        cookies: quem.cookies,
      });
      const { resumos } = r.json<RespostaDosResumos>();
      expect(resumos, quem.nome).toHaveLength(1);
      expect(resumos[0]).toMatchObject({
        nomeDoCaso: 'O Sinal de Santa Ermida',
        sessao: { numero: 1 },
        pistas: [{ titulo: 'Fita 33', por: 'Davi Rocha' }],
        resumoPublicado: 'Acharam a fita.',
      });
    }
    const doEstranho = await m.a.inject({
      method: 'GET',
      url: '/api/campanhas/resumos',
      cookies: m.estranho.cookies,
    });
    expect(doEstranho.json<RespostaDosResumos>().resumos).toEqual([]);
  });
});

describe('notificações do sino (4.20)', () => {
  type Resposta = {
    pistas: { tipo: string; titulo: string; por: string | null }[];
    mesas: { id: string; mesaAbertaDesde: string | null }[];
  };
  const notificacoes = (m: Awaited<ReturnType<typeof montar>>, quem: { cookies: object }) =>
    m.a
      .inject({
        method: 'GET',
        url: '/api/campanhas/notificacoes',
        cookies: quem.cookies as Record<string, string>,
      })
      .then((r) => r.json<Resposta>());

  it('quem recebeu vê "recebida"; os outros veem quem apresentou ao grupo', async () => {
    const m = await montar();
    pistaApresentada(m, 'Fita 33');
    m.a.mesas.salvarTudo();

    const daBia = await notificacoes(m, m.bia);
    expect(daBia.pistas).toEqual([
      expect.objectContaining({ tipo: 'recebida', titulo: 'Fita 33', por: null }),
    ]);
    const doCaio = await notificacoes(m, m.caio);
    expect(doCaio.pistas).toEqual([
      expect.objectContaining({ tipo: 'apresentada', titulo: 'Fita 33', por: 'Davi Rocha' }),
    ]);
    expect((await notificacoes(m, m.estranho)).pistas).toEqual([]);
  });

  it('a mesa aberta aparece para quem joga, não para o mestre', async () => {
    const m = await montar();
    expect((await notificacoes(m, m.caio)).mesas).toEqual([]);
    m.a.presenca.entrar(m.caso, 'c1', {
      id: m.ana.id,
      nome: 'Ana',
      papel: 'mestre',
      personagemId: null,
    });

    const doCaio = await notificacoes(m, m.caio);
    expect(doCaio.mesas.map((c) => c.id)).toEqual([m.caso]);
    expect(doCaio.mesas[0]?.mesaAbertaDesde).toEqual(expect.any(String));
    expect((await notificacoes(m, m.ana)).mesas).toEqual([]);
  });
});

describe('números dos casos na Central', () => {
  it('a lista conta sessões, pistas apresentadas e quem está online', async () => {
    const m = await montar();
    m.naMesa(m.ana, { type: 'session.start' });
    m.naMesa(m.ana, { type: 'session.end' });
    m.naMesa(m.ana, { type: 'session.start' });
    pistaApresentada(m, 'Fita 33');
    pistaApresentada(m, 'Recorte de jornal');
    m.a.mesas.salvarTudo();

    const r = await m.a.inject({ method: 'GET', url: '/api/campanhas', cookies: m.caio.cookies });
    const [caso] = r.json<{ campanhas: { contagens: object }[] }>().campanhas;
    expect(caso?.contagens).toEqual({ jogadores: 2, sessoes: 2, pistas: 2, online: 0 });
  });
});
