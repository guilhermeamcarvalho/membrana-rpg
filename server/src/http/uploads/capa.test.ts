// Capa do caso (RF-04): o mestre envia e tira; quem é do caso vê por /api/arquivos; quem tem o
// convite vê pela rota pública do convite; o arquivo antigo sai do disco quando ninguém mais usa.
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import type { CampanhaDetalhe, ConvitePublico } from '@membrana/shared';
import { invites } from '../../db/schema.ts';
import { appDeTeste, casoDeTeste, formulario, type ArquivoDeTeste } from '../../teste/apoio.ts';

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
  pasta = mkdtempSync(join(tmpdir(), 'membrana-capa-'));
  app = await appDeTeste({ discord: null, env: { UPLOADS_DIR: pasta } });
  await app.ready();
  return { a: app, pasta, ...casoDeTeste(app) };
}

type Pessoa = ReturnType<typeof casoDeTeste>['ana'];

async function jpeg(largura: number, altura: number, cor = '#335'): Promise<ArquivoDeTeste> {
  const conteudo = await sharp({
    create: { width: largura, height: altura, channels: 3, background: cor },
  })
    .jpeg({ quality: 50 })
    .toBuffer();
  return { nome: 'capa.jpg', tipo: 'image/jpeg', conteudo };
}

function enviarCapa(a: FastifyInstance, quem: Pessoa, caso: string, arquivo?: ArquivoDeTeste) {
  return a.inject({
    method: 'POST',
    url: `/api/campanhas/${caso}/capa`,
    cookies: quem.cookies,
    ...formulario({}, arquivo),
  });
}

const capaDe = (r: { json: () => unknown }) =>
  (r.json() as { campanha: CampanhaDetalhe }).campanha.capa;

