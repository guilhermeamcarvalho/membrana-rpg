// Itens na mesa (issue 240): equipar muda a proteção; curar rola, respeita o modo, aplica e gasta a
// carga com desfazer; o "rolar" dos itens do mestre funciona; o Taser volta a cada cena; o jogador
// só mexe nos próprios itens e o mestre, em qualquer ficha.
import { afterEach, describe, expect, it } from 'vitest';
import {
  fichaDoDavi,
  ID_OP2,
  ITENS_PRONTOS,
  migrarFicha,
  type FichaOp2,
  type ItemDaFicha,
  type ParticipanteDoCombate,
  type Rng,
} from '@membrana/shared';
import { eq } from 'drizzle-orm';
import { characters, memberships } from '../db/schema.ts';
import { bancoDeTeste, casoDeTeste } from '../teste/apoio.ts';
import type { ResultadoDoComando } from './Mesa.ts';
import { Mesas } from './mesas.ts';

const bancos: { close: () => void }[] = [];
afterEach(() => {
  for (const banco of bancos.splice(0)) banco.close();
});

function pronto(nome: string, id: string, extra: Partial<ItemDaFicha> = {}): ItemDaFicha {
  const item = ITENS_PRONTOS.find((i) => i.nome === nome);
  if (!item) throw new Error(`sem ${nome}`);
  return { id, ...item, ...extra };
}

const ITENS: ItemDaFicha[] = [
  pronto('Colete leve', 'colete'),
  pronto('Curativo / Pomada', 'curativo'),
  pronto('Kit de primeiros socorros', 'kit'),
  pronto('Bebida forte / Café / Calmante', 'bebida'),
  pronto('Adrenalina injetável', 'adrenalina'),
  pronto('Taser', 'taser', { equipado: true }),
  pronto('Lanterna', 'lanterna', { equipado: true }),
  pronto('Fuzil de assalto', 'fuzil', { equipado: true }),
  pronto('Disparador de dardos', 'dardos', { equipado: true }),
  {
    id: 'amuleto',
    nome: 'Amuleto do mestre',
    descricao: '',
    espacos: 0,
    dados: [{ rotulo: 'Sorte', expressao: '2d6' }],
  },
];

function montar() {
  const { db, sqlite } = bancoDeTeste();
  const pessoas = casoDeTeste({ db });
  // O sorteio muda por teste: 0 tira o mínimo em todo dado; perto de 1, o máximo.
  const dado = { valor: 0 };
  const sorteio: Rng = () => dado.valor;
  const mesas = new Mesas(db, { sorteio });
  bancos.push({
    close: () => {
      mesas.salvarTudo();
      sqlite.close();
    },
  });

  const ficha = (id: string) =>
    migrarFicha(db.select().from(characters).where(eq(characters.id, id)).get()?.ficha);
  const mudar = (id: string, mudanca: Partial<FichaOp2>) => {
    db.update(characters)
      .set({ ficha: { ...ficha(id), ...mudanca } })
      .where(eq(characters.id, id))
      .run();
  };
  mudar(pessoas.davi, { itens: ITENS, pv: 10 });

  // Caio joga com a Eva, uma aliada do Davi.
  const { id: eva } = db
    .insert(characters)
    .values({
      ownerId: pessoas.caio.id,
      campaignId: pessoas.caso,
      systemId: ID_OP2,
      ficha: { ...fichaDoDavi(), nome: 'Eva', itens: [], pv: 0 },
    })
    .returning({ id: characters.id })
    .get();
  db.update(memberships)
    .set({ characterId: eva })
    .where(eq(memberships.userId, pessoas.caio.id))
    .run();

  const mesa = mesas.obter(pessoas.caso);
  const item = (id: string) => ficha(pessoas.davi).itens.find((i) => i.id === id);
  return { db, mesa, dado, ficha, mudar, item, eva, ...pessoas };
}

