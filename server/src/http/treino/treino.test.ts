// O caso de treino (tutorial): cada pessoa ganha o seu, pequeno e pronto, para aprender a mestrar
// ou a jogar na mesa de verdade (no de jogador, o mestre é automático: mestre-automatico.ts).
// Não aparece nas listas de casos e de personagens; sair apaga tudo.
import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { and, eq } from 'drizzle-orm';
import { esquemaNotasDoEscudo, migrarFicha } from '@membrana/shared';
import {
  campaigns,
  characters,
  clues,
  gmNotes,
  identities,
  maps,
  memberships,
  pois,
  rooms,
  tokens,
  users,
} from '../../db/schema.ts';
import { MESTRE_DO_TREINO } from './caso.ts';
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

  it('papel desconhecido, 400; sem login, 401', async () => {
    const a = await montar();
    const ana = pessoaLogada(a, 'Ana');
    expect((await comecar(a, ana, 'espectador')).statusCode).toBe(400);
    const r = await a.inject({ method: 'POST', url: '/api/treino', payload: { papel: 'mestre' } });
    expect(r.statusCode).toBe(401);
  });
});

describe('POST /api/treino (jogador)', () => {
  async function treinoDeJogador(a: FastifyInstance, quem: Pessoa): Promise<string> {
    const r = await comecar(a, quem, 'jogador');
    expect(r.statusCode).toBe(201);
    return r.json<{ campanhaId: string }>().campanhaId;
  }

  it('a pessoa entra de jogadora com a Rita; o mestre é a conta do treino', async () => {
    const a = await montar();
    const ana = pessoaLogada(a, 'Ana');
    const id = await treinoDeJogador(a, ana);

    const caso = a.db.select().from(campaigns).where(eq(campaigns.id, id)).get();
    expect(caso?.treino).toBe('jogador');
    expect(caso?.criadoPor).toBe(ana.id);
    const fichas = a.db.select().from(characters).where(eq(characters.campaignId, id)).all();
    expect(fichas.map((f) => [f.ownerId, migrarFicha(f.ficha).nome])).toEqual([
      [ana.id, 'Rita Paiva'],
    ]);

    const membros = a.db.select().from(memberships).where(eq(memberships.campaignId, id)).all();
    expect(membros).toHaveLength(2);
    expect(membros).toContainEqual(
      expect.objectContaining({ userId: ana.id, papel: 'jogador', characterId: fichas[0]?.id }),
    );
    expect(membros).toContainEqual(
      expect.objectContaining({ userId: MESTRE_DO_TREINO, papel: 'mestre' }),
    );
  });

  it('ninguém entra com a conta do Mestre do treino, e ela serve a todos os treinos', async () => {
    const a = await montar();
    await treinoDeJogador(a, pessoaLogada(a, 'Ana'));
    await treinoDeJogador(a, pessoaLogada(a, 'Bia'));
    const mestre = a.db.select().from(users).where(eq(users.id, MESTRE_DO_TREINO)).all();
    expect(mestre.map((m) => [m.nome, m.email])).toEqual([['Mestre do treino', null]]);
    expect(
      a.db.select().from(identities).where(eq(identities.userId, MESTRE_DO_TREINO)).all(),
    ).toEqual([]);
  });

  it('o mapa tem a Rita e o vulto escondido, com a ficha de capanga do livro', async () => {
    const a = await montar();
    const id = await treinoDeJogador(a, pessoaLogada(a, 'Ana'));
    const mapa = a.db.select().from(maps).where(eq(maps.campaignId, id)).get();
    if (!mapa) throw new Error('sem mapa');
    const noMapa = a.db.select().from(tokens).where(eq(tokens.mapId, mapa.id)).all();
    expect(noMapa.map((t) => [t.nome, t.oculto])).toEqual([
      ['Rita Paiva', false],
      ['Vulto do quarto', true],
    ]);

    const linha = a.db.select().from(gmNotes).where(eq(gmNotes.campaignId, id)).get();
    const ficha = esquemaNotasDoEscudo.parse(linha?.notas).ameacas[0]?.ficha;
    // Capanga (Cap. 6): Físico d8, Mente d4, Emoção d6; PV 6 a 8; ataque d6, dano RA+1.
    expect(ficha).toMatchObject({
      fisico: 'd8',
      mente: 'd4',
      emocao: 'd6',
      luta: 'd6',
      pvMax: 7,
      patamar: 'capanga',
      golpes: [{ nome: 'Garras', base: 'RA', bonus: 1, alcance: 'corpo', quadrados: 1 }],
    });
  });

  it('a jogadora vê no detalhe que é treino e pode sair dele', async () => {
    const a = await montar();
    const ana = pessoaLogada(a, 'Ana');
    const id = await treinoDeJogador(a, ana);
    const r = await a.inject({ method: 'GET', url: `/api/campanhas/${id}`, cookies: ana.cookies });
    expect(r.json<{ campanha: { treino: string | null } }>().campanha.treino).toBe('jogador');
    expect((await sair(a, ana, id)).statusCode).toBe(204);
    expect(a.db.select().from(campaigns).where(eq(campaigns.id, id)).get()).toBeUndefined();
  });

  it('um treino novo, de qualquer papel, troca o anterior', async () => {
    const a = await montar();
    const ana = pessoaLogada(a, 'Ana');
    const deMestre = await treinoDe(a, ana);
    const deJogador = await treinoDeJogador(a, ana);
    expect(a.db.select().from(campaigns).where(eq(campaigns.id, deMestre)).get()).toBeUndefined();
    expect(a.db.select().from(campaigns).where(eq(campaigns.id, deJogador)).get()).toBeDefined();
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
