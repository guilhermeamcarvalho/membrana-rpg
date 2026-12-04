// Rotas do dossiê do caso (RF-06), além do resumo: Diário (4.05), Quadro de pistas (4.06),
// Objetivos e Linha do tempo (4.07). Todos os membros leem; o que cada um pode mudar está em cada
// rota. As sessões vêm do registro da mesa (sessoes.ts).
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import {
  aplicarNoQuadro,
  esquemaEdicaoDeObjetivo,
  esquemaNovoObjetivo,
  esquemaOperacaoDoQuadro,
  esquemaPaginaPedida,
  esquemaPublicacaoDoResumo,
  esquemaTextoDoDiario,
  fatiar,
  podeEditarCampanha,
  quadroVazio,
  RecusaNoQuadro,
  SESSOES_POR_PAGINA_DO_DIARIO,
  TIPOS_DA_LINHA_DO_TEMPO,
  TRECHOS_POR_PAGINA_DA_LINHA,
  type ObjetivoDoCaso,
  type PistaNoQuadro,
  type QuadroDePistas,
  type RespostaDaLinhaDoTempo,
  type RespostaDoDiario,
  type RespostaDoQuadro,
  type SessaoNoDiario,
  type TrechoDaLinhaDoTempo,
} from '@membrana/shared';
import type { Banco } from '../../db/index.ts';
import { novoId } from '../../db/ids.ts';
import {
  caseObjectives,
  characters,
  clueBoards,
  clueHolders,
  clues,
  maps,
  sessionDiary,
} from '../../db/schema.ts';
import { personagensNaMesa } from '../../mesa/dados.ts';
import { projetarRegistro } from '../../mesa/projecao.ts';
import { usuarioLogado } from '../auth/sessao.ts';
import { ErroDaApi, validar } from '../erros.ts';
import { campanhaVisivel } from './dados.ts';
import {
  espectadorNoCaso,
  eventosDoRegistro,
  semTrecho,
  sessaoDoEvento,
  sessoesDoCaso,
} from './sessoes.ts';

const SO_O_MESTRE = (oque: string) => new ErroDaApi(403, 'SO_O_MESTRE', `Só o mestre ${oque}.`);
const SESSAO_NAO_ENCONTRADA = new ErroDaApi(
  404,
  'SESSAO_NAO_ENCONTRADA',
  'Essa sessão não existe neste caso.',
);

/** O caso, se `usuario` participa, e se ele é o mestre. */
function noCaso(app: FastifyInstance, campanhaId: string, usuario: { id: string }) {
  const { comMembros } = campanhaVisivel(app.db, campanhaId, usuario);
  return { mestre: podeEditarCampanha(usuario, comMembros) };
}

/* ---------- Diário ---------- */

function exigirSessao(db: Banco, campanhaId: string, numero: number) {
  if (!sessoesDoCaso(db, campanhaId).some((s) => s.numero === numero)) throw SESSAO_NAO_ENCONTRADA;
}

function gravarNoDiario(
  db: Banco,
  linha: { campanhaId: string; sessao: number; autorId: string; tipo: 'nota' | 'resumo' },
  texto: string,
) {
  const agora = new Date();
  db.insert(sessionDiary)
    .values({ ...linha, campaignId: linha.campanhaId, texto, atualizadoEm: agora })
    .onConflictDoUpdate({
      target: [
        sessionDiary.campaignId,
        sessionDiary.sessao,
        sessionDiary.autorId,
        sessionDiary.tipo,
      ],
      set: { texto, atualizadoEm: agora },
    })
    .run();
  return agora.toISOString();
}

