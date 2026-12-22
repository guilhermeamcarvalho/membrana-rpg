// Consultas da mesa ao vivo: o estado salvo, os mapas, o registro da sessão e os personagens.
// O mapa ativo (com tokens, props e breu) mora em `maps`, `tokens` e `props`; o resto do estado
// (combate, trilha, salas, pistas...) em `table_states`. Os dois são gravados juntos.
import { and, asc, desc, eq, inArray, isNull, max, ne, notInArray, or, sql } from 'drizzle-orm';
import {
  aoReceber,
  atributoDaPericia,
  comCenaEmCima,
  type CenaAberta,
  type AtributoOp2,
  esquemaFichaOp2,
  esquemaMoldeDeArea,
  estadoVazioDaMesa,
  julgarTesteLivre,
  luzAcesaDosItens,
  migrarFicha,
  PERFIS_OP2,
  type AreaDoBreu,
  type AreaDeNevoa,
  type EstadoDaMesa,
  type EventoDaMesa,
  type FichaOp2,
  type IdDeAmbientePronto,
  type ItemDaFicha,
  type ItemNoChao,
  type MapaNaMesa,
  type PassagemNaMesa,
  type OrigemDoTeste,
  type PerfilOp2,
  type PericiaOp2,
  type PersonagemNaMesa,
  type PersonagemNoEscudo,
  type PistaComAlguem,
  type PistaDoCaso,
  type PistaNaMesa,
  type PoiNaMesa,
  type PortaNaMesa,
  type PropNaMesa,
  type RegistroDeTeste,
  type SalaNaMesa,
  type TesteDaFicha,
  type TokenNaMesa,
} from '@membrana/shared';
import type { Banco } from '../db/index.ts';
import { novoId } from '../db/ids.ts';
import {
  campaigns,
  characters,
  clueHolders,
  clues,
  mapDoors,
  mapDroppedItems,
  mapPortals,
  maps,
  memberships,
  poiChallenges,
  poiDiscoveries,
  pois,
  props,
  rooms,
  sessionLog,
  tableStates,
  testLog,
  tokens,
  tracks,
  users,
  type RestoDaCena,
  type RestoDaMesa,
} from '../db/schema.ts';

export interface EstadoSalvo {
  campanhaId: string;
  estado: EstadoDaMesa;
  seq: number;
}

/** Um mapa com o que está sobre ele. */
export interface ConteudoDoMapa {
  mapa: MapaNaMesa;
  tokens: TokenNaMesa[];
  props: PropNaMesa[];
  breu: AreaDoBreu[];
  nevoaAreas: AreaDeNevoa[];
  /** A névoa da Membrana guardada na cena (#229), ou nula se ela não tem uma. */
  nevoa: number | null;
  /** Ambiente sonoro vinculado à cena (#231), ou nulo. */
  ambiente: IdDeAmbientePronto | null;
  salas: SalaNaMesa[];
  pois: PoiNaMesa[];
  passagens: PassagemNaMesa[];
  portas: PortaNaMesa[];
  itensNoChao: ItemNoChao[];
  pistas: PistaNaMesa[];
}

type Transacao = Parameters<Parameters<Banco['transaction']>[0]>[0];

/** O mapa do caso com os tokens (e o dono de cada um), os props e o breu; ou nulo. */
export function lerMapa(db: Banco, campanhaId: string, mapaId: string): ConteudoDoMapa | null {
  const linha = db
    .select()
    .from(maps)
    .where(and(eq(maps.id, mapaId), eq(maps.campaignId, campanhaId)))
    .get();
  if (!linha) return null;
  const tokensDoMapa: TokenNaMesa[] = db
    .select({
      id: tokens.id,
      nome: tokens.nome,
      imagem: tokens.imagem,
      x: tokens.x,
      y: tokens.y,
      tamanho: tokens.tamanho,
      oculto: tokens.oculto,
      personagemId: tokens.characterId,
      donoId: characters.ownerId,
      ficha: characters.ficha,
    })
    .from(tokens)
    .leftJoin(characters, eq(characters.id, tokens.characterId))
    .where(eq(tokens.mapId, mapaId))
    .orderBy(sql`"tokens"."rowid"`)
    .all()
    .map(({ ficha, ...t }) => {
      const luzQuadrados = ficha ? luzAcesaDosItens(migrarFicha(ficha).itens) : 0;
      return luzQuadrados > 0 ? { ...t, luzQuadrados } : t;
    });
  const propsDoMapa = db
    .select({
      id: props.id,
      imagem: props.imagem,
      x: props.x,
      y: props.y,
      tamanho: props.tamanho,
      rotacao: props.rotacao,
      travado: props.travado,
      ordem: props.ordem,
    })
    .from(props)
    .where(eq(props.mapId, mapaId))
    .orderBy(asc(props.ordem), sql`"props"."rowid"`)
    .all();
  const salasDoMapa = db
    .select({
      id: rooms.id,
      nome: rooms.nome,
      area: rooms.area,
      notasMestre: rooms.notasMestre,
    })
    .from(rooms)
    .where(eq(rooms.mapId, mapaId))
    .orderBy(sql`"rooms"."rowid"`)
    .all();
  const poisDoMapa = db
    .select({
      id: pois.id,
      salaId: pois.roomId,
      numero: pois.numero,
      nome: pois.nome,
      descricao: pois.descricao,
      x: pois.x,
      y: pois.y,
      pericias: pois.pericias,
      informacoes: pois.informacoes,
      desafio: pois.desafio,
      contextoMestre: pois.contextoMestre,
      destinoMapaId: pois.destinoMapId,
      oculto: pois.oculto,
      tokenId: pois.tokenId,
    })
    .from(pois)
    .where(eq(pois.mapId, mapaId))
    .orderBy(asc(pois.numero), sql`"pois"."rowid"`)
    .all();
  const passagensDoMapa = db
    .select()
    .from(mapPortals)
    .where(eq(mapPortals.mapId, mapaId))
    .orderBy(sql`"map_portals"."rowid"`)
    .all()
    .map(passagemDaLinha);
  const portasDoMapa = db
    .select()
    .from(mapDoors)
    .where(eq(mapDoors.mapId, mapaId))
    .orderBy(sql`"map_doors"."rowid"`)
    .all()
    .map(portaDaLinha);
  const itensNoChaoDoMapa: ItemNoChao[] = db
    .select()
    .from(mapDroppedItems)
    .where(eq(mapDroppedItems.mapId, mapaId))
    .orderBy(sql`"map_dropped_items"."rowid"`)
    .all()
    .map((l) => ({
      id: l.id,
      x: l.x,
      y: l.y,
      item: l.item,
      largadoPorNome: l.largadoPorNome,
      em: l.em,
    }));
  const pistasDoMapa = db
    .select({
      id: clues.id,
      titulo: clues.titulo,
      texto: clues.texto,
      imagem: clues.imagem,
      tamanho: clues.tamanho,
      notaMestre: clues.notaMestre,
      x: clues.x,
      y: clues.y,
      visivel: clues.visivel,
      manterVisivel: clues.manterVisivel,
      descoberta: clues.descoberta,
    })
    .from(clues)
    .where(eq(clues.mapId, mapaId))
    .orderBy(sql`"clues"."rowid"`)
    .all();
  const pai = linha.parentMapId
    ? db.select({ nome: maps.nome }).from(maps).where(eq(maps.id, linha.parentMapId)).get()
    : null;
  return {
    mapa: {
      id: linha.id,
      nome: linha.nome,
      imagem: linha.imagem,
      largura: linha.largura,
      altura: linha.altura,
      grade: linha.grade,
      tipo: linha.tipo,
      paiNome: pai?.nome ?? null,
      ambiente: linha.ambiente,
    },
    tokens: tokensDoMapa,
    props: propsDoMapa,
    breu: linha.breu,
    nevoaAreas: linha.nevoaAreas,
    nevoa: linha.nevoa,
    ambiente: linha.ambiente,
    salas: salasDoMapa,
    pois: comProgressoDosPois(db, campanhaId, poisDoMapa),
    passagens: passagensDoMapa,
    portas: portasDoMapa,
    itensNoChao: itensNoChaoDoMapa,
    pistas: pistasDoMapa,
  };
}

