import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import {
  ID_OP2,
  type CasoNoAdmin,
  type PessoaNoAdmin,
  type SistemaNoAdmin,
} from '@membrana/shared';
import { campaigns, clues, identities, memberships, sessionLog, users } from '../../db/schema.ts';
import { appDeTeste, casoDeTeste, mapaDeTeste, pessoaLogada } from '../../teste/apoio.ts';
import { gerarHash } from '../auth/senha.ts';
import { buscarSessao, criarSessao, INTERVALO_DO_ULTIMO_ACESSO_MS } from '../auth/sessao.ts';

let app: FastifyInstance | undefined;
let pasta: string | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
  if (pasta) rmSync(pasta, { recursive: true, force: true });
  pasta = undefined;
});

/** Um servidor com a Ana administradora e a Marta, que entra por e-mail e senha. */
async function montar(env: NodeJS.ProcessEnv = {}) {
  app = await appDeTeste({ discord: null, env });
  await app.ready();
  const a = app;
  const ana = pessoaLogada(a, 'Ana');
  a.db.update(users).set({ admin: true }).where(eq(users.id, ana.id)).run();
  const marta = a.db
    .insert(users)
    .values({ nome: 'Marta', email: 'marta@exemplo.com' })
    .returning({ id: users.id })
    .get();
  a.db
    .insert(identities)
    .values({
      userId: marta.id,
      provedor: 'email',
      idExterno: 'marta@exemplo.com',
      senhaHash: await gerarHash('mare-de-concreto'),
    })
    .run();
  const sessaoDaMarta = criarSessao(a.db, marta.id, false);
  const pedir = (
    method: 'GET' | 'POST',
    url: string,
    cookies: Record<string, string> = ana.cookies,
  ) => a.inject({ method, url: `/api/admin${url}`, cookies });
  const entrarComoMarta = (senha = 'mare-de-concreto') =>
    a.inject({
      method: 'POST',
      url: '/api/auth/entrar',
      payload: { email: 'marta@exemplo.com', senha, manter: false },
    });
  const me = (sessao: string) =>
    a.inject({ method: 'GET', url: '/api/me', cookies: { membrana_sessao: sessao } });
  return { a, ana, marta: { id: marta.id, sessao: sessaoDaMarta }, pedir, entrarComoMarta, me };
}

describe('quem não é administrador', () => {
  it('não acha as rotas: 404, logado ou não', async () => {
    const { a, pedir, marta } = await montar();
    const rotas: ['GET' | 'POST', string][] = [
      ['GET', '/pessoas'],
      ['GET', '/casos'],
      ['GET', '/sistema'],
      ['POST', `/pessoas/${marta.id}/bloquear`],
      ['POST', `/pessoas/${marta.id}/senha`],
    ];
    for (const [metodo, url] of rotas) {
      expect((await pedir(metodo, url, { membrana_sessao: marta.sessao })).statusCode).toBe(404);
      expect((await pedir(metodo, url, {})).statusCode).toBe(404);
    }
    expect(
      (
        await a.inject({
          method: 'GET',
          url: '/api/me',
          cookies: { membrana_sessao: marta.sessao },
        })
      ).json<{ usuario: { admin: boolean } }>().usuario.admin,
    ).toBe(false);
  });

  it('o /api/me diz quem é administrador', async () => {
    const { a, ana } = await montar();
    const r = await a.inject({ method: 'GET', url: '/api/me', cookies: ana.cookies });
    expect(r.json<{ usuario: { admin: boolean } }>().usuario.admin).toBe(true);
  });
});

