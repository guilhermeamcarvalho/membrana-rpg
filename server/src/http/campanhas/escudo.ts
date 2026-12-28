// Rotas do Escudo do mestre (#82, #83, #87): lê e edita salas, POIs e pistas usando a mesma
// `Mesa` em memória, então qualquer edição aqui vai na hora para quem está na mesa ao vivo.
// Com `?cena=<mapaId>`, o Escudo olha e prepara outra cena: aberta (a da mesa, ou outra do grupo
// dividido), vale ao vivo; fechada, o comando roda à parte e a cena é gravada no banco, sem nada
// chegar à mesa. Quando a mesa abrir a cena, ela já vem pronta.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { eq } from 'drizzle-orm';
import {
  cenaAberta,
  esquemaBlocoDoEscudo,
  esquemaNotasDoEscudo,
  focar,
  modeloPadraoDoEscudo,
  podeEditarCampanha,
  validarComando,
  type CaminhosDosSegredos,
  type PistasDosPassos,
  type CenaAberta,
  type ComandoDaMesa,
  type EstadoDaMesa,
  type NotasDoEscudo,
} from '@membrana/shared';
import { gmNotes, maps } from '../../db/schema.ts';
import {
  cenaDoConteudo,
  gravarMapa,
  grupoNoEscudo,
  lerMapa,
  personagensNaMesa,
} from '../../mesa/dados.ts';
import type { Mesa } from '../../mesa/Mesa.ts';
import { projetarEstado } from '../../mesa/projecao.ts';
import { usuarioLogado } from '../auth/sessao.ts';
import { ErroDaApi } from '../erros.ts';
import { registrarErro } from '../../observabilidade.ts';
import { limparImagensDePistasOrfas } from '../uploads/imagens.ts';
import { resolverCaminhos, resolverPistasDosPassos } from './caminhos.ts';
import { campanhaVisivel } from './dados.ts';

function exigirMestreDoCaso(app: FastifyInstance, campanhaId: string, usuario: { id: string }) {
  const encontrada = campanhaVisivel(app.db, campanhaId, usuario);
  if (!podeEditarCampanha(usuario, encontrada.comMembros)) {
    throw new ErroDaApi(403, 'SO_O_MESTRE', 'Só o mestre deste caso abre o escudo.');
  }
  return encontrada;
}

function carregarNotas(app: FastifyInstance, campanhaId: string): NotasDoEscudo {
  const linha = app.db
    .select({ notas: gmNotes.notas })
    .from(gmNotes)
    .where(eq(gmNotes.campaignId, campanhaId))
    .get();
  return linha ? linha.notas : modeloPadraoDoEscudo();
}

/** A cena que o Escudo pediu: aberta na mesa (nula: a de cima) ou fechada, lida do banco. */
type CenaDoEscudo = { aberta: true; mapaId: string | null } | { aberta: false; cena: CenaAberta };

function cenaPedida(
  app: FastifyInstance,
  mesa: Mesa,
  campanhaId: string,
  mapaId: string | undefined,
): CenaDoEscudo {
  if (!mapaId || mapaId === mesa.estado.mapa?.id) return { aberta: true, mapaId: null };
  if (cenaAberta(mesa.estado, mapaId)) return { aberta: true, mapaId };
  const conteudo = lerMapa(app.db, campanhaId, mapaId);
  if (!conteudo) throw new ErroDaApi(404, 'CENA_NAO_ENCONTRADA', 'Esta cena não é deste caso.');
  return { aberta: false, cena: cenaDoConteudo(conteudo, mesa.estado.nevoa) };
}

/** O estado como o Escudo vê a cena pedida: a de cima, outra aberta ou a fechada por cima do caso. */
function estadoDaCena(mesa: Mesa, cena: CenaDoEscudo): EstadoDaMesa {
  if (!cena.aberta) return mesa.estadoComCenaFechada(cena.cena);
  return cena.mapaId ? focar(mesa.estado, cena.mapaId) : mesa.estado;
}