/** A passagem como a mesa usa: a chegada vale só com as duas coordenadas. */
function passagemDaLinha(linha: typeof mapPortals.$inferSelect): PassagemNaMesa {
  return {
    id: linha.id,
    destinoMapaId: linha.destinoMapId,
    rotulo: linha.rotulo,
    icone: linha.icone,
    x: linha.x,
    y: linha.y,
    area: linha.area,
    chegada:
      linha.destinoX !== null && linha.destinoY !== null
        ? { x: linha.destinoX, y: linha.destinoY }
        : null,
    trazerGrupo: linha.trazerGrupo,
    oculto: linha.oculto,
    acesso: linha.acesso,
    tranca: linha.tranca,
    estadoTranca: linha.tranca ? linha.estadoTranca : null,
  };
}

/** A linha de `map_portals` de uma passagem do mapa. */
function linhaDaPassagem(mapaId: string, p: PassagemNaMesa) {
  return {
    mapId: mapaId,
    destinoMapId: p.destinoMapaId,
    rotulo: p.rotulo,
    icone: p.icone,
    x: p.x,
    y: p.y,
    area: p.area,
    destinoX: p.chegada?.x ?? null,
    destinoY: p.chegada?.y ?? null,
    trazerGrupo: p.trazerGrupo,
    oculto: p.oculto,
    acesso: p.acesso,
    tranca: p.tranca,
    estadoTranca: p.estadoTranca,
  };
}

function portaDaLinha(linha: typeof mapDoors.$inferSelect): PortaNaMesa {
  return {
    id: linha.id,
    rotulo: linha.rotulo,
    x: linha.x,
    y: linha.y,
    aberta: linha.aberta,
    oculto: linha.oculto,
    acesso: linha.acesso,
    salaId: linha.salaId,
    breuIds: linha.breuIds,
    tranca: linha.tranca,
    estadoTranca: linha.tranca ? linha.estadoTranca : null,
  };
}

function linhaDaPorta(mapaId: string, d: PortaNaMesa) {
  return {
    mapId: mapaId,
    rotulo: d.rotulo,
    x: d.x,
    y: d.y,
    aberta: d.aberta,
    oculto: d.oculto,
    acesso: d.acesso,
    salaId: d.salaId,
    breuIds: d.breuIds,
    tranca: d.tranca,
    estadoTranca: d.estadoTranca,
  };
}

/**
 * Grava uma passagem num mapa que não está na mesa (a volta criada junto com a de ida). Só se o
 * mapa for deste caso.
 */
export function gravarPassagemEm(
  db: Banco,
  campanhaId: string,
  mapaId: string,
  passagem: PassagemNaMesa,
): boolean {
  const doCaso = db
    .select({ id: maps.id })
    .from(maps)
    .where(and(eq(maps.id, mapaId), eq(maps.campaignId, campanhaId)))
    .get();
  if (!doCaso) return false;
  db.insert(mapPortals)
    .values({ id: passagem.id, ...linhaDaPassagem(mapaId, passagem) })
    .run();
  return true;
}

/**
 * Junta aos pontos de interesse o que o grupo já fez neles no caso: as informações descobertas
 * (`poi_discoveries`) e o estado do desafio de acesso (`poi_challenges`). Vale ao carregar a mesa
 * e ao voltar para um mapa (`map.activate`), para o progresso não se perder na troca.
 */
function comProgressoDosPois(db: Banco, campanhaId: string, lista: PoiNaMesa[]): PoiNaMesa[] {
  if (lista.length === 0) return lista;
  const ids = lista.map((p) => p.id);
  const descobertas = db
    .select({ poiId: poiDiscoveries.poiId, infoId: poiDiscoveries.infoId })
    .from(poiDiscoveries)
    .where(and(eq(poiDiscoveries.campaignId, campanhaId), inArray(poiDiscoveries.poiId, ids)))
    .all();
  const desafiosSalvos = db
    .select({ poiId: poiChallenges.poiId, estado: poiChallenges.estado })
    .from(poiChallenges)
    .where(and(eq(poiChallenges.campaignId, campanhaId), inArray(poiChallenges.poiId, ids)))
    .all();
  const infosPorPoi = new Map<string, Set<string>>();
  for (const d of descobertas) {
    const conjunto = infosPorPoi.get(d.poiId) ?? new Set<string>();
    conjunto.add(d.infoId);
    infosPorPoi.set(d.poiId, conjunto);
  }
  const desafioPorPoi = new Map(desafiosSalvos.map((d) => [d.poiId, d.estado]));
  return lista.map((p) => {
    const reveladas = infosPorPoi.get(p.id);
    const estadoDesafio = desafioPorPoi.get(p.id);
    return {
      ...p,
      ...(reveladas && {
        informacoes: p.informacoes.map((info) =>
          reveladas.has(info.id) ? { ...info, descoberta: true } : info,
        ),
      }),
      ...(estadoDesafio !== undefined && { estadoDesafio }),
    };
  });
}

/** Tira do estado salvo o que é do mapa (um salvamento antigo podia trazer tokens soltos). */
function semOMapa(
  salvo: Partial<Omit<EstadoDaMesa, 'outrasCenas'> & { outrasCenas: unknown }>,
): Partial<Omit<RestoDaMesa, 'outrasCenas'>> {
  const resto = { ...salvo };
  delete resto.mapa;
  delete resto.tokens;
  delete resto.props;
  delete resto.breu;
  delete resto.nevoaAreas;
  delete resto.salas;
  delete resto.pois;
  delete resto.passagens;
  delete resto.portas;
  delete resto.itensNoChao;
  delete resto.pistas;
  delete resto.pistasDoCaso;
  delete resto.comAlguem;
  // As outras cenas (grupo dividido) voltam com o conteúdo do mapa, em `lerEstadoSalvo`.
  delete resto.outrasCenas;
  // Um molde de forma que saiu do app (a linha, que o livro não traz) não volta para o mapa.
  if (resto.moldes) {
    resto.moldes = resto.moldes.filter((m) => esquemaMoldeDeArea.safeParse(m.molde).success);
  }
  return resto;
}