describe('pessoas', () => {
  it('lista as contas com a entrada, as sessões abertas, os casos e a marca da demo', async () => {
    const { a, pedir } = await montar();
    a.db.insert(users).values({ nome: 'Mestre da demo', email: 'mestre@demo.membrana.app' }).run();
    const { pessoas } = (await pedir('GET', '/pessoas')).json<{ pessoas: PessoaNoAdmin[] }>();
    const marta = pessoas.find((p) => p.nome === 'Marta');
    expect(marta).toMatchObject({
      email: 'marta@exemplo.com',
      entradas: ['email'],
      admin: false,
      demo: false,
      bloqueadaEm: null,
      sessoes: 1,
      casos: { mestre: 0, jogador: 0 },
    });
    expect(marta?.ultimoAcessoEm).not.toBeNull();
    expect(pessoas.find((p) => p.nome === 'Ana')?.admin).toBe(true);
    expect(pessoas.find((p) => p.nome === 'Mestre da demo')?.demo).toBe(true);
  });

  it('senha provisória: a pessoa entra com ela, e as sessões abertas caem', async () => {
    const { pedir, marta, entrarComoMarta, me } = await montar();
    const r = await pedir('POST', `/pessoas/${marta.id}/senha`);
    expect(r.statusCode).toBe(200);
    const { senha, nome, email } = r.json<{ senha: string; nome: string; email: string }>();
    expect({ nome, email }).toEqual({ nome: 'Marta', email: 'marta@exemplo.com' });
    expect((await me(marta.sessao)).statusCode).toBe(401);
    expect((await entrarComoMarta()).statusCode).toBe(401);
    expect((await entrarComoMarta(senha)).statusCode).toBe(200);
  });

  it('sem e-mail (só Discord) ou conta da demo: não troca a senha', async () => {
    const { a, pedir } = await montar();
    const caio = a.db.insert(users).values({ nome: 'Caio' }).returning({ id: users.id }).get();
    const demo = a.db
      .insert(users)
      .values({ nome: 'Demo', email: 'jogador1@demo.membrana.app' })
      .returning({ id: users.id })
      .get();
    expect(
      (await pedir('POST', `/pessoas/${caio.id}/senha`)).json<{ erro: { codigo: string } }>().erro
        .codigo,
    ).toBe('SEM_EMAIL');
    expect(
      (await pedir('POST', `/pessoas/${demo.id}/senha`)).json<{ erro: { codigo: string } }>().erro
        .codigo,
    ).toBe('CONTA_DA_DEMO');
  });

  it('encerrar sessões desconecta a pessoa, mas não a própria conta', async () => {
    const { ana, pedir, marta, me } = await montar();
    const r = await pedir('POST', `/pessoas/${marta.id}/sessoes/encerrar`);
    expect(r.json<{ encerradas: number }>().encerradas).toBe(1);
    expect((await me(marta.sessao)).statusCode).toBe(401);
    expect((await pedir('POST', `/pessoas/${ana.id}/sessoes/encerrar`)).statusCode).toBe(400);
  });

  it('bloquear: as sessões caem e a pessoa não entra; desbloquear devolve a entrada', async () => {
    const { pedir, marta, entrarComoMarta, me } = await montar();
    const r = await pedir('POST', `/pessoas/${marta.id}/bloquear`);
    expect(r.statusCode).toBe(200);
    expect(r.json<{ pessoa: PessoaNoAdmin }>().pessoa.bloqueadaEm).not.toBeNull();
    expect((await me(marta.sessao)).statusCode).toBe(401);
    const recusado = await entrarComoMarta();
    expect(recusado.statusCode).toBe(403);
    expect(recusado.json<{ erro: { codigo: string } }>().erro.codigo).toBe('CONTA_BLOQUEADA');

    const solto = await pedir('POST', `/pessoas/${marta.id}/desbloquear`);
    expect(solto.json<{ pessoa: PessoaNoAdmin }>().pessoa.bloqueadaEm).toBeNull();
    expect((await entrarComoMarta()).statusCode).toBe(200);
  });

  it('a senha errada de uma conta bloqueada diz só que não confere', async () => {
    const { pedir, marta, entrarComoMarta } = await montar();
    await pedir('POST', `/pessoas/${marta.id}/bloquear`);
    expect((await entrarComoMarta('outra-senha-qualquer')).statusCode).toBe(401);
  });

  it('não bloqueia a si mesmo, outro administrador nem conta da demo', async () => {
    const { a, ana, pedir } = await montar();
    const bia = a.db
      .insert(users)
      .values({ nome: 'Bia', email: 'bia@exemplo.com', admin: true })
      .returning({ id: users.id })
      .get();
    const demo = a.db
      .insert(users)
      .values({ nome: 'Demo', email: 'mestre@demo.membrana.app' })
      .returning({ id: users.id })
      .get();
    expect(
      (await pedir('POST', `/pessoas/${ana.id}/bloquear`)).json<{ erro: { codigo: string } }>().erro
        .codigo,
    ).toBe('A_PROPRIA_CONTA');
    expect(
      (await pedir('POST', `/pessoas/${bia.id}/bloquear`)).json<{ erro: { codigo: string } }>().erro
        .codigo,
    ).toBe('ADMIN');
    expect(
      (await pedir('POST', `/pessoas/${demo.id}/bloquear`)).json<{ erro: { codigo: string } }>()
        .erro.codigo,
    ).toBe('CONTA_DA_DEMO');
  });
});

