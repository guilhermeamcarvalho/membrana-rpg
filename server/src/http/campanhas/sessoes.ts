// As sessões de jogo de um caso, lidas do registro da mesa (`session_log`): cada `session.started`
// abre uma, e o `session.ended` seguinte a fecha. O diário, a linha do tempo e o resumo da Central
// partem daqui. Também: quem está pedindo (papel e personagem), para filtrar o que ele pode ver.
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { EventoDaMesa, SessaoDoCaso, TipoDeEvento } from '@membrana/shared';
import type { Banco } from '../../db/index.ts';
import { memberships, sessionLog } from '../../db/schema.ts';
import type { Espectador } from '../../mesa/projecao.ts';

/** Uma sessão com o trecho do registro que é dela: de `seqInicio` até `seqFim` (aberta: até o fim). */
export interface SessaoComTrecho extends SessaoDoCaso {
  seqInicio: number;
  seqFim: number | null;
}

/** Os eventos de certos tipos, em ordem. */
export function eventosDoRegistro(
  db: Banco,
  campanhaId: string,
  tipos: readonly TipoDeEvento[],
): EventoDaMesa[] {
  return db
    .select({ dados: sessionLog.dados })
    .from(sessionLog)
    .where(and(eq(sessionLog.campaignId, campanhaId), inArray(sessionLog.tipo, [...tipos])))
    .orderBy(asc(sessionLog.seq))
    .all()
    .map((l) => l.dados);
}

/** As sessões do caso, da primeira à última. */
export function sessoesDoCaso(db: Banco, campanhaId: string): SessaoComTrecho[] {
  const sessoes: SessaoComTrecho[] = [];
  for (const evento of eventosDoRegistro(db, campanhaId, ['session.started', 'session.ended'])) {
    if (evento.type === 'session.started') {
      sessoes.push({
        numero: evento.sessao.numero,
        iniciadaEm: evento.sessao.iniciadaEm,
        encerradaEm: null,
        seqInicio: evento.seq,
        seqFim: null,
      });
    } else if (evento.type === 'session.ended') {
      const aberta = sessoes.findLast((s) => s.numero === evento.numero && s.seqFim === null);
      if (aberta) {
        aberta.encerradaEm = evento.em;
        aberta.seqFim = evento.seq;
      }
    }
  }
  return sessoes;
}

/** A sessão a que um evento pertence, pelo número de sequência; nula se foi fora de uma. */
export function sessaoDoEvento(
  sessoes: readonly SessaoComTrecho[],
  seq: number,
): SessaoComTrecho | null {
  return sessoes.find((s) => seq >= s.seqInicio && (s.seqFim === null || seq <= s.seqFim)) ?? null;
}

/** A sessão como vai para o cliente, sem o trecho do registro. */
export const semTrecho = ({ numero, iniciadaEm, encerradaEm }: SessaoComTrecho): SessaoDoCaso => ({
  numero,
  iniciadaEm,
  encerradaEm,
});

/** Quem está pedindo, como a projeção da mesa precisa: papel e personagem neste caso. */
export function espectadorNoCaso(
  db: Banco,
  campanhaId: string,
  usuario: { id: string },
): Espectador {
  const participacao = db
    .select({ papel: memberships.papel, personagemId: memberships.characterId })
    .from(memberships)
    .where(and(eq(memberships.campaignId, campanhaId), eq(memberships.userId, usuario.id)))
    .get();
  return {
    id: usuario.id,
    papel: participacao?.papel ?? 'jogador',
    personagemId: participacao?.personagemId ?? null,
  };
}
