// Conjurar pela mesa (#236): paga o PD, gasta a ação importante no combate e vai para o registro.
import { afterEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { fichaDoDavi, migrarFicha, type FichaOp2 } from '@membrana/shared';
import { characters, sessionLog } from '../db/schema.ts';
import { bancoDeTeste, casoDeTeste, mapaDeTeste } from '../teste/apoio.ts';
import type { ResultadoDoComando } from './Mesa.ts';
import { Mesas } from './mesas.ts';
import { projetarEventos } from './projecao.ts';

const bancos: { close: () => void }[] = [];
afterEach(() => {
  for (const banco of bancos.splice(0)) banco.close();
});

/** A Davi (NEX 1, PD 11) conhece Compreensão paranormal (1º) e Localização (2º). */
function montar(mudar: Partial<FichaOp2> = {}) {
  const { db, sqlite } = bancoDeTeste();
  const pessoas = casoDeTeste({ db });
  mapaDeTeste({ db }, pessoas.caso, { ativo: true });
  const ficha = {
    ...fichaDoDavi(),
    nex: 1,
    rituais: ['compreensao-paranormal', 'localizacao'],
    ...mudar,
  };
  db.update(characters).set({ ficha }).where(eq(characters.id, pessoas.davi)).run();
  const mesas = new Mesas(db);
  bancos.push({
    close: () => {
      mesas.salvarTudo();
      sqlite.close();
    },
  });
  const fichaDaDavi = () =>
    migrarFicha(db.select().from(characters).where(eq(characters.id, pessoas.davi)).get()?.ficha);
  return { db, mesas, mesa: mesas.obter(pessoas.caso), fichaDaDavi, ...pessoas };
}

function ok(r: ResultadoDoComando) {
  if (!r.ok) throw new Error(`recusado: ${r.motivo}`);
  return r;
}

function motivo(r: ResultadoDoComando): string {
  if (r.ok) throw new Error('era para recusar');
  return r.motivo;
}

const conjurar = { type: 'ritual.cast', ritualId: 'compreensao-paranormal' };

describe('conjurar ritual', () => {
  it('fora do combate: paga o PD (+1 sem o kit), avisa todos e entra no registro', () => {
    const m = montar();
    const r = ok(m.mesa.aplicar(m.bia, conjurar));
    expect(r.eventos.map((e) => e.type)).toEqual(['character.changed', 'ritual.performed']);
    expect(r.eventos[1]).toMatchObject({
      personagemId: m.davi,
      personagemNome: 'Davi Rocha',
      ritualNome: 'Compreensão paranormal',
      custo: 2,
      semKit: true,
      ampliado: false,
      autorId: m.bia.id,
    });
    expect(m.fichaDaDavi().pd).toBe(9);
    // Rituais são vistos: o outro jogador recebe.
    const caio = { id: m.caio.id, papel: 'jogador' as const, personagemId: null };
    expect(projetarEventos(caio, r.eventos, r.antes, r.depois).map((e) => e.type)).toContain(
      'ritual.performed',
    );
    m.mesas.salvarTudo();
    expect(
      m.db
        .select()
        .from(sessionLog)
        .all()
        .map((l) => l.tipo),
    ).toEqual(['ritual.performed']);
  });

  it('com o kit de componentes custa o do círculo', () => {
    const m = montar({
      itens: [{ id: 'kit', nome: 'Kit de componentes ritualísticos', descricao: '', espacos: 1 }],
    });
    ok(m.mesa.aplicar(m.bia, conjurar));
    expect(m.fichaDaDavi().pd).toBe(10);
  });

  it('recusa: ritual que não conhece, NEX baixo, sem PD e personagem de outro jogador', () => {
    const m = montar({ pd: 1 });
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'ritual.cast', ritualId: 'luz' }))).toBe(
      'Davi Rocha não conhece esse ritual.',
    );
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'ritual.cast', ritualId: 'localizacao' }))).toBe(
      'Localização exige NEX 2.',
    );
    expect(motivo(m.mesa.aplicar(m.bia, { ...conjurar, ampliado: true }))).toBe(
      'A forma ampliada exige NEX 3.',
    );
    expect(motivo(m.mesa.aplicar(m.bia, conjurar))).toMatch(/^Sem PD suficiente/);
    expect(motivo(m.mesa.aplicar(m.caio, { ...conjurar, personagemId: m.davi }))).toBe(
      'Só quem joga com este personagem pode agir por ele.',
    );
    expect(m.fichaDaDavi().pd).toBe(1);
  });

  it('no combate: só na vez, gasta a ação importante e o PD sai como ajuste da vida', () => {
    const m = montar();
    ok(
      m.mesa.aplicar(m.ana, {
        type: 'combat.start',
        participantes: [
          {
            id: 'p_zumbi',
            tipo: 'npc',
            nome: 'Zumbi',
            tokenId: null,
            donoId: null,
            personagemId: null,
            iniciativa: 15,
            oculto: false,
            incapacitado: false,
            condicoes: [],
          },
          {
            id: 'p_davi',
            tipo: 'jogador',
            nome: 'Davi',
            tokenId: null,
            donoId: m.bia.id,
            personagemId: m.davi,
            iniciativa: 10,
            oculto: false,
            incapacitado: false,
            condicoes: [],
          },
        ],
      }),
    );
    expect(motivo(m.mesa.aplicar(m.bia, conjurar))).toBe(
      'Não é o seu turno. Espere a sua vez no combate.',
    );
    ok(m.mesa.aplicar(m.ana, { type: 'combat.nextTurn' }));
    const r = ok(m.mesa.aplicar(m.bia, conjurar));
    expect(r.depois.combate?.turno?.acaoImportante).toBe(true);
    expect(r.eventos.find((e) => e.type === 'combat.vitalsChanged')).toMatchObject({
      participanteId: 'p_davi',
      campo: 'pd',
      aplicado: -2,
      origem: 'Ritual: Compreensão paranormal',
    });
    expect(m.fichaDaDavi().pd).toBe(9);
    expect(motivo(m.mesa.aplicar(m.bia, conjurar))).toBe(
      'Você já usou a ação importante deste turno. Mova-se ou encerre o turno.',
    );
  });
});
