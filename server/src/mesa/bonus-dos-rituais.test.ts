// Os bônus dos rituais ativos no combate (Cap. 6): Arma atroz, Amaldiçoar arma e tecnologia, Ódio
// incontrolável, Armadura de sangue e Desacelerar impacto, no ataque, no revide e na proteção.
import { afterEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import {
  fichaDoDavi,
  type EventoDaMesa,
  type FichaDeAmeaca,
  type FichaOp2,
  type ParticipanteDoCombate,
} from '@membrana/shared';
import { characters } from '../db/schema.ts';
import { bancoDeTeste, casoDeTeste, mapaDeTeste } from '../teste/apoio.ts';
import type { ResultadoDoComando } from './Mesa.ts';
import { Mesas } from './mesas.ts';
import { projetarEventos } from './projecao.ts';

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
  pvMax: 30,
  rd: 1,
};

const RITUAIS = [
  'arma-atroz',
  'amaldicoar-arma',
  'amaldicoar-tecnologia',
  'odio-incontrolavel',
  'armadura-de-sangue',
  'desacelerar-impacto',
];

/** Davi (NEX 5, faca, pistola, escudo e colete leve) contra o Zumbi; Davi age primeiro. */
function montar(mudar: Partial<FichaOp2> = {}, combate = true) {
  const { db, sqlite } = bancoDeTeste();
  const pessoas = casoDeTeste({ db });
  mapaDeTeste({ db }, pessoas.caso, { ativo: true });
  const ficha = {
    ...fichaDoDavi(),
    nex: 5,
    pd: 30,
    pdMax: 30,
    rituais: RITUAIS,
    itens: [
      {
        id: 'faca',
        nome: 'Faca',
        descricao: 'Cat. 0 · Corpo a corpo · Dano: RA+1',
        espacos: 1,
        equipado: true,
      },
      {
        id: 'pistola',
        nome: 'Pistola',
        descricao: 'Alcance curto · Dano: RA+3',
        espacos: 1,
        equipado: true,
      },
      {
        id: 'escudo',
        nome: 'Escudo',
        descricao: 'Cat. 0 · Redução de dano +1 (3 ao bloquear)',
        espacos: 2,
      },
      { id: 'colete', nome: 'Colete leve', descricao: 'Redução de dano 2', espacos: 2 },
    ],
    ...mudar,
  };
  db.update(characters).set({ ficha }).where(eq(characters.id, pessoas.davi)).run();
  const mesas = new Mesas(db, { sorteio: () => 0.999 });
  bancos.push({
    close: () => {
      mesas.salvarTudo();
      sqlite.close();
    },
  });
  const mesa = mesas.obter(pessoas.caso);
  const base = { tokenId: null, oculto: false, incapacitado: false, condicoes: [] };
  const participantes: ParticipanteDoCombate[] = [
    {
      ...base,
      id: 'p_davi',
      tipo: 'jogador',
      nome: 'Davi',
      donoId: pessoas.bia.id,
      personagemId: pessoas.davi,
      iniciativa: 12,
    },
    {
      ...base,
      id: 'p_zumbi',
      tipo: 'npc',
      nome: 'Zumbi',
      donoId: null,
      personagemId: null,
      iniciativa: 8,
      pv: 30,
      pvMax: 30,
      pd: 0,
      pdMax: 0,
      protecao: 1,
      ficha: ZUMBI,
    },
  ];
  if (combate) ok(mesa.aplicar(pessoas.ana, { type: 'combat.start', participantes }));
  /** O mestre conjura pela Davi (não gasta a ação de ninguém). */
  const conjurar = (ritualId: string, campos: Record<string, unknown> = {}) =>
    mesa.aplicar(pessoas.ana, {
      type: 'ritual.cast',
      ritualId,
      personagemId: pessoas.davi,
      ...campos,
    });
  /** O mestre declara um ataque, com os dados do teste (e os de dano). */
  const atacar = (
    atacanteId: string,
    alvoId: string,
    arma: number,
    valores: number[],
    dano?: number[],
  ) =>
    mesa.aplicar(pessoas.ana, {
      type: 'combat.attackDeclare',
      atacanteId,
      alvoId,
      arma,
      dados: { valores, origem: 'app' as const, ...(dano && { dano }) },
    });
  /** Sem reação, e o mestre aplica: o próximo ataque pode vir. */
  const semReacao = (declarado: ResultadoDoComando) => {
    const d = ok(declarado);
    const ataque = d.depois.combate?.ataque;
    const id = ataque?.id ?? '';
    // O tiro em quem não tem escudo já sai resolvido.
    const r =
      ataque?.fase === 'reacao'
        ? ok(
            mesa.aplicar(pessoas.ana, {
              type: 'combat.attackReact',
              ataqueId: id,
              reacao: 'nenhuma',
            }),
          )
        : d;
    if (r.depois.combate?.ataque) {
      ok(mesa.aplicar(pessoas.ana, { type: 'combat.attackApply', ataqueId: id, valor: 0 }));
    }
    return resolvido(r.eventos);
  };
  const zumbi = () => mesa.estado.combate?.participantes.find((p) => p.id === 'p_zumbi');
  return { mesa, conjurar, atacar, semReacao, zumbi, ...pessoas };
}

