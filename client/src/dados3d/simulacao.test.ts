import { describe, expect, it } from 'vitest';
import {
  cantosDaFaceD4,
  indiceFaceResultado,
  obterDefinicaoDado,
  type Vec3,
} from './geometrias.ts';
import { simularRolagem3d } from './simulacao.ts';
import type { TipoDado3d } from './tipos.ts';

const TIPOS: readonly TipoDado3d[] = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20'];

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

describe('geometrias dos dados 3D', () => {
  it.each(TIPOS)('%s tem normais para fora e faces estritamente planares', (tipo) => {
    const def = obterDefinicaoDado(tipo);
    expect(def.faces).toHaveLength(def.facesCount);

    for (let i = 0; i < def.faces.length; i++) {
      const face = def.faces[i] ?? [];
      const n = def.normais[i] ?? [0, 0, 0];
      const v0 = def.vertices[face[0] ?? 0] ?? [0, 0, 0];

      // Centroide da face tem componente positiva na normal (orientação para fora).
      let cx = 0;
      let cy = 0;
      let cz = 0;
      for (const vIdx of face) {
        const v = def.vertices[vIdx] ?? [0, 0, 0];
        cx += v[0];
        cy += v[1];
        cz += v[2];
        // Planaridade: todo vértice da face está no plano de v0 com normal n.
        const distPlano = Math.abs(dot(sub(v, v0), n));
        expect(distPlano).toBeLessThan(1e-4);
      }
      const centro: Vec3 = [cx / face.length, cy / face.length, cz / face.length];
      expect(dot(n, centro)).toBeGreaterThan(0);
    }
  });
});

describe('simulação física determinística dos dados 3D', () => {
  it.each(TIPOS)('%s assenta dentro da arena exatamente no valor sorteado', (tipo) => {
    const max = obterDefinicaoDado(tipo).facesCount;
    const alvos = [...new Set([1, Math.ceil(max / 2), max])];

    for (let idx = 0; idx < alvos.length; idx++) {
      const valor = alvos[idx] ?? 1;
      const sim = simularRolagem3d([{ tipo, valor, papel: 'atributo' }], {
        larguraArena: 8,
        alturaArena: 5,
        semente: 1000 + idx * 71 + max,
      });

      expect(sim.dados).toHaveLength(1);
      const dado = sim.dados[0];
      if (!dado) throw new Error('dado ausente');

      const ultimo = dado.quadros.at(-1);
      if (!ultimo) throw new Error('quadro final ausente');

      // Dentro dos limites da arena.
      expect(Math.abs(ultimo.x)).toBeLessThanOrEqual(4.2);
      expect(Math.abs(ultimo.z)).toBeLessThanOrEqual(2.7);
      expect(ultimo.y).toBeGreaterThan(0);
      expect(ultimo.y).toBeLessThan(1.5);

      // Rótulos únicos 1..max e face resultante bate 100% com o alvo.
      expect([...dado.rotulosDasFaces].sort((a, b) => a - b)).toEqual(
        Array.from({ length: max }, (_, i) => i + 1),
      );
      const faceFinal = indiceFaceResultado(tipo, {
        x: ultimo.qx,
        y: ultimo.qy,
        z: ultimo.qz,
        w: ultimo.qw,
      });
      expect(faceFinal).toBe(dado.indiceFaceCaida);
      expect(dado.rotulosDasFaces[faceFinal]).toBe(valor);
    }
  });

  it('d4 exibe o valor sorteado no vértice superior de todas as 3 faces visíveis', () => {
    const sim = simularRolagem3d([{ tipo: 'd4', valor: 3, papel: 'bonus' }], { semente: 42 });
    const dado = sim.dados[0];
    if (!dado) throw new Error('dado ausente');
    const opostos = obterDefinicaoDado('d4').opostosD4 ?? [];
    const verticeTopo = opostos[dado.indiceFaceCaida];
    if (verticeTopo === undefined) throw new Error('vértice oposto ausente');

    const faces = obterDefinicaoDado('d4').faces;
    for (let f = 0; f < 4; f++) {
      if (f === dado.indiceFaceCaida) continue;
      const posNoTri = faces[f]?.indexOf(verticeTopo) ?? -1;
      expect(posNoTri).toBeGreaterThanOrEqual(0);
      const cantos = cantosDaFaceD4(dado.rotulosDasFaces, f);
      expect(cantos[posNoTri]).toBe(3);
    }
  });
});
