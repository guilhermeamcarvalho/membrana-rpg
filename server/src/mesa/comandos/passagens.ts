// Passagens entre cenas (#230): o mestre põe no mapa um ponto que leva a outra cena do caso.
// Atravessar põe a cena de destino na mesa (para todos) e, se a passagem trouxer o grupo, os tokens
// dos personagens aparecem na chegada. O jogador só atravessa a passagem livre que ele vê; a oculta
// nem chega a ele (projeção).
import {
  podeConduzirMesa,
  sobBreu,
  type EventoDaMesaSemSeq,
  type PassagemNaMesa,
  type Ponto,
} from '@membrana/shared';
import { novoId } from '../../db/ids.ts';
import { exigirMapa, Recusa, type Contexto, type Tratadores } from './contexto.ts';
import { ativarMapa } from './mapa.ts';
import { trazerGrupoPara } from './tokens.ts';

const NAO_EXISTE = 'Essa passagem não existe nesta cena.';

function exigirMestre(ctx: Contexto) {
  if (!podeConduzirMesa(ctx.quem, ctx.campanha)) {
    throw new Recusa('Só o mestre mexe nas passagens.');
  }
}

function dentroDe(ponto: Ponto, mapa: { largura: number; altura: number }): Ponto {
  return {
    x: Math.min(mapa.largura, Math.max(0, ponto.x)),
    y: Math.min(mapa.altura, Math.max(0, ponto.y)),
  };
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

/** O jogador atravessa só a passagem livre que ele vê. A oculta, para ele, não existe. */
function conferirAcesso(ctx: Contexto, passagem: PassagemNaMesa) {
  if (podeConduzirMesa(ctx.quem, ctx.campanha)) return;
  if (passagem.oculto || sobBreu(ctx.estado.breu, passagem)) throw new Recusa(NAO_EXISTE);
  if (passagem.acesso === 'mestre') throw new Recusa('Só o mestre abre esta passagem.');
  if (passagem.acesso === 'pedir') {
    throw new Recusa('Peça ao mestre para atravessar esta passagem.');
  }
}

export const tratadoresDePassagens: Tratadores = {
  'portal.create'(
    ctx,
    { destinoMapaId, rotulo, icone, x, y, acesso, oculto, trazerGrupo, criarVolta },
  ) {
    exigirMestre(ctx);
    const mapa = exigirMapa(ctx);
    const destino = exigirDestino(ctx, destinoMapaId);
    const passagem: PassagemNaMesa = {
      id: novoId('prt'),
      destinoMapaId,
      rotulo,
      icone: icone ?? 'porta',
      ...dentroDe({ x, y }, mapa),
      chegada: null,
      trazerGrupo: trazerGrupo ?? true,
      oculto: oculto ?? false,
      acesso: acesso ?? 'mestre',
    };
    if (criarVolta) {
      // A volta fica no meio da outra cena (o mestre ajusta quando estiver lá). Uma chega na
      // outra: atravessar e voltar deixa o grupo onde estava.
      const volta: PassagemNaMesa = {
        ...passagem,
        id: novoId('prt'),
        destinoMapaId: mapa.id,
        rotulo: `Voltar para ${mapa.nome}`.slice(0, 60).trim(),
        x: destino.mapa.largura / 2,
        y: destino.mapa.altura / 2,
        chegada: { x: passagem.x, y: passagem.y },
      };
      passagem.chegada = { x: volta.x, y: volta.y };
      if (!ctx.gravarPassagemEm?.(destino.mapa.id, volta)) {
        throw new Recusa('Não deu para criar a passagem de volta.');
      }
    }
    ctx.estado.passagens.push(passagem);
    return [{ type: 'portal.changed', passagemId: passagem.id, passagem }];
  },

  'portal.update'(
    ctx,
    { passagemId, destinoMapaId, rotulo, icone, x, y, chegada, acesso, oculto, trazerGrupo },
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
    if (x !== undefined || y !== undefined) {
      Object.assign(passagem, dentroDe({ x: x ?? passagem.x, y: y ?? passagem.y }, mapa));
    }
    if (chegada !== undefined) passagem.chegada = chegada;
    if (acesso !== undefined) passagem.acesso = acesso;
    if (oculto !== undefined) passagem.oculto = oculto;
    if (trazerGrupo !== undefined) passagem.trazerGrupo = trazerGrupo;
    return [{ type: 'portal.changed', passagemId, passagem }];
  },

  'portal.delete'(ctx, { passagemId }) {
    exigirMestre(ctx);
    exigirMapa(ctx);
    acharPassagem(ctx, passagemId);
    ctx.estado.passagens = ctx.estado.passagens.filter((p) => p.id !== passagemId);
    return [{ type: 'portal.changed', passagemId, passagem: null }];
  },

  'portal.enter'(ctx, { passagemId }) {
    const origem = exigirMapa(ctx);
    const passagem = acharPassagem(ctx, passagemId);
    conferirAcesso(ctx, passagem);
    const eventos: EventoDaMesaSemSeq[] = ativarMapa(ctx, passagem.destinoMapaId);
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
  },
};
