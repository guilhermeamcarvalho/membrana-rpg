import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { urlDoArquivo, type MapaDoCaso } from '@membrana/shared';
import { mapPortals, maps, props, tokens } from '../../db/schema.ts';
import {
  appDeTeste,
  casoDeTeste,
  formulario,
  mapaDeTeste,
  type ArquivoDeTeste,
} from '../../teste/apoio.ts';

// Sem o cache, o sharp não segura o arquivo aberto depois de ler (o Windows não deixa apagar).
sharp.cache(false);

let app: FastifyInstance | undefined;
let pasta: string | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
  if (pasta) rmSync(pasta, { recursive: true, force: true });
  pasta = undefined;
});

async function montar() {
  pasta = mkdtempSync(join(tmpdir(), 'membrana-mapas-'));
  app = await appDeTeste({ discord: null, env: { UPLOADS_DIR: pasta } });
  await app.ready();
  return { a: app, pasta, ...casoDeTeste(app) };
}

type Pessoa = ReturnType<typeof casoDeTeste>['ana'];

async function jpeg(largura: number, altura: number, nome = 'porao.jpg'): Promise<ArquivoDeTeste> {
  const conteudo = await sharp({
    create: { width: largura, height: altura, channels: 3, background: '#335' },
  })
    .jpeg({ quality: 50 })
    .toBuffer();
  return { nome, tipo: 'image/jpeg', conteudo };
}

function enviarMapa(
  a: FastifyInstance,
  quem: Pessoa,
  caso: string,
  arquivo?: ArquivoDeTeste,
  campos: Record<string, string> = {},
) {
  return a.inject({
    method: 'POST',
    url: `/api/campanhas/${caso}/mapas`,
    cookies: quem.cookies,
    ...formulario(campos, arquivo),
  });
}

describe('enviar mapa', () => {
  it('mapa de 8000 px chega com 4096 px, em WebP, com o nome do arquivo', async () => {
    const { a, pasta, caso, ana } = await montar();
    const r = await enviarMapa(a, ana, caso, await jpeg(8000, 5000, 'porao-da-radio.jpg'));
    expect(r.statusCode).toBe(201);
    const { mapa } = r.json<{ mapa: MapaDoCaso }>();
    expect(mapa).toMatchObject({
      nome: 'porao-da-radio',
      largura: 4096,
      altura: 2560,
      grade: { celula: 50, deslocamentoX: 0, deslocamentoY: 0 },
      ativo: false,
    });
    expect(mapa.imagem).toMatch(/^[0-9a-f]{64}\.webp$/);
    const salvo = await sharp(join(pasta, mapa.imagem)).metadata();
    expect([salvo.format, salvo.width, salvo.height]).toEqual(['webp', 4096, 2560]);
  });

  it('mapa pequeno não é ampliado; o nome pode vir no campo', async () => {
    const { a, caso, ana } = await montar();
    const r = await enviarMapa(a, ana, caso, await jpeg(1200, 800), { nome: 'Rádio, 2º andar' });
    expect(r.json<{ mapa: MapaDoCaso }>().mapa).toMatchObject({
      nome: 'Rádio, 2º andar',
      largura: 1200,
      altura: 800,
    });
  });

  it('acima de 20 MB: o aviso do artboard Componentes', async () => {
    const { a, caso, ana } = await montar();
    const grande = {
      nome: 'enorme.png',
      tipo: 'image/png',
      conteudo: Buffer.alloc(21 * 1024 * 1024, 1),
    };
    const r = await enviarMapa(a, ana, caso, grande);
    expect(r.statusCode).toBe(413);
    expect(r.json()).toEqual({
      erro: { codigo: 'MAPA_GRANDE', mensagem: 'Mapa acima de 20 MB. Reduza para 4096 px.' },
    });
  });

  it('o limite do mapa é 20 MB, não os 5 MB da foto', async () => {
    const { a, caso, ana } = await montar();
    // 6 MB que não são imagem: passam do tamanho e param na conferência da imagem.
    const r = await enviarMapa(a, ana, caso, {
      nome: 'x.png',
      tipo: 'image/png',
      conteudo: Buffer.alloc(6 * 1024 * 1024, 1),
    });
    expect(r.statusCode).toBe(415);
    expect(r.json<{ erro: { codigo: string } }>().erro.codigo).toBe('NAO_E_IMAGEM');
  });

  it('sem arquivo, campo destacado', async () => {
    const { a, caso, ana } = await montar();
    const r = await enviarMapa(a, ana, caso);
    expect(r.statusCode).toBe(400);
    expect(r.json()).toMatchObject({ erro: { campos: { arquivo: 'Escolha uma imagem.' } } });
  });

  it('só o mestre envia; quem é de fora nem sabe que o caso existe', async () => {
    const { a, caso, bia, estranho } = await montar();
    const imagem = await jpeg(100, 100);
    expect((await enviarMapa(a, bia, caso, imagem)).statusCode).toBe(403);
    expect((await enviarMapa(a, estranho, caso, imagem)).statusCode).toBe(404);
    expect(a.db.select().from(maps).all()).toEqual([]);
  });
});

