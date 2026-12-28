// A página de administração. Registrado com o prefixo /api; só quem o script `tornar-admin` marcou
// usa. Para todos os outros, logados ou não, estas rotas não existem (404), como a página.
//   GET  /api/admin/pessoas                         as contas, com entrada, último acesso e casos
//   POST /api/admin/pessoas/:id/senha               senha provisória, que derruba as sessões
//   POST /api/admin/pessoas/:id/sessoes/encerrar    desconecta a pessoa de todos os aparelhos
//   POST /api/admin/pessoas/:id/bloquear            ela não entra mais, e as sessões caem
//   POST /api/admin/pessoas/:id/desbloquear
//   GET  /api/admin/casos                           os casos (sem os de treino) e o seu papel neles
//   GET  /api/admin/sistema                         versão, e-mail, Discord, banco, uploads, backup
//
// Apagar contas ou casos e mexer no que há dentro de um caso continuam fora daqui, de propósito.
import { readdir, readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { and, count, desc, eq, gt, inArray, isNotNull, isNull, max, or, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyPluginAsync, FastifyRequest } from 'fastify';
import type {
  CasoNoAdmin,
  PessoaNoAdmin,
  SenhaProvisoriaNoAdmin,
  SistemaNoAdmin,
} from '@membrana/shared';
import {
  campaigns,
  characters,
  clues,
  identities,
  maps,
  memberships,
  sessionLog,
  sessions,
  users,
} from '../../db/schema.ts';
import { redefinirSenha, senhaProvisoria } from '../../scripts/reset-senha.ts';
import { ErroDaApi } from '../erros.ts';

/** O e-mail das contas prontas da /demo: ninguém as bloqueia nem troca a senha delas por aqui. */
const DOMINIO_DA_DEMO = '@demo.membrana.app';
const ehDemo = (email: string | null) => email?.endsWith(DOMINIO_DA_DEMO) ?? false;

/** O arquivo que o backup.sh grava, ao lado do banco, quando o backup dá certo. */
export const ARQUIVO_DO_ULTIMO_BACKUP = 'ultimo-backup';

const NAO_ENCONTRADA = () => new ErroDaApi(404, 'NAO_ENCONTRADO', 'Página não encontrada.');

/** Só o administrador passa; os outros nem ficam sabendo que a rota existe. */
function exigirAdmin(request: FastifyRequest) {
  if (!request.usuario?.admin) throw NAO_ENCONTRADA();
  return Promise.resolve();
}

const iso = (data: Date | null | undefined) => (data ? data.toISOString() : null);

/** A conta do alvo, recusando a própria (quem administra não se tranca para fora) e as da demo. */
function alvo(app: FastifyInstance, request: FastifyRequest<{ Params: { id: string } }>) {
  const conta = app.db
    .select({ id: users.id, nome: users.nome, email: users.email, admin: users.admin })
    .from(users)
    .where(eq(users.id, request.params.id))
    .get();
  if (!conta) throw new ErroDaApi(404, 'PESSOA_NAO_ENCONTRADA', 'Esta conta não existe mais.');
  if (ehDemo(conta.email)) {
    throw new ErroDaApi(400, 'CONTA_DA_DEMO', 'As contas da demo não mudam por aqui.');
  }
  return conta;
}

function recusarAPropria(request: FastifyRequest, id: string, o_que: string) {
  if (request.usuario?.id === id) {
    throw new ErroDaApi(400, 'A_PROPRIA_CONTA', `Você não pode ${o_que} a sua própria conta.`);
  }
}

function pessoas(app: FastifyInstance): PessoaNoAdmin[] {
  const contas = app.db
    .select({
      id: users.id,
      nome: users.nome,
      email: users.email,
      criadoEm: users.criadoEm,
      ultimoAcessoEm: users.ultimoAcessoEm,
      bloqueadoEm: users.bloqueadoEm,
      admin: users.admin,
    })
    .from(users)
    .orderBy(desc(users.criadoEm))
    .all();
  const entradas = app.db
    .select({ userId: identities.userId, provedor: identities.provedor })
    .from(identities)
    .all();
  const papeis = app.db
    .select({ userId: memberships.userId, papel: memberships.papel, total: count() })
    .from(memberships)
    .innerJoin(campaigns, eq(campaigns.id, memberships.campaignId))
    .where(isNull(campaigns.treino))
    .groupBy(memberships.userId, memberships.papel)
    .all();
  const abertas = app.db
    .select({ userId: sessions.userId, total: count() })
    .from(sessions)
    .where(gt(sessions.expiraEm, new Date()))
    .groupBy(sessions.userId)
    .all();

  return contas.map((c) => ({
    id: c.id,
    nome: c.nome,
    email: c.email,
    entradas: [...new Set(entradas.filter((e) => e.userId === c.id).map((e) => e.provedor))].sort(),
    criadaEm: c.criadoEm.toISOString(),
    ultimoAcessoEm: iso(c.ultimoAcessoEm),
    bloqueadaEm: iso(c.bloqueadoEm),
    admin: c.admin,
    demo: ehDemo(c.email),
    casos: {
      mestre: papeis.find((p) => p.userId === c.id && p.papel === 'mestre')?.total ?? 0,
      jogador: papeis.find((p) => p.userId === c.id && p.papel === 'jogador')?.total ?? 0,
    },
    sessoes: abertas.find((s) => s.userId === c.id)?.total ?? 0,
  }));
}

function casos(app: FastifyInstance, euId: string): CasoNoAdmin[] {
  const lista = app.db
    .select({
      id: campaigns.id,
      numero: campaigns.numero,
      nome: campaigns.nome,
      criadoEm: campaigns.criadoEm,
      encerradoEm: campaigns.encerradoEm,
      emailDeQuemCriou: users.email,
    })
    .from(campaigns)
    .innerJoin(users, eq(users.id, campaigns.criadoPor))
    .where(isNull(campaigns.treino))
    .orderBy(desc(campaigns.criadoEm))
    .all();
  if (lista.length === 0) return [];
  const ids = lista.map((c) => c.id);

  const membros = app.db
    .select({
      campaignId: memberships.campaignId,
      userId: memberships.userId,
      papel: memberships.papel,
      nome: users.nome,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(inArray(memberships.campaignId, ids))
    .all();
  const porCaso = (linhas: { campaignId: string | null; total: number }[]) =>
    new Map(linhas.map((l) => [l.campaignId, l.total]));
  const cenas = porCaso(
    app.db
      .select({ campaignId: maps.campaignId, total: count() })
      .from(maps)
      .where(inArray(maps.campaignId, ids))
      .groupBy(maps.campaignId)
      .all(),
  );
  const personagens = porCaso(
    app.db
      .select({ campaignId: characters.campaignId, total: count() })
      .from(characters)
      .where(inArray(characters.campaignId, ids))
      .groupBy(characters.campaignId)
      .all(),
  );
  // A pista do mapa diz o caso pelo mapa; a do caso, pela própria coluna.
  const casoDaPista = sql<string>`coalesce(${clues.campaignId}, ${maps.campaignId})`;
  const pistas = porCaso(
    app.db
      .select({ campaignId: casoDaPista, total: count() })
      .from(clues)
      .leftJoin(maps, eq(maps.id, clues.mapId))
      .where(or(inArray(clues.campaignId, ids), inArray(maps.campaignId, ids)))
      .groupBy(casoDaPista)
      .all(),
  );
  const sessoes = new Map(
    app.db
      .select({ campaignId: sessionLog.campaignId, em: max(sessionLog.em) })
      .from(sessionLog)
      .where(and(inArray(sessionLog.campaignId, ids), eq(sessionLog.tipo, 'session.started')))
      .groupBy(sessionLog.campaignId)
      .all()
      .map((l) => [l.campaignId, l.em]),
  );

  return lista.map((c) => {
    const doCaso = membros.filter((m) => m.campaignId === c.id);
    return {
      id: c.id,
      numero: c.numero,
      nome: c.nome,
      mestre: doCaso.find((m) => m.papel === 'mestre')?.nome ?? null,
      jogadores: doCaso.filter((m) => m.papel === 'jogador').length,
      cenas: cenas.get(c.id) ?? 0,
      personagens: personagens.get(c.id) ?? 0,
      pistas: pistas.get(c.id) ?? 0,
      ultimaSessaoEm: iso(sessoes.get(c.id)),
      criadoEm: c.criadoEm.toISOString(),
      encerradoEm: iso(c.encerradoEm),
      demo: ehDemo(c.emailDeQuemCriou),
      meuPapel: doCaso.find((m) => m.userId === euId)?.papel ?? null,
    };
  });
}

/** O tamanho de um arquivo, ou 0 se ele não existe (o WAL some quando o banco fecha). */
async function bytesDe(caminho: string): Promise<number> {
  try {
    return (await stat(caminho)).size;
  } catch {
    return 0;
  }
}

async function uploads(pasta: string): Promise<{ arquivos: number; bytes: number }> {
  let nomes: string[];
  try {
    nomes = await readdir(pasta);
  } catch {
    return { arquivos: 0, bytes: 0 };
  }
  const tamanhos = await Promise.all(nomes.map((n) => bytesDe(join(pasta, n))));
  return { arquivos: nomes.length, bytes: tamanhos.reduce((a, b) => a + b, 0) };
}

/** A data que o backup.sh anotou; nula sem o arquivo ou com uma data que não se lê. */
export async function ultimoBackup(caminhoDoBanco: string): Promise<string | null> {
  try {
    const texto = await readFile(join(dirname(caminhoDoBanco), ARQUIVO_DO_ULTIMO_BACKUP), 'utf8');
    const data = new Date(texto.trim());
    return Number.isNaN(data.getTime()) ? null : data.toISOString();
  } catch {
    return null;
  }
}

export const rotasDeAdmin: FastifyPluginAsync<{ versao: string }> = (app, { versao }) => {
  const { config } = app;
  const admin = { preHandler: exigirAdmin };

  app.get('/admin/pessoas', admin, () => ({ pessoas: pessoas(app) }));

  app.post<{ Params: { id: string } }>(
    '/admin/pessoas/:id/senha',
    admin,
    async (request): Promise<SenhaProvisoriaNoAdmin> => {
      const conta = alvo(app, request);
      if (!conta.email) {
        throw new ErroDaApi(
          400,
          'SEM_EMAIL',
          'Esta conta só entra pelo Discord e não tem e-mail: não há senha para trocar.',
        );
      }
      const senha = senhaProvisoria();
      await redefinirSenha(app.db, conta.email, senha);
      return { nome: conta.nome, email: conta.email, senha };
    },
  );

  app.post<{ Params: { id: string } }>('/admin/pessoas/:id/sessoes/encerrar', admin, (request) => {
    const conta = alvo(app, request);
    recusarAPropria(request, conta.id, 'desconectar');
    const encerradas = app.db.delete(sessions).where(eq(sessions.userId, conta.id)).run().changes;
    return { encerradas };
  });

  app.post<{ Params: { id: string } }>('/admin/pessoas/:id/bloquear', admin, (request) => {
    const conta = alvo(app, request);
    recusarAPropria(request, conta.id, 'bloquear');
    if (conta.admin) {
      throw new ErroDaApi(
        400,
        'ADMIN',
        'Esta conta é de administrador. Tire o administrador pelo script antes de bloquear.',
      );
    }
    app.db.transaction((tx) => {
      tx.update(users)
        .set({ bloqueadoEm: new Date() })
        .where(and(eq(users.id, conta.id), isNull(users.bloqueadoEm)))
        .run();
      tx.delete(sessions).where(eq(sessions.userId, conta.id)).run();
    });
    return { pessoa: pessoas(app).find((p) => p.id === conta.id) };
  });

  app.post<{ Params: { id: string } }>('/admin/pessoas/:id/desbloquear', admin, (request) => {
    const conta = alvo(app, request);
    app.db
      .update(users)
      .set({ bloqueadoEm: null })
      .where(and(eq(users.id, conta.id), isNotNull(users.bloqueadoEm)))
      .run();
    return { pessoa: pessoas(app).find((p) => p.id === conta.id) };
  });

  app.get('/admin/casos', admin, (request) => ({ casos: casos(app, request.usuario?.id ?? '') }));

  app.get('/admin/sistema', admin, async (): Promise<SistemaNoAdmin> => {
    const [banco, wal, arquivos, backup] = await Promise.all([
      bytesDe(config.DATABASE_PATH),
      bytesDe(`${config.DATABASE_PATH}-wal`),
      uploads(config.UPLOADS_DIR),
      ultimoBackup(config.DATABASE_PATH),
    ]);
    return {
      versao,
      node: process.version,
      ligadoDesde: new Date(Date.now() - process.uptime() * 1000).toISOString(),
      smtp: app.correio !== null,
      discord: Boolean(config.DISCORD_CLIENT_ID),
      demo: config.MODO_DEMO,
      bancoBytes: banco + wal,
      uploads: arquivos,
      ultimoBackupEm: backup,
    };
  });

  return Promise.resolve();
};
