// Grupo dividido (#233): com a chave do mestre ligada, cada jogador fica na cena em que está e só
// recebe o que acontece nela; o mestre olha a cena que quiser sem puxar ninguém. A mesa (Mesa.ts)
// põe em cima do estado a cena de quem manda o comando, e os tratadores de sempre agem nela.
// Aqui ficam as mudanças de cena: atravessar sozinho, o mestre trocar de cena, puxar um jogador,
// reunir o grupo e ligar ou desligar a chave.
import {
  cenaAberta,
  cenaDoUsuario,
  cenasAbertas,
  focar,
  podeConduzirMesa,
  type CenaAberta,
  type EventoDaMesaSemSeq,
  type MapaNaMesa,
  type PassagemNaMesa,
  type Ponto,
} from '@membrana/shared';
import type { ConteudoDoMapa } from '../dados.ts';
import { exigirMapa, Recusa, type Contexto, type Tratadores } from './contexto.ts';
import { trazerGrupoPara } from './tokens.ts';

export const grupoDividido = (ctx: Contexto) => ctx.estado.grupoDividido === true;

function exigirMestre(ctx: Contexto) {
  if (!podeConduzirMesa(ctx.quem, ctx.campanha)) {
    throw new Recusa('Só o mestre divide e reúne o grupo.');
  }
}