describe('lista e remoção de mapas', () => {
  it('a lista diz qual mapa está na mesa, pela mesa em memória', async () => {
    const { a, caso, ana, bia } = await montar();
    const primeiro = mapaDeTeste(a, caso, { nome: 'Primeiro', ativo: true });
    const segundo = mapaDeTeste(a, caso, { nome: 'Segundo' });
    const listar = async (quem: Pessoa) =>
      a.inject({ method: 'GET', url: `/api/campanhas/${caso}/mapas`, cookies: quem.cookies });

    const ativos = async () =>
      (await listar(ana))
        .json<{ mapas: MapaDoCaso[] }>()
        .mapas.filter((m) => m.ativo)
        .map((m) => m.id);
    expect(await ativos()).toEqual([primeiro.id]);

    // Trocou na mesa e ainda não salvou: a lista já mostra o novo.
    a.mesas.obter(caso).aplicar(ana, { type: 'map.activate', mapaId: segundo.id });
    expect(await ativos()).toEqual([segundo.id]);
    expect((await listar(bia)).statusCode).toBe(403);
  });

  it('mapa na mesa não pode ser apagado; os outros, sim, com os tokens e o arquivo', async () => {
    const { a, pasta, caso, ana } = await montar();
    const enviado = (await enviarMapa(a, ana, caso, await jpeg(300, 200))).json<{
      mapa: MapaDoCaso;
    }>().mapa;
    const naMesa = mapaDeTeste(a, caso, { ativo: true });
    a.db.insert(tokens).values({ mapId: enviado.id, nome: 'Vulto', x: 1, y: 1 }).run();
    const apagar = (id: string) =>
      a.inject({
        method: 'DELETE',
        url: `/api/campanhas/${caso}/mapas/${id}`,
        cookies: ana.cookies,
      });

    const recusado = await apagar(naMesa.id);
    expect(recusado.statusCode).toBe(409);
    expect(recusado.json<{ erro: { mensagem: string } }>().erro.mensagem).toBe(
      'Este mapa está na mesa. Troque de mapa antes de apagá-lo.',
    );

    expect(existsSync(join(pasta, enviado.imagem))).toBe(true);
    expect((await apagar(enviado.id)).statusCode).toBe(204);
    expect(a.db.select().from(tokens).all()).toEqual([]);
    expect(existsSync(join(pasta, enviado.imagem))).toBe(false);
    expect((await apagar(enviado.id)).statusCode).toBe(404);
  });
});

