// O Perfil da conta. Registrado com o prefixo /api; todas as rotas exigem login.
//   PATCH  /api/perfil         nome, e-mail e preferências (4.18); devolve o usuário atualizado
//   GET    /api/perfil/dados   "Baixar meus dados" (4.19): conta, fichas, diários e anotações em JSON
//   DELETE /api/perfil         "Excluir conta" (4.19), com o nome digitado para confirmar
//
// Excluir a conta apaga os casos que a pessoa mestra, as fichas dela (com fotos e tokens), as
// anotações do diário, os itens do mestre e os acessos. Nos casos de outros mestres, o histórico
// (chat, registro, quadro de pistas) fica, mas sem o nome: quem não é mais membro aparece como
// "Alguém".
import { and, eq, inArray, or } from 'drizzle-orm';
import type { FastifyPluginAsync } from 'fastify';
import {
  confirmaExclusaoDaConta,
  esquemaEdicaoDoPerfil,
  esquemaExclusaoDaConta,
  lerPreferencias,
  migrarFicha,
} from '@membrana/shared';
import {
  campaigns,
  characters,
  clueBoards,
  gmItems,
  identities,
  invites,
  memberships,
  sessionDiary,
  users,
} from '../db/schema.ts';
import { enviarConfirmacao } from './auth/confirmacao.ts';
import { emailEmUso } from './auth/email.ts';
import { buscarUsuario, exigirLogin, limparCookie, usuarioLogado } from './auth/sessao.ts';
import { excluirCaso } from './campanhas/excluir.ts';
import { ErroDaApi, validar } from './erros.ts';
import { apagarArquivos, avisarMesa, campanhasDo } from './personagens/dados.ts';

/** Tira as chaves com `undefined`: no PATCH, o que não veio não muda. */
function semIndefinidos<T extends object>(o: T): { [K in keyof T]?: Exclude<T[K], undefined> } {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as {
    [K in keyof T]?: Exclude<T[K], undefined>;
  };
}