describe('casos', () => {
  it('lista os casos com mestre, jogadores, cenas, personagens, pistas e a última sessão', async () => {
    const { a, pedir } = await montar();
    const caso = casoDeTeste(a);
    const mapa = mapaDeTeste(a, caso.caso);
    a.db
      .insert(clues)
      .values([
        { mapId: mapa.id, campaignId: null, titulo: 'Fita', x: 1, y: 1 },
        { mapId: null, campaignId: caso.caso, titulo: 'Bilhete', x: 0, y: 0 },
      ])
      .run();
    const em = new Date('2026-12-20T21:00:00Z');
    a.db
      .insert(sessionLog)
      .values({
        campaignId: caso.caso,
        seq: 1,
        tipo: 'session.started',
        dados: {
          type: 'session.started',
          seq: 1,
          sessao: { numero: 1, iniciadaEm: em.toISOString() },
        },
        em,
      })
      .run();
    // O caso de treino fica de fora.
    a.db
      .insert(campaigns)
      .values({ systemId: ID_OP2, nome: 'Treino', criadoPor: caso.ana.id, treino: 'mestre' })
      .run();

    const { casos } = (await pedir('GET', '/casos')).json<{ casos: CasoNoAdmin[] }>();
    expect(casos.map((c) => c.nome)).not.toContain('Treino');
    expect(casos.find((c) => c.id === caso.caso)).toMatchObject({
      mestre: 'Ana',
      jogadores: 2,
      cenas: 1,
      personagens: 1,
      pistas: 2,
      ultimaSessaoEm: em.toISOString(),
      encerradoEm: null,
      demo: false,
      meuPapel: null,
    });
  });

  it('diz o papel do administrador nos casos em que ele está, para abrir o dossiê', async () => {
    const { a, ana, pedir } = await montar();
    const caso = casoDeTeste(a);
    a.db
      .insert(memberships)
      .values({ campaignId: caso.caso, userId: ana.id, papel: 'jogador' })
      .run();
    const { casos } = (await pedir('GET', '/casos')).json<{ casos: CasoNoAdmin[] }>();
    expect(casos.find((c) => c.id === caso.caso)?.meuPapel).toBe('jogador');
  });
});

describe('sistema', () => {
  it('traz a versão, o que está ligado, o banco, os uploads e o último backup anotado', async () => {
    pasta = mkdtempSync(join(tmpdir(), 'membrana-admin-'));
    const banco = join(pasta, 'membrana.db');
    const uploads = join(pasta, 'uploads');
    writeFileSync(banco, 'x'.repeat(100));
    writeFileSync(join(pasta, 'ultimo-backup'), '2026-12-28T04:00:12Z\n');
    const { mkdirSync } = await import('node:fs');
    mkdirSync(uploads);
    writeFileSync(join(uploads, 'a.webp'), 'y'.repeat(30));
    writeFileSync(join(uploads, 'b.webp'), 'y'.repeat(20));
    const { pedir } = await montar({
      DATABASE_PATH: banco,
      UPLOADS_DIR: uploads,
      MEMBRANA_VERSAO: 'abc1234',
    });
    const sistema = (await pedir('GET', '/sistema')).json<SistemaNoAdmin>();
    expect(sistema).toMatchObject({
      versao: 'abc1234',
      smtp: false,
      discord: false,
      bancoBytes: 100,
      uploads: { arquivos: 2, bytes: 50 },
      ultimoBackupEm: '2026-12-28T04:00:12.000Z',
    });
    expect(sistema.node).toMatch(/^v\d+/);
  });

  it('sem a anotação do backup, o último backup é nulo', async () => {
    pasta = mkdtempSync(join(tmpdir(), 'membrana-admin-'));
    const { pedir } = await montar({ DATABASE_PATH: join(pasta, 'membrana.db') });
    expect((await pedir('GET', '/sistema')).json<SistemaNoAdmin>().ultimoBackupEm).toBeNull();
  });
});

describe('último acesso', () => {
  it('a sessão anota o acesso no máximo uma vez por hora', async () => {
    const { a, marta } = await montar();
    const acesso = () =>
      a.db
        .select({ em: users.ultimoAcessoEm })
        .from(users)
        .where(eq(users.id, marta.id))
        .get()
        ?.em?.getTime();
    const inicio = acesso() ?? 0;
    buscarSessao(a.db, marta.sessao, inicio + 1000);
    expect(acesso()).toBe(inicio);
    buscarSessao(a.db, marta.sessao, inicio + INTERVALO_DO_ULTIMO_ACESSO_MS);
    expect(acesso()).toBe(inicio + INTERVALO_DO_ULTIMO_ACESSO_MS);
  });
});