describe('capa do caso', () => {
  it('o mestre envia: vira WebP de até 1600 px e aparece no caso e na lista', async () => {
    const { a, pasta, caso, ana } = await montar();
    const r = await enviarCapa(a, ana, caso, await jpeg(3200, 1800));
    expect(r.statusCode).toBe(200);
    const capa = capaDe(r);
    expect(capa).toMatch(/^[0-9a-f]{64}\.webp$/);
    const salvo = await sharp(join(pasta, capa ?? '')).metadata();
    expect([salvo.format, salvo.width, salvo.height]).toEqual(['webp', 1600, 900]);

    const lista = await a.inject({ method: 'GET', url: '/api/campanhas', cookies: ana.cookies });
    expect(lista.json<{ campanhas: { capa: string | null }[] }>().campanhas[0]?.capa).toBe(capa);
  });

  it('sem capa, o caso continua com capa nula', async () => {
    const { a, caso, ana } = await montar();
    const r = await a.inject({
      method: 'GET',
      url: `/api/campanhas/${caso}`,
      cookies: ana.cookies,
    });
    expect(capaDe(r)).toBeNull();
  });

  it('jogador não troca a capa', async () => {
    const { a, caso, bia } = await montar();
    const r = await enviarCapa(a, bia, caso, await jpeg(100, 100));
    expect(r.statusCode).toBe(403);
  });

  it('respeita o limite de 5 MB e recusa o que não é imagem', async () => {
    const { a, caso, ana } = await montar();
    const grande = await enviarCapa(a, ana, caso, {
      nome: 'enorme.png',
      tipo: 'image/png',
      conteudo: Buffer.alloc(6 * 1024 * 1024, 1),
    });
    expect(grande.statusCode).toBe(413);
    expect(grande.json<{ erro: { codigo: string } }>().erro.codigo).toBe('IMAGEM_GRANDE');

    const texto = await enviarCapa(a, ana, caso, {
      nome: 'x.png',
      tipo: 'image/png',
      conteudo: Buffer.from('não é imagem'),
    });
    expect(texto.statusCode).toBe(415);
  });

  it('sem arquivo, campo destacado', async () => {
    const { a, caso, ana } = await montar();
    const r = await enviarCapa(a, ana, caso);
    expect(r.statusCode).toBe(400);
    expect(r.json()).toMatchObject({ erro: { campos: { arquivo: 'Escolha uma imagem.' } } });
  });

  it('trocar e tirar a capa apagam o arquivo antigo do disco', async () => {
    const { a, pasta, caso, ana } = await montar();
    const primeira = capaDe(await enviarCapa(a, ana, caso, await jpeg(400, 300, '#335')));
    const segunda = capaDe(await enviarCapa(a, ana, caso, await jpeg(400, 300, '#a33')));
    expect(segunda).not.toBe(primeira);
    expect(existsSync(join(pasta, primeira ?? ''))).toBe(false);

    const r = await a.inject({
      method: 'DELETE',
      url: `/api/campanhas/${caso}/capa`,
      cookies: ana.cookies,
    });
    expect(capaDe(r)).toBeNull();
    expect(existsSync(join(pasta, segunda ?? ''))).toBe(false);
  });

  it('a imagem que a arte de um NPC do Escudo usa fica no disco', async () => {
    const { a, pasta, caso, ana } = await montar();
    const capa = capaDe(await enviarCapa(a, ana, caso, await jpeg(400, 300, '#335'))) ?? '';
    const npc = { id: 'npc_1', titulo: 'Vulto', texto: '', imagem: capa };
    const salvo = await a.inject({
      method: 'PUT',
      url: `/api/campanhas/${caso}/escudo/ameacas/npc_1`,
      cookies: ana.cookies,
      payload: npc,
    });
    expect(salvo.statusCode).toBe(200);
    await a.inject({ method: 'DELETE', url: `/api/campanhas/${caso}/capa`, cookies: ana.cookies });
    expect(existsSync(join(pasta, capa))).toBe(true);
  });

  it('quem é do caso vê a capa; quem não é, 404', async () => {
    const { a, caso, ana, caio, estranho } = await montar();
    const capa = capaDe(await enviarCapa(a, ana, caso, await jpeg(400, 300)));
    const ver = (quem: Pessoa) =>
      a.inject({ method: 'GET', url: `/api/arquivos/${capa ?? ''}`, cookies: quem.cookies });
    expect((await ver(caio)).statusCode).toBe(200);
    expect((await ver(estranho)).statusCode).toBe(404);
  });

  it('o convite mostra o tipo de personagens e entrega a capa sem login', async () => {
    const { a, caso, ana } = await montar();
    await a.inject({
      method: 'PATCH',
      url: `/api/campanhas/${caso}`,
      cookies: ana.cookies,
      payload: { tipoDePersonagens: '  Agentes da Ordem  ' },
    });
    a.db
      .insert(invites)
      .values({
        campaignId: caso,
        codigo: 'ERMIDA-3H33',
        vagas: 3,
        expiraEm: new Date(Date.now() + 86_400_000),
        criadoPor: ana.id,
      })
      .run();

    const semCapa = await a.inject({ method: 'GET', url: '/api/convites/ERMIDA-3H33' });
    expect(semCapa.json<{ convite: ConvitePublico }>().convite.campanha).toMatchObject({
      tipoDePersonagens: 'Agentes da Ordem',
      temCapa: false,
    });
    expect(
      (await a.inject({ method: 'GET', url: '/api/convites/ERMIDA-3H33/capa' })).statusCode,
    ).toBe(404);

    await enviarCapa(a, ana, caso, await jpeg(400, 300));
    const comCapa = await a.inject({ method: 'GET', url: '/api/convites/ERMIDA-3H33' });
    expect(comCapa.json<{ convite: ConvitePublico }>().convite.campanha.temCapa).toBe(true);
    const imagem = await a.inject({ method: 'GET', url: '/api/convites/ERMIDA-3H33/capa' });
    expect(imagem.statusCode).toBe(200);
    expect(imagem.headers['content-type']).toBe('image/webp');
    expect(
      (await a.inject({ method: 'GET', url: '/api/convites/NADA-0000/capa' })).statusCode,
    ).toBe(404);
  });

  it('excluir o caso tira a capa do disco', async () => {
    const { a, pasta, caso, ana } = await montar();
    const capa = capaDe(await enviarCapa(a, ana, caso, await jpeg(400, 300)));
    const r = await a.inject({
      method: 'DELETE',
      url: `/api/campanhas/${caso}`,
      cookies: ana.cookies,
      payload: { nome: 'O Sinal de Santa Ermida' },
    });
    expect(r.statusCode).toBe(204);
    expect(existsSync(join(pasta, capa ?? ''))).toBe(false);
  });
});
