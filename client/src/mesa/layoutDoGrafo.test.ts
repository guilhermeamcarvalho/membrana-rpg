import { describe, expect, it } from 'vitest';
import type { ConexaoDeCena, MapaDoCaso } from '@membrana/shared';
import {
  ALTURA_NO,
  LARGURA_NO,
  agruparArestas,
  caminhoDaAresta,
  posicionarGrafo,
} from './layoutDoGrafo.ts';

function cena(id: string, paiId: string | null = null): MapaDoCaso {
  return {
    id,
    nome: id,
    imagem: 'mapa:casa',
    largura: 1600,
    altura: 1200,
    grade: { celula: 80, deslocamentoX: 0, deslocamentoY: 0, opacidade: 25 },
    tipo: 'tatico',
    paiId,
    ativo: false,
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

describe('grafoDeCenas (issue 232)', () => {
  it('agrupa ida e volta como bidirecional, preserva mão única e sinaliza trancada/oculta', () => {
    const validos = new Set(['a', 'b', 'c']);
    const arestas = agruparArestas(
      [
        conexao('p1', 'a', 'b', { trancada: true }),
        conexao('p2', 'b', 'a'),
        conexao('p3', 'b', 'c', { oculto: true }),
        conexao('p4', 'a', 'inexistente'),
        conexao('p5', 'a', 'a'),
      ],
      validos,
    );

    expect(arestas).toHaveLength(2);
    expect(arestas[0]).toMatchObject({
      de: 'a',
      para: 'b',
      bidirecional: true,
      trancada: true,
      oculta: false,
    });
    expect(arestas[1]).toMatchObject({
      de: 'b',
      para: 'c',
      bidirecional: false,
      trancada: false,
      oculta: true,
    });
  });

  it('posiciona nós por nível da árvore sem sobreposição e calcula caminho SVG', () => {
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

    expect(rua.y).toBeLessThan(casa.y);
    expect(casa.y).toBeLessThan(porao.y);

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

    const path = caminhoDaAresta(rua, casa);
    expect(path.d).toMatch(/^M \d+ \d+ Q \d+ \d+ \d+ \d+$/);
    expect(path.mx).toBeGreaterThan(0);
    expect(path.my).toBeGreaterThan(0);
  });
});
