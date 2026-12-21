// Mapas do caso (RF-14), enviados ou prontos, e as imagens da mesa (token, RF-24; prop, RF-20).
// Registradas pelo plugin de uploads (index.ts), com o prefixo /api e login exigido.
// Trocar o mapa da mesa não passa por aqui: é o comando `map.activate`, para todos ao mesmo tempo.
// Cenas (#229): criar não mexe na mesa; cada uma tem tipo (tática ou exploração), pode ficar dentro
// de outra (sem ciclos), nascer coberta pelo breu e com a névoa dela.
import { basename, extname } from 'node:path';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  acharConjuntoDeMapas,
  criarEstadoDaTranca,
  ehMapaPronto,
  esquemaTipoDeCena,
  GRADE_PADRAO,
  ICONES_DE_PASSAGEM,
  IDS_AMBIENTES_PRONTOS,
  MAPAS_PRONTOS,
  LIMITE_DA_IMAGEM,
  LIMITE_DO_MAPA_ENVIADO,
  cenaAberta,
  podeConduzirMesa,
  NIVEL_MAXIMO_DA_NEVOA,
  rngCripto,
  USOS_DE_IMAGEM_DA_MESA,
  type AreaDoBreu,
  type ConexaoDeCena,
  type ConfigDaTranca,
  type IdDeAmbientePronto,
  type MapaDoCaso,
  type PassagemNaMesa,
  type ResumoDaCena,
} from '@membrana/shared';
import { gravarPassagemEm } from '../../mesa/dados.ts';
import { clues, mapPortals, maps, pois, props, tokens } from '../../db/schema.ts';
import { usuarioLogado } from '../auth/sessao.ts';
import { campanhaVisivel } from '../campanhas/dados.ts';
import { novoId } from '../../db/ids.ts';
import { ErroDaApi, validar } from '../erros.ts';
import {
  apagarSeLivre,
  converterImagem,
  converterMapa,
  converterPista,
  converterProp,
  salvarImagem,
} from './imagens.ts';
import { lerMultipart } from './multipart.ts';

type PedidoDoCaso = FastifyRequest<{ Params: { id: string } }>;

const MB = (bytes: number) => String(Math.round(bytes / (1024 * 1024)));

/** O texto do aviso do artboard Componentes. */
const MAPA_GRANDE = new ErroDaApi(
  413,
  'MAPA_GRANDE',
  `Mapa acima de ${MB(LIMITE_DO_MAPA_ENVIADO)} MB. Reduza para 4096 px.`,
);
const IMAGEM_GRANDE = new ErroDaApi(
  413,
  'IMAGEM_GRANDE',
  `A imagem passa de ${MB(LIMITE_DA_IMAGEM)} MB. Diminua o tamanho e tente de novo.`,
);
const SO_O_MESTRE = new ErroDaApi(
  403,
  'SO_O_MESTRE',
  'Só o mestre deste caso pode mexer nos mapas.',
);
const MAPA_NAO_ENCONTRADO = new ErroDaApi(404, 'MAPA_NAO_ENCONTRADO', 'Não encontramos este mapa.');
const SEM_ARQUIVO = new ErroDaApi(400, 'DADOS_INVALIDOS', 'Confira os campos destacados.', {
  arquivo: 'Escolha uma imagem.',
});

const nomeDaCena = z
  .string()
  .trim()
  .min(1, { error: 'Dê um nome à cena.' })
  .max(60, { error: 'No máximo 60 caracteres.' });

const idDaCena = z.string().max(60);

const nevoaDaCena = z
  .int({ error: 'A névoa é um número inteiro.' })
  .min(0, { error: 'A névoa vai de 0 a 100.' })
  .max(NIVEL_MAXIMO_DA_NEVOA, { error: 'A névoa vai de 0 a 100.' });

const ambienteDaCena = z.enum(IDS_AMBIENTES_PRONTOS, {
  error: 'Escolha um dos ambientes prontos.',
});

/** O preparo de uma cena nova, igual no envio e no mapa pronto. */
const preparoDaCena = {
  nome: nomeDaCena.optional(),
  tipo: esquemaTipoDeCena.optional(),
  paiId: idDaCena.optional(),
  comecarComBreu: z.boolean().optional(),
  nevoaInicial: nevoaDaCena.optional(),
  ambiente: ambienteDaCena.nullable().optional(),
  /** Cria, na cena de cima, uma passagem que leva para esta (issue 230). */
  passagemNoPai: z.boolean().optional(),
};

const esquemaDoMapaPronto = z
  .object({ id: z.string({ error: 'Escolha um dos mapas prontos.' }).max(60), ...preparoDaCena })
  .strict();

const esquemaDoConjunto = z
  .object({
    id: z.string({ error: 'Escolha um conjunto pronto.' }).max(60),
    paiId: idDaCena.optional(),
    trancar: z.boolean().optional(),
  })
  .strict();

