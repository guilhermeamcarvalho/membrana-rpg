// Grupo dividido (#233): com a chave do mestre, cada jogador fica na cena em que está e só recebe o
// que acontece nela; o mestre olha a cena que quiser, puxa um jogador ou reúne todos.
import { afterEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type {
  Espectador,
  ParticipanteDoCombate,
  PassagemNaMesa,
  TokenNaMesa,
} from '@membrana/shared';
import { tokens } from '../db/schema.ts';
import { bancoDeTeste, casoDeTeste, mapaDeTeste } from '../teste/apoio.ts';
import type { ResultadoDoComando } from './Mesa.ts';
import { Mesas } from './mesas.ts';
import { estadoPara, eventosPara } from './projecao.ts';

const bancos: { close: () => void }[] = [];
afterEach(() => {
  for (const banco of bancos.splice(0)) banco.close();
});

/** A rua (na mesa) e o porão, no caso da Ana (mestre), com a Bia (Davi) e o Caio (sem ficha). */
function montar() {
  const { db, sqlite } = bancoDeTeste();
  const pessoas = casoDeTeste({ db });
  const rua = mapaDeTeste({ db }, pessoas.caso, { nome: 'Rua', ativo: true });
  const porao = mapaDeTeste({ db }, pessoas.caso, { nome: 'Porão', largura: 1000, altura: 800 });
  const mesas = new Mesas(db);
  let aberto = true;
  bancos.push({
    close: () => {
      if (!aberto) return;
      aberto = false;
      mesas.salvarTudo();
      sqlite.close();
    },
  });
  return { db, mesas, mesa: mesas.obter(pessoas.caso), rua, porao, ...pessoas };
}

type Montagem = ReturnType<typeof montar>;

function ok(r: ResultadoDoComando) {
  if (!r.ok) throw new Error(`recusado: ${r.motivo}`);
  return r;
}

function motivo(r: ResultadoDoComando): string {
  if (r.ok) throw new Error('era para recusar');
  return r.motivo;
}

const comoMestre = (m: Montagem): Espectador => ({
  id: m.ana.id,
  papel: 'mestre',
  personagemId: null,
});
const comoBia = (m: Montagem): Espectador => ({
  id: m.bia.id,
  papel: 'jogador',
  personagemId: m.davi,
});
const comoCaio = (m: Montagem): Espectador => ({
  id: m.caio.id,
  papel: 'jogador',
  personagemId: null,
});

/** O que a pessoa recebe do resultado. */
function recebe(quem: Espectador, r: ResultadoDoComando) {
  const { eventos, antes, depois, cena } = ok(r);
  return eventosPara(quem, eventos, antes, depois, cena);
}

const tipos = (eventos: readonly { type: string }[]) => eventos.map((e) => e.type);

/** Grupo na rua (o Davi com token), passagem livre para o porão e o grupo dividido ligado. */
function dividido(m: Montagem): PassagemNaMesa {
  ok(m.mesa.aplicar(m.ana, { type: 'token.gather', x: 500, y: 500 }));
  const [criada] = ok(
    m.mesa.aplicar(m.ana, {
      type: 'portal.create',
      destinoMapaId: m.porao.id,
      rotulo: 'Escada',
      x: 300,
      y: 400,
      acesso: 'livre',
    }),
  ).eventos;
  if (criada?.type !== 'portal.changed' || !criada.passagem) throw new Error('sem passagem');
  ok(m.mesa.aplicar(m.ana, { type: 'group.split', ativo: true }));
  return criada.passagem as PassagemNaMesa;
}

/** O grupo dividido com a Bia no porão (desceu a escada sozinha). */
function biaNoPorao(m: Montagem) {
  const escada = dividido(m);
  const r = m.mesa.aplicar(m.bia, { type: 'portal.enter', passagemId: escada.id });
  return { escada, r };
}

const tokenDoDavi = (cena: { tokens: TokenNaMesa[] } | undefined, m: Montagem) =>
  cena?.tokens.find((t) => t.personagemId === m.davi);

describe('ligar o grupo dividido', () => {
  it('só o mestre liga; o jogador fica sabendo, sem ver onde cada um está', () => {
    const m = montar();
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'group.split', ativo: true }))).toBe(
      'Só o mestre divide e reúne o grupo.',
    );

    const r = m.mesa.aplicar(m.ana, { type: 'group.split', ativo: true });

    expect(m.mesa.estado).toMatchObject({ grupoDividido: true, cenaPrincipal: m.rua.id });
    expect(recebe(comoMestre(m), r)).toEqual([
      expect.objectContaining({
        type: 'group.scenesChanged',
        grupoDividido: true,
        cenaPrincipal: m.rua.id,
      }),
    ]);
    expect(recebe(comoBia(m), r)).toEqual([
      expect.objectContaining({ grupoDividido: true, cenaPrincipal: null, cenaDe: {} }),
    ]);
    expect(estadoPara(comoBia(m), m.mesa.estado)).toMatchObject({ grupoDividido: true });
    expect(estadoPara(comoBia(m), m.mesa.estado)).not.toHaveProperty('cenaDe');
    expect(estadoPara(comoMestre(m), m.mesa.estado)).toMatchObject({
      cenaPrincipal: m.rua.id,
      cenaDe: {},
    });
  });

  it('recusa ligar de novo, sem mapa, e puxar ou reunir com o grupo junto ou já reunido', () => {
    const m = montar();
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'group.reunite' }))).toBe(
      'Ligue o grupo dividido antes.',
    );
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'group.pull', usuarioId: m.bia.id }))).toBe(
      'Ligue o grupo dividido antes.',
    );
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'group.split', ativo: false }))).toBe(
      'Ligue o grupo dividido antes.',
    );
    ok(m.mesa.aplicar(m.ana, { type: 'group.split', ativo: true }));
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'group.split', ativo: true }))).toBe(
      'O grupo já está dividido.',
    );
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'group.reunite' }))).toBe(
      'Todos já estão nesta cena.',
    );
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'group.pull', usuarioId: m.bia.id }))).toBe(
      'Essa pessoa já está nesta cena.',
    );
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'group.pull', usuarioId: m.estranho.id }))).toBe(
      'Essa pessoa não joga neste caso.',
    );

    const { db, sqlite } = bancoDeTeste();
    const p = casoDeTeste({ db });
    bancos.push({ close: () => sqlite.close() });
    const semMapa = new Mesas(db).obter(p.caso);
    expect(motivo(semMapa.aplicar(p.ana, { type: 'group.split', ativo: true }))).toBe(
      'Ponha um mapa na mesa antes.',
    );
  });
});

