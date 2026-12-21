// Mapa: o mestre troca o mapa da mesa (para todos ao mesmo tempo) e ajusta a grade do ativo.
// Na troca, o mapa que sai é gravado antes (Mesa.ts) e o que entra vem do banco, com os tokens,
// os props, o breu e a névoa por área dele. A névoa geral também: cada cena lembra a sua (#229),
// e a que não tem uma (as de antes) deixa a névoa como está.
import { nomeDoAmbiente, podeConduzirMesa, type EventoDaMesaSemSeq } from '@membrana/shared';
import { novaCena } from './cena.ts';
import { grupoDividido, mestreVaiPara } from './grupo-dividido.ts';
import { exigirMapa, Recusa, type Contexto, type Tratadores } from './contexto.ts';

function exigirMestre(ctx: Contexto) {
  if (!podeConduzirMesa(ctx.quem, ctx.campanha)) throw new Recusa('Só o mestre mexe no mapa.');
}

/**
 * Põe a cena na mesa, com tudo o que está sobre ela. Quem chama confere a permissão (o mestre no
 * `map.activate`; a passagem no `portal.enter`).
 */
export function ativarMapa(ctx: Contexto, mapaId: string): EventoDaMesaSemSeq[] {
  // Já é o mapa da mesa: nada a trocar (e reler do banco perderia o que ainda não foi salvo).
  if (ctx.estado.mapa?.id === mapaId) return [];
  const conteudo = ctx.mapa(mapaId);
  if (!conteudo) throw new Recusa('Esse mapa não existe mais.');
  ctx.estado.mapa = conteudo.mapa;
  ctx.estado.tokens = conteudo.tokens;
  ctx.estado.props = conteudo.props;
  ctx.estado.breu = conteudo.breu;
  ctx.estado.nevoaAreas = conteudo.nevoaAreas;
  if (conteudo.nevoa !== null) ctx.estado.nevoa = conteudo.nevoa;
  ctx.estado.salas = conteudo.salas;
  ctx.estado.pois = conteudo.pois;
  ctx.estado.passagens = conteudo.passagens;
  ctx.estado.portas = conteudo.portas;
  ctx.estado.itensNoChao = conteudo.itensNoChao;
  ctx.estado.pistas = conteudo.pistas;
  // Os pedidos para atravessar eram das passagens da cena que saiu. Vão embora sem evento: o
  // `mesa.estado` que segue a troca já leva a lista vazia.
  ctx.estado.pedidosDePassagem = [];
  // Os moldes de área eram do mapa que saiu (issue 238); também vão no `mesa.estado` que segue.
  ctx.estado.moldes = [];
  // Mapa novo é cena nova: Recapitular e Compartilhar voltam a valer (RF-34).
  const eventos: EventoDaMesaSemSeq[] = [
    { type: 'map.activated', mapa: conteudo.mapa },
    ...novaCena(ctx),
  ];
  // Se a cena define um ambiente e a trilha já está ligada, troca mantendo o volume da mesa (#231).
  if (conteudo.ambiente && ctx.estado.trilha && ctx.estado.trilha.faixaId !== conteudo.ambiente) {
    const trilha = {
      faixaId: conteudo.ambiente,
      nome: nomeDoAmbiente(conteudo.ambiente) ?? 'Trilha',
      arquivo: null,
      volume: ctx.estado.trilha.volume,
      iniciadaEm: new Date().toISOString(),
    };
    ctx.estado.trilha = trilha;
    eventos.push({ type: 'audio.changed', trilha });
  }
  return eventos;
}

export const tratadoresDoMapa: Tratadores = {
  'map.activate'(ctx, { mapaId }) {
    exigirMestre(ctx);
    // Com o grupo dividido, só a visão do mestre muda: os jogadores ficam onde estão (#233).
    if (grupoDividido(ctx)) return mestreVaiPara(ctx, mapaId);
    return ativarMapa(ctx, mapaId);
  },

  'map.update'(ctx, { nome, tipo, paiNome, ambiente }) {
    exigirMestre(ctx);
    const mapa = exigirMapa(ctx);
    if (nome !== undefined) mapa.nome = nome;
    if (tipo !== undefined) mapa.tipo = tipo;
    if (paiNome !== undefined) mapa.paiNome = paiNome;
    if (ambiente !== undefined) mapa.ambiente = ambiente;
    return [{ type: 'map.changed', mapa }];
  },

  'map.grid'(ctx, { grade }) {
    exigirMestre(ctx);
    const mapa = exigirMapa(ctx);
    mapa.grade = grade;
    return [{ type: 'map.changed', mapa }];
  },

  'board.ping'(ctx, { x, y, puxarCamera }) {
    const mapa = exigirMapa(ctx);
    if (puxarCamera && !podeConduzirMesa(ctx.quem, ctx.campanha)) {
      throw new Recusa('Só o mestre puxa a câmera de todos.');
    }
    return [
      {
        type: 'board.pinged',
        autorId: ctx.quem.id,
        x: Math.min(mapa.largura, Math.max(0, x)),
        y: Math.min(mapa.altura, Math.max(0, y)),
        ...(puxarCamera && { puxarCamera }),
      },
    ];
  },
};