function ok(r: ResultadoDoComando) {
  if (!r.ok) throw new Error(`recusado: ${r.motivo}`);
  return r;
}

function motivo(r: ResultadoDoComando): string {
  if (r.ok) throw new Error('era para recusar');
  return r.motivo;
}

const ultimoUso = (r: ReturnType<typeof ok>) => r.depois.usosDeItens?.at(-1);

function davi(personagemId: string, donoId: string): ParticipanteDoCombate {
  return {
    id: 'p_davi',
    tipo: 'jogador',
    nome: 'Davi',
    tokenId: null,
    donoId,
    personagemId,
    iniciativa: 15,
    oculto: false,
    incapacitado: false,
    condicoes: [],
  };
}

const ZUMBI: ParticipanteDoCombate = {
  id: 'p_zumbi',
  tipo: 'npc',
  nome: 'Zumbi',
  tokenId: null,
  donoId: null,
  personagemId: null,
  iniciativa: 5,
  oculto: false,
  incapacitado: false,
  condicoes: [],
  pv: 12,
  pvMax: 12,
  pd: 4,
  pdMax: 4,
};

describe('permissões', () => {
  it('o jogador só usa os próprios itens; o mestre opera qualquer ficha', () => {
    const { mesa, ana, bia, caio, davi: daviId, ficha } = montar();
    expect(
      motivo(
        mesa.aplicar(caio, {
          type: 'item.toggleEquip',
          personagemId: daviId,
          itemId: 'colete',
        }),
      ),
    ).toMatch(/Só quem joga/);
    expect(motivo(mesa.aplicar(bia, { type: 'item.use', itemId: 'nada', acaoIndex: 0 }))).toMatch(
      /não está na ficha/,
    );
    expect(
      motivo(mesa.aplicar(bia, { type: 'item.use', itemId: 'lanterna', acaoIndex: 3 })),
    ).toMatch(/não tem essa ação/);

    // Sem personagemId, vale o de quem manda.
    ok(mesa.aplicar(bia, { type: 'item.use', itemId: 'lanterna', acaoIndex: 0 }));
    expect(ficha(daviId).itens.find((i) => i.id === 'lanterna')?.acoes?.[0]).toMatchObject({
      ligado: true,
    });
    // O mestre manda pelo personagem.
    ok(mesa.aplicar(ana, { type: 'item.toggleEquip', personagemId: daviId, itemId: 'colete' }));
    expect(ficha(daviId).itens.find((i) => i.id === 'colete')?.equipado).toBe(true);
  });

  it('atacar com o item é pelo combate', () => {
    const { mesa, bia } = montar();
    expect(motivo(mesa.aplicar(bia, { type: 'item.use', itemId: 'fuzil', acaoIndex: 0 }))).toMatch(
      /botão Atacar/,
    );
  });
});

describe('itens amaldiçoados (Cap. 6)', () => {
  it('sem a ligação, o item não é usado; ligado, funciona', () => {
    const { mesa, bia, mudar, ficha, davi: daviId } = montar();
    const maldita = (ligado: boolean) =>
      ficha(daviId).itens.map((i) =>
        i.id === 'lanterna'
          ? {
              ...i,
              maldicao: { gatilho: 'ao-usar' as const, descricao: 'Sussurra seu nome.' },
              ...(ligado && { ligado: true }),
            }
          : i,
      );
    mudar(daviId, { itens: maldita(false) });
    expect(motivo(mesa.aplicar(bia, { type: 'item.use', itemId: 'lanterna', acaoIndex: 0 }))).toBe(
      'Lanterna é amaldiçoado: ligue-se a ele na ficha antes de usar.',
    );

    mudar(daviId, { itens: maldita(true) });
    ok(mesa.aplicar(bia, { type: 'item.use', itemId: 'lanterna', acaoIndex: 0 }));
  });
});

