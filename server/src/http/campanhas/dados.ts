// Consultas de campanha. As rotas decidem permissão com shared/permissoes.ts; aqui só se lê e grava.
import { and, count, desc, eq, inArray, isNull, max, sql } from 'drizzle-orm';
import type {
  CampanhaComMembros,
  CampanhaDetalhe,
  CampanhaNaLista,
  ConviteDoMestre,
  Membro,
  Papel,
  Quem,
  SituacaoDoCaso,
} from '@membrana/shared';
import { papelNa, podeVerCampanha } from '@membrana/shared';
import type { Banco } from '../../db/index.ts';
import type { Presenca } from '../../mesa/presenca.ts';
import {
  campaigns,
  characters,
  gameSystems,
  clueHolders,
  clues,
  invites,
  maps,
  memberships,
  sessionLog,
  users,
} from '../../db/schema.ts';
import { ErroDaApi } from '../erros.ts';

/** Quem diz se a mesa de cada caso está aberta agora (o mestre conectado). */
export type MesaAberta = Pick<Presenca, 'mesaAbertaDesde' | 'online'>;

/** 404, e não 403: quem não participa nem fica sabendo que o caso existe. */
export const CASO_NAO_ENCONTRADO = new ErroDaApi(
  404,
  'CASO_NAO_ENCONTRADO',
  'Não encontramos este caso.',
);

const iso = (d: Date | null) => (d ? d.toISOString() : null);

/** Quantos jogadores (não conta o mestre) cada campanha tem. */
function contagemDeJogadores(db: Banco) {
  return db
    .select({ campaignId: memberships.campaignId, jogadores: count().as('jogadores') })
    .from(memberships)
    .where(eq(memberships.papel, 'jogador'))
    .groupBy(memberships.campaignId)
    .as('contagem');
}

/**
 * Sessões jogadas e pistas apresentadas ao grupo de cada caso (os números do cartão na Central),
 * em duas consultas para a lista toda.
 */
function numerosDosCasos(db: Banco, ids: string[]) {
  const numeros = new Map<string, { sessoes: number; pistas: number }>();
  if (ids.length === 0) return numeros;
  for (const id of ids) numeros.set(id, { sessoes: 0, pistas: 0 });
  for (const linha of db
    .select({ campaignId: sessionLog.campaignId, n: count().as('n') })
    .from(sessionLog)
    .where(and(inArray(sessionLog.campaignId, ids), eq(sessionLog.tipo, 'session.started')))
    .groupBy(sessionLog.campaignId)
    .all()) {
    const n = numeros.get(linha.campaignId);
    if (n) n.sessoes = linha.n;
  }
  for (const linha of db
    .select({
      campaignId: maps.campaignId,
      n: sql<number>`count(distinct ${clueHolders.clueId})`.as('n'),
    })
    .from(clueHolders)
    .innerJoin(clues, eq(clues.id, clueHolders.clueId))
    .innerJoin(maps, eq(maps.id, clues.mapId))
    .where(and(inArray(maps.campaignId, ids), eq(clueHolders.apresentada, true)))
    .groupBy(maps.campaignId)
    .all()) {
    const n = numeros.get(linha.campaignId);
    if (n) n.pistas = linha.n;
  }
  return numeros;
}

const situacao = (encerradoEm: Date | null): SituacaoDoCaso =>
  encerradoEm ? 'encerrado' : 'em-curso';

/** O mestre de cada campanha da lista, numa consulta só. */
function mestresDe(db: Banco, ids: string[]) {
  if (ids.length === 0) return new Map<string, { id: string; nome: string }>();
  const linhas = db
    .select({ campaignId: memberships.campaignId, id: users.id, nome: users.nome })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(inArray(memberships.campaignId, ids), eq(memberships.papel, 'mestre')))
    .all();
  return new Map(linhas.map(({ campaignId, ...mestre }) => [campaignId, mestre]));
}

