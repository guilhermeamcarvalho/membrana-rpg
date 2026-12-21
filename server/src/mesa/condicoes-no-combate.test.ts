// Condições vivas no combate (#237): duração e vencimento, Paralisado levando a ação, o dano de
// Sangrando e Em chamas no fim da rodada (assistido e automático), a cura estancando o sangue, as
// travas do turno e os passos que as condições tiram das rolagens.
import { afterEach, describe, expect, it } from 'vitest';
import {
  fichaDoDavi,
  type EventoDaMesa,
  type FichaDeAmeaca,
  type ParticipanteDoCombate,
  type Rng,
  type TokenNaMesa,
} from '@membrana/shared';
import { eq } from 'drizzle-orm';
import { characters } from '../db/schema.ts';
import { bancoDeTeste, casoDeTeste, mapaDeTeste } from '../teste/apoio.ts';
import type { ResultadoDoComando } from './Mesa.ts';
import { Mesas } from './mesas.ts';
import { projetarEstado } from './projecao.ts';

const bancos: { close: () => void }[] = [];
afterEach(() => {
  for (const banco of bancos.splice(0)) banco.close();
});

const ZUMBI: FichaDeAmeaca = {
  fisico: 'd8',
  mente: 'd4',
  emocao: 'd4',
  acrobacia: 'd4',
  luta: 'd10',
  pontaria: 'd4',
  pvMax: 12,
  rd: 1,
};

/** O d6 do Em chamas sempre no máximo. */
const ALTO: Rng = () => 0.999;

function ok(r: ResultadoDoComando) {
  if (!r.ok) throw new Error(`recusado: ${r.motivo}`);
  return r;
}

function motivo(r: ResultadoDoComando): string {
  if (r.ok) throw new Error('era para recusar');
  return r.motivo;
}

const app = (...valores: number[]) => ({ valores, origem: 'app' as const });

function montar(modo: 'manual' | 'assistido' | 'automatico' = 'assistido') {
  const { db, sqlite } = bancoDeTeste();
  const pessoas = casoDeTeste({ db });
  mapaDeTeste({ db }, pessoas.caso, { ativo: true });
  const ficha = {
    ...fichaDoDavi(),
    itens: [
      {
        id: 'faca',
        nome: 'Faca',
        descricao: 'Cat. 0 · Corpo a corpo · Dano: RA+1',
        espacos: 1,
        equipado: true,
      },
    ],
  };
  db.update(characters).set({ ficha }).where(eq(characters.id, pessoas.davi)).run();
  const mesas = new Mesas(db, { sorteio: ALTO });
  bancos.push({
    close: () => {
      mesas.salvarTudo();
      sqlite.close();
    },
  });
  const mesa = mesas.obter(pessoas.caso);
  const criado = ok(
    mesa.aplicar(pessoas.ana, {
      type: 'token.create',
      nome: 'Davi',
      x: 100,
      y: 100,
      personagemId: pessoas.davi,
    }),
  ).eventos[0];
  if (criado?.type !== 'token.changed' || !criado.token) throw new Error('sem token');
  const token: TokenNaMesa = criado.token;
  const participantes: ParticipanteDoCombate[] = [
    {
      id: 'p_davi',
      tipo: 'jogador',
      nome: 'Davi',
      tokenId: token.id,
      donoId: pessoas.bia.id,
      personagemId: pessoas.davi,
      iniciativa: 12,
      oculto: false,
      incapacitado: false,
      condicoes: [],
    },
    {
      id: 'p_zumbi',
      tipo: 'npc',
      nome: 'Zumbi',
      tokenId: null,
      donoId: null,
      personagemId: null,
      iniciativa: 8,
      oculto: false,
      incapacitado: false,
      condicoes: [],
      pv: 12,
      pvMax: 12,
      pd: 0,
      pdMax: 0,
      protecao: 1,
      ficha: ZUMBI,
    },
  ];
  ok(mesa.aplicar(pessoas.ana, { type: 'combat.start', participantes, modo }));
  const condicionar = (id: string, condicoes: string[], duracoes?: Record<string, unknown>) =>
    ok(
      mesa.aplicar(pessoas.ana, {
        type: 'combat.updateParticipant',
        id,
        condicoes,
        ...(duracoes && { duracoes }),
      }),
    );
  const proximo = () => ok(mesa.aplicar(pessoas.ana, { type: 'combat.nextTurn' }));
  const p = (id: string) => mesa.estado.combate?.participantes.find((x) => x.id === id);
  return { mesa, token, condicionar, proximo, p, ...pessoas };
}

