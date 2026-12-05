import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { appDeTeste } from '../../teste/apoio.ts';
import { ID_CAMPANHA_DEMO, SENHA_DEMO } from './demo.ts';

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function montar(env?: NodeJS.ProcessEnv) {
  app = await appDeTeste({ discord: null, ...(env && { env }) });
  await app.ready();
  return app;
}

describe('modo demo (/api/auth/demo)', () => {
  it('lista as duas contas e o caso demo quando MODO_DEMO está ligado', async () => {
    const a = await montar();

    const opcoes = await a.inject({ method: 'GET', url: '/api/auth/opcoes' });
    expect(opcoes.statusCode).toBe(200);
    expect(opcoes.json()).toMatchObject({ demo: true });

    const lista = await a.inject({ method: 'GET', url: '/api/auth/demo' });
    expect(lista.statusCode).toBe(200);
    expect(lista.json()).toEqual({
      habilitado: true,
      campanhaId: ID_CAMPANHA_DEMO,
      contas: [
        expect.objectContaining({
          chave: 'mestre',
          nome: 'Mestre Demo',
          email: 'mestre@demo.membrana.app',
          senha: SENHA_DEMO,
          papel: 'mestre',
        }),
        expect.objectContaining({
          chave: 'jogador',
          nome: 'Jogador Demo',
          email: 'jogador@demo.membrana.app',
          senha: SENHA_DEMO,
          papel: 'jogador',
        }),
      ],
    });
  });

  it('entra como Mestre e como Jogador com o caso, mapa, pista e ficha prontos', async () => {
    const a = await montar();

    const entrarMestre = await a.inject({
      method: 'POST',
      url: '/api/auth/demo',
      payload: { conta: 'mestre' },
    });
    expect(entrarMestre.statusCode).toBe(200);
    expect(entrarMestre.json()).toMatchObject({
      campanhaId: ID_CAMPANHA_DEMO,
      usuario: {
        nome: 'Mestre Demo',
        email: 'mestre@demo.membrana.app',
        emailConfirmado: true,
      },
    });
    const cookieMestre =
      entrarMestre.cookies.find((c) => c.name === 'membrana_sessao')?.value ?? '';
    expect(cookieMestre.length).toBeGreaterThan(10);

    const campanhasMestre = await a.inject({
      method: 'GET',
      url: '/api/campanhas',
      cookies: { membrana_sessao: cookieMestre },
    });
    expect(campanhasMestre.statusCode).toBe(200);
    expect(campanhasMestre.json()).toMatchObject({
      campanhas: [{ id: ID_CAMPANHA_DEMO, papel: 'mestre' }],
    });

    const escudo = await a.inject({
      method: 'GET',
      url: `/api/campanhas/${ID_CAMPANHA_DEMO}/escudo`,
      cookies: { membrana_sessao: cookieMestre },
    });
    expect(escudo.statusCode).toBe(200);
    expect(escudo.json()).toMatchObject({
      mapa: { imagem: 'mapa:radio' },
      salas: [{ nome: 'Estúdio B' }],
      pois: [{ nome: 'Mesa de som' }],
      pistas: [{ titulo: 'Fita cassete 33' }],
    });

    // Entra como Jogador pela rota demo (idempotente) e também confere login normal por e-mail/senha.
    const entrarJogador = await a.inject({
      method: 'POST',
      url: '/api/auth/demo',
      payload: { conta: 'jogador' },
    });
    expect(entrarJogador.statusCode).toBe(200);
    const cookieJogador =
      entrarJogador.cookies.find((c) => c.name === 'membrana_sessao')?.value ?? '';

    const campanhasJogador = await a.inject({
      method: 'GET',
      url: '/api/campanhas',
      cookies: { membrana_sessao: cookieJogador },
    });
    expect(campanhasJogador.statusCode).toBe(200);
    expect(campanhasJogador.json()).toMatchObject({
      campanhas: [{ id: ID_CAMPANHA_DEMO, papel: 'jogador' }],
    });

    // Não duplica caso ao chamar novamente.
    await a.inject({ method: 'POST', url: '/api/auth/demo', payload: { conta: 'mestre' } });
    const campanhasDepois = await a.inject({
      method: 'GET',
      url: '/api/campanhas',
      cookies: { membrana_sessao: cookieMestre },
    });
    expect(campanhasDepois.json<{ campanhas: unknown[] }>().campanhas).toHaveLength(1);

    // As credenciais da conta demo também funcionam na tela /entrar normal.
    const loginEmail = await a.inject({
      method: 'POST',
      url: '/api/auth/entrar',
      payload: { email: 'jogador@demo.membrana.app', senha: SENHA_DEMO, manter: false },
    });
    expect(loginEmail.statusCode).toBe(200);
    expect(loginEmail.json()).toMatchObject({
      usuario: { nome: 'Jogador Demo', emailConfirmado: true },
    });
  });

  it('restaura o caso demo ao estado inicial', async () => {
    const a = await montar();
    const entrarMestre = await a.inject({
      method: 'POST',
      url: '/api/auth/demo',
      payload: { conta: 'mestre' },
    });
    const cookieMestre =
      entrarMestre.cookies.find((c) => c.name === 'membrana_sessao')?.value ?? '';

    const renomeado = await a.inject({
      method: 'PATCH',
      url: `/api/campanhas/${ID_CAMPANHA_DEMO}`,
      cookies: { membrana_sessao: cookieMestre },
      payload: { nome: 'Caso alterado no teste' },
    });
    expect(renomeado.statusCode).toBe(200);

    const reset = await a.inject({ method: 'POST', url: '/api/auth/demo/resetar' });
    expect(reset.statusCode).toBe(200);

    const detalhe = await a.inject({
      method: 'GET',
      url: `/api/campanhas/${ID_CAMPANHA_DEMO}`,
      cookies: { membrana_sessao: cookieMestre },
    });
    expect(detalhe.statusCode).toBe(200);
    expect(detalhe.json()).toMatchObject({
      campanha: { nome: 'Sinal na Frequência 88.7 (Demo)' },
    });
  });

  it('desliga as rotas demo quando MODO_DEMO=false', async () => {
    const a = await montar({ MODO_DEMO: 'false' });

    const opcoes = await a.inject({ method: 'GET', url: '/api/auth/opcoes' });
    expect(opcoes.json()).toMatchObject({ demo: false });

    expect((await a.inject({ method: 'GET', url: '/api/auth/demo' })).statusCode).toBe(404);
    expect(
      (
        await a.inject({
          method: 'POST',
          url: '/api/auth/demo',
          payload: { conta: 'mestre' },
        })
      ).statusCode,
    ).toBe(404);
    expect((await a.inject({ method: 'POST', url: '/api/auth/demo/resetar' })).statusCode).toBe(
      404,
    );
  });
});
