// Lógica pura do mapa de conexões (mapa mental de cenas, issue 232): agrupa passagens em
// arestas, distribui cenas em árvore esquerda → direita com base em subcenas e conexões, aplica
// posições arrastadas pelo mestre e calcula curvas Bézier orgânicas entre cartões.
import type { ConexaoDeCena, MapaDoCaso } from '@membrana/shared';

export const LARGURA_NO = 184;
export const ALTURA_NO = 98;

const MARGEM_X = 40;
const MARGEM_Y = 32;
const ESPACO_X = 156;
const ESPACO_Y = 44;

export interface PosicaoPersonalizada {
  x: number;
  y: number;
}

export type MapaPosicoes = Readonly<Record<string, PosicaoPersonalizada>>;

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

function ehRotuloAutomatico(rotulo: string, origemNome: string, destinoNome: string): boolean {
  if (!origemNome || !destinoNome) return false;
  const esperado = `${origemNome} → ${destinoNome}`;
  if (rotulo === esperado || rotulo.startsWith(`${esperado} (`)) return true;
  const partes = rotulo.replace(/ \(\d+\)$/, '').split(' → ');
  if (partes.length !== 2) return false;
  const [pOrig, pDest] = partes;
  if (!pOrig || !pDest) return false;
  const casaPrefixo = (parte: string, nome: string) =>
    parte === nome || (parte.endsWith('…') && nome.startsWith(parte.slice(0, -1)));
  return casaPrefixo(pOrig, origemNome) && casaPrefixo(pDest, destinoNome);
}

/**
 * Agrupa as passagens do caso por par de cenas: se há ida e volta entre A e B, vira uma aresta
 * bidirecional e combina os rótulos para facilitar a leitura; senão, fica mão única (`de → para`).
 */
export function agruparArestas(
  conexoes: readonly ConexaoDeCena[],
  idsValidos: ReadonlySet<string>,
  nomesPorId?: ReadonlyMap<string, string>,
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
    const ida = passagens.filter(
      (p) => p.origemMapaId === primeira.origemMapaId && p.destinoMapaId === primeira.destinoMapaId,
    );
    const volta = passagens.filter(
      (p) => p.origemMapaId === primeira.destinoMapaId && p.destinoMapaId === primeira.origemMapaId,
    );
    const temIda = ida.length > 0;
    const temVolta = volta.length > 0;
    const nomeDe = nomesPorId?.get(primeira.origemMapaId)?.trim() ?? '';
    const nomePara = nomesPorId?.get(primeira.destinoMapaId)?.trim() ?? '';

    let rotulo = primeira.rotulo;
    if (temIda && temVolta) {
      const rIda = (ida[0]?.rotulo ?? '').trim();
      const rVolta = (volta[0]?.rotulo ?? '').trim();
      if (
        ehRotuloAutomatico(rIda, nomeDe, nomePara) &&
        ehRotuloAutomatico(rVolta, nomePara, nomeDe)
      ) {
        rotulo = `${nomeDe} ←→ ${nomePara}`;
      } else if (rIda.toLowerCase() === rVolta.toLowerCase()) {
        rotulo = rIda;
      } else {
        rotulo = `${rIda} / ${rVolta}`;
      }
    } else if (passagens.length > 1) {
      rotulo = `${primeira.rotulo} (+${String(passagens.length - 1)})`;
    }

    saida.push({
      chave,
      de: primeira.origemMapaId,
      para: primeira.destinoMapaId,
      bidirecional: temIda && temVolta,
      trancada: passagens.some((p) => p.trancada),
      oculta: passagens.some((p) => p.oculto),
      rotulo,
      passagens,
    });
  }
  return saida;
}

/**
 * Distribui as cenas como mapa mental esquerda → direita: primeiro respeita `paiId`, depois
 * ramifica cenas soltas pelas `conexoes` via BFS partindo da cena ativa ou da mais conectada.
 * Posições personalizadas arrastadas pelo mestre prevalecem sobre o layout automático.
 */
