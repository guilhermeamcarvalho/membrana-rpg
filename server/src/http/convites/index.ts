// Convites. Registrado com o prefixo /api.
//   POST /api/campanhas/:id/convites      o mestre cria (vagas, validade)
//   GET  /api/convites/:codigo            qualquer um com o código vê o cartão do convite
//   GET  /api/convites/:codigo/capa       e a capa do caso, se houver (sem login)
//   POST /api/convites/:codigo/aceitar    quem está logado entra no caso como jogador
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { and, eq, sql } from 'drizzle-orm';
import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import {
  esquemaNovoConvite,
  normalizarCodigo,
  podeConvidar,
  type ConvitePublico,
  type EstadoDoConvite,
} from '@membrana/shared';
import type { Banco } from '../../db/index.ts';
import { campaigns, gameSystems, invites, memberships, users } from '../../db/schema.ts';
import { exigirLogin, usuarioLogado } from '../auth/sessao.ts';
import { campanhaVisivel, convitesDoMestre } from '../campanhas/dados.ts';
import { ErroDaApi, validar } from '../erros.ts';
import { CACHE_DOS_ARQUIVOS } from '../uploads/arquivos.ts';
import { inserirConvite } from './dados.ts';

export { gerarCodigo, palavraDoNome } from './dados.ts';

const NAO_ENCONTRADO = new ErroDaApi(
  404,
  'CONVITE_NAO_ENCONTRADO',
  'Código não encontrado. Confira com o mestre.',
  { codigo: 'Código não encontrado. Confira com o mestre.' },
);

const SEM_CAPA = new ErroDaApi(404, 'ARQUIVO_NAO_ENCONTRADO', 'Este caso não tem capa.');

function estado(convite: { vagas: number; usados: number; expiraEm: Date }, agora: number) {
  if (convite.expiraEm.getTime() <= agora) return 'expirado' satisfies EstadoDoConvite;
  if (convite.usados >= convite.vagas) return 'esgotado' satisfies EstadoDoConvite;
  return 'valido' satisfies EstadoDoConvite;
}

function buscarPorCodigo(db: Banco, codigo: string) {
  return db
    .select({
      convite: invites,
      campanha: {
        id: campaigns.id,
        numero: campaigns.numero,
        nome: campaigns.nome,
        gancho: campaigns.gancho,
        capa: campaigns.capa,
        tipoDePersonagens: campaigns.tipoDePersonagens,
        proximaSessao: campaigns.proximaSessao,
      },
      mestre: { nome: users.nome },
      sistema: { nome: gameSystems.nome },
    })
    .from(invites)
    .innerJoin(campaigns, eq(campaigns.id, invites.campaignId))
    .innerJoin(gameSystems, eq(gameSystems.id, campaigns.systemId))
    .innerJoin(users, eq(users.id, campaigns.criadoPor))
    .where(eq(invites.codigo, normalizarCodigo(codigo)))
    .get();
}

function jaParticipa(db: Pick<Banco, 'select'>, campaignId: string, userId: string): boolean {
  return Boolean(
    db
      .select({ papel: memberships.papel })
      .from(memberships)
      .where(and(eq(memberships.campaignId, campaignId), eq(memberships.userId, userId)))
      .get(),
  );
}

