// Geometrias e mapeamento de faces para os 6 dados poliedros (d4..d20).
// Cada dado tem uma definição geométrica única (vértices + faces poligonais CCW externas)
// usada tanto no Three.js quanto no cannon-es, garantindo alinhamento exato entre física,
// leitura da face final e numeração impressa.
import * as CANNON from 'cannon-es';
import * as THREE from 'three';
import type { TipoDado3d } from './tipos.ts';

export type Vec3 = readonly [number, number, number];

export interface DefinicaoDado3d {
  tipo: TipoDado3d;
  facesCount: number;
  vertices: readonly Vec3[];
  /** Índices de vértices por face, ordenados CCW vistos de fora. */
  faces: readonly (readonly number[])[];
  /** Normal unitária apontando para fora de cada face. */
  normais: readonly Vec3[];
  /** Para o d4: índice do vértice oposto a cada face (o vértice que fica no topo). */
  opostosD4?: readonly number[];
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function scale(a: Vec3, s: number): Vec3 {
  return [a[0] * s, a[1] * s, a[2] * s];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function norm(a: Vec3): Vec3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

function centroDaFace(vertices: readonly Vec3[], face: readonly number[]): Vec3 {
  let sx = 0;
  let sy = 0;
  let sz = 0;
  for (const idx of face) {
    const v = vertices[idx];
    if (!v) continue;
    sx += v[0];
    sy += v[1];
    sz += v[2];
  }
  const n = face.length || 1;
  return [sx / n, sy / n, sz / n];
}

function normalDaFace(vertices: readonly Vec3[], face: readonly number[]): Vec3 {
  const v0 = vertices[face[0] ?? 0] ?? [0, 0, 0];
  const v1 = vertices[face[1] ?? 1] ?? [0, 0, 0];
  const v2 = vertices[face[2] ?? 2] ?? [0, 0, 0];
  return norm(cross(sub(v1, v0), sub(v2, v0)));
}

/** Garante orientação CCW olhando de fora (normal · centroide > 0). */
function garantirEnrolamentoExterno(
  vertices: readonly Vec3[],
  facesBrutas: readonly (readonly number[])[],
): { faces: number[][]; normais: Vec3[] } {
  const faces: number[][] = [];
  const normais: Vec3[] = [];
  for (const f of facesBrutas) {
    const c = centroDaFace(vertices, f);
    const n = normalDaFace(vertices, f);
    if (dot(n, c) >= 0) {
      faces.push([...f]);
      normais.push(n);
    } else {
      const inv = [...f].reverse();
      faces.push(inv);
      normais.push(normalDaFace(vertices, inv));
    }
  }
  return { faces, normais };
}

function construirD4(): DefinicaoDado3d {
  const r = 0.72;
  const bruto: Vec3[] = [
    [1, 1, 1],
    [1, -1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
  ];
  const vertices = bruto.map((v) => scale(norm(v), r));
  const { faces, normais } = garantirEnrolamentoExterno(vertices, [
    [1, 2, 3],
    [0, 3, 2],
    [0, 1, 3],
    [0, 2, 1],
  ]);
  const opostosD4 = faces.map((f) => {
    for (let v = 0; v < 4; v++) {
      if (!f.includes(v)) return v;
    }
    return 0;
  });
  return { tipo: 'd4', facesCount: 4, vertices, faces, normais, opostosD4 };
}

function construirD6(): DefinicaoDado3d {
  const h = 0.46;
  const vertices: Vec3[] = [
    [-h, -h, -h],
    [h, -h, -h],
    [h, h, -h],
    [-h, h, -h],
    [-h, -h, h],
    [h, -h, h],
    [h, h, h],
    [-h, h, h],
  ];
  const { faces, normais } = garantirEnrolamentoExterno(vertices, [
    [4, 5, 6, 7], // +Z
    [1, 0, 3, 2], // -Z
    [3, 2, 6, 7], // +Y
    [0, 1, 5, 4], // -Y
    [5, 1, 2, 6], // +X
    [0, 4, 7, 3], // -X
  ]);
  return { tipo: 'd6', facesCount: 6, vertices, faces, normais };
}

function construirD8(): DefinicaoDado3d {
  const r = 0.66;
  const vertices: Vec3[] = [
    [r, 0, 0],
    [-r, 0, 0],
    [0, r, 0],
    [0, -r, 0],
    [0, 0, r],
    [0, 0, -r],
  ];
  const { faces, normais } = garantirEnrolamentoExterno(vertices, [
    [2, 4, 0],
    [2, 0, 5],
    [2, 5, 1],
    [2, 1, 4],
    [3, 0, 4],
    [3, 5, 0],
    [3, 1, 5],
    [3, 4, 1],
  ]);
  return { tipo: 'd8', facesCount: 8, vertices, faces, normais };
}

function construirD10(): DefinicaoDado3d {
  // Trapezoedro pentagonal estritamente planar:
  // d = H * (1 - cos(pi/5)) / (1 + cos(pi/5)) garante que [P, V_{2j-1}, V_{2j}, V_{2j+1}] é coplanar.
  const R = 0.62;
  const H = 0.68;
  const cos36 = Math.cos(Math.PI / 5);
  const d = (H * (1 - cos36)) / (1 + cos36);
  const vertices: Vec3[] = [
    [0, H, 0], // 0: polo superior
    [0, -H, 0], // 1: polo inferior
  ];
  for (let k = 0; k < 10; k++) {
    const a = (k * Math.PI) / 5;
    vertices.push([R * Math.cos(a), k % 2 === 0 ? -d : d, R * Math.sin(a)]);
  }
  const anel = (k: number) => 2 + (((k % 10) + 10) % 10);
  const brutas: number[][] = [];
  for (let j = 0; j < 5; j++) {
    // 5 pipas superiores: centro baixo em 2*j
    brutas.push([0, anel(2 * j - 1), anel(2 * j), anel(2 * j + 1)]);
    // 5 pipas inferiores: centro alto em 2*j + 1
    brutas.push([1, anel(2 * j), anel(2 * j + 1), anel(2 * j + 2)]);
  }
  const { faces, normais } = garantirEnrolamentoExterno(vertices, brutas);
  return { tipo: 'd10', facesCount: 10, vertices, faces, normais };
}

function icosaedroBase(): { vertices: Vec3[]; faces: number[][] } {
  const t = (1 + Math.sqrt(5)) / 2;
  const brutos: Vec3[] = [
    [-1, t, 0],
    [1, t, 0],
    [-1, -t, 0],
    [1, -t, 0],
    [0, -1, t],
    [0, 1, t],
    [0, -1, -t],
    [0, 1, -t],
    [t, 0, -1],
    [t, 0, 1],
    [-t, 0, -1],
    [-t, 0, 1],
  ];
  const vertices = brutos.map(norm);
  const faces = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ];
  return { vertices, faces };
}

function construirD12(): DefinicaoDado3d {
  // Dual exato do icosaedro regular: cada vértice do icosaedro vira uma face pentagonal planar.
  const r = 0.62;
  const ico = icosaedroBase();
  const vertices = ico.faces.map((f) => scale(norm(centroDaFace(ico.vertices, f)), r));
  const brutas: number[][] = [];
  for (let vIdx = 0; vIdx < ico.vertices.length; vIdx++) {
    const eixo = ico.vertices[vIdx] ?? [0, 1, 0];
    const ref: Vec3 = Math.abs(eixo[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const tangX = norm(cross(ref, eixo));
    const tangY = norm(cross(eixo, tangX));
    const adjacentes: number[] = [];
    for (let fIdx = 0; fIdx < ico.faces.length; fIdx++) {
      if (ico.faces[fIdx]?.includes(vIdx)) adjacentes.push(fIdx);
    }
    adjacentes.sort((a, b) => {
      const ca = vertices[a] ?? [0, 0, 0];
      const cb = vertices[b] ?? [0, 0, 0];
      return (
        Math.atan2(dot(ca, tangY), dot(ca, tangX)) - Math.atan2(dot(cb, tangY), dot(cb, tangX))
      );
    });
    brutas.push(adjacentes);
  }
  const { faces, normais } = garantirEnrolamentoExterno(vertices, brutas);
  return { tipo: 'd12', facesCount: 12, vertices, faces, normais };
}

function construirD20(): DefinicaoDado3d {
  const r = 0.65;
  const ico = icosaedroBase();
  const vertices = ico.vertices.map((v) => scale(v, r));
  const { faces, normais } = garantirEnrolamentoExterno(vertices, ico.faces);
  return { tipo: 'd20', facesCount: 20, vertices, faces, normais };
}

const DEFINICOES: Record<TipoDado3d, DefinicaoDado3d> = {
  d4: construirD4(),
  d6: construirD6(),
  d8: construirD8(),
  d10: construirD10(),
  d12: construirD12(),
  d20: construirD20(),
};

export function obterDefinicaoDado(tipo: TipoDado3d): DefinicaoDado3d {
  return DEFINICOES[tipo];
}

/** Constrói a forma física do cannon-es a partir da mesma definição poligonal. */
export function criarFormaCannon(tipo: TipoDado3d): CANNON.ConvexPolyhedron {
  const def = DEFINICOES[tipo];
  return new CANNON.ConvexPolyhedron({
    vertices: def.vertices.map((v) => new CANNON.Vec3(v[0], v[1], v[2])),
    faces: def.faces.map((f) => [...f]),
  });
}

/** Constrói BufferGeometry com 1 grupo de material por face e UVs alinhadas por face. */
export function criarGeometriaThree(tipo: TipoDado3d): THREE.BufferGeometry {
  const def = DEFINICOES[tipo];
  const posicoes: number[] = [];
  const normaisOut: number[] = [];
  const uvs: number[] = [];
  const geo = new THREE.BufferGeometry();

  // UVs fixas para os 3 cantos do triângulo no d4, compatíveis com a textura de 3 números.
  const UV_CANTOS_D4: readonly [number, number][] = [
    [0.5, 0.88],
    [0.14, 0.24],
    [0.86, 0.24],
  ];

  let inicio = 0;
  for (let fIdx = 0; fIdx < def.faces.length; fIdx++) {
    const face = def.faces[fIdx] ?? [];
    const n = def.normais[fIdx] ?? [0, 1, 0];
    const centro = centroDaFace(def.vertices, face);

    // Base ortonormal local (uEixo, vEixo) no plano da face para projetar UVs centradas.
    let vEixoRef: Vec3;
    if (tipo === 'd10') {
      // No d10 o polo está sempre no índice 0 da face: vEixo aponta para o polo.
      const polo = def.vertices[face[0] ?? 0] ?? [0, 1, 0];
      vEixoRef = norm(sub(polo, centro));
    } else {
      const ref: Vec3 = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [0, 0, -1];
      vEixoRef = norm(sub(ref, scale(n, dot(ref, n))));
    }
    const uEixo = norm(cross(vEixoRef, n));
    const vEixo = norm(cross(n, uEixo));

    let raioMax = 0.001;
    for (const vIdx of face) {
      const v = def.vertices[vIdx] ?? [0, 0, 0];
      const rel = sub(v, centro);
      raioMax = Math.max(raioMax, Math.abs(dot(rel, uEixo)), Math.abs(dot(rel, vEixo)));
    }
    const escalaUv = tipo === 'd6' ? 0.45 / raioMax : 0.41 / raioMax;

    const uvDoVertice = (vIdx: number, posNaFace: number): [number, number] => {
      if (tipo === 'd4') {
        return UV_CANTOS_D4[posNaFace] ?? [0.5, 0.5];
      }
      const v = def.vertices[vIdx] ?? [0, 0, 0];
      const rel = sub(v, centro);
      return [0.5 + dot(rel, uEixo) * escalaUv, 0.5 + dot(rel, vEixo) * escalaUv];
    };

    const qtdTriangulos = face.length - 2;
    for (let t = 0; t < qtdTriangulos; t++) {
      const triIndices = [0, t + 1, t + 2];
      for (const posNaFace of triIndices) {
        const vIdx = face[posNaFace] ?? 0;
        const v = def.vertices[vIdx] ?? [0, 0, 0];
        const [u, vv] = uvDoVertice(vIdx, posNaFace);
        posicoes.push(v[0], v[1], v[2]);
        normaisOut.push(n[0], n[1], n[2]);
        uvs.push(u, vv);
      }
    }

    const verticesDoGrupo = qtdTriangulos * 3;
    geo.addGroup(inicio, verticesDoGrupo, fIdx);
    inicio += verticesDoGrupo;
  }

  geo.setAttribute('position', new THREE.Float32BufferAttribute(posicoes, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normaisOut, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

/** Rotaciona um vetor pelo quaternion (qx, qy, qz, qw) e retorna só a componente Y. */
function yRotacionado(v: Vec3, q: { x: number; y: number; z: number; w: number }): number {
  const vx = v[0];
  const vy = v[1];
  const vz = v[2];
  const tx = 2 * (q.y * vz - q.z * vy);
  const ty = 2 * (q.z * vx - q.x * vz);
  const tz = 2 * (q.x * vy - q.y * vx);
  return vy + q.w * ty + (q.z * tx - q.x * tz);
}

/**
 * Índice da face vencedora para o quaternion final:
 * - No `d4`: a face encostada no chão (menor Y), cujo vértice oposto aponta para cima.
 * - Nos demais (`d6`..`d20`): a face voltada para cima (maior Y).
 */
export function indiceFaceResultado(
  tipo: TipoDado3d,
  q: { x: number; y: number; z: number; w: number },
): number {
  const { normais } = DEFINICOES[tipo];
  let melhorIdx = 0;
  let melhorY = tipo === 'd4' ? Infinity : -Infinity;
  for (let i = 0; i < normais.length; i++) {
    const n = normais[i];
    if (!n) continue;
    const y = yRotacionado(n, q);
    if (tipo === 'd4' ? y < melhorY : y > melhorY) {
      melhorY = y;
      melhorIdx = i;
    }
  }
  return melhorIdx;
}

/**
 * Monta um arranjo único de `1..facesCount` para as faces de modo que `rotulos[indiceCaido] === valorAlvo`.
 * Para o `d4`, `rotulos[i]` representa o valor no vértice oposto à face `i`.
 */
export function montarRotulosDasFaces(
  tipo: TipoDado3d,
  indiceCaido: number,
  valorAlvo: number,
): number[] {
  const { facesCount } = DEFINICOES[tipo];
  const rotulos = Array.from({ length: facesCount }, (_, i) => i + 1);
  const alvoSeguro = Math.max(1, Math.min(facesCount, Math.round(valorAlvo)));
  const ondeEstava = rotulos.indexOf(alvoSeguro);
  if (ondeEstava !== -1 && indiceCaido >= 0 && indiceCaido < facesCount) {
    const anterior = rotulos[indiceCaido] ?? alvoSeguro;
    rotulos[indiceCaido] = alvoSeguro;
    rotulos[ondeEstava] = anterior;
  }
  return rotulos;
}

/**
 * Para o `d4`: dada a lista `rotulosPorFaceOposta` (onde índice `i` é o valor quando a face `i`
 * cai no chão), devolve os 3 números `[canto0, canto1, canto2]` a desenhar na face `fIdx`.
 */
export function cantosDaFaceD4(
  rotulosPorFaceOposta: readonly number[],
  fIdx: number,
): [number, number, number] {
  const def = DEFINICOES.d4;
  const opostos = def.opostosD4 ?? [];
  const face = def.faces[fIdx] ?? [0, 1, 2];
  const valorDoVertice = (vIdx: number): number => {
    const faceOposta = opostos.indexOf(vIdx);
    return rotulosPorFaceOposta[faceOposta] ?? vIdx + 1;
  };
  return [valorDoVertice(face[0] ?? 0), valorDoVertice(face[1] ?? 1), valorDoVertice(face[2] ?? 2)];
}

export { add };
