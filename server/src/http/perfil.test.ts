import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import { PREFERENCIAS_PADRAO } from '@membrana/shared';
import { schema } from '../db/index.ts';
import { appDeTeste, casoDeTeste, pessoaLogada } from '../teste/apoio.ts';

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function montar() {
  app = await appDeTeste({ discord: null });
  await app.ready();
  return app;
}

type Cookies = Record<string, string>;

const patch = (a: FastifyInstance, cookies: Cookies, payload: unknown) =>
  a.inject({ method: 'PATCH', url: '/api/perfil', cookies, payload: payload as object });

describe('PATCH /api/perfil', () => {
  it('grava só as preferências que vieram, e /me devolve todas', async () => {
    const a = await montar();
    const marta = pessoaLogada(a, 'Marta');

    const r = await patch(a, marta.cookies, {
      preferencias: { modoDados: 'fisico', volumeDaTrilha: 0.4 },
    });
    expect(r.statusCode).toBe(200);
    await patch(a, marta.cookies, {
      preferencias: { som: true, tema: 'papel', estiloDados: 'osso' },
    });

    const eu = await a.inject({ method: 'GET', url: '/api/me', cookies: marta.cookies });
    expect(eu.json<{ usuario: { preferencias: unknown } }>().usuario.preferencias).toEqual({
      ...PREFERENCIAS_PADRAO,
      modoDados: 'fisico',
      volumeDaTrilha: 0.4,
      som: true,
      tema: 'papel',
      estiloDados: 'osso',
    });
  });

  it('recusa fuso desconhecido e campo que não existe', async () => {
    const a = await montar();
    const marta = pessoaLogada(a, 'Marta');
    expect(
      (await patch(a, marta.cookies, { preferencias: { fuso: 'Lua/Base_Alfa' } })).statusCode,
    ).toBe(400);
    expect((await patch(a, marta.cookies, { preferencias: { tema: 'claro' } })).statusCode).toBe(
      400,
    );
    expect(
      (await patch(a, marta.cookies, { preferencias: { estiloDados: 'neon' } })).statusCode,
    ).toBe(400);
    expect(
      (await patch(a, marta.cookies, { preferencias: { fuso: 'America/Manaus' } })).statusCode,
    ).toBe(200);
  });

  it('troca nome e e-mail; o login passa a ser pelo e-mail novo', async () => {
    const a = await montar();
    const cadastro = await a.inject({
      method: 'POST',
      url: '/api/auth/cadastro',
      payload: {
        nome: 'Marta',
        email: 'marta@exemplo.com',
        senha: 'mare-de-concreto',
        aceite: true,
      },
    });
    const cookies = {
      membrana_sessao: cadastro.cookies.find((c) => c.name === 'membrana_sessao')?.value ?? '',
    };

    const r = await patch(a, cookies, { nome: 'Marta Q.', email: 'Marta.Q@Exemplo.com' });
    expect(r.json()).toMatchObject({
      usuario: { nome: 'Marta Q.', email: 'marta.q@exemplo.com', emailConfirmado: false },
    });

    const entrar = (email: string) =>
      a.inject({
        method: 'POST',
        url: '/api/auth/entrar',
        payload: { email, senha: 'mare-de-concreto' },
      });
    expect((await entrar('marta.q@exemplo.com')).statusCode).toBe(200);
    expect((await entrar('marta@exemplo.com')).statusCode).toBe(401);
  });

  it('não deixa usar o e-mail de outra conta', async () => {
    const a = await montar();
    const marta = pessoaLogada(a, 'Marta');
    a.db.insert(schema.users).values({ nome: 'Iara', email: 'iara@exemplo.com' }).run();
    const r = await patch(a, marta.cookies, { email: 'iara@exemplo.com' });
    expect(r.statusCode).toBe(409);
    expect(r.json()).toMatchObject({ erro: { campos: { email: expect.any(String) as string } } });
  });

  it('sem login, 401', async () => {
    const a = await montar();
    expect((await patch(a, {}, { nome: 'X' })).statusCode).toBe(401);
  });
});

describe('outros veem minhas fichas', () => {
  it('com o caso abrindo as fichas, o dono ainda pode esconder as dele; o mestre sempre vê', async () => {
    const a = await montar();
    const { caso, davi, ana, bia, caio } = casoDeTeste(a);
    a.db
      .update(schema.campaigns)
      .set({ fichasVisiveis: true })
      .where(eq(schema.campaigns.id, caso))
      .run();
    const ver = (cookies: Cookies) =>
      a.inject({ method: 'GET', url: `/api/personagens/${davi}`, cookies });

    expect((await ver(caio.cookies)).statusCode).toBe(200);
    await patch(a, bia.cookies, { preferencias: { fichasVisiveis: false } });
    expect((await ver(caio.cookies)).statusCode).toBe(403);
    expect((await ver(ana.cookies)).statusCode).toBe(200);
    expect((await ver(bia.cookies)).statusCode).toBe(200);
  });
});

