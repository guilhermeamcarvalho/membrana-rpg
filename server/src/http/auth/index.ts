// Login (Discord e e-mail), sessão e conta. Registrado com o prefixo /api.
import type { FastifyPluginAsync } from 'fastify';
import { clienteDiscordReal, rotasDoDiscord, type ClienteDiscord } from './discord.ts';
import { rotasDeConfirmacao } from './confirmacao.ts';
import { rotasDeDemo } from './demo.ts';
import { rotasDeEmail } from './email.ts';
import { rotasDeRecuperacao } from './recuperar.ts';
import { apagarSessao, COOKIE_DA_SESSAO, exigirLogin, limparCookie } from './sessao.ts';

export interface OpcoesDeAuth {
  /** Troca o Discord de verdade (os testes passam um falso). Sem config do Discord, fica desligado. */
  discord?: ClienteDiscord | null;
}

export const rotas: FastifyPluginAsync<OpcoesDeAuth> = (app, opcoes) => {
  const { config } = app;
  const discord =
    opcoes.discord !== undefined
      ? opcoes.discord
      : config.DISCORD_CLIENT_ID && config.DISCORD_CLIENT_SECRET
        ? clienteDiscordReal(config.DISCORD_CLIENT_ID, config.DISCORD_CLIENT_SECRET)
        : null;

  /** O que a tela de entrar deve mostrar. */
  app.get('/auth/opcoes', () => ({
    discord: discord !== null,
    /** Se o servidor manda e-mail: o perfil oferece confirmar o e-mail. */
    confirmacaoDeEmail: app.correio !== null,
    /** Se dá para pedir "esqueci a senha" por e-mail (também só com SMTP). */
    recuperarSenha: app.correio !== null,
    /** Se a rota /demo (contas prontas para testar) está ligada. */
    demo: config.MODO_DEMO,
  }));

  rotasDoDiscord(app, config, discord);
  rotasDeEmail(app);
  rotasDeConfirmacao(app);
  rotasDeRecuperacao(app);
  rotasDeDemo(app);

  app.get('/me', { preHandler: exigirLogin }, (request) => ({ usuario: request.usuario }));

  app.post('/auth/sair', (request, reply) => {
    const token = request.cookies[COOKIE_DA_SESSAO];
    if (token) apagarSessao(app.db, token);
    limparCookie(reply, config);
    return reply.status(204).send();
  });

  return Promise.resolve();
};