const mudancas = (eventos: EventoDaMesa[]) =>
  eventos.flatMap((e) => (e.type === 'combat.conditionsChanged' ? e.mudancas : []));

describe('duração e vencimento', () => {
  it('a condição nova ganha a duração do livro; o mestre escolhe outra', () => {
    const { condicionar, p } = montar();
    condicionar('p_davi', ['exposto', 'sangrando']);
    expect(p('p_davi')).toMatchObject({
      condicoes: ['exposto', 'sangrando'],
      duracoes: { exposto: { tipo: 'rodadas', ateRodada: 2 } },
    });
    condicionar('p_davi', ['exposto', 'sangrando'], {
      sangrando: { tipo: 'rodadas', ateRodada: 1 },
    });
    expect(p('p_davi')?.duracoes).toEqual({
      exposto: { tipo: 'rodadas', ateRodada: 2 },
      sangrando: { tipo: 'rodadas', ateRodada: 1 },
    });
  });

  it('Exposto sai no fim da próxima rodada; Surpreendido sem ataque, no fim da primeira', () => {
    const { condicionar, proximo, p } = montar();
    condicionar('p_davi', ['exposto', 'surpreendido']);
    proximo();
    const virou = proximo();
    expect(virou.depois.combate?.rodada).toBe(2);
    expect(p('p_davi')?.condicoes).toEqual(['exposto']);
    expect(mudancas(virou.eventos)).toEqual([
      { participanteId: 'p_davi', nome: 'Davi', condicaoId: 'surpreendido', motivo: 'venceu' },
    ]);
    proximo();
    proximo();
    expect(p('p_davi')?.condicoes).toEqual([]);
  });

  it('no modo manual, as condições são só etiquetas: nada vence', () => {
    const { condicionar, proximo, p } = montar('manual');
    condicionar('p_davi', ['exposto']);
    for (let i = 0; i < 6; i++) proximo();
    expect(p('p_davi')?.condicoes).toEqual(['exposto']);
  });

  it('Paralisado perde a próxima ação importante e sai', () => {
    const { mesa, bia, davi, condicionar, proximo, p } = montar();
    condicionar('p_zumbi', ['paralisado']);
    const vez = proximo();
    expect(vez.depois.combate?.turno?.acaoImportante).toBe(true);
    expect(p('p_zumbi')?.condicoes).toEqual([]);
    expect(mudancas(vez.eventos)).toEqual([
      {
        participanteId: 'p_zumbi',
        nome: 'Zumbi',
        condicaoId: 'paralisado',
        motivo: 'perdeu-a-acao',
      },
    ]);

    // O personagem também: na vez dele, o teste já não cabe.
    condicionar('p_davi', ['paralisado']);
    proximo();
    expect(
      motivo(mesa.aplicar(bia, { type: 'test.resolve', personagemId: davi, periciaId: 'vigor' })),
    ).toMatch(/já usou a ação importante/);
  });
});