function lerDiario(
  db: Banco,
  campanhaId: string,
  usuarioId: string,
  mestre: boolean,
  paginaPedida: number,
): RespostaDoDiario {
  const { itens: daPagina, pagina } = fatiar(
    sessoesDoCaso(db, campanhaId).reverse(),
    paginaPedida,
    SESSOES_POR_PAGINA_DO_DIARIO,
  );
  // Só as notas e resumos das sessões desta página.
  const linhas =
    daPagina.length === 0
      ? []
      : db
          .select()
          .from(sessionDiary)
          .where(
            and(
              eq(sessionDiary.campaignId, campanhaId),
              inArray(
                sessionDiary.sessao,
                daPagina.map((s) => s.numero),
              ),
            ),
          )
          .all();
  const sessoes: SessaoNoDiario[] = daPagina.map((sessao) => {
    const daSessao = linhas.filter((l) => l.sessao === sessao.numero);
    const nota = daSessao.find((l) => l.tipo === 'nota' && l.autorId === usuarioId);
    const resumo = daSessao.find((l) => l.tipo === 'resumo');
    // O resumo é do mestre: rascunho só ele vê; publicado, todos.
    const resumoVisivel = resumo && (mestre || resumo.publicadoEm !== null) ? resumo : null;
    return {
      ...semTrecho(sessao),
      minhaNota: nota ? { texto: nota.texto, atualizadoEm: nota.atualizadoEm.toISOString() } : null,
      resumo: resumoVisivel
        ? {
            texto: resumoVisivel.texto,
            publicadoEm: resumoVisivel.publicadoEm?.toISOString() ?? null,
            atualizadoEm: resumoVisivel.atualizadoEm.toISOString(),
          }
        : null,
    };
  });
  return { sessoes, pagina };
}

/* ---------- Quadro ---------- */

/** As pistas apresentadas ao grupo neste caso, uma vez cada (quem apresentou primeiro). */
function pistasApresentadas(db: Pick<Banco, 'select'>, campanhaId: string): PistaNoQuadro[] {
  const linhas = db
    .select({
      id: clues.id,
      titulo: clues.titulo,
      texto: clues.texto,
      por: sql<string | null>`json_extract(${characters.ficha}, '$.nome')`,
      em: clueHolders.em,
    })
    .from(clueHolders)
    .innerJoin(clues, eq(clues.id, clueHolders.clueId))
    .innerJoin(maps, eq(maps.id, clues.mapId))
    .leftJoin(characters, eq(characters.id, clueHolders.characterId))
    .where(and(eq(maps.campaignId, campanhaId), eq(clueHolders.apresentada, true)))
    .orderBy(asc(clueHolders.em))
    .all();
  const vistas = new Map<string, PistaNoQuadro>();
  for (const l of linhas) {
    if (!vistas.has(l.id)) {
      vistas.set(l.id, { id: l.id, titulo: l.titulo, texto: l.texto, apresentadaPor: l.por });
    }
  }
  return [...vistas.values()];
}

function lerQuadro(db: Pick<Banco, 'select'>, campanhaId: string): QuadroDePistas {
  return (
    db
      .select({ quadro: clueBoards.quadro })
      .from(clueBoards)
      .where(eq(clueBoards.campaignId, campanhaId))
      .get()?.quadro ?? quadroVazio()
  );
}

/* ---------- Objetivos ---------- */

function listarObjetivos(db: Banco, campanhaId: string): ObjetivoDoCaso[] {
  return db
    .select({ id: caseObjectives.id, texto: caseObjectives.texto, feito: caseObjectives.feito })
    .from(caseObjectives)
    .where(eq(caseObjectives.campaignId, campanhaId))
    .orderBy(asc(caseObjectives.criadoEm), asc(caseObjectives.id))
    .all();
}

