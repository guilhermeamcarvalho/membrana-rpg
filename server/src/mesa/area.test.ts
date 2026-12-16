// Efeito em área no combate (issue 238): declarar, resistir, aplicar em lote, desfazer e encerrar,
// com a ordem do dano do livro, as permissões e o que o jogador recebe.
import { afterEach, describe, expect, it } from 'vitest';
import {
  fichaDoDavi,
  type EventoDaMesa,
  type FichaDeAmeaca,
  type ParticipanteDoCombate,
  type Rng,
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

function montar(modo?: 'manual' | 'assistido' | 'automatico') {
  const { db, sqlite } = bancoDeTeste();
  const pessoas = casoDeTeste({ db });
  mapaDeTeste({ db }, pessoas.caso, { ativo: true });
  // A Davi veste um colete (proteção 2): a área não o conta, a menos que o mestre ligue.
  const ficha = {
    ...fichaDoDavi(),
    itens: [{ id: 'colete', nome: 'Colete leve', descricao: 'Redução de dano 2', espacos: 2 }],
  };
  db.update(characters).set({ ficha }).where(eq(characters.id, pessoas.davi)).run();
  // Todo dado sai no máximo: 1d6 de dano dá 6.
  const sorteio: Rng = () => 0.999;
  const mesas = new Mesas(db, { sorteio });
  // Salva o pendente antes de fechar: senão o salvamento atrasado acha o banco fechado.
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
      pv: 12,
      pvMax: 12,
      pd: 0,
      pdMax: 0,
      protecao: 1,
      ficha: ZUMBI,
    },
  ];
  ok(mesa.aplicar(pessoas.ana, { type: 'combat.start', participantes, ...(modo && { modo }) }));
  return { mesa, ...pessoas };
}

function ok(r: ResultadoDoComando) {
  if (!r.ok) throw new Error(`recusado: ${r.motivo}`);
  return r;
}

function motivo(r: ResultadoDoComando): string {
  if (r.ok) throw new Error('era para recusar');
  return r.motivo;
}

/** Os dados que o modal de rolagem manda: atributo e perícia, nesta ordem. */
const app = (...valores: number[]) => ({ valores, origem: 'app' as const });

const GRANADA = {
  type: 'combat.areaDeclare',
  nome: 'Granada de fragmentação',
  alvos: [{ participanteId: 'p_davi' }, { participanteId: 'p_zumbi', fraco: true }],
  periciaId: 'acrobacia',
  dt: 10,
  sucesso: 'metade',
  protecao: false,
  dano: '1d6',
} as const;

const danoAplicado = (eventos: readonly EventoDaMesa[]) =>
  eventos.flatMap((e) =>
    e.type === 'combat.vitalsChanged' ? [{ id: e.participanteId, aplicado: e.aplicado }] : [],
  );

