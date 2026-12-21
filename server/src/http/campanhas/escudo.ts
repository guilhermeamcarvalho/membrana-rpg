// Rotas do Escudo do mestre (#82, #83, #87): lê e edita salas, POIs e pistas usando a mesma
// `Mesa` em memória, então qualquer edição aqui vai na hora para quem está na mesa ao vivo.
import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import {
  esquemaBlocoDoEscudo,
  esquemaNotasDoEscudo,
  modeloPadraoDoEscudo,
  podeEditarCampanha,
  type NotasDoEscudo,
} from '@membrana/shared';
import { gmNotes, maps } from '../../db/schema.ts';
import { grupoNoEscudo, personagensNaMesa } from '../../mesa/dados.ts';
import { projetarEstado } from '../../mesa/projecao.ts';
import { usuarioLogado } from '../auth/sessao.ts';
import { ErroDaApi } from '../erros.ts';
import { registrarErro } from '../../observabilidade.ts';
import { limparImagensDePistasOrfas } from '../uploads/imagens.ts';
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

export function rotaEscudo(app: FastifyInstance) {
  app.get<{ Params: { id: string } }>('/:id/escudo', (request) => {
    const usuario = usuarioLogado(request);
    const { campanha } = exigirMestreDoCaso(app, request.params.id, usuario);
    const mesa = app.mesas.obter(request.params.id);
    const visao = projetarEstado(
      { id: usuario.id, papel: 'mestre', personagemId: null },
      mesa.estado,
    );
    const mapasDoCaso = app.db
      .select({ id: maps.id, nome: maps.nome })
      .from(maps)
      .where(eq(maps.campaignId, campanha.id))
      .all();
    return {
      campanha: { id: campanha.id, nome: campanha.nome },
      mapa: visao.mapa,
      mapas: mapasDoCaso,
      salas: visao.salas ?? [],
      pois: visao.pois,
      pistas: visao.pistas,
      pistasDoCaso: visao.pistasDoCaso ?? [],
      inventario: visao.inventario,
      personagens: personagensNaMesa(app.db, campanha.id),
      grupo: grupoNoEscudo(app.db, campanha.id),
      notas: carregarNotas(app, campanha.id),
    };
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
    return { notas: lido.data, atualizadoEm: agora.toISOString() };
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

  app.post<{ Params: { id: string } }>('/:id/escudo/comandos', async (request) => {
    const usuario = usuarioLogado(request);
    const { id } = request.params;
    exigirMestreDoCaso(app, id, usuario);
    const mesa = app.mesas.obter(id);
    const r = mesa.aplicar(usuario, request.body);
    if (!r.ok) throw new ErroDaApi(400, 'DADOS_INVALIDOS', r.motivo);
    app.mesa.emitir({
      type: 'mesa.aplicados',
      campanhaId: id,
      eventos: r.eventos,
      antes: r.antes,
      depois: r.depois,
      cena: r.cena,
    });
    // O comando já valeu e foi para a mesa: uma falha na limpeza vai para o log, não vira 500
    // (que faria o mestre repetir uma edição que já aconteceu).
    try {
      await limparImagensDePistasOrfas(app.db, app.config.UPLOADS_DIR, r.antes, r.depois, (n) =>
        app.mesas.usaArquivo(n),
      );
    } catch (erro) {
      request.log.error({ err: erro, campanhaId: id }, 'não deu para limpar imagens de pistas');
      registrarErro(erro, { metodo: request.method, url: request.url });
    }
    const visao = projetarEstado(
      { id: usuario.id, papel: 'mestre', personagemId: null },
      mesa.estado,
    );
    return {
      mapa: visao.mapa,
      salas: visao.salas ?? [],
      pois: visao.pois,
      pistas: visao.pistas,
      pistasDoCaso: visao.pistasDoCaso ?? [],
      inventario: visao.inventario,
    };
  });
}
