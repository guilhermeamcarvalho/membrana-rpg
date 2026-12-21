// GET /api/arquivos/:nome: entrega uma imagem enviada só a quem tem a ver com ela. Foto e token de
// personagem: vê o dono ou quem está num caso onde ele aparece. Mapa, token e prop da mesa: o mestre
// do caso vê sempre; o jogador, só o que a mesa mostra a ele agora. Para quem não pode, 404, como se
// o arquivo não existisse.
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { and, eq, inArray, or } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { NOME_DE_MUSICA } from '@membrana/shared';
import {
  campaigns,
  characters,
  clues,
  maps,
  memberships,
  props,
  tokens,
  tracks,
} from '../../db/schema.ts';
import { donoDoPersonagemNoCaso } from '../../mesa/dados.ts';
import { pistaParaJogador, projetarEstado } from '../../mesa/projecao.ts';
import { usuarioLogado } from '../auth/sessao.ts';
import { ErroDaApi } from '../erros.ts';
import { campanhasDo } from '../personagens/dados.ts';
import { NOME_DE_ARQUIVO } from './imagens.ts';

const ARQUIVO_NAO_ENCONTRADO = new ErroDaApi(
  404,
  'ARQUIVO_NAO_ENCONTRADO',
  'Não encontramos esta imagem.',
);

/** O nome é o hash do conteúdo: o arquivo nunca muda, então o navegador guarda por um ano. */
export const CACHE_DOS_ARQUIVOS = 'private, max-age=31536000, immutable';

/** Os casos onde o arquivo aparece como mapa, token ou prop: no banco ou na mesa em memória. */
function casosDaMesa(app: FastifyInstance, nome: string): string[] {
  const doMapa = app.db
    .select({ caso: maps.campaignId })
    .from(maps)
    .where(eq(maps.imagem, nome))
    .all();
  const deToken = app.db
    .select({ caso: maps.campaignId })
    .from(tokens)
    .innerJoin(maps, eq(maps.id, tokens.mapId))
    .where(eq(tokens.imagem, nome))
    .all();
  const deProp = app.db
    .select({ caso: maps.campaignId })
    .from(props)
    .innerJoin(maps, eq(maps.id, props.mapId))
    .where(eq(props.imagem, nome))
    .all();
  return [...doMapa, ...deToken, ...deProp].map((l) => l.caso).concat(app.mesas.casosQueUsam(nome));
}

/** Imagem anexada a uma pista: o mestre vê sempre; o jogador, só quando a pista já está ao alcance dele. */
function podeVerImagemDePista(app: FastifyInstance, userId: string, nome: string): boolean {
  const doBanco = app.db
    .select({ caso: maps.campaignId })
    .from(clues)
    .innerJoin(maps, eq(maps.id, clues.mapId))
    .where(eq(clues.imagem, nome))
    .all()
    .map((l) => l.caso);
  const casos = [...new Set([...doBanco, ...app.mesas.casosComPistaQueUsa(nome)])];
  if (casos.length === 0) return false;

  const vinculos = app.db
    .select({ campaignId: memberships.campaignId, papel: memberships.papel })
    .from(memberships)
    .where(and(eq(memberships.userId, userId), inArray(memberships.campaignId, casos)))
    .all();
  if (vinculos.length === 0) return false;
  if (vinculos.some((v) => v.papel === 'mestre')) return true;

  for (const v of vinculos) {
    const mesa = app.mesas.obter(v.campaignId);
    const visivelNoMapa = mesa.estado.pistas.some(
      (p) => p.imagem === nome && pistaParaJogador(p, mesa.estado)?.descoberta === true,
    );
    if (visivelNoMapa) return true;

    const visivelNoInventario = mesa.estado.comAlguem.some((posse) => {
      const pista =
        mesa.estado.pistas.find((p) => p.id === posse.pistaId) ??
        mesa.estado.pistasDoCaso?.find((p) => p.id === posse.pistaId);
      const img = pista !== undefined ? (pista.imagem ?? null) : (posse.imagem ?? null);
      if (img !== nome) return false;
      if (posse.apresentada) return true;
      return donoDoPersonagemNoCaso(app.db, v.campaignId, posse.personagemId)?.donoId === userId;
    });
    if (visivelNoInventario) return true;
  }
  return false;
}

/** Foto ou token de ficha: o dono do personagem, ou quem está num caso onde ele aparece. */
function podeVerImagemDeFicha(app: FastifyInstance, userId: string, nome: string): boolean {
  const usam = app.db
    .select()
    .from(characters)
    .where(or(eq(characters.foto, nome), eq(characters.tokenImg, nome)))
    .all();
  if (usam.some((p) => p.ownerId === userId)) return true;
  const casos = [...new Set(usam.flatMap((p) => campanhasDo(app.db, p)))];
  if (casos.length === 0) return false;
  const membro = app.db
    .select({ campaignId: memberships.campaignId })
    .from(memberships)
    .where(and(eq(memberships.userId, userId), inArray(memberships.campaignId, casos)))
    .get();
  return membro !== undefined;
}

/**
 * Mapa, token ou prop: o mestre do caso vê sempre (prepara mapas antes de mostrar). O jogador, só o
 * que a mesa mostra a ele agora: o mapa na mesa, os tokens e os props que ele vê (fora do breu e
 * não ocultos). Mapa preparado e NPC escondido não vazam pelo endereço do arquivo.
 */
