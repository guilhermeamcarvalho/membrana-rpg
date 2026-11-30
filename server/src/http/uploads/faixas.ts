// Músicas da trilha sonora do caso (RF-71). Registradas pelo plugin de uploads, com o prefixo /api e
// login exigido. Só o mestre do caso.
//   GET    /api/campanhas/:id/faixas             as músicas enviadas ao caso
//   POST   /api/campanhas/:id/faixas             envia uma música (multipart, MP3/OGG/WAV, até 15 MB)
//   DELETE /api/campanhas/:id/faixas/:faixaId    apaga uma que não esteja tocando
// Tocar e parar não passam por aqui: são os comandos `audio.play` e `audio.stop`, para todos juntos.
import { createHash } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { and, desc, eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  LIMITE_DA_MUSICA,
  NOME_DE_MUSICA,
  podeConduzirMesa,
  type FaixaDoCaso,
  type FormatoDeMusica,
} from '@membrana/shared';
import type { Banco } from '../../db/index.ts';
import { tracks } from '../../db/schema.ts';
import { usuarioLogado } from '../auth/sessao.ts';
import { campanhaVisivel } from '../campanhas/dados.ts';
import { ErroDaApi, validar } from '../erros.ts';
import { lerMultipart } from './multipart.ts';

type PedidoDoCaso = FastifyRequest<{ Params: { id: string } }>;

const MUSICA_GRANDE = new ErroDaApi(
  413,
  'MUSICA_GRANDE',
  `A música passa de ${String(Math.round(LIMITE_DA_MUSICA / (1024 * 1024)))} MB. Envie um arquivo menor.`,
);
const NAO_E_MUSICA = new ErroDaApi(
  415,
  'NAO_E_MUSICA',
  'Este arquivo não é uma música que dê para tocar. Envie um MP3, OGG ou WAV.',
);
const FAIXA_NAO_ENCONTRADA = new ErroDaApi(
  404,
  'FAIXA_NAO_ENCONTRADA',
  'Não encontramos esta música.',
);

const esquemaDaFaixa = z
  .object({
    nome: z
      .string()
      .trim()
      .min(1, { error: 'Dê um nome à música.' })
      .max(60, { error: 'No máximo 60 caracteres.' })
      .optional(),
  })
  .strict();

/**
 * O formato pelos primeiros bytes, não pela extensão nem pelo tipo que o navegador diz: OGG começa
 * com "OggS"; WAV, com "RIFF" e "WAVE"; MP3, com a etiqueta "ID3" ou direto com um quadro de áudio.
 */
export function formatoDaMusica(conteudo: Buffer): FormatoDeMusica | null {
  const ascii = (inicio: number, fim: number) => conteudo.subarray(inicio, fim).toString('latin1');
  if (ascii(0, 4) === 'OggS') return 'ogg';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WAVE') return 'wav';
  if (ascii(0, 3) === 'ID3') return 'mp3';
  const [a = 0, b = 0] = conteudo;
  if (a === 0xff && (b & 0xe0) === 0xe0) return 'mp3';
  return null;
}

/** "trilha-do-porao.mp3" → "trilha-do-porao". Sem nome, "Música sem nome". */
function nomeDoArquivo(original: string | null): string {
  const nome = original ? basename(original, extname(original)).trim().slice(0, 60) : '';
  return nome || 'Música sem nome';
}

function paraApi(linha: typeof tracks.$inferSelect): FaixaDoCaso {
  return {
    id: linha.id,
    nome: linha.nome,
    arquivo: linha.arquivo,
    criadoEm: linha.criadoEm.toISOString(),
  };
}

function exigirMestre(app: FastifyInstance, request: PedidoDoCaso) {
  const usuario = usuarioLogado(request);
  const { comMembros } = campanhaVisivel(app.db, request.params.id, usuario);
  if (!podeConduzirMesa(usuario, comMembros)) {
    throw new ErroDaApi(403, 'SO_O_MESTRE', 'Só o mestre deste caso mexe na trilha.');
  }
}

/** Apaga o arquivo da música se nenhuma faixa (de nenhum caso) usa mais. */
export async function apagarMusicaSeLivre(db: Banco, pasta: string, arquivo: string) {
  if (!NOME_DE_MUSICA.test(arquivo)) return;
  const usada = db.select({ id: tracks.id }).from(tracks).where(eq(tracks.arquivo, arquivo)).get();
  if (!usada) await rm(join(pasta, basename(arquivo)), { force: true });
}

export function rotasDeFaixas(app: FastifyInstance) {
  app.get<{ Params: { id: string } }>('/campanhas/:id/faixas', (request) => {
    exigirMestre(app, request);
    const linhas = app.db
      .select()
      .from(tracks)
      .where(eq(tracks.campaignId, request.params.id))
      .orderBy(desc(tracks.criadoEm), desc(tracks.id))
      .all();
    return { faixas: linhas.map(paraApi) };
  });

  app.post<{ Params: { id: string } }>('/campanhas/:id/faixas', async (request, reply) => {
    exigirMestre(app, request);
    const envio = await lerMultipart(request, {
      tamanhoMaximo: LIMITE_DA_MUSICA,
      grandeDemais: MUSICA_GRANDE,
    });
    const { nome } = validar(esquemaDaFaixa, envio.campos);
    if (!envio.arquivo || envio.arquivo.length === 0) {
      throw new ErroDaApi(400, 'DADOS_INVALIDOS', 'Confira os campos destacados.', {
        arquivo: 'Escolha uma música.',
      });
    }
    const formato = formatoDaMusica(envio.arquivo);
    if (!formato) throw NAO_E_MUSICA;

    // O nome é o hash do conteúdo: a mesma música enviada duas vezes vira um arquivo só.
    const arquivo = `${createHash('sha256').update(envio.arquivo).digest('hex')}.${formato}`;
    await mkdir(app.config.UPLOADS_DIR, { recursive: true });
    try {
      await writeFile(join(app.config.UPLOADS_DIR, arquivo), envio.arquivo, { flag: 'wx' });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
    }
    const linha = app.db
      .insert(tracks)
      .values({
        campaignId: request.params.id,
        nome: nome ?? nomeDoArquivo(envio.nomeOriginal),
        arquivo,
      })
      .returning()
      .get();
    return reply.status(201).send({ faixa: paraApi(linha) });
  });

  app.delete<{ Params: { id: string; faixaId: string } }>(
    '/campanhas/:id/faixas/:faixaId',
    async (request, reply) => {
      exigirMestre(app, request);
      const { id: campanhaId, faixaId } = request.params;
      const linha = app.db
        .select()
        .from(tracks)
        .where(and(eq(tracks.id, faixaId), eq(tracks.campaignId, campanhaId)))
        .get();
      if (!linha) throw FAIXA_NAO_ENCONTRADA;
      if (app.mesas.existente(campanhaId)?.estado.trilha?.faixaId === faixaId) {
        throw new ErroDaApi(
          409,
          'FAIXA_TOCANDO',
          'Esta música está tocando na mesa. Pare a trilha antes de apagá-la.',
        );
      }
      app.db.delete(tracks).where(eq(tracks.id, faixaId)).run();
      await apagarMusicaSeLivre(app.db, app.config.UPLOADS_DIR, linha.arquivo);
      return reply.status(204).send();
    },
  );
}