describe('atravessar com o grupo dividido', () => {
  it('só quem atravessou muda de cena: o token sai da rua e aparece no porão', () => {
    const m = montar();
    const { r } = biaNoPorao(m);

    const estado = m.mesa.estado;
    expect(estado.mapa?.id).toBe(m.rua.id);
    expect(estado.cenaDe).toEqual({ [m.bia.id]: m.porao.id });
    expect(tokenDoDavi(estado, m)).toBeUndefined();
    expect(tokenDoDavi(estado.outrasCenas?.[m.porao.id], m)).toBeDefined();

    // Na rua, o Caio vê o token da Davi sumir; a Bia recebe o porão inteiro.
    expect(tipos(recebe(comoCaio(m), r))).toEqual(['token.changed', 'group.scenesChanged']);
    const daBia = recebe(comoBia(m), r);
    expect(tipos(daBia)).toEqual(['group.scenesChanged', 'mesa.estado']);
    expect(daBia.at(-1)).toMatchObject({
      estado: { mapa: { id: m.porao.id }, grupoDividido: true },
    });
    expect(estadoPara(comoBia(m), estado).mapa?.id).toBe(m.porao.id);
    expect(estadoPara(comoCaio(m), estado).mapa?.id).toBe(m.rua.id);
  });

  it('o mestre atravessa com quem está na cena dele, se a passagem trouxer o grupo', () => {
    const m = montar();
    const escada = dividido(m);

    ok(m.mesa.aplicar(m.ana, { type: 'portal.enter', passagemId: escada.id }));

    expect(m.mesa.estado.cenaDe).toEqual({
      [m.ana.id]: m.porao.id,
      [m.bia.id]: m.porao.id,
      [m.caio.id]: m.porao.id,
    });
    // A rua é a principal: fica em cima, mesmo sem ninguém nela.
    expect(m.mesa.estado.mapa?.id).toBe(m.rua.id);
  });

  it('o pedido aceito leva só quem pediu', () => {
    const m = montar();
    const escada = dividido(m);
    ok(
      m.mesa.aplicar(m.ana, {
        type: 'portal.update',
        passagemId: escada.id,
        acesso: 'pedir',
      }),
    );
    const [pediu] = ok(
      m.mesa.aplicar(m.bia, { type: 'portal.request', passagemId: escada.id }),
    ).eventos;
    if (pediu?.type !== 'portal.requestsChanged') throw new Error('sem pedido');
    const pedidoId = pediu.pedidos[0]?.id ?? '';

    ok(m.mesa.aplicar(m.ana, { type: 'portal.resolveRequest', pedidoId, aceitar: true }));

    expect(m.mesa.estado.cenaDe).toEqual({ [m.bia.id]: m.porao.id });
    expect(m.mesa.estado.pedidosDePassagem).toEqual([]);
  });
});