/** O que o Escudo mostra de uma cena (e do caso: pistas guardadas, quem tem cada pista, a sessão). */
function daCena(usuarioId: string, estado: EstadoDaMesa) {
  const visao = projetarEstado({ id: usuarioId, papel: 'mestre', personagemId: null }, estado);
  return {
    mapa: visao.mapa,
    salas: visao.salas ?? [],
    pois: visao.pois,
    pistas: visao.pistas,
    pistasDoCaso: visao.pistasDoCaso ?? [],
    inventario: visao.inventario,
    /** Os tokens da cena mostrada: o modo sessão vê quais NPCs estão no mapa. */
    tokens: visao.tokens,
    /** A sessão de jogo aberta na mesa (nula entre sessões): liga o modo sessão. */
    sessao: visao.sessao ?? null,
  };
}

/**
 * Salas, pontos, pistas e tokens de uma cena do caso. As cenas abertas vêm da mesa em memória (o
 * banco pode estar atrás); as fechadas, do banco, já com as informações descobertas.
 */
function conteudoDaCena(app: FastifyInstance, mesa: Mesa, campanhaId: string, mapaId: string) {
  const estado =
    mapaId === mesa.estado.mapa?.id
      ? mesa.estado
      : cenaAberta(mesa.estado, mapaId)
        ? focar(mesa.estado, mapaId)
        : null;
  const conteudo = estado ? null : lerMapa(app.db, campanhaId, mapaId);
  return {
    salas: estado?.salas ?? conteudo?.salas ?? [],
    pois: estado?.pois ?? conteudo?.pois ?? [],
    pistas: estado?.pistas ?? conteudo?.pistas ?? [],
    tokens: estado?.tokens ?? conteudo?.tokens ?? [],
  };
}

function mapasDoCaso(app: FastifyInstance, campanhaId: string) {
  return app.db
    .select({ id: maps.id, nome: maps.nome })
    .from(maps)
    .where(eq(maps.campaignId, campanhaId))
    .orderBy(maps.criadoEm)
    .all();
}

/**
 * Os caminhos até cada segredo e as pistas dos passos dos relógios, como estão agora no caso
 * inteiro. Sem caminho ligado nem passo com pista, nem lê as cenas.
 */
function ligacoesDoCaso(
  app: FastifyInstance,
  mesa: Mesa,
  campanhaId: string,
  notas: NotasDoEscudo,
): { caminhos: CaminhosDosSegredos; pistasDosPassos: PistasDosPassos } {
  const comCaminhos = notas.segredos.some((s) => (s.caminhos?.length ?? 0) > 0);
  const comPassos = notas.relogios.some((r) => (r.passos ?? []).some((p) => p.pista));
  if (!comCaminhos && !comPassos) return { caminhos: {}, pistasDosPassos: {} };
  const cenas = mapasDoCaso(app, campanhaId).map((m) => ({
    mapaId: m.id,
    nome: m.nome,
    aberta: cenaAberta(mesa.estado, m.id) !== null,
    ...conteudoDaCena(app, mesa, campanhaId, m.id),
  }));
  const pistasDoCaso = mesa.estado.pistasDoCaso ?? [];
  const { comAlguem } = mesa.estado;
  return {
    caminhos: comCaminhos ? resolverCaminhos(notas, cenas, pistasDoCaso, comAlguem) : {},
    pistasDosPassos: comPassos
      ? resolverPistasDosPassos(notas, cenas, pistasDoCaso, comAlguem)
      : {},
  };
}

/**
 * O que a busca do Escudo acha numa cena: salas, pontos e pistas, com o texto em que se busca. Os
 * pontos levam as informações e o token, para a janela de ligar um caminho a um segredo.
 */
function cenaNaBusca(app: FastifyInstance, mesa: Mesa, campanhaId: string, mapaId: string) {
  const { salas, pois, pistas } = conteudoDaCena(app, mesa, campanhaId, mapaId);
  const juntar = (...textos: string[]) => textos.filter(Boolean).join(' ');
  return {
    salas: salas.map((s) => ({ id: s.id, nome: s.nome, texto: s.notasMestre })),
    pois: pois.map((p) => ({
      id: p.id,
      nome: p.nome,
      texto: juntar(p.descricao, p.contextoMestre),
      tokenId: p.tokenId ?? null,
      informacoes: p.informacoes.map((i) => ({
        id: i.id,
        periciaId: i.periciaId,
        nivel: i.nivel,
        texto: i.texto,
      })),
    })),
    pistas: pistas.map((p) => ({
      id: p.id,
      titulo: p.titulo,
      texto: juntar(p.texto, p.notaMestre),
    })),
  };
}

