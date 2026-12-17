import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { appDeTeste, correioDeTeste } from '../../teste/apoio.ts';
import { VALIDADE_DA_REDEFINICAO_MS } from './recuperar.ts';

let app: FastifyInstance | undefined;
afterEach(async () => {
  vi.useRealTimers();
  await app?.close();
  app = undefined;
});

const MARTA = {
  nome: 'Marta',
  email: 'marta@exemplo.com',
  senha: 'mare-de-concreto',
  aceite: true,
};
const NOVA = 'torre-de-radio-77';

async function montar(comCorreio = true) {
  const correio = correioDeTeste();
  app = await appDeTeste({ discord: null, correio: comCorreio ? correio.correio : null });
  await app.ready();
  return { a: app, correio };
}

const sessao = (r: { cookies: { name: string; value: string }[] }) =>
  r.cookies.find((c) => c.name === 'membrana_sessao')?.value ?? '';

/** Cria a conta da Marta; quando informado `enviadas`, confirma o e-mail e entra para devolver a sessão. */
async function cadastrar(a: FastifyInstance, enviadas?: { texto: string }[]) {
  const r = await a.inject({ method: 'POST', url: '/api/auth/cadastro', payload: MARTA });
  if (!enviadas) return sessao(r);
  const codigo = /codigo=([\w-]+)/.exec(enviadas.at(-1)?.texto ?? '')?.[1] ?? '';
  await a.inject({ method: 'GET', url: `/api/auth/confirmar-email?codigo=${codigo}` });
  return sessao(await entrar(a, MARTA.senha));
}

const esqueci = (a: FastifyInstance, email: string, ip = '10.0.0.1') =>
  a.inject({ method: 'POST', url: '/api/auth/esqueci', payload: { email }, remoteAddress: ip });

const redefinir = (a: FastifyInstance, token: string, senha = NOVA) =>
  a.inject({ method: 'POST', url: '/api/auth/redefinir', payload: { token, senha } });

const entrar = (a: FastifyInstance, senha: string) =>
  a.inject({ method: 'POST', url: '/api/auth/entrar', payload: { email: MARTA.email, senha } });

/** O código do último link mandado. */
function codigoDoLink(enviadas: { texto: string }[]): string {
  const texto = enviadas.at(-1)?.texto ?? '';
  const achado = /redefinir-senha\?token=([\w-]+)/.exec(texto);
  if (!achado?.[1]) throw new Error('sem link no e-mail');
  return achado[1];
}

describe('esqueci a senha', () => {
  it('manda o link; ele troca a senha, derruba as outras sessões e já entra', async () => {
    const { a, correio } = await montar();
    const antiga = await cadastrar(a, correio.enviadas);
    correio.enviadas.length = 0;

    expect((await esqueci(a, ' Marta@Exemplo.com ')).statusCode).toBe(204);
    expect(correio.enviadas).toHaveLength(1);
    expect(correio.enviadas[0]?.para).toBe(MARTA.email);
    expect(correio.enviadas[0]?.texto).toContain('30 minutos');

    const r = await redefinir(a, codigoDoLink(correio.enviadas));
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ usuario: { nome: 'Marta', emailConfirmado: true } });

    const eu = (cookie: string) =>
      a.inject({ method: 'GET', url: '/api/me', cookies: { membrana_sessao: cookie } });
    expect((await eu(antiga)).statusCode).toBe(401);
    expect((await eu(sessao(r))).statusCode).toBe(200);
    expect((await entrar(a, NOVA)).statusCode).toBe(200);
    expect((await entrar(a, MARTA.senha)).statusCode).toBe(401);
  });

  it('e-mail sem conta: avisa no campo e não manda nada', async () => {
    const { a, correio } = await montar();
    await cadastrar(a);
    correio.enviadas.length = 0;
    const r = await esqueci(a, 'ninguem@exemplo.com');
    expect(r.statusCode).toBe(404);
    expect(r.json()).toMatchObject({
      erro: { codigo: 'EMAIL_SEM_CONTA', campos: { email: expect.any(String) as string } },
    });
    expect(correio.enviadas).toHaveLength(0);
  });

  it('o link vale uma vez só', async () => {
    const { a, correio } = await montar();
    await cadastrar(a);
    await esqueci(a, MARTA.email);
    const token = codigoDoLink(correio.enviadas);

    expect((await redefinir(a, token)).statusCode).toBe(200);
    const segunda = await redefinir(a, token, 'outra-senha-qualquer');
    expect(segunda.statusCode).toBe(400);
    expect(segunda.json()).toMatchObject({ erro: { codigo: 'LINK_INVALIDO' } });
  });

  it('o link vence em 30 minutos', async () => {
    const { a, correio } = await montar();
    await cadastrar(a);
    vi.useFakeTimers({ toFake: ['Date'] });
    await esqueci(a, MARTA.email);
    const token = codigoDoLink(correio.enviadas);

    vi.setSystemTime(Date.now() + VALIDADE_DA_REDEFINICAO_MS + 1000);
    expect((await redefinir(a, token)).statusCode).toBe(400);
  });

  it('pedir de novo invalida o link anterior só depois de usar um deles', async () => {
    const { a, correio } = await montar();
    await cadastrar(a);
    await esqueci(a, MARTA.email);
    const primeiro = codigoDoLink(correio.enviadas);
    await esqueci(a, MARTA.email);
    const segundo = codigoDoLink(correio.enviadas);

    expect((await redefinir(a, segundo)).statusCode).toBe(200);
    expect((await redefinir(a, primeiro, 'outra-senha-qualquer')).statusCode).toBe(400);
  });

  it('senha curta é recusada no campo, sem gastar o link', async () => {
    const { a, correio } = await montar();
    await cadastrar(a);
    await esqueci(a, MARTA.email);
    const token = codigoDoLink(correio.enviadas);

    const curta = await redefinir(a, token, 'curta');
    expect(curta.statusCode).toBe(400);
    expect(curta.json()).toMatchObject({
      erro: { campos: { senha: expect.any(String) as string } },
    });
    expect((await redefinir(a, token)).statusCode).toBe(200);
  });

  it('sem SMTP, diz que o servidor não manda e-mail; /auth/opcoes avisa o client', async () => {
    const { a } = await montar(false);
    expect((await esqueci(a, MARTA.email)).statusCode).toBe(503);
    const opcoes = await a.inject({ method: 'GET', url: '/api/auth/opcoes' });
    expect(opcoes.json()).toMatchObject({ recuperarSenha: false });
  });

  it('limita a 3 pedidos por 10 minutos', async () => {
    const { a } = await montar();
    await cadastrar(a);
    for (let i = 0; i < 3; i++) expect((await esqueci(a, MARTA.email)).statusCode).toBe(204);
    expect((await esqueci(a, MARTA.email)).statusCode).toBe(429);
  });
});
