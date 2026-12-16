import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { ITENS_PRONTOS, VERSAO_DOS_ITENS_PRONTOS, type ItemDoMestre } from '@membrana/shared';
import { eq } from 'drizzle-orm';
import { gmItems, users } from '../../db/schema.ts';
import { appDeTeste, pessoaLogada } from '../../teste/apoio.ts';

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

const LAMPIAO = {
  nome: 'Lampião a querosene',
  categoria: 'Luz',
  espacos: 2,
  descricao: 'Ilumina a sala toda por uma cena.',
  dados: [],
};
const FACAO = {
  nome: 'Facão',
  categoria: 'Armas',
  espacos: 1,
  descricao: '',
  dados: [
    { rotulo: 'Teste', expressao: 'd8' },
    { rotulo: 'Dano', expressao: 'ra + 2' },
  ],
};

describe('itens do mestre (/api/me/itens)', () => {
  it('cadastra, lista, edita e apaga; cada um vê só os seus', async () => {
    const a = await montar();
    const ana = pessoaLogada(a, 'Ana');
    const bia = pessoaLogada(a, 'Bia');

    const criado = await a.inject({
      method: 'POST',
      url: '/api/me/itens',
      cookies: ana.cookies,
      payload: LAMPIAO,
    });
    expect(criado.statusCode).toBe(201);
    const { item } = criado.json<{ item: ItemDoMestre }>();
    expect(item).toMatchObject(LAMPIAO);
    expect(item.id).toMatch(/^itm_/);

    const lista = await a.inject({ method: 'GET', url: '/api/me/itens', cookies: ana.cookies });
    const daAna = lista.json<{ itens: ItemDoMestre[] }>().itens;
    expect(daAna.filter((i) => i.nome === LAMPIAO.nome)).toMatchObject([LAMPIAO]);
    const daBia = await a.inject({ method: 'GET', url: '/api/me/itens', cookies: bia.cookies });
    expect(daBia.json<{ itens: ItemDoMestre[] }>().itens.map((i) => i.id)).not.toContain(item.id);

    const editado = await a.inject({
      method: 'PUT',
      url: `/api/me/itens/${item.id}`,
      cookies: ana.cookies,
      payload: { ...LAMPIAO, espacos: 1 },
    });
    expect(editado.json<{ item: ItemDoMestre }>().item.espacos).toBe(1);

    // O item de outra pessoa nem existe para quem pede.
    for (const metodo of ['PUT', 'DELETE'] as const) {
      const alheio = await a.inject({
        method: metodo,
        url: `/api/me/itens/${item.id}`,
        cookies: bia.cookies,
        ...(metodo === 'PUT' && { payload: LAMPIAO }),
      });
      expect(alheio.statusCode).toBe(404);
    }

    const apagado = await a.inject({
      method: 'DELETE',
      url: `/api/me/itens/${item.id}`,
      cookies: ana.cookies,
    });
    expect(apagado.statusCode).toBe(204);
    const depois = await a.inject({ method: 'GET', url: '/api/me/itens', cookies: ana.cookies });
    expect(depois.json<{ itens: ItemDoMestre[] }>().itens.map((i) => i.id)).not.toContain(item.id);
  });

  it('o catálogo pronto vira itens do mestre uma vez só: o que ele excluir não volta', async () => {
    const a = await montar();
    const ana = pessoaLogada(a, 'Ana');
    const listar = async () =>
      (await a.inject({ method: 'GET', url: '/api/me/itens', cookies: ana.cookies })).json<{
        itens: ItemDoMestre[];
      }>().itens;

    const primeira = await listar();
    expect(primeira.map((i) => i.nome)).toEqual(ITENS_PRONTOS.map((i) => i.nome));
    expect(primeira[0]).toMatchObject({ categoria: 'Luz', espacos: 1 });

    const lanterna = primeira[0];
    if (!lanterna) throw new Error('sem item');
    await a.inject({ method: 'DELETE', url: `/api/me/itens/${lanterna.id}`, cookies: ana.cookies });
    const segunda = await listar();
    expect(segunda).toHaveLength(ITENS_PRONTOS.length - 1);
    expect(segunda.map((i) => i.nome)).not.toContain(lanterna.nome);
  });

  it('quem recebeu o catálogo antes ganha só os itens novos, uma vez', async () => {
    const a = await montar();
    const ana = pessoaLogada(a, 'Ana');
    const listar = async () =>
      (await a.inject({ method: 'GET', url: '/api/me/itens', cookies: ana.cookies })).json<{
        itens: ItemDoMestre[];
      }>().itens;
    const primeira = await listar();
    // Como ficou quem recebeu a versão 0: sem as armas e os kits que entraram depois.
    const novas = ITENS_PRONTOS.filter((i) => (VERSAO_DOS_ITENS_PRONTOS[i.nome] ?? 0) > 0);
    expect(novas.map((i) => i.nome)).toEqual([
      'Besta de caça / Balestra',
      'Fuzil de caça / Espingarda',
      'Submetralhadora',
      'Disparador de dardos',
      'Kit de componentes (Sangue)',
      'Kit de componentes (Morte)',
      'Kit de componentes (Conhecimento)',
      'Kit de componentes (Energia)',
    ]);
    for (const item of primeira.filter((i) => novas.some((n) => n.nome === i.nome))) {
      await a.inject({ method: 'DELETE', url: `/api/me/itens/${item.id}`, cookies: ana.cookies });
    }
    a.db.update(users).set({ catalogoDeItens: 0 }).where(eq(users.id, ana.id)).run();

    const depois = await listar();
    expect(depois).toHaveLength(ITENS_PRONTOS.length);
    expect(depois.map((i) => i.nome)).toEqual(expect.arrayContaining(novas.map((i) => i.nome)));
    // A versão subiu: excluir de novo não traz de volta.
    const besta = depois.find((i) => i.nome === 'Besta de caça / Balestra');
    await a.inject({
      method: 'DELETE',
      url: `/api/me/itens/${besta?.id ?? ''}`,
      cookies: ana.cookies,
    });
    expect(await listar()).toHaveLength(ITENS_PRONTOS.length - 1);
  });

  it('guarda os dados ligados ao item, na forma limpa, e recusa dado que não existe', async () => {
    const a = await montar();
    const ana = pessoaLogada(a, 'Ana');
    const criado = await a.inject({
      method: 'POST',
      url: '/api/me/itens',
      cookies: ana.cookies,
      payload: FACAO,
    });
    expect(criado.json<{ item: ItemDoMestre }>().item.dados).toEqual([
      { rotulo: 'Teste', expressao: 'd8' },
      { rotulo: 'Dano', expressao: 'RA+2' },
    ]);
    const ruim = await a.inject({
      method: 'POST',
      url: '/api/me/itens',
      cookies: ana.cookies,
      payload: { ...FACAO, dados: [{ rotulo: 'Dano', expressao: 'muito' }] },
    });
    expect(ruim.statusCode).toBe(400);
    expect(
      ruim.json<{ erro: { campos: Record<string, string> } }>().erro.campos['dados.0.expressao'],
    ).toMatch(/Use um dado/);
  });

  it('guarda ações, cargas, passivo e maldição; editar sem eles limpa (issue 239)', async () => {
    const a = await montar();
    const ana = pessoaLogada(a, 'Ana');
    const estrutura = {
      vestido: true,
      cargas: { atual: 2, maxima: 3, recarga: 'cena' },
      passivo: { protecao: 1 },
      acoes: [
        { tipo: 'atacar', nome: 'Golpe', pericia: 'luta', alcance: 'corpo-a-corpo', dano: 'ra+2' },
        { tipo: 'curar', nome: 'Beber', recurso: 'pd', formula: 'd4', alvo: 'si' },
      ],
      maldicao: { gatilho: 'ao-usar', descricao: 'Sussurra seu nome.', danoPd: 1 },
    };
    const criado = await a.inject({
      method: 'POST',
      url: '/api/me/itens',
      cookies: ana.cookies,
      payload: { ...FACAO, ...estrutura },
    });
    expect(criado.statusCode).toBe(201);
    const { item } = criado.json<{ item: ItemDoMestre }>();
    expect(item.acoes?.[0]).toMatchObject({ dano: 'RA+2' });
    expect(item).toMatchObject({
      vestido: true,
      cargas: estrutura.cargas,
      maldicao: estrutura.maldicao,
    });

    const lista = await a.inject({ method: 'GET', url: '/api/me/itens', cookies: ana.cookies });
    const relido = lista.json<{ itens: ItemDoMestre[] }>().itens.find((i) => i.id === item.id);
    expect(relido?.acoes).toHaveLength(2);
    expect(relido?.vestido).toBe(true);

    const ruim = await a.inject({
      method: 'PUT',
      url: `/api/me/itens/${item.id}`,
      cookies: ana.cookies,
      payload: { ...FACAO, cargas: { atual: 4, maxima: 3 } },
    });
    expect(ruim.statusCode).toBe(400);

    const limpo = await a.inject({
      method: 'PUT',
      url: `/api/me/itens/${item.id}`,
      cookies: ana.cookies,
      payload: FACAO,
    });
    const semEstrutura = limpo.json<{ item: ItemDoMestre }>().item;
    expect(semEstrutura.acoes).toBeUndefined();
    expect(semEstrutura.cargas).toBeUndefined();
    expect(semEstrutura.vestido).toBeUndefined();
  });

  it('itens prontos recebidos antes da estrutura ganham a do catálogo; os outros ficam vazios', async () => {
    const a = await montar();
    const ana = pessoaLogada(a, 'Ana');
    const lista = await a.inject({ method: 'GET', url: '/api/me/itens', cookies: ana.cookies });
    const itens = lista.json<{ itens: ItemDoMestre[] }>().itens;
    const pistola = itens.find((i) => i.nome === 'Pistola / Revólver');
    expect(pistola?.acoes?.[0]).toMatchObject({ tipo: 'atacar', alcance: 'curto', dano: 'RA+3' });

    // Como ficaram os itens de antes da migração: sem estrutura nenhuma.
    const proprio = await a.inject({
      method: 'POST',
      url: '/api/me/itens',
      cookies: ana.cookies,
      payload: LAMPIAO,
    });
    const idProprio = proprio.json<{ item: ItemDoMestre }>().item.id;
    a.db.update(gmItems).set({ estrutura: null }).where(eq(gmItems.ownerId, ana.id)).run();

    const depois = await a.inject({ method: 'GET', url: '/api/me/itens', cookies: ana.cookies });
    const novos = depois.json<{ itens: ItemDoMestre[] }>().itens;
    expect(novos.find((i) => i.nome === 'Pistola / Revólver')?.acoes).toEqual(pistola?.acoes);
    expect(novos.find((i) => i.nome === 'Escudo')?.passivo).toEqual({ escudo: true });
    expect(novos.find((i) => i.id === idProprio)?.acoes).toBeUndefined();
    const linha = a.db
      .select({ estrutura: gmItems.estrutura })
      .from(gmItems)
      .where(eq(gmItems.id, idProprio))
      .get();
    expect(linha?.estrutura).toEqual({});
  });

  it('recusa item sem nome e exige login', async () => {
    const a = await montar();
    const ana = pessoaLogada(a, 'Ana');
    const semNome = await a.inject({
      method: 'POST',
      url: '/api/me/itens',
      cookies: ana.cookies,
      payload: { ...LAMPIAO, nome: '  ' },
    });
    expect(semNome.statusCode).toBe(400);
    expect(semNome.json<{ erro: { campos: Record<string, string> } }>().erro.campos['nome']).toBe(
      'Dê um nome ao item.',
    );
    const anonimo = await a.inject({ method: 'GET', url: '/api/me/itens' });
    expect(anonimo.statusCode).toBe(401);
  });
});