/** Os comandos que preparam a própria cena: valem numa cena fechada. */
const DA_CENA: ReadonlySet<ComandoDaMesa['type']> = new Set<ComandoDaMesa['type']>([
  'room.create',
  'room.update',
  'room.delete',
  'poi.create',
  'poi.update',
  'poi.delete',
  'poi.lock',
  'door.create',
  'door.update',
  'door.delete',
  'door.toggle',
  'door.lock',
]);

/** Os comandos das pistas guardadas no caso: com uma cena fechada no Escudo, vão para a mesa. */
const DO_CASO: ReadonlySet<ComandoDaMesa['type']> = new Set<ComandoDaMesa['type']>([
  'clue.create',
  'clue.update',
  'clue.delete',
  'clue.send',
  'clue.revoke',
]);

const ABRA_A_CENA = 'Abra esta cena na mesa para isso.';

/**
 * Para onde vai um comando com uma cena fechada no Escudo: para a cena (gravada no banco), para a
 * mesa (o que é do caso inteiro, como uma pista guardada) ou recusado, com o motivo.
 */
function destinoNaCenaFechada(
  comando: ComandoDaMesa,
  cena: CenaAberta,
  estado: EstadoDaMesa,
): 'cena' | 'mesa' | { recusa: string } {
  if (DA_CENA.has(comando.type)) return 'cena';
  if (comando.type === 'clue.create') return comando.x === undefined ? 'mesa' : 'cena';
  if (!('pistaId' in comando)) return { recusa: ABRA_A_CENA };
  const daCenaFechada = cena.pistas.some((p) => p.id === comando.pistaId);
  if (daCenaFechada) {
    return comando.type === 'clue.update' || comando.type === 'clue.delete'
      ? 'cena'
      : { recusa: ABRA_A_CENA };
  }
  const guardada = (estado.pistasDoCaso ?? []).some((p) => p.id === comando.pistaId);
  if (!guardada || !DO_CASO.has(comando.type)) return { recusa: ABRA_A_CENA };
  // Pôr uma pista guardada no mapa a levaria para a cena da mesa, não para esta.
  if (comando.type === 'clue.update' && comando.x !== undefined) {
    return { recusa: 'Abra esta cena na mesa para pôr nela uma pista guardada.' };
  }
  return 'mesa';
}