function ok(r: ResultadoDoComando) {
  if (!r.ok) throw new Error(`recusado: ${r.motivo}`);
  return r;
}

function motivo(r: ResultadoDoComando): string {
  if (r.ok) throw new Error('era para recusar');
  return r.motivo;
}

const resolvido = (eventos: EventoDaMesa[]) => {
  const e = eventos.find((x) => x.type === 'combat.attackResolved');
  if (e?.type !== 'combat.attackResolved') throw new Error('sem resolução');
  return e;
};
const feito = (eventos: EventoDaMesa[]) => eventos.find((e) => e.type === 'ritual.performed');

describe('rituais de arma (Cap. 6)', () => {
  it('Arma atroz: numa arma de corpo a corpo, +2 de dano, e o crítico deixa o alvo Sangrando', () => {
    const m = montar();
    expect(motivo(m.conjurar('arma-atroz'))).toBe('Escolha em quem vai o ritual.');
    expect(motivo(m.conjurar('arma-atroz', { alvos: [{ participanteId: 'p_davi' }] }))).toBe(
      'Escolha a arma de Davi.',
    );
    expect(
      motivo(m.conjurar('arma-atroz', { alvos: [{ participanteId: 'p_davi' }], arma: 'Pistola' })),
    ).toBe('Esse ritual vai numa arma de corpo a corpo.');
    expect(
      motivo(m.conjurar('arma-atroz', { alvos: [{ participanteId: 'p_davi' }], arma: 'Machado' })),
    ).toBe('Davi não tem essa arma.');
    const r = ok(m.conjurar('arma-atroz', { alvos: [{ participanteId: 'p_davi' }], arma: 'Faca' }));
    expect(r.depois.combate?.rituaisAtivos).toMatchObject([
      { ritualId: 'arma-atroz', arma: 'Faca', alvos: ['Davi (Faca)'] },
    ]);
    expect(r.depois.combate?.rituaisAtivos?.[0]).not.toHaveProperty('alvoId');
    expect(feito(r.eventos)).toMatchObject({ alvos: ['Davi (Faca)'] });

    // Sem crítico: RA 6 + Faca 1 + 2 − proteção 1.
    const comum = m.semReacao(m.atacar('p_davi', 'p_zumbi', 1, [6, 3]));
    expect(comum).toMatchObject({
      dano: 8,
      calculo: { doGolpe: [{ origem: 'Arma atroz', valor: 2 }] },
    });
    expect(comum).not.toHaveProperty('sangrando');
    expect(m.zumbi()?.condicoes).toEqual([]);
    // Com outra arma (desarmado), nada.
    expect(m.semReacao(m.atacar('p_davi', 'p_zumbi', 0, [6, 3])).calculo).not.toHaveProperty(
      'doGolpe',
    );
    // Crítico: Sangrando.
    const critico = m.semReacao(m.atacar('p_davi', 'p_zumbi', 1, [8, 8]));
    expect(critico).toMatchObject({ dano: 10, sangrando: true });
    expect(m.zumbi()?.condicoes).toEqual(['sangrando']);
  });

  it('Arma atroz ampliada: o bônus vira +d6, rolado junto com o ataque', () => {
    const m = montar();
    ok(
      m.conjurar('arma-atroz', {
        ampliado: true,
        alvos: [{ participanteId: 'p_davi' }],
        arma: 'Faca',
      }),
    );
    expect(m.mesa.estado.combate?.rituaisAtivos?.[0]).toMatchObject({ ampliado: true });
    expect(motivo(m.atacar('p_davi', 'p_zumbi', 1, [6, 3]))).toBe(
      'Role também o d6 de dano (Arma atroz), de 1 a 6.',
    );
    expect(m.semReacao(m.atacar('p_davi', 'p_zumbi', 1, [6, 3], [5]))).toMatchObject({
      dano: 6 + 1 + 5 - 1,
    });
  });

  it('Amaldiçoar arma: pede o elemento, e a arma causa +d6', () => {
    const m = montar();
    expect(
      motivo(
        m.conjurar('amaldicoar-arma', { alvos: [{ participanteId: 'p_davi' }], arma: 'Pistola' }),
      ),
    ).toBe('Escolha o elemento da maldição.');
    const r = ok(
      m.conjurar('amaldicoar-arma', {
        alvos: [{ participanteId: 'p_davi' }],
        arma: 'Pistola',
        elemento: 'morte',
      }),
    );
    expect(r.depois.combate?.rituaisAtivos?.[0]).toMatchObject({
      arma: 'Pistola',
      elemento: 'morte',
      alvos: ['Davi (Pistola, Morte)'],
    });
    // Pistola: RA 6 + 3 + d6 4 − proteção 1.
    expect(m.semReacao(m.atacar('p_davi', 'p_zumbi', 2, [6, 3], [4]))).toMatchObject({
      dano: 12,
      calculo: { doGolpe: [{ origem: 'Amaldiçoar arma', valor: 4 }] },
    });
  });

  it('Amaldiçoar tecnologia: só arma de fogo, +1 de dano; sem arma, num aparelho', () => {
    const m = montar();
    expect(
      motivo(
        m.conjurar('amaldicoar-tecnologia', {
          alvos: [{ participanteId: 'p_davi' }],
          arma: 'Faca',
        }),
      ),
    ).toBe('Esse ritual vai numa arma de fogo.');
    ok(m.conjurar('amaldicoar-tecnologia', { alvos: [{ participanteId: 'p_davi' }] }));
    expect(m.semReacao(m.atacar('p_davi', 'p_zumbi', 2, [6, 3])).dano).toBe(6 + 3 - 1);
    ok(
      m.conjurar('amaldicoar-tecnologia', {
        alvos: [{ participanteId: 'p_davi' }],
        arma: 'Pistola',
      }),
    );
    expect(m.semReacao(m.atacar('p_davi', 'p_zumbi', 2, [6, 3])).dano).toBe(6 + 3 + 1 - 1);
  });

  it('o jogador vê o nome e o alcance das armas dos outros personagens, para os rituais de toque', () => {
    const m = montar();
    const r = ok(m.mesa.aplicar(m.ana, { type: 'combat.nextTurn' }));
    const caio = { id: m.caio.id, papel: 'jogador' as const, personagemId: null };
    const visto = projetarEventos(caio, r.eventos, r.antes, r.depois)
      .filter((e) => e.type === 'combat.updated')
      .at(-1);
    const davi =
      visto?.type === 'combat.updated'
        ? visto.combate?.participantes.find((p) => p.id === 'p_davi')
        : undefined;
    expect(davi).not.toHaveProperty('armas');
    expect(davi?.armasAVista).toEqual([
      { nome: 'Desarmado', alcance: 'corpo' },
      { nome: 'Faca', alcance: 'corpo' },
      { nome: 'Pistola', alcance: 'curto' },
    ]);
  });
});

