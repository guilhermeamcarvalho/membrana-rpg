// Passagens entre cenas (#230): o mestre põe no mapa um ponto ou desenha uma área (uma fachada, a
// porta de uma casa) que leva a outra cena do caso. Atravessar põe a cena de destino na mesa (para
// todos) e, se a passagem trouxer o grupo, os tokens dos personagens aparecem na chegada.
// O jogador atravessa sozinho só a passagem livre que ele vê; na de pedir, pede, e o mestre aceita
// (atravessa com o grupo) ou recusa (só quem pediu fica sabendo). A oculta nem chega a ele.
// A passagem pode ter tranca: enquanto ela não abre (destrancar, arrombar ou a chave do mestre),
// ninguém atravessa nem pede para atravessar.
import {
  criarEstadoDaTranca,
  podeConduzirMesa,
  sobBreu,
  type ConfigDaTranca,
  type EventoDaMesaSemSeq,
  type PassagemNaMesa,
  type PedidoDePassagem,
  type Ponto,
} from '@membrana/shared';
import { novoId } from '../../db/ids.ts';
import { exigirMapa, Recusa, type Contexto, type Tratadores } from './contexto.ts';
import { atravessarDividido, grupoDividido } from './grupo-dividido.ts';
import { ativarMapa } from './mapa.ts';
import { trazerGrupoPara } from './tokens.ts';
import { arrombar, destrancar, mexerNaTranca, type DonoDaTranca } from './tranca.ts';

const NAO_EXISTE = 'Essa passagem não existe nesta cena.';

type Tamanho = { largura: number; altura: number };

function exigirMestre(ctx: Contexto) {
  if (!podeConduzirMesa(ctx.quem, ctx.campanha)) {
    throw new Recusa('Só o mestre mexe nas passagens.');
  }
}

function dentroDe(ponto: Ponto, mapa: Tamanho): Ponto {
  return {
    x: Math.min(mapa.largura, Math.max(0, ponto.x)),
    y: Math.min(mapa.altura, Math.max(0, ponto.y)),
  };
}

/** O meio da área: onde fica o desenho da passagem e de onde vale o breu. */
export function centroDaArea(area: readonly Ponto[]): Ponto {
  const soma = area.reduce((s, p) => ({ x: s.x + p.x, y: s.y + p.y }), { x: 0, y: 0 });
  return { x: soma.x / area.length, y: soma.y / area.length };
}

/** A área dentro do mapa, com o centro dela. */
function areaNoMapa(area: readonly Ponto[], mapa: Tamanho) {
  const dentro = area.map((p) => dentroDe(p, mapa));
  return { area: dentro, ...centroDaArea(dentro) };
}

function acharPassagem(ctx: Contexto, passagemId: string): PassagemNaMesa {
  const passagem = ctx.estado.passagens.find((p) => p.id === passagemId);
  if (!passagem) throw new Recusa(NAO_EXISTE);
  return passagem;
}

/** A cena de destino, conferida: outra cena, deste caso, que ainda existe. */
function exigirDestino(ctx: Contexto, destinoMapaId: string) {
  if (destinoMapaId === ctx.estado.mapa?.id) {
    throw new Recusa('A passagem leva a outra cena, não a esta.');
  }
  const destino = ctx.mapa(destinoMapaId);
  if (!destino) throw new Recusa('Essa cena não existe mais.');
  return destino;
}

/** Para o jogador, a passagem escondida ou sob o breu não existe: nem a recusa diz o contrário. */
function exigirVisivel(ctx: Contexto, passagem: PassagemNaMesa) {
  if (passagem.oculto || sobBreu(ctx.estado.breu, passagem)) throw new Recusa(NAO_EXISTE);
}

/** Trancada, ninguém passa: o jogador destranca ou arromba; o mestre também tem a chave. */
function exigirDestrancada(ctx: Contexto, passagem: PassagemNaMesa) {
  if (!passagem.tranca || passagem.estadoTranca?.aberta) return;
  throw new Recusa(
    podeConduzirMesa(ctx.quem, ctx.campanha)
      ? 'A passagem está trancada: abra com a chave antes de atravessar.'
      : 'A passagem está trancada: destranque ou arrombe antes de atravessar.',
  );
}