describe('equipar', () => {
  it('equipar muda a proteção no combate e a perícia na ficha', () => {
    const { mesa, ana, bia, davi: daviId, ficha } = montar();
    ok(mesa.aplicar(ana, { type: 'combat.start', participantes: [davi(daviId, bia.id), ZUMBI] }));
    const protecao = (r: ReturnType<typeof ok>) =>
      r.depois.combate?.participantes.find((p) => p.id === 'p_davi')?.protecao;
    expect(mesa.estado.combate?.participantes[0]?.protecao).toBe(0);

    const vestiu = ok(mesa.aplicar(bia, { type: 'item.toggleEquip', itemId: 'colete' }));
    expect(protecao(vestiu)).toBe(2);
    expect(vestiu.eventos.map((e) => e.type)).toEqual(['combat.updated', 'character.changed']);
    expect(ficha(daviId).itens.find((i) => i.id === 'colete')?.equipado).toBe(true);

    const tirou = ok(mesa.aplicar(bia, { type: 'item.toggleEquip', itemId: 'colete' }));
    expect(protecao(tirou)).toBe(0);
  });

  it('só 4 itens vestidos ao mesmo tempo: o 5º é recusado (Cap. 3)', () => {
    const { mesa, bia, mudar, davi: daviId } = montar();
    const roupa = (id: string, equipado: boolean): ItemDaFicha => ({
      id,
      nome: `Roupa ${id}`,
      descricao: '',
      espacos: 0,
      vestido: true,
      equipado,
    });
    mudar(daviId, {
      itens: [
        roupa('a', true),
        roupa('b', true),
        roupa('c', true),
        roupa('d', true),
        roupa('e', false),
        pronto('Lanterna', 'lanterna', { equipado: true }),
      ],
    });
    expect(motivo(mesa.aplicar(bia, { type: 'item.toggleEquip', itemId: 'e' }))).toBe(
      'Você já veste 4 itens: tire um antes.',
    );
    // O que se empunha não conta; tirando uma roupa, a 5ª entra.
    ok(mesa.aplicar(bia, { type: 'item.toggleEquip', itemId: 'lanterna' }));
    ok(mesa.aplicar(bia, { type: 'item.toggleEquip', itemId: 'a' }));
    ok(mesa.aplicar(bia, { type: 'item.toggleEquip', itemId: 'e' }));
  });

  it('duas mãos (Cap. 3): sacar com as mãos cheias é recusado; o da mochila não se equipa', () => {
    const { mesa, bia, mudar, ficha, davi: daviId } = montar();
    mudar(daviId, {
      itens: [
        pronto('Pistola / Revólver', 'pistola', { equipado: true }),
        pronto('Fuzil de assalto', 'fuzil'),
        pronto('Lanterna', 'lanterna'),
        pronto('Kit de primeiros socorros', 'kit'),
      ],
    });
    // O fuzil é de duas mãos: com a pistola numa, não cabe.
    expect(motivo(mesa.aplicar(bia, { type: 'item.toggleEquip', itemId: 'fuzil' }))).toBe(
      'Mãos ocupadas: guarde Pistola / Revólver antes.',
    );
    expect(motivo(mesa.aplicar(bia, { type: 'item.toggleEquip', itemId: 'kit' }))).toBe(
      'Kit de primeiros socorros não se empunha nem se veste: fica na mochila.',
    );
    // A lanterna na mochila não acende; sacada (na outra mão), acende.
    expect(motivo(mesa.aplicar(bia, { type: 'item.use', itemId: 'lanterna', acaoIndex: 0 }))).toBe(
      'Saque Lanterna antes de usar.',
    );
    ok(mesa.aplicar(bia, { type: 'item.toggleEquip', itemId: 'lanterna' }));
    ok(mesa.aplicar(bia, { type: 'item.use', itemId: 'lanterna', acaoIndex: 0 }));
    // Guardar a pistola libera a mão, mas o fuzil ainda precisa das duas.
    ok(mesa.aplicar(bia, { type: 'item.toggleEquip', itemId: 'pistola' }));
    expect(motivo(mesa.aplicar(bia, { type: 'item.toggleEquip', itemId: 'fuzil' }))).toBe(
      'Mãos ocupadas: guarde Lanterna antes.',
    );
    ok(mesa.aplicar(bia, { type: 'item.toggleEquip', itemId: 'lanterna' }));
    ok(mesa.aplicar(bia, { type: 'item.toggleEquip', itemId: 'fuzil' }));
    expect(ficha(daviId).itens.find((i) => i.id === 'fuzil')?.equipado).toBe(true);
  });
});

