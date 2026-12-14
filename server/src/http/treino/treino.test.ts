// O caso de treino (tutorial, entrega 2): cada pessoa ganha o seu, pequeno e pronto, para aprender
// a mestrar na mesa de verdade. Não aparece nas listas de casos e de personagens; sair apaga tudo.
import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { and, eq } from 'drizzle-orm';
import { esquemaNotasDoEscudo } from '@membrana/shared';
import {
  campaigns,
  characters,
  clues,
  gmNotes,
  maps,
  memberships,
  pois,
  rooms,
  tokens,
} from '../../db/schema.ts';
import { appDeTeste, casoDeTeste, pessoaLogada } from '../../teste/apoio.ts';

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

type Pessoa = ReturnType<typeof pessoaLogada>;

const comecar = (a: FastifyInstance, quem: Pessoa, papel: unknown = 'mestre') =>
  a.inject({ method: 'POST', url: '/api/treino', cookies: quem.cookies, payload: { papel } });

const sair = (a: FastifyInstance, quem: Pessoa, id: string) =>
  a.inject({ method: 'DELETE', url: `/api/treino/${id}`, cookies: quem.cookies });

async function treinoDe(a: FastifyInstance, quem: Pessoa): Promise<string> {
  const r = await comecar(a, quem);
  expect(r.statusCode).toBe(201);
  return r.json<{ campanhaId: string }>().campanhaId;
}