describe('dano de fim de rodada', () => {
  it('automático: Sangrando tira 1 PV e Em chamas o d6, e o mestre desfaz', () => {
    const { mesa, ana, condicionar, proximo, p } = montar('automatico');
    condicionar('p_zumbi', ['sangrando', 'em-chamas']);
    proximo();
    const virou = proximo();
    expect(p('p_zumbi')?.pv).toBe(5);
    const danos = virou.eventos.flatMap((e) => (e.type === 'combat.vitalsChanged' ? [e] : []));
    expect(danos.map((e) => [e.origem, e.aplicado])).toEqual([
      ['Sangrando', -1],
      ['Em chamas', -6],
    ]);
    const ultimo = danos.at(-1);
    if (!ultimo) throw new Error('sem dano');
    ok(mesa.aplicar(ana, { type: 'combat.undoDamage', registroId: ultimo.registroId }));
    expect(p('p_zumbi')?.pv).toBe(11);
  });

  it('assistido: o dano espera o mestre aplicar ou dispensar; o jogador não vê a fila', () => {
    const { mesa, ana, bia, davi, condicionar, proximo, p } = montar('assistido');
    condicionar('p_zumbi', ['sangrando', 'em-chamas']);
    proximo();
    proximo();
    expect(p('p_zumbi')?.pv).toBe(12);
    const fila = mesa.estado.combate?.danoContinuo ?? [];
    expect(fila.map((d) => [d.nome, d.condicao, d.valor, d.rodada])).toEqual([
      ['Zumbi', 'sangrando', 1, 1],
      ['Zumbi', 'em-chamas', 6, 1],
    ]);
    const visao = projetarEstado({ id: bia.id, papel: 'jogador', personagemId: davi }, mesa.estado);
    expect(visao.combate).not.toHaveProperty('danoContinuo');

    expect(
      motivo(mesa.aplicar(bia, { type: 'combat.ongoingApply', id: fila[0]?.id ?? '' })),
    ).toMatch(/mestre/);
    ok(mesa.aplicar(ana, { type: 'combat.ongoingApply', id: fila[1]?.id ?? '' }));
    expect(p('p_zumbi')?.pv).toBe(6);
    expect(mesa.estado.combate?.danoContinuo?.map((d) => d.condicao)).toEqual(['sangrando']);
    ok(mesa.aplicar(ana, { type: 'combat.ongoingDismiss' }));
    expect(mesa.estado.combate?.danoContinuo ?? []).toEqual([]);
  });

  it('a cura estanca o Sangrando, menos no modo manual', () => {
    const { mesa, ana, condicionar, p } = montar();
    condicionar('p_zumbi', ['sangrando']);
    ok(mesa.aplicar(ana, { type: 'combat.applyDamage', participanteId: 'p_zumbi', valor: 3 }));
    ok(mesa.aplicar(ana, { type: 'combat.applyHeal', participanteId: 'p_zumbi', valor: 1 }));
    expect(p('p_zumbi')?.condicoes).toEqual([]);

    const manual = montar('manual');
    manual.condicionar('p_zumbi', ['sangrando']);
    ok(
      manual.mesa.aplicar(manual.ana, {
        type: 'combat.applyDamage',
        participanteId: 'p_zumbi',
        valor: 3,
      }),
    );
    ok(
      manual.mesa.aplicar(manual.ana, {
        type: 'combat.applyHeal',
        participanteId: 'p_zumbi',
        valor: 1,
      }),
    );
    expect(manual.p('p_zumbi')?.condicoes).toEqual(['sangrando']);
  });
});

describe('a vez passa pelo Vigor de quem morre', () => {
  it('o fim da rodada também acontece quando o Vigor passa a vez', () => {
    const { mesa, ana, bia, condicionar, p } = montar('automatico');
    // A Davi passa a ser a última da ordem, e é a vez dela.
    ok(mesa.aplicar(ana, { type: 'combat.reorder', ordem: ['p_zumbi', 'p_davi'] }));
    ok(mesa.aplicar(ana, { type: 'combat.applyDamage', participanteId: 'p_davi', valor: 99 }));
    condicionar('p_zumbi', ['sangrando', 'paralisado']);
    const vigor = ok(
      mesa.aplicar(bia, { type: 'combat.deathSave', participanteId: 'p_davi', dados: app(5, 4) }),
    );
    expect(vigor.depois.combate?.rodada).toBe(2);
    // Fim da rodada 1: o zumbi sangra; na vez dele, o Paralisado leva a ação.
    expect(p('p_zumbi')).toMatchObject({ pv: 11, condicoes: ['sangrando'] });
    expect(vigor.depois.combate?.turno?.acaoImportante).toBe(true);
  });
});