const esquemaDaPassagemRest = z
  .object({
    destinoMapaId: idDaCena,
    rotulo: nomeDaCena.optional(),
    icone: z.enum(ICONES_DE_PASSAGEM, { error: 'Escolha um dos ícones de passagem.' }).optional(),
    bidirecional: z.boolean().optional(),
    oculto: z.boolean().optional(),
  })
  .strict();

const TRANCA_CONJUNTO: ConfigDaTranca = {
  dados: { quantidade: 2, faces: 6 },
  tentativasMaximas: 6,
  arrombar: { dt: 7, pa: 10 },
};

/** No envio (multipart) os campos chegam como texto: "true" e "40" viram booleano e número. */
const esquemaDoMapa = z
  .object({
    ...preparoDaCena,
    comecarComBreu: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
    passagemNoPai: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
    nevoaInicial: z
      .string()
      .regex(/^\d+$/, { error: 'A névoa é um número inteiro.' })
      .transform(Number)
      .pipe(nevoaDaCena)
      .optional(),
    ambiente: z.union([z.literal('').transform(() => undefined), ambienteDaCena]).optional(),
  })
  .strict();

const esquemaDaEdicao = z
  .object({
    nome: nomeDaCena.optional(),
    tipo: esquemaTipoDeCena.optional(),
    paiId: idDaCena.nullable().optional(),
    nevoa: nevoaDaCena.nullable().optional(),
    ambiente: ambienteDaCena.nullable().optional(),
  })
  .strict();

const esquemaDaImagem = z
  .object({ uso: z.enum(USOS_DE_IMAGEM_DA_MESA, { error: 'Diga para que é a imagem.' }) })
  .strict();

/** "porao-da-radio.jpg" → "porao-da-radio". Sem nome, "Mapa sem nome". */
function nomeDoArquivo(original: string | null): string {
  const nome = original ? basename(original, extname(original)).trim().slice(0, 60) : '';
  return nome || 'Mapa sem nome';
}

/** O caso, se quem pediu participa dele (senão, 404). */
function casoDe(app: FastifyInstance, request: PedidoDoCaso) {
  const usuario = usuarioLogado(request);
  const { comMembros } = campanhaVisivel(app.db, request.params.id, usuario);
  return { usuario, comMembros };
}

function exigirMestre(app: FastifyInstance, request: PedidoDoCaso) {
  const { usuario, comMembros } = casoDe(app, request);
  if (!podeConduzirMesa(usuario, comMembros)) throw SO_O_MESTRE;
}

/** O mapa que está na mesa agora: o da mesa em memória vale mais que o banco (salvo até 1 s depois). */
function idDoMapaNaMesa(app: FastifyInstance, campanhaId: string): string | null | undefined {
  const mesa = app.mesas.existente(campanhaId);
  return mesa ? (mesa.estado.mapa?.id ?? null) : undefined;
}

function paraApi(
  linha: typeof maps.$inferSelect,
  naMesa: string | null | undefined,
  resumo?: ResumoDaCena,
): MapaDoCaso {
  return {
    id: linha.id,
    nome: linha.nome,
    imagem: linha.imagem,
    largura: linha.largura,
    altura: linha.altura,
    grade: linha.grade,
    tipo: linha.tipo,
    paiId: linha.parentMapId,
    ativo: naMesa === undefined ? linha.ativo : naMesa === linha.id,
    nevoa: linha.nevoa,
    ambiente: linha.ambiente,
    criadoEm: linha.criadoEm.toISOString(),
    ...(resumo !== undefined && { resumo }),
  };
}

const LIMITE_ROTULO_PASSAGEM = 60;

function truncarParte(texto: string, max: number): string {
  const limpo = texto.trim();
  if (limpo.length <= max) return limpo;
  if (max <= 1) return limpo.slice(0, Math.max(0, max));
  return `${limpo.slice(0, max - 1).trimEnd()}…`;
}

/**
 * Gera nome padrão `Origem → Destino` respeitando o limite de 60 caracteres e evitando colisões
 * case-insensitive com passagens já existentes na mesma cena de origem.
 */
function rotuloAutomaticoDaPassagem(
  origemNome: string,
  destinoNome: string,
  existentes: ReadonlySet<string>,
): string {
  const origem = origemNome.trim() || 'Origem';
  const destino = destinoNome.trim() || 'Destino';
  const separador = ' → ';

  const montar = (sufixo: string): string => {
    const teto = LIMITE_ROTULO_PASSAGEM - separador.length - sufixo.length;
    const metade = Math.floor(teto / 2);
    let o = origem;
    let d = destino;
    if (o.length + d.length > teto) {
      if (o.length <= metade) {
        d = truncarParte(d, teto - o.length);
      } else if (d.length <= metade) {
        o = truncarParte(o, teto - d.length);
      } else {
        o = truncarParte(o, metade);
        d = truncarParte(d, teto - o.length);
      }
    }
    return `${o}${separador}${d}${sufixo}`;
  };

  let n = 1;
  let candidato = montar('');
  while (existentes.has(candidato.toLowerCase())) {
    n += 1;
    candidato = montar(` (${String(n)})`);
  }
  return candidato;
}

