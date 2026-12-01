// Itens do mestre. Registrado com o prefixo /api. Todas as rotas exigem login, e cada pessoa só
// vê e mexe nos próprios itens (os de outra pessoa respondem 404, como se não existissem).
// Um item pode ter dados ligados a ele (numa arma, o do teste e o do dano).
//   GET    /api/me/itens        os itens de quem pediu, do mais antigo ao mais novo. Na primeira vez,
//                               o catálogo pronto entra na lista (uma vez só; excluído não volta)
//   POST   /api/me/itens        cadastra um item
//   PUT    /api/me/itens/:id    troca nome, categoria, espaços e descrição
//   DELETE /api/me/itens/:id    apaga (as fichas que já o receberam ficam com a cópia delas)
import { and, asc, eq } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import { esquemaItemDoMestre, ITENS_PRONTOS, type ItemDoMestre } from '@membrana/shared';
import type { Banco } from '../../db/index.ts';
import { gmItems, users } from '../../db/schema.ts';
import { exigirLogin, usuarioLogado } from '../auth/sessao.ts';
import { ErroDaApi, validar } from '../erros.ts';

const ITEM_NAO_ENCONTRADO = new ErroDaApi(404, 'NAO_ENCONTRADO', 'Esse item não existe.');

type Linha = typeof gmItems.$inferSelect;

function paraApi(linha: Linha): ItemDoMestre {
  return {
    id: linha.id,
    nome: linha.nome,
    categoria: linha.categoria,
    espacos: linha.espacos,
    descricao: linha.descricao,
    dados: linha.dados,
    criadoEm: linha.criadoEm.toISOString(),
  };
}

/** O item, se for de quem pede; senão, 404. */
function doDono(db: Banco, id: string, donoId: string): Linha {
  const linha = db
    .select()
    .from(gmItems)
    .where(and(eq(gmItems.id, id), eq(gmItems.ownerId, donoId)))
    .get();
  if (!linha) throw ITEM_NAO_ENCONTRADO;
  return linha;
}

/** Na primeira vez que a pessoa abre "Meus itens", o catálogo pronto vira itens dela. */
function receberItensProntos(db: Banco, donoId: string) {
  db.transaction((tx) => {
    const dono = tx
      .select({ recebidos: users.itensProntosRecebidos })
      .from(users)
      .where(eq(users.id, donoId))
      .get();
    if (!dono || dono.recebidos) return;
    // Um milissegundo entre eles: a lista sai na ordem do catálogo.
    const agora = Date.now();
    tx.insert(gmItems)
      .values(
        ITENS_PRONTOS.map((item, i) => ({
          ...item,
          dados: [...item.dados],
          ownerId: donoId,
          criadoEm: new Date(agora + i),
        })),
      )
      .run();
    tx.update(users).set({ itensProntosRecebidos: true }).where(eq(users.id, donoId)).run();
  });
}

export const rotas: FastifyPluginAsync = (app) => {
  app.addHook('preHandler', exigirLogin);

  app.get('/me/itens', (request) => {
    const donoId = usuarioLogado(request).id;
    receberItensProntos(app.db, donoId);
    return {
      itens: app.db
        .select()
        .from(gmItems)
        .where(eq(gmItems.ownerId, donoId))
        .orderBy(asc(gmItems.criadoEm))
        .all()
        .map(paraApi),
    };
  });

  app.post('/me/itens', (request, reply) => {
    const dados = validar(esquemaItemDoMestre, request.body);
    const linha = app.db
      .insert(gmItems)
      .values({ ...dados, ownerId: usuarioLogado(request).id })
      .returning()
      .get();
    return reply.status(201).send({ item: paraApi(linha) });
  });

  app.put<{ Params: { id: string } }>('/me/itens/:id', (request) => {
    const usuario = usuarioLogado(request);
    doDono(app.db, request.params.id, usuario.id);
    const dados = validar(esquemaItemDoMestre, request.body);
    const linha = app.db
      .update(gmItems)
      .set(dados)
      .where(eq(gmItems.id, request.params.id))
      .returning()
      .get();
    return { item: paraApi(linha) };
  });

  app.delete<{ Params: { id: string } }>('/me/itens/:id', (request, reply) => {
    const usuario = usuarioLogado(request);
    doDono(app.db, request.params.id, usuario.id);
    app.db.delete(gmItems).where(eq(gmItems.id, request.params.id)).run();
    return reply.status(204).send();
  });

  return Promise.resolve();
};
