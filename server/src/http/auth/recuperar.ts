// Esqueci a senha (4.21). Só com SMTP configurado; sem ele, o mestre segue usando o script
// reset-senha. O link leva um código aleatório; o banco guarda só o hash, com validade de 30
// minutos e a marca de uso: vale uma vez só.
//   POST /api/auth/esqueci     { email }          204 e manda o link; 404 se o e-mail não tem conta
//   POST /api/auth/redefinir   { token, senha }   troca a senha, derruba as sessões e já entra
import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, isNull, lt } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { esquemaEsqueci, esquemaRedefinir } from '@membrana/shared';
import { mensagemDeRedefinicao } from '../../correio.ts';
import type { Banco } from '../../db/index.ts';
import { identities, passwordResets, sessions, users } from '../../db/schema.ts';
import { ErroDaApi, validar } from '../erros.ts';
import { gerarHash } from './senha.ts';
import {
  buscarUsuario,
  CONTA_BLOQUEADA,
  contaBloqueada,
  criarSessao,
  gravarCookie,
} from './sessao.ts';

/** O link vale 30 minutos. */
export const VALIDADE_DA_REDEFINICAO_MS = 30 * 60 * 1000;

const hash = (codigo: string) => createHash('sha256').update(codigo).digest('hex');

const LINK_INVALIDO = new ErroDaApi(
  400,
  'LINK_INVALIDO',
  'Este link venceu ou já foi usado. Peça outro em "Esqueci a senha".',
);

// O cadastro já diz quando um e-mail tem conta, então aqui também dizemos: quem errou o e-mail
// fica sabendo na hora, em vez de esperar um link que nunca chega.
const EMAIL_SEM_CONTA = new ErroDaApi(404, 'EMAIL_SEM_CONTA', 'Não há conta com este e-mail.', {
  email: 'Não há conta com este e-mail. Confira o endereço ou crie uma conta.',
});

const EMAIL_DESLIGADO = new ErroDaApi(
  503,
  'EMAIL_DESLIGADO',
  'Este servidor não manda e-mails. Peça ao mestre do grupo para redefinir sua senha.',
);

/** A conta que entra com este e-mail (pela senha ou pelo e-mail da conta). */
function contaDoEmail(db: Banco, email: string) {
  const pelaIdentidade = db
    .select({ id: identities.userId })
    .from(identities)
    .where(and(eq(identities.provedor, 'email'), eq(identities.idExterno, email)))
    .get();
  if (pelaIdentidade) return pelaIdentidade.id;
  return db.select({ id: users.id }).from(users).where(eq(users.email, email)).get()?.id ?? null;
}

/** Grava um código novo para a pessoa e devolve o código (vai só no link). */
export function criarRedefinicao(db: Banco, userId: string, agora = Date.now()) {
  db.delete(passwordResets)
    .where(lt(passwordResets.expiraEm, new Date(agora)))
    .run();
  const codigo = randomBytes(32).toString('base64url');
  db.insert(passwordResets)
    .values({ id: hash(codigo), userId, expiraEm: new Date(agora + VALIDADE_DA_REDEFINICAO_MS) })
    .run();
  return codigo;
}

