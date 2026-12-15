// Moldes de área no mapa (issue 238): quem põe, quem tira, o limite, a troca de cena e o salvamento.
import { afterEach, describe, expect, it } from 'vitest';
import { MOLDES_NO_MAPA, type EventoDaMesa } from '@membrana/shared';
import { bancoDeTeste, casoDeTeste, mapaDeTeste } from '../teste/apoio.ts';
import type { ResultadoDoComando } from './Mesa.ts';
import { projetarEstado } from './projecao.ts';
import { Mesas } from './mesas.ts';

const bancos: { close: () => void }[] = [];
afterEach(() => {
  for (const banco of bancos.splice(0)) banco.close();
});

function montar({ comMapa = true }: { comMapa?: boolean } = {}) {
  const { db, sqlite } = bancoDeTeste();
  const pessoas = casoDeTeste({ db });
  const mapa = comMapa ? mapaDeTeste({ db }, pessoas.caso, { ativo: true }) : null;
  const mesas = new Mesas(db);
  bancos.push({ close: () => sqlite.close() });
  return { db, mesas, mapa, mesa: mesas.obter(pessoas.caso), ...pessoas };
}

function eventos(r: ResultadoDoComando): EventoDaMesa[] {
  if (!r.ok) throw new Error(`recusado: ${r.motivo}`);
  return r.eventos;
}

function motivo(r: ResultadoDoComando): string {
  if (r.ok) throw new Error('era para recusar');
  return r.motivo;
}

const GRANADA = { forma: 'circulo', centro: { x: 300, y: 300 }, raio: 3 } as const;
const CONE = { forma: 'cone', origem: { x: 100, y: 100 }, direcao: 0, comprimento: 6 } as const;

describe('moldes de área no mapa', () => {
  it('o jogador põe um molde e todos recebem; ele e o mestre mexem, outro jogador não', () => {
    const m = montar();
    const [evento] = eventos(
      m.mesa.aplicar(m.bia, { type: 'template.place', molde: GRANADA, nome: 'Granada' }),
    );
    expect(evento).toMatchObject({
      type: 'template.changed',
      moldes: [{ autorId: m.bia.id, molde: GRANADA, nome: 'Granada' }],
    });
    const moldeId = m.mesa.estado.moldes?.[0]?.id ?? '';
    expect(moldeId).toMatch(/^mld_/);
    // O outro jogador também vê.
    expect(
      projetarEstado({ papel: 'jogador', id: m.caio.id, personagemId: null }, m.mesa.estado).moldes,
    ).toHaveLength(1);

    expect(motivo(m.mesa.aplicar(m.caio, { type: 'template.update', moldeId, molde: CONE }))).toBe(
      'Só quem pôs o molde, ou o mestre, mexe nele.',
    );
    eventos(m.mesa.aplicar(m.bia, { type: 'template.update', moldeId, molde: CONE }));
    expect(m.mesa.estado.moldes?.[0]?.molde).toEqual(CONE);

    expect(motivo(m.mesa.aplicar(m.caio, { type: 'template.remove', moldeId }))).toBe(
      'Só quem pôs o molde, ou o mestre, mexe nele.',
    );
    eventos(m.mesa.aplicar(m.ana, { type: 'template.remove', moldeId }));
    expect(m.mesa.estado.moldes).toEqual([]);
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'template.remove', moldeId }))).toBe(
      'Esse molde não está mais no mapa.',
    );
  });

  it('só o mestre limpa todos; o mapa guarda até o limite; sem mapa não há onde pôr', () => {
    const m = montar();
    for (let i = 0; i < MOLDES_NO_MAPA; i += 1) {
      eventos(m.mesa.aplicar(m.ana, { type: 'template.place', molde: GRANADA }));
    }
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'template.place', molde: GRANADA }))).toMatch(
      /já tem 20 moldes/,
    );
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'template.remove' }))).toBe(
      'Só o mestre limpa todos os moldes.',
    );
    eventos(m.mesa.aplicar(m.ana, { type: 'template.remove' }));
    expect(m.mesa.estado.moldes).toEqual([]);

    const semMapa = montar({ comMapa: false });
    expect(semMapa.mesa.aplicar(semMapa.ana, { type: 'template.place', molde: GRANADA }).ok).toBe(
      false,
    );
  });

  it('confere a forma: tamanho positivo e até 60 quadrados', () => {
    const m = montar();
    expect(
      motivo(
        m.mesa.aplicar(m.ana, {
          type: 'template.place',
          molde: { ...GRANADA, raio: 0 },
        }),
      ),
    ).toBe('O tamanho do molde precisa ser maior que zero.');
    expect(
      motivo(
        m.mesa.aplicar(m.ana, { type: 'template.place', molde: { ...CONE, comprimento: 61 } }),
      ),
    ).toBe('O molde vai até 60 quadrados.');
  });

  it('saem na troca de cena e sobrevivem ao reinício do servidor', () => {
    const m = montar();
    eventos(m.mesa.aplicar(m.bia, { type: 'template.place', molde: GRANADA }));
    m.mesas.salvarTudo();
    const depois = new Mesas(m.db);
    depois.carregarSalvas();
    expect(depois.existente(m.caso)?.estado.moldes).toEqual(m.mesa.estado.moldes);

    const outro = mapaDeTeste({ db: m.db }, m.caso, { nome: 'Porão' });
    eventos(m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: outro.id }));
    expect(m.mesa.estado.moldes).toEqual([]);
  });

  it('um molde de linha salvo antes (o livro não traz linha) não volta ao mapa', () => {
    const m = montar();
    eventos(m.mesa.aplicar(m.bia, { type: 'template.place', molde: GRANADA }));
    const linha = {
      forma: 'linha',
      origem: { x: 0, y: 0 },
      direcao: 0,
      comprimento: 6,
      largura: 1,
    };
    const salvos = m.mesa.estado.moldes ?? [];
    m.mesa.estado.moldes = [
      ...salvos,
      { id: 'mld_linha', autorId: m.bia.id, molde: linha as never },
    ];
    m.mesas.salvarTudo();
    const depois = new Mesas(m.db);
    depois.carregarSalvas();
    expect(depois.existente(m.caso)?.estado.moldes).toEqual(salvos);
  });
});