/** O que vai para `table_states`: campo a campo, para um campo novo no estado não ficar de fora. */
function restoDe(estado: EstadoDaMesa): RestoDaMesa {
  const {
    nevoa,
    combate = null,
    trilha,
    guia,
    escudo,
    pedidoDeTeste = null,
    cena,
    pedidosDePassagem,
    moldes,
    poisExaminados,
    grupoDividido,
    cenaDe,
    outrasCenas,
  } = estado;
  // A cena (RF-34) só vai quando existe: mesas sem Recapitular nem Compartilhar ficam como antes.
  return {
    nevoa,
    combate,
    trilha,
    guia,
    escudo,
    pedidoDeTeste,
    ...(cena && { cena }),
    ...(pedidosDePassagem && pedidosDePassagem.length > 0 && { pedidosDePassagem }),
    // Os moldes de área (issue 238) só vão quando há algum.
    ...(moldes && moldes.length > 0 && { moldes }),
    // Investigação generosa: os pontos que já tiveram o examinar grátis no caso.
    ...(poisExaminados && poisExaminados.length > 0 && { poisExaminados }),
    // Grupo dividido (#233): onde cada um está e o que as outras cenas têm além do mapa.
    ...(grupoDividido && {
      grupoDividido,
      cenaDe: cenaDe ?? {},
      outrasCenas: Object.fromEntries(
        Object.entries(outrasCenas ?? {}).map(([id, c]) => [id, restoDaCena(c)]),
      ),
    }),
  };
}

function restoDaCena(cena: CenaAberta): RestoDaCena {
  const { combate, cena: acoes, pedidosDePassagem, moldes, itensQueFeriramNaCena } = cena;
  return {
    ...(combate && { combate }),
    ...(acoes && { cena: acoes }),
    ...(pedidosDePassagem && pedidosDePassagem.length > 0 && { pedidosDePassagem }),
    ...(moldes && moldes.length > 0 && { moldes }),
    ...(itensQueFeriramNaCena && itensQueFeriramNaCena.length > 0 && { itensQueFeriramNaCena }),
  };
}

/** A cena como sai do banco, pronta para ficar aberta (a névoa geral, se ela não tem uma, segue). */
export function cenaDoConteudo(conteudo: ConteudoDoMapa, nevoa: number): CenaAberta {
  return {
    mapa: conteudo.mapa,
    tokens: conteudo.tokens,
    props: conteudo.props,
    breu: conteudo.breu,
    nevoa: conteudo.nevoa ?? nevoa,
    nevoaAreas: conteudo.nevoaAreas,
    salas: conteudo.salas,
    pois: conteudo.pois,
    passagens: conteudo.passagens,
    portas: conteudo.portas,
    itensNoChao: conteudo.itensNoChao,
    pistas: conteudo.pistas,
  };
}

/**
 * Com o grupo dividido, as outras cenas abertas: o conteúdo do mapa mais o resto guardado. Cena que
 * sumiu do caso fica de fora (quem estava nela volta para a principal).
 */
function lerOutrasCenas(
  db: Banco,
  campanhaId: string,
  restos: Record<string, RestoDaCena>,
  nevoa: number,
): Record<string, CenaAberta> {
  const outras: Record<string, CenaAberta> = {};
  for (const [mapaId, resto] of Object.entries(restos)) {
    const conteudo = lerMapa(db, campanhaId, mapaId);
    if (conteudo) outras[mapaId] = { ...cenaDoConteudo(conteudo, nevoa), ...resto };
  }
  return outras;
}

/**
 * A pista é do caso: pelo mapa onde está ou, na pista do caso (sem mapa), pela coluna dela. As
 * consultas juntam `maps` com LEFT JOIN, porque a pista do caso não tem mapa.
 */
const pistaDoCaso = (campanhaId: string) =>
  or(eq(maps.campaignId, campanhaId), eq(clues.campaignId, campanhaId));

/** As pistas do caso, fora dos mapas, na ordem em que foram criadas. */
export function lerPistasDoCaso(db: Banco, campanhaId: string): PistaDoCaso[] {
  return db
    .select({
      id: clues.id,
      titulo: clues.titulo,
      texto: clues.texto,
      imagem: clues.imagem,
      notaMestre: clues.notaMestre,
    })
    .from(clues)
    .where(and(eq(clues.campaignId, campanhaId), isNull(clues.mapId)))
    .orderBy(sql`"clues"."rowid"`)
    .all();
}

/** Quem guarda cada pista no caso (`clue_holders`), já com título, texto e imagem para sobreviver à troca de mapa. */
export function lerPosseDasPistas(db: Banco, campanhaId: string): PistaComAlguem[] {
  return db
    .select({
      pistaId: clueHolders.clueId,
      personagemId: clueHolders.characterId,
      apresentada: clueHolders.apresentada,
      em: clueHolders.em,
      titulo: clues.titulo,
      texto: clues.texto,
      imagem: clues.imagem,
    })
    .from(clueHolders)
    .innerJoin(clues, eq(clues.id, clueHolders.clueId))
    .leftJoin(maps, eq(maps.id, clues.mapId))
    .where(pistaDoCaso(campanhaId))
    .orderBy(sql`"clue_holders"."rowid"`)
    .all();
}

export function lerEstadoSalvo(db: Banco, campanhaId: string): EstadoSalvo | null {
  const resto = db.select().from(tableStates).where(eq(tableStates.campaignId, campanhaId)).get();
  const ativo = db
    .select({ id: maps.id })
    .from(maps)
    .where(and(eq(maps.campaignId, campanhaId), eq(maps.ativo, true)))
    .get();
  if (!resto && !ativo) return null;
  const conteudo = ativo ? lerMapa(db, campanhaId, ativo.id) : null;
  // Grupo dividido (#233): a principal é a ativa; as outras vêm dos mapas delas.
  const dividido = resto?.estado.grupoDividido === true && conteudo !== null;
  const nevoa = resto?.estado.nevoa ?? 0;
  return {
    campanhaId,
    estado: {
      ...estadoVazioDaMesa(),
      ...(resto && semOMapa(resto.estado)),
      ...(dividido
        ? {
            cenaPrincipal: conteudo.mapa.id,
            outrasCenas: lerOutrasCenas(db, campanhaId, resto.estado.outrasCenas ?? {}, nevoa),
          }
        : resto?.estado.grupoDividido === true && { grupoDividido: false }),
      mapa: conteudo?.mapa ?? null,
      tokens: conteudo?.tokens ?? [],
      props: conteudo?.props ?? [],
      breu: conteudo?.breu ?? [],
      nevoaAreas: conteudo?.nevoaAreas ?? [],
      salas: conteudo?.salas ?? [],
      pois: conteudo?.pois ?? [],
      passagens: conteudo?.passagens ?? [],
      portas: conteudo?.portas ?? [],
      itensNoChao: conteudo?.itensNoChao ?? [],
      pistas: conteudo?.pistas ?? [],
      pistasDoCaso: lerPistasDoCaso(db, campanhaId),
      comAlguem: lerPosseDasPistas(db, campanhaId),
    },
    seq: resto?.seq ?? 0,
  };
}

