// Tokens: mover e arrastar (dono ou mestre), criar, mudar e remover (mestre; o jogador só troca
// imagem e tamanho do próprio). O jogador não entra no breu; o mestre põe o token onde quiser.
import {
  ehMestre,
  luzAcesaDosItens,
  migrarFicha,
  periciasDoPoi,
  podeAlterarToken,
  podeConduzirMesa,
  podeMoverToken,
  sobBreu,
  NOME_DE_ARQUIVO,
  type EventoDaMesaSemSeq,
  type PoiNaMesa,
  type Ponto,
  type TokenNaMesa,
} from '@membrana/shared';
import { novoId } from '../../db/ids.ts';
import { exigirMapa, Recusa, type Contexto, type Tratadores } from './contexto.ts';
import { conferirMovimentoNoTurno } from './turno.ts';

function acharToken(ctx: Contexto, tokenId: string): TokenNaMesa {
  const token = ctx.estado.tokens.find((t) => t.id === tokenId);
  if (!token) throw new Recusa('Esse token não está mais no mapa.');
  return token;
}

/** Os pontos de interesse presos a este token (um NPC para investigar). */
function poisDoToken(ctx: Contexto, tokenId: string) {
  return ctx.estado.pois.filter((p) => p.tokenId === tokenId);
}

function conferirDestino(ctx: Contexto, x: number, y: number) {
  const { mapa, breu } = ctx.estado;
  if (mapa && (x > mapa.largura || y > mapa.altura)) throw new Recusa('Fora do mapa.');
  if (!ehMestre(ctx.quem, ctx.campanha) && sobBreu(breu, { x, y })) {
    throw new Recusa('Não dá para entrar no breu.');
  }
}

function conferirMovimento(ctx: Contexto, token: TokenNaMesa, x: number, y: number) {
  if (!podeMoverToken(ctx.quem, token, ctx.campanha)) {
    throw new Recusa('Só o dono do token ou o mestre pode movê-lo.');
  }
  conferirDestino(ctx, x, y);
}

function luzDoPersonagem(ctx: Contexto, personagemId: string | null): number {
  if (!personagemId) return 0;
  const alvo = ctx.fichaNoCaso(personagemId);
  return alvo ? luzAcesaDosItens(migrarFicha(alvo.ficha).itens) : 0;
}

function exigirMestre(ctx: Contexto, mensagem: string) {
  if (!podeConduzirMesa(ctx.quem, ctx.campanha)) throw new Recusa(mensagem);
}

/**
 * As casas em volta de um ponto, de dentro para fora: o centro, o anel de 8 em volta, o de 16...
 * Cada uma a `passo` pixels da vizinha, sem sair do mapa.
 */
export function casasEmVolta(
  centro: Ponto,
  quantas: number,
  passo: number,
  limite: { largura: number; altura: number },
): Ponto[] {
  const casas: Ponto[] = [];
  for (let anel = 0; casas.length < quantas; anel++) {
    for (let dy = -anel; dy <= anel && casas.length < quantas; dy++) {
      for (let dx = -anel; dx <= anel && casas.length < quantas; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== anel) continue;
        casas.push({
          x: Math.min(limite.largura, Math.max(0, centro.x + dx * passo)),
          y: Math.min(limite.altura, Math.max(0, centro.y + dy * passo)),
        });
      }
    }
  }
  return casas;
}

/**
 * "Trazer o grupo" (RF-19): cada personagem do grupo vai para uma casa em volta do ponto. Quem
 * ainda não tem token neste mapa (como num mapa novo) ganha um, com o token da ficha. Sem grupo,
 * nada muda. Quem chama confere a permissão.
 */
export function trazerGrupoPara(
  ctx: Contexto,
  { x, y }: Ponto,
  /** Só os personagens destes donos (o grupo dividido leva quem atravessou, #233). */
  donos?: ReadonlySet<string>,
): EventoDaMesaSemSeq[] {
  const mapa = exigirMapa(ctx);
  const grupo = ctx.grupo().filter((p) => !donos || donos.has(p.donoId));
  const casas = casasEmVolta({ x, y }, grupo.length, mapa.grade.celula, mapa);
  const eventos: EventoDaMesaSemSeq[] = [];
  grupo.forEach((personagem, i) => {
    const casa = casas[i] ?? { x, y };
    const token = ctx.estado.tokens.find((t) => t.personagemId === personagem.personagemId);
    if (token) {
      token.x = casa.x;
      token.y = casa.y;
      eventos.push({ type: 'token.moved', tokenId: token.id, x: casa.x, y: casa.y });
      return;
    }
    const luzQuadrados = luzDoPersonagem(ctx, personagem.personagemId);
    const novo: TokenNaMesa = {
      id: novoId('tok'),
      nome: personagem.nome.slice(0, 60) || 'Sem nome',
      imagem:
        personagem.imagem && NOME_DE_ARQUIVO.test(personagem.imagem) ? personagem.imagem : null,
      x: casa.x,
      y: casa.y,
      tamanho: 1,
      oculto: false,
      personagemId: personagem.personagemId,
      donoId: personagem.donoId,
      ...(luzQuadrados > 0 && { luzQuadrados }),
    };
    ctx.estado.tokens.push(novo);
    eventos.push({ type: 'token.changed', tokenId: novo.id, token: novo });
  });
  return eventos;
}

