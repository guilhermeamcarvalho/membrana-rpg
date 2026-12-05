// Confirmação do e-mail do cadastro (só com SMTP configurado). O cadastro manda um link com um
// código aleatório; o banco guarda só o hash dele. Abrir o link marca o e-mail como confirmado,
// e aí o Discord com o mesmo e-mail pode se ligar sozinho à conta (discord.ts).
//   GET  /api/auth/confirmar-email?codigo=…   o link do e-mail: confirma e volta para o perfil
//   POST /api/auth/reenviar-confirmacao       manda o link de novo (quem está logado)
import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, isNull, lt } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { esquemaEsqueci } from '@membrana/shared';
import type { Banco } from '../../db/index.ts';
import { emailTokens, users } from '../../db/schema.ts';
import { mensagemDeConfirmacao } from '../../correio.ts';
import { ErroDaApi, validar } from '../erros.ts';
import { type Usuario } from './sessao.ts';

/** O link vale por 2 dias. */
export const VALIDADE_DO_LINK_MS = 2 * 24 * 60 * 60 * 1000;

const hash = (codigo: string) => createHash('sha256').update(codigo).digest('hex');

/** Grava um código novo para o e-mail da pessoa e devolve o código (vai só no link). */
export function criarCodigo(db: Banco, userId: string, email: string, agora = Date.now()) {
  // Aproveita para limpar os vencidos.
  db.delete(emailTokens)
    .where(lt(emailTokens.expiraEm, new Date(agora)))
    .run();
  const codigo = randomBytes(32).toString('base64url');
  db.insert(emailTokens)
    .values({ id: hash(codigo), userId, email, expiraEm: new Date(agora + VALIDADE_DO_LINK_MS) })
    .run();
  return codigo;
}

/**
 * Manda o link de confirmação, se houver correio. Falha no envio não derruba o cadastro: vai para o
 * log, e a pessoa pode pedir de novo no perfil. Devolve se mandou.
 */
export async function enviarConfirmacao(
  app: FastifyInstance,
  request: FastifyRequest,
  usuario: Pick<Usuario, 'id' | 'nome' | 'email'>,
): Promise<boolean> {
  if (!app.correio || !usuario.email) return false;
  const codigo = criarCodigo(app.db, usuario.id, usuario.email);
  const link = `${app.config.BASE_URL}/api/auth/confirmar-email?codigo=${codigo}`;
  try {
    await app.correio.enviar(mensagemDeConfirmacao(usuario.email, usuario.nome, link));
    return true;
  } catch (erro) {
    request.log.error({ err: erro }, 'não deu para mandar o e-mail de confirmação');
    return false;
  }
}

export function rotasDeConfirmacao(app: FastifyInstance) {
  // Contra pedir o e-mail sem parar: 3 por 10 minutos, por conta ou por IP + e-mail.
  const porConta = app.createRateLimit({
    max: 3,
    timeWindow: 10 * 60_000,
    keyGenerator: (request) => {
      if (request.usuario) return `reenviar:${request.usuario.id}`;
      const corpo = request.body as { email?: unknown } | undefined;
      const email = typeof corpo?.email === 'string' ? corpo.email.trim().toLowerCase() : '';
      return `reenviar:${request.ip}:${email}`;
    },
  });

  app.get<{ Querystring: { codigo?: string } }>('/auth/confirmar-email', (request, reply) => {
    const destino = request.usuario ? '/perfil' : '/entrar';
    const codigo = request.query.codigo;
    const achado = codigo
      ? app.db
          .select()
          .from(emailTokens)
          .where(and(eq(emailTokens.id, hash(codigo)), gt(emailTokens.expiraEm, new Date())))
          .get()
      : undefined;
    if (!achado) return reply.redirect(`${destino}?email=invalido`);
    // Só confirma se a conta ainda tem o mesmo e-mail do link.
    app.db
      .update(users)
      .set({ emailConfirmadoEm: new Date() })
      .where(and(eq(users.id, achado.userId), eq(users.email, achado.email)))
      .run();
    app.db.delete(emailTokens).where(eq(emailTokens.userId, achado.userId)).run();
    return reply.redirect(`${destino}?email=confirmado`);
  });

  app.post(
    '/auth/reenviar-confirmacao',
    {
      preHandler: [
        async (request) => {
          const r = await porConta(request);
          if (!r.isAllowed && r.isExceeded) {
            throw new ErroDaApi(
              429,
              'MUITAS_TENTATIVAS',
              'Já mandamos alguns e-mails. Espere uns minutos e confira a caixa de spam.',
            );
          }
        },
      ],
    },
    async (request, reply) => {
      if (request.usuario) {
        const usuario = request.usuario;
        if (usuario.emailConfirmado) {
          throw new ErroDaApi(409, 'JA_CONFIRMADO', 'Seu e-mail já está confirmado.');
        }
        if (!app.correio || !usuario.email) {
          throw new ErroDaApi(
            503,
            'EMAIL_DESLIGADO',
            'Este servidor não manda e-mails. Fale com quem cuida dele.',
          );
        }
        if (!(await enviarConfirmacao(app, request, usuario))) {
          throw new ErroDaApi(
            502,
            'EMAIL_FALHOU',
            'Não deu para mandar o e-mail agora. Tente de novo em instantes.',
          );
        }
        return reply.status(204).send();
      }

      if (!request.body || typeof request.body !== 'object' || !('email' in request.body)) {
        throw new ErroDaApi(401, 'NAO_AUTENTICADO', 'Entre na sua conta para continuar.');
      }
      const { email } = validar(esquemaEsqueci, request.body);
      if (!app.correio) {
        throw new ErroDaApi(
          503,
          'EMAIL_DESLIGADO',
          'Este servidor não manda e-mails. Fale com quem cuida dele.',
        );
      }
      const conta = app.db
        .select({ id: users.id, nome: users.nome, email: users.email })
        .from(users)
        .where(and(eq(users.email, email), isNull(users.emailConfirmadoEm)))
        .get();
      if (conta && !(await enviarConfirmacao(app, request, conta))) {
        throw new ErroDaApi(
          502,
          'EMAIL_FALHOU',
          'Não deu para mandar o e-mail agora. Tente de novo em instantes.',
        );
      }
      return reply.status(204).send();
    },
  );
}
