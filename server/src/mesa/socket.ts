// Socket.IO no mesmo servidor do Fastify, uma sala por campanha (`campanha:<id>`).
// O handshake confere o cookie de sessão e a participação no caso; sem as duas, não conecta.
// Cada comando passa por `Mesa.aplicar`; o autor recebe a resposta pelo ack e cada pessoa da sala
// recebe os eventos filtrados por `projetarEventos`. (O plugin fastify-socket.io parou no
// Fastify 4; ele só fazia isto: criar o Server em cima de `app.server`.)
import { and, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { Server, type Socket } from 'socket.io';
import type {
  AutenticacaoDaMesa,
  EstadoDaMesa,
  EventoDaMesa,
  EventosDoCliente,
  EventosDoServidor,
  Papel,
  RecusaDaConexao,
  RespostaDoComando,
} from '@membrana/shared';
import { campaigns, memberships } from '../db/schema.ts';
import { buscarSessao, COOKIE_DA_SESSAO, type Usuario } from '../http/auth/sessao.ts';
import { limparImagensDePistasOrfas } from '../http/uploads/imagens.ts';
import { registrarErro } from '../observabilidade.ts';
import { criarBalde } from './limite.ts';
import { type Mesa } from './Mesa.ts';
import { estadoPara, eventosPara, type Espectador } from './projecao.ts';

interface DadosDaConexao {
  usuario: Usuario;
  papel: Papel;
  personagemId: string | null;
  campanhaId: string;
}

type Conexao = Socket<EventosDoCliente, EventosDoServidor, Record<string, never>, DadosDaConexao>;
export type ServidorDaMesa = Server<
  EventosDoCliente,
  EventosDoServidor,
  Record<string, never>,
  DadosDaConexao
>;

export const salaDa = (campanhaId: string) => `campanha:${campanhaId}`;

const espectador = ({ usuario, papel, personagemId }: DadosDaConexao): Espectador => ({
  id: usuario.id,
  papel,
  personagemId,
});

/** O erro do `connect_error`: o cliente lê `erro.data.codigo` e `erro.data.mensagem`. */
function recusa(codigo: RecusaDaConexao['codigo'], mensagem: string) {
  const erro = new Error(mensagem) as Error & { data: RecusaDaConexao };
  erro.data = { codigo, mensagem };
  return erro;
}

function campanhaPedida(auth: unknown): string | null {
  if (typeof auth !== 'object' || auth === null) return null;
  const { campanhaId } = auth as Partial<AutenticacaoDaMesa>;
  return typeof campanhaId === 'string' && campanhaId.length > 0 && campanhaId.length <= 40
    ? campanhaId
    : null;
}

export function ligarMesaAoVivo(app: FastifyInstance): ServidorDaMesa {
  const io: ServidorDaMesa = new Server(app.server, { serveClient: false });
  const origemDoApp = new URL(app.config.BASE_URL).origin;

  io.use((socket, proximo) => {
    // Navegador sempre manda Origin numa conexão de outro site: só aceita a do próprio app.
    const origem = socket.handshake.headers.origin;
    if (origem !== undefined && origem !== origemDoApp) {
      proximo(recusa('ORIGEM_INVALIDA', 'Conexão recusada.'));
      return;
    }

    const cookies = app.parseCookie(socket.handshake.headers.cookie ?? '');
    const token = cookies[COOKIE_DA_SESSAO];
    const usuario = token ? buscarSessao(app.db, token) : null;
    if (!usuario) {
      proximo(recusa('NAO_AUTENTICADO', 'Entre na sua conta para continuar.'));
      return;
    }

    // Quem não participa recebe o mesmo que um caso que não existe: não fica sabendo que existe.
    const campanhaId = campanhaPedida(socket.handshake.auth);
    const participacao =
      campanhaId &&
      app.db
        .select({ papel: memberships.papel, personagemId: memberships.characterId })
        .from(memberships)
        .innerJoin(campaigns, eq(campaigns.id, memberships.campaignId))
        .where(and(eq(memberships.campaignId, campanhaId), eq(memberships.userId, usuario.id)))
        .get();
    if (!campanhaId || !participacao) {
      proximo(recusa('CASO_NAO_ENCONTRADO', 'Não encontramos este caso.'));
      return;
    }

    socket.data = { usuario, campanhaId, ...participacao };
    proximo();
  });

  /** Manda os eventos a cada pessoa da sala, cada uma com a sua projeção. */
  function transmitir(
    campanhaId: string,
    eventos: readonly EventoDaMesa[],
    antes: EstadoDaMesa,
    depois: EstadoDaMesa,
    /** Quem mandou o comando: não recebe de volta o próprio arrasto (já vê o movimento na tela). */
    autor?: string,
    /** A cena do comando (grupo dividido, #233): os eventos dela vão a quem está nela. */
    cena: string | null = null,
  ) {
    const ids = io.sockets.adapter.rooms.get(salaDa(campanhaId));
    if (!ids) return;
    for (const id of ids) {
      const conexao = io.sockets.sockets.get(id);
      if (!conexao) continue;
      for (const evento of eventosPara(espectador(conexao.data), eventos, antes, depois, cena)) {
        // Arrasto não volta para quem está arrastando (já vê na tela); pulso volta para todos.
        if (id === autor && (evento.type === 'token.dragging' || evento.type === 'prop.dragging')) {
          continue;
        }
        conexao.emit('evt', evento);
      }
    }
  }

  function avisarPresenca(mesa: Mesa) {
    const online = app.presenca.online(mesa.campanhaId);
    transmitir(
      mesa.campanhaId,
      [mesa.carimbar({ type: 'presence.changed', online })],
      mesa.estado,
      mesa.estado,
    );
  }

  io.on('connection', (conexao: Conexao) => {
    const { usuario, campanhaId, papel, personagemId } = conexao.data;
    const mesa = app.mesas.obter(campanhaId);
    void conexao.join(salaDa(campanhaId));
    app.presenca.entrar(campanhaId, conexao.id, {
      id: usuario.id,
      nome: usuario.nome,
      papel,
      personagemId,
    });

    // Ao entrar (e ao voltar de uma queda): o estado completo, do jeito que esta pessoa pode ver.
    conexao.emit('evt', {
      type: 'mesa.estado',
      estado: estadoPara(espectador(conexao.data), mesa.estado),
      seq: mesa.seq,
    });
    avisarPresenca(mesa);
    app.mesa.emitir({ type: 'mesa.entrou', campanhaId, userId: usuario.id });

    const balde = criarBalde();
    conexao.on('cmd', (comando: unknown, responder: unknown) => {
      const responda =
        typeof responder === 'function'
          ? (responder as (resposta: RespostaDoComando) => void)
          : () => undefined;
      if (!balde.tirar()) {
        responda({ ok: false, motivo: 'Muitas ações seguidas. Espere um instante.' });
        return;
      }
      let resultado;
      try {
        resultado = mesa.aplicar(usuario, comando);
      } catch (erro) {
        app.log.error({ err: erro, campanhaId }, 'comando da mesa falhou');
        registrarErro(erro, { metodo: 'WS', url: '/mesa/cmd' });
        responda({ ok: false, motivo: 'Algo deu errado do nosso lado. Tente de novo.' });
        return;
      }
      if (!resultado.ok) {
        responda({ ok: false, motivo: resultado.motivo });
        return;
      }
      responda({ ok: true });
      transmitir(
        campanhaId,
        resultado.eventos,
        resultado.antes,
        resultado.depois,
        conexao.id,
        resultado.cena,
      );
      app.mesa.emitir({
        type: 'mesa.comando',
        campanhaId,
        autorId: usuario.id,
        eventos: resultado.eventos,
      });
      // Limpeza em segundo plano: uma falha (disco, permissão) vai para o log e o Sentry. Sem o
      // `catch`, a rejeição sem tratamento derrubaria o processo e a mesa de todos os casos.
      limparImagensDePistasOrfas(
        app.db,
        app.config.UPLOADS_DIR,
        resultado.antes,
        resultado.depois,
        (n) => app.mesas.usaArquivo(n),
      ).catch((erro: unknown) => {
        app.log.error({ err: erro, campanhaId }, 'não deu para limpar imagens de pistas');
        registrarErro(erro, { metodo: 'WS', url: '/mesa/limpeza' });
      });
    });

    conexao.on('disconnect', () => {
      app.presenca.sair(campanhaId, conexao.id);
      avisarPresenca(mesa);
    });
  });

  // Mudanças que nascem nas rotas HTTP (uma ficha editada) vão para a sala, se houver alguém.
  // Caso excluído: avisa a sala e fecha as conexões ("o servidor desconectou você": o cliente não
  // tenta voltar, porque não há mais mesa).
  /** Relê o papel e o personagem de `userId` no caso e manda o estado de novo às conexões dele. */
  function atualizarMembro(campanhaId: string, userId: string) {
    const mesa = app.mesas.existente(campanhaId);
    const ids = io.sockets.adapter.rooms.get(salaDa(campanhaId));
    if (!mesa || !ids) return;
    const participacao = app.db
      .select({ papel: memberships.papel, personagemId: memberships.characterId })
      .from(memberships)
      .where(and(eq(memberships.campaignId, campanhaId), eq(memberships.userId, userId)))
      .get();
    if (!participacao) return;
    for (const id of ids) {
      const conexao = io.sockets.sockets.get(id);
      if (conexao?.data.usuario.id !== userId) continue;
      conexao.data = { ...conexao.data, ...participacao };
      app.presenca.entrar(campanhaId, id, {
        id: userId,
        nome: conexao.data.usuario.nome,
        ...participacao,
      });
      conexao.emit('evt', {
        type: 'mesa.estado',
        estado: estadoPara(espectador(conexao.data), mesa.estado),
        seq: mesa.seq,
      });
    }
    avisarPresenca(mesa);
  }

  const pararDeOuvir = app.mesa.ouvir((evento) => {
    // Avisos só para o servidor (o Mestre do treino): a sala já recebeu o que importa.
    if (evento.type === 'mesa.comando' || evento.type === 'mesa.entrou') return;
    const sala = salaDa(evento.campanhaId);
    if (!io.sockets.adapter.rooms.has(sala)) return;
    if (evento.type === 'mesa.aplicados') {
      transmitir(
        evento.campanhaId,
        evento.eventos,
        evento.antes,
        evento.depois,
        undefined,
        evento.cena ?? null,
      );
      return;
    }
    if (evento.type === 'membro.mudou') {
      atualizarMembro(evento.campanhaId, evento.userId);
      return;
    }
    // Com alguém na sala, a mesa já está em memória (a conexão a abriu).
    const mesa = app.mesas.existente(evento.campanhaId);
    if (!mesa) return;
    transmitir(evento.campanhaId, [mesa.carimbar(evento)], mesa.estado, mesa.estado);
    if (evento.type === 'campaign.deleted') io.in(sala).disconnectSockets(true);
  });

  // Conexões abertas seguram o servidor HTTP: ao fechar, derruba todas antes do Fastify parar.
  // Fecha só o transporte, sem o "servidor desconectou você": assim o cliente tenta reconectar
  // sozinho e volta quando o serviço subir de novo (num deploy, segundos depois).
  // (`io.close()` fecharia o servidor HTTP também, que é do Fastify.)
  app.addHook('preClose', (pronto) => {
    pararDeOuvir();
    io.engine.close();
    pronto();
  });

  return io;
}