/** O jogador atravessa sozinho só a passagem livre (e aberta) que ele vê. */
function conferirAcesso(ctx: Contexto, passagem: PassagemNaMesa) {
  const mestre = podeConduzirMesa(ctx.quem, ctx.campanha);
  if (!mestre) exigirVisivel(ctx, passagem);
  exigirDestrancada(ctx, passagem);
  if (mestre) return;
  if (passagem.acesso === 'mestre') throw new Recusa('Só o mestre abre esta passagem.');
  if (passagem.acesso === 'pedir') {
    throw new Recusa('Peça ao mestre para atravessar esta passagem.');
  }
}

/** A tranca da passagem; para o jogador, só a que ele vê. */
function trancaDaPassagem(ctx: Contexto, passagemId: string): DonoDaTranca {
  exigirMapa(ctx);
  const passagem = acharPassagem(ctx, passagemId);
  if (!podeConduzirMesa(ctx.quem, ctx.campanha)) exigirVisivel(ctx, passagem);
  const config = passagem.tranca;
  if (!config) throw new Recusa('Esta passagem não tem tranca.');
  return {
    config,
    atual: passagem.estadoTranca ?? criarEstadoDaTranca(config, ctx.sorteio),
    guardar: (estado) => {
      passagem.estadoTranca = estado;
    },
    mudou: () => ({ type: 'portal.changed', passagemId: passagem.id, passagem }),
    registro: (estado, motivo) => ({
      type: 'portal.lockChanged',
      passagemId: passagem.id,
      rotulo: passagem.rotulo,
      estado,
      motivo,
      autorId: ctx.quem.id,
      em: new Date().toISOString(),
    }),
  };
}

/** Pôr, trocar ou tirar a tranca. A mesma configuração de antes não sorteia senha nova. */
function trocarTranca(ctx: Contexto, passagem: PassagemNaMesa, tranca: ConfigDaTranca | null) {
  if (!tranca) {
    passagem.tranca = null;
    passagem.estadoTranca = null;
    return;
  }
  if (passagem.tranca && JSON.stringify(passagem.tranca) === JSON.stringify(tranca)) return;
  passagem.tranca = tranca;
  passagem.estadoTranca = criarEstadoDaTranca(tranca, ctx.sorteio);
}

function pedidosDe(ctx: Contexto): PedidoDePassagem[] {
  ctx.estado.pedidosDePassagem ??= [];
  return ctx.estado.pedidosDePassagem;
}

/**
 * Atravessa: a cena de destino vai para a mesa e, se a passagem trouxer o grupo, os tokens vão
 * para a chegada. Quem chama confere a permissão.
 */
function atravessar(
  ctx: Contexto,
  passagem: PassagemNaMesa,
  /** Quem atravessa, com o grupo dividido (#233): só essa pessoa muda de cena. */
  quem: string,
): EventoDaMesaSemSeq[] {
  if (grupoDividido(ctx)) {
    exigirDestino(ctx, passagem.destinoMapaId);
    return atravessarDividido(ctx, passagem, quem);
  }
  const origem = exigirMapa(ctx);
  const eventos = ativarMapa(ctx, passagem.destinoMapaId);
  const destino = exigirMapa(ctx);
  if (!passagem.trazerGrupo || ctx.grupo().length === 0) return eventos;
  // A chegada: a marcada na passagem; sem ela, a passagem de lá que volta para cá; sem essa,
  // o meio do mapa.
  const volta = ctx.estado.passagens.find((p) => p.destinoMapaId === origem.id);
  const chegada = dentroDe(
    passagem.chegada ?? volta ?? { x: destino.largura / 2, y: destino.altura / 2 },
    destino,
  );
  return [...eventos, ...trazerGrupoPara(ctx, chegada)];
}