describe('travas do turno', () => {
  it('Agarrado não se move; o mestre move', () => {
    const { mesa, ana, bia, token, condicionar } = montar();
    condicionar('p_davi', ['agarrado']);
    expect(
      motivo(mesa.aplicar(bia, { type: 'token.move', tokenId: token.id, x: 150, y: 100 })),
    ).toMatch(/Agarrado/);
    ok(mesa.aplicar(ana, { type: 'token.move', tokenId: token.id, x: 150, y: 100 }));
  });

  it('Lento: quem andou não age, quem agiu não anda', () => {
    const { mesa, bia, davi, token, condicionar, proximo } = montar();
    condicionar('p_davi', ['lento']);
    ok(mesa.aplicar(bia, { type: 'token.move', tokenId: token.id, x: 150, y: 100 }));
    expect(
      motivo(mesa.aplicar(bia, { type: 'test.resolve', personagemId: davi, periciaId: 'vigor' })),
    ).toMatch(/Lento/);

    proximo();
    proximo();
    ok(mesa.aplicar(bia, { type: 'test.resolve', personagemId: davi, periciaId: 'vigor' }));
    expect(
      motivo(mesa.aplicar(bia, { type: 'token.move', tokenId: token.id, x: 200, y: 100 })),
    ).toMatch(/Lento/);
  });

  it('Inconsciente não age nem anda', () => {
    const { mesa, bia, davi, token, condicionar } = montar();
    condicionar('p_davi', ['inconsciente']);
    expect(
      motivo(mesa.aplicar(bia, { type: 'test.resolve', personagemId: davi, periciaId: 'vigor' })),
    ).toMatch(/Inconsciente/);
    expect(
      motivo(mesa.aplicar(bia, { type: 'token.move', tokenId: token.id, x: 150, y: 100 })),
    ).toMatch(/Inconsciente/);
  });
});

