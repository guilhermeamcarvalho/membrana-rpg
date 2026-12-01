import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { ITENS_PRONTOS, type ItemDoMestre } from '@membrana/shared';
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