export function posicionarGrafo(
  cenas: readonly MapaDoCaso[],
  conexoes: readonly ConexaoDeCena[] = [],
  personalizadas?: MapaPosicoes,
): LayoutDoGrafo {
  if (cenas.length === 0) return { largura: 520, altura: 260, nos: [] };

  const porId = new Map(cenas.map((c) => [c.id, c]));
  const filhos = new Map<string, string[]>();
  const paisDiretos = new Map<string, string>();

  const adicionarFilho = (paiId: string, filhoId: string) => {
    const lista = filhos.get(paiId) ?? [];
    if (!lista.includes(filhoId)) {
      lista.push(filhoId);
      filhos.set(paiId, lista);
    }
    paisDiretos.set(filhoId, paiId);
  };

  // 1) Hierarquia explícita de subcenas (`paiId`), evitando ciclos.
  for (const c of cenas) {
    if (!c.paiId || c.paiId === c.id || !porId.has(c.paiId)) continue;
    let cursor: string | null = c.paiId;
    const vistos = new Set<string>([c.id]);
    let fechaCiclo = false;
    while (cursor) {
      if (vistos.has(cursor)) {
        fechaCiclo = true;
        break;
      }
      vistos.add(cursor);
      const ancestral: string | null = porId.get(cursor)?.paiId ?? null;
      cursor = ancestral && porId.has(ancestral) ? ancestral : null;
    }
    if (!fechaCiclo) {
      adicionarFilho(c.paiId, c.id);
    }
  }

  // 2) Mapa de adjacência para ramificar raízes soltas pelas conexões existentes.
  const vizinhos = new Map<string, string[]>();
  const ligar = (a: string, b: string) => {
    if (a === b || !porId.has(a) || !porId.has(b)) return;
    const lista = vizinhos.get(a) ?? [];
    if (!lista.includes(b)) {
      lista.push(b);
      vizinhos.set(a, lista);
    }
  };
  for (const c of conexoes) {
    ligar(c.origemMapaId, c.destinoMapaId);
    ligar(c.destinoMapaId, c.origemMapaId);
  }

  const alocadas = new Set<string>();
  const marcarSubarvore = (id: string) => {
    if (alocadas.has(id)) return;
    alocadas.add(id);
    for (const f of filhos.get(id) ?? []) {
      marcarSubarvore(f);
    }
  };

  const raizesExplicitas = cenas.filter((c) => !paisDiretos.has(c.id));
  raizesExplicitas.sort((a, b) => {
    if (a.ativo !== b.ativo) return a.ativo ? -1 : 1;
    const degDiff = (vizinhos.get(b.id)?.length ?? 0) - (vizinhos.get(a.id)?.length ?? 0);
    return degDiff;
  });

  const raizesFinais: string[] = [];
  for (const raiz of raizesExplicitas) {
    if (alocadas.has(raiz.id)) continue;
    raizesFinais.push(raiz.id);
    marcarSubarvore(raiz.id);

    const fila: string[] = [raiz.id];
    const naFila = new Set<string>([raiz.id]);
    // Também inclui os descendentes de paiId já ligados a essa raiz na frente de busca.
    const empilharFilhos = (id: string) => {
      for (const f of filhos.get(id) ?? []) {
        if (!naFila.has(f)) {
          naFila.add(f);
          fila.push(f);
        }
        empilharFilhos(f);
      }
    };
    empilharFilhos(raiz.id);

    while (fila.length > 0) {
      const atual = fila.shift();
      if (!atual) continue;
      for (const viz of vizinhos.get(atual) ?? []) {
        // Só anexa pela conexão se `viz` for raiz sem pai explícito e ainda não alocado.
        if (!paisDiretos.has(viz) && !alocadas.has(viz)) {
          adicionarFilho(atual, viz);
          marcarSubarvore(viz);
          if (!naFila.has(viz)) {
            naFila.add(viz);
            fila.push(viz);
          }
          empilharFilhos(viz);
        }
      }
    }
  }

  // Fallback para nós que eventualmente ficaram fora (ciclo ou ordem atípica).
  for (const c of cenas) {
    if (!alocadas.has(c.id)) {
      raizesFinais.push(c.id);
      marcarSubarvore(c.id);
    }
  }

  const folhasPorId = new Map<string, number>();
  const contarFolhas = (id: string, vistos: Set<string>): number => {
    const cached = folhasPorId.get(id);
    if (cached !== undefined) return cached;
    vistos.add(id);
    const lista = (filhos.get(id) ?? []).filter((f) => !vistos.has(f));
    const total =
      lista.length === 0 ? 1 : lista.reduce((soma, f) => soma + contarFolhas(f, vistos), 0);
    folhasPorId.set(id, total);
    return total;
  };
  const vistosContagem = new Set<string>();
  for (const r of raizesFinais) {
    contarFolhas(r, vistosContagem);
  }

  const nos: PosicaoNo[] = [];
  const visitadosPos = new Set<string>();
  const passoX = LARGURA_NO + ESPACO_X;
  const passoY = ALTURA_NO + ESPACO_Y;

  const posicionarSubarvore = (id: string, nivel: number, folhaInicio: number) => {
    if (visitadosPos.has(id)) return;
    visitadosPos.add(id);
    const cena = porId.get(id);
    if (!cena) return;

    const folhas = folhasPorId.get(id) ?? 1;
    const yAuto = MARGEM_Y + (folhaInicio + (folhas - 1) / 2) * passoY;
    const xAuto = MARGEM_X + nivel * passoX;
    const custom = personalizadas?.[id];
    const x = custom ? Math.max(16, Math.round(custom.x)) : Math.round(xAuto);
    const y = custom ? Math.max(16, Math.round(custom.y)) : Math.round(yAuto);

    nos.push({
      cena,
      nivel,
      x,
      y,
      cx: x + LARGURA_NO / 2,
      cy: y + ALTURA_NO / 2,
    });

    let cursorFolha = folhaInicio;
    for (const filhoId of filhos.get(id) ?? []) {
      const folhasFilho = folhasPorId.get(filhoId) ?? 1;
      posicionarSubarvore(filhoId, nivel + 1, cursorFolha);
      cursorFolha += folhasFilho;
    }
  };

  let cursorRaiz = 0;
  for (const raizId of raizesFinais) {
    const folhas = folhasPorId.get(raizId) ?? 1;
    posicionarSubarvore(raizId, 0, cursorRaiz);
    cursorRaiz += folhas;
  }

  let maxX = 0;
  let maxY = 0;
  for (const n of nos) {
    if (n.x + LARGURA_NO > maxX) maxX = n.x + LARGURA_NO;
    if (n.y + ALTURA_NO > maxY) maxY = n.y + ALTURA_NO;
  }

  return {
    largura: Math.max(520, maxX + MARGEM_X + 72),
    altura: Math.max(260, maxY + MARGEM_Y + 32),
    nos,
  };
}