/** O estado salvo de cada mesa de caso em curso: o que o servidor carrega ao subir. */
export function lerEstadosSalvos(db: Banco): EstadoSalvo[] {
  const comResto = db
    .select({ id: tableStates.campaignId })
    .from(tableStates)
    .innerJoin(campaigns, eq(campaigns.id, tableStates.campaignId))
    .where(isNull(campaigns.encerradoEm))
    .all();
  const comMapa = db
    .select({ id: maps.campaignId })
    .from(maps)
    .innerJoin(campaigns, eq(campaigns.id, maps.campaignId))
    .where(and(eq(maps.ativo, true), isNull(campaigns.encerradoEm)))
    .all();
  const ids = [...new Set([...comResto, ...comMapa].map((l) => l.id))];
  return ids.flatMap((id) => lerEstadoSalvo(db, id) ?? []);
}

/** Grava o breu, a névoa (geral e por área), a grade, os tokens e os props do mapa (sem mexer em qual está ativo). */
function escreverMapa(tx: Transacao, estado: EstadoDaMesa) {
  const { mapa } = estado;
  if (!mapa) return;
  tx.update(maps)
    // A névoa geral vai junto: é a que a cena terá ao voltar à mesa (#229).
    .set({
      grade: mapa.grade,
      breu: estado.breu,
      nevoaAreas: estado.nevoaAreas,
      nevoa: estado.nevoa,
    })
    .where(eq(maps.id, mapa.id))
    .run();

  tx.delete(tokens).where(eq(tokens.mapId, mapa.id)).run();
  if (estado.tokens.length > 0) {
    // Personagem apagado no meio da sessão: o token fica, como NPC (como o `set null` do banco).
    const ids = estado.tokens.flatMap((t) => (t.personagemId ? [t.personagemId] : []));
    const existentes = new Set(
      ids.length === 0
        ? []
        : tx
            .select({ id: characters.id })
            .from(characters)
            .where(inArray(characters.id, ids))
            .all()
            .map((c) => c.id),
    );
    tx.insert(tokens)
      .values(
        estado.tokens.map((t) => ({
          id: t.id,
          mapId: mapa.id,
          characterId: t.personagemId && existentes.has(t.personagemId) ? t.personagemId : null,
          nome: t.nome,
          imagem: t.imagem,
          x: t.x,
          y: t.y,
          tamanho: t.tamanho,
          oculto: t.oculto,
        })),
      )
      .run();
  }

  tx.delete(props).where(eq(props.mapId, mapa.id)).run();
  if (estado.props.length > 0) {
    tx.insert(props)
      .values(estado.props.map((p) => ({ ...p, mapId: mapa.id })))
      .run();
  }

  // Salas e pontos de interesse são atualizados no lugar, como as pistas: apagar e inserir de novo
  // levaria junto, pelo `ON DELETE CASCADE`, as descobertas e o estado dos desafios de cada ponto.
  const idsDePois = estado.pois.map((p) => p.id);
  tx.delete(pois)
    .where(and(eq(pois.mapId, mapa.id), notInArray(pois.id, idsDePois)))
    .run();
  const idsDeSalas = estado.salas.map((s) => s.id);
  tx.delete(rooms)
    .where(and(eq(rooms.mapId, mapa.id), notInArray(rooms.id, idsDeSalas)))
    .run();
  for (const s of estado.salas) {
    const sala = { mapId: mapa.id, nome: s.nome, area: s.area, notasMestre: s.notasMestre };
    tx.insert(rooms)
      .values({ id: s.id, ...sala })
      .onConflictDoUpdate({ target: rooms.id, set: sala })
      .run();
  }
  const salasDoMapa = new Set(idsDeSalas);
  for (const p of estado.pois) {
    const poi = {
      mapId: mapa.id,
      roomId: p.salaId && salasDoMapa.has(p.salaId) ? p.salaId : null,
      numero: p.numero,
      nome: p.nome,
      descricao: p.descricao,
      x: p.x,
      y: p.y,
      pericias: p.pericias,
      informacoes: p.informacoes,
      desafio: p.desafio,
      contextoMestre: p.contextoMestre,
      destinoMapId: p.destinoMapaId ?? null,
      oculto: p.oculto ?? false,
      tokenId: p.tokenId ?? null,
    };
    tx.insert(pois)
      .values({ id: p.id, ...poi })
      .onConflictDoUpdate({ target: pois.id, set: poi })
      .run();
  }

  // Passagens: no lugar, como os pontos. A que leva a uma cena apagada enquanto esta estava na
  // mesa não volta ao banco (a cena de destino não existe mais).
  tx.delete(mapPortals)
    .where(
      and(
        eq(mapPortals.mapId, mapa.id),
        notInArray(
          mapPortals.id,
          estado.passagens.map((p) => p.id),
        ),
      ),
    )
    .run();
  const destinos = estado.passagens.map((p) => p.destinoMapaId);
  const cenasQueExistem = new Set(
    destinos.length === 0
      ? []
      : tx
          .select({ id: maps.id })
          .from(maps)
          .where(inArray(maps.id, destinos))
          .all()
          .map((m) => m.id),
  );
  for (const p of estado.passagens) {
    if (!cenasQueExistem.has(p.destinoMapaId)) continue;
    const linha = linhaDaPassagem(mapa.id, p);
    tx.insert(mapPortals)
      .values({ id: p.id, ...linha })
      .onConflictDoUpdate({ target: mapPortals.id, set: linha })
      .run();
  }

  const portasAtuais = estado.portas ?? [];
  tx.delete(mapDoors)
    .where(
      and(
        eq(mapDoors.mapId, mapa.id),
        notInArray(
          mapDoors.id,
          portasAtuais.map((d) => d.id),
        ),
      ),
    )
    .run();
  for (const d of portasAtuais) {
    const portaValida: PortaNaMesa = {
      ...d,
      salaId: d.salaId && salasDoMapa.has(d.salaId) ? d.salaId : null,
    };
    const linha = linhaDaPorta(mapa.id, portaValida);
    tx.insert(mapDoors)
      .values({ id: d.id, ...linha })
      .onConflictDoUpdate({ target: mapDoors.id, set: linha })
      .run();
  }

  const itensAtuais = estado.itensNoChao ?? [];
  if (itensAtuais.length === 0) {
    tx.delete(mapDroppedItems).where(eq(mapDroppedItems.mapId, mapa.id)).run();
  } else {
    tx.delete(mapDroppedItems)
      .where(
        and(
          eq(mapDroppedItems.mapId, mapa.id),
          notInArray(
            mapDroppedItems.id,
            itensAtuais.map((i) => i.id),
          ),
        ),
      )
      .run();
    for (const i of itensAtuais) {
      const linha = {
        mapId: mapa.id,
        x: i.x,
        y: i.y,
        item: i.item,
        largadoPorNome: i.largadoPorNome,
        em: i.em,
      };
      tx.insert(mapDroppedItems)
        .values({ id: i.id, ...linha })
        .onConflictDoUpdate({ target: mapDroppedItems.id, set: linha })
        .run();
    }
  }

  // Atualiza `clues` sem apagar as que continuam existindo: assim `ON DELETE CASCADE` só roda
  // para pistas realmente excluídas e não apaga `clue_holders` por acidente.
  if (estado.pistas.length === 0) {
    tx.delete(clues).where(eq(clues.mapId, mapa.id)).run();
  } else {
    const idsDePistas = estado.pistas.map((p) => p.id);
    tx.delete(clues)
      .where(and(eq(clues.mapId, mapa.id), notInArray(clues.id, idsDePistas)))
      .run();
    for (const p of estado.pistas) {
      tx.insert(clues)
        .values({
          id: p.id,
          mapId: mapa.id,
          titulo: p.titulo,
          texto: p.texto,
          imagem: p.imagem ?? null,
          tamanho: p.tamanho ?? 1,
          notaMestre: p.notaMestre,
          x: p.x,
          y: p.y,
          visivel: p.visivel,
          manterVisivel: p.manterVisivel ?? false,
          descoberta: p.descoberta,
        })
        .onConflictDoUpdate({
          target: clues.id,
          set: {
            mapId: mapa.id,
            titulo: p.titulo,
            texto: p.texto,
            imagem: p.imagem ?? null,
            tamanho: p.tamanho ?? 1,
            notaMestre: p.notaMestre,
            x: p.x,
            y: p.y,
            visivel: p.visivel,
            manterVisivel: p.manterVisivel ?? false,
            descoberta: p.descoberta,
          },
        })
        .run();
    }
  }
}