export const tratadoresDePassagens: Tratadores = {
  'portal.create'(
    ctx,
    { destinoMapaId, rotulo, icone, x, y, area, acesso, oculto, trazerGrupo, tranca, criarVolta },
  ) {
    exigirMestre(ctx);
    const mapa = exigirMapa(ctx);
    const destino = exigirDestino(ctx, destinoMapaId);
    const lugar = area
      ? areaNoMapa(area, mapa)
      : { area: null, ...dentroDe({ x: x ?? 0, y: y ?? 0 }, mapa) };
    const passagem: PassagemNaMesa = {
      id: novoId('prt'),
      destinoMapaId,
      rotulo,
      icone: icone ?? 'porta',
      ...lugar,
      chegada: null,
      trazerGrupo: trazerGrupo ?? true,
      oculto: oculto ?? false,
      acesso: acesso ?? 'mestre',
      tranca: null,
      estadoTranca: null,
    };
    if (criarVolta) {
      // A volta é um ponto no meio da outra cena (o mestre ajusta quando estiver lá). Uma chega
      // na outra: atravessar e voltar deixa o grupo onde estava.
      const volta: PassagemNaMesa = {
        ...passagem,
        id: novoId('prt'),
        destinoMapaId: mapa.id,
        rotulo: `Voltar para ${mapa.nome}`.slice(0, 60).trim(),
        x: destino.mapa.largura / 2,
        y: destino.mapa.altura / 2,
        area: null,
        chegada: { x: passagem.x, y: passagem.y },
        // A tranca fica do lado de cá: de lá, a porta abre por dentro.
      };
      passagem.chegada = { x: volta.x, y: volta.y };
      if (!ctx.gravarPassagemEm?.(destino.mapa.id, volta)) {
        throw new Recusa('Não deu para criar a passagem de volta.');
      }
    }
    if (tranca) trocarTranca(ctx, passagem, tranca);
    ctx.estado.passagens.push(passagem);
    return [{ type: 'portal.changed', passagemId: passagem.id, passagem }];
  },

  'portal.update'(
    ctx,
    {
      passagemId,
      destinoMapaId,
      rotulo,
      icone,
      x,
      y,
      area,
      chegada,
      acesso,
      oculto,
      trazerGrupo,
      tranca,
    },
  ) {
    exigirMestre(ctx);
    const mapa = exigirMapa(ctx);
    const passagem = acharPassagem(ctx, passagemId);
    if (destinoMapaId !== undefined && destinoMapaId !== passagem.destinoMapaId) {
      exigirDestino(ctx, destinoMapaId);
      passagem.destinoMapaId = destinoMapaId;
      // A chegada era de outra cena: volta ao padrão.
      if (chegada === undefined) passagem.chegada = null;
    }
    if (rotulo !== undefined) passagem.rotulo = rotulo;
    if (icone !== undefined) passagem.icone = icone;
    if (area !== undefined) {
      if (!passagem.area) throw new Recusa('Esta passagem é um ponto: mova o ponto no mapa.');
      Object.assign(passagem, areaNoMapa(area, mapa));
    } else if (x !== undefined || y !== undefined) {
      const centro = dentroDe({ x: x ?? passagem.x, y: y ?? passagem.y }, mapa);
      if (passagem.area) {
        // Arrastar a área inteira: todos os pontos andam o mesmo tanto que o centro.
        const [dx, dy] = [centro.x - passagem.x, centro.y - passagem.y];
        const movida = passagem.area.map((p) => ({ x: p.x + dx, y: p.y + dy }));
        Object.assign(passagem, areaNoMapa(movida, mapa));
      } else {
        Object.assign(passagem, centro);
      }
    }
    if (chegada !== undefined) passagem.chegada = chegada;
    if (acesso !== undefined) passagem.acesso = acesso;
    if (oculto !== undefined) passagem.oculto = oculto;
    if (trazerGrupo !== undefined) passagem.trazerGrupo = trazerGrupo;
    if (tranca !== undefined) trocarTranca(ctx, passagem, tranca);
    return [{ type: 'portal.changed', passagemId, passagem }];
  },

  'portal.delete'(ctx, { passagemId }) {
    exigirMestre(ctx);
    exigirMapa(ctx);
    acharPassagem(ctx, passagemId);
    ctx.estado.passagens = ctx.estado.passagens.filter((p) => p.id !== passagemId);
    const eventos: EventoDaMesaSemSeq[] = [{ type: 'portal.changed', passagemId, passagem: null }];
    // Os pedidos para atravessar a passagem apagada não têm mais o que esperar.
    const pedidos = pedidosDe(ctx);
    const restantes = pedidos.filter((p) => p.passagemId !== passagemId);
    if (restantes.length !== pedidos.length) {
      ctx.estado.pedidosDePassagem = restantes;
      eventos.push({ type: 'portal.requestsChanged', pedidos: restantes });
    }
    return eventos;
  },

  'portal.enter'(ctx, { passagemId }) {
    exigirMapa(ctx);
    const passagem = acharPassagem(ctx, passagemId);
    conferirAcesso(ctx, passagem);
    return atravessar(ctx, passagem, ctx.quem.id);
  },

  'portal.request'(ctx, { passagemId }) {
    exigirMapa(ctx);
    if (podeConduzirMesa(ctx.quem, ctx.campanha)) {
      throw new Recusa('O mestre atravessa direto, sem pedir.');
    }
    const passagem = acharPassagem(ctx, passagemId);
    exigirVisivel(ctx, passagem);
    exigirDestrancada(ctx, passagem);
    if (passagem.acesso === 'mestre') throw new Recusa('Só o mestre abre esta passagem.');
    if (passagem.acesso === 'livre') throw new Recusa('Esta passagem é livre: atravesse direto.');
    const pedidos = pedidosDe(ctx);
    if (pedidos.some((p) => p.passagemId === passagemId && p.autorId === ctx.quem.id)) {
      throw new Recusa('Você já pediu para atravessar. Espere o mestre.');
    }
    pedidos.push({
      id: novoId('ppd'),
      passagemId,
      rotulo: passagem.rotulo,
      autorId: ctx.quem.id,
      em: new Date().toISOString(),
    });
    return [{ type: 'portal.requestsChanged', pedidos }];
  },

  'portal.resolveRequest'(ctx, { pedidoId, aceitar }) {
    exigirMestre(ctx);
    exigirMapa(ctx);
    const pedidos = pedidosDe(ctx);
    const pedido = pedidos.find((p) => p.id === pedidoId);
    if (!pedido) throw new Recusa('Esse pedido não está mais esperando.');

    if (aceitar) {
      const passagem = acharPassagem(ctx, pedido.passagemId);
      exigirDestrancada(ctx, passagem);
      // A troca de cena leva os pedidos junto (eram desta cena): o `mesa.estado` avisa todos.
      return atravessar(ctx, passagem, pedido.autorId);
    }

    const restantes = pedidos.filter((p) => p.id !== pedidoId);
    ctx.estado.pedidosDePassagem = restantes;
    return [
      { type: 'portal.requestsChanged', pedidos: restantes },
      {
        type: 'chat.message',
        id: novoId('msg'),
        autorId: ctx.quem.id,
        texto: `O mestre não abriu a passagem ${pedido.rotulo} agora.`,
        para: pedido.autorId,
        narracao: false,
        em: new Date().toISOString(),
      },
    ];
  },

  'portal.lock'(ctx, { passagemId, acao }) {
    exigirMestre(ctx);
    return mexerNaTranca(trancaDaPassagem(ctx, passagemId), acao, ctx.sorteio);
  },

  'portal.unlock'(ctx, { passagemId, personagemId, palpite }) {
    return destrancar(ctx, trancaDaPassagem(ctx, passagemId), palpite, personagemId);
  },

  'portal.force'(ctx, { passagemId, personagemId }) {
    return arrombar(ctx, trancaDaPassagem(ctx, passagemId), personagemId);
  },
};
