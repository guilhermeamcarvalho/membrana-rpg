// Lógica pura do mapa de conexões (grafo de cenas, issue 232): agrupa passagens em arestas
// (mão única vs. bidirecional, trancada, oculta), posiciona nós por nível da árvore e calcula as
// curvas SVG entre os cartões.
import type { ConexaoDeCena, MapaDoCaso } from '@membrana/shared';
import { cenasEmArvore } from './cenas.ts';

export const LARGURA_NO = 176;
export const ALTURA_NO = 96;

const MARGEM_X = 28;
const MARGEM_Y = 24;
const ESPACO_X = 48;
const ESPACO_Y = 64;
const MAX_POR_LINHA = 4;

export interface ArestaDoGrafo {
  chave: string;
  de: string;
  para: string;
  bidirecional: boolean;
  trancada: boolean;
  oculta: boolean;
  rotulo: string;
  passagens: ConexaoDeCena[];
}

export interface PosicaoNo {
  cena: MapaDoCaso;
  nivel: number;
  x: number;
  y: number;
  cx: number;
  cy: number;
}

export interface LayoutDoGrafo {
  largura: number;
  altura: number;
  nos: PosicaoNo[];
}

/**
 * Agrupa as passagens do caso por par de cenas: se há ida e volta entre A e B, vira uma aresta
 * bidirecional; senão, fica mão única na direção real (`de → para`).
 */
export function agruparArestas(
  conexoes: readonly ConexaoDeCena[],
  idsValidos: ReadonlySet<string>,
): ArestaDoGrafo[] {
  const porPar = new Map<string, ConexaoDeCena[]>();
  for (const c of conexoes) {
    if (!idsValidos.has(c.origemMapaId) || !idsValidos.has(c.destinoMapaId)) continue;
    if (c.origemMapaId === c.destinoMapaId) continue;
    const [a, b] =
      c.origemMapaId < c.destinoMapaId
        ? [c.origemMapaId, c.destinoMapaId]
        : [c.destinoMapaId, c.origemMapaId];
    const chave = `${a}::${b}`;
    porPar.set(chave, [...(porPar.get(chave) ?? []), c]);
  }

  const saida: ArestaDoGrafo[] = [];
  for (const [chave, passagens] of porPar.entries()) {
    const primeira = passagens[0];
    if (!primeira) continue;
    const temIda = passagens.some(
      (p) => p.origemMapaId === primeira.origemMapaId && p.destinoMapaId === primeira.destinoMapaId,
    );
    const temVolta = passagens.some(
      (p) => p.origemMapaId === primeira.destinoMapaId && p.destinoMapaId === primeira.origemMapaId,
    );
    saida.push({
      chave,
      de: primeira.origemMapaId,
      para: primeira.destinoMapaId,
      bidirecional: temIda && temVolta,
      trancada: passagens.some((p) => p.trancada),
      oculta: passagens.some((p) => p.oculto),
      rotulo: primeira.rotulo,
      passagens,
    });
  }
  return saida;
}

/**
 * Distribui as cenas em camadas por profundidade na árvore (`nivel`), quebrando linhas largas em
 * blocos de até 4 nós centralizados horizontalmente.
 */
export function posicionarGrafo(cenas: readonly MapaDoCaso[]): LayoutDoGrafo {
  if (cenas.length === 0) return { largura: 360, altura: 200, nos: [] };
  const arvore = cenasEmArvore(cenas);
  const porNivel = new Map<number, { cena: MapaDoCaso; nivel: number }[]>();
  for (const item of arvore) {
    porNivel.set(item.nivel, [...(porNivel.get(item.nivel) ?? []), item]);
  }
  const niveisOrdenados = [...porNivel.keys()].sort((a, b) => a - b);

  const linhas: { cena: MapaDoCaso; nivel: number }[][] = [];
  for (const nivel of niveisOrdenados) {
    const itens = porNivel.get(nivel) ?? [];
    for (let i = 0; i < itens.length; i += MAX_POR_LINHA) {
      linhas.push(itens.slice(i, i + MAX_POR_LINHA));
    }
  }

  const maxColunas = Math.max(1, ...linhas.map((l) => l.length));
  const largura = Math.max(
    420,
    MARGEM_X * 2 + maxColunas * LARGURA_NO + Math.max(0, maxColunas - 1) * ESPACO_X,
  );
  const altura = Math.max(
    220,
    MARGEM_Y * 2 + linhas.length * ALTURA_NO + Math.max(0, linhas.length - 1) * ESPACO_Y,
  );

  const nos: PosicaoNo[] = [];
  for (const [linhaIdx, linha] of linhas.entries()) {
    const larguraLinha = linha.length * LARGURA_NO + Math.max(0, linha.length - 1) * ESPACO_X;
    const xInicio = Math.round((largura - larguraLinha) / 2);
    const y = MARGEM_Y + linhaIdx * (ALTURA_NO + ESPACO_Y);
    for (const [colIdx, item] of linha.entries()) {
      const x = xInicio + colIdx * (LARGURA_NO + ESPACO_X);
      nos.push({
        cena: item.cena,
        nivel: item.nivel,
        x,
        y,
        cx: x + LARGURA_NO / 2,
        cy: y + ALTURA_NO / 2,
      });
    }
  }

  return { largura, altura, nos };
}

function pontoNaBorda(de: PosicaoNo, alvo: { x: number; y: number }): { x: number; y: number } {
  const dx = alvo.x - de.cx;
  const dy = alvo.y - de.cy;
  if (dx === 0 && dy === 0) return { x: de.cx, y: de.cy };
  const meiaLarg = LARGURA_NO / 2 + 4;
  const meiaAlt = ALTURA_NO / 2 + 4;
  const t = 1 / Math.max(Math.abs(dx) / meiaLarg, Math.abs(dy) / meiaAlt);
  return { x: Math.round(de.cx + dx * t), y: Math.round(de.cy + dy * t) };
}

/** Curva quadrática suave entre as bordas de dois nós + ponto médio para o selo de status. */
export function caminhoDaAresta(
  de: PosicaoNo,
  para: PosicaoNo,
): { d: string; mx: number; my: number } {
  const dx = para.cx - de.cx;
  const dy = para.cy - de.cy;
  const dist = Math.hypot(dx, dy) || 1;
  const mesmaLinha = Math.abs(dy) < 12;
  const curvatura = mesmaLinha ? 34 : Math.min(28, dist * 0.14);
  const nx = -dy / dist;
  const ny = dx / dist;
  const ctrlX = Math.round((de.cx + para.cx) / 2 + nx * curvatura);
  const ctrlY = Math.round((de.cy + para.cy) / 2 + ny * curvatura);

  const p1 = pontoNaBorda(de, { x: ctrlX, y: ctrlY });
  const p2 = pontoNaBorda(para, { x: ctrlX, y: ctrlY });
  const mx = Math.round(0.25 * p1.x + 0.5 * ctrlX + 0.25 * p2.x);
  const my = Math.round(0.25 * p1.y + 0.5 * ctrlY + 0.25 * p2.y);
  return {
    d: `M ${String(p1.x)} ${String(p1.y)} Q ${String(ctrlX)} ${String(ctrlY)} ${String(p2.x)} ${String(p2.y)}`,
    mx,
    my,
  };
}