function escreverPosseDasPistas(
  tx: Transacao,
  campanhaId: string,
  comAlguem: readonly PistaComAlguem[],
) {
  const pistasDoCaso = new Set(
    tx
      .select({ id: clues.id })
      .from(clues)
      .leftJoin(maps, eq(maps.id, clues.mapId))
      .where(pistaDoCaso(campanhaId))
      .all()
      .map((c) => c.id),
  );
  if (pistasDoCaso.size === 0) return;
  const todasIds = [...pistasDoCaso];
  tx.delete(clueHolders).where(inArray(clueHolders.clueId, todasIds)).run();
  if (comAlguem.length === 0) return;
  const charIds = [...new Set(comAlguem.map((c) => c.personagemId))];
  const personagensExistentes = new Set(
    tx
      .select({ id: characters.id })
      .from(characters)
      .where(inArray(characters.id, charIds))
      .all()
      .map((c) => c.id),
  );
  const validas = comAlguem.filter(
    (c) => pistasDoCaso.has(c.pistaId) && personagensExistentes.has(c.personagemId),
  );
  if (validas.length > 0) {
    tx.insert(clueHolders)
      .values(
        validas.map((c) => ({
          clueId: c.pistaId,
          characterId: c.personagemId,
          apresentada: c.apresentada,
          em: c.em,
        })),
      )
      .run();
  }
}

/** O que o grupo já descobriu e o estado dos desafios de cada ponto de interesse do mapa. */
function escreverProgressoDosPois(
  tx: Transacao,
  campanhaId: string,
  lista: readonly PoiNaMesa[],
  agora: Date,
) {
  for (const p of lista) {
    for (const info of p.informacoes) {
      if (!info.descoberta) continue;
      tx.insert(poiDiscoveries)
        .values({ campaignId: campanhaId, poiId: p.id, infoId: info.id, em: agora })
        .onConflictDoNothing()
        .run();
    }
    if (p.estadoDesafio) {
      tx.insert(poiChallenges)
        .values({
          campaignId: campanhaId,
          poiId: p.id,
          estado: p.estadoDesafio,
          atualizadoEm: agora,
        })
        .onConflictDoUpdate({
          target: [poiChallenges.campaignId, poiChallenges.poiId],
          set: { estado: p.estadoDesafio, atualizadoEm: agora },
        })
        .run();
    } else {
      tx.delete(poiChallenges)
        .where(and(eq(poiChallenges.campaignId, campanhaId), eq(poiChallenges.poiId, p.id)))
        .run();
    }
  }
}

/**
 * Grava as pistas do caso (sem mapa). Vem antes do mapa: a pista que saiu do mapa para o caso já
 * está sem mapa quando o mapa apaga as que não tem mais (e não leva junto quem a guarda).
 */
function escreverPistasDoCaso(tx: Transacao, campanhaId: string, pistas: readonly PistaDoCaso[]) {
  for (const p of pistas) {
    const linha = {
      mapId: null,
      campaignId: campanhaId,
      titulo: p.titulo,
      texto: p.texto,
      imagem: p.imagem ?? null,
      notaMestre: p.notaMestre,
      // Fora do mapa, a posição e a visibilidade não valem nada: ficam no padrão.
      x: 0,
      y: 0,
      visivel: false,
      manterVisivel: false,
      descoberta: false,
    };
    tx.insert(clues)
      .values({ id: p.id, ...linha })
      .onConflictDoUpdate({ target: clues.id, set: linha })
      .run();
  }
}

/**
 * Apaga as pistas do caso que saíram dele. Vem depois dos mapas: a que foi do caso para um mapa
 * já tem o mapa dela e não entra aqui.
 */
function apagarPistasDoCasoQueSairam(
  tx: Transacao,
  campanhaId: string,
  pistas: readonly PistaDoCaso[],
) {
  const doCaso = and(eq(clues.campaignId, campanhaId), isNull(clues.mapId));
  tx.delete(clues)
    .where(
      pistas.length === 0
        ? doCaso
        : and(
            doCaso,
            notInArray(
              clues.id,
              pistas.map((p) => p.id),
            ),
          ),
    )
    .run();
}

/** Grava o mapa de saída antes de uma troca de mapa: o novo vai ser lido do banco. */
export function gravarMapa(db: Banco, estado: EstadoDaMesa, agora = new Date()) {
  db.transaction((tx) => {
    const linha = estado.mapa
      ? tx
          .select({ campaignId: maps.campaignId })
          .from(maps)
          .where(eq(maps.id, estado.mapa.id))
          .get()
      : undefined;
    if (linha) escreverPistasDoCaso(tx, linha.campaignId, estado.pistasDoCaso ?? []);
    escreverMapa(tx, estado);
    if (linha) {
      apagarPistasDoCasoQueSairam(tx, linha.campaignId, estado.pistasDoCaso ?? []);
      escreverPosseDasPistas(tx, linha.campaignId, estado.comAlguem);
      escreverProgressoDosPois(tx, linha.campaignId, estado.pois, agora);
    }
  });
}

/** Grava a mesa inteira: o mapa ativo (e qual é ele) e o resto do estado. */
export function gravarEstado(
  db: Banco,
  campanhaId: string,
  estado: EstadoDaMesa,
  seq: number,
  agora = new Date(),
) {
  const resto = restoDe(estado);
  db.transaction((tx) => {
    escreverPistasDoCaso(tx, campanhaId, estado.pistasDoCaso ?? []);
    escreverMapa(tx, estado);
    // Desliga os outros antes de ligar este: nunca há dois ativos (índice único no banco).
    const outros = estado.mapa
      ? and(eq(maps.campaignId, campanhaId), eq(maps.ativo, true), ne(maps.id, estado.mapa.id))
      : and(eq(maps.campaignId, campanhaId), eq(maps.ativo, true));
    tx.update(maps).set({ ativo: false }).where(outros).run();
    if (estado.mapa) tx.update(maps).set({ ativo: true }).where(eq(maps.id, estado.mapa.id)).run();

    tx.insert(tableStates)
      .values({ campaignId: campanhaId, estado: resto, seq, atualizadoEm: agora })
      .onConflictDoUpdate({
        target: tableStates.campaignId,
        set: { estado: resto, seq, atualizadoEm: agora },
      })
      .run();

    escreverProgressoDosPois(tx, campanhaId, estado.pois, agora);

    // As outras cenas abertas (grupo dividido): o conteúdo vai para as tabelas de cada mapa.
    for (const cena of Object.values(estado.outrasCenas ?? {})) {
      escreverMapa(tx, comCenaEmCima(estado, cena));
      escreverProgressoDosPois(tx, campanhaId, cena.pois, agora);
    }

    // Depois de todos os mapas: só então se sabe que pista saiu do caso de vez.
    apagarPistasDoCasoQueSairam(tx, campanhaId, estado.pistasDoCaso ?? []);
    escreverPosseDasPistas(tx, campanhaId, estado.comAlguem);
  });
}