describe('curar', () => {
  it('assistido (fora do combate): rola e gasta a carga; o mestre aplica; desfazer volta tudo', () => {
    const { mesa, ana, bia, dado, ficha, item, davi: daviId } = montar();
    dado.valor = 0.99;
    const usou = ok(mesa.aplicar(bia, { type: 'item.use', itemId: 'curativo', acaoIndex: 0 }));
    const uso = ultimoUso(usou);
    expect(uso).toMatchObject({
      estado: 'pendente',
      valor: 8,
      itemNome: 'Curativo / Pomada',
      alvoPersonagemId: daviId,
      gastouCarga: true,
    });
    expect(item('curativo')?.cargas?.atual).toBe(0);
    expect(ficha(daviId).pv).toBe(10);
    expect(usou.eventos.map((e) => e.type)).toEqual(['item.used', 'character.changed']);

    // Sem carga, recusa.
    expect(
      motivo(mesa.aplicar(bia, { type: 'item.use', itemId: 'curativo', acaoIndex: 0 })),
    ).toMatch(/sem carga/);

    if (!uso) throw new Error('sem uso');
    expect(motivo(mesa.aplicar(bia, { type: 'item.applyUse', usoId: uso.id }))).toMatch(/mestre/);
    const aplicou = ok(mesa.aplicar(ana, { type: 'item.applyUse', usoId: uso.id }));
    expect(ultimoUso(aplicou)?.estado).toBe('aplicado');
    expect(ficha(daviId).pv).toBe(17);
    expect(motivo(mesa.aplicar(ana, { type: 'item.applyUse', usoId: uso.id }))).toMatch(
      /não está esperando/,
    );

    // Outro jogador não desfaz o uso do Davi; a dona do personagem desfaz.
    const desfez = ok(mesa.aplicar(bia, { type: 'item.undoUse', usoId: uso.id }));
    expect(ultimoUso(desfez)?.estado).toBe('desfeito');
    expect(ficha(daviId).pv).toBe(10);
    expect(item('curativo')?.cargas?.atual).toBe(1);
    expect(motivo(mesa.aplicar(bia, { type: 'item.undoUse', usoId: uso.id }))).toMatch(
      /já foi desfeito/,
    );
    expect(motivo(mesa.aplicar(bia, { type: 'item.undoUse', usoId: 'uso_x' }))).toMatch(
      /não pode mais/,
    );
  });

  it('automático no combate: aplica pelo ajuste do combate e desfaz pelo mesmo caminho', () => {
    const { mesa, ana, bia, dado, ficha, item, davi: daviId } = montar();
    ok(mesa.aplicar(ana, { type: 'combat.start', participantes: [davi(daviId, bia.id), ZUMBI] }));
    ok(mesa.aplicar(ana, { type: 'combat.setMode', modo: 'automatico' }));
    dado.valor = 0;
    const usou = ok(mesa.aplicar(bia, { type: 'item.use', itemId: 'curativo', acaoIndex: 0 }));
    expect(ultimoUso(usou)).toMatchObject({ estado: 'aplicado', valor: 3 });
    expect(ultimoUso(usou)?.registroId).toMatch(/^aju_/);
    expect(usou.eventos.map((e) => e.type)).toContain('combat.vitalsChanged');
    expect(ficha(daviId).pv).toBe(13);
    expect(usou.depois.combate?.turno?.acaoImportante).toBe(true);

    // A ação importante já foi: o segundo item não sai neste turno.
    expect(motivo(mesa.aplicar(bia, { type: 'item.use', itemId: 'kit', acaoIndex: 0 }))).toMatch(
      /ação importante/,
    );

    const uso = ultimoUso(usou);
    if (!uso) throw new Error('sem uso');
    const desfez = ok(mesa.aplicar(bia, { type: 'item.undoUse', usoId: uso.id }));
    expect(desfez.eventos.map((e) => e.type)).toContain('combat.vitalsUndone');
    expect(ficha(daviId).pv).toBe(10);
    expect(item('curativo')?.cargas?.atual).toBe(1);
  });

  it('manual: só gasta a carga e avisa; nada rola', () => {
    const { mesa, ana, bia, ficha, item, davi: daviId } = montar();
    ok(mesa.aplicar(ana, { type: 'combat.start', participantes: [davi(daviId, bia.id), ZUMBI] }));
    ok(mesa.aplicar(ana, { type: 'combat.setMode', modo: 'manual' }));
    const usou = ok(mesa.aplicar(bia, { type: 'item.use', itemId: 'curativo', acaoIndex: 0 }));
    expect(ultimoUso(usou)).toMatchObject({ estado: 'anunciado', rolagem: null });
    expect(ultimoUso(usou)?.detalhes).toContain('Modo manual: role e aplique a cura à mão.');
    expect(item('curativo')?.cargas?.atual).toBe(0);
    expect(ficha(daviId).pv).toBe(10);
  });

  it('com Medicina DT 7, o teste vai para o registro e melhora a cura', () => {
    const { mesa, ana, bia, dado, davi: daviId } = montar();
    dado.valor = 0.99;
    const usou = ok(
      mesa.aplicar(bia, { type: 'item.use', itemId: 'kit', acaoIndex: 0, comMelhoria: true }),
    );
    expect(usou.eventos.map((e) => e.type)).toContain('test.resolved');
    expect(ultimoUso(usou)).toMatchObject({ melhorou: true, valor: 14 });
    expect(
      motivo(
        mesa.aplicar(ana, {
          type: 'item.use',
          personagemId: daviId,
          itemId: 'curativo',
          acaoIndex: 0,
          comMelhoria: true,
        }),
      ),
    ).toMatch(/não tem teste/);
  });

  it('cura num aliado; adrenalina acorda quem caiu; o que não faria nada é recusado', () => {
    const { mesa, ana, bia, ficha, eva, mudar, davi: daviId } = montar();
    // Bebida só em quem usa.
    expect(
      motivo(mesa.aplicar(bia, { type: 'item.use', itemId: 'bebida', acaoIndex: 0, alvoId: eva })),
    ).toMatch(/só cura quem usa/);
    expect(
      motivo(
        mesa.aplicar(bia, { type: 'item.use', itemId: 'adrenalina', acaoIndex: 0, alvoId: 'x' }),
      ),
    ).toMatch(/não está neste caso/);
    // O Davi não está caído.
    expect(
      motivo(mesa.aplicar(bia, { type: 'item.use', itemId: 'adrenalina', acaoIndex: 0 })),
    ).toMatch(/não está caído/);

    mudar(eva, { condicoes: ['inconsciente'] });
    const usou = ok(
      mesa.aplicar(bia, { type: 'item.use', itemId: 'adrenalina', acaoIndex: 0, alvoId: eva }),
    );
    const uso = ultimoUso(usou);
    if (!uso) throw new Error('sem uso');
    expect(uso).toMatchObject({ alvoNome: 'Eva', recurso: 'acordar', estado: 'pendente' });
    ok(mesa.aplicar(ana, { type: 'item.applyUse', usoId: uso.id }));
    expect(ficha(eva)).toMatchObject({ pv: 1, condicoes: [] });

    // PV cheio: nada a curar.
    mudar(daviId, { pv: 17 });
    expect(motivo(mesa.aplicar(bia, { type: 'item.use', itemId: 'kit', acaoIndex: 0 }))).toMatch(
      /PV máximo/,
    );
  });
});