export function rotaEscudo(app: FastifyInstance) {
  app.get<{ Params: { id: string }; Querystring: { cena?: string } }>('/:id/escudo', (request) => {
    const usuario = usuarioLogado(request);
    const { campanha } = exigirMestreDoCaso(app, request.params.id, usuario);
    const mesa = app.mesas.obter(request.params.id);
    const cena = cenaPedida(app, mesa, campanha.id, request.query.cena);
    const mapas = app.db
      .select({ id: maps.id, nome: maps.nome, parentMapId: maps.parentMapId, tipo: maps.tipo })
      .from(maps)
      .where(eq(maps.campaignId, campanha.id))
      .orderBy(maps.criadoEm)
      .all();
    const notas = carregarNotas(app, campanha.id);
    return {
      campanha: { id: campanha.id, nome: campanha.nome },
      ...daCena(usuario.id, estadoDaCena(mesa, cena)),
      /** A cena que está na mesa agora (a de cima), para o seletor marcar. */
      cenaDaMesa: mesa.estado.mapa?.id ?? null,
      /** O tamanho dela: o passo do relógio põe a pista do caso no centro dela. */
      tamanhoDaMesa: mesa.estado.mapa
        ? { largura: mesa.estado.mapa.largura, altura: mesa.estado.mapa.altura }
        : null,
      mapas,
      personagens: personagensNaMesa(app.db, campanha.id),
      grupo: grupoNoEscudo(app.db, campanha.id),
      notas,
      ...ligacoesDoCaso(app, mesa, campanha.id, notas),
    };
  });

  // A busca do Escudo (Ctrl+K): salas, pontos e pistas de todas as cenas do caso. O resto (notas,
  // pistas do caso, itens) o Escudo já tem na tela.
  app.get<{ Params: { id: string } }>('/:id/escudo/busca', (request) => {
    const usuario = usuarioLogado(request);
    const { campanha } = exigirMestreDoCaso(app, request.params.id, usuario);
    const mesa = app.mesas.obter(campanha.id);
    return {
      cenas: mapasDoCaso(app, campanha.id).map((m) => ({
        mapaId: m.id,
        nome: m.nome,
        ...cenaNaBusca(app, mesa, campanha.id, m.id),
      })),
    };
  });

  // Os caminhos até cada segredo e as pistas dos passos: o Escudo relê quando a mesa descobre uma
  // informação ou entrega uma pista.
  app.get<{ Params: { id: string } }>('/:id/escudo/caminhos', (request) => {
    const usuario = usuarioLogado(request);
    const { campanha } = exigirMestreDoCaso(app, request.params.id, usuario);
    const mesa = app.mesas.obter(campanha.id);
    return ligacoesDoCaso(app, mesa, campanha.id, carregarNotas(app, campanha.id));
  });

  // Só as notas (ameaças, relógios, segredos): a mesa lê daqui as ameaças da aba do mestre e do
  // combate, sem carregar o escudo inteiro.
  app.get<{ Params: { id: string } }>('/:id/escudo/notas', (request) => {
    const usuario = usuarioLogado(request);
    exigirMestreDoCaso(app, request.params.id, usuario);
    return { notas: carregarNotas(app, request.params.id) };
  });

  app.put<{ Params: { id: string } }>('/:id/escudo/notas', (request) => {
    const usuario = usuarioLogado(request);
    const { id } = request.params;
    exigirMestreDoCaso(app, id, usuario);
    const lido = esquemaNotasDoEscudo.safeParse(request.body);
    if (!lido.success) {
      throw new ErroDaApi(
        400,
        'DADOS_INVALIDOS',
        lido.error.issues[0]?.message ?? 'Dados inválidos.',
      );
    }
    const agora = new Date();
    app.db
      .insert(gmNotes)
      .values({ campaignId: id, notas: lido.data, atualizadoEm: agora })
      .onConflictDoUpdate({
        target: gmNotes.campaignId,
        set: { notas: lido.data, atualizadoEm: agora },
      })
      .run();
    return {
      notas: lido.data,
      atualizadoEm: agora.toISOString(),
      ...ligacoesDoCaso(app, app.mesas.obter(id), id, lido.data),
    };
  });

  // Um NPC só (a aba NPCs da mesa): troca o bloco com o mesmo id, ou põe no fim. Não regrava o
  // Escudo inteiro, então não desfaz o que o mestre editou em outra aba.
  app.put<{ Params: { id: string; blocoId: string } }>(
    '/:id/escudo/ameacas/:blocoId',
    (request) => {
      const usuario = usuarioLogado(request);
      const { id, blocoId } = request.params;
      exigirMestreDoCaso(app, id, usuario);
      const lido = esquemaBlocoDoEscudo.safeParse(request.body);
      if (!lido.success) {
        throw new ErroDaApi(
          400,
          'DADOS_INVALIDOS',
          lido.error.issues[0]?.message ?? 'Dados inválidos.',
        );
      }
      if (lido.data.id !== blocoId) {
        throw new ErroDaApi(400, 'DADOS_INVALIDOS', 'O NPC não confere com o endereço.');
      }
      const notas = carregarNotas(app, id);
      const existe = notas.ameacas.some((a) => a.id === blocoId);
      const ameacas = existe
        ? notas.ameacas.map((a) => (a.id === blocoId ? lido.data : a))
        : [...notas.ameacas, lido.data];
      const novas = esquemaNotasDoEscudo.safeParse({ ...notas, ameacas });
      if (!novas.success) {
        throw new ErroDaApi(400, 'DADOS_INVALIDOS', 'O Escudo já tem NPCs e ameaças demais.');
      }
      const agora = new Date();
      app.db
        .insert(gmNotes)
        .values({ campaignId: id, notas: novas.data, atualizadoEm: agora })
        .onConflictDoUpdate({
          target: gmNotes.campaignId,
          set: { notas: novas.data, atualizadoEm: agora },
        })
        .run();
      return { notas: novas.data, atualizadoEm: agora.toISOString() };
    },
  );

  app.post<{ Params: { id: string }; Querystring: { cena?: string } }>(
    '/:id/escudo/comandos',
    async (request) => {
      const usuario = usuarioLogado(request);
      const { id } = request.params;
      exigirMestreDoCaso(app, id, usuario);
      const mesa = app.mesas.obter(id);
      const cena = cenaPedida(app, mesa, id, request.query.cena);
      // Uma informação descoberta, um ponto apagado ou uma pista entregue mudam as ligações.
      const comCaminhos = <T extends object>(resposta: T) => ({
        ...resposta,
        ...ligacoesDoCaso(app, mesa, id, carregarNotas(app, id)),
      });
      if (cena.aberta) {
        await aoVivo(app, mesa, usuario, request, cena.mapaId ? { cena: cena.mapaId } : {});
        return comCaminhos(daCena(usuario.id, estadoDaCena(mesa, cena)));
      }

      const validacao = validarComando(request.body);
      if (!validacao.ok) throw new ErroDaApi(400, 'DADOS_INVALIDOS', validacao.motivo);
      const destino = destinoNaCenaFechada(validacao.comando, cena.cena, mesa.estado);
      if (typeof destino === 'object') throw new ErroDaApi(400, 'CENA_FECHADA', destino.recusa);
      if (destino === 'mesa') {
        await aoVivo(app, mesa, usuario, request, {});
      } else {
        const r = mesa.aplicarNaCenaFechada(usuario, validacao.comando, cena.cena);
        if (!r.ok) throw new ErroDaApi(400, 'DADOS_INVALIDOS', r.motivo);
        // Ninguém está na cena: nada vai para a mesa, só para o banco.
        gravarMapa(app.db, r.depois);
        await limparImagens(app, request, id, r.antes, r.depois);
      }
      // A cena como ficou no banco, por cima do caso como está agora.
      return comCaminhos(
        daCena(usuario.id, estadoDaCena(mesa, cenaPedida(app, mesa, id, request.query.cena))),
      );
    },
  );
}