describe('imagens da mesa', () => {
  it('o arquivo do mapa: o mestre vê sempre; o jogador, só depois que ele vai para a mesa', async () => {
    const { a, caso, ana, caio, estranho } = await montar();
    const { mapa } = (await enviarMapa(a, ana, caso, await jpeg(300, 200))).json<{
      mapa: MapaDoCaso;
    }>();
    const ver = (quem: Pessoa) =>
      a.inject({ method: 'GET', url: urlDoArquivo(mapa.imagem), cookies: quem.cookies });
    expect((await ver(ana)).statusCode).toBe(200);
    // Mapa preparado e ainda não mostrado: para o jogador, é como se não existisse.
    expect((await ver(caio)).statusCode).toBe(404);

    expect(a.mesas.obter(caso).aplicar(ana, { type: 'map.activate', mapaId: mapa.id }).ok).toBe(
      true,
    );
    expect((await ver(caio)).statusCode).toBe(200);
    expect((await ver(estranho)).statusCode).toBe(404);
  });

  it('token oculto ou sob o breu: o jogador não baixa a imagem dele', async () => {
    const { a, caso, ana, caio } = await montar();
    const { nome } = (
      await a.inject({
        method: 'POST',
        url: `/api/campanhas/${caso}/imagens`,
        cookies: ana.cookies,
        ...formulario({ uso: 'token' }, await jpeg(600, 400)),
      })
    ).json<{ nome: string }>();
    mapaDeTeste(a, caso, { ativo: true });
    const mesa = a.mesas.obter(caso);
    mesa.aplicar(ana, {
      type: 'token.create',
      nome: 'Vulto',
      x: 5,
      y: 5,
      imagem: nome,
      oculto: true,
    });
    const ver = (quem: Pessoa) =>
      a.inject({ method: 'GET', url: urlDoArquivo(nome), cookies: quem.cookies });

    expect((await ver(ana)).statusCode).toBe(200);
    expect((await ver(caio)).statusCode).toBe(404);
    const tokenId = mesa.estado.tokens[0]?.id ?? '';
    mesa.aplicar(ana, { type: 'token.update', tokenId, oculto: false });
    expect((await ver(caio)).statusCode).toBe(200);
  });

  it('imagem solta sobre o mapa vira token de 256 px; vale assim que está na mesa', async () => {
    const { a, caso, ana, bia, estranho } = await montar();
    const r = await a.inject({
      method: 'POST',
      url: `/api/campanhas/${caso}/imagens`,
      cookies: bia.cookies,
      ...formulario({ uso: 'token' }, await jpeg(600, 400)),
    });
    expect(r.statusCode).toBe(201);
    const { nome } = r.json<{ nome: string }>();
    const ver = (quem: Pessoa) =>
      a.inject({ method: 'GET', url: urlDoArquivo(nome), cookies: quem.cookies });
    // Ainda não está em lugar nenhum: ninguém vê.
    expect((await ver(bia)).statusCode).toBe(404);

    // O mestre põe um token com ela na mesa; antes de salvar, quem é do caso já vê.
    mapaDeTeste(a, caso, { ativo: true });
    const feito = a.mesas
      .obter(caso)
      .aplicar(ana, { type: 'token.create', nome: 'Vulto', x: 5, y: 5, imagem: nome });
    expect(feito.ok).toBe(true);
    const visto = await ver(bia);
    expect(visto.statusCode).toBe(200);
    expect((await sharp(visto.rawPayload).metadata()).width).toBe(256);
    expect((await ver(estranho)).statusCode).toBe(404);
  });

  it('uso desconhecido é recusado; quem é de fora não envia', async () => {
    const { a, caso, bia, estranho } = await montar();
    const enviar = async (quem: Pessoa, uso: string) =>
      a.inject({
        method: 'POST',
        url: `/api/campanhas/${caso}/imagens`,
        cookies: quem.cookies,
        ...formulario({ uso }, await jpeg(50, 50)),
      });
    expect((await enviar(bia, 'mapa')).statusCode).toBe(400);
    expect((await enviar(estranho, 'token')).statusCode).toBe(404);
  });
});