describe('rituais em alguém (Cap. 6)', () => {
  it('Ódio incontrolável: +1 passo em Luta e +2 de dano corpo a corpo', () => {
    const m = montar();
    // Luta d8: o 10 não cabe sem o ritual.
    expect(motivo(m.atacar('p_davi', 'p_zumbi', 1, [8, 10]))).toMatch(/d8/);
    ok(m.conjurar('odio-incontrolavel', { alvos: [{ participanteId: 'p_davi' }] }));
    const golpe = m.semReacao(m.atacar('p_davi', 'p_zumbi', 1, [6, 10]));
    expect(golpe.calculo).toMatchObject({ doGolpe: [{ origem: 'Ódio incontrolável', valor: 2 }] });
    // O tiro não ganha o +2.
    expect(m.semReacao(m.atacar('p_davi', 'p_zumbi', 2, [6, 3])).calculo).not.toHaveProperty(
      'doGolpe',
    );
  });

  it('Armadura de sangue (pessoal) e Desacelerar impacto somam à proteção contra o golpe', () => {
    const m = montar();
    // Desarmado do Zumbi: RB 8; proteção 2 do colete + 1 do escudo.
    expect(m.semReacao(m.atacar('p_zumbi', 'p_davi', 0, [8, 10])).calculo).toMatchObject({
      protecao: 3,
    });
    const r = ok(m.conjurar('armadura-de-sangue'));
    expect(r.depois.combate?.rituaisAtivos).toMatchObject([
      { ritualId: 'armadura-de-sangue', alvos: ['Davi'] },
    ]);
    expect(m.semReacao(m.atacar('p_zumbi', 'p_davi', 0, [8, 10])).calculo).toMatchObject({
      protecao: 4,
    });
    ok(m.conjurar('desacelerar-impacto', { alvos: [{ participanteId: 'p_davi' }] }));
    expect(m.semReacao(m.atacar('p_zumbi', 'p_davi', 0, [8, 10]))).toMatchObject({
      dano: 8 - 6,
      calculo: { protecao: 6 },
    });
  });

  it('a mesma proteção conjurada duas vezes não se soma; a ampliada vale', () => {
    const m = montar();
    ok(m.conjurar('armadura-de-sangue'));
    ok(m.conjurar('armadura-de-sangue', { ampliado: true }));
    expect(m.semReacao(m.atacar('p_zumbi', 'p_davi', 0, [8, 10])).calculo).toMatchObject({
      protecao: 3 + 2,
    });
  });
});