/** Aplica o comando na mesa, ao vivo, e manda para quem está nela. */
async function aoVivo(
  app: FastifyInstance,
  mesa: Mesa,
  usuario: { id: string },
  request: FastifyRequest,
  opcoes: { cena?: string },
) {
  const r = mesa.aplicar(usuario, request.body, opcoes);
  if (!r.ok) throw new ErroDaApi(400, 'DADOS_INVALIDOS', r.motivo);
  app.mesa.emitir({
    type: 'mesa.aplicados',
    campanhaId: mesa.campanhaId,
    eventos: r.eventos,
    antes: r.antes,
    depois: r.depois,
    cena: r.cena,
  });
  await limparImagens(app, request, mesa.campanhaId, r.antes, r.depois);
}

/**
 * Apaga as imagens de pistas que saíram. O comando já valeu: uma falha aqui vai para o log, não
 * vira 500 (que faria o mestre repetir uma edição que já aconteceu).
 */
async function limparImagens(
  app: FastifyInstance,
  request: FastifyRequest,
  campanhaId: string,
  antes: EstadoDaMesa,
  depois: EstadoDaMesa,
) {
  try {
    await limparImagensDePistasOrfas(app.db, app.config.UPLOADS_DIR, antes, depois, (n) =>
      app.mesas.usaArquivo(n),
    );
  } catch (erro) {
    request.log.error({ err: erro, campanhaId }, 'não deu para limpar imagens de pistas');
    registrarErro(erro, { metodo: request.method, url: request.url });
  }
}
