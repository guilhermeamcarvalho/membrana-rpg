// Iniciativa rolada por cada um: o mestre escolhe quem entra; cada jogador rola a do próprio
// personagem (online ou informando o valor dos dados físicos) e o mestre a das ameaças. Com todos
// prontos, o combate começa sozinho; o mestre pode começar antes ou cancelar.
import { afterEach, describe, expect, it } from 'vitest';
import {
  fichaDoDavi,
  ID_OP2,
  projetarRegistro,
  type EventoDaMesa,
  type ParticipanteDoCombate,
  type Rng,
} from '@membrana/shared';
import { eq } from 'drizzle-orm';
import { characters, memberships } from '../db/schema.ts';
import { bancoDeTeste, casoDeTeste } from '../teste/apoio.ts';
import type { ResultadoDoComando } from './Mesa.ts';
import { Mesas } from './mesas.ts';
import { projetarEstado } from './projecao.ts';

const bancos: { close: () => void }[] = [];
afterEach(() => {
  for (const banco of bancos.splice(0)) banco.close();
});

type SemIniciativa = Omit<ParticipanteDoCombate, 'iniciativa'>;

function montar() {
  const { db, sqlite } = bancoDeTeste();
  const pessoas = casoDeTeste({ db });
  // O sorteio muda por teste: 0 tira 1 em todo dado; perto de 1, o máximo.
  const dado = { valor: 0.99 };
  const sorteio: Rng = () => dado.valor;
  const mesas = new Mesas(db, { sorteio });
  bancos.push({
    close: () => {
      mesas.salvarTudo();
      sqlite.close();
    },
  });

  // Caio joga com a Eva.
  const { id: eva } = db
    .insert(characters)
    .values({
      ownerId: pessoas.caio.id,
      campaignId: pessoas.caso,
      systemId: ID_OP2,
      ficha: { ...fichaDoDavi(), nome: 'Eva' },
    })
    .returning({ id: characters.id })
    .get();
  db.update(memberships)
    .set({ characterId: eva })
    .where(eq(memberships.userId, pessoas.caio.id))
    .run();

  const base = {
    tokenId: null,
    oculto: false,
    incapacitado: false,
    condicoes: [],
  };
  const participantes: SemIniciativa[] = [
    {
      ...base,
      id: 'p_davi',
      tipo: 'jogador',
      nome: 'Davi',
      donoId: pessoas.bia.id,
      personagemId: pessoas.davi,
    },
    {
      ...base,
      id: 'p_eva',
      tipo: 'jogador',
      nome: 'Eva',
      donoId: pessoas.caio.id,
      personagemId: eva,
    },
    { ...base, id: 'p_zumbi', tipo: 'npc', nome: 'Zumbi', donoId: null, personagemId: null },
    {
      ...base,
      id: 'p_vulto',
      tipo: 'npc',
      nome: 'Vulto',
      donoId: null,
      personagemId: null,
      oculto: true,
    },
  ];
  const mesa = mesas.obter(pessoas.caso);
  return { mesa, dado, participantes, eva, ...pessoas };
}

function ok(r: ResultadoDoComando) {
  if (!r.ok) throw new Error(`recusado: ${r.motivo}`);
  return r;
}

function motivo(r: ResultadoDoComando): string {
  if (r.ok) throw new Error('era para recusar');
  return r.motivo;
}

const tipos = (r: ReturnType<typeof ok>) => r.eventos.map((e) => e.type);

