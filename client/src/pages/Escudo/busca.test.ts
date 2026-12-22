import { afterEach, describe, expect, it } from 'vitest';
import { modeloPadraoDoEscudo } from '@membrana/shared';
import {
  agruparResultados,
  filtrarResultados,
  lembrarRecente,
  lerRecentes,
  resultadosDaBusca,
  type CenaNaBusca,
} from './busca.ts';

const cenas: CenaNaBusca[] = [
  {
    mapaId: 'map_1',
    nome: 'Estúdio',
    salas: [{ id: 'rom_1', nome: 'Cabine', texto: 'Porta trancada.' }],
    pois: [],
    pistas: [],
  },
  {
    mapaId: 'map_2',
    nome: 'Porão',
    salas: [],
    pois: [{ id: 'poi_1', nome: 'Caldeira', texto: 'O bilhete' }],
    pistas: [{ id: 'pst_1', titulo: 'Fita', texto: 'Chiado' }],
  },
  { mapaId: 'map_3', nome: 'Túnel', salas: [], pois: [], pistas: [] },
];

function montar(cenaMostrada: string | null, cenaDaMesa: string | null = 'map_3') {
  return resultadosDaBusca({
    cenas,
    cenaMostrada,
    cenaDaMesa,
    notas: {
      ...modeloPadraoDoEscudo(),
      ameacas: [{ id: 'amc_1', titulo: 'Vulto', texto: 'Some no escuro.' }],
    },
    pistasDoCaso: [{ id: 'pst_c', titulo: 'Recibo', texto: 'R$ 13', notaMestre: '' }],
    itens: [
      {
        id: 'itm_1',
        nome: 'Lanterna',
        categoria: 'Luz',
        espacos: 1,
        descricao: '',
        dados: [],
        criadoEm: '2026-12-01T10:00:00.000Z',
      },
    ],
  });
}

afterEach(() => {
  window.localStorage.clear();
});

describe('resultados da busca do Escudo', () => {
  it('a cena na mesa vem primeiro, depois a mostrada, depois as outras e o que é do caso', () => {
    const grupos = agruparResultados(montar('map_2', 'map_1'));
    expect(grupos.map((g) => [g.grupo, g.naMesa])).toEqual([
      ['Cena · Estúdio', true],
      ['Cena · Porão', false],
      ['Pistas do caso', false],
      ['Ameaças e NPCs', false],
      ['Segredos e relógios', false],
      ['Regras na mão', false],
      ['Itens', false],
    ]);
  });

  it('acha pelo texto e pelo nome da cena, sem acento, e leva à cena só o que é de uma cena', () => {
    const todos = montar(null);
    const [caldeira] = filtrarResultados(todos, 'bilhete', null);
    expect(caldeira?.titulo).toBe('Caldeira');
    expect(caldeira?.alvo).toEqual({ chave: 'poi:poi_1', card: 'escudo-pois', cena: 'map_2' });
    expect(
      filtrarResultados(todos, 'porao', null)
        .filter((r) => r.grupo === 'Cena · Porão')
        .map((r) => r.titulo),
    ).toEqual(['Caldeira', 'Fita']);
    expect(filtrarResultados(todos, 'escuro', null)[0]?.alvo).toEqual({
      chave: 'npc:amc_1',
      card: 'escudo-ameacas',
    });
  });

  it('o filtro de tipo vale sozinho ou junto com o texto', () => {
    const todos = montar(null);
    expect(filtrarResultados(todos, '', 'pista').map((r) => r.titulo)).toEqual(['Fita', 'Recibo']);
    expect(filtrarResultados(todos, 'reci', 'pista').map((r) => r.titulo)).toEqual(['Recibo']);
    expect(filtrarResultados(todos, 'reci', 'sala')).toEqual([]);
  });

  it('os recentes guardam os 5 últimos, sem repetir, o mais novo primeiro', () => {
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f', 'c']) lembrarRecente('cmp_1', id);
    expect(lerRecentes('cmp_1')).toEqual(['c', 'f', 'e', 'd', 'b']);
    expect(lerRecentes('cmp_2')).toEqual([]);
  });
});