export function rotasDoDossie(app: FastifyInstance) {
  /* Diário: cada um lê as próprias notas e o resumo publicado; o mestre, também o rascunho. */
  app.get<{ Params: { id: string }; Querystring: Record<string, unknown> }>(
    '/:id/diario',
    (request) => {
      const usuario = usuarioLogado(request);
      const { mestre } = noCaso(app, request.params.id, usuario);
      const { pagina } = esquemaPaginaPedida.parse(request.query);
      return lerDiario(app.db, request.params.id, usuario.id, mestre, pagina);
    },
  );

  app.put<{ Params: { id: string; numero: string } }>('/:id/diario/:numero/nota', (request) => {
    const usuario = usuarioLogado(request);
    const { id } = request.params;
    noCaso(app, id, usuario);
    const numero = Number(request.params.numero);
    exigirSessao(app.db, id, numero);
    const { texto } = validar(esquemaTextoDoDiario, request.body);
    const atualizadoEm = gravarNoDiario(
      app.db,
      { campanhaId: id, sessao: numero, autorId: usuario.id, tipo: 'nota' },
      texto,
    );
    return { texto, atualizadoEm };
  });

  app.put<{ Params: { id: string; numero: string } }>('/:id/diario/:numero/resumo', (request) => {
    const usuario = usuarioLogado(request);
    const { id } = request.params;
    if (!noCaso(app, id, usuario).mestre) throw SO_O_MESTRE('escreve o resumo da sessão');
    const numero = Number(request.params.numero);
    exigirSessao(app.db, id, numero);
    const { texto } = validar(esquemaTextoDoDiario, request.body);
    const atualizadoEm = gravarNoDiario(
      app.db,
      { campanhaId: id, sessao: numero, autorId: usuario.id, tipo: 'resumo' },
      texto,
    );
    return { texto, atualizadoEm };
  });

  app.post<{ Params: { id: string; numero: string } }>(
    '/:id/diario/:numero/publicar',
    (request) => {
      const usuario = usuarioLogado(request);
      const { id } = request.params;
      if (!noCaso(app, id, usuario).mestre) throw SO_O_MESTRE('publica o resumo da sessão');
      const numero = Number(request.params.numero);
      exigirSessao(app.db, id, numero);
      const { publicado } = validar(esquemaPublicacaoDoResumo, request.body);
      const onde = and(
        eq(sessionDiary.campaignId, id),
        eq(sessionDiary.sessao, numero),
        eq(sessionDiary.tipo, 'resumo'),
      );
      const resumo = app.db.select().from(sessionDiary).where(onde).get();
      if (!resumo || resumo.texto.trim() === '') {
        throw new ErroDaApi(400, 'RESUMO_VAZIO', 'Escreva o resumo antes de publicar.');
      }
      const publicadoEm = publicado ? new Date() : null;
      app.db.update(sessionDiary).set({ publicadoEm }).where(onde).run();
      return { publicadoEm: publicadoEm?.toISOString() ?? null };
    },
  );

  /* Quadro de pistas: um por caso, do grupo todo. */
  app.get<{ Params: { id: string } }>('/:id/quadro', (request): RespostaDoQuadro => {
    noCaso(app, request.params.id, usuarioLogado(request));
    return {
      pistas: pistasApresentadas(app.db, request.params.id),
      quadro: lerQuadro(app.db, request.params.id),
    };
  });

  app.post<{ Params: { id: string } }>('/:id/quadro', (request): RespostaDoQuadro => {
    const usuario = usuarioLogado(request);
    const { id } = request.params;
    noCaso(app, id, usuario);
    const op = validar(esquemaOperacaoDoQuadro, request.body);
    // Lê, aplica e grava juntos: duas pessoas mexendo ao mesmo tempo não perdem a mudança da outra.
    return app.db.transaction((tx) => {
      const pistas = pistasApresentadas(tx, id);
      const atual = lerQuadro(tx, id);
      const ids = new Set([...pistas.map((p) => p.id), ...atual.anotacoes.map((a) => a.id)]);
      let quadro: QuadroDePistas;
      try {
        quadro = aplicarNoQuadro(
          atual,
          op,
          usuario.id,
          (n) => ids.has(n),
          () => novoId('anot'),
        );
      } catch (erro) {
        if (erro instanceof RecusaNoQuadro) {
          throw new ErroDaApi(400, 'QUADRO_RECUSADO', erro.message);
        }
        throw erro;
      }
      const agora = new Date();
      tx.insert(clueBoards)
        .values({ campaignId: id, quadro, atualizadoEm: agora })
        .onConflictDoUpdate({ target: clueBoards.campaignId, set: { quadro, atualizadoEm: agora } })
        .run();
      return { pistas, quadro };
    });
  });

  /* Objetivos: o mestre escreve, marca e apaga; todos leem. */
  app.get<{ Params: { id: string } }>('/:id/objetivos', (request) => {
    noCaso(app, request.params.id, usuarioLogado(request));
    return { objetivos: listarObjetivos(app.db, request.params.id) };
  });

  app.post<{ Params: { id: string } }>('/:id/objetivos', (request, reply) => {
    const usuario = usuarioLogado(request);
    const { id } = request.params;
    if (!noCaso(app, id, usuario).mestre) throw SO_O_MESTRE('mexe nos objetivos');
    const { texto } = validar(esquemaNovoObjetivo, request.body);
    const criado = app.db
      .insert(caseObjectives)
      .values({ campaignId: id, texto })
      .returning({
        id: caseObjectives.id,
        texto: caseObjectives.texto,
        feito: caseObjectives.feito,
      })
      .get();
    return reply.status(201).send({ objetivo: criado });
  });

  app.patch<{ Params: { id: string; objetivoId: string } }>(
    '/:id/objetivos/:objetivoId',
    (request) => {
      const usuario = usuarioLogado(request);
      const { id, objetivoId } = request.params;
      if (!noCaso(app, id, usuario).mestre) throw SO_O_MESTRE('mexe nos objetivos');
      const mudancas = validar(esquemaEdicaoDeObjetivo, request.body);
      const [atualizado] = app.db
        .update(caseObjectives)
        .set(mudancas)
        .where(and(eq(caseObjectives.id, objetivoId), eq(caseObjectives.campaignId, id)))
        .returning({
          id: caseObjectives.id,
          texto: caseObjectives.texto,
          feito: caseObjectives.feito,
        })
        .all();
      if (!atualizado) throw new ErroDaApi(404, 'NAO_ENCONTRADO', 'Esse objetivo não existe mais.');
      return { objetivo: atualizado };
    },
  );

  app.delete<{ Params: { id: string; objetivoId: string } }>(
    '/:id/objetivos/:objetivoId',
    (request, reply) => {
      const usuario = usuarioLogado(request);
      const { id, objetivoId } = request.params;
      if (!noCaso(app, id, usuario).mestre) throw SO_O_MESTRE('mexe nos objetivos');
      app.db
        .delete(caseObjectives)
        .where(and(eq(caseObjectives.id, objetivoId), eq(caseObjectives.campaignId, id)))
        .run();
      return reply.status(204).send();
    },
  );

  /* Linha do tempo: sessões, pistas apresentadas, revelações e cenas, como cada um pode ver. */
  app.get<{ Params: { id: string }; Querystring: Record<string, unknown> }>(
    '/:id/linha-do-tempo',
    (request): RespostaDaLinhaDoTempo => {
      const usuario = usuarioLogado(request);
      const { id } = request.params;
      noCaso(app, id, usuario);
      const quem = espectadorNoCaso(app.db, id, usuario);
      const sessoes = sessoesDoCaso(app.db, id);
      const eventos = projetarRegistro(
        quem,
        eventosDoRegistro(app.db, id, TIPOS_DA_LINHA_DO_TEMPO),
      );
      // Em ordem: cada evento entra no trecho da sua sessão; o que veio fora de uma sessão
      // aberta forma um trecho sem sessão, entre as outras.
      const trechos: TrechoDaLinhaDoTempo[] = [];
      for (const evento of eventos) {
        const sessao = sessaoDoEvento(sessoes, evento.seq);
        const ultimo = trechos.at(-1);
        if (ultimo && (ultimo.sessao?.numero ?? null) === (sessao?.numero ?? null)) {
          ultimo.eventos.push(evento);
        } else {
          trechos.push({ sessao: sessao ? semTrecho(sessao) : null, eventos: [evento] });
        }
      }
      const { itens, pagina } = fatiar(
        trechos.reverse(),
        esquemaPaginaPedida.parse(request.query).pagina,
        TRECHOS_POR_PAGINA_DA_LINHA,
      );
      return { trechos: itens, personagens: personagensNaMesa(app.db, id), pagina };
    },
  );
}
