// Passagens entre cenas (#230): o mestre liga uma cena a outra; atravessar troca a cena da mesa e
// leva o grupo para a chegada. O jogador só atravessa a passagem livre que vê e nunca recebe a
// escondida nem o destino.
import { afterEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import type { EventoDaMesa, PassagemNaMesa } from '@membrana/shared';
import { mapPortals, maps } from '../db/schema.ts';
import { bancoDeTeste, casoDeTeste, mapaDeTeste } from '../teste/apoio.ts';
import type { ResultadoDoComando } from './Mesa.ts';
import { Mesas } from './mesas.ts';
import { projetarEstado, projetarEventos } from './projecao.ts';

const bancos: { close: () => void }[] = [];
afterEach(() => {
  for (const banco of bancos.splice(0)) banco.close();
});

/** A rua (2000 × 1500, na mesa) e o porão (1000 × 800), no caso da Ana com o Davi da Bia. */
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

function eventos(r: ResultadoDoComando): EventoDaMesa[] {
  if (!r.ok) throw new Error(`recusado: ${r.motivo}`);
  return r.eventos;
}

function motivo(r: ResultadoDoComando): string {
  if (r.ok) throw new Error('era para recusar');
  return r.motivo;
}

type Montagem = ReturnType<typeof montar>;

/** A Ana põe uma passagem na rua, em (300, 400), para o porão. */
function criar(m: Montagem, campos: Record<string, unknown> = {}): PassagemNaMesa {
  const [evento] = eventos(
    m.mesa.aplicar(m.ana, {
      type: 'portal.create',
      destinoMapaId: m.porao.id,
      rotulo: 'Escada para o porão',
      icone: 'escada',
      x: 300,
      y: 400,
      ...campos,
    }),
  );
  if (evento?.type !== 'portal.changed' || !evento.passagem) throw new Error('sem passagem');
  return evento.passagem as PassagemNaMesa;
}

const tokenDoDavi = (m: Montagem) => m.mesa.estado.tokens.find((t) => t.personagemId === m.davi);

describe('criar passagens', () => {
  it('o mestre cria, com o padrão: porta só do mestre, que leva o grupo, à vista', () => {
    const m = montar();
    const passagem = criar(m, { icone: undefined });
    expect(passagem).toMatchObject({
      destinoMapaId: m.porao.id,
      rotulo: 'Escada para o porão',
      icone: 'porta',
      x: 300,
      y: 400,
      chegada: null,
      trazerGrupo: true,
      oculto: false,
      acesso: 'mestre',
    });
    expect(passagem.id).toMatch(/^prt_/);
    expect(m.mesa.estado.passagens).toEqual([passagem]);
  });

  it('com a volta, grava no meio da outra cena a passagem de volta, e uma chega na outra', () => {
    const m = montar();
    const ida = criar(m, { criarVolta: true, acesso: 'livre' });
    const [volta] = m.db.select().from(mapPortals).where(eq(mapPortals.mapId, m.porao.id)).all();
    expect(volta).toMatchObject({
      destinoMapId: m.rua.id,
      rotulo: 'Voltar para Rua',
      icone: 'escada',
      x: 500,
      y: 400,
      destinoX: 300,
      destinoY: 400,
      acesso: 'livre',
    });
    expect(ida.chegada).toEqual({ x: 500, y: 400 });
  });

  it('recusa jogador, destino na própria cena e cena que não é do caso', () => {
    const m = montar();
    expect(
      motivo(
        m.mesa.aplicar(m.bia, {
          type: 'portal.create',
          destinoMapaId: m.porao.id,
          rotulo: 'Porta',
          x: 1,
          y: 1,
        }),
      ),
    ).toBe('Só o mestre mexe nas passagens.');
    expect(
      motivo(
        m.mesa.aplicar(m.ana, {
          type: 'portal.create',
          destinoMapaId: m.rua.id,
          rotulo: 'Porta',
          x: 1,
          y: 1,
        }),
      ),
    ).toBe('A passagem leva a outra cena, não a esta.');
    expect(
      motivo(
        m.mesa.aplicar(m.ana, {
          type: 'portal.create',
          destinoMapaId: 'map_de_outro_caso',
          rotulo: 'Porta',
          x: 1,
          y: 1,
        }),
      ),
    ).toBe('Essa cena não existe mais.');
    expect(m.mesa.estado.passagens).toEqual([]);
  });

  it('a posição fica dentro do mapa', () => {
    const m = montar();
    expect(criar(m, { x: 5000, y: 3000 })).toMatchObject({ x: 2000, y: 1500 });
  });
});

describe('mudar e apagar', () => {
  it('o mestre move, esconde, muda o acesso; trocar o destino volta a chegada ao padrão', () => {
    const m = montar();
    const passagem = criar(m, { criarVolta: true });
    const outra = mapaDeTeste({ db: m.db }, m.caso, { nome: 'Telhado' });
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'portal.update',
        passagemId: passagem.id,
        x: 10,
        y: 20,
        oculto: true,
        acesso: 'pedir',
      }),
    );
    expect(m.mesa.estado.passagens[0]).toMatchObject({
      x: 10,
      y: 20,
      oculto: true,
      acesso: 'pedir',
      chegada: { x: 500, y: 400 },
    });
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'portal.update',
        passagemId: passagem.id,
        destinoMapaId: outra.id,
      }),
    );
    expect(m.mesa.estado.passagens[0]).toMatchObject({ destinoMapaId: outra.id, chegada: null });
  });

  it('o jogador não muda nem apaga; o mestre apaga', () => {
    const m = montar();
    const passagem = criar(m);
    expect(
      motivo(
        m.mesa.aplicar(m.bia, { type: 'portal.update', passagemId: passagem.id, oculto: true }),
      ),
    ).toBe('Só o mestre mexe nas passagens.');
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'portal.delete', passagemId: passagem.id }))).toBe(
      'Só o mestre mexe nas passagens.',
    );
    expect(
      eventos(m.mesa.aplicar(m.ana, { type: 'portal.delete', passagemId: passagem.id })),
    ).toMatchObject([{ type: 'portal.changed', passagemId: passagem.id, passagem: null }]);
    expect(m.mesa.estado.passagens).toEqual([]);
  });
});