export function rotasDeRecuperacao(app: FastifyInstance) {
  // Contra usar o servidor para mandar e-mail sem parar: 3 por 10 minutos por IP e por e-mail.
  const emailDoCorpo = (request: FastifyRequest) => {
    const corpo = request.body as { email?: unknown } | undefined;
    return typeof corpo?.email === 'string' ? corpo.email.trim().toLowerCase() : '';
  };
  const porIp = app.createRateLimit({
    max: 3,
    timeWindow: 10 * 60_000,
    keyGenerator: (request) => `esqueci:ip:${request.ip}`,
  });
  const porEmail = app.createRateLimit({
    max: 3,
    timeWindow: 10 * 60_000,
    keyGenerator: (request) => `esqueci:email:${emailDoCorpo(request)}`,
  });
  const tentativasDeRedefinir = app.createRateLimit({
    max: 10,
    timeWindow: 10 * 60_000,
    keyGenerator: (request) => `redefinir:ip:${request.ip}`,
  });

  app.post(
    '/auth/esqueci',
    {
      preHandler: async (request) => {
        const resultados = await Promise.all([porIp(request), porEmail(request)]);
        if (resultados.some((r) => !r.isAllowed && r.isExceeded)) {
          throw new ErroDaApi(
            429,
            'MUITAS_TENTATIVAS',
            'Já mandamos alguns e-mails. Espere uns minutos e confira a caixa de spam.',
          );
        }
      },
    },
    async (request, reply) => {
      if (!app.correio) throw EMAIL_DESLIGADO;
      const { email } = validar(esquemaEsqueci, request.body);
      const userId = contaDoEmail(app.db, email);
      if (!userId) throw EMAIL_SEM_CONTA;
      const usuario = buscarUsuario(app.db, userId);
      const codigo = criarRedefinicao(app.db, userId);
      const link = `${app.config.BASE_URL}/redefinir-senha?token=${codigo}`;
      try {
        await app.correio.enviar(mensagemDeRedefinicao(email, usuario?.nome ?? '', link));
      } catch (erro) {
        // Não conta para quem pediu: o erro vai para o log.
        request.log.error({ err: erro }, 'não deu para mandar o e-mail de redefinição');
      }
      return reply.status(204).send();
    },
  );

  app.post(
    '/auth/redefinir',
    {
      preHandler: async (request) => {
        const r = await tentativasDeRedefinir(request);
        if (!r.isAllowed && r.isExceeded) {
          throw new ErroDaApi(429, 'MUITAS_TENTATIVAS', 'Espere uns minutos e tente de novo.');
        }
      },
    },
    async (request, reply) => {
      const { token, senha } = validar(esquemaRedefinir, request.body);
      const agora = new Date();
      const pedido = app.db
        .select()
        .from(passwordResets)
        .where(
          and(
            eq(passwordResets.id, hash(token)),
            gt(passwordResets.expiraEm, agora),
            isNull(passwordResets.usadoEm),
          ),
        )
        .get();
      if (!pedido) throw LINK_INVALIDO;

      const conta = app.db
        .select({ email: users.email })
        .from(users)
        .where(eq(users.id, pedido.userId))
        .get();
      const senhaHash = await gerarHash(senha);
      const login = app.db
        .select({ idExterno: identities.idExterno })
        .from(identities)
        .where(and(eq(identities.userId, pedido.userId), eq(identities.provedor, 'email')))
        .get();
      const email = login?.idExterno ?? conta?.email;
      if (!email) throw LINK_INVALIDO;
      // Bloqueada: o link não troca a senha nem abre sessão.
      if (contaBloqueada(app.db, pedido.userId)) {
        throw new ErroDaApi(403, 'CONTA_BLOQUEADA', CONTA_BLOQUEADA);
      }

      app.db.transaction((tx) => {
        // Marca o uso antes de tudo: dois cliques no mesmo link não trocam a senha duas vezes.
        const marcado = tx
          .update(passwordResets)
          .set({ usadoEm: agora })
          .where(and(eq(passwordResets.id, pedido.id), isNull(passwordResets.usadoEm)))
          .returning({ id: passwordResets.id })
          .all();
        if (marcado.length === 0) throw LINK_INVALIDO;
        // Quem só entrava pelo Discord passa a ter e-mail e senha também.
        tx.insert(identities)
          .values({ userId: pedido.userId, provedor: 'email', idExterno: email, senhaHash })
          .onConflictDoUpdate({
            target: [identities.provedor, identities.idExterno],
            set: { senhaHash },
          })
          .run();
        // As outras sessões deixam de valer, e os outros links pedidos também.
        tx.delete(sessions).where(eq(sessions.userId, pedido.userId)).run();
        tx.delete(passwordResets)
          .where(and(eq(passwordResets.userId, pedido.userId), isNull(passwordResets.usadoEm)))
          .run();
        // Abrir o link prova que o e-mail é da pessoa.
        tx.update(users)
          .set({ emailConfirmadoEm: agora })
          .where(and(eq(users.id, pedido.userId), eq(users.email, email)))
          .run();
      });

      // Já entra, só neste aparelho (sem "manter conectado").
      gravarCookie(reply, app.config, criarSessao(app.db, pedido.userId, false), false);
      return { usuario: buscarUsuario(app.db, pedido.userId) };
    },
  );
}