describe('GET /api/perfil/dados', () => {
  it('baixa conta, fichas, diário e anotações do quadro num JSON', async () => {
    const a = await montar();
    const { caso, bia } = casoDeTeste(a);
    a.db
      .insert(schema.sessionDiary)
      .values({
        campaignId: caso,
        sessao: 1,
        autorId: bia.id,
        tipo: 'nota',
        texto: 'Desconfio do padre.',
        atualizadoEm: new Date(),
      })
      .run();
    a.db
      .insert(schema.clueBoards)
      .values({
        campaignId: caso,
        quadro: {
          posicoes: {},
          ligacoes: [],
          anotacoes: [
            { id: 'anot_1', autorId: bia.id, texto: 'A fita foi gravada na torre?' },
            { id: 'anot_2', autorId: 'usr_outra', texto: 'De outra pessoa' },
          ],
        },
        atualizadoEm: new Date(),
      })
      .run();

    const r = await a.inject({ method: 'GET', url: '/api/perfil/dados', cookies: bia.cookies });
    expect(r.statusCode).toBe(200);
    expect(r.headers['content-disposition']).toMatch(/^attachment; filename="membrana-meus-dados/);
    const dados = r.json<{
      conta: { nome: string };
      fichas: { caso: string; ficha: { nome: string } }[];
      diario: { texto: string }[];
      anotacoesNoQuadro: { texto: string }[];
    }>();
    expect(dados.conta.nome).toBe('Bia');
    expect(dados.fichas).toHaveLength(1);
    expect(dados.fichas[0]?.caso).toBe('O Sinal de Santa Ermida');
    expect(dados.diario.map((d) => d.texto)).toEqual(['Desconfio do padre.']);
    expect(dados.anotacoesNoQuadro.map((d) => d.texto)).toEqual(['A fita foi gravada na torre?']);
  });
});

describe('DELETE /api/perfil', () => {
  const excluir = (a: FastifyInstance, cookies: Cookies, nome: string) =>
    a.inject({ method: 'DELETE', url: '/api/perfil', cookies, payload: { nome } });

  it('pede o nome exato para confirmar', async () => {
    const a = await montar();
    const { bia } = casoDeTeste(a);
    const r = await excluir(a, bia.cookies, 'bia');
    expect(r.statusCode).toBe(400);
    expect(a.db.select().from(schema.users).where(eq(schema.users.id, bia.id)).get()).toBeDefined();
  });

  it('jogador: as fichas somem, o caso do mestre continua, e a sessão deixa de valer', async () => {
    const a = await montar();
    const { caso, bia, ana } = casoDeTeste(a);

    const r = await excluir(a, bia.cookies, ' Bia ');
    expect(r.statusCode).toBe(204);

    expect(
      a.db.select().from(schema.users).where(eq(schema.users.id, bia.id)).get(),
    ).toBeUndefined();
    expect(
      a.db.select().from(schema.characters).where(eq(schema.characters.ownerId, bia.id)).all(),
    ).toEqual([]);
    expect(
      a.db.select().from(schema.campaigns).where(eq(schema.campaigns.id, caso)).get(),
    ).toBeDefined();
    const membros = a.db
      .select({ userId: schema.memberships.userId })
      .from(schema.memberships)
      .where(eq(schema.memberships.campaignId, caso))
      .all()
      .map((m) => m.userId);
    expect(membros).not.toContain(bia.id);
    expect(membros).toContain(ana.id);
    expect(
      (await a.inject({ method: 'GET', url: '/api/me', cookies: bia.cookies })).statusCode,
    ).toBe(401);
  });

  it('mestre: os casos que mestra saem junto', async () => {
    const a = await montar();
    const { caso, ana, bia } = casoDeTeste(a);

    expect((await excluir(a, ana.cookies, 'Ana')).statusCode).toBe(204);

    expect(
      a.db.select().from(schema.campaigns).where(eq(schema.campaigns.id, caso)).get(),
    ).toBeUndefined();
    // A ficha da jogadora não era da mestra: continua na lista dela, sem caso.
    const davi = a.db
      .select()
      .from(schema.characters)
      .where(eq(schema.characters.ownerId, bia.id))
      .get();
    expect(davi?.campaignId).toBeNull();
  });
});
