import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { LIMITE_DA_MUSICA, urlDoArquivo, type FaixaDoCaso } from '@membrana/shared';
import { appDeTeste, casoDeTeste, formulario, type ArquivoDeTeste } from '../../teste/apoio.ts';
import { faixaDoPedido } from './arquivos.ts';
import { formatoDaMusica } from './faixas.ts';

let app: FastifyInstance | undefined;
let pasta: string | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
  if (pasta) rmSync(pasta, { recursive: true, force: true });
  pasta = undefined;
});

async function montar() {
  pasta = mkdtempSync(join(tmpdir(), 'membrana-faixas-'));
  app = await appDeTeste({ discord: null, env: { UPLOADS_DIR: pasta } });
  await app.ready();
  return { a: app, pasta, ...casoDeTeste(app) };
}

type Pessoa = ReturnType<typeof casoDeTeste>['ana'];

/** Um "MP3" mínimo: a etiqueta ID3 e uns bytes. Basta para o formato pelos primeiros bytes. */
const mp3 = (conteudo = 'musica-1'): ArquivoDeTeste => ({
  nome: 'sirene-distante.mp3',
  tipo: 'audio/mpeg',
  conteudo: Buffer.concat([Buffer.from('ID3'), Buffer.from(conteudo.repeat(50))]),
});

function enviar(a: FastifyInstance, quem: Pessoa, caso: string, arquivo?: ArquivoDeTeste) {
  return a.inject({
    method: 'POST',
    url: `/api/campanhas/${caso}/faixas`,
    cookies: quem.cookies,
    ...formulario({}, arquivo),
  });
}

describe('formato da música pelos primeiros bytes', () => {
  it.each([
    ['OggS....', 'ogg'],
    ['RIFF....WAVEfmt ', 'wav'],
    ['ID3.....', 'mp3'],
    ['\xff\xfb\x90\x00', 'mp3'],
    ['%PDF-1.7', null],
    ['<svg>', null],
  ])('%j → %s', (inicio, formato) => {
    expect(formatoDaMusica(Buffer.from(inicio, 'latin1'))).toBe(formato);
  });
});

describe('pedaço do arquivo (Range)', () => {
  it.each([
    ['bytes=0-99', { inicio: 0, fim: 99 }],
    ['bytes=900-', { inicio: 900, fim: 999 }],
    ['bytes=-100', { inicio: 900, fim: 999 }],
    ['bytes=950-5000', { inicio: 950, fim: 999 }],
    ['bytes=2000-', null],
    ['bytes=50-10', null],
    ['bytes=-', null],
    ['linhas=0-1', null],
  ])('%s', (range, esperado) => {
    expect(faixaDoPedido(range, 1000)).toEqual(esperado);
  });
});

describe('músicas da trilha do caso (RF-71)', () => {
  it('o mestre envia, lista e apaga; o arquivo leva o hash do conteúdo', async () => {
    const { a, ana, caso, pasta } = await montar();

    const r = await enviar(a, ana, caso, mp3());
    expect(r.statusCode).toBe(201);
    const { faixa } = r.json<{ faixa: FaixaDoCaso }>();
    expect(faixa).toMatchObject({
      nome: 'sirene-distante',
      arquivo: expect.stringMatching(/^[0-9a-f]{64}\.mp3$/) as string,
    });
    expect(readdirSync(pasta)).toEqual([faixa.arquivo]);

    const lista = await a.inject({
      method: 'GET',
      url: `/api/campanhas/${caso}/faixas`,
      cookies: ana.cookies,
    });
    expect(lista.json<{ faixas: FaixaDoCaso[] }>().faixas.map((f) => f.id)).toEqual([faixa.id]);

    const apagada = await a.inject({
      method: 'DELETE',
      url: `/api/campanhas/${caso}/faixas/${faixa.id}`,
      cookies: ana.cookies,
    });
    expect(apagada.statusCode).toBe(204);
    expect(existsSync(join(pasta, faixa.arquivo))).toBe(false);
  });

  it('jogador não envia; arquivo que não é música é recusado; acima de 15 MB, aviso', async () => {
    const { a, ana, bia, caso } = await montar();
    expect((await enviar(a, bia, caso, mp3())).statusCode).toBe(403);

    const pdf = await enviar(a, ana, caso, {
      nome: 'x.mp3',
      tipo: 'audio/mpeg',
      conteudo: Buffer.from('%PDF-1.7 ...'),
    });
    expect(pdf.statusCode).toBe(415);
    expect(pdf.json()).toMatchObject({ erro: { codigo: 'NAO_E_MUSICA' } });

    const grande = await enviar(a, ana, caso, {
      nome: 'longa.mp3',
      tipo: 'audio/mpeg',
      conteudo: Buffer.concat([Buffer.from('ID3'), Buffer.alloc(LIMITE_DA_MUSICA)]),
    });
    expect(grande.statusCode).toBe(413);
  });

  it('a música tocando não pode ser apagada', async () => {
    const { a, ana, caso } = await montar();
    const { faixa } = (await enviar(a, ana, caso, mp3())).json<{ faixa: FaixaDoCaso }>();
    expect(a.mesas.obter(caso).aplicar(ana, { type: 'audio.play', faixaId: faixa.id }).ok).toBe(
      true,
    );

    const r = await a.inject({
      method: 'DELETE',
      url: `/api/campanhas/${caso}/faixas/${faixa.id}`,
      cookies: ana.cookies,
    });
    expect(r.statusCode).toBe(409);
  });

  it('o jogador só ouve a música que está tocando; o mestre, todas; com Range, um pedaço', async () => {
    const { a, ana, bia, estranho, caso } = await montar();
    const { faixa } = (await enviar(a, ana, caso, mp3())).json<{ faixa: FaixaDoCaso }>();
    const ouvir = (quem: Pessoa, range?: string) =>
      a.inject({
        method: 'GET',
        url: urlDoArquivo(faixa.arquivo),
        cookies: quem.cookies,
        ...(range && { headers: { range } }),
      });

    expect((await ouvir(ana)).statusCode).toBe(200);
    expect((await ouvir(bia)).statusCode).toBe(404);

    a.mesas.obter(caso).aplicar(ana, { type: 'audio.play', faixaId: faixa.id });
    const inteira = await ouvir(bia);
    expect(inteira.statusCode).toBe(200);
    expect(inteira.headers['content-type']).toBe('audio/mpeg');
    expect(inteira.headers['accept-ranges']).toBe('bytes');

    const pedaco = await ouvir(bia, 'bytes=0-2');
    expect(pedaco.statusCode).toBe(206);
    expect(pedaco.body).toBe('ID3');
    expect(pedaco.headers['content-range']).toBe(`bytes 0-2/${String(inteira.rawPayload.length)}`);
    expect((await ouvir(bia, 'bytes=99999-')).statusCode).toBe(416);
    expect((await ouvir(estranho)).statusCode).toBe(404);
  });

  it('excluir o caso apaga as músicas dele', async () => {
    const { a, ana, caso, pasta } = await montar();
    await enviar(a, ana, caso, mp3());
    const r = await a.inject({
      method: 'DELETE',
      url: `/api/campanhas/${caso}`,
      cookies: ana.cookies,
      payload: { nome: 'O Sinal de Santa Ermida' },
    });
    expect(r.statusCode).toBe(204);
    expect(readdirSync(pasta)).toEqual([]);
  });
});