describe('atravessar', () => {
  it('o mestre atravessa: a outra cena vai para a mesa e o grupo aparece na volta', () => {
    const m = montar();
    const ida = criar(m, { criarVolta: true });
    const saida = eventos(m.mesa.aplicar(m.ana, { type: 'portal.enter', passagemId: ida.id }));
    expect(saida[0]).toMatchObject({ type: 'map.activated', mapa: { id: m.porao.id } });
    expect(m.mesa.estado.mapa?.id).toBe(m.porao.id);
    // O Davi ainda não tinha token no porão: ganha um, numa casa em volta da chegada.
    const davi = tokenDoDavi(m);
    expect(davi).toBeDefined();
    expect(Math.abs((davi?.x ?? 0) - 500)).toBeLessThanOrEqual(100);
    expect(Math.abs((davi?.y ?? 0) - 400)).toBeLessThanOrEqual(100);

    // Volta: a passagem de ida foi gravada com a rua e reaparece; o grupo chega nela.
    const volta = m.mesa.estado.passagens[0];
    expect(volta?.destinoMapaId).toBe(m.rua.id);
    eventos(m.mesa.aplicar(m.ana, { type: 'portal.enter', passagemId: volta?.id ?? '' }));
    expect(m.mesa.estado.mapa?.id).toBe(m.rua.id);
    expect(m.mesa.estado.passagens.map((p) => p.id)).toEqual([ida.id]);
    const deVolta = tokenDoDavi(m);
    expect(Math.abs((deVolta?.x ?? 0) - 300)).toBeLessThanOrEqual(100);
    expect(Math.abs((deVolta?.y ?? 0) - 400)).toBeLessThanOrEqual(100);
  });

  it('sem chegada nem volta, o grupo aparece no meio da outra cena', () => {
    const m = montar();
    const ida = criar(m);
    eventos(m.mesa.aplicar(m.ana, { type: 'portal.enter', passagemId: ida.id }));
    const davi = tokenDoDavi(m);
    expect(Math.abs((davi?.x ?? 0) - 500)).toBeLessThanOrEqual(100);
    expect(Math.abs((davi?.y ?? 0) - 400)).toBeLessThanOrEqual(100);
  });

  it('a passagem que não leva o grupo só troca a cena', () => {
    const m = montar();
    const ida = criar(m, { trazerGrupo: false });
    const saida = eventos(m.mesa.aplicar(m.ana, { type: 'portal.enter', passagemId: ida.id }));
    expect(saida.some((e) => e.type === 'token.changed' || e.type === 'token.moved')).toBe(false);
    expect(tokenDoDavi(m)).toBeUndefined();
  });

  it('o jogador atravessa só a livre que vê', () => {
    const m = montar();
    const doMestre = criar(m);
    const pedir = criar(m, { acesso: 'pedir' });
    const escondida = criar(m, { acesso: 'livre', oculto: true });
    const livre = criar(m, { acesso: 'livre' });
    const tentar = (id: string) => m.mesa.aplicar(m.bia, { type: 'portal.enter', passagemId: id });

    expect(motivo(tentar(doMestre.id))).toBe('Só o mestre abre esta passagem.');
    expect(motivo(tentar(pedir.id))).toBe('Peça ao mestre para atravessar esta passagem.');
    // A escondida, para o jogador, não existe: nem a mensagem diz que há algo ali.
    expect(motivo(tentar(escondida.id))).toBe('Essa passagem não existe nesta cena.');
    expect(m.mesa.estado.mapa?.id).toBe(m.rua.id);

    eventos(tentar(livre.id));
    expect(m.mesa.estado.mapa?.id).toBe(m.porao.id);
  });

  it('a passagem sob o breu não se atravessa pelo jogador', () => {
    const m = montar();
    const livre = criar(m, { acesso: 'livre' });
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'darkness.add',
        forma: { tipo: 'retangulo', x: 0, y: 0, largura: 1000, altura: 1000 },
      }),
    );
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'portal.enter', passagemId: livre.id }))).toBe(
      'Essa passagem não existe nesta cena.',
    );
  });

  it('a cena de destino apagada recusa a travessia', () => {
    const m = montar();
    const ida = criar(m);
    m.db.delete(maps).where(eq(maps.id, m.porao.id)).run();
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'portal.enter', passagemId: ida.id }))).toBe(
      'Esse mapa não existe mais.',
    );
  });
});

