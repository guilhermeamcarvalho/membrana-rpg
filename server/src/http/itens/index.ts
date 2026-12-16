// Itens do mestre. Registrado com o prefixo /api. Todas as rotas exigem login, e cada pessoa só
// vê e mexe nos próprios itens (os de outra pessoa respondem 404, como se não existissem).
// Um item pode ter dados ligados a ele (numa arma, o do teste e o do dano) e a estrutura que a mesa
// usa (issue 239): ações, cargas, passivo e maldição.
//   GET    /api/me/itens        os itens de quem pediu, do mais antigo ao mais novo. Na primeira vez,
//                               o catálogo pronto entra na lista (uma vez só; excluído não volta)
//   POST   /api/me/itens        cadastra um item
//   PUT    /api/me/itens/:id    troca nome, categoria, espaços, descrição, dados e estrutura
//   DELETE /api/me/itens/:id    apaga (as fichas que já o receberam ficam com a cópia delas)
import { and, asc, eq, isNull } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import {
  esquemaItemDoMestre,
  estruturaDoItem,
  ITENS_PRONTOS,
  VERSAO_DO_CATALOGO,
  VERSAO_DOS_ITENS_PRONTOS,
  type ItemDoMestre,
} from '@membrana/shared';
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
    ...estruturaDoItem(linha.estrutura ?? {}),
    criadoEm: linha.criadoEm.toISOString(),
  };
}

/** Separa o que vai em colunas próprias do que vai no JSON da estrutura. */
function paraLinha(dados: ReturnType<typeof esquemaItemDoMestre.parse>) {
  const { vestido, cargas, passivo, acoes, maldicao, componentes, ...resto } = dados;
  return {
    ...resto,
    estrutura: estruturaDoItem({ vestido, cargas, passivo, acoes, maldicao, componentes }),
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

/**
 * Na primeira vez que a pessoa abre "Meus itens", o catálogo pronto vira itens dela. Quem já recebeu
 * ganha só o que entrou no catálogo depois (VERSAO_DO_CATALOGO), uma vez: o que ela excluir não volta.
 */
function receberItensProntos(db: Banco, donoId: string) {
  db.transaction((tx) => {
    const dono = tx
      .select({ recebidos: users.itensProntosRecebidos, versao: users.catalogoDeItens })
      .from(users)
      .where(eq(users.id, donoId))
      .get();
    if (!dono || (dono.recebidos && dono.versao >= VERSAO_DO_CATALOGO)) return;
    const novos = dono.recebidos
      ? ITENS_PRONTOS.filter((item) => (VERSAO_DOS_ITENS_PRONTOS[item.nome] ?? 0) > dono.versao)
      : ITENS_PRONTOS;
    // Um milissegundo entre eles: a lista sai na ordem do catálogo.
    const agora = Date.now();
    if (novos.length > 0) {
      tx.insert(gmItems)
        .values(
          novos.map((item, i) => ({
            ...paraLinha(esquemaItemDoMestre.parse(item)),
            ownerId: donoId,
            criadoEm: new Date(agora + i),
          })),
        )
        .run();
    }
    tx.update(users)
      .set({ itensProntosRecebidos: true, catalogoDeItens: VERSAO_DO_CATALOGO })
      .where(eq(users.id, donoId))
      .run();
  });
}

/**
 * Itens de antes da estrutura (coluna nula): os que têm o nome de um item pronto ganham a estrutura
 * dele; os outros ficam com `{}`. Roda uma vez por item, na leitura da lista.
 */
function completarEstrutura(db: Banco, donoId: string) {
  const antigos = db
    .select({ id: gmItems.id, nome: gmItems.nome })
    .from(gmItems)
    .where(and(eq(gmItems.ownerId, donoId), isNull(gmItems.estrutura)))
    .all();
  for (const { id, nome } of antigos) {
    const pronto = ITENS_PRONTOS.find((p) => p.nome === nome);
    db.update(gmItems)
      .set({ estrutura: pronto ? estruturaDoItem(pronto) : {} })
      .where(eq(gmItems.id, id))
      .run();
  }
}

export const rotas: FastifyPluginAsync = (app) => {
  app.addHook('preHandler', exigirLogin);

  app.get('/me/itens', (request) => {
    const donoId = usuarioLogado(request).id;
    receberItensProntos(app.db, donoId);
    completarEstrutura(app.db, donoId);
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
      .values({ ...paraLinha(dados), ownerId: usuarioLogado(request).id })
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
      .set(paraLinha(dados))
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
