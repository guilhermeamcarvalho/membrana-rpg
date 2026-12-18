import { describe, expect, it } from 'vitest';
import { acharConjuntoDeMapas, CONJUNTOS_DE_MAPAS } from './conjuntos.ts';
import { MAPAS_PRONTOS } from './prontos.ts';

describe('conjuntos prontos de mapas (#232)', () => {
  const idsProntos = new Set<string>(MAPAS_PRONTOS.map((m) => m.id));

  it('tem pelo menos 3 presets com ids únicos e prefixo conjunto:', () => {
    expect(CONJUNTOS_DE_MAPAS.length).toBeGreaterThanOrEqual(3);
    const ids = CONJUNTOS_DE_MAPAS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of CONJUNTOS_DE_MAPAS) {
      expect(c.id.startsWith('conjunto:')).toBe(true);
      expect(acharConjuntoDeMapas(c.id)).toBe(c);
    }
    expect(acharConjuntoDeMapas('conjunto:inexistente')).toBeUndefined();
  });

  it('referencia apenas mapas prontos existentes, sem ciclos e com coordenadas válidas', () => {
    for (const c of CONJUNTOS_DE_MAPAS) {
      const chaves = new Set(c.cenas.map((x) => x.chave));
      expect(chaves.size).toBe(c.cenas.length);
      const porChave = new Map(c.cenas.map((x) => [x.chave, x]));

      for (const cena of c.cenas) {
        expect(idsProntos.has(cena.mapaId)).toBe(true);
        if (cena.pai !== undefined) {
          expect(chaves.has(cena.pai)).toBe(true);
          expect(cena.pai).not.toBe(cena.chave);
          // Sem ciclos na hierarquia do conjunto.
          const vistos = new Set<string>([cena.chave]);
          let atual = porChave.get(cena.pai);
          while (atual) {
            expect(vistos.has(atual.chave)).toBe(false);
            vistos.add(atual.chave);
            atual = atual.pai ? porChave.get(atual.pai) : undefined;
          }
        }
      }

      for (const p of c.passagens) {
        expect(chaves.has(p.de)).toBe(true);
        expect(chaves.has(p.para)).toBe(true);
        expect(p.de).not.toBe(p.para);
        for (const pos of [p.posDe, p.posPara]) {
          if (!pos) continue;
          expect(pos.fx).toBeGreaterThan(0);
          expect(pos.fx).toBeLessThan(1);
          expect(pos.fy).toBeGreaterThan(0);
          expect(pos.fy).toBeLessThan(1);
        }
      }
    }
  });
});