describe('efeitos, rolagens e cargas', () => {
  it('o item do mestre só com dados rola pelo botão', () => {
    const { mesa, bia, dado } = montar();
    dado.valor = 0.99;
    const r = ok(mesa.aplicar(bia, { type: 'item.use', itemId: 'amuleto', acaoIndex: 0 }));
    expect(ultimoUso(r)).toMatchObject({
      tipo: 'rolar',
      acaoNome: 'Sorte',
      valor: 12,
      rolagem: { expressao: '2d6', dados: [6, 6], total: 12 },
    });
  });

  it('o Taser gasta a carga, avisa a resistência e volta na cena nova', () => {
    const { mesa, ana, bia, item } = montar();
    const r = ok(mesa.aplicar(bia, { type: 'item.use', itemId: 'taser', acaoIndex: 0 }));
    expect(ultimoUso(r)?.detalhes).toEqual([
      'Resistência: Vigor DT 10 (passou, sem efeito).',
      'Condição: paralisado (1 rodada).',
    ]);
    expect(item('taser')?.cargas?.atual).toBe(0);
    expect(motivo(mesa.aplicar(bia, { type: 'item.use', itemId: 'taser', acaoIndex: 0 }))).toMatch(
      /sem carga/,
    );

    const cena = ok(mesa.aplicar(ana, { type: 'scene.reset' }));
    expect(cena.eventos.map((e) => e.type)).toEqual(['scene.changed', 'character.changed']);
    expect(item('taser')?.cargas?.atual).toBe(1);
    // Nada a recarregar: a cena nova não mexe nas fichas.
    expect(ok(mesa.aplicar(ana, { type: 'scene.reset' })).eventos.map((e) => e.type)).toEqual([
      'scene.changed',
    ]);
  });

  it('recarregar: munição pelo jogador; consumível só pelo mestre', () => {
    const { mesa, ana, bia, item, mudar, ficha, davi: daviId } = montar();
    expect(motivo(mesa.aplicar(bia, { type: 'item.recharge', itemId: 'fuzil' }))).toMatch(
      /todas as cargas/,
    );
    expect(motivo(mesa.aplicar(bia, { type: 'item.recharge', itemId: 'lanterna' }))).toMatch(
      /não tem cargas/,
    );
    mudar(daviId, {
      itens: ficha(daviId).itens.map((i) =>
        i.cargas ? { ...i, cargas: { ...i.cargas, atual: 0 } } : i,
      ),
    });
    ok(mesa.aplicar(bia, { type: 'item.recharge', itemId: 'fuzil' }));
    expect(item('fuzil')?.cargas?.atual).toBe(1);
    expect(motivo(mesa.aplicar(bia, { type: 'item.recharge', itemId: 'curativo' }))).toMatch(
      /só o mestre/,
    );
    ok(mesa.aplicar(ana, { type: 'item.recharge', personagemId: daviId, itemId: 'curativo' }));
    expect(item('curativo')?.cargas?.atual).toBe(1);
  });

  it('a Rajada soma +d6 ao ataque e gasta a carga do fuzil; sem carga, não dispara', () => {
    const { mesa, ana, bia, item, davi: daviId } = montar();
    ok(mesa.aplicar(ana, { type: 'combat.start', participantes: [davi(daviId, bia.id), ZUMBI] }));
    const armas = mesa.estado.combate?.participantes[0]?.armas ?? [];
    const rajada = armas.findIndex((a) => a.nome === 'Fuzil de assalto (Rajada)');
    expect(armas[rajada]).toMatchObject({ itemId: 'fuzil', consomeCarga: true, rajada: true });

    // Sem o d6 da rajada, os dados não fecham com o teste (Cap. 3, "Automática").
    expect(
      motivo(
        mesa.aplicar(bia, {
          type: 'combat.attackDeclare',
          atacanteId: 'p_davi',
          alvoId: 'p_zumbi',
          arma: rajada,
          dados: { valores: [5, 4], origem: 'app' },
        }),
      ),
    ).toBeTruthy();
    ok(
      mesa.aplicar(bia, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_davi',
        alvoId: 'p_zumbi',
        arma: rajada,
        // Pontaria: Físico d8, Pontaria d6 e o d6 da rajada, rolados no modal.
        dados: { valores: [5, 4, 6], origem: 'app' },
      }),
    );
    const rolados = mesa.estado.combate?.ultimoAtaque?.ataque.dados ?? [];
    expect(rolados.map((d) => d.tipo)).toEqual(['d8', 'd6', 'd6']);
    expect(item('fuzil')?.cargas?.atual).toBe(0);

    // Tiro em quem não tem escudo resolve na hora; o que ficar esperando, o mestre cancela.
    const ataque = mesa.estado.combate?.ataque;
    if (ataque) ok(mesa.aplicar(ana, { type: 'combat.attackCancel', ataqueId: ataque.id }));
    expect(
      motivo(
        mesa.aplicar(ana, {
          type: 'combat.attackDeclare',
          atacanteId: 'p_davi',
          alvoId: 'p_zumbi',
          arma: rajada,
          dados: { valores: [5, 4, 6], origem: 'app' },
        }),
      ),
    ).toMatch(/sem carga/);
  });

  it('recarregar a arma Automática no combate gasta a ação importante da vez', () => {
    const { mesa, ana, bia, item, mudar, ficha, davi: daviId } = montar();
    mudar(daviId, {
      itens: ficha(daviId).itens.map((i) =>
        i.id === 'fuzil' && i.cargas ? { ...i, cargas: { ...i.cargas, atual: 0 } } : i,
      ),
    });
    ok(mesa.aplicar(ana, { type: 'combat.start', participantes: [davi(daviId, bia.id), ZUMBI] }));
    // Na vez do zumbi, o Davi não recarrega.
    ok(mesa.aplicar(ana, { type: 'combat.nextTurn' }));
    expect(motivo(mesa.aplicar(bia, { type: 'item.recharge', itemId: 'fuzil' }))).toMatch(
      /não é o seu turno/i,
    );
    ok(mesa.aplicar(ana, { type: 'combat.nextTurn' }));
    ok(mesa.aplicar(bia, { type: 'item.recharge', itemId: 'fuzil' }));
    expect(item('fuzil')?.cargas?.atual).toBe(1);
    expect(mesa.estado.combate?.turno?.acaoImportante).toBe(true);
    // A ação importante já foi: atacar fica para o próximo turno.
    const armas = mesa.estado.combate?.participantes[0]?.armas ?? [];
    expect(
      motivo(
        mesa.aplicar(bia, {
          type: 'combat.attackDeclare',
          atacanteId: 'p_davi',
          alvoId: 'p_zumbi',
          arma: armas.findIndex((a) => a.nome === 'Fuzil de assalto (Tiro)'),
          dados: { valores: [5, 4], origem: 'app' },
        }),
      ),
    ).toMatch(/ação importante/);
  });

  it('fora do combate, recarregar é livre', () => {
    const { mesa, bia, item, mudar, ficha, davi: daviId } = montar();
    mudar(daviId, {
      itens: ficha(daviId).itens.map((i) =>
        i.id === 'dardos' && i.cargas ? { ...i, cargas: { ...i.cargas, atual: 2 } } : i,
      ),
    });
    ok(mesa.aplicar(bia, { type: 'item.recharge', itemId: 'dardos' }));
    expect(item('dardos')?.cargas?.atual).toBe(5);
  });

  it('o dardo Sonífero não fere: gasta 1 dos 5 dardos e o alvo faz Vigor DT 10', () => {
    const { mesa, ana, bia, item, davi: daviId } = montar();
    ok(mesa.aplicar(ana, { type: 'combat.start', participantes: [davi(daviId, bia.id), ZUMBI] }));
    const armas = mesa.estado.combate?.participantes[0]?.armas ?? [];
    const dardo = armas.findIndex((a) => a.nome === 'Disparador de dardos');
    expect(armas[dardo]).toMatchObject({ sonifero: true, consomeCarga: true });
    ok(
      mesa.aplicar(bia, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_davi',
        alvoId: 'p_zumbi',
        arma: dardo,
        dados: { valores: [7, 6], origem: 'app' },
      }),
    );
    const ataque = mesa.estado.combate?.ataque;
    if (ataque?.fase === 'reacao') {
      ok(mesa.aplicar(ana, { type: 'combat.attackReact', ataqueId: ataque.id, reacao: 'nenhuma' }));
    }
    const ultimo = mesa.estado.combate?.ultimoAtaque;
    expect(ultimo).toMatchObject({ acertou: true, dano: 0, estado: 'sem-dano', sonifero: {} });
    expect(item('dardos')?.cargas?.atual).toBe(4);
    const zumbi = () => mesa.estado.combate?.participantes.find((p) => p.id === 'p_zumbi');
    expect(zumbi()?.pv).toBe(12);

    const ataqueId = ultimo?.ataqueId ?? '';
    // Quem joga com o Davi não rola pelo zumbi; o mestre marca o que rolou na mão.
    expect(
      motivo(mesa.aplicar(bia, { type: 'combat.soniferoResist', ataqueId, passou: false })),
    ).toMatch(/quem joga com Zumbi/);
    ok(mesa.aplicar(ana, { type: 'combat.soniferoResist', ataqueId, passou: false }));
    expect(zumbi()?.condicoes).toContain('inconsciente');
    expect(mesa.estado.combate?.ultimoAtaque?.sonifero).toEqual({
      resistencia: { passou: false, total: null },
    });
    expect(
      motivo(mesa.aplicar(ana, { type: 'combat.soniferoResist', ataqueId, passou: true })),
    ).toMatch(/já fez o Vigor/);
  });

  it('passando no Vigor, o alvo do dardo fica Exposto por 1 rodada', () => {
    const { mesa, ana, bia, davi: daviId } = montar();
    ok(mesa.aplicar(ana, { type: 'combat.start', participantes: [davi(daviId, bia.id), ZUMBI] }));
    const armas = mesa.estado.combate?.participantes[0]?.armas ?? [];
    ok(
      mesa.aplicar(bia, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_davi',
        alvoId: 'p_zumbi',
        arma: armas.findIndex((a) => a.nome === 'Disparador de dardos'),
        dados: { valores: [7, 6], origem: 'app' },
      }),
    );
    const ataque = mesa.estado.combate?.ataque;
    if (ataque?.fase === 'reacao') {
      ok(mesa.aplicar(ana, { type: 'combat.attackReact', ataqueId: ataque.id, reacao: 'nenhuma' }));
    }
    const ataqueId = mesa.estado.combate?.ultimoAtaque?.ataqueId ?? '';
    ok(mesa.aplicar(ana, { type: 'combat.soniferoResist', ataqueId, passou: true }));
    const zumbi = mesa.estado.combate?.participantes.find((p) => p.id === 'p_zumbi');
    expect(zumbi?.condicoes).toEqual(['exposto']);
    expect(zumbi?.duracoes?.exposto).toEqual({ tipo: 'rodadas', ateRodada: 2 });
  });
});