describe('efeito em área', () => {
  it('assistido: um dano para todos, cada um resiste, o mestre aplica em lote e desfaz', () => {
    const { mesa, ana, bia } = montar();
    const declarado = ok(mesa.aplicar(ana, GRANADA));
    expect(declarado.eventos.find((e) => e.type === 'dice.rolled')).toMatchObject({
      expressao: '1d6',
      total: 6,
    });
    const areaId = mesa.estado.combate?.area?.id ?? '';
    expect(areaId).toMatch(/^are_/);
    expect(mesa.estado.combate?.area).toMatchObject({
      dano: { expressao: '1d6', total: 6 },
      alvos: [
        { participanteId: 'p_davi', fraco: false },
        { participanteId: 'p_zumbi', fraco: true },
      ],
    });

    // A Bia resiste pela Davi, não pelo Zumbi.
    expect(
      motivo(
        mesa.aplicar(bia, {
          type: 'combat.areaResist',
          areaId,
          participanteId: 'p_zumbi',
          dados: app(8, 4),
        }),
      ),
    ).toBe('Quem resiste é quem joga com Zumbi.');
    // Davi: 2 + 2 = 4, falha. Dano cheio; o colete não conta (explosão).
    ok(
      mesa.aplicar(bia, {
        type: 'combat.areaResist',
        areaId,
        participanteId: 'p_davi',
        dados: app(2, 2),
      }),
    );
    // Zumbi: 8 + 4 = 12, passa. É fraco: metade e dobro se cancelam, fica 6 (Cap. 8).
    ok(
      mesa.aplicar(ana, {
        type: 'combat.areaResist',
        areaId,
        participanteId: 'p_zumbi',
        dados: app(8, 4),
      }),
    );
    expect(mesa.estado.combate?.area?.alvos).toMatchObject([
      { participanteId: 'p_davi', resistencia: { passou: false, total: 4 }, dano: 6 },
      { participanteId: 'p_zumbi', resistencia: { passou: true, total: 12 }, dano: 6 },
    ]);
    // Assistido: nada entrou ainda.
    expect(mesa.estado.combate?.ajustes ?? []).toEqual([]);
    expect(
      motivo(
        mesa.aplicar(ana, {
          type: 'combat.areaResist',
          areaId,
          participanteId: 'p_davi',
          dados: app(2, 2),
        }),
      ),
    ).toBe('Davi já resistiu.');

    expect(motivo(mesa.aplicar(bia, { type: 'combat.areaApply', areaId }))).toMatch(/mestre/i);
    const aplicado = ok(mesa.aplicar(ana, { type: 'combat.areaApply', areaId }));
    expect(danoAplicado(aplicado.eventos)).toEqual([
      { id: 'p_davi', aplicado: -6 },
      { id: 'p_zumbi', aplicado: -6 },
    ]);
    expect(mesa.estado.combate?.participantes.find((p) => p.id === 'p_zumbi')?.pv).toBe(6);
    expect(motivo(mesa.aplicar(ana, { type: 'combat.areaApply', areaId }))).toBe(
      'Nenhum alvo esperando para aplicar.',
    );

    // Desfaz só o Zumbi: o PV volta e ele fica esperando de novo.
    ok(mesa.aplicar(ana, { type: 'combat.areaUndo', areaId, participanteId: 'p_zumbi' }));
    expect(mesa.estado.combate?.participantes.find((p) => p.id === 'p_zumbi')?.pv).toBe(12);
    expect(
      mesa.estado.combate?.area?.alvos.find((a) => a.participanteId === 'p_zumbi')?.aplicado,
    ).toBeUndefined();
    ok(mesa.aplicar(ana, { type: 'combat.areaApply', areaId, participanteId: 'p_zumbi' }));
    expect(mesa.estado.combate?.participantes.find((p) => p.id === 'p_zumbi')?.pv).toBe(6);
  });

  it('com a proteção ligada, ela sai do dano; sem perícia, todos sofrem cheio desde já', () => {
    const { mesa, ana, bia } = montar();
    ok(mesa.aplicar(ana, { ...GRANADA, protecao: true }));
    const areaId = mesa.estado.combate?.area?.id ?? '';
    ok(
      mesa.aplicar(bia, {
        type: 'combat.areaResist',
        areaId,
        participanteId: 'p_davi',
        dados: app(2, 2),
      }),
    );
    // 6 − 2 do colete.
    expect(mesa.estado.combate?.area?.alvos[0]?.dano).toBe(4);
    ok(mesa.aplicar(ana, { type: 'combat.areaClose', areaId }));

    ok(mesa.aplicar(ana, { ...GRANADA, periciaId: null, nome: 'Desabamento' }));
    expect(mesa.estado.combate?.area?.alvos.map((a) => a.dano)).toEqual([6, 12]);
    const semTeste = mesa.estado.combate?.area?.id ?? '';
    expect(
      motivo(
        mesa.aplicar(bia, {
          type: 'combat.areaResist',
          areaId: semTeste,
          participanteId: 'p_davi',
          dados: app(2, 2),
        }),
      ),
    ).toBe('Esta área não pede teste.');
  });

  it('quem resiste e é fraco: metade e dobro se cancelam, e a proteção sai do dano cheio', () => {
    const { mesa, ana } = montar();
    ok(mesa.aplicar(ana, { ...GRANADA, protecao: true }));
    const areaId = mesa.estado.combate?.area?.id ?? '';
    ok(
      mesa.aplicar(ana, {
        type: 'combat.areaResist',
        areaId,
        participanteId: 'p_zumbi',
        dados: app(8, 4),
      }),
    );
    // 6 − 1 de proteção = 5 (antes: metade 3, − 1 = 2, dobro = 4).
    expect(mesa.estado.combate?.area?.alvos[1]).toMatchObject({
      resistencia: { passou: true },
      dano: 5,
    });
    ok(mesa.aplicar(ana, { type: 'combat.areaClose', areaId }));

    // Quem falha e é fraco segue a ordem do Cap. 4: (6 − 1) × 2.
    ok(mesa.aplicar(ana, { ...GRANADA, protecao: true }));
    const outra = mesa.estado.combate?.area?.id ?? '';
    ok(
      mesa.aplicar(ana, {
        type: 'combat.areaResist',
        areaId: outra,
        participanteId: 'p_zumbi',
        dados: app(1, 1),
      }),
    );
    expect(mesa.estado.combate?.area?.alvos[1]).toMatchObject({
      resistencia: { passou: false },
      dano: 10,
    });
  });

  it('o ritual que se evita: quem passa não sofre nada', () => {
    const { mesa, ana } = montar();
    ok(mesa.aplicar(ana, { ...GRANADA, sucesso: 'nada' }));
    const areaId = mesa.estado.combate?.area?.id ?? '';
    ok(
      mesa.aplicar(ana, {
        type: 'combat.areaResist',
        areaId,
        participanteId: 'p_zumbi',
        passou: true,
      }),
    );
    expect(mesa.estado.combate?.area?.alvos[1]).toMatchObject({
      resistencia: { passou: true, total: null },
      dano: 0,
    });
  });

  it('automático: o dano entra assim que o alvo resiste', () => {
    const { mesa, ana, bia } = montar('automatico');
    ok(mesa.aplicar(ana, GRANADA));
    const areaId = mesa.estado.combate?.area?.id ?? '';
    const resistiu = ok(
      mesa.aplicar(bia, {
        type: 'combat.areaResist',
        areaId,
        participanteId: 'p_davi',
        dados: app(2, 2),
      }),
    );
    expect(danoAplicado(resistiu.eventos)).toEqual([{ id: 'p_davi', aplicado: -6 }]);
    expect(mesa.estado.combate?.area?.alvos[0]?.aplicado?.ajusteId).toMatch(/^aju_/);
  });

  it('só o mestre declara, uma área por vez, fora do modo manual; o jogador não vê a DT', () => {
    const { mesa, ana, bia } = montar();
    expect(motivo(mesa.aplicar(bia, GRANADA))).toMatch(/mestre/i);
    ok(mesa.aplicar(ana, GRANADA));
    expect(motivo(mesa.aplicar(ana, GRANADA))).toBe(
      'Já há uma área em andamento: encerre-a antes.',
    );
    const paraBia = projetarEstado(
      { id: bia.id, papel: 'jogador', personagemId: null },
      mesa.estado,
    );
    expect(paraBia.combate?.area).toMatchObject({ nome: 'Granada de fragmentação' });
    expect(paraBia.combate?.area).not.toHaveProperty('dt');

    const manual = montar('manual');
    expect(motivo(manual.mesa.aplicar(manual.ana, GRANADA))).toMatch(/manual/);
  });

  it('encerrar pode tirar o molde do mapa junto', () => {
    const { mesa, ana } = montar();
    ok(
      mesa.aplicar(ana, {
        type: 'template.place',
        molde: { forma: 'circulo', centro: { x: 300, y: 300 }, raio: 3 },
      }),
    );
    const moldeId = mesa.estado.moldes?.[0]?.id ?? '';
    ok(mesa.aplicar(ana, { ...GRANADA, moldeId }));
    const areaId = mesa.estado.combate?.area?.id ?? '';
    const fechado = ok(mesa.aplicar(ana, { type: 'combat.areaClose', areaId, tirarMolde: true }));
    expect(mesa.estado.combate?.area).toBeNull();
    expect(mesa.estado.moldes).toEqual([]);
    expect(fechado.eventos.map((e) => e.type)).toContain('template.changed');
    expect(motivo(mesa.aplicar(ana, { ...GRANADA, moldeId }))).toBe(
      'Esse molde não está mais no mapa.',
    );
  });
});
