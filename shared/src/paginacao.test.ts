import { describe, expect, it } from 'vitest';
import {
  calcularPagina,
  esquemaPaginaPedida,
  fatiar,
  inicioDaPagina,
  numerosDaPaginacao,
} from './paginacao.ts';

describe('paginação', () => {
  it('lê o ?pagina= da URL, com 1 quando falta ou é inválido', () => {
    expect(esquemaPaginaPedida.parse({ pagina: '3' }).pagina).toBe(3);
    expect(esquemaPaginaPedida.parse({}).pagina).toBe(1);
    expect(esquemaPaginaPedida.parse({ pagina: '0' }).pagina).toBe(1);
    expect(esquemaPaginaPedida.parse({ pagina: 'abc' }).pagina).toBe(1);
    expect(esquemaPaginaPedida.parse({ pagina: '2.5' }).pagina).toBe(1);
  });

  it('calcula as páginas e fica na última quando passa dela', () => {
    expect(calcularPagina(25, 2, 10)).toEqual({ pagina: 2, paginas: 3, total: 25, porPagina: 10 });
    expect(calcularPagina(25, 9, 10).pagina).toBe(3);
    expect(calcularPagina(0, 4, 10)).toEqual({ pagina: 1, paginas: 1, total: 0, porPagina: 10 });
    expect(calcularPagina(25, -2, 10).pagina).toBe(1);
    expect(inicioDaPagina(calcularPagina(25, 3, 10))).toBe(20);
  });

  it('fatia uma lista na memória', () => {
    const lista = Array.from({ length: 23 }, (_, i) => i + 1);
    expect(fatiar(lista, 1, 10).itens).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(fatiar(lista, 3, 10).itens).toEqual([21, 22, 23]);
    expect(fatiar(lista, 3, 10).pagina.paginas).toBe(3);
  });

  it('mostra a primeira, a última e as vizinhas da atual, com … nos saltos', () => {
    expect(numerosDaPaginacao(1, 1)).toEqual([1]);
    expect(numerosDaPaginacao(2, 4)).toEqual([1, 2, 3, 4]);
    expect(numerosDaPaginacao(6, 12)).toEqual([1, '…', 5, 6, 7, '…', 12]);
    expect(numerosDaPaginacao(1, 12)).toEqual([1, 2, '…', 12]);
    // Um número só no salto aparece em vez de "…".
    expect(numerosDaPaginacao(4, 12)).toEqual([1, 2, 3, 4, 5, '…', 12]);
  });
});