describe('o que cada um recebe', () => {
  it('o jogador não recebe a escondida nem o destino, a chegada e a configuração', () => {
    const m = montar();
    criar(m, { oculto: true });
    const vista = criar(m, { acesso: 'livre', criarVolta: true });
    const jogador = { id: m.bia.id, papel: 'jogador' as const, personagemId: m.davi };
    const visao = projetarEstado(jogador, m.mesa.estado);
    expect(visao.passagens).toEqual([
      {
        id: vista.id,
        rotulo: vista.rotulo,
        icone: 'escada',
        x: 300,
        y: 400,
        area: null,
        acesso: 'livre',
      },
    ]);
    const mestre = projetarEstado(
      { id: m.ana.id, papel: 'mestre', personagemId: null },
      m.mesa.estado,
    );
    expect(mestre.passagens).toHaveLength(2);
  });

  it('esconder some com a passagem do jogador; revelar a traz sem o destino', () => {
    const m = montar();
    const passagem = criar(m);
    const jogador = { id: m.bia.id, papel: 'jogador' as const, personagemId: m.davi };
    const esconder = m.mesa.aplicar(m.ana, {
      type: 'portal.update',
      passagemId: passagem.id,
      oculto: true,
    });
    if (!esconder.ok) throw new Error(esconder.motivo);
    expect(
      projetarEventos(jogador, esconder.eventos, esconder.antes, esconder.depois),
    ).toMatchObject([{ type: 'portal.changed', passagemId: passagem.id, passagem: null }]);

    const mover = m.mesa.aplicar(m.ana, { type: 'portal.update', passagemId: passagem.id, x: 9 });
    if (!mover.ok) throw new Error(mover.motivo);
    expect(projetarEventos(jogador, mover.eventos, mover.antes, mover.depois)).toEqual([]);

    const revelar = m.mesa.aplicar(m.ana, {
      type: 'portal.update',
      passagemId: passagem.id,
      oculto: false,
    });
    if (!revelar.ok) throw new Error(revelar.motivo);
    const [evento] = projetarEventos(jogador, revelar.eventos, revelar.antes, revelar.depois);
    expect(evento?.type === 'portal.changed' && evento.passagem).toEqual({
      id: passagem.id,
      rotulo: passagem.rotulo,
      icone: 'escada',
      x: 9,
      y: 400,
      area: null,
      acesso: 'mestre',
    });
  });

  it('o breu esconde e revela a passagem para o jogador', () => {
    const m = montar();
    const passagem = criar(m);
    const jogador = { id: m.bia.id, papel: 'jogador' as const, personagemId: m.davi };
    const cobrir = m.mesa.aplicar(m.ana, {
      type: 'darkness.add',
      forma: { tipo: 'retangulo', x: 0, y: 0, largura: 1000, altura: 1000 },
    });
    if (!cobrir.ok) throw new Error(cobrir.motivo);
    const projetados = projetarEventos(jogador, cobrir.eventos, cobrir.antes, cobrir.depois);
    expect(projetados).toContainEqual(
      expect.objectContaining({ type: 'portal.changed', passagemId: passagem.id, passagem: null }),
    );
  });
});