export const rotas: FastifyPluginAsync = (app) => {
  // Contra quem tenta adivinhar códigos: 30 consultas por minuto por IP.
  const porIp = app.createRateLimit({
    max: 30,
    timeWindow: 60_000,
    keyGenerator: (request) => `convite:${request.ip}`,
  });
  async function limitar(request: FastifyRequest) {
    const r = await porIp(request);
    if (!r.isAllowed && r.isExceeded) {
      throw new ErroDaApi(429, 'MUITAS_TENTATIVAS', 'Muitas tentativas. Espere 1 minuto.');
    }
  }

  app.post<{ Params: { id: string } }>(
    '/campanhas/:id/convites',
    { preHandler: exigirLogin },
    (request, reply) => {
      const usuario = usuarioLogado(request);
      const { campanha, comMembros } = campanhaVisivel(app.db, request.params.id, usuario);
      if (!podeConvidar(usuario, comMembros)) {
        throw new ErroDaApi(403, 'SO_O_MESTRE', 'Só o mestre deste caso pode convidar.');
      }
      const dados = validar(esquemaNovoConvite, request.body ?? {});

      const codigo = inserirConvite(app.db, {
        campaignId: campanha.id,
        nomeDoCaso: campanha.nome,
        vagas: dados.vagas,
        expiraEmDias: dados.expiraEmDias,
        criadoPor: usuario.id,
      });
      const convite = convitesDoMestre(app.db, campanha.id).find((c) => c.codigo === codigo);
      return reply.status(201).send({ convite, link: `${app.config.BASE_URL}/c/${codigo}` });
    },
  );

  app.get<{ Params: { id: string } }>(
    '/campanhas/:id/convites',
    { preHandler: exigirLogin },
    (request) => {
      const usuario = usuarioLogado(request);
      const { comMembros } = campanhaVisivel(app.db, request.params.id, usuario);
      if (!podeConvidar(usuario, comMembros)) {
        throw new ErroDaApi(403, 'SO_O_MESTRE', 'Só o mestre deste caso vê os convites.');
      }
      return { convites: convitesDoMestre(app.db, request.params.id) };
    },
  );

  app.get<{ Params: { codigo: string } }>(
    '/convites/:codigo',
    { preHandler: limitar },
    (request): { convite: ConvitePublico } => {
      const achado = buscarPorCodigo(app.db, request.params.codigo);
      if (!achado) throw NAO_ENCONTRADO;
      const { convite, campanha, mestre, sistema } = achado;
      return {
        convite: {
          codigo: convite.codigo,
          estado: estado(convite, Date.now()),
          vagasRestantes: Math.max(0, convite.vagas - convite.usados),
          campanha: {
            id: campanha.id,
            numero: campanha.numero,
            nome: campanha.nome,
            gancho: campanha.gancho,
            tipoDePersonagens: campanha.tipoDePersonagens,
            temCapa: campanha.capa !== null,
          },
          mestre,
          sistema,
          proximaSessao: campanha.proximaSessao?.toISOString() ?? null,
          ...(request.usuario && {
            jaParticipa: jaParticipa(app.db, campanha.id, request.usuario.id),
          }),
        },
      };
    },
  );

  // A capa vai junto do cartão: quem recebe o convite ainda não é do caso, então não passa por
  // /api/arquivos. Só a capa do caso do código, com o mesmo limite contra adivinhação.
  app.get<{ Params: { codigo: string } }>(
    '/convites/:codigo/capa',
    { preHandler: limitar },
    async (request, reply) => {
      const capa = buscarPorCodigo(app.db, request.params.codigo)?.campanha.capa;
      if (!capa) throw SEM_CAPA;
      let conteudo: Buffer;
      try {
        conteudo = await readFile(join(app.config.UPLOADS_DIR, capa));
      } catch {
        throw SEM_CAPA;
      }
      return reply.header('cache-control', CACHE_DOS_ARQUIVOS).type('image/webp').send(conteudo);
    },
  );

  app.post<{ Params: { codigo: string } }>(
    '/convites/:codigo/aceitar',
    { preHandler: [exigirLogin, limitar] },
    (request) => {
      const usuario = usuarioLogado(request);
      const achado = buscarPorCodigo(app.db, request.params.codigo);
      if (!achado) throw NAO_ENCONTRADO;
      const { convite, campanha } = achado;

      // Tudo numa transação: duas pessoas aceitando a última vaga ao mesmo tempo não passam juntas.
      app.db.transaction((tx) => {
        if (jaParticipa(tx, campanha.id, usuario.id)) {
          throw new ErroDaApi(409, 'JA_PARTICIPA', 'Você já está neste caso.');
        }
        const atual = estado(convite, Date.now());
        if (atual === 'expirado') {
          throw new ErroDaApi(
            410,
            'CONVITE_EXPIRADO',
            'Este convite expirou. Peça um novo ao mestre.',
          );
        }
        const ocupou = tx
          .update(invites)
          .set({ usados: sql`${invites.usados} + 1` })
          .where(and(eq(invites.id, convite.id), sql`${invites.usados} < ${invites.vagas}`))
          .run();
        if (atual === 'esgotado' || ocupou.changes === 0) {
          throw new ErroDaApi(
            409,
            'CONVITE_ESGOTADO',
            'As vagas deste convite acabaram. Peça um novo ao mestre.',
          );
        }
        tx.insert(memberships)
          .values({
            campaignId: campanha.id,
            userId: usuario.id,
            papel: 'jogador',
            inviteId: convite.id,
            entrouEm: new Date(),
          })
          .run();
      });

      return { campanha: { id: campanha.id, nome: campanha.nome } };
    },
  );

  return Promise.resolve();
};
