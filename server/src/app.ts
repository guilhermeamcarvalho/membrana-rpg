import { existsSync } from 'node:fs';
import { join } from 'node:path';
import Fastify, { type FastifyServerOptions } from 'fastify';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import estaticos from '@fastify/static';
import pacote from '../package.json' with { type: 'json' };
import { rngCripto, type Rng } from '@membrana/shared';
import type { Config } from './config.ts';
import { correioSmtp, type Correio } from './correio.ts';
import type { Banco } from './db/index.ts';
import { NAO_ENCONTRADO, registrarTratadorDeErros } from './http/erros.ts';
import { rotas as rotasDeAuth } from './http/auth/index.ts';
import type { ClienteDiscord } from './http/auth/discord.ts';
import { registrarSessao } from './http/auth/sessao.ts';
import { rotas as rotasDeCampanhas } from './http/campanhas/index.ts';
import { rotas as rotasDeConvites } from './http/convites/index.ts';
import { rotas as rotasDeItens } from './http/itens/index.ts';
import { rotas as rotasDePersonagens } from './http/personagens/index.ts';
import { rotas as rotasDeUploads } from './http/uploads/index.ts';
import { rotasDoPerfil } from './http/perfil.ts';
import { rotas as rotasDoTreino } from './http/treino/index.ts';
import { rotasDeAdmin } from './http/admin/index.ts';
import { ligarMestreDoTreino } from './http/treino/mestre-automatico.ts';
import { criarAvisosDaMesa, type AvisosDaMesa } from './mesa/index.ts';
import { Mesas } from './mesa/mesas.ts';
import { Presenca } from './mesa/presenca.ts';
import { ligarMesaAoVivo } from './mesa/socket.ts';
import { registrarErro } from './observabilidade.ts';

declare module 'fastify' {
  interface FastifyInstance {
    config: Config;
    db: Banco;
    /** Por onde as rotas avisam a mesa ao vivo de uma mudança. */
    mesa: AvisosDaMesa;
    /** As mesas ao vivo em memória, uma por campanha. */
    mesas: Mesas;
    /** Quem está conectado em cada mesa; a Central mostra "Mesa aberta" a partir daqui. */
    presenca: Presenca;
    /** O sorteio dos testes: criptográfico; os testes do servidor passam um com semente. */
    sorteio: Rng;
    /** Envio de e-mail (SMTP), ou nulo quando o servidor não manda e-mail. */
    correio: Correio | null;
  }
}

/** Build do client: em produção, o mesmo processo serve as páginas e a API. */
const PASTA_DO_CLIENT = join(import.meta.dirname, '../../client/dist');

/** Nunca vão para o log: senha, cookie e token, onde quer que apareçam. */
const CAMPOS_SECRETOS = [
  'req.headers.cookie',
  'req.headers.authorization',
  'res.headers["set-cookie"]',
  '*.headers.cookie',
  '*.headers.authorization',
  '*.cookie',
  '*.authorization',
  '*["set-cookie"]',
  '*.senha',
  '*.password',
  '*.token',
  '*.sessao',
];

export function opcoesDoLogger(config: Config): NonNullable<FastifyServerOptions['logger']> {
  if (config.NODE_ENV === 'test') return false;
  const nivel = config.LOG_LEVEL ?? (config.NODE_ENV === 'production' ? 'info' : 'debug');
  return {
    level: nivel,
    redact: { paths: CAMPOS_SECRETOS, censor: '[oculto]' },
    // No dev, log legível; em produção, JSON de uma linha para o journald.
    ...(config.NODE_ENV === 'development' && {
      transport: { target: 'pino-pretty', options: { translateTime: 'SYS:HH:MM:ss' } },
    }),
  };
}

export interface DependenciasDoApp {
  config: Config;
  db: Banco;
  /** Troca o cliente do Discord (os testes passam um falso; `null` desliga). */
  discord?: ClienteDiscord | null;
  /** Sobrescreve o logger padrão (os testes passam `false`). */
  logger?: FastifyServerOptions['logger'];
  /** Troca o sorteio dos dados (os testes passam um previsível). */
  sorteio?: Rng;
  /** Troca o envio de e-mail (os testes passam um falso; `null` desliga). */
  correio?: Correio | null;
  /** Quanto o Mestre do treino espera antes de cada passo, em ms (os testes passam 0). */
  atrasoDoMestreDoTreino?: number;
}

/** A origem (https://host) do DSN do Sentry do navegador, se houver. */
export function origemDoSentryDoClient(config: Pick<Config, 'SENTRY_DSN_CLIENT'>): string[] {
  return config.SENTRY_DSN_CLIENT ? [new URL(config.SENTRY_DSN_CLIENT).origin] : [];
}