describe('cada um na sua cena', () => {
  it('o comando age na cena de quem manda, e só ela recebe os eventos dela', () => {
    const m = montar();
    biaNoPorao(m);
    const token = tokenDoDavi(m.mesa.estado.outrasCenas?.[m.porao.id], m);
    if (!token) throw new Error('sem token');

    const andou = m.mesa.aplicar(m.bia, {
      type: 'token.move',
      tokenId: token.id,
      x: 120,
      y: 140,
    });

    expect(tokenDoDavi(m.mesa.estado.outrasCenas?.[m.porao.id], m)).toMatchObject({
      x: 120,
      y: 140,
    });
    expect(tipos(recebe(comoBia(m), andou))).toEqual(['token.moved']);
    // O Caio está na rua e o mestre olha a rua: nada do porão chega a eles.
    expect(recebe(comoCaio(m), andou)).toEqual([]);
    expect(recebe(comoMestre(m), andou)).toEqual([]);
  });

  it('conversa e rolagens vão para todos, com a cena de onde vieram', () => {
    const m = montar();
    biaNoPorao(m);

    const falou = m.mesa.aplicar(m.bia, { type: 'chat.send', texto: 'Tem alguém aqui embaixo.' });
    const rolou = m.mesa.aplicar(m.caio, { type: 'dice.roll', expressao: '1d20' });

    const cenaDoPorao = { id: m.porao.id, nome: 'Porão' };
    expect(recebe(comoCaio(m), falou)).toEqual([
      expect.objectContaining({ type: 'chat.message', cena: cenaDoPorao }),
    ]);
    expect(recebe(comoBia(m), rolou)).toEqual([
      expect.objectContaining({ type: 'dice.rolled', cena: { id: m.rua.id, nome: 'Rua' } }),
    ]);
  });

  it('com o grupo junto, a conversa não leva a cena', () => {
    const m = montar();
    const [msg] = ok(m.mesa.aplicar(m.bia, { type: 'chat.send', texto: 'Oi.' })).eventos;
    expect(msg).not.toHaveProperty('cena');
  });

  it('quem chega a uma cena aberta: quem já estava lá recebe a cena de novo', () => {
    const m = montar();
    biaNoPorao(m);
    // A escada de volta, posta pelo mestre no porão.
    ok(m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: m.porao.id }));
    const [volta] = ok(
      m.mesa.aplicar(m.ana, {
        type: 'portal.create',
        destinoMapaId: m.rua.id,
        rotulo: 'Subir',
        x: 100,
        y: 100,
        acesso: 'livre',
      }),
    ).eventos;
    if (volta?.type !== 'portal.changed' || !volta.passagem) throw new Error('sem passagem');
    ok(m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: m.rua.id }));

    const subiu = m.mesa.aplicar(m.bia, { type: 'portal.enter', passagemId: volta.passagem.id });

    // O Caio está na rua: o Davi chegou lá, e ele recebe a rua inteira, com o token.
    const doCaio = recebe(comoCaio(m), subiu);
    expect(tipos(doCaio)).toEqual(['group.scenesChanged', 'mesa.estado']);
    expect(doCaio.at(-1)).toMatchObject({
      estado: { tokens: [expect.objectContaining({ personagemId: m.davi, x: 300, y: 400 })] },
    });
    expect(m.mesa.estado.cenaDe).toEqual({});
    expect(m.mesa.estado.outrasCenas).toEqual({});
  });
});