function exigirDividido(ctx: Contexto) {
  if (!grupoDividido(ctx)) throw new Recusa('Ligue o grupo dividido antes.');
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

/** Abre a cena (lida do banco), se ela ainda não estiver aberta. */
function abrirCena(ctx: Contexto, mapaId: string): CenaAberta {
  const aberta = cenaAberta(ctx.estado, mapaId);
  if (aberta) return aberta;
  const conteudo = ctx.mapa(mapaId);
  if (!conteudo) throw new Recusa('Essa cena não existe mais.');
  const cena = cenaDoConteudo(conteudo, ctx.estado.nevoa);
  ctx.estado.outrasCenas = { ...ctx.estado.outrasCenas, [mapaId]: cena };
  return cena;
}

/** Faz `fazer` com a cena `mapaId` em cima do estado e devolve a de cima de antes ao lugar. */
function naCena<T>(ctx: Contexto, mapaId: string, fazer: () => T): T {
  const deCima = ctx.estado.mapa?.id ?? null;
  ctx.estado = focar(ctx.estado, mapaId);
  try {
    return fazer();
  } finally {
    ctx.estado = focar(ctx.estado, deCima);
  }
}

/** Os jogadores do caso (quem tem personagem: o mestre não leva token). */
function jogadores(ctx: Contexto): string[] {
  return ctx.campanha.membros.filter((m) => m.papel === 'jogador').map((m) => m.userId);
}

const nomeDaCena = (ctx: Contexto, mapaId: string) =>
  cenaAberta(ctx.estado, mapaId)?.mapa.nome ?? 'outra cena';

/** Combate em andamento numa cena: ninguém sai dela até acabar (o combate é da cena). */
function exigirSemCombate(ctx: Contexto, mapaId: string) {
  if (cenaAberta(ctx.estado, mapaId)?.combate?.ativo) {
    throw new Recusa(`Há um combate em ${nomeDaCena(ctx, mapaId)}: encerre-o antes.`);
  }
}

/** Um combate por vez no caso: com o grupo dividido, não começa outro em outra cena. */
export function exigirSemCombateEmOutraCena(ctx: Contexto) {
  if (!grupoDividido(ctx)) return;
  const aqui = ctx.estado.mapa?.id;
  const outra = cenasAbertas(ctx.estado).find(
    (c) => c.mapa.id !== aqui && (c.combate?.ativo === true || Boolean(c.iniciativa)),
  );
  if (outra) throw new Recusa(`Já há um combate em ${outra.mapa.nome}: encerre-o antes.`);
}

const centro = (mapa: MapaNaMesa): Ponto => ({ x: mapa.largura / 2, y: mapa.altura / 2 });

/**
 * Leva as pessoas para a cena de destino: os tokens dos personagens delas saem da cena em que
 * estavam e aparecem na chegada (sem ela, no meio do mapa). Só os eventos da cena de cima voltam:
 * quem está nas outras recebe a cena inteira de novo (socket.ts).
 */
function levarPara(
  ctx: Contexto,
  usuarios: readonly string[],
  destinoId: string,
  chegada: (destino: CenaAberta) => Ponto = (d) => centro(d.mapa),
): EventoDaMesaSemSeq[] {
  const aqui = ctx.estado.mapa?.id;
  const eventos: EventoDaMesaSemSeq[] = [];
  const quem = new Set(usuarios);
  const personagens = new Set(
    ctx
      .grupo()
      .filter((p) => quem.has(p.donoId))
      .map((p) => p.personagemId),
  );
  const origens = new Set<string>();
  for (const u of usuarios) {
    const origem = cenaDoUsuario(ctx.estado, u);
    if (origem !== null && origem !== destinoId) origens.add(origem);
  }
  for (const origem of origens) {
    if (personagens.size > 0) exigirSemCombate(ctx, origem);
  }
  const destino = abrirCena(ctx, destinoId);
  const ponto = chegada(destino);

  for (const origem of origens) {
    naCena(ctx, origem, () => {
      const saem = ctx.estado.tokens.filter(
        (t) => t.personagemId !== null && personagens.has(t.personagemId),
      );
      const pedidos = ctx.estado.pedidosDePassagem ?? [];
      const restantes = pedidos.filter((p) => !quem.has(p.autorId));
      ctx.estado.tokens = ctx.estado.tokens.filter((t) => !saem.includes(t));
      if (restantes.length !== pedidos.length) ctx.estado.pedidosDePassagem = restantes;
      if (origem !== aqui) return;
      for (const t of saem) eventos.push({ type: 'token.changed', tokenId: t.id, token: null });
      if (restantes.length !== pedidos.length) {
        eventos.push({ type: 'portal.requestsChanged', pedidos: restantes });
      }
    });
  }

  if (personagens.size > 0) {
    const chegaram = naCena(ctx, destinoId, () => trazerGrupoPara(ctx, ponto, quem));
    if (destinoId === aqui) eventos.push(...chegaram);
  }

  const cenaDe = { ...ctx.estado.cenaDe };
  for (const u of usuarios) cenaDe[u] = destinoId;
  ctx.estado.cenaDe = cenaDe;
  return [...eventos, cenasMudaram(ctx)];
}

function cenasMudaram(ctx: Contexto): EventoDaMesaSemSeq {
  return {
    type: 'group.scenesChanged',
    grupoDividido: grupoDividido(ctx),
    cenaPrincipal: grupoDividido(ctx) ? (ctx.estado.cenaPrincipal ?? null) : null,
    cenaDe: grupoDividido(ctx) ? { ...ctx.estado.cenaDe } : {},
  };
}

/** O mestre troca de cena com o grupo dividido: só a visão dele muda. */
export function mestreVaiPara(ctx: Contexto, mapaId: string): EventoDaMesaSemSeq[] {
  if (ctx.estado.mapa?.id === mapaId) return [];
  return levarPara(ctx, [ctx.quem.id], mapaId);
}

/**
 * Atravessar com o grupo dividido: vai quem atravessou (o jogador; o pedido aceito leva quem
 * pediu). O mestre atravessa com quem está na cena dele, se a passagem trouxer o grupo.
 */
export function atravessarDividido(
  ctx: Contexto,
  passagem: PassagemNaMesa,
  quem: string,
): EventoDaMesaSemSeq[] {
  const origem = exigirMapa(ctx);
  const mestre = podeConduzirMesa({ id: quem }, ctx.campanha);
  const usuarios = mestre
    ? [
        quem,
        ...(passagem.trazerGrupo
          ? jogadores(ctx).filter((j) => cenaDoUsuario(ctx.estado, j) === origem.id)
          : []),
      ]
    : [quem];
  // A chegada: a marcada na passagem; sem ela, a passagem de lá que volta para cá; sem essa, o meio.
  return levarPara(ctx, usuarios, passagem.destinoMapaId, (destino) => {
    const volta = destino.passagens.find((p) => p.destinoMapaId === origem.id);
    const ponto = passagem.chegada ?? volta ?? centro(destino.mapa);
    return {
      x: Math.min(destino.mapa.largura, Math.max(0, ponto.x)),
      y: Math.min(destino.mapa.altura, Math.max(0, ponto.y)),
    };
  });
}

/** Quem está em outra cena: os jogadores e quem mais tiver mudado (o outro mestre). */
function foraDaCena(ctx: Contexto, aqui: string): string[] {
  const todos = new Set([...jogadores(ctx), ...Object.keys(ctx.estado.cenaDe ?? {})]);
  return [...todos].filter((u) => cenaDoUsuario(ctx.estado, u) !== aqui);
}

/** Todos os jogadores (e quem mais estiver em outra cena) vêm para a cena de cima. */
function reunirAqui(ctx: Contexto): EventoDaMesaSemSeq[] {
  const aqui = exigirMapa(ctx).id;
  for (const cena of cenasAbertas(ctx.estado)) {
    if (cena.mapa.id !== aqui && cena.combate?.ativo) {
      throw new Recusa(`Há um combate em ${cena.mapa.nome}: encerre-o antes de reunir o grupo.`);
    }
  }
  const fora = foraDaCena(ctx, aqui);
  const eventos = fora.length > 0 ? levarPara(ctx, fora, aqui).slice(0, -1) : [];
  ctx.estado.cenaPrincipal = aqui;
  ctx.estado.cenaDe = {};
  return eventos;
}

export const tratadoresDoGrupoDividido: Tratadores = {
  'group.split'(ctx, { ativo }) {
    exigirMestre(ctx);
    const aqui = exigirMapa(ctx);
    if (ativo) {
      if (grupoDividido(ctx)) throw new Recusa('O grupo já está dividido.');
      ctx.estado.grupoDividido = true;
      ctx.estado.cenaPrincipal = aqui.id;
      ctx.estado.cenaDe = {};
      return [cenasMudaram(ctx)];
    }
    exigirDividido(ctx);
    // Desligar reúne todos na cena do mestre; as outras cenas fecham (e são gravadas) na Mesa.
    const eventos = reunirAqui(ctx);
    ctx.estado.grupoDividido = false;
    delete ctx.estado.cenaPrincipal;
    delete ctx.estado.cenaDe;
    return [...eventos, cenasMudaram(ctx)];
  },

  'group.pull'(ctx, { usuarioId }) {
    exigirMestre(ctx);
    exigirDividido(ctx);
    const aqui = exigirMapa(ctx);
    if (!jogadores(ctx).includes(usuarioId)) throw new Recusa('Essa pessoa não joga neste caso.');
    if (cenaDoUsuario(ctx.estado, usuarioId) === aqui.id) {
      throw new Recusa('Essa pessoa já está nesta cena.');
    }
    return levarPara(ctx, [usuarioId], aqui.id);
  },

  'group.reunite'(ctx) {
    exigirMestre(ctx);
    exigirDividido(ctx);
    if (foraDaCena(ctx, exigirMapa(ctx).id).length === 0) {
      throw new Recusa('Todos já estão nesta cena.');
    }
    const eventos = reunirAqui(ctx);
    return [...eventos, cenasMudaram(ctx)];
  },
};