/** A versão publicada: o commit que o deploy escreveu ou, sem deploy, a do package.json. */
export function versaoDoApp(config: Pick<Config, 'MEMBRANA_VERSAO'>): string {
  return config.MEMBRANA_VERSAO ?? pacote.version;
}

/** Monta o app sem abrir porta, para os testes usarem `app.inject`. */
export async function criarApp({
  config,
  db,
  logger,
  discord,
  sorteio,
  correio,
  atrasoDoMestreDoTreino,
}: DependenciasDoApp) {
  const opcoes: FastifyServerOptions = {
    logger: logger ?? opcoesDoLogger(config),
    // Atrás do Caddy: o IP real vem no X-Forwarded-For.
    trustProxy: config.NODE_ENV === 'production',
  };
  const app = Fastify(opcoes);

  app.decorate('config', config);
  app.decorate('db', db);
  app.decorate('mesa', criarAvisosDaMesa());
  app.decorate('sorteio', sorteio ?? rngCripto());
  app.decorate(
    'correio',
    correio !== undefined
      ? correio
      : config.SMTP_URL && config.EMAIL_REMETENTE
        ? correioSmtp(config.SMTP_URL, config.EMAIL_REMETENTE)
        : null,
  );
  app.decorate(
    'mesas',
    new Mesas(db, {
      sorteio: app.sorteio,
      aoFalhar: (erro, campanhaId) => {
        app.log.error({ err: erro, campanhaId }, 'não deu para salvar a mesa');
        registrarErro(erro, { metodo: 'MESA', url: '/mesa/salvar' });
      },
    }),
  );
  app.decorate('presenca', new Presenca());
  registrarTratadorDeErros(app);

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        // O navegador só manda erros ao Sentry se a CSP deixar falar com o servidor dele.
        connectSrc: ["'self'", ...origemDoSentryDoClient(config)],
        // `blob:`: a prévia de uma imagem escolhida no computador (o recorte do token) é um
        // endereço local. Sem ele, a prévia fica em branco em produção.
        imgSrc: ["'self'", 'data:', 'blob:'],
      },
    },
  });
  await app.register(cookie, { secret: config.SESSION_SECRET });
  // Limite geral contra abuso; o login tem um limite próprio, bem mais curto (#14).
  await app.register(rateLimit, { max: 300, timeWindow: '1 minute' });
  registrarSessao(app);

  app.get('/health', () => ({ ok: true, versao: versaoDoApp(config) }));

  await app.register(rotasDeAuth, { prefix: '/api', ...(discord !== undefined && { discord }) });
  await app.register(rotasDeCampanhas, { prefix: '/api/campanhas' });
  await app.register(rotasDeConvites, { prefix: '/api' });
  await app.register(rotasDePersonagens, { prefix: '/api' });
  await app.register(rotasDeItens, { prefix: '/api' });
  await app.register(rotasDeUploads, { prefix: '/api' });
  await app.register(rotasDoPerfil, { prefix: '/api' });
  await app.register(rotasDoTreino, { prefix: '/api' });
  await app.register(rotasDeAdmin, { prefix: '/api', versao: versaoDoApp(config) });

  // Mesa ao vivo: carrega o último estado de cada caso em curso e abre o Socket.IO. Ao fechar
  // (SIGTERM do systemd), as conexões caem antes e o que estiver pendente é salvo depois.
  app.mesas.carregarSalvas();
  ligarMesaAoVivo(app);
  ligarMestreDoTreino(app, atrasoDoMestreDoTreino);
  app.addHook('onClose', (_instancia, pronto) => {
    app.mesas.salvarTudo();
    pronto();
  });

  const servirClient = config.NODE_ENV === 'production' && existsSync(PASTA_DO_CLIENT);
  if (servirClient) await app.register(estaticos, { root: PASTA_DO_CLIENT, wildcard: false });

  app.setNotFoundHandler((request, reply) => {
    // Rota do app (como /casos/123) recarregada no navegador: entrega o index.html e o React decide.
    // Arquivo de /assets que não existe (de uma versão anterior, depois de um deploy) é 404 de
    // verdade: devolver o HTML no lugar do JavaScript quebraria a página sem explicação.
    const ehPagina =
      request.method === 'GET' &&
      !request.url.startsWith('/api/') &&
      !request.url.startsWith('/assets/');
    if (servirClient && ehPagina) return reply.sendFile('index.html');
    return reply.status(404).send(NAO_ENCONTRADO);
  });

  return app;
}