function ancoraEntreNos(
  de: PosicaoNo,
  alvo: { x: number; y: number },
): { x: number; y: number; lado: 'h' | 'v'; sinal: number } {
  const dx = alvo.x - de.cx;
  const dy = alvo.y - de.cy;
  if (Math.abs(dx) >= Math.abs(dy)) {
    const sinal = dx >= 0 ? 1 : -1;
    return {
      x: Math.round(de.cx + sinal * (LARGURA_NO / 2 + 4)),
      y: Math.round(de.cy),
      lado: 'h',
      sinal,
    };
  }
  const sinal = dy >= 0 ? 1 : -1;
  return {
    x: Math.round(de.cx),
    y: Math.round(de.cy + sinal * (ALTURA_NO / 2 + 4)),
    lado: 'v',
    sinal,
  };
}

function curvaCubica(
  p1: { x: number; y: number; lado: 'h' | 'v'; sinal: number },
  p2: { x: number; y: number; lado: 'h' | 'v'; sinal: number },
): { d: string; mx: number; my: number } {
  const dx = Math.abs(p2.x - p1.x);
  const dy = Math.abs(p2.y - p1.y);
  const offsetH = Math.max(40, Math.min(140, dx * 0.48));
  const offsetV = Math.max(36, Math.min(120, dy * 0.48));

  const cx1 = p1.lado === 'h' ? Math.round(p1.x + p1.sinal * offsetH) : p1.x;
  const cy1 = p1.lado === 'v' ? Math.round(p1.y + p1.sinal * offsetV) : p1.y;
  const cx2 = p2.lado === 'h' ? Math.round(p2.x + p2.sinal * offsetH) : p2.x;
  const cy2 = p2.lado === 'v' ? Math.round(p2.y + p2.sinal * offsetV) : p2.y;

  // Ponto médio da Bézier cúbica em t = 0.5: (p1 + 3*c1 + 3*c2 + p2) / 8
  const mx = Math.round((p1.x + 3 * cx1 + 3 * cx2 + p2.x) / 8);
  const my = Math.round((p1.y + 3 * cy1 + 3 * cy2 + p2.y) / 8);

  return {
    d: `M ${String(p1.x)} ${String(p1.y)} C ${String(cx1)} ${String(cy1)}, ${String(cx2)} ${String(cy2)}, ${String(p2.x)} ${String(p2.y)}`,
    mx,
    my,
  };
}