export function listarDoUsuario(
  db: Banco,
  userId: string,
  mesaAberta: MesaAberta,
): CampanhaNaLista[] {
  const contagem = contagemDeJogadores(db);
  const linhas = db
    .select({
      id: campaigns.id,
      numero: campaigns.numero,
      nome: campaigns.nome,
      gancho: campaigns.gancho,
      capa: campaigns.capa,
      tipoDePersonagens: campaigns.tipoDePersonagens,
      papel: memberships.papel,
      sistema: { id: gameSystems.id, nome: gameSystems.nome, tipo: gameSystems.tipo },
      agenda: campaigns.agenda,
      proximaSessao: campaigns.proximaSessao,
      encerradoEm: campaigns.encerradoEm,
      jogadores: sql<number>`coalesce(${contagem.jogadores}, 0)`,
    })
    .from(memberships)
    .innerJoin(campaigns, eq(campaigns.id, memberships.campaignId))
    .innerJoin(gameSystems, eq(gameSystems.id, campaigns.systemId))
    .leftJoin(contagem, eq(contagem.campaignId, campaigns.id))
    // O caso de treino do tutorial não é um caso de verdade: fica fora da lista.
    .where(and(eq(memberships.userId, userId), isNull(campaigns.treino)))
    .orderBy(desc(campaigns.criadoEm), desc(campaigns.numero))
    .all();
  const ids = linhas.map((l) => l.id);
  const mestres = mestresDe(db, ids);
  const numeros = numerosDosCasos(db, ids);
  return linhas.map(({ jogadores, proximaSessao, encerradoEm, ...resto }) => ({
    ...resto,
    mestre: mestres.get(resto.id) ?? null,
    situacao: situacao(encerradoEm),
    proximaSessao: iso(proximaSessao),
    contagens: {
      jogadores,
      sessoes: numeros.get(resto.id)?.sessoes ?? 0,
      pistas: numeros.get(resto.id)?.pistas ?? 0,
      online: mesaAberta.online(resto.id).length,
    },
    mesaAbertaDesde: iso(mesaAberta.mesaAbertaDesde(resto.id)),
  }));
}

/** Os membros, no formato que as funções de permissão entendem. */
export function membrosDe(db: Banco, campaignId: string): CampanhaComMembros['membros'] {
  return db
    .select({ userId: memberships.userId, papel: memberships.papel })
    .from(memberships)
    .where(eq(memberships.campaignId, campaignId))
    .all();
}

/**
 * Carrega a campanha para quem pediu. Quem não participa recebe 404.
 * Devolve também a forma que as permissões usam, para a rota decidir o resto.
 */
export function campanhaVisivel(db: Banco, id: string, quem: Quem) {
  const campanha = db.select().from(campaigns).where(eq(campaigns.id, id)).get();
  if (!campanha) throw CASO_NAO_ENCONTRADO;
  const comMembros: CampanhaComMembros = { id, membros: membrosDe(db, id) };
  if (!podeVerCampanha(quem, comMembros)) throw CASO_NAO_ENCONTRADO;
  return { campanha, comMembros };
}

