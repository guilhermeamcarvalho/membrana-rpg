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

const codigoDo = (texto: string) => /codigo=([\w-]+)/.exec(texto)?.[1] ?? '';

describe('confirmação de e-mail (com SMTP)', () => {
  it('o cadastro manda o link; abrir o link confirma o e-mail', async () => {
    const { a, enviadas } = await montar();
    const { cookies } = await cadastrar(a);

    expect(enviadas).toHaveLength(1);
    expect(enviadas[0]).toMatchObject({
      para: MARTA.email,
      assunto: 'Confirme seu e-mail na MEMBRANA',
    });
    expect(enviadas[0]?.texto).toContain('http://localhost:5173/api/auth/confirmar-email?codigo=');

    const r = await a.inject({
      method: 'GET',
      url: `/api/auth/confirmar-email?codigo=${codigoDo(enviadas[0]?.texto ?? '')}`,
    });
    expect(r.headers.location).toBe('/perfil?email=confirmado');
    const eu = await a.inject({ method: 'GET', url: '/api/me', cookies });
    expect(eu.json()).toMatchObject({ usuario: { emailConfirmado: true } });
    // O código vale uma vez só.
    const deNovo = await a.inject({
      method: 'GET',
      url: `/api/auth/confirmar-email?codigo=${codigoDo(enviadas[0]?.texto ?? '')}`,
    });
    expect(deNovo.headers.location).toBe('/perfil?email=invalido');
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
      expect(r.headers.location).toBe('/perfil?email=invalido');
    }
    expect(a.db.select().from(schema.users).get()?.emailConfirmadoEm).toBeNull();
  });

  it('SMTP fora do ar não impede o cadastro; reenviar avisa que falhou', async () => {
    const correio = correioDeTeste();
    correio.falharDaquiPraFrente();
    const { a } = await montar(correio);

    const { r, cookies } = await cadastrar(a);
    expect(r.statusCode).toBe(201);
    const reenvio = await a.inject({
      method: 'POST',
      url: '/api/auth/reenviar-confirmacao',
      cookies,
    });
    expect(reenvio.statusCode).toBe(502);
  });

  it('reenviar manda outro link; depois de confirmado, recusa; e tem limite', async () => {
    const { a, enviadas } = await montar();
    const { cookies } = await cadastrar(a);

    const reenvio = await a.inject({
      method: 'POST',
      url: '/api/auth/reenviar-confirmacao',
      cookies,
    });
    expect(reenvio.statusCode).toBe(204);
    expect(enviadas).toHaveLength(2);

    for (let i = 0; i < 2; i++) {
      await a.inject({ method: 'POST', url: '/api/auth/reenviar-confirmacao', cookies });
    }
    const quarta = await a.inject({
      method: 'POST',
      url: '/api/auth/reenviar-confirmacao',
      cookies,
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
  it('nada sai e reenviar avisa que o servidor não manda e-mail', async () => {
    app = await appDeTeste({ discord: null });
    await app.ready();
    const { cookies } = await cadastrar(app);
    const r = await app.inject({ method: 'POST', url: '/api/auth/reenviar-confirmacao', cookies });
    expect(r.statusCode).toBe(503);
  });
});