export interface CaminhoDaAresta {
  d: string;
  mx: number;
  my: number;
  rotuloX: number;
  rotuloY: number;
  posicaoRotulo: 'acima' | 'lado';
}

/**
 * Curva Bézier cúbica orgânica estilo mapa mental entre as bordas de dois nós + âncora para o
 * rótulo posicionada fora da linha da seta.
 */
export function caminhoDaAresta(de: PosicaoNo, para: PosicaoNo): CaminhoDaAresta {
  const p1 = ancoraEntreNos(de, { x: para.cx, y: para.cy });
  const p2 = ancoraEntreNos(para, { x: de.cx, y: de.cy });
  const { d, mx, my } = curvaCubica(p1, p2);
  if (p1.lado === 'h') {
    return {
      d,
      mx,
      my,
      rotuloX: mx,
      rotuloY: Math.max(14, my - 12),
      posicaoRotulo: 'acima',
    };
  }
  return {
    d,
    mx,
    my,
    rotuloX: mx + 12,
    rotuloY: my,
    posicaoRotulo: 'lado',
  };
}

/** Curva Bézier cúbica entre a borda de um nó e a posição livre do cursor ao puxar uma linha. */
export function caminhoParaPonto(de: PosicaoNo, alvo: { x: number; y: number }): string {
  const p1 = ancoraEntreNos(de, alvo);
  const p2: { x: number; y: number; lado: 'h' | 'v'; sinal: number } = {
    x: Math.round(alvo.x),
    y: Math.round(alvo.y),
    lado: p1.lado,
    sinal: -p1.sinal,
  };
  return curvaCubica(p1, p2).d;
}

/** Localiza qual cartão está sob um ponto no quadro (com folga magnética), ignorando a origem. */
export function acharNoNoPonto(
  nos: readonly PosicaoNo[],
  ponto: { x: number; y: number },
  excluirId?: string,
  folga = 8,
): PosicaoNo | null {
  for (let i = nos.length - 1; i >= 0; i--) {
    const no = nos[i];
    if (!no || no.cena.id === excluirId) continue;
    if (
      ponto.x >= no.x - folga &&
      ponto.x <= no.x + LARGURA_NO + folga &&
      ponto.y >= no.y - folga &&
      ponto.y <= no.y + ALTURA_NO + folga
    ) {
      return no;
    }
  }
  return null;
}