describe('passos a menos nas rolagens', () => {
  const testeDe = (r: ReturnType<typeof ok>) => {
    const e = r.eventos.find((x) => x.type === 'test.resolved');
    if (e?.type !== 'test.resolved') throw new Error('sem teste');
    return e.registro;
  };

  const dadosDe = (r: ReturnType<typeof ok>) =>
    testeDe(r).resultado.dados.map((d) => [d.papel, d.tipo]);

  it('no teste do personagem: entra no dado e aparece no resultado; o mestre deixa de fora', () => {
    const { mesa, ana, bia, davi, condicionar } = montar();
    condicionar('p_davi', ['exposto', 'abalado']);
    const r = ok(
      mesa.aplicar(bia, { type: 'test.resolve', personagemId: davi, periciaId: 'disciplina' }),
    );
    expect(dadosDe(r)).toEqual([
      ['atributo', 'd4'],
      ['pericia', 'd4'],
    ]);
    expect(testeDe(r).efeitos).toEqual(['Exposto: −1 passo.', 'Abalado: −1 passo.']);

    expect(
      motivo(
        mesa.aplicar(bia, {
          type: 'test.resolve',
          personagemId: davi,
          periciaId: 'vigor',
          ignorarCondicoes: ['exposto'],
        }),
      ),
    ).toMatch(/mestre/);
    const livre = ok(
      mesa.aplicar(ana, {
        type: 'test.resolve',
        personagemId: davi,
        periciaId: 'vigor',
        ignorarCondicoes: ['exposto'],
      }),
    );
    expect(dadosDe(livre)).toEqual([
      ['atributo', 'd8'],
      ['pericia', 'd6'],
    ]);
    expect(testeDe(livre).efeitos).toEqual([]);
  });

  it('no ataque: Cego tira 2 passos de quem ataca, e os dados têm de caber no dado menor', () => {
    const { mesa, bia, condicionar } = montar();
    condicionar('p_davi', ['cego']);
    const declarar = (dados: ReturnType<typeof app>) =>
      mesa.aplicar(bia, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_davi',
        alvoId: 'p_zumbi',
        arma: 1,
        dados,
      });
    // Luta d8 − 2 passos = d4.
    expect(motivo(declarar(app(8, 8)))).toMatch(/d4/);
    ok(declarar(app(8, 4)));
  });

  it('a ameaça também sofre: Exposto desce a Luta do zumbi', () => {
    const { mesa, ana, condicionar } = montar();
    condicionar('p_zumbi', ['exposto']);
    const declarar = (dados: ReturnType<typeof app>) =>
      mesa.aplicar(ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_zumbi',
        alvoId: 'p_davi',
        arma: { nome: 'Garras', base: 'RA', bonus: 1, alcance: 'corpo' },
        dados,
      });
    expect(motivo(declarar(app(8, 10)))).toMatch(/d8/);
    ok(declarar(app(8, 8)));
  });

  it('tiro em alvo Caído tem 1 passo a menos; a esquiva de quem está Caído também', () => {
    const { mesa, ana, condicionar } = montar();
    condicionar('p_zumbi', ['caido']);
    const tiro = { nome: 'Pistola', base: 'RA', bonus: 1, alcance: 'curto' } as const;
    // Pontaria d6 − 1 passo = d4.
    expect(
      motivo(
        mesa.aplicar(ana, {
          type: 'combat.attackDeclare',
          atacanteId: 'p_davi',
          alvoId: 'p_zumbi',
          arma: tiro,
          dados: app(8, 6),
        }),
      ),
    ).toMatch(/d4/);

    condicionar('p_zumbi', []);
    condicionar('p_davi', ['caido']);
    const declarado = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_zumbi',
        alvoId: 'p_davi',
        arma: { nome: 'Garras', base: 'RA', bonus: 1, alcance: 'corpo' },
        dados: app(8, 10),
      }),
    );
    const ataqueId = declarado.depois.combate?.ataque?.id ?? '';
    // Acrobacia d6 − 1 passo = d4.
    expect(
      motivo(
        mesa.aplicar(ana, {
          type: 'combat.attackReact',
          ataqueId,
          reacao: 'esquivar',
          dados: app(8, 6),
        }),
      ),
    ).toMatch(/d4/);
    ok(
      mesa.aplicar(ana, {
        type: 'combat.attackReact',
        ataqueId,
        reacao: 'esquivar',
        dados: app(8, 4),
      }),
    );
  });

  it('Surpreendido não reage ao primeiro ataque e sai depois dele', () => {
    const { mesa, ana, condicionar, p } = montar();
    condicionar('p_davi', ['surpreendido']);
    const declarado = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_zumbi',
        alvoId: 'p_davi',
        arma: { nome: 'Garras', base: 'RA', bonus: 1, alcance: 'corpo' },
        dados: app(8, 10),
      }),
    );
    // Sem reação possível, resolve na hora.
    expect(declarado.eventos.some((e) => e.type === 'combat.attackResolved')).toBe(true);
    expect(p('p_davi')?.condicoes).toEqual([]);
    expect(mudancas(declarado.eventos)).toEqual([
      {
        participanteId: 'p_davi',
        nome: 'Davi',
        condicaoId: 'surpreendido',
        motivo: 'sofreu-o-ataque',
      },
    ]);
  });
});