describe('preparar a iniciativa', () => {
  it('só o mestre prepara; cada vaga leva Físico e Percepção de quem rola', () => {
    const { mesa, ana, bia, participantes } = montar();
    expect(motivo(mesa.aplicar(bia, { type: 'combat.prepare', participantes }))).toMatch(/mestre/);

    const r = ok(mesa.aplicar(ana, { type: 'combat.prepare', participantes, modo: 'automatico' }));
    expect(tipos(r)).toEqual(['combat.initiativeChanged']);
    const ini = r.depois.iniciativa;
    expect(ini?.modo).toBe('automatico');
    expect(ini?.vagas.map((v) => v.dados)).toEqual([
      ['d8', 'd6'],
      ['d8', 'd6'],
      ['d6', 'd6'],
      ['d6', 'd6'],
    ]);
    expect(ini?.vagas.every((v) => !v.pronto && v.rolagem === null)).toBe(true);
    // O combate ainda não começou.
    expect(r.depois.combate ?? null).toBeNull();

    expect(motivo(mesa.aplicar(ana, { type: 'combat.prepare', participantes }))).toMatch(
      /já está sendo rolada/,
    );
  });

  it('não prepara com um combate em andamento', () => {
    const { mesa, ana, participantes } = montar();
    ok(
      mesa.aplicar(ana, {
        type: 'combat.start',
        participantes: participantes.map((p) => ({ ...p, iniciativa: 10 })),
      }),
    );
    expect(motivo(mesa.aplicar(ana, { type: 'combat.prepare', participantes }))).toMatch(
      /Já há um combate/,
    );
  });
});

describe('rolar a própria iniciativa', () => {
  it('o jogador rola só a dele, online ou informando; pode corrigir antes de começar', () => {
    const { mesa, ana, bia, caio, participantes } = montar();
    ok(mesa.aplicar(ana, { type: 'combat.prepare', participantes }));

    expect(
      motivo(mesa.aplicar(caio, { type: 'combat.rollInitiative', participanteId: 'p_davi' })),
    ).toMatch(/quem joga com ele/);
    expect(
      motivo(mesa.aplicar(bia, { type: 'combat.rollInitiative', participanteId: 'p_zumbi' })),
    ).toMatch(/quem joga com ele/);
    expect(
      motivo(mesa.aplicar(bia, { type: 'combat.rollInitiative', participanteId: 'p_x' })),
    ).toMatch(/não está na iniciativa/);

    const online = ok(
      mesa.aplicar(bia, { type: 'combat.rollInitiative', participanteId: 'p_davi' }),
    );
    const davi = online.depois.iniciativa?.vagas[0];
    expect(davi).toMatchObject({
      pronto: true,
      rolagem: { total: 14, origem: 'online', dados: [8, 6] },
    });

    // Corrige com os dados físicos.
    const informada = ok(
      mesa.aplicar(bia, { type: 'combat.rollInitiative', participanteId: 'p_davi', valor: 9 }),
    );
    expect(informada.depois.iniciativa?.vagas[0]?.rolagem).toEqual({
      total: 9,
      origem: 'informada',
    });
    expect(
      motivo(
        mesa.aplicar(bia, { type: 'combat.rollInitiative', participanteId: 'p_davi', valor: 30 }),
      ),
    ).toMatch(/2 a 24/);
  });

  it('o jogador vê quem já rolou, o valor só do dele e não vê as ameaças ocultas', () => {
    const { mesa, ana, bia, caio, davi, participantes } = montar();
    ok(mesa.aplicar(ana, { type: 'combat.prepare', participantes }));
    ok(mesa.aplicar(bia, { type: 'combat.rollInitiative', participanteId: 'p_davi', valor: 11 }));
    ok(mesa.aplicar(caio, { type: 'combat.rollInitiative', participanteId: 'p_eva', valor: 7 }));

    const visao = projetarEstado({ id: bia.id, papel: 'jogador', personagemId: davi }, mesa.estado);
    const vagas = visao.iniciativa?.vagas ?? [];
    expect(vagas.map((v) => v.participante.nome)).toEqual(['Davi', 'Eva', 'Zumbi']);
    expect(vagas[0]).toMatchObject({ pronto: true, rolagem: { total: 11 }, dados: ['d8', 'd6'] });
    expect(vagas[1]).toEqual({
      participante: expect.objectContaining({ nome: 'Eva' }) as unknown,
      pronto: true,
      rolagem: null,
    });
    expect(vagas[2]).toMatchObject({ pronto: false, rolagem: null });
    expect(vagas[2]).not.toHaveProperty('dados');

    // O mestre vê tudo.
    const doMestre = projetarEstado(
      { id: ana.id, papel: 'mestre', personagemId: null },
      mesa.estado,
    );
    expect(doMestre.iniciativa?.vagas).toHaveLength(4);
  });
});

