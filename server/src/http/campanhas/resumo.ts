// GET /api/campanhas/resumos (4.08): o "Desde a última sessão" da Central. Para cada caso em curso
// de quem pede, a última sessão encerrada, montada do registro da mesa: pistas apresentadas,
// mudanças de cena (mapa na mesa), testes da ficha e revelações, filtrados pelo que a pessoa pode
// ver; e o resumo do mestre, se ele já publicou no diário.
import { and, eq, gte, inArray, isNotNull, lte } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type {
  EventoDaMesa,
  RespostaDosResumos,
  ResumoDaSessao,
  TipoDeEvento,
} from '@membrana/shared';
import type { Banco } from '../../db/index.ts';
import { sessionDiary, sessionLog } from '../../db/schema.ts';
import { personagensNaMesa } from '../../mesa/dados.ts';
import { projetarRegistro } from '../../mesa/projecao.ts';
import { usuarioLogado } from '../auth/sessao.ts';
import { listarDoUsuario } from './dados.ts';
import { espectadorNoCaso, semTrecho, sessoesDoCaso, type SessaoComTrecho } from './sessoes.ts';

const TIPOS_DO_RESUMO: TipoDeEvento[] = [
  'clue.presented',
  'map.activated',
  'test.resolved',
  'poi.infoRevealed',
];

/** Os eventos do resumo dentro do trecho da sessão. */
function eventosDaSessao(db: Banco, campanhaId: string, sessao: SessaoComTrecho): EventoDaMesa[] {
  return db
    .select({ dados: sessionLog.dados })
    .from(sessionLog)
    .where(
      and(
        eq(sessionLog.campaignId, campanhaId),
        inArray(sessionLog.tipo, TIPOS_DO_RESUMO),
        gte(sessionLog.seq, sessao.seqInicio),
        lte(sessionLog.seq, sessao.seqFim ?? Number.MAX_SAFE_INTEGER),
      ),
    )
    .orderBy(sessionLog.seq)
    .all()
    .map((l) => l.dados);
}

function resumoPublicado(db: Banco, campanhaId: string, numero: number): string | null {
  const linha = db
    .select({ texto: sessionDiary.texto })
    .from(sessionDiary)
    .where(
      and(
        eq(sessionDiary.campaignId, campanhaId),
        eq(sessionDiary.sessao, numero),
        eq(sessionDiary.tipo, 'resumo'),
        isNotNull(sessionDiary.publicadoEm),
      ),
    )
    .get();
  return linha?.texto.trim() ? linha.texto : null;
}

/** O resumo da última sessão encerrada de um caso, como `usuario` pode ver; nulo se não houve. */
export function resumoDoCaso(
  db: Banco,
  caso: { id: string; nome: string },
  usuario: { id: string },
): ResumoDaSessao | null {
  const ultima = sessoesDoCaso(db, caso.id).findLast((s) => s.encerradaEm !== null);
  if (!ultima) return null;

  const quem = espectadorNoCaso(db, caso.id, usuario);
  const eventos = projetarRegistro(quem, eventosDaSessao(db, caso.id, ultima));
  const nomes = new Map(personagensNaMesa(db, caso.id).map((p) => [p.id, p.nome]));

  const resumo: ResumoDaSessao = {
    campanhaId: caso.id,
    nomeDoCaso: caso.nome,
    sessao: semTrecho(ultima),
    pistas: [],
    cenas: [],
    testes: [],
    revelacoes: 0,
    resumoPublicado: resumoPublicado(db, caso.id, ultima.numero),
  };
  for (const evento of eventos) {
    switch (evento.type) {
      case 'clue.presented':
        resumo.pistas.push({
          titulo: evento.item.titulo,
          por: nomes.get(evento.item.personagemId) ?? null,
        });
        break;
      case 'map.activated':
        if (evento.mapa) resumo.cenas.push(evento.mapa.nome);
        break;
      case 'test.resolved':
        resumo.testes.push({
          personagem:
            evento.registro.personagemNome ?? nomes.get(evento.registro.personagemId) ?? 'Alguém',
          periciaId: evento.registro.periciaId,
        });
        break;
      case 'poi.infoRevealed':
        resumo.revelacoes += 1;
        break;
      default:
        break;
    }
  }
  return resumo;
}

export function rotaResumos(app: FastifyInstance) {
  app.get('/resumos', (request): RespostaDosResumos => {
    const usuario = usuarioLogado(request);
    const resumos = listarDoUsuario(app.db, usuario.id, app.presenca)
      .filter((c) => c.situacao === 'em-curso')
      .map((c) => resumoDoCaso(app.db, c, usuario))
      .filter((r) => r !== null)
      .sort((a, b) => (b.sessao.encerradaEm ?? '').localeCompare(a.sessao.encerradaEm ?? ''));
    return { resumos };
  });
}