function conexaoDePassagem(origemMapaId: string, p: PassagemNaMesa): ConexaoDeCena {
  return {
    id: p.id,
    origemMapaId,
    destinoMapaId: p.destinoMapaId,
    rotulo: p.rotulo,
    icone: p.icone,
    oculto: p.oculto,
    trancada: Boolean(p.tranca && !p.estadoTranca?.aberta),
    acesso: p.acesso,
  };
}

const paiInvalido = (motivo: string) =>
  new ErroDaApi(400, 'DADOS_INVALIDOS', 'Confira os campos destacados.', { paiId: motivo });

/** A cena de cima tem de ser deste caso. */
function exigirPai(app: FastifyInstance, campanhaId: string, paiId: string) {
  const pai = app.db
    .select({ id: maps.id })
    .from(maps)
    .where(and(eq(maps.id, paiId), eq(maps.campaignId, campanhaId)))
    .get();
  if (!pai) throw paiInvalido('Escolha uma cena deste caso.');
}

/** Pôr `mapaId` dentro de `paiId` fecharia um ciclo: o pai é ele mesmo ou está abaixo dele. */
function fechaCiclo(app: FastifyInstance, mapaId: string, paiId: string): boolean {
  const vistos = new Set<string>();
  let atual: string | null = paiId;
  while (atual && !vistos.has(atual)) {
    if (atual === mapaId) return true;
    vistos.add(atual);
    const linha = app.db
      .select({ pai: maps.parentMapId })
      .from(maps)
      .where(eq(maps.id, atual))
      .get();
    atual = linha?.pai ?? null;
  }
  return false;
}

interface PreparoDaCena {
  tipo?: 'tatico' | 'exploracao' | undefined;
  paiId?: string | undefined;
  comecarComBreu?: boolean | undefined;
  nevoaInicial?: number | undefined;
  ambiente?: IdDeAmbientePronto | null | undefined;
}

/** As colunas que o preparo define: tipo, pai, névoa, ambiente e, se pedido, o breu cobrindo o mapa todo. */
function colunasDoPreparo(preparo: PreparoDaCena, largura: number, altura: number) {
  const breu: AreaDoBreu[] = preparo.comecarComBreu
    ? [
        {
          id: novoId('nev'),
          modo: 'cobrir',
          forma: { tipo: 'retangulo', x: 0, y: 0, largura, altura },
        },
      ]
    : [];
  return {
    tipo: preparo.tipo ?? 'tatico',
    parentMapId: preparo.paiId ?? null,
    nevoa: preparo.nevoaInicial ?? null,
    ambiente: preparo.ambiente ?? null,
    breu,
  };
}

/**
 * A passagem da cena de cima para a cena nova (issue 230): um ponto no meio da cena de cima, com o
 * nome da nova, que só o mestre atravessa (ele ajusta depois). Se a cena de cima está na mesa, a
 * passagem entra pela mesa e aparece na hora; senão, vai direto para o banco.
 */
function criarPassagemNoPai(
  app: FastifyInstance,
  usuario: { id: string },
  campanhaId: string,
  paiId: string,
  nova: typeof maps.$inferSelect,
) {
  const pai = app.db
    .select({ largura: maps.largura, altura: maps.altura })
    .from(maps)
    .where(eq(maps.id, paiId))
    .get();
  if (!pai) return;
  const lugar = { x: pai.largura / 2, y: pai.altura / 2 };
  const mesa = app.mesas.existente(campanhaId);
  if (mesa && cenaAberta(mesa.estado, paiId)) {
    const r = mesa.aplicar(
      usuario,
      { type: 'portal.create', destinoMapaId: nova.id, rotulo: nova.nome, ...lugar },
      { cena: paiId },
    );
    if (r.ok) {
      app.mesa.emitir({
        type: 'mesa.aplicados',
        campanhaId,
        eventos: r.eventos,
        antes: r.antes,
        depois: r.depois,
        cena: r.cena,
      });
    }
    return;
  }
  gravarPassagemEm(app.db, campanhaId, paiId, {
    id: novoId('prt'),
    destinoMapaId: nova.id,
    rotulo: nova.nome,
    icone: 'porta',
    ...lugar,
    area: null,
    chegada: null,
    trazerGrupo: true,
    oculto: false,
    acesso: 'mestre',
    tranca: null,
    estadoTranca: null,
  });
}