describe('começar o combate', () => {
  it('com o último valor, começa sozinho na ordem; o registro traz cada iniciativa', () => {
    const { mesa, ana, bia, caio, participantes } = montar();
    ok(mesa.aplicar(ana, { type: 'combat.prepare', participantes, modo: 'manual' }));
    ok(mesa.aplicar(bia, { type: 'combat.rollInitiative', participanteId: 'p_davi', valor: 9 }));
    ok(mesa.aplicar(caio, { type: 'combat.rollInitiative', participanteId: 'p_eva', valor: 12 }));
    ok(mesa.aplicar(ana, { type: 'combat.rollInitiative', participanteId: 'p_vulto', valor: 20 }));
    // O Zumbi, online: 6 + 6. Empata com ninguém; a Eva vem depois dele.
    const r = ok(mesa.aplicar(ana, { type: 'combat.rollInitiative', participanteId: 'p_zumbi' }));

    // A vaga com o valor vem antes do início, para quem rolou online ver os dados.
    expect(tipos(r)).toEqual([
      'combat.initiativeChanged',
      'combat.initiativesRolled',
      'combat.initiativeChanged',
      'combat.updated',
      'combat.started',
    ]);
    expect(r.depois.iniciativa).toBeNull();
    expect(r.depois.combate?.modoAutomacao).toBe('manual');
    expect(r.depois.combate?.participantes.map((p) => [p.nome, p.iniciativa])).toEqual([
      ['Vulto', 20],
      ['Eva', 12],
      ['Zumbi', 12],
      ['Davi', 9],
    ]);

    // No registro do jogador, a linha da ameaça oculta não aparece.
    const registro = r.eventos.map((e, seq) => ({ ...e, seq })) as EventoDaMesa[];
    const visto = projetarRegistro({ id: bia.id, papel: 'jogador', personagemId: null }, registro);
    const linhas = visto.find((e) => e.type === 'combat.initiativesRolled');
    expect(
      linhas?.type === 'combat.initiativesRolled' && linhas.resultados.map((x) => x.nome),
    ).toEqual(['Davi', 'Eva', 'Zumbi']);
    const zumbi = r.eventos.find((e) => e.type === 'combat.initiativesRolled');
    expect(zumbi?.type === 'combat.initiativesRolled' && zumbi.resultados[2]).toMatchObject({
      nome: 'Zumbi',
      total: 12,
      origem: 'online',
      dados: [6, 6],
    });
  });

  it('o mestre começa sem esperar (quem faltou rola online) ou cancela', () => {
    const { mesa, ana, bia, participantes, dado } = montar();
    expect(motivo(mesa.aplicar(ana, { type: 'combat.startNow' }))).toMatch(/Não há iniciativa/);
    ok(mesa.aplicar(ana, { type: 'combat.prepare', participantes }));
    expect(motivo(mesa.aplicar(bia, { type: 'combat.startNow' }))).toMatch(/mestre/);
    expect(motivo(mesa.aplicar(bia, { type: 'combat.cancelInitiative' }))).toMatch(/mestre/);

    const cancelou = ok(mesa.aplicar(ana, { type: 'combat.cancelInitiative' }));
    expect(cancelou.depois.iniciativa).toBeNull();
    expect(
      motivo(mesa.aplicar(bia, { type: 'combat.rollInitiative', participanteId: 'p_davi' })),
    ).toMatch(/Não há iniciativa/);

    ok(mesa.aplicar(ana, { type: 'combat.prepare', participantes }));
    ok(mesa.aplicar(bia, { type: 'combat.rollInitiative', participanteId: 'p_davi', valor: 3 }));
    dado.valor = 0;
    const r = ok(mesa.aplicar(ana, { type: 'combat.startNow' }));
    expect(r.depois.combate?.participantes.map((p) => p.iniciativa)).toEqual([3, 2, 2, 2]);
    expect(r.depois.combate?.participantes[0]?.nome).toBe('Davi');
  });
});