function podeVerImagemDaMesa(app: FastifyInstance, userId: string, nome: string): boolean {
  const casos = [...new Set(casosDaMesa(app, nome))];
  if (casos.length === 0) return false;
  const vinculos = app.db
    .select({
      campaignId: memberships.campaignId,
      papel: memberships.papel,
      personagemId: memberships.characterId,
    })
    .from(memberships)
    .where(and(eq(memberships.userId, userId), inArray(memberships.campaignId, casos)))
    .all();
  return vinculos.some((v) => {
    if (v.papel === 'mestre') return true;
    const visao = projetarEstado(
      { id: userId, papel: 'jogador', personagemId: v.personagemId },
      app.mesas.obter(v.campaignId).estado,
    );
    return (
      visao.mapa?.imagem === nome ||
      visao.tokens.some((t) => t.imagem === nome) ||
      visao.props.some((p) => p.imagem === nome)
    );
  });
}

/**
 * Música da trilha (RF-71): o mestre do caso ouve sempre (para conferir antes de tocar); o
 * jogador, só a que está tocando na mesa dele agora.
 */
function podeOuvirMusica(app: FastifyInstance, userId: string, nome: string): boolean {
  const casos = app.db
    .select({ caso: tracks.campaignId })
    .from(tracks)
    .where(eq(tracks.arquivo, nome))
    .all()
    .map((l) => l.caso);
  if (casos.length === 0) return false;
  const vinculos = app.db
    .select({ campaignId: memberships.campaignId, papel: memberships.papel })
    .from(memberships)
    .where(and(eq(memberships.userId, userId), inArray(memberships.campaignId, casos)))
    .all();
  return vinculos.some(
    (v) =>
      v.papel === 'mestre' || app.mesas.existente(v.campaignId)?.estado.trilha?.arquivo === nome,
  );
}

const TIPO_DA_MUSICA: Record<string, string> = {
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  wav: 'audio/wav',
};

/**
 * Um pedaço do arquivo (cabeçalho Range). O navegador pede assim para pular para o meio da música,
 * como faz quem entra com a trilha já tocando. Devolve nulo se o pedido não fizer sentido.
 */
export function faixaDoPedido(
  range: string,
  tamanho: number,
): { inicio: number; fim: number } | null {
  const partes = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!partes) return null;
  const [, de = '', ate = ''] = partes;
  if (de === '' && ate === '') return null;
  // "bytes=-500": os últimos 500 bytes.
  const inicio = de === '' ? Math.max(0, tamanho - Number(ate)) : Number(de);
  const fim = de === '' || ate === '' ? tamanho - 1 : Math.min(Number(ate), tamanho - 1);
  if (inicio > fim || inicio >= tamanho) return null;
  return { inicio, fim };
}

/** Capa do caso (RF-04): quem é do caso vê. Quem só tem o convite usa /api/convites/:codigo/capa. */
function podeVerCapa(app: FastifyInstance, userId: string, nome: string): boolean {
  const membro = app.db
    .select({ id: campaigns.id })
    .from(campaigns)
    .innerJoin(memberships, eq(memberships.campaignId, campaigns.id))
    .where(and(eq(campaigns.capa, nome), eq(memberships.userId, userId)))
    .get();
  return membro !== undefined;
}

/** Quem pode ver o arquivo, conforme o que ele é: imagem de ficha, da mesa, de pista ou capa. */
function podeVerArquivo(app: FastifyInstance, userId: string, nome: string): boolean {
  return (
    podeVerImagemDeFicha(app, userId, nome) ||
    podeVerImagemDaMesa(app, userId, nome) ||
    podeVerImagemDePista(app, userId, nome) ||
    podeVerCapa(app, userId, nome)
  );
}

export function rotasDeArquivos(app: FastifyInstance) {
  app.get<{ Params: { nome: string } }>('/arquivos/:nome', async (request, reply) => {
    const { nome } = request.params;
    if (NOME_DE_MUSICA.test(nome)) {
      if (!podeOuvirMusica(app, usuarioLogado(request).id, nome)) throw ARQUIVO_NAO_ENCONTRADO;
      let musica: Buffer;
      try {
        musica = await readFile(join(app.config.UPLOADS_DIR, nome));
      } catch {
        throw ARQUIVO_NAO_ENCONTRADO;
      }
      reply
        .header('cache-control', CACHE_DOS_ARQUIVOS)
        .header('accept-ranges', 'bytes')
        .type(TIPO_DA_MUSICA[extname(nome).slice(1)] ?? 'application/octet-stream');
      const range = request.headers.range;
      if (!range) return reply.send(musica);
      const pedaco = faixaDoPedido(range, musica.length);
      if (!pedaco) {
        return reply
          .status(416)
          .header('content-range', `bytes */${String(musica.length)}`)
          .send();
      }
      return reply
        .status(206)
        .header(
          'content-range',
          `bytes ${String(pedaco.inicio)}-${String(pedaco.fim)}/${String(musica.length)}`,
        )
        .send(musica.subarray(pedaco.inicio, pedaco.fim + 1));
    }
    if (!NOME_DE_ARQUIVO.test(nome)) throw ARQUIVO_NAO_ENCONTRADO;
    if (!podeVerArquivo(app, usuarioLogado(request).id, nome)) throw ARQUIVO_NAO_ENCONTRADO;

    let conteudo: Buffer;
    try {
      conteudo = await readFile(join(app.config.UPLOADS_DIR, nome));
    } catch {
      throw ARQUIVO_NAO_ENCONTRADO;
    }
    return reply.header('cache-control', CACHE_DOS_ARQUIVOS).type('image/webp').send(conteudo);
  });
}
