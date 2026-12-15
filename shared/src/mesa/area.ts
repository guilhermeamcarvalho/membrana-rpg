// Quem um molde de área atinge (issue 238): círculo, cone e linha sobre os tokens do mapa. Um
// token é atingido quando o corpo dele (um círculo do tamanho do token) invade a área; só encostar
// na borda não conta, para o vizinho da casa de fora não entrar. Tudo em quadrados da grade.
import type { MoldeDeArea, Ponto } from '../schemas/mesa.ts';

/** A abertura do cone: 90°, 45° para cada lado. O livro só dá o comprimento (Cap. 3, "Mina"). */
export const ANGULO_DO_CONE = Math.PI / 2;

/** Distância de um ponto ao segmento de `a` a `b`. */
function distanciaAoSegmento(p: Ponto, a: Ponto, b: Ponto): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const comprimento2 = dx * dx + dy * dy;
  const t =
    comprimento2 === 0
      ? 0
      : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / comprimento2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Diferença entre dois ângulos, de 0 a π. */
function diferencaDeAngulo(a: number, b: number): number {
  const d = Math.abs(a - b) % (Math.PI * 2);
  return d > Math.PI ? Math.PI * 2 - d : d;
}

/** Quanto falta, em quadrados, para o ponto (em quadrados) estar dentro do molde: 0 dentro. */
export function distanciaAoMolde(molde: MoldeDeArea, p: Ponto, celula: number): number {
  const q = (ponto: Ponto) => ({ x: ponto.x / celula, y: ponto.y / celula });
  if (molde.forma === 'circulo') {
    const c = q(molde.centro);
    return Math.max(0, Math.hypot(p.x - c.x, p.y - c.y) - molde.raio);
  }
  const o = q(molde.origem);
  const ponta = (angulo: number, tamanho: number) => ({
    x: o.x + Math.cos(angulo) * tamanho,
    y: o.y + Math.sin(angulo) * tamanho,
  });
  if (molde.forma === 'cone') {
    const r = Math.hypot(p.x - o.x, p.y - o.y);
    const angulo = Math.atan2(p.y - o.y, p.x - o.x);
    const meio = ANGULO_DO_CONE / 2;
    if (r === 0 || diferencaDeAngulo(angulo, molde.direcao) <= meio) {
      return Math.max(0, r - molde.comprimento);
    }
    // Fora da abertura: o mais perto é uma das bordas retas.
    return Math.min(
      distanciaAoSegmento(p, o, ponta(molde.direcao - meio, molde.comprimento)),
      distanciaAoSegmento(p, o, ponta(molde.direcao + meio, molde.comprimento)),
    );
  }
  // Linha: no referencial da faixa, `u` ao longo e `v` de lado.
  const cos = Math.cos(molde.direcao);
  const sin = Math.sin(molde.direcao);
  const dx = p.x - o.x;
  const dy = p.y - o.y;
  const u = dx * cos + dy * sin;
  const v = -dx * sin + dy * cos;
  const fora = Math.max(0, -u, u - molde.comprimento);
  const deLado = Math.max(0, Math.abs(v) - molde.largura / 2);
  return Math.hypot(fora, deLado);
}

/**
 * Os ids dos tokens que o molde atinge: o corpo do token (raio = metade do tamanho, em quadrados)
 * invade a área. Sem grade (célula 0), ninguém.
 */
export function alvosNaArea(
  molde: MoldeDeArea,
  tokens: readonly { id: string; x: number; y: number; tamanho: number }[],
  celula: number,
): string[] {
  if (celula <= 0) return [];
  return tokens
    .filter((t) => {
      const centro = { x: t.x / celula, y: t.y / celula };
      return distanciaAoMolde(molde, centro, celula) < t.tamanho / 2;
    })
    .map((t) => t.id);
}