export const tratadoresDeTokens: Tratadores = {
  'token.move'(ctx, { tokenId, x, y }) {
    const token = acharToken(ctx, tokenId);
    conferirMovimento(ctx, token, x, y);
    // No combate, só na sua vez e até 6 quadrados de onde o token saiu (turno.ts).
    const eventosDoTurno = conferirMovimentoNoTurno(ctx, token, { x, y }, true);
    token.x = x;
    token.y = y;
    // O ponto de interesse preso a este NPC anda junto.
    const doNpc = poisDoToken(ctx, tokenId);
    for (const poi of doNpc) {
      poi.x = x;
      poi.y = y;
    }
    return [
      ...eventosDoTurno,
      { type: 'token.moved', tokenId, x, y },
      ...doNpc.map((poi) => ({ type: 'poi.changed' as const, poiId: poi.id, poi })),
    ];
  },

  // A posição no meio do arrasto: confere igual, mas não grava.
  'token.drag'(ctx, { tokenId, x, y }) {
    const token = acharToken(ctx, tokenId);
    conferirMovimento(ctx, token, x, y);
    conferirMovimentoNoTurno(ctx, token, { x, y }, false);
    return [{ type: 'token.dragging', tokenId, x, y }];
  },

  'token.create'(ctx, comando) {
    exigirMestre(ctx, 'Só o mestre cria tokens.');
    exigirMapa(ctx);
    conferirDestino(ctx, comando.x, comando.y);
    const personagemId = comando.personagemId ?? null;
    if (comando.investigacao && personagemId !== null) {
      throw new Recusa('Só um NPC pode ser investigado como ponto.');
    }
    let donoId: string | null = null;
    if (personagemId !== null) {
      const personagem = ctx.personagem(personagemId);
      if (!personagem) throw new Recusa('Esse personagem não está neste caso.');
      if (ctx.estado.tokens.some((t) => t.personagemId === personagemId)) {
        throw new Recusa('Esse personagem já tem um token no mapa.');
      }
      donoId = personagem.donoId;
    }
    const luzQuadrados = luzDoPersonagem(ctx, personagemId);
    const token: TokenNaMesa = {
      id: novoId('tok'),
      nome: comando.nome,
      imagem: comando.imagem ?? null,
      x: comando.x,
      y: comando.y,
      tamanho: comando.tamanho ?? 1,
      oculto: comando.oculto ?? false,
      personagemId,
      donoId,
      ...(luzQuadrados > 0 && { luzQuadrados }),
    };
    ctx.estado.tokens.push(token);
    if (!comando.investigacao) return [{ type: 'token.changed', tokenId: token.id, token }];

    // NPC investigável do Escudo: o ponto preso ao token nasce com uma cópia do quadro, sem nada
    // descoberto (cada cena tem a sua investigação).
    const { descricao, contextoMestre, pericias, informacoes } = comando.investigacao;
    const copia = informacoes.map((info) => ({ ...info, descoberta: false }));
    const poi: PoiNaMesa = {
      id: novoId('poi'),
      salaId: null,
      numero: Math.max(0, ...ctx.estado.pois.map((p) => p.numero)) + 1,
      nome: token.nome,
      descricao,
      x: token.x,
      y: token.y,
      pericias: periciasDoPoi(pericias, copia),
      informacoes: copia,
      desafio: null,
      contextoMestre: contextoMestre ?? '',
      destinoMapaId: null,
      oculto: false,
      tokenId: token.id,
    };
    ctx.estado.pois.push(poi);
    return [
      { type: 'token.changed', tokenId: token.id, token },
      { type: 'poi.changed', poiId: poi.id, poi },
    ];
  },

  'token.update'(ctx, { tokenId, nome, imagem, tamanho, oculto }) {
    const token = acharToken(ctx, tokenId);
    const campos = Object.entries({ nome, imagem, tamanho, oculto })
      .filter(([, valor]) => valor !== undefined)
      .map(([campo]) => campo);
    if (!podeAlterarToken(ctx.quem, token, campos, ctx.campanha)) {
      throw new Recusa(
        podeMoverToken(ctx.quem, token, ctx.campanha)
          ? 'No seu token, você troca só a imagem e o tamanho.'
          : 'Só o mestre pode mudar este token.',
      );
    }
    if (nome !== undefined) token.nome = nome;
    if (imagem !== undefined) token.imagem = imagem;
    if (tamanho !== undefined) token.tamanho = tamanho;
    if (oculto !== undefined) token.oculto = oculto;
    // Esconder ou mostrar o NPC esconde ou mostra o ponto preso a ele (a projeção decide quem vê).
    const doNpc = oculto === undefined ? [] : poisDoToken(ctx, tokenId);
    return [
      { type: 'token.changed', tokenId, token },
      ...doNpc.map((poi) => ({ type: 'poi.changed' as const, poiId: poi.id, poi })),
    ];
  },

  'token.gather'(ctx, { x, y }) {
    exigirMestre(ctx, 'Só o mestre traz o grupo.');
    exigirMapa(ctx);
    if (ctx.grupo().length === 0) {
      throw new Recusa('Ninguém do grupo escolheu um personagem ainda.');
    }
    return trazerGrupoPara(ctx, { x, y });
  },

  'token.delete'(ctx, { tokenId }) {
    exigirMestre(ctx, 'Só o mestre remove tokens.');
    acharToken(ctx, tokenId);
    ctx.estado.tokens = ctx.estado.tokens.filter((t) => t.id !== tokenId);
    // O ponto preso ao NPC sai com ele.
    const doNpc = poisDoToken(ctx, tokenId);
    ctx.estado.pois = ctx.estado.pois.filter((p) => p.tokenId !== tokenId);
    return [
      { type: 'token.changed', tokenId, token: null },
      ...doNpc.map((poi) => ({ type: 'poi.changed' as const, poiId: poi.id, poi: null })),
    ];
  },
};
