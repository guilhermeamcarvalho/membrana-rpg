// Entrar com Discord (OAuth 2, escopos identify e email).
// 1. GET /api/auth/discord: gera o `state`, guarda num cookie assinado e manda para o Discord.
// 2. GET /api/auth/discord/callback: confere o `state`, troca o código pelo perfil,
//    acha ou cria a conta, abre a sessão e volta para a página de onde a pessoa veio.
import { randomBytes } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import { caminhoSeguro } from '@membrana/shared';
import type { Config } from '../../config.ts';
import type { Banco } from '../../db/index.ts';
import { identities, users } from '../../db/schema.ts';
import { contaBloqueada, criarSessao, gravarCookie } from './sessao.ts';

export interface PerfilDiscord {
  id: string;
  nome: string;
  email: string | null;
  emailVerificado: boolean;
}

/** O que o servidor precisa do Discord. Nos testes, entra um falso no lugar. */
export interface ClienteDiscord {
  urlDeAutorizacao(state: string, redirectUri: string): string;
  trocarCodigo(codigo: string, redirectUri: string): Promise<PerfilDiscord>;
}

const API = 'https://discord.com/api/v10';

const respostaDoToken = z.object({ access_token: z.string() });
const respostaDoPerfil = z.object({
  id: z.string(),
  username: z.string(),
  global_name: z.string().nullish(),
  email: z.string().nullish(),
  verified: z.boolean().nullish(),
});

export function clienteDiscordReal(clientId: string, clientSecret: string): ClienteDiscord {
  return {
    urlDeAutorizacao(state, redirectUri) {
      const params = new URLSearchParams({
        response_type: 'code',
        client_id: clientId,
        scope: 'identify email',
        state,
        redirect_uri: redirectUri,
        prompt: 'none', // quem já autorizou antes não vê a tela de consentimento de novo
      });
      return `https://discord.com/oauth2/authorize?${params.toString()}`;
    },

    async trocarCodigo(codigo, redirectUri) {
      const token = await fetch(`${API}/oauth2/token`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code: codigo,
          redirect_uri: redirectUri,
          client_id: clientId,
          client_secret: clientSecret,
        }),
      });
      if (!token.ok) throw new Error(`Discord recusou o código (${String(token.status)})`);
      const { access_token } = respostaDoToken.parse(await token.json());

      const perfil = await fetch(`${API}/users/@me`, {
        headers: { authorization: `Bearer ${access_token}` },
      });
      if (!perfil.ok) throw new Error(`Discord não devolveu o perfil (${String(perfil.status)})`);
      const dados = respostaDoPerfil.parse(await perfil.json());
      return {
        id: dados.id,
        nome: dados.global_name ?? dados.username,
        email: dados.email?.toLowerCase() ?? null,
        emailVerificado: dados.verified === true,
      };
    },
  };
}

/** A conta que ficou ligada a este Discord, ou por que não deu para ligar. */
export type ContaDoDiscord =
  | { userId: string }
  /** Já existe conta de e-mail e senha com este e-mail: ligar só com a pessoa logada nela. */
  | { emailComSenha: true };

/** A conta (se houver) ligada a este Discord. */
function ligadaAoDiscord(db: Pick<Banco, 'select'>, discordId: string): string | null {
  const [ligada] = db
    .select({ userId: identities.userId })
    .from(identities)
    .where(and(eq(identities.provedor, 'discord'), eq(identities.idExterno, discordId)))
    .all();
  return ligada?.userId ?? null;
}

/**
 * Acha a conta ligada a este Discord. Se não houver, liga a uma conta que já use o mesmo e-mail
 * (só se o Discord confirmou o e-mail) ou cria uma conta nova.
 *
 * Conta com senha nunca é ligada sozinha: o cadastro por e-mail não confirma o e-mail, então
 * alguém poderia cadastrar o e-mail de outra pessoa e ficar com a conta que o Discord dela abriria
 * (pré-sequestro). Nesse caso, a pessoa entra com a senha e liga o Discord no perfil.
 */
export function contaDoDiscord(db: Banco, perfil: PerfilDiscord): ContaDoDiscord {
  return db.transaction((tx) => {
    const ligada = ligadaAoDiscord(tx, perfil.id);
    if (ligada) return { userId: ligada };

    const email = perfil.emailVerificado ? perfil.email : null;
    const [mesmoEmail] = email
      ? tx
          .select({ id: users.id, emailConfirmadoEm: users.emailConfirmadoEm })
          .from(users)
          .where(eq(users.email, email))
          .all()
      : [];
    if (mesmoEmail && mesmoEmail.emailConfirmadoEm === null) {
      // Conta com senha e e-mail que ninguém confirmou: pode ser de quem cadastrou o e-mail alheio.
      const temSenha = tx
        .select({ id: identities.userId })
        .from(identities)
        .where(and(eq(identities.userId, mesmoEmail.id), eq(identities.provedor, 'email')))
        .get();
      if (temSenha) return { emailComSenha: true };
    }
    // O Discord confirmou o e-mail: a conta fica com ele confirmado.
    const confirmadoEm = email ? new Date() : null;
    if (mesmoEmail && mesmoEmail.emailConfirmadoEm === null) {
      tx.update(users)
        .set({ emailConfirmadoEm: confirmadoEm })
        .where(eq(users.id, mesmoEmail.id))
        .run();
    }
    const userId =
      mesmoEmail?.id ??
      tx
        .insert(users)
        .values({ nome: perfil.nome, email, emailConfirmadoEm: confirmadoEm })
        .returning({ id: users.id })
        .get().id;

    tx.insert(identities).values({ userId, provedor: 'discord', idExterno: perfil.id }).run();
    return { userId };
  });
}