export function registrarEventos(db: Banco, campanhaId: string, eventos: readonly EventoDaMesa[]) {
  if (eventos.length === 0) return;
  db.insert(sessionLog)
    .values(eventos.map((e) => ({ campaignId: campanhaId, seq: e.seq, tipo: e.type, dados: e })))
    .run();
}

/**
 * O maior número já gravado no registro. O registro é gravado na hora e o estado só um segundo
 * depois: depois de uma queda, a sequência continua daqui para não repetir número.
 */
export function ultimoSeqRegistrado(db: Banco, campanhaId: string): number {
  const linha = db
    .select({ seq: max(sessionLog.seq) })
    .from(sessionLog)
    .where(eq(sessionLog.campaignId, campanhaId))
    .get();
  return linha?.seq ?? 0;
}

/** Uma música enviada a este caso (RF-71): o nome e o arquivo; nula se não for dele. */
export function lerFaixa(
  db: Pick<Banco, 'select'>,
  campanhaId: string,
  faixaId: string,
): { nome: string; arquivo: string } | null {
  return (
    db
      .select({ nome: tracks.nome, arquivo: tracks.arquivo })
      .from(tracks)
      .where(and(eq(tracks.id, faixaId), eq(tracks.campaignId, campanhaId)))
      .get() ?? null
  );
}

/** O dono do personagem, se ele for deste caso: do caso, ou escolhido por alguém para jogar nele. */
export function donoDoPersonagemNoCaso(
  db: Banco,
  campanhaId: string,
  personagemId: string,
): { donoId: string } | null {
  const linha = db
    .selectDistinct({ donoId: characters.ownerId })
    .from(characters)
    .leftJoin(
      memberships,
      and(eq(memberships.characterId, characters.id), eq(memberships.campaignId, campanhaId)),
    )
    .where(
      and(
        eq(characters.id, personagemId),
        or(eq(characters.campaignId, campanhaId), eq(memberships.campaignId, campanhaId)),
      ),
    )
    .get();
  return linha ?? null;
}

/** Um personagem que o grupo usa no caso, com o que o token dele precisa. */
export interface PersonagemDoGrupo {
  personagemId: string;
  donoId: string;
  nome: string;
  /** O token do personagem (`<hash>.webp`), se ele tiver um. */
  imagem: string | null;
}

/** Os personagens que os jogadores escolheram para jogar neste caso, por nome. */
export function personagensDoGrupo(db: Banco, campanhaId: string): PersonagemDoGrupo[] {
  return db
    .select({
      personagemId: characters.id,
      donoId: characters.ownerId,
      nome: sql<string>`coalesce(json_extract(${characters.ficha}, '$.nome'), 'Sem nome')`,
      imagem: characters.tokenImg,
    })
    .from(memberships)
    .innerJoin(characters, eq(characters.id, memberships.characterId))
    .where(and(eq(memberships.campaignId, campanhaId), eq(memberships.papel, 'jogador')))
    .orderBy(sql`json_extract(${characters.ficha}, '$.nome')`)
    .all();
}

export const LIMITE_DO_REGISTRO_DA_SESSAO = 500;

/** Os últimos eventos gravados em `session_log`, em ordem crescente de `seq`. */
export function lerRegistroDaSessao(
  db: Banco,
  campanhaId: string,
  limite = LIMITE_DO_REGISTRO_DA_SESSAO,
): EventoDaMesa[] {
  return db
    .select({ dados: sessionLog.dados })
    .from(sessionLog)
    .where(eq(sessionLog.campaignId, campanhaId))
    .orderBy(desc(sessionLog.seq))
    .limit(limite)
    .all()
    .reverse()
    .map((l) => l.dados);
}

const PERFIS_VALIDOS: ReadonlySet<string> = new Set(PERFIS_OP2);

/** Personagens ligados ao caso (em uso ou criados nele), para identificar autores e avatares. */
export function personagensNaMesa(db: Banco, campanhaId: string): PersonagemNaMesa[] {
  return db
    .selectDistinct({
      id: characters.id,
      donoId: characters.ownerId,
      nome: sql<string>`coalesce(json_extract(${characters.ficha}, '$.nome'), 'Sem nome')`,
      perfilBruto: sql<string | null>`json_extract(${characters.ficha}, '$.perfil')`,
    })
    .from(characters)
    .leftJoin(
      memberships,
      and(eq(memberships.characterId, characters.id), eq(memberships.campaignId, campanhaId)),
    )
    .where(or(eq(characters.campaignId, campanhaId), eq(memberships.campaignId, campanhaId)))
    .orderBy(sql`json_extract(${characters.ficha}, '$.nome')`)
    .all()
    .map(({ perfilBruto, ...resto }) => ({
      ...resto,
      perfil: perfilBruto && PERFIS_VALIDOS.has(perfilBruto) ? (perfilBruto as PerfilOp2) : null,
    }));
}

/** O grupo do caso com PV e PD reais de cada ficha, para o Escudo do mestre (RF-61). */
export function grupoNoEscudo(db: Banco, campanhaId: string): PersonagemNoEscudo[] {
  const personagens = personagensNaMesa(db, campanhaId);
  if (personagens.length === 0) return [];
  const fichas = new Map(
    db
      .select({ id: characters.id, ficha: characters.ficha })
      .from(characters)
      .where(
        inArray(
          characters.id,
          personagens.map((p) => p.id),
        ),
      )
      .all()
      .map((l) => [l.id, migrarFicha(l.ficha)]),
  );
  return personagens.flatMap((p) => {
    const ficha = fichas.get(p.id);
    if (!ficha) return [];
    return [{ ...p, pv: ficha.pv, pvMax: ficha.pvMax, pd: ficha.pd, pdMax: ficha.pdMax }];
  });
}

export interface FichaNoCaso {
  personagemId: string;
  donoId: string;
  /** O caso salvo no próprio personagem (pode ser nulo se veio da lista do dono). */
  campanhaDoPersonagem: string | null;
  ficha: unknown;
  dadosFisicos: boolean;
}

