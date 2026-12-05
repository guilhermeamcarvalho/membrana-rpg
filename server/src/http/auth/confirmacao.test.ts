import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { schema } from '../../db/index.ts';
import { mensagemDeConfirmacao } from '../../correio.ts';
import { appDeTeste, correioDeTeste } from '../../teste/apoio.ts';
import { criarCodigo, VALIDADE_DO_LINK_MS } from './confirmacao.ts';

const MARTA = {
  nome: 'Marta',
  email: 'marta@exemplo.com',
  senha: 'mare-de-concreto',
  aceite: true,
};

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function montar(correio = correioDeTeste()) {
  app = await appDeTeste({ discord: null, correio: correio.correio });
  await app.ready();
  return { a: app, ...correio };
}

async function cadastrar(a: FastifyInstance) {
  const r = await a.inject({ method: 'POST', url: '/api/auth/cadastro', payload: MARTA });
  const sessao = r.cookies.find((c) => c.name === 'membrana_sessao')?.value ?? '';
  return { r, cookies: { membrana_sessao: sessao } };
}

function entrar(a: FastifyInstance, email = MARTA.email, senha = MARTA.senha) {
  return a.inject({ method: 'POST', url: '/api/auth/entrar', payload: { email, senha } });
}

const codigoDo = (texto: string) => /codigo=([\w-]+)/.exec(texto)?.[1] ?? '';

describe('confirmação de e-mail (com SMTP)', () => {
  it('o cadastro manda o link sem abrir sessão; só entra depois de confirmar', async () => {
    const { a, enviadas } = await montar();
    const { r: cadastro, cookies } = await cadastrar(a);

    expect(cadastro.statusCode).toBe(201);
    expect(cadastro.json()).toMatchObject({
      precisaConfirmar: true,
      usuario: { email: MARTA.email, emailConfirmado: false },
    });
    expect(cookies.membrana_sessao).toBe('');

    expect(enviadas).toHaveLength(1);
    expect(enviadas[0]).toMatchObject({
      para: MARTA.email,
      assunto: 'Confirme seu e-mail na MEMBRANA',
    });
    expect(enviadas[0]?.texto).toContain('http://localhost:5173/api/auth/confirmar-email?codigo=');

    // Antes de confirmar, senha errada continua 401 e senha certa bloqueia com 403.
    const senhaErrada = await entrar(a, MARTA.email, 'errada');
    expect(senhaErrada.statusCode).toBe(401);
    const bloqueado = await entrar(a);
    expect(bloqueado.statusCode).toBe(403);
    expect(bloqueado.json()).toMatchObject({ erro: { codigo: 'EMAIL_NAO_CONFIRMADO' } });
    expect(bloqueado.cookies.find((c) => c.name === 'membrana_sessao')).toBeUndefined();

    // Abrir o link confirma e redireciona para o login; depois disso entra normalmente.
    const r = await a.inject({
      method: 'GET',
      url: `/api/auth/confirmar-email?codigo=${codigoDo(enviadas[0]?.texto ?? '')}`,
    });
    expect(r.headers.location).toBe('/entrar?email=confirmado');

    const login = await entrar(a);
    expect(login.statusCode).toBe(200);
    const sessao = login.cookies.find((c) => c.name === 'membrana_sessao')?.value ?? '';
    expect(sessao.length).toBeGreaterThan(10);

    const eu = await a.inject({
      method: 'GET',
      url: '/api/me',
      cookies: { membrana_sessao: sessao },
    });
    expect(eu.json()).toMatchObject({ usuario: { emailConfirmado: true } });

    // O código vale uma vez só.
    const deNovo = await a.inject({
      method: 'GET',
      url: `/api/auth/confirmar-email?codigo=${codigoDo(enviadas[0]?.texto ?? '')}`,
    });
    expect(deNovo.headers.location).toBe('/entrar?email=invalido');
  });

  it('código vencido ou inventado não confirma', async () => {
    const { a } = await montar();
    await cadastrar(a);
    const usuario = a.db.select().from(schema.users).get();
    const vencido = criarCodigo(
      a.db,
      usuario?.id ?? '',
      MARTA.email,
      Date.now() - VALIDADE_DO_LINK_MS - 1,
    );

    for (const codigo of [vencido, 'inventado', '']) {
      const r = await a.inject({
        method: 'GET',
        url: `/api/auth/confirmar-email?codigo=${codigo}`,
      });
      expect(r.headers.location).toBe('/entrar?email=invalido');
    }
    expect(a.db.select().from(schema.users).get()?.emailConfirmadoEm).toBeNull();
  });

  it('SMTP fora do ar não impede o cadastro; reenviar por e-mail avisa que falhou', async () => {
    const correio = correioDeTeste();
    correio.falharDaquiPraFrente();
    const { a } = await montar(correio);

    const { r } = await cadastrar(a);
    expect(r.statusCode).toBe(201);
    const reenvio = await a.inject({
      method: 'POST',
      url: '/api/auth/reenviar-confirmacao',
      payload: { email: MARTA.email },
    });
    expect(reenvio.statusCode).toBe(502);
  });

  it('reenviar sem login manda outro link, respeita limite e não revela e-mails desconhecidos', async () => {
    const { a, enviadas } = await montar();
    await cadastrar(a);

    const desconhecido = await a.inject({
      method: 'POST',
      url: '/api/auth/reenviar-confirmacao',
      payload: { email: 'ninguem@exemplo.com' },
    });
    expect(desconhecido.statusCode).toBe(204);
    expect(enviadas).toHaveLength(1);

    const reenvio = await a.inject({
      method: 'POST',
      url: '/api/auth/reenviar-confirmacao',
      payload: { email: MARTA.email },
    });
    expect(reenvio.statusCode).toBe(204);
    expect(enviadas).toHaveLength(2);

    for (let i = 0; i < 2; i++) {
      await a.inject({
        method: 'POST',
        url: '/api/auth/reenviar-confirmacao',
        payload: { email: MARTA.email },
      });
    }
    const quarta = await a.inject({
      method: 'POST',
      url: '/api/auth/reenviar-confirmacao',
      payload: { email: MARTA.email },
    });
    expect(quarta.statusCode).toBe(429);

    await a.inject({
      method: 'GET',
      url: `/api/auth/confirmar-email?codigo=${codigoDo(enviadas[1]?.texto ?? '')}`,
    });
    expect(a.db.select().from(schema.users).get()?.emailConfirmadoEm).not.toBeNull();
  });

  it('as opções dizem ao client se há confirmação de e-mail', async () => {
    const { a } = await montar();
    expect((await a.inject({ method: 'GET', url: '/api/auth/opcoes' })).json()).toMatchObject({
      confirmacaoDeEmail: true,
    });
  });

  it('o HTML do e-mail escapa o nome de quem se cadastrou', () => {
    const { html } = mensagemDeConfirmacao(
      'x@y.com',
      '<script>alert(1)</script>',
      'https://a/b?c=1&d=2',
    );
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('href="https://a/b?c=1&amp;d=2"');
  });
});

describe('sem SMTP', () => {
  it('nada sai, cadastro já entra e reenviar avisa que o servidor não manda e-mail', async () => {
    app = await appDeTeste({ discord: null });
    await app.ready();
    const { cookies } = await cadastrar(app);
    expect(cookies.membrana_sessao.length).toBeGreaterThan(10);
    const r = await app.inject({ method: 'POST', url: '/api/auth/reenviar-confirmacao', cookies });
    expect(r.statusCode).toBe(503);
  });
});
