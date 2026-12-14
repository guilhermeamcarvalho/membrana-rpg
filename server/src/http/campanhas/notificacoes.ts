// GET /api/campanhas/notificacoes (4.20): as pistas novas do sino do cabeçalho, das duas últimas
// semanas, mais recentes primeiro (as que o mestre entregou a um personagem de quem pede e as que
// outra pessoa apresentou ao grupo num caso de quem pede), e as mesas abertas agora em que a pessoa
// joga. Os convites pendentes o client já guarda.
import { and, desc, eq, gte, inArray, isNull } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { PistaNova, RespostaDasNotificacoes } from '@membrana/shared';
import {
  campaigns,
  characters,
  clueHolders,
  clues,
  maps,
  memberships,
  sessionLog,
} from '../../db/schema.ts';
import { personagensNaMesa } from '../../mesa/dados.ts';
import { usuarioLogado } from '../auth/sessao.ts';
import { listarDoUsuario } from './dados.ts';

/** Quanto tempo uma pista continua "nova" no sino. */
export const JANELA_DAS_NOTIFICACOES_MS = 14 * 24 * 60 * 60 * 1000;
export const MAX_NOTIFICACOES = 20;

export function rotaNotificacoes(app: FastifyInstance) {
  app.get('/notificacoes', (request): RespostaDasNotificacoes => {
    const eu = usuarioLogado(request);
    const desde = new Date(Date.now() - JANELA_DAS_NOTIFICACOES_MS);
    const casos = app.db
      .select({ id: campaigns.id, nome: campaigns.nome })
      .from(memberships)
      .innerJoin(campaigns, eq(campaigns.id, memberships.campaignId))
      .where(and(eq(memberships.userId, eu.id), isNull(campaigns.treino)))
      .all();
    if (casos.length === 0) return { pistas: [], mesas: [] };
    const mesas = listarDoUsuario(app.db, eu.id, app.presenca).filter(
      (c) => c.situacao === 'em-curso' && c.papel === 'jogador' && c.mesaAbertaDesde,
    );
    const nomeDoCaso = new Map(casos.map((c) => [c.id, c.nome]));
    const ids = casos.map((c) => c.id);

    const meus = new Set(
      app.db
        .select({ id: characters.id })
        .from(characters)
        .where(eq(characters.ownerId, eu.id))
        .all()
        .map((c) => c.id),
    );

    const pistas: PistaNova[] = [];

    // Entregues pelo mestre a um personagem meu.
    if (meus.size > 0) {
      for (const linha of app.db
        .select({
          pistaId: clueHolders.clueId,
          personagemId: clueHolders.characterId,
          titulo: clues.titulo,
          em: clueHolders.em,
          campanhaId: maps.campaignId,
        })
        .from(clueHolders)
        .innerJoin(clues, eq(clues.id, clueHolders.clueId))
        .innerJoin(maps, eq(maps.id, clues.mapId))
        .where(and(inArray(clueHolders.characterId, [...meus]), inArray(maps.campaignId, ids)))
        .all()) {
        if (Date.parse(linha.em) < desde.getTime()) continue;
        pistas.push({
          tipo: 'recebida',
          id: `recebida:${linha.pistaId}:${linha.personagemId}`,
          campanha: { id: linha.campanhaId, nome: nomeDoCaso.get(linha.campanhaId) ?? '' },
          titulo: linha.titulo,
          por: null,
          em: linha.em,
        });
      }
    }

    // Apresentadas ao grupo por outra pessoa (o registro da mesa guarda quem apresentou).
    const apresentadas = app.db
      .select({ campanhaId: sessionLog.campaignId, seq: sessionLog.seq, dados: sessionLog.dados })
      .from(sessionLog)
      .where(
        and(
          inArray(sessionLog.campaignId, ids),
          eq(sessionLog.tipo, 'clue.presented'),
          gte(sessionLog.em, desde),
        ),
      )
      .orderBy(desc(sessionLog.em))
      .limit(MAX_NOTIFICACOES * 2)
      .all();
    const nomes = new Map<string, Map<string, string>>();
    for (const { campanhaId, seq, dados } of apresentadas) {
      if (dados.type !== 'clue.presented' || meus.has(dados.item.personagemId)) continue;
      let doCaso = nomes.get(campanhaId);
      if (!doCaso) {
        doCaso = new Map(personagensNaMesa(app.db, campanhaId).map((p) => [p.id, p.nome]));
        nomes.set(campanhaId, doCaso);
      }
      pistas.push({
        tipo: 'apresentada',
        id: `apresentada:${campanhaId}:${String(seq)}`,
        campanha: { id: campanhaId, nome: nomeDoCaso.get(campanhaId) ?? '' },
        titulo: dados.item.titulo,
        por: doCaso.get(dados.item.personagemId) ?? null,
        em: dados.item.em,
      });
    }

    pistas.sort((a, b) => b.em.localeCompare(a.em));
    return { pistas: pistas.slice(0, MAX_NOTIFICACOES), mesas };
  });
}