/** O personagem e as regras do caso para rodar um teste pela mesa; nulo se não for deste caso. */
export function lerFichaNoCaso(
  db: Banco,
  campanhaId: string,
  personagemId: string,
): FichaNoCaso | null {
  const caso = db
    .select({ dadosFisicos: campaigns.dadosFisicos })
    .from(campaigns)
    .where(eq(campaigns.id, campanhaId))
    .get();
  if (!caso) return null;
  const linha = db
    .selectDistinct({
      personagemId: characters.id,
      donoId: characters.ownerId,
      campanhaDoPersonagem: characters.campaignId,
      ficha: characters.ficha,
    })
    .from(characters)
    .leftJoin(
      memberships,
      and(eq(memberships.characterId, characters.id), eq(memberships.campaignId, campanhaId)),
    )
    .where(
      and(
        eq(characters.id, personagemId),
        or(eq(characters.campaignId, campanhaId), eq(memberships.campaignId, campanhaId)),
      ),
    )
    .get();
  if (!linha) return null;
  return { ...linha, ...caso };
}

export interface EntradaDeTesteDaMesa {
  personagemId: string;
  autorId: string;
  origem: OrigemDoTeste;
  periciaId: PericiaOp2;
  /** Outro atributo que o da perícia (o teste do ritual: Emoção + Ocultismo). */
  atributo?: AtributoOp2;
  teste: TesteDaFicha;
}

/** Grava a ficha atualizada e o histórico em `test_log` numa transação só, devolvendo o registro. */
export function gravarTesteDaMesa(
  db: Banco,
  campanhaId: string,
  entrada: EntradaDeTesteDaMesa,
): RegistroDeTeste {
  const fichaNova: FichaOp2 = esquemaFichaOp2.parse(entrada.teste.ficha);
  const autorLinha = db
    .select({ id: users.id, nome: users.nome })
    .from(users)
    .where(eq(users.id, entrada.autorId))
    .get();
  const registro = {
    periciaId: entrada.periciaId,
    atributo: entrada.atributo ?? atributoDaPericia(entrada.periciaId),
    resultado: entrada.teste.resultado,
    falhaCritica: entrada.teste.falhaCritica,
    efeitos: entrada.teste.efeitos,
  };
  const gravado = db.transaction((tx) => {
    tx.update(characters)
      .set({ ficha: fichaNova, atualizadoEm: new Date() })
      .where(eq(characters.id, entrada.personagemId))
      .run();
    return tx
      .insert(testLog)
      .values({
        characterId: entrada.personagemId,
        campaignId: campanhaId,
        userId: autorLinha ? autorLinha.id : null,
        origem: entrada.origem,
        registro,
      })
      .returning({ id: testLog.id, criadoEm: testLog.criadoEm })
      .get();
  });
  return {
    id: gravado.id,
    personagemId: entrada.personagemId,
    personagemNome: fichaNova.nome,
    campanhaId,
    autor: autorLinha ? { id: autorLinha.id, nome: autorLinha.nome } : null,
    origem: entrada.origem,
    ...registro,
    em: gravado.criadoEm.toISOString(),
  };
}

/**
 * Desconta ou soma PV/PD direto na ficha do personagem (ex.: Examinar −1 PD, Arrombar −1 PV,
 * descanso +2 PD). Fica entre 0 e o máximo da ficha: acima dele, a ficha gravada deixaria de passar
 * no schema e não abriria mais.
 */
export function ajustarRecursoDaFicha(
  db: Banco,
  personagemId: string,
  campo: 'pv' | 'pd',
  delta: number,
) {
  const linha = db
    .select({ ficha: characters.ficha })
    .from(characters)
    .where(eq(characters.id, personagemId))
    .get();
  if (!linha) return;
  const ficha = migrarFicha(linha.ficha);
  // Quem morreu não perde nem recupera mais nada (descanso, examinar, rituais).
  if (ficha.morto) return;
  const atual = ficha[campo];
  const maximo = campo === 'pv' ? ficha.pvMax : ficha.pdMax;
  const proximo = Math.min(maximo, Math.max(0, atual + delta));
  if (proximo === atual) return;
  const fichaNova: FichaOp2 = { ...ficha, [campo]: proximo };
  db.update(characters)
    .set({ ficha: fichaNova, atualizadoEm: new Date() })
    .where(eq(characters.id, personagemId))
    .run();
}

/**
 * Muda a ficha do personagem com `mudar` (itens na mesa: equipar, gastar e recarregar cargas,
 * curar fora do combate). A ficha nova passa pelo schema antes de gravar: se não passar, nada muda.
 */
export function mudarFichaDoPersonagem(
  db: Banco,
  personagemId: string,
  mudar: (ficha: FichaOp2) => FichaOp2,
) {
  const linha = db
    .select({ ficha: characters.ficha })
    .from(characters)
    .where(eq(characters.id, personagemId))
    .get();
  if (!linha) return;
  const fichaNova = esquemaFichaOp2.parse(mudar(migrarFicha(linha.ficha)));
  db.update(characters)
    .set({ ficha: fichaNova, atualizadoEm: new Date() })
    .where(eq(characters.id, personagemId))
    .run();
}

export type ResultadoTransferenciaItem =
  | { ok: true; item: ItemDaFicha; origem: FichaOp2; destino: FichaOp2 }
  | { ok: false; motivo: string };

/**
 * Move um item da ficha de origem para a ficha de destino numa única transação (issue 242).
 * Preserva cargas, ações, descrição e demais dados; entra desequipado e desligado na mochila
 * do destinatário, e gera novo id apenas se houver colisão.
 */
export function transferirItemEntrePersonagens(
  db: Banco,
  origemId: string,
  destinoId: string,
  itemId: string,
): ResultadoTransferenciaItem {
  return db.transaction((tx) => {
    const linhaOrigem = tx
      .select({ ficha: characters.ficha })
      .from(characters)
      .where(eq(characters.id, origemId))
      .get();
    const linhaDestino = tx
      .select({ ficha: characters.ficha })
      .from(characters)
      .where(eq(characters.id, destinoId))
      .get();
    if (!linhaOrigem || !linhaDestino) {
      return { ok: false, motivo: 'Esse personagem não está neste caso.' };
    }

    const origem = migrarFicha(linhaOrigem.ficha);
    const destino = migrarFicha(linhaDestino.ficha);
    const item = origem.itens.find((i) => i.id === itemId);
    if (!item) {
      return { ok: false, motivo: 'Esse item não está na ficha.' };
    }
    if (destino.itens.length >= 100) {
      return {
        ok: false,
        motivo: `O inventário de ${destino.nome} já atingiu o limite de 100 itens.`,
      };
    }

    const colidiu = destino.itens.some((i) => i.id === item.id);
    // Quem recebe segura o item, se tiver mão livre (Cap. 3); senão, vai para a mochila.
    const itemTransferido: ItemDaFicha = aoReceber(destino.itens, {
      ...item,
      ...(colidiu ? { id: novoId('itm') } : {}),
    });
    delete itemTransferido.ligado;

    const origemNova = esquemaFichaOp2.parse({
      ...origem,
      itens: origem.itens.filter((i) => i.id !== itemId),
    });
    const destinoNova = esquemaFichaOp2.parse({
      ...destino,
      itens: [...destino.itens, itemTransferido],
    });
    const agora = new Date();
    tx.update(characters)
      .set({ ficha: origemNova, atualizadoEm: agora })
      .where(eq(characters.id, origemId))
      .run();
    tx.update(characters)
      .set({ ficha: destinoNova, atualizadoEm: agora })
      .where(eq(characters.id, destinoId))
      .run();

    return { ok: true, item: itemTransferido, origem: origemNova, destino: destinoNova };
  });
}