describe('POST /api/treino (mestre)', () => {
  it('cria o caso de treino da pessoa, com ela de mestre', async () => {
    const a = await montar();
    const ana = pessoaLogada(a, 'Ana');
    const id = await treinoDe(a, ana);

    const caso = a.db.select().from(campaigns).where(eq(campaigns.id, id)).get();
    expect(caso?.treino).toBe('mestre');
    expect(caso?.criadoPor).toBe(ana.id);
    const membros = a.db.select().from(memberships).where(eq(memberships.campaignId, id)).all();
    expect(membros).toEqual([expect.objectContaining({ userId: ana.id, papel: 'mestre' })]);
  });

  it('o caso vem montado: investigadores, mapa, breu, salas, ponto, pista oculta, ameaça e relógio', async () => {
    const a = await montar();
    const ana = pessoaLogada(a, 'Ana');
    const id = await treinoDe(a, ana);

    const fichas = a.db.select().from(characters).where(eq(characters.campaignId, id)).all();
    expect(fichas.length).toBe(2);
    expect(fichas.every((f) => f.ownerId === ana.id)).toBe(true);

    const mapa = a.db.select().from(maps).where(eq(maps.campaignId, id)).get();
    expect(mapa?.ativo).toBe(true);
    expect(mapa?.imagem).toBe('mapa:casa');
    expect(mapa?.breu.length).toBeGreaterThan(0);
    if (!mapa) return;

    expect(a.db.select().from(rooms).where(eq(rooms.mapId, mapa.id)).all().length).toBeGreaterThan(
      1,
    );
    expect(a.db.select().from(pois).where(eq(pois.mapId, mapa.id)).all().length).toBe(1);
    const pistas = a.db.select().from(clues).where(eq(clues.mapId, mapa.id)).all();
    expect(pistas.map((p) => p.visivel)).toEqual([false]);
    // Os investigadores no mapa; a ameaça escondida até o mestre mostrar.
    const noMapa = a.db.select().from(tokens).where(eq(tokens.mapId, mapa.id)).all();
    expect(noMapa.filter((t) => t.characterId).length).toBe(2);
    expect(noMapa.filter((t) => !t.characterId).map((t) => t.oculto)).toEqual([true]);

    const linha = a.db.select().from(gmNotes).where(eq(gmNotes.campaignId, id)).get();
    const notas = esquemaNotasDoEscudo.parse(linha?.notas);
    expect(notas.ameacas.filter((x) => x.ficha).length).toBe(1);
    expect(notas.relogios.length).toBe(1);
    expect(notas.guia?.abertura).toBeTruthy();
  });

  it('o detalhe do caso diz que é treino', async () => {
    const a = await montar();
    const ana = pessoaLogada(a, 'Ana');
    const id = await treinoDe(a, ana);
    const r = await a.inject({ method: 'GET', url: `/api/campanhas/${id}`, cookies: ana.cookies });
    expect(r.json<{ campanha: { treino: string | null } }>().campanha.treino).toBe('mestre');
  });

  it('não aparece na lista de casos nem os investigadores na de personagens', async () => {
    const a = await montar();
    const { ana } = casoDeTeste(a);
    await treinoDe(a, ana);
    const casos = await a.inject({ method: 'GET', url: '/api/campanhas', cookies: ana.cookies });
    expect(casos.json<{ campanhas: { nome: string }[] }>().campanhas.map((c) => c.nome)).toEqual([
      'O Sinal de Santa Ermida',
    ]);
    const personagens = await a.inject({
      method: 'GET',
      url: '/api/me/personagens',
      cookies: ana.cookies,
    });
    expect(personagens.json<{ personagens: unknown[] }>().personagens).toEqual([]);
  });

  it('começar de novo troca o treino antigo por um novo (recomeçar)', async () => {
    const a = await montar();
    const ana = pessoaLogada(a, 'Ana');
    const primeiro = await treinoDe(a, ana);
    const segundo = await treinoDe(a, ana);
    expect(segundo).not.toBe(primeiro);
    expect(a.db.select().from(campaigns).where(eq(campaigns.id, primeiro)).get()).toBeUndefined();
    expect(
      a.db
        .select()
        .from(characters)
        .where(eq(characters.ownerId, ana.id))
        .all()
        .every((c) => c.campaignId === segundo),
    ).toBe(true);
  });

  it('o treino de uma pessoa não mexe no de outra', async () => {
    const a = await montar();
    const ana = pessoaLogada(a, 'Ana');
    const bia = pessoaLogada(a, 'Bia');
    const daAna = await treinoDe(a, ana);
    await treinoDe(a, bia);
    expect(a.db.select().from(campaigns).where(eq(campaigns.id, daAna)).get()).toBeDefined();
  });

  it('só o treino de mestre existe por enquanto; sem login, 401', async () => {
    const a = await montar();
    const ana = pessoaLogada(a, 'Ana');
    expect((await comecar(a, ana, 'jogador')).statusCode).toBe(400);
    const r = await a.inject({ method: 'POST', url: '/api/treino', payload: { papel: 'mestre' } });
    expect(r.statusCode).toBe(401);
  });
});

describe('DELETE /api/treino/:id (sair do treino)', () => {
  it('apaga o caso de treino e os investigadores dele', async () => {
    const a = await montar();
    const ana = pessoaLogada(a, 'Ana');
    const id = await treinoDe(a, ana);
    expect((await sair(a, ana, id)).statusCode).toBe(204);
    expect(a.db.select().from(campaigns).where(eq(campaigns.id, id)).get()).toBeUndefined();
    expect(a.db.select().from(characters).where(eq(characters.ownerId, ana.id)).all()).toEqual([]);
  });

  it('não apaga caso de verdade nem o treino de outra pessoa', async () => {
    const a = await montar();
    const { ana, bia, caso, davi } = casoDeTeste(a);
    expect((await sair(a, ana, caso)).statusCode).toBe(404);
    expect(a.db.select().from(campaigns).where(eq(campaigns.id, caso)).get()).toBeDefined();
    expect(
      a.db
        .select()
        .from(characters)
        .where(and(eq(characters.id, davi), eq(characters.campaignId, caso)))
        .get(),
    ).toBeDefined();

    const daAna = await treinoDe(a, ana);
    expect((await sair(a, bia, daAna)).statusCode).toBe(404);
    expect(a.db.select().from(campaigns).where(eq(campaigns.id, daAna)).get()).toBeDefined();
  });
});