describe('imagem de prop', () => {
  async function pngTransparente(lado: number): Promise<ArquivoDeTeste> {
    const conteudo = await sharp({
      create: {
        width: lado,
        height: lado,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .png()
      .toBuffer();
    return { nome: 'caixa.png', tipo: 'image/png', conteudo };
  }

  it('só o mestre envia; fica com até 1024 px e com o fundo transparente', async () => {
    const { a, pasta, caso, ana, bia } = await montar();
    const enviar = async (quem: Pessoa) =>
      a.inject({
        method: 'POST',
        url: `/api/campanhas/${caso}/imagens`,
        cookies: quem.cookies,
        ...formulario({ uso: 'prop' }, await pngTransparente(2000)),
      });
    const doJogador = await enviar(bia);
    expect(doJogador.statusCode).toBe(403);
    expect(doJogador.json<{ erro: { mensagem: string } }>().erro.mensagem).toBe(
      'Só o mestre põe props na mesa.',
    );

    const r = await enviar(ana);
    expect(r.statusCode).toBe(201);
    const salvo = await sharp(join(pasta, r.json<{ nome: string }>().nome)).metadata();
    expect([salvo.format, salvo.width, salvo.height, salvo.hasAlpha]).toEqual([
      'webp',
      1024,
      1024,
      true,
    ]);
  });

  it('apagar um mapa com prop pronto não tenta apagar arquivo nenhum', async () => {
    const { a, caso, ana } = await montar();
    const mapa = mapaDeTeste(a, caso);
    a.db.insert(props).values({ mapId: mapa.id, imagem: 'pronto:caixote', x: 1, y: 1 }).run();
    const r = await a.inject({
      method: 'DELETE',
      url: `/api/campanhas/${caso}/mapas/${mapa.id}`,
      cookies: ana.cookies,
    });
    expect(r.statusCode).toBe(204);
  });
});

describe('imagem de pista', () => {
  it('só o mestre envia (até 1600 px) e o jogador só lê o arquivo quando a pista fica visível para ele', async () => {
    const { a, pasta, caso, ana, bia } = await montar();
    const enviar = async (quem: Pessoa) =>
      a.inject({
        method: 'POST',
        url: `/api/campanhas/${caso}/imagens`,
        cookies: quem.cookies,
        ...formulario({ uso: 'pista' }, await jpeg(2400, 1800)),
      });
    const doJogador = await enviar(bia);
    expect(doJogador.statusCode).toBe(403);
    expect(doJogador.json<{ erro: { mensagem: string } }>().erro.mensagem).toBe(
      'Só o mestre põe imagens em pistas.',
    );

    const r = await enviar(ana);
    expect(r.statusCode).toBe(201);
    const { nome } = r.json<{ nome: string }>();
    const salvo = await sharp(join(pasta, nome)).metadata();
    expect([salvo.format, salvo.width, salvo.height]).toEqual(['webp', 1600, 1200]);

    mapaDeTeste(a, caso, { ativo: true });
    const mesa = a.mesas.obter(caso);
    expect(
      mesa.aplicar(ana, {
        type: 'clue.create',
        titulo: 'Foto da escada',
        texto: 'Tirada antes do incêndio.',
        imagem: nome,
        x: 40,
        y: 40,
        visivel: true,
        descoberta: false,
      }).ok,
    ).toBe(true);
    const pistaId = mesa.estado.pistas[0]?.id ?? '';

    const ver = (quem: Pessoa) =>
      a.inject({ method: 'GET', url: urlDoArquivo(nome), cookies: quem.cookies });
    // Mestre vê na hora; jogador ainda não vê arquivo de pista não descoberta.
    expect((await ver(ana)).statusCode).toBe(200);
    expect((await ver(bia)).statusCode).toBe(404);

    // Quando a pista é descoberta no mapa, o jogador passa a poder ler o anexo.
    expect(mesa.aplicar(ana, { type: 'clue.update', pistaId, descoberta: true }).ok).toBe(true);
    expect((await ver(bia)).statusCode).toBe(200);

    // Remover a pista pelo Escudo apaga o arquivo órfão do disco imediatamente.
    const apagou = await a.inject({
      method: 'POST',
      url: `/api/campanhas/${caso}/escudo/comandos`,
      cookies: ana.cookies,
      payload: { type: 'clue.delete', pistaId },
    });
    expect(apagou.statusCode).toBe(200);
    expect(existsSync(join(pasta, nome))).toBe(false);
  });
});

describe('mapas prontos', () => {
  const usarPronto = (a: FastifyInstance, quem: Pessoa, caso: string, id: unknown) =>
    a.inject({
      method: 'POST',
      url: `/api/campanhas/${caso}/mapas/prontos`,
      cookies: quem.cookies,
      payload: { id },
    });

  it('entra no caso com o tamanho e a grade do desenho; de novo, vira outra cena', async () => {
    const { a, caso, ana } = await montar();
    const primeiro = await usarPronto(a, ana, caso, 'mapa:hospital');
    expect(primeiro.statusCode).toBe(201);
    const { mapa } = primeiro.json<{ mapa: MapaDoCaso }>();
    expect(mapa).toMatchObject({
      nome: 'Ala 13 do hospital',
      imagem: 'mapa:hospital',
      largura: 2560,
      altura: 1600,
      grade: { celula: 80, deslocamentoX: 0, deslocamentoY: 0 },
    });

    // #229: o mesmo desenho pode ser duas cenas, com nomes diferentes.
    const segundo = await a.inject({
      method: 'POST',
      url: `/api/campanhas/${caso}/mapas/prontos`,
      cookies: ana.cookies,
      payload: { id: 'mapa:hospital', nome: 'Hospital dos vizinhos' },
    });
    expect(segundo.statusCode).toBe(201);
    const outro = segundo.json<{ mapa: MapaDoCaso }>().mapa;
    expect(outro.id).not.toBe(mapa.id);
    expect(outro.nome).toBe('Hospital dos vizinhos');
    expect(a.db.select().from(maps).all()).toHaveLength(2);
  });

  it('vai para a mesa como um mapa enviado e pode ser apagado (sem arquivo para apagar)', async () => {
    const { a, caso, ana } = await montar();
    const { mapa } = (await usarPronto(a, ana, caso, 'mapa:porao')).json<{ mapa: MapaDoCaso }>();
    const mesa = a.mesas.obter(caso);
    expect(mesa.aplicar(ana, { type: 'map.activate', mapaId: mapa.id }).ok).toBe(true);
    expect(mesa.estado.mapa).toMatchObject({ imagem: 'mapa:porao', largura: 1920 });

    const outro = (await usarPronto(a, ana, caso, 'mapa:igreja')).json<{ mapa: MapaDoCaso }>();
    mesa.aplicar(ana, { type: 'map.activate', mapaId: outro.mapa.id });
    const r = await a.inject({
      method: 'DELETE',
      url: `/api/campanhas/${caso}/mapas/${mapa.id}`,
      cookies: ana.cookies,
    });
    expect(r.statusCode).toBe(204);
  });

  it('só o mestre; id que não é de mapa pronto é recusado', async () => {
    const { a, caso, ana, bia, estranho } = await montar();
    expect((await usarPronto(a, bia, caso, 'mapa:radio')).statusCode).toBe(403);
    expect((await usarPronto(a, estranho, caso, 'mapa:radio')).statusCode).toBe(404);
    const invalido = await usarPronto(a, ana, caso, 'mapa:castelo');
    expect(invalido.statusCode).toBe(400);
    expect(invalido.json()).toMatchObject({
      erro: { campos: { id: 'Escolha um dos mapas prontos.' } },
    });
    expect((await usarPronto(a, ana, caso, 'npc:cultista')).statusCode).toBe(400);
    expect(a.db.select().from(maps).all()).toEqual([]);
  });

  it('NPC com modelo pronto entra na mesa', async () => {
    const { a, caso, ana } = await montar();
    mapaDeTeste(a, caso, { ativo: true });
    const r = a.mesas
      .obter(caso)
      .aplicar(ana, { type: 'token.create', nome: 'Cultista', x: 5, y: 5, imagem: 'npc:cultista' });
    expect(r.ok && r.eventos[0]).toMatchObject({ token: { imagem: 'npc:cultista' } });
  });
});

describe('cenas (#229)', () => {
  const editar = (a: FastifyInstance, quem: Pessoa, caso: string, mapaId: string, corpo: object) =>
    a.inject({
      method: 'PATCH',
      url: `/api/campanhas/${caso}/mapas/${mapaId}`,
      cookies: quem.cookies,
      payload: corpo,
    });

  it('o envio cria a cena com nome, tipo, pai, breu e névoa, sem trocar a mesa', async () => {
    const { a, caso, ana } = await montar();
    const naMesa = mapaDeTeste(a, caso, { nome: 'Rua', ativo: true });
    a.mesas.obter(caso);
    const r = await enviarMapa(a, ana, caso, await jpeg(400, 300), {
      nome: 'Necrotério',
      tipo: 'exploracao',
      paiId: naMesa.id,
      comecarComBreu: 'true',
      nevoaInicial: '70',
    });
    expect(r.statusCode).toBe(201);
    const { mapa } = r.json<{ mapa: MapaDoCaso }>();
    expect(mapa).toMatchObject({
      nome: 'Necrotério',
      tipo: 'exploracao',
      paiId: naMesa.id,
      ativo: false,
    });
    const linha = a.db
      .select()
      .from(maps)
      .all()
      .find((m) => m.id === mapa.id);
    expect(linha?.nevoa).toBe(70);
    expect(linha?.breu).toHaveLength(1);
    expect(linha?.breu[0]).toMatchObject({
      modo: 'cobrir',
      forma: { tipo: 'retangulo', x: 0, y: 0, largura: 400, altura: 300 },
    });
    expect(a.mesas.obter(caso).estado.mapa?.id).toBe(naMesa.id);
  });

  it('com a passagem no pai: na cena da mesa, entra ao vivo no meio dela, com o nome da nova', async () => {
    const { a, caso, ana } = await montar();
    const rua = mapaDeTeste(a, caso, { nome: 'Rua', ativo: true });
    a.mesas.obter(caso);
    const r = await enviarMapa(a, ana, caso, await jpeg(400, 300), {
      nome: 'Necrotério',
      paiId: rua.id,
      passagemNoPai: 'true',
    });
    const { mapa } = r.json<{ mapa: MapaDoCaso }>();
    expect(a.mesas.obter(caso).estado.passagens).toEqual([
      expect.objectContaining({
        destinoMapaId: mapa.id,
        rotulo: 'Necrotério',
        x: rua.largura / 2,
        y: rua.altura / 2,
        acesso: 'mestre',
        tranca: null,
      }),
    ]);
  });

  it('com a passagem no pai fora da mesa, ela vai para o banco; sem pai, nada', async () => {
    const { a, caso, ana } = await montar();
    const hospital = mapaDeTeste(a, caso, { nome: 'Hospital' });
    const r = await a.inject({
      method: 'POST',
      url: `/api/campanhas/${caso}/mapas/prontos`,
      cookies: ana.cookies,
      payload: { id: 'mapa:porao', nome: 'Porão', paiId: hospital.id, passagemNoPai: true },
    });
    expect(r.statusCode).toBe(201);
    const { mapa } = r.json<{ mapa: MapaDoCaso }>();
    expect(a.db.select().from(mapPortals).all()).toEqual([
      expect.objectContaining({ mapId: hospital.id, destinoMapId: mapa.id, rotulo: 'Porão' }),
    ]);
    await enviarMapa(a, ana, caso, await jpeg(400, 300), { passagemNoPai: 'true' });
    expect(a.db.select().from(mapPortals).all()).toHaveLength(1);
  });

  it('sem preparo, a cena nasce tática, na raiz, sem breu e sem névoa própria', async () => {
    const { a, caso, ana } = await montar();
    const r = await enviarMapa(a, ana, caso, await jpeg(400, 300));
    const { mapa } = r.json<{ mapa: MapaDoCaso }>();
    expect(mapa).toMatchObject({ tipo: 'tatico', paiId: null });
    const linha = a.db.select().from(maps).all()[0];
    expect(linha).toMatchObject({ breu: [], nevoa: null });
  });

  it('pai de outro caso ou névoa fora de 0–100 são recusados', async () => {
    const { a, caso, ana } = await montar();
    const r = await a.inject({
      method: 'POST',
      url: `/api/campanhas/${caso}/mapas/prontos`,
      cookies: ana.cookies,
      payload: { id: 'mapa:porao', paiId: 'map_de_outro_caso' },
    });
    expect(r.statusCode).toBe(400);
    expect(r.json<{ erro: { campos: Record<string, string> } }>().erro.campos).toEqual({
      paiId: 'Escolha uma cena deste caso.',
    });
    const n = await enviarMapa(a, ana, caso, await jpeg(40, 30), { nevoaInicial: '101' });
    expect(n.statusCode).toBe(400);
    expect(a.db.select().from(maps).all()).toHaveLength(0);
  });

  it('editar troca nome, tipo e pai, e recusa ciclos', async () => {
    const { a, caso, ana, bia } = await montar();
    const rua = mapaDeTeste(a, caso, { nome: 'Rua' });
    const hospital = mapaDeTeste(a, caso, { nome: 'Hospital', parentMapId: rua.id });
    const necroterio = mapaDeTeste(a, caso, { nome: 'Necrotério', parentMapId: hospital.id });

    const ok = await editar(a, ana, caso, necroterio.id, {
      nome: 'Necrotério do Hospital',
      tipo: 'exploracao',
      paiId: rua.id,
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json<{ mapa: MapaDoCaso }>().mapa).toMatchObject({
      nome: 'Necrotério do Hospital',
      tipo: 'exploracao',
      paiId: rua.id,
    });

    for (const paiId of [rua.id, hospital.id]) {
      const ciclo = await editar(a, ana, caso, rua.id, { paiId });
      expect(ciclo.statusCode).toBe(400);
      expect(ciclo.json<{ erro: { campos: Record<string, string> } }>().erro.campos.paiId).toBe(
        'A cena não pode ficar dentro dela mesma nem de uma subcena dela.',
      );
    }
    const raiz = await editar(a, ana, caso, hospital.id, { paiId: null });
    expect(raiz.json<{ mapa: MapaDoCaso }>().mapa.paiId).toBeNull();
    expect((await editar(a, bia, caso, rua.id, { nome: 'X' })).statusCode).toBe(403);
    expect((await editar(a, ana, caso, 'map_nao_existe', { nome: 'X' })).statusCode).toBe(404);
  });

  it('editar a cena da mesa muda o nome e o tipo na mesa ao vivo', async () => {
    const { a, caso, ana } = await montar();
    const rua = mapaDeTeste(a, caso, { nome: 'Rua', ativo: true });
    const r = await editar(a, ana, caso, rua.id, { nome: 'Rua Augusta', tipo: 'exploracao' });
    expect(r.statusCode).toBe(200);
    expect(a.mesas.obter(caso).estado.mapa).toMatchObject({
      nome: 'Rua Augusta',
      tipo: 'exploracao',
    });
  });

  it('apagar uma cena sobe as subcenas dela um nível', async () => {
    const { a, caso, ana } = await montar();
    const rua = mapaDeTeste(a, caso, { nome: 'Rua' });
    const hospital = mapaDeTeste(a, caso, { nome: 'Hospital', parentMapId: rua.id });
    const necroterio = mapaDeTeste(a, caso, { nome: 'Necrotério', parentMapId: hospital.id });
    const r = await a.inject({
      method: 'DELETE',
      url: `/api/campanhas/${caso}/mapas/${hospital.id}`,
      cookies: ana.cookies,
    });
    expect(r.statusCode).toBe(204);
    const linha = a.db
      .select()
      .from(maps)
      .all()
      .find((m) => m.id === necroterio.id);
    expect(linha?.parentMapId).toBe(rua.id);
  });

  it('cada cena lembra a própria névoa ao sair e voltar da mesa', async () => {
    const { a, caso, ana } = await montar();
    const necroterio = mapaDeTeste(a, caso, { nome: 'Necrotério', nevoa: 70 });
    const rua = mapaDeTeste(a, caso, { nome: 'Rua', nevoa: 0 });
    const antiga = mapaDeTeste(a, caso, { nome: 'Cena antiga' });
    const mesa = a.mesas.obter(caso);
    const ir = (mapaId: string) => mesa.aplicar(ana, { type: 'map.activate', mapaId });

    ir(necroterio.id);
    expect(mesa.estado.nevoa).toBe(70);
    mesa.aplicar(ana, { type: 'mist.set', nivel: 20 });
    ir(rua.id);
    expect(mesa.estado.nevoa).toBe(0);
    ir(necroterio.id);
    expect(mesa.estado.nevoa).toBe(20);
    // Cena sem névoa própria (de antes do #229): a névoa fica como está.
    ir(antiga.id);
    expect(mesa.estado.nevoa).toBe(20);
  });
});