/** O caso como `userId` o vê: com o papel e o personagem dele neste caso. */
export function detalhar(
  db: Banco,
  id: string,
  papel: Papel,
  userId: string,
  mesaAberta: MesaAberta,
): CampanhaDetalhe {
  const contagem = contagemDeJogadores(db);
  const linha = db
    .select({
      id: campaigns.id,
      numero: campaigns.numero,
      nome: campaigns.nome,
      gancho: campaigns.gancho,
      capa: campaigns.capa,
      tipoDePersonagens: campaigns.tipoDePersonagens,
      tom: campaigns.tom,
      formato: campaigns.formato,
      nivelInicial: campaigns.nivelInicial,
      dadosFisicos: campaigns.dadosFisicos,
      fichasVisiveis: campaigns.fichasVisiveis,
      sistema: { id: gameSystems.id, nome: gameSystems.nome, tipo: gameSystems.tipo },
      agenda: campaigns.agenda,
      proximaSessao: campaigns.proximaSessao,
      encerradoEm: campaigns.encerradoEm,
      treino: campaigns.treino,
      jogadores: sql<number>`coalesce(${contagem.jogadores}, 0)`,
    })
    .from(campaigns)
    .innerJoin(gameSystems, eq(gameSystems.id, campaigns.systemId))
    .leftJoin(contagem, eq(contagem.campaignId, campaigns.id))
    .where(eq(campaigns.id, id))
    .get();
  if (!linha) throw CASO_NAO_ENCONTRADO;

  const membros: Membro[] = db
    .select({ id: users.id, nome: users.nome, papel: memberships.papel })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.campaignId, id))
    .orderBy(sql`${memberships.papel} = 'jogador'`, users.nome)
    .all();

  const { jogadores, proximaSessao, encerradoEm, ...resto } = linha;
  const numeros = numerosDosCasos(db, [id]).get(id);
  const mestre = membros.find((m) => m.papel === 'mestre');
  return {
    ...resto,
    papel,
    mestre: mestre ? { id: mestre.id, nome: mestre.nome } : null,
    situacao: situacao(encerradoEm),
    proximaSessao: iso(proximaSessao),
    contagens: {
      jogadores,
      sessoes: numeros?.sessoes ?? 0,
      pistas: numeros?.pistas ?? 0,
      online: mesaAberta.online(id).length,
    },
    mesaAbertaDesde: iso(mesaAberta.mesaAbertaDesde(id)),
    membros,
    meuPersonagem: personagemEmUso(db, id, userId),
  };
}

/** O personagem que a pessoa escolheu para este caso, com o nome tirado da ficha. */
export function personagemEmUso(db: Banco, campaignId: string, userId: string) {
  return (
    db
      .select({
        id: characters.id,
        nome: sql<string>`json_extract(${characters.ficha}, '$.nome')`,
      })
      .from(memberships)
      .innerJoin(characters, eq(characters.id, memberships.characterId))
      .where(and(eq(memberships.campaignId, campaignId), eq(memberships.userId, userId)))
      .get() ?? null
  );
}

/** A resposta de GET /campanhas/:id: o mestre recebe a mais os convites. */
export function detalharPara(
  db: Banco,
  id: string,
  quem: { id: string },
  comMembros: CampanhaComMembros,
  mesaAberta: MesaAberta,
) {
  const papel = papelNa(quem, comMembros) ?? 'jogador';
  const campanha = detalhar(db, id, papel, quem.id, mesaAberta);
  if (papel !== 'mestre') return campanha;
  return { ...campanha, convites: convitesDoMestre(db, id) };
}

/** Os convites da campanha, com quem entrou por cada um. Só para o mestre. */
export function convitesDoMestre(
  db: Banco,
  campaignId: string,
  agora = Date.now(),
): ConviteDoMestre[] {
  const lista = db
    .select()
    .from(invites)
    .where(eq(invites.campaignId, campaignId))
    .orderBy(desc(invites.criadoEm))
    .all();
  const entradas = db
    .select({
      inviteId: memberships.inviteId,
      id: users.id,
      nome: users.nome,
      entrouEm: memberships.entrouEm,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(and(eq(memberships.campaignId, campaignId), sql`${memberships.inviteId} is not null`))
    .orderBy(memberships.entrouEm)
    .all();

  return lista.map((c) => ({
    codigo: c.codigo,
    vagas: c.vagas,
    usados: c.usados,
    expiraEm: c.expiraEm.toISOString(),
    expirado: c.expiraEm.getTime() <= agora,
    entraram: entradas
      .filter((e) => e.inviteId === c.id)
      .map((e) => ({ id: e.id, nome: e.nome, entrouEm: iso(e.entrouEm) })),
  }));
}

/** Próximo número de caso ("caso nº 018"). Chame dentro da transação que cria a campanha. */
export function proximoNumero(db: Pick<Banco, 'select'>): number {
  const atual = db
    .select({ maior: max(campaigns.numero) })
    .from(campaigns)
    .get();
  return (atual?.maior ?? 0) + 1;
}