export function rotasDeMapas(app: FastifyInstance) {
  app.get<{ Params: { id: string } }>('/campanhas/:id/mapas', (request) => {
    exigirMestre(app, request);
    const campanhaId = request.params.id;
    const naMesa = idDoMapaNaMesa(app, campanhaId);
    const linhas = app.db
      .select()
      .from(maps)
      .where(eq(maps.campaignId, campanhaId))
      .orderBy(desc(maps.criadoEm), desc(maps.id))
      .all();
    if (linhas.length === 0) return { mapas: [], conexoes: [] as ConexaoDeCena[] };

    const ids = linhas.map((l) => l.id);
    const mesa = app.mesas.existente(campanhaId);
    const mapaNaMesaId = mesa?.estado.mapa?.id ?? null;

    const passagensDb = app.db
      .select()
      .from(mapPortals)
      .where(inArray(mapPortals.mapId, ids))
      .all();
    const poisDb = app.db
      .select({ mapId: pois.mapId })
      .from(pois)
      .where(inArray(pois.mapId, ids))
      .all();
    const npcsDb = app.db
      .select({ mapId: tokens.mapId })
      .from(tokens)
      .where(and(inArray(tokens.mapId, ids), isNull(tokens.characterId)))
      .all();

    const contagemPassagens = new Map<string, number>();
    const contagemPois = new Map<string, number>();
    const contagemNpcs = new Map<string, number>();
    const conexoes: ConexaoDeCena[] = [];

    for (const p of passagensDb) {
      if (p.mapId === mapaNaMesaId) continue;
      contagemPassagens.set(p.mapId, (contagemPassagens.get(p.mapId) ?? 0) + 1);
      conexoes.push({
        id: p.id,
        origemMapaId: p.mapId,
        destinoMapaId: p.destinoMapId,
        rotulo: p.rotulo,
        icone: p.icone,
        oculto: p.oculto,
        trancada: Boolean(p.tranca && !p.estadoTranca?.aberta),
        acesso: p.acesso,
      });
    }
    for (const p of poisDb) {
      if (p.mapId === mapaNaMesaId) continue;
      contagemPois.set(p.mapId, (contagemPois.get(p.mapId) ?? 0) + 1);
    }
    for (const n of npcsDb) {
      if (n.mapId === mapaNaMesaId) continue;
      contagemNpcs.set(n.mapId, (contagemNpcs.get(n.mapId) ?? 0) + 1);
    }

    if (mesa && mapaNaMesaId) {
      contagemPassagens.set(mapaNaMesaId, mesa.estado.passagens.length);
      contagemPois.set(mapaNaMesaId, mesa.estado.pois.length);
      contagemNpcs.set(
        mapaNaMesaId,
        mesa.estado.tokens.filter((t) => t.personagemId === null).length,
      );
      for (const p of mesa.estado.passagens) {
        conexoes.push(conexaoDePassagem(mapaNaMesaId, p));
      }
    }

    const mapas = linhas.map((l) =>
      paraApi(l, naMesa, {
        passagens: contagemPassagens.get(l.id) ?? 0,
        pois: contagemPois.get(l.id) ?? 0,
        npcs: contagemNpcs.get(l.id) ?? 0,
      }),
    );
    return { mapas, conexoes };
  });

  // Conjunto pronto de locais interligados (#232): cria todas as cenas, hierarquia e passagens
  // ida-e-volta em uma única transação.
  app.post<{ Params: { id: string } }>('/campanhas/:id/mapas/conjuntos', (request, reply) => {
    exigirMestre(app, request);
    const { id, paiId, trancar } = validar(esquemaDoConjunto, request.body ?? {});
    const conjunto = acharConjuntoDeMapas(id);
    if (!conjunto) {
      throw new ErroDaApi(400, 'DADOS_INVALIDOS', 'Confira os campos destacados.', {
        id: 'Escolha um conjunto pronto.',
      });
    }
    const campanhaId = request.params.id;
    if (paiId) exigirPai(app, campanhaId, paiId);

    const { criadas, passagensCriadas } = app.db.transaction((tx) => {
      const porChave = new Map<string, typeof maps.$inferSelect>();
      const listaCriadas: (typeof maps.$inferSelect)[] = [];
      let pendentes = [...conjunto.cenas];
      while (pendentes.length > 0) {
        const restantes: typeof pendentes = [];
        for (const cena of pendentes) {
          if (cena.pai && !porChave.has(cena.pai)) {
            restantes.push(cena);
            continue;
          }
          const pronto = MAPAS_PRONTOS.find((m) => m.id === cena.mapaId);
          if (!pronto) continue;
          const paiDaCena = cena.pai ? (porChave.get(cena.pai)?.id ?? null) : (paiId ?? null);
          const linha = tx
            .insert(maps)
            .values({
              campaignId: campanhaId,
              nome: cena.nome ?? pronto.nome,
              imagem: pronto.id,
              largura: pronto.largura,
              altura: pronto.altura,
              grade: { ...GRADE_PADRAO, celula: pronto.celula },
              ...colunasDoPreparo(
                {
                  tipo: cena.tipo,
                  paiId: paiDaCena ?? undefined,
                  comecarComBreu: cena.comecarComBreu,
                  nevoaInicial: cena.nevoaInicial,
                },
                pronto.largura,
                pronto.altura,
              ),
            })
            .returning()
            .get();
          porChave.set(cena.chave, linha);
          listaCriadas.push(linha);
        }
        if (restantes.length === pendentes.length) break;
        pendentes = restantes;
      }

      const sorteio = rngCripto();
      let totalPassagens = 0;
      for (const p of conjunto.passagens) {
        const origem = porChave.get(p.de);
        const destino = porChave.get(p.para);
        if (!origem || !destino) continue;
        const posDe = {
          x: Math.round(origem.largura * (p.posDe?.fx ?? 0.5)),
          y: Math.round(origem.altura * (p.posDe?.fy ?? 0.5)),
        };
        const posPara = {
          x: Math.round(destino.largura * (p.posPara?.fx ?? 0.5)),
          y: Math.round(destino.altura * (p.posPara?.fy ?? 0.5)),
        };
        const tranca = trancar && p.trancadaOpcional ? TRANCA_CONJUNTO : null;
        tx.insert(mapPortals)
          .values({
            id: novoId('prt'),
            mapId: origem.id,
            destinoMapId: destino.id,
            rotulo: p.rotulo ?? destino.nome,
            icone: p.icone ?? 'porta',
            x: posDe.x,
            y: posDe.y,
            area: null,
            destinoX: posPara.x,
            destinoY: posPara.y,
            trazerGrupo: true,
            oculto: p.oculta ?? false,
            acesso: 'mestre',
            tranca,
            estadoTranca: tranca ? criarEstadoDaTranca(tranca, sorteio) : null,
          })
          .run();
        totalPassagens += 1;

        if (p.bidirecional !== false) {
          tx.insert(mapPortals)
            .values({
              id: novoId('prt'),
              mapId: destino.id,
              destinoMapId: origem.id,
              rotulo: p.rotuloVolta ?? origem.nome,
              icone: p.iconeVolta ?? p.icone ?? 'porta',
              x: posPara.x,
              y: posPara.y,
              area: null,
              destinoX: posDe.x,
              destinoY: posDe.y,
              trazerGrupo: true,
              oculto: p.oculta ?? false,
              acesso: 'mestre',
              tranca,
              estadoTranca: tranca ? criarEstadoDaTranca(tranca, sorteio) : null,
            })
            .run();
          totalPassagens += 1;
        }
      }
      return { criadas: listaCriadas, passagensCriadas: totalPassagens };
    });

    const naMesa = idDoMapaNaMesa(app, campanhaId);
    return reply.status(201).send({
      mapas: criadas.map((l) => paraApi(l, naMesa)),
      passagensCriadas,
    });
  });

  // Criar passagem entre duas cenas fora da mesa (sincronizando se uma delas estiver ativa).
  app.post<{ Params: { id: string; mapaId: string } }>(
    '/campanhas/:id/mapas/:mapaId/passagens',
    (request, reply) => {
      exigirMestre(app, request);
      const { usuario } = casoDe(app, request);
      const { id: campanhaId, mapaId } = request.params;
      const corpo = validar(esquemaDaPassagemRest, request.body ?? {});

      const origem = app.db
        .select()
        .from(maps)
        .where(and(eq(maps.id, mapaId), eq(maps.campaignId, campanhaId)))
        .get();
      if (!origem) throw MAPA_NAO_ENCONTRADO;

      if (corpo.destinoMapaId === origem.id) {
        throw new ErroDaApi(400, 'DADOS_INVALIDOS', 'Confira os campos destacados.', {
          destinoMapaId: 'A passagem deve levar a outra cena.',
        });
      }
      const destino = app.db
        .select()
        .from(maps)
        .where(and(eq(maps.id, corpo.destinoMapaId), eq(maps.campaignId, campanhaId)))
        .get();
      if (!destino) {
        throw new ErroDaApi(404, 'MAPA_NAO_ENCONTRADO', 'Cena de destino não encontrada.');
      }

      const criarUma = (
        de: typeof maps.$inferSelect,
        para: typeof maps.$inferSelect,
        rotulo: string,
      ): ConexaoDeCena => {
        const icone = corpo.icone ?? 'porta';
        const oculto = corpo.oculto ?? false;
        const lugar = { x: de.largura / 2, y: de.altura / 2 };
        const mesa = app.mesas.existente(campanhaId);
        if (mesa && cenaAberta(mesa.estado, de.id)) {
          const r = mesa.aplicar(
            usuario,
            { type: 'portal.create', destinoMapaId: para.id, rotulo, icone, oculto, ...lugar },
            { cena: de.id },
          );
          if (r.ok) {
            app.mesa.emitir({
              type: 'mesa.aplicados',
              campanhaId,
              eventos: r.eventos,
              antes: r.antes,
              depois: r.depois,
              cena: r.cena,
            });
            const criada = cenaAberta(mesa.estado, de.id)?.passagens.at(-1);
            if (criada) return conexaoDePassagem(de.id, criada);
          }
        }
        const passagem: PassagemNaMesa = {
          id: novoId('prt'),
          destinoMapaId: para.id,
          rotulo,
          icone,
          ...lugar,
          area: null,
          chegada: null,
          trazerGrupo: true,
          oculto,
          acesso: 'mestre',
          tranca: null,
          estadoTranca: null,
        };
        gravarPassagemEm(app.db, campanhaId, de.id, passagem);
        return conexaoDePassagem(de.id, passagem);
      };

      const rotulosExistentesEm = (alvoMapaId: string): Set<string> => {
        const mesa = app.mesas.existente(campanhaId);
        const aberta = mesa && cenaAberta(mesa.estado, alvoMapaId);
        const lista = aberta
          ? aberta.passagens.map((p) => p.rotulo)
          : app.db
              .select({ rotulo: mapPortals.rotulo })
              .from(mapPortals)
              .where(eq(mapPortals.mapId, alvoMapaId))
              .all()
              .map((p) => p.rotulo);
        return new Set(lista.map((r) => r.trim().toLowerCase()));
      };

      const rotuloIda =
        corpo.rotulo ??
        rotuloAutomaticoDaPassagem(origem.nome, destino.nome, rotulosExistentesEm(origem.id));
      const passagens: ConexaoDeCena[] = [criarUma(origem, destino, rotuloIda)];
      if (corpo.bidirecional) {
        const rotuloVolta = rotuloAutomaticoDaPassagem(
          destino.nome,
          origem.nome,
          rotulosExistentesEm(destino.id),
        );
        passagens.push(criarUma(destino, origem, rotuloVolta));
      }
      return reply.status(201).send({ passagens });
    },
  );

  // Remover passagem fora da mesa (sincronizando se a cena estiver ativa na mesa).
  app.delete<{ Params: { id: string; mapaId: string; passagemId: string } }>(
    '/campanhas/:id/mapas/:mapaId/passagens/:passagemId',
    (request, reply) => {
      exigirMestre(app, request);
      const { usuario } = casoDe(app, request);
      const { id: campanhaId, mapaId, passagemId } = request.params;
      const origem = app.db
        .select({ id: maps.id })
        .from(maps)
        .where(and(eq(maps.id, mapaId), eq(maps.campaignId, campanhaId)))
        .get();
      if (!origem) throw MAPA_NAO_ENCONTRADO;

      const mesa = app.mesas.existente(campanhaId);
      if (mesa && cenaAberta(mesa.estado, mapaId)) {
        const r = mesa.aplicar(usuario, { type: 'portal.delete', passagemId }, { cena: mapaId });
        if (!r.ok) {
          throw new ErroDaApi(404, 'PASSAGEM_NAO_ENCONTRADA', r.motivo);
        }
        app.mesa.emitir({
          type: 'mesa.aplicados',
          campanhaId,
          eventos: r.eventos,
          antes: r.antes,
          depois: r.depois,
          cena: r.cena,
        });
        return reply.status(204).send();
      }

      const removida = app.db
        .delete(mapPortals)
        .where(and(eq(mapPortals.id, passagemId), eq(mapPortals.mapId, mapaId)))
        .run();
      if (removida.changes === 0) {
        throw new ErroDaApi(404, 'PASSAGEM_NAO_ENCONTRADA', 'Passagem não encontrada.');
      }
      return reply.status(204).send();
    },
  );

  // Mapa pronto do site (RF-14): entra no caso com a grade que bate com o desenho. Cada uso cria uma
  // cena nova (#229): o mesmo desenho pode ser "Casa — Térreo" e "Casa dos vizinhos".
  app.post<{ Params: { id: string } }>('/campanhas/:id/mapas/prontos', (request, reply) => {
    exigirMestre(app, request);
    const { id, nome, passagemNoPai, ...preparo } = validar(
      esquemaDoMapaPronto,
      request.body ?? {},
    );
    const pronto = ehMapaPronto(id) ? MAPAS_PRONTOS.find((m) => m.id === id) : undefined;
    if (!pronto) {
      throw new ErroDaApi(400, 'DADOS_INVALIDOS', 'Confira os campos destacados.', {
        id: 'Escolha um dos mapas prontos.',
      });
    }
    const campanhaId = request.params.id;
    if (preparo.paiId) exigirPai(app, campanhaId, preparo.paiId);
    const linha = app.db
      .insert(maps)
      .values({
        campaignId: campanhaId,
        nome: nome ?? pronto.nome,
        imagem: pronto.id,
        largura: pronto.largura,
        altura: pronto.altura,
        grade: { ...GRADE_PADRAO, celula: pronto.celula },
        ...colunasDoPreparo(preparo, pronto.largura, pronto.altura),
      })
      .returning()
      .get();
    if (passagemNoPai && preparo.paiId) {
      criarPassagemNoPai(app, usuarioLogado(request), campanhaId, preparo.paiId, linha);
    }
    return reply.status(201).send({ mapa: paraApi(linha, idDoMapaNaMesa(app, campanhaId)) });
  });

  app.post<{ Params: { id: string } }>('/campanhas/:id/mapas', async (request, reply) => {
    exigirMestre(app, request);
    const campanhaId = request.params.id;
    const envio = await lerMultipart(request, {
      tamanhoMaximo: LIMITE_DO_MAPA_ENVIADO,
      grandeDemais: MAPA_GRANDE,
    });
    const { nome, passagemNoPai, ...preparo } = validar(esquemaDoMapa, envio.campos);
    if (!envio.arquivo || envio.arquivo.length === 0) throw SEM_ARQUIVO;
    if (preparo.paiId) exigirPai(app, campanhaId, preparo.paiId);

    const { imagem, largura, altura } = await converterMapa(envio.arquivo);
    const arquivo = await salvarImagem(app.config.UPLOADS_DIR, imagem);
    const linha = app.db
      .insert(maps)
      .values({
        campaignId: campanhaId,
        nome: nome ?? nomeDoArquivo(envio.nomeOriginal),
        imagem: arquivo,
        largura,
        altura,
        grade: GRADE_PADRAO,
        ...colunasDoPreparo(preparo, largura, altura),
      })
      .returning()
      .get();
    if (passagemNoPai && preparo.paiId) {
      criarPassagemNoPai(app, usuarioLogado(request), campanhaId, preparo.paiId, linha);
    }
    return reply.status(201).send({ mapa: paraApi(linha, idDoMapaNaMesa(app, campanhaId)) });
  });

  // Editar a cena (#229): nome, tipo e de dentro de qual outra ela fica, sem ciclos. Se ela está na
  // mesa, o nome e o tipo mudam para todos na hora (comando `map.update`).
  app.patch<{ Params: { id: string; mapaId: string } }>(
    '/campanhas/:id/mapas/:mapaId',
    (request) => {
      exigirMestre(app, request);
      const { usuario } = casoDe(app, request);
      const { id: campanhaId, mapaId } = request.params;
      const edicao = validar(esquemaDaEdicao, request.body ?? {});
      const linha = app.db
        .select()
        .from(maps)
        .where(and(eq(maps.id, mapaId), eq(maps.campaignId, campanhaId)))
        .get();
      if (!linha) throw MAPA_NAO_ENCONTRADO;
      if (edicao.paiId) {
        exigirPai(app, campanhaId, edicao.paiId);
        if (fechaCiclo(app, mapaId, edicao.paiId)) {
          throw paiInvalido('A cena não pode ficar dentro dela mesma nem de uma subcena dela.');
        }
      }
      const atualizada = app.db
        .update(maps)
        .set({
          ...(edicao.nome !== undefined && { nome: edicao.nome }),
          ...(edicao.tipo !== undefined && { tipo: edicao.tipo }),
          ...(edicao.paiId !== undefined && { parentMapId: edicao.paiId }),
          ...(edicao.nevoa !== undefined && { nevoa: edicao.nevoa }),
          ...(edicao.ambiente !== undefined && { ambiente: edicao.ambiente }),
        })
        .where(eq(maps.id, mapaId))
        .returning()
        .get();

      const mesa = app.mesas.existente(campanhaId);
      if (mesa && cenaAberta(mesa.estado, mapaId)) {
        const naCena = { cena: mapaId };
        const emitir = (r: ReturnType<typeof mesa.aplicar>) => {
          if (r.ok && r.eventos.length > 0) {
            app.mesa.emitir({
              type: 'mesa.aplicados',
              campanhaId,
              eventos: r.eventos,
              antes: r.antes,
              depois: r.depois,
              cena: r.cena,
            });
          }
        };
        const mudouMapa =
          edicao.nome !== undefined ||
          edicao.tipo !== undefined ||
          edicao.paiId !== undefined ||
          edicao.ambiente !== undefined;
        if (mudouMapa) {
          const novoPaiNome =
            edicao.paiId === undefined
              ? undefined
              : edicao.paiId === null
                ? null
                : (app.db
                    .select({ nome: maps.nome })
                    .from(maps)
                    .where(eq(maps.id, edicao.paiId))
                    .get()?.nome ?? null);
          emitir(
            mesa.aplicar(
              usuario,
              {
                type: 'map.update',
                ...(edicao.nome !== undefined && { nome: edicao.nome }),
                ...(edicao.tipo !== undefined && { tipo: edicao.tipo }),
                ...(novoPaiNome !== undefined && { paiNome: novoPaiNome }),
                ...(edicao.ambiente !== undefined && { ambiente: edicao.ambiente }),
              },
              naCena,
            ),
          );
        }
        if (edicao.nevoa !== undefined && edicao.nevoa !== null) {
          emitir(mesa.aplicar(usuario, { type: 'mist.set', nivel: edicao.nevoa }, naCena));
        }
        if (
          edicao.ambiente &&
          mesa.estado.trilha &&
          mesa.estado.trilha.faixaId !== edicao.ambiente
        ) {
          emitir(mesa.aplicar(usuario, { type: 'audio.play', faixaId: edicao.ambiente }));
        }
      }
      return { mapa: paraApi(atualizada, idDoMapaNaMesa(app, campanhaId)) };
    },
  );

  app.delete<{ Params: { id: string; mapaId: string } }>(
    '/campanhas/:id/mapas/:mapaId',
    async (request, reply) => {
      exigirMestre(app, request);
      const { id: campanhaId, mapaId } = request.params;
      const linha = app.db
        .select()
        .from(maps)
        .where(and(eq(maps.id, mapaId), eq(maps.campaignId, campanhaId)))
        .get();
      if (!linha) throw MAPA_NAO_ENCONTRADO;
      const naMesa = idDoMapaNaMesa(app, campanhaId);
      const aberta = app.mesas.existente(campanhaId)?.estado;
      if (
        (naMesa === undefined ? linha.ativo : naMesa === linha.id) ||
        (aberta && cenaAberta(aberta, linha.id))
      ) {
        throw new ErroDaApi(
          409,
          'MAPA_NA_MESA',
          'Este mapa está na mesa. Troque de mapa antes de apagá-lo.',
        );
      }

      // Tokens e props saem junto (cascata no banco); as imagens, se nada mais usar.
      const imagens = new Set([
        linha.imagem,
        ...app.db
          .select({ imagem: tokens.imagem })
          .from(tokens)
          .where(eq(tokens.mapId, mapaId))
          .all()
          .flatMap((t) => (t.imagem ? [t.imagem] : [])),
        ...app.db
          .select({ imagem: props.imagem })
          .from(props)
          .where(eq(props.mapId, mapaId))
          .all()
          .map((p) => p.imagem),
        ...app.db
          .select({ imagem: clues.imagem })
          .from(clues)
          .where(eq(clues.mapId, mapaId))
          .all()
          .flatMap((c) => (c.imagem ? [c.imagem] : [])),
      ]);
      // As subcenas sobem um nível: ficam dentro da cena de cima desta (ou na raiz).
      app.db
        .update(maps)
        .set({ parentMapId: linha.parentMapId })
        .where(eq(maps.parentMapId, mapaId))
        .run();
      app.db.delete(maps).where(eq(maps.id, mapaId)).run();
      for (const imagem of imagens) {
        await apagarSeLivre(app.db, app.config.UPLOADS_DIR, imagem, (n) => app.mesas.usaArquivo(n));
      }
      return reply.status(204).send();
    },
  );

  // Imagens da mesa. Token (RF-24): quem soltou manda em seguida o `token.create` (mestre) ou o
  // `token.update` do próprio token (jogador). Prop (RF-20): só o mestre; depois, o `prop.create`.
  app.post<{ Params: { id: string } }>('/campanhas/:id/imagens', async (request, reply) => {
    const { usuario, comMembros } = casoDe(app, request);
    const envio = await lerMultipart(request, { grandeDemais: IMAGEM_GRANDE });
    const { uso } = validar(esquemaDaImagem, envio.campos);
    if ((uso === 'prop' || uso === 'pista') && !podeConduzirMesa(usuario, comMembros)) {
      throw new ErroDaApi(
        403,
        'SO_O_MESTRE',
        uso === 'pista' ? 'Só o mestre põe imagens em pistas.' : 'Só o mestre põe props na mesa.',
      );
    }
    if (!envio.arquivo || envio.arquivo.length === 0) throw SEM_ARQUIVO;
    const imagem =
      uso === 'prop'
        ? await converterProp(envio.arquivo)
        : uso === 'pista'
          ? await converterPista(envio.arquivo)
          : await converterImagem(envio.arquivo, 'token');
    const nome = await salvarImagem(app.config.UPLOADS_DIR, imagem);
    return reply.status(201).send({ nome });
  });
}