describe('o mestre entre as cenas', () => {
  it('trocar de mapa muda só a visão do mestre; os jogadores ficam', () => {
    const m = montar();
    biaNoPorao(m);

    const r = m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: m.porao.id });

    expect(m.mesa.estado.cenaDe).toEqual({
      [m.ana.id]: m.porao.id,
      [m.bia.id]: m.porao.id,
    });
    expect(m.mesa.estado.mapa?.id).toBe(m.rua.id);
    expect(recebe(comoMestre(m), r).at(-1)).toMatchObject({
      type: 'mesa.estado',
      estado: { mapa: { id: m.porao.id }, cenaDe: { [m.bia.id]: m.porao.id } },
    });
    expect(tipos(recebe(comoCaio(m), r))).toEqual(['group.scenesChanged']);
    // Já está lá: nada muda.
    expect(ok(m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: m.porao.id })).eventos).toEqual(
      [],
    );
  });

  it('a cena sem ninguém fecha e é gravada', () => {
    const m = montar();
    dividido(m);
    ok(m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: m.porao.id }));
    ok(m.mesa.aplicar(m.ana, { type: 'token.gather', x: 100, y: 100 }));
    expect(m.mesa.estado.outrasCenas?.[m.porao.id]).toBeDefined();

    ok(m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: m.rua.id }));

    expect(m.mesa.estado.outrasCenas).toEqual({});
    expect(m.mesa.estado.cenaDe).toEqual({});
    const noPorao = m.db.select().from(tokens).where(eq(tokens.mapId, m.porao.id)).all();
    expect(noPorao.map((t) => t.characterId)).toEqual([m.davi]);
  });

  it('puxar um jogador traz o token dele para a cena do mestre', () => {
    const m = montar();
    biaNoPorao(m);

    ok(m.mesa.aplicar(m.ana, { type: 'group.pull', usuarioId: m.bia.id }));

    expect(m.mesa.estado.cenaDe).toEqual({});
    expect(m.mesa.estado.outrasCenas).toEqual({});
    expect(tokenDoDavi(m.mesa.estado, m)).toMatchObject({ x: 1000, y: 750 });
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'group.pull', usuarioId: m.caio.id }))).toBe(
      'Só o mestre divide e reúne o grupo.',
    );
  });

  it('reunir traz todos para a cena do mestre, que vira a principal', () => {
    const m = montar();
    biaNoPorao(m);
    ok(m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: m.porao.id }));

    const r = m.mesa.aplicar(m.ana, { type: 'group.reunite' });

    expect(m.mesa.estado).toMatchObject({
      grupoDividido: true,
      cenaPrincipal: m.porao.id,
      cenaDe: {},
      outrasCenas: {},
    });
    expect(m.mesa.estado.mapa?.id).toBe(m.porao.id);
    expect(tipos(recebe(comoCaio(m), r))).toEqual(['group.scenesChanged', 'mesa.estado']);
    expect(tipos(recebe(comoBia(m), r))).toContain('group.scenesChanged');
  });

  it('desligar reúne todos na cena do mestre e fecha as outras', () => {
    const m = montar();
    biaNoPorao(m);

    const r = m.mesa.aplicar(m.ana, { type: 'group.split', ativo: false });

    expect(m.mesa.estado.grupoDividido).toBe(false);
    expect(m.mesa.estado).not.toHaveProperty('outrasCenas');
    expect(m.mesa.estado).not.toHaveProperty('cenaDe');
    expect(m.mesa.estado.mapa?.id).toBe(m.rua.id);
    expect(tokenDoDavi(m.mesa.estado, m)).toBeDefined();
    expect(recebe(comoBia(m), r).at(-1)).toMatchObject({
      type: 'mesa.estado',
      estado: { mapa: { id: m.rua.id } },
    });
    expect(recebe(comoBia(m), r).at(-2)).toMatchObject({
      type: 'group.scenesChanged',
      grupoDividido: false,
    });
  });
});

