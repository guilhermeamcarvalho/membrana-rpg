// Mapas do caso (RF-14), enviados ou prontos, e as imagens da mesa (token, RF-24; prop, RF-20).
// Registradas pelo plugin de uploads (index.ts), com o prefixo /api e login exigido.
// Trocar o mapa da mesa não passa por aqui: é o comando `map.activate`, para todos ao mesmo tempo.
// Cenas (#229): criar não mexe na mesa; cada uma tem tipo (tática ou exploração), pode ficar dentro
// de outra (sem ciclos), nascer coberta pelo breu e com a névoa dela.
import { basename, extname } from 'node:path';
import { and, desc, eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import {
  ehMapaPronto,
  esquemaTipoDeCena,
  GRADE_PADRAO,
  MAPAS_PRONTOS,
  LIMITE_DA_IMAGEM,
  LIMITE_DO_MAPA_ENVIADO,
  podeConduzirMesa,
  NIVEL_MAXIMO_DA_NEVOA,
  USOS_DE_IMAGEM_DA_MESA,
  type AreaDoBreu,
  type MapaDoCaso,
} from '@membrana/shared';
import { gravarPassagemEm } from '../../mesa/dados.ts';
import { clues, maps, props, tokens } from '../../db/schema.ts';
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

/** O preparo de uma cena nova, igual no envio e no mapa pronto. */
const preparoDaCena = {
  nome: nomeDaCena.optional(),
  tipo: esquemaTipoDeCena.optional(),
  paiId: idDaCena.optional(),
  comecarComBreu: z.boolean().optional(),
  nevoaInicial: nevoaDaCena.optional(),
  /** Cria, na cena de cima, uma passagem que leva para esta (issue 230). */
  passagemNoPai: z.boolean().optional(),
};

const esquemaDoMapaPronto = z
  .object({ id: z.string({ error: 'Escolha um dos mapas prontos.' }).max(60), ...preparoDaCena })
  .strict();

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
  })
  .strict();

const esquemaDaEdicao = z
  .object({
    nome: nomeDaCena.optional(),
    tipo: esquemaTipoDeCena.optional(),
    paiId: idDaCena.nullable().optional(),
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

function paraApi(linha: typeof maps.$inferSelect, naMesa: string | null | undefined): MapaDoCaso {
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
    criadoEm: linha.criadoEm.toISOString(),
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
}

/** As colunas que o preparo define: tipo, pai, névoa e, se pedido, o breu cobrindo o mapa todo. */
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
  if (mesa?.estado.mapa?.id === paiId) {
    const r = mesa.aplicar(usuario, {
      type: 'portal.create',
      destinoMapaId: nova.id,
      rotulo: nova.nome,
      ...lugar,
    });
    if (r.ok) {
      app.mesa.emitir({
        type: 'mesa.aplicados',
        campanhaId,
        eventos: r.eventos,
        antes: r.antes,
        depois: r.depois,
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
    return { mapas: linhas.map((l) => paraApi(l, naMesa)) };
  });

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
        })
        .where(eq(maps.id, mapaId))
        .returning()
        .get();

      const mesa = app.mesas.existente(campanhaId);
      const mudouNaMesa = edicao.nome !== undefined || edicao.tipo !== undefined;
      if (mesa?.estado.mapa?.id === mapaId && mudouNaMesa) {
        const r = mesa.aplicar(usuario, {
          type: 'map.update',
          ...(edicao.nome !== undefined && { nome: edicao.nome }),
          ...(edicao.tipo !== undefined && { tipo: edicao.tipo }),
        });
        if (r.ok) {
          app.mesa.emitir({
            type: 'mesa.aplicados',
            campanhaId,
            eventos: r.eventos,
            antes: r.antes,
            depois: r.depois,
          });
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
      if (naMesa === undefined ? linha.ativo : naMesa === linha.id) {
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