export const rotasDoPerfil: FastifyPluginAsync = (app) => {
  app.addHook('preHandler', exigirLogin);

  app.patch('/perfil', async (request) => {
    const eu = usuarioLogado(request);
    const dados = validar(esquemaEdicaoDoPerfil, request.body ?? {});
    const novoEmail = dados.email !== undefined && dados.email !== eu.email ? dados.email : null;
    if (novoEmail && emailEmUso(app.db, novoEmail)) {
      throw new ErroDaApi(409, 'EMAIL_EM_USO', 'Confira os campos destacados.', {
        email: 'Este e-mail já é de outra conta.',
      });
    }

    app.db.transaction((tx) => {
      const atual = tx
        .select({ preferencias: users.preferencias })
        .from(users)
        .where(eq(users.id, eu.id))
        .get();
      tx.update(users)
        .set({
          ...(dados.nome !== undefined && { nome: dados.nome }),
          ...(novoEmail && { email: novoEmail, emailConfirmadoEm: null }),
          ...(dados.preferencias && {
            preferencias: {
              ...lerPreferencias(atual?.preferencias),
              ...semIndefinidos(dados.preferencias),
            },
          }),
        })
        .where(eq(users.id, eu.id))
        .run();
      // Quem entra com e-mail e senha passa a entrar com o e-mail novo.
      if (novoEmail) {
        tx.update(identities)
          .set({ idExterno: novoEmail })
          .where(and(eq(identities.userId, eu.id), eq(identities.provedor, 'email')))
          .run();
      }
    });

    const usuario = buscarUsuario(app.db, eu.id);
    if (!usuario) throw new ErroDaApi(401, 'NAO_AUTENTICADO', 'Entre na sua conta para continuar.');
    // Com SMTP, o e-mail novo recebe o link de confirmação.
    if (novoEmail) await enviarConfirmacao(app, request, usuario);
    return { usuario };
  });

  app.get('/perfil/dados', (request, reply) => {
    const eu = usuarioLogado(request);
    const conta = app.db
      .select({ nome: users.nome, email: users.email, criadoEm: users.criadoEm })
      .from(users)
      .where(eq(users.id, eu.id))
      .get();

    const fichas = app.db
      .select({
        id: characters.id,
        ficha: characters.ficha,
        caso: campaigns.nome,
        criadoEm: characters.criadoEm,
        atualizadoEm: characters.atualizadoEm,
      })
      .from(characters)
      .leftJoin(campaigns, eq(campaigns.id, characters.campaignId))
      .where(eq(characters.ownerId, eu.id))
      .all()
      .map((c) => ({ ...c, ficha: migrarFicha(c.ficha) }));

    const diario = app.db
      .select({
        caso: campaigns.nome,
        sessao: sessionDiary.sessao,
        tipo: sessionDiary.tipo,
        texto: sessionDiary.texto,
        publicadoEm: sessionDiary.publicadoEm,
        atualizadoEm: sessionDiary.atualizadoEm,
      })
      .from(sessionDiary)
      .innerJoin(campaigns, eq(campaigns.id, sessionDiary.campaignId))
      .where(eq(sessionDiary.autorId, eu.id))
      .all();

    // As anotações que a pessoa pôs nos quadros de pistas dos casos em que está.
    const casos = app.db
      .select({ id: memberships.campaignId })
      .from(memberships)
      .where(eq(memberships.userId, eu.id))
      .all()
      .map((m) => m.id);
    const anotacoesNoQuadro =
      casos.length === 0
        ? []
        : app.db
            .select({ caso: campaigns.nome, quadro: clueBoards.quadro })
            .from(clueBoards)
            .innerJoin(campaigns, eq(campaigns.id, clueBoards.campaignId))
            .where(inArray(clueBoards.campaignId, casos))
            .all()
            .flatMap(({ caso, quadro }) =>
              quadro.anotacoes
                .filter((a) => a.autorId === eu.id)
                .map((a) => ({ caso, texto: a.texto })),
            );

    const itensDoMestre = app.db
      .select({
        nome: gmItems.nome,
        categoria: gmItems.categoria,
        espacos: gmItems.espacos,
        descricao: gmItems.descricao,
        dados: gmItems.dados,
      })
      .from(gmItems)
      .where(eq(gmItems.ownerId, eu.id))
      .all();

    const data = new Date().toISOString().slice(0, 10);
    return reply
      .header('content-disposition', `attachment; filename="membrana-meus-dados-${data}.json"`)
      .send({
        geradoEm: new Date().toISOString(),
        conta: { ...conta, preferencias: eu.preferencias },
        fichas,
        diario,
        anotacoesNoQuadro,
        itensDoMestre,
      });
  });

  app.delete('/perfil', async (request, reply) => {
    const eu = usuarioLogado(request);
    const { nome } = validar(esquemaExclusaoDaConta, request.body ?? {});
    if (!confirmaExclusaoDaConta(nome, eu.nome)) {
      throw new ErroDaApi(400, 'DADOS_INVALIDOS', 'Confira os campos destacados.', {
        nome: 'Digite seu nome exatamente como aparece no perfil.',
      });
    }

    // Os casos que a pessoa mestra saem inteiros, como em "Excluir caso".
    const mestrados = new Set(
      app.db
        .select({ id: campaigns.id })
        .from(campaigns)
        .leftJoin(
          memberships,
          and(eq(memberships.campaignId, campaigns.id), eq(memberships.userId, eu.id)),
        )
        .where(or(eq(campaigns.criadoPor, eu.id), eq(memberships.papel, 'mestre')))
        .all()
        .map((c) => c.id),
    );
    for (const id of mestrados) await excluirCaso(app, id);

    // As fichas: cada caso onde aparecem fica sabendo, e as imagens saem do disco depois.
    const fichas = app.db.select().from(characters).where(eq(characters.ownerId, eu.id)).all();
    const avisos = fichas.map((p) => ({ id: p.id, casos: campanhasDo(app.db, p) }));

    app.db.transaction((tx) => {
      // Convite que ela criou num caso de outra pessoa (não deveria haver) não pode segurar a conta.
      tx.delete(invites).where(eq(invites.criadoPor, eu.id)).run();
      // O resto sai em cascata: acessos, sessões, fichas, diário, itens, participações.
      tx.delete(users).where(eq(users.id, eu.id)).run();
    });

    for (const p of fichas) {
      await apagarArquivos(app.db, app.config.UPLOADS_DIR, p, (n) => app.mesas.usaArquivo(n));
    }
    for (const { id, casos } of avisos) avisarMesa(app, casos, id, true);

    limparCookie(reply, app.config);
    return reply.status(204).send();
  });

  return Promise.resolve();
};