describe('combate com o grupo dividido', () => {
  const combatente = (m: Montagem, tokenId: string): ParticipanteDoCombate => ({
    id: 'p_davi',
    tipo: 'jogador',
    nome: 'Davi',
    tokenId,
    donoId: m.bia.id,
    personagemId: m.davi,
    iniciativa: 10,
    oculto: false,
    incapacitado: false,
    condicoes: [],
  });

  function lutaNoPorao(m: Montagem) {
    biaNoPorao(m);
    ok(m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: m.porao.id }));
    const token = tokenDoDavi(m.mesa.estado.outrasCenas?.[m.porao.id], m);
    if (!token) throw new Error('sem token');
    ok(
      m.mesa.aplicar(m.ana, {
        type: 'combat.start',
        participantes: [combatente(m, token.id)],
      }),
    );
    return token;
  }

  it('o combate é da cena: quem está em outra não recebe nada dele', () => {
    const m = montar();
    lutaNoPorao(m);
    const porao = m.mesa.estado.outrasCenas?.[m.porao.id];
    expect(porao?.combate).toMatchObject({ ativo: true });
    expect(m.mesa.estado.combate).toBeNull();
    expect(estadoPara(comoCaio(m), m.mesa.estado).combate).toBeNull();
    expect(estadoPara(comoBia(m), m.mesa.estado).combate).toMatchObject({ ativo: true });
  });

  it('um combate por vez; ninguém sai da cena do combate, nem o grupo se reúne', () => {
    const m = montar();
    lutaNoPorao(m);
    ok(m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: m.rua.id }));
    // A cena do combate fica aberta mesmo sem o mestre.
    expect(m.mesa.estado.outrasCenas?.[m.porao.id]).toBeDefined();

    expect(
      motivo(
        m.mesa.aplicar(m.ana, {
          type: 'combat.start',
          participantes: [{ ...combatente(m, 'tok_x'), id: 'p_x' }],
        }),
      ),
    ).toBe('Já há um combate em Porão: encerre-o antes.');
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'group.pull', usuarioId: m.bia.id }))).toBe(
      'Há um combate em Porão: encerre-o antes.',
    );
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'group.reunite' }))).toBe(
      'Há um combate em Porão: encerre-o antes de reunir o grupo.',
    );
  });
});

describe('salvar e voltar', () => {
  it('as outras cenas e onde cada um está voltam depois de reiniciar', () => {
    const m = montar();
    biaNoPorao(m);
    m.mesas.salvarTudo();

    const outra = new Mesas(m.db).obter(m.caso);

    expect(outra.estado).toMatchObject({
      grupoDividido: true,
      cenaPrincipal: m.rua.id,
      cenaDe: { [m.bia.id]: m.porao.id },
    });
    expect(tokenDoDavi(outra.estado.outrasCenas?.[m.porao.id], m)).toBeDefined();
    expect(tokenDoDavi(outra.estado, m)).toBeUndefined();
  });

  it('a imagem de uma cena aberta ao lado conta como em uso', () => {
    const m = montar();
    biaNoPorao(m);
    expect(m.mesas.casosQueUsam(m.porao.imagem)).toEqual([m.caso]);
  });
});