describe('o revide com os bônus da arma de quem revida', () => {
  it('Arma atroz na faca: o revide soma +2; ampliada, pede o d6 junto com a Luta', () => {
    const m = montar();
    ok(m.conjurar('arma-atroz', { alvos: [{ participanteId: 'p_davi' }], arma: 'Faca' }));
    const revidar = (valores: number[], dano?: number[]) => {
      const declarado = ok(m.atacar('p_zumbi', 'p_davi', 0, [2, 2]));
      return m.mesa.aplicar(m.bia, {
        type: 'combat.attackReact',
        ataqueId: declarado.depois.combate?.ataque?.id ?? '',
        reacao: 'revidar',
        dados: { valores, origem: 'app' as const, ...(dano && { dano }) },
      });
    };
    const r = ok(revidar([6, 5]));
    // RA 6 + Faca 1 + 2 − proteção 1 do Zumbi.
    expect(resolvido(r.eventos)).toMatchObject({
      sofreId: 'p_zumbi',
      dano: 8,
      calculo: { doGolpe: [{ origem: 'Arma atroz', valor: 2 }] },
    });
    ok(
      m.mesa.aplicar(m.ana, {
        type: 'combat.attackApply',
        ataqueId: r.depois.combate?.ataque?.id ?? '',
        valor: 0,
      }),
    );
    // A reação volta na rodada seguinte.
    ok(m.mesa.aplicar(m.ana, { type: 'combat.nextTurn' }));
    ok(m.mesa.aplicar(m.ana, { type: 'combat.nextTurn' }));

    ok(
      m.conjurar('arma-atroz', {
        ampliado: true,
        alvos: [{ participanteId: 'p_davi' }],
        arma: 'Faca',
      }),
    );
    const id = ok(m.atacar('p_zumbi', 'p_davi', 0, [2, 2])).depois.combate?.ataque?.id ?? '';
    expect(
      motivo(
        m.mesa.aplicar(m.bia, {
          type: 'combat.attackReact',
          ataqueId: id,
          reacao: 'revidar',
          dados: { valores: [6, 5], origem: 'app' as const },
        }),
      ),
    ).toBe('Role também o d6 de dano (Arma atroz), de 1 a 6.');
    const ampliado = ok(
      m.mesa.aplicar(m.bia, {
        type: 'combat.attackReact',
        ataqueId: id,
        reacao: 'revidar',
        dados: { valores: [6, 5], origem: 'app' as const, dano: [3] },
      }),
    );
    expect(resolvido(ampliado.eventos)).toMatchObject({ dano: 6 + 1 + 3 - 1 });
  });

  it('a esquiva não rola dado de dano', () => {
    const m = montar();
    const id = ok(m.atacar('p_zumbi', 'p_davi', 0, [2, 2])).depois.combate?.ataque?.id ?? '';
    expect(
      motivo(
        m.mesa.aplicar(m.bia, {
          type: 'combat.attackReact',
          ataqueId: id,
          reacao: 'esquivar',
          dados: { valores: [6, 5], origem: 'app' as const, dano: [3] },
        }),
      ),
    ).toBe('A esquiva não rola dado de dano.');
  });
});

describe('fora do combate', () => {
  it('o ritual de bônus só paga o custo: não pede alvo nem arma', () => {
    const m = montar({}, false);
    const r = ok(m.conjurar('arma-atroz'));
    expect(feito(r.eventos)).toMatchObject({ ritualNome: 'Arma atroz' });
    expect(feito(r.eventos)).not.toHaveProperty('alvos');
  });
});