export type ResultadoOperacaoItem =
  { ok: true; item: ItemDaFicha; ficha: FichaOp2 } | { ok: false; motivo: string };

/** Remove um item da ficha para largá-lo no chão do mapa (issue 242). */
export function largarItemDaFicha(
  db: Banco,
  personagemId: string,
  itemId: string,
): ResultadoOperacaoItem {
  return db.transaction((tx) => {
    const linha = tx
      .select({ ficha: characters.ficha })
      .from(characters)
      .where(eq(characters.id, personagemId))
      .get();
    if (!linha) return { ok: false, motivo: 'Esse personagem não está neste caso.' };
    const ficha = migrarFicha(linha.ficha);
    const item = ficha.itens.find((i) => i.id === itemId);
    if (!item) return { ok: false, motivo: 'Esse item não está na ficha.' };

    const itemLargado: ItemDaFicha = { ...item };
    delete itemLargado.equipado;
    delete itemLargado.ligado;

    const fichaNova = esquemaFichaOp2.parse({
      ...ficha,
      itens: ficha.itens.filter((i) => i.id !== itemId),
    });
    tx.update(characters)
      .set({ ficha: fichaNova, atualizadoEm: new Date() })
      .where(eq(characters.id, personagemId))
      .run();
    return { ok: true, item: itemLargado, ficha: fichaNova };
  });
}

/** Adiciona um item largado no chão à ficha do personagem (issue 242). */
export function pegarItemParaFicha(
  db: Banco,
  personagemId: string,
  item: ItemDaFicha,
): ResultadoOperacaoItem {
  return db.transaction((tx) => {
    const linha = tx
      .select({ ficha: characters.ficha })
      .from(characters)
      .where(eq(characters.id, personagemId))
      .get();
    if (!linha) return { ok: false, motivo: 'Esse personagem não está neste caso.' };
    const ficha = migrarFicha(linha.ficha);
    if (ficha.itens.length >= 100) {
      return {
        ok: false,
        motivo: `O inventário de ${ficha.nome} já atingiu o limite de 100 itens.`,
      };
    }

    const colidiu = ficha.itens.some((i) => i.id === item.id);
    // Quem pega do chão segura o item, se tiver mão livre (Cap. 3); senão, vai para a mochila.
    const itemRecebido: ItemDaFicha = aoReceber(ficha.itens, {
      ...item,
      ...(colidiu ? { id: novoId('itm') } : {}),
    });
    delete itemRecebido.ligado;

    const fichaNova = esquemaFichaOp2.parse({
      ...ficha,
      itens: [...ficha.itens, itemRecebido],
    });
    tx.update(characters)
      .set({ ficha: fichaNova, atualizadoEm: new Date() })
      .where(eq(characters.id, personagemId))
      .run();
    return { ok: true, item: itemRecebido, ficha: fichaNova };
  });
}

/** Marca uma habilidade de 1×/cena (ex.: Faro ao Examinar) como usada na ficha do personagem. */
export function marcarHabilidadeUsadaNaCena(db: Banco, personagemId: string, habilidadeId: string) {
  const linha = db
    .select({ ficha: characters.ficha })
    .from(characters)
    .where(eq(characters.id, personagemId))
    .get();
  if (!linha) return;
  const ficha = migrarFicha(linha.ficha);
  if (ficha.usadasNaCena.length >= 20) return;
  const fichaNova: FichaOp2 = {
    ...ficha,
    usadasNaCena: [...ficha.usadasNaCena, habilidadeId],
  };
  db.update(characters)
    .set({ ficha: fichaNova, atualizadoEm: new Date() })
    .where(eq(characters.id, personagemId))
    .run();
}

/** Por que a DT não foi definida: o teste não existe (ou é de outro caso), ou já tem veredito. */
export type FalhaDoJulgamento = 'nao-encontrado' | 'ja-julgado';

/**
 * O mestre define a DT de um teste rolado sem ela (veredito `pendente`): grava a DT e o veredito no
 * histórico (`test_log`) e no registro da sessão, e aplica a consequência na ficha
 * (`julgarTesteLivre`). Devolve o registro julgado. `campanhaId` limita ao caso de quem julga.
 */
export function julgarTeste(
  db: Banco,
  campanhaId: string,
  testeId: string,
  dt: number,
): RegistroDeTeste | FalhaDoJulgamento {
  return db.transaction((tx) => {
    const linha = tx
      .select({
        id: testLog.id,
        characterId: testLog.characterId,
        campaignId: testLog.campaignId,
        origem: testLog.origem,
        registro: testLog.registro,
        criadoEm: testLog.criadoEm,
        autorId: users.id,
        autorNome: users.nome,
        ficha: characters.ficha,
      })
      .from(testLog)
      .innerJoin(characters, eq(characters.id, testLog.characterId))
      .leftJoin(users, eq(users.id, testLog.userId))
      .where(and(eq(testLog.id, testeId), eq(testLog.campaignId, campanhaId)))
      .get();
    if (!linha) return 'nao-encontrado';
    const gravado = linha.registro as Pick<
      RegistroDeTeste,
      'periciaId' | 'atributo' | 'resultado' | 'falhaCritica' | 'efeitos'
    >;
    if (gravado.resultado.veredito !== 'pendente') return 'ja-julgado';

    const julgado = julgarTesteLivre(
      migrarFicha(linha.ficha),
      gravado.resultado,
      dt,
      gravado.atributo,
    );
    const { ficha, efeitos } = julgado;
    const registro = {
      ...gravado,
      resultado: julgado.resultado,
      efeitos: [...gravado.efeitos, ...efeitos],
    };
    tx.update(testLog).set({ registro }).where(eq(testLog.id, testeId)).run();
    if (efeitos.length > 0) {
      tx.update(characters)
        .set({ ficha, atualizadoEm: new Date() })
        .where(eq(characters.id, linha.characterId))
        .run();
    }

    const completo: RegistroDeTeste = {
      id: linha.id,
      personagemId: linha.characterId,
      personagemNome: ficha.nome,
      campanhaId: linha.campaignId,
      autor:
        linha.autorId && linha.autorNome !== null
          ? { id: linha.autorId, nome: linha.autorNome }
          : null,
      origem: linha.origem,
      ...registro,
      em: linha.criadoEm.toISOString(),
    };
    // O teste feito pela mesa também está no registro da sessão: quem recarregar vê o veredito.
    const eventos = tx
      .select({ seq: sessionLog.seq, dados: sessionLog.dados })
      .from(sessionLog)
      .where(
        and(
          eq(sessionLog.campaignId, campanhaId),
          eq(sessionLog.tipo, 'test.resolved'),
          sql`json_extract(${sessionLog.dados}, '$.registro.id') = ${testeId}`,
        ),
      )
      .all();
    for (const { seq, dados } of eventos) {
      if (dados.type !== 'test.resolved') continue;
      tx.update(sessionLog)
        .set({ dados: { ...dados, registro: { ...dados.registro, ...completo } } })
        .where(and(eq(sessionLog.campaignId, campanhaId), eq(sessionLog.seq, seq)))
        .run();
    }
    return completo;
  });
}