describe('gravar no banco', () => {
  it('as passagens voltam com a cena depois de o servidor reiniciar', () => {
    const m = montar();
    const passagem = criar(m, { criarVolta: true, oculto: true, acesso: 'pedir' });
    m.mesas.salvarTudo();
    const outra = new Mesas(m.db).obter(m.caso);
    expect(outra.estado.passagens).toEqual([passagem]);
  });

  it('apagar a cena de destino com a de origem na mesa não quebra o salvamento', () => {
    const m = montar();
    criar(m);
    m.mesas.salvarTudo();
    m.db.delete(maps).where(eq(maps.id, m.porao.id)).run();
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'portal.update',
        passagemId: m.mesa.estado.passagens[0]?.id ?? '',
        x: 5,
      }),
    );
    expect(() => {
      m.mesas.salvarTudo();
    }).not.toThrow();
    expect(m.db.select().from(mapPortals).all()).toEqual([]);
  });
});

describe('passagem de área', () => {
  const FACHADA = [
    { x: 100, y: 100 },
    { x: 300, y: 100 },
    { x: 300, y: 300 },
    { x: 100, y: 300 },
  ];

  it('o centro é o meio da área; a área vai para o jogador, o destino não', () => {
    const m = montar();
    const fachada = criar(m, { x: undefined, y: undefined, area: FACHADA, acesso: 'livre' });
    expect(fachada).toMatchObject({ area: FACHADA, x: 200, y: 200 });
    const jogador = { id: m.bia.id, papel: 'jogador' as const, personagemId: m.davi };
    expect(projetarEstado(jogador, m.mesa.estado).passagens).toEqual([
      {
        id: fachada.id,
        rotulo: fachada.rotulo,
        icone: 'escada',
        x: 200,
        y: 200,
        area: FACHADA,
        acesso: 'livre',
      },
    ]);
  });

  it('um ponto ou uma área: nem os dois, nem nenhum', () => {
    const m = montar();
    const base = { type: 'portal.create', destinoMapaId: m.porao.id, rotulo: 'Casa' };
    expect(motivo(m.mesa.aplicar(m.ana, base))).toBe(
      'Diga onde fica a passagem: um ponto ou uma área.',
    );
    expect(motivo(m.mesa.aplicar(m.ana, { ...base, x: 1, y: 1, area: FACHADA }))).toBe(
      'Diga onde fica a passagem: um ponto ou uma área.',
    );
  });

  it('arrastar leva a área inteira; redesenhar troca a área; o ponto não vira área', () => {
    const m = montar();
    const fachada = criar(m, { x: undefined, y: undefined, area: FACHADA });
    eventos(
      m.mesa.aplicar(m.ana, { type: 'portal.update', passagemId: fachada.id, x: 250, y: 200 }),
    );
    expect(m.mesa.estado.passagens[0]).toMatchObject({
      x: 250,
      y: 200,
      area: [
        { x: 150, y: 100 },
        { x: 350, y: 100 },
        { x: 350, y: 300 },
        { x: 150, y: 300 },
      ],
    });
    const triangulo = [
      { x: 0, y: 0 },
      { x: 30, y: 0 },
      { x: 0, y: 30 },
    ];
    eventos(
      m.mesa.aplicar(m.ana, { type: 'portal.update', passagemId: fachada.id, area: triangulo }),
    );
    expect(m.mesa.estado.passagens[0]).toMatchObject({ area: triangulo, x: 10, y: 10 });

    const ponto = criar(m);
    expect(
      motivo(
        m.mesa.aplicar(m.ana, { type: 'portal.update', passagemId: ponto.id, area: triangulo }),
      ),
    ).toBe('Esta passagem é um ponto: mova o ponto no mapa.');
  });

  it('a área volta do banco', () => {
    const m = montar();
    const fachada = criar(m, { x: undefined, y: undefined, area: FACHADA });
    m.mesas.salvarTudo();
    expect(new Mesas(m.db).obter(m.caso).estado.passagens).toEqual([fachada]);
  });
});

