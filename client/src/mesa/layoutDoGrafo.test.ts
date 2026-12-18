import { describe, expect, it } from 'vitest';
import type { ConexaoDeCena, MapaDoCaso } from '@membrana/shared';
import {
  ALTURA_NO,
  LARGURA_NO,
  acharNoNoPonto,
  agruparArestas,
  caminhoDaAresta,
  caminhoParaPonto,
  posicionarGrafo,
} from './layoutDoGrafo.ts';

function cena(id: string, paiId: string | null = null, ativo = false): MapaDoCaso {
  return {
    id,
    nome: id,
    imagem: 'mapa:casa',
    largura: 1600,
    altura: 1200,
    grade: { celula: 80, deslocamentoX: 0, deslocamentoY: 0, opacidade: 25 },
    tipo: 'tatico',
    paiId,
    ativo,
    criadoEm: '2026-12-01T20:00:00.000Z',
  };
}

function conexao(
  id: string,
  origemMapaId: string,
  destinoMapaId: string,
  extra: Partial<ConexaoDeCena> = {},
): ConexaoDeCena {
  return {
    id,
    origemMapaId,
    destinoMapaId,
    rotulo: `Ir para ${destinoMapaId}`,
    icone: 'porta',
    oculto: false,
    trancada: false,
    acesso: 'mestre',
    ...extra,
  };
}

describe('layoutDoGrafo (mapa mental, issue 232)', () => {
  it('agrupa ida e volta como bidirecional, combina rótulos, preserva mão única e sinaliza trancada/oculta', () => {
    const validos = new Set(['a', 'b', 'c']);
    const nomes = new Map([
      ['a', 'Rua'],
      ['b', 'Casa'],
      ['c', 'Porão'],
    ]);
    const arestas = agruparArestas(
      [
        conexao('p1', 'a', 'b', { trancada: true }),
        conexao('p2', 'b', 'a'),
        conexao('p3', 'b', 'c', { oculto: true }),
        conexao('p4', 'a', 'inexistente'),
        conexao('p5', 'a', 'a'),
      ],
      validos,
      nomes,
    );

    expect(arestas).toHaveLength(2);
    expect(arestas[0]).toMatchObject({
      de: 'a',
      para: 'b',
      bidirecional: true,
      trancada: true,
      oculta: false,
      rotulo: 'Ir para b / Ir para a',
    });
    expect(arestas[1]).toMatchObject({
      de: 'b',
      para: 'c',
      bidirecional: false,
      trancada: false,
      oculta: true,
    });

    const autoBidirecional = agruparArestas(
      [
        conexao('a1', 'a', 'b', { rotulo: 'Rua → Casa' }),
        conexao('a2', 'b', 'a', { rotulo: 'Casa → Rua' }),
      ],
      validos,
      nomes,
    );
    expect(autoBidirecional[0]?.rotulo).toBe('Rua ←→ Casa');
  });

  it('posiciona nós da esquerda para a direita sem sobreposição e calcula curvas Bézier cúbicas', () => {
    const layout = posicionarGrafo([
      cena('rua'),
      cena('casa', 'rua'),
      cena('igreja', 'rua'),
      cena('porao', 'casa'),
    ]);

    expect(layout.nos).toHaveLength(4);
    const byId = new Map(layout.nos.map((n) => [n.cena.id, n]));
    const rua = byId.get('rua');
    const casa = byId.get('casa');
    const porao = byId.get('porao');
    expect(rua && casa && porao).toBeTruthy();
    if (!rua || !casa || !porao) return;

    expect(rua.x).toBeLessThan(casa.x);
    expect(casa.x).toBeLessThan(porao.x);

    // Nenhum par de nós se sobrepõe.
    for (let i = 0; i < layout.nos.length; i++) {
      for (let j = i + 1; j < layout.nos.length; j++) {
        const n1 = layout.nos[i];
        const n2 = layout.nos[j];
        if (!n1 || !n2) continue;
        const separaX = n1.x + LARGURA_NO <= n2.x || n2.x + LARGURA_NO <= n1.x;
        const separaY = n1.y + ALTURA_NO <= n2.y || n2.y + ALTURA_NO <= n1.y;
        expect(separaX || separaY).toBe(true);
      }
    }

    const pathHorizontal = caminhoDaAresta(rua, casa);
    expect(pathHorizontal.d).toMatch(/^M \d+ \d+ C \d+ \d+, \d+ \d+, \d+ \d+$/);
    expect(pathHorizontal.mx).toBeGreaterThan(0);
    expect(pathHorizontal.my).toBeGreaterThan(0);
    expect(pathHorizontal.posicaoRotulo).toBe('acima');
    expect(pathHorizontal.rotuloY).toBeLessThanOrEqual(pathHorizontal.my);

    const pathVertical = caminhoDaAresta(
      { ...rua, x: 40, y: 30, cx: 40 + LARGURA_NO / 2, cy: 30 + ALTURA_NO / 2 },
      { ...casa, x: 40, y: 260, cx: 40 + LARGURA_NO / 2, cy: 260 + ALTURA_NO / 2 },
    );
    expect(pathVertical.posicaoRotulo).toBe('lado');
    expect(pathVertical.rotuloX).toBeGreaterThan(pathVertical.mx);

    const livre = caminhoParaPonto(rua, { x: casa.cx, y: casa.cy });
    expect(livre).toMatch(/^M \d+ \d+ C \d+ \d+, \d+ \d+, \d+ \d+$/);
  });

  it('ramifica cenas sem paiId pelas conexões e respeita posições personalizadas e hit-test', () => {
    const layout = posicionarGrafo(
      [cena('rua', null, true), cena('praca'), cena('beco')],
      [conexao('c1', 'rua', 'praca'), conexao('c2', 'praca', 'beco')],
      { beco: { x: 640, y: 210 } },
    );
    const byId = new Map(layout.nos.map((n) => [n.cena.id, n]));
    const rua = byId.get('rua');
    const praca = byId.get('praca');
    const beco = byId.get('beco');
    expect(rua && praca && beco).toBeTruthy();
    if (!rua || !praca || !beco) return;

    expect(rua.x).toBeLessThan(praca.x);
    expect(beco.x).toBe(640);
    expect(beco.y).toBe(210);

    expect(acharNoNoPonto(layout.nos, { x: beco.cx, y: beco.cy }, 'rua')?.cena.id).toBe('beco');
    expect(acharNoNoPonto(layout.nos, { x: beco.cx, y: beco.cy }, 'beco')).toBeNull();
  });
});