/**
 * Liga o Discord à conta de quem está logado (pelo perfil). Devolve se ligou, ou se esse Discord
 * já é de outra conta (aí nada muda).
 */
export function ligarDiscord(db: Banco, userId: string, discordId: string): 'ligado' | 'em-uso' {
  return db.transaction((tx) => {
    const ligada = ligadaAoDiscord(tx, discordId);
    if (ligada) return ligada === userId ? 'ligado' : 'em-uso';
    tx.insert(identities).values({ userId, provedor: 'discord', idExterno: discordId }).run();
    return 'ligado';
  });
}

const COOKIE_DO_OAUTH = 'membrana_oauth';
const CAMINHO_DO_OAUTH = '/api/auth/discord';

const estadoGuardado = z.object({
  state: z.string(),
  manter: z.boolean(),
  voltar: z.string(),
  /** Ligar o Discord à conta logada (pelo perfil): o id de quem começou. */
  ligarA: z.string().optional(),
});

/** A regra mora no shared (vale também no client); reexportada para quem importa daqui. */
export { caminhoSeguro };

function voltarParaEntrar(reply: FastifyReply, erro: string) {
  return reply.redirect(`/entrar?erro=${erro}`);
}

/** O caminho de volta com o aviso do resultado (`?discord=ligado`), mantendo a query que já houver. */
function comAviso(caminho: string, aviso: string) {
  return `${caminho}${caminho.includes('?') ? '&' : '?'}discord=${aviso}`;
}

export function rotasDoDiscord(
  app: FastifyInstance,
  config: Config,
  discord: ClienteDiscord | null,
) {
  const redirectUri = `${config.BASE_URL}${CAMINHO_DO_OAUTH}/callback`;
  const cookieDoOauth = {
    path: CAMINHO_DO_OAUTH,
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: config.NODE_ENV === 'production',
    signed: true,
  };

  app.get<{ Querystring: { manter?: string; voltar?: string; ligar?: string } }>(
    '/auth/discord',
    (request, reply) => {
      if (!discord) return voltarParaEntrar(reply, 'discord-indisponivel');

      const state = randomBytes(16).toString('base64url');
      // `ligar=1` com alguém logado: o Discord vai para a conta dessa pessoa, sem abrir sessão.
      const ligarA = request.query.ligar === '1' ? request.usuario?.id : undefined;
      const guardado = {
        state,
        manter: request.query.manter === '1',
        voltar: caminhoSeguro(request.query.voltar),
        ...(ligarA && { ligarA }),
      };
      reply.setCookie(COOKIE_DO_OAUTH, JSON.stringify(guardado), { ...cookieDoOauth, maxAge: 600 });
      return reply.redirect(discord.urlDeAutorizacao(state, redirectUri));
    },
  );

  app.get<{ Querystring: { code?: string; state?: string; error?: string } }>(
    '/auth/discord/callback',
    async (request, reply) => {
      const bruto = request.cookies[COOKIE_DO_OAUTH];
      reply.clearCookie(COOKIE_DO_OAUTH, cookieDoOauth);
      if (!discord) return voltarParaEntrar(reply, 'discord-indisponivel');

      // O cookie é assinado: se alguém mexeu nele, `valid` vem falso.
      const assinado = bruto ? request.unsignCookie(bruto) : null;
      const guardado =
        assinado?.valid && assinado.value
          ? estadoGuardado.safeParse(JSON.parse(assinado.value))
          : null;
      if (!guardado?.success || guardado.data.state !== request.query.state) {
        request.log.warn('login com Discord recusado: state ausente ou diferente');
        return voltarParaEntrar(reply, 'estado-invalido');
      }
      if (request.query.error || !request.query.code) {
        return voltarParaEntrar(reply, 'discord-cancelado');
      }

      let perfil: PerfilDiscord;
      try {
        perfil = await discord.trocarCodigo(request.query.code, redirectUri);
      } catch (erro) {
        request.log.error({ err: erro }, 'falha ao falar com o Discord');
        return voltarParaEntrar(reply, 'discord-falhou');
      }

      const { ligarA } = guardado.data;
      if (ligarA !== undefined) {
        // Quem começou tem que ser quem volta: senão, outra pessoa ligaria o Discord dela.
        if (request.usuario?.id !== ligarA) {
          request.log.warn('ligar Discord recusado: a sessão mudou no meio do caminho');
          return voltarParaEntrar(reply, 'estado-invalido');
        }
        return reply.redirect(
          comAviso(guardado.data.voltar, ligarDiscord(app.db, ligarA, perfil.id)),
        );
      }

      const conta = contaDoDiscord(app.db, perfil);
      if ('emailComSenha' in conta) return voltarParaEntrar(reply, 'discord-email-com-senha');
      const { userId } = conta;
      if (contaBloqueada(app.db, userId)) return voltarParaEntrar(reply, 'conta-bloqueada');
      const token = criarSessao(app.db, userId, guardado.data.manter);
      gravarCookie(reply, config, token, guardado.data.manter);
      return reply.redirect(guardado.data.voltar);
    },
  );
}