describe('pedir para atravessar', () => {
  function pedir(m: Montagem, passagemId: string) {
    return m.mesa.aplicar(m.bia, { type: 'portal.request', passagemId });
  }

  it('o jogador pede; o mestre vê o pedido e o outro jogador não', () => {
    const m = montar();
    const porta = criar(m, { acesso: 'pedir' });
    const r = pedir(m, porta.id);
    const [evento] = eventos(r);
    expect(evento).toMatchObject({
      type: 'portal.requestsChanged',
      pedidos: [{ passagemId: porta.id, rotulo: porta.rotulo, autorId: m.bia.id }],
    });
    if (!r.ok) return;
    const caio = { id: m.caio.id, papel: 'jogador' as const, personagemId: null };
    const bia = { id: m.bia.id, papel: 'jogador' as const, personagemId: m.davi };
    expect(projetarEventos(caio, r.eventos, r.antes, r.depois)).toMatchObject([
      { type: 'portal.requestsChanged', pedidos: [] },
    ]);
    expect(projetarEstado(bia, m.mesa.estado).pedidosDePassagem).toHaveLength(1);
    expect(projetarEstado(caio, m.mesa.estado).pedidosDePassagem).toEqual([]);
  });

  it('pedir duas vezes, pedir na livre, na do mestre ou na escondida é recusado', () => {
    const m = montar();
    const porta = criar(m, { acesso: 'pedir' });
    eventos(pedir(m, porta.id));
    expect(motivo(pedir(m, porta.id))).toBe('Você já pediu para atravessar. Espere o mestre.');
    expect(motivo(pedir(m, criar(m, { acesso: 'livre' }).id))).toBe(
      'Esta passagem é livre: atravesse direto.',
    );
    expect(motivo(pedir(m, criar(m).id))).toBe('Só o mestre abre esta passagem.');
    expect(motivo(pedir(m, criar(m, { acesso: 'pedir', oculto: true }).id))).toBe(
      'Essa passagem não existe nesta cena.',
    );
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'portal.request', passagemId: porta.id }))).toBe(
      'O mestre atravessa direto, sem pedir.',
    );
  });

  it('aceitar atravessa com o grupo e leva todos os pedidos da cena', () => {
    const m = montar();
    const porta = criar(m, { acesso: 'pedir' });
    eventos(pedir(m, porta.id));
    const pedidoId = m.mesa.estado.pedidosDePassagem?.[0]?.id ?? '';
    expect(
      motivo(m.mesa.aplicar(m.bia, { type: 'portal.resolveRequest', pedidoId, aceitar: true })),
    ).toBe('Só o mestre mexe nas passagens.');
    const r = m.mesa.aplicar(m.ana, { type: 'portal.resolveRequest', pedidoId, aceitar: true });
    expect(eventos(r)[0]).toMatchObject({ type: 'map.activated', mapa: { id: m.porao.id } });
    expect(m.mesa.estado.pedidosDePassagem).toEqual([]);
    expect(tokenDoDavi(m)).toBeDefined();
    if (!r.ok) return;
    const bia = { id: m.bia.id, papel: 'jogador' as const, personagemId: m.davi };
    const estado = projetarEventos(bia, r.eventos, r.antes, r.depois).find(
      (e) => e.type === 'mesa.estado',
    );
    expect(estado?.type === 'mesa.estado' && estado.estado.pedidosDePassagem).toEqual([]);
  });

  it('recusar tira o pedido e avisa só quem pediu', () => {
    const m = montar();
    const porta = criar(m, { acesso: 'pedir' });
    eventos(pedir(m, porta.id));
    const pedidoId = m.mesa.estado.pedidosDePassagem?.[0]?.id ?? '';
    const saida = eventos(
      m.mesa.aplicar(m.ana, { type: 'portal.resolveRequest', pedidoId, aceitar: false }),
    );
    expect(saida).toMatchObject([
      { type: 'portal.requestsChanged', pedidos: [] },
      {
        type: 'chat.message',
        para: m.bia.id,
        texto: 'O mestre não abriu a passagem Escada para o porão agora.',
      },
    ]);
    expect(m.mesa.estado.mapa?.id).toBe(m.rua.id);
    expect(
      motivo(m.mesa.aplicar(m.ana, { type: 'portal.resolveRequest', pedidoId, aceitar: true })),
    ).toBe('Esse pedido não está mais esperando.');
  });

  it('apagar a passagem tira os pedidos dela', () => {
    const m = montar();
    const porta = criar(m, { acesso: 'pedir' });
    eventos(pedir(m, porta.id));
    const saida = eventos(m.mesa.aplicar(m.ana, { type: 'portal.delete', passagemId: porta.id }));
    expect(saida).toContainEqual(
      expect.objectContaining({ type: 'portal.requestsChanged', pedidos: [] }),
    );
  });

  it('trocar de cena por fora também leva os pedidos', () => {
    const m = montar();
    const porta = criar(m, { acesso: 'pedir' });
    eventos(pedir(m, porta.id));
    eventos(m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: m.porao.id }));
    expect(m.mesa.estado.pedidosDePassagem).toEqual([]);
  });

  it('o pedido sobrevive ao servidor reiniciar', () => {
    const m = montar();
    const porta = criar(m, { acesso: 'pedir' });
    eventos(pedir(m, porta.id));
    m.mesas.salvarTudo();
    expect(new Mesas(m.db).obter(m.caso).estado.pedidosDePassagem).toEqual(
      m.mesa.estado.pedidosDePassagem,
    );
  });
});
