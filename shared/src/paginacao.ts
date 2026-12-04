// Páginas numeradas: as listas que crescem com o jogo (histórico de testes, registro da mesa,
// linha do tempo e diário) mostram uma página por vez, em vez de tudo de uma vez.
import { z } from 'zod';

/** Onde a lista está: a página atual (de 1 a `paginas`), quantas são e quantos itens no total. */
export interface Pagina {
  pagina: number;
  paginas: number;
  total: number;
  porPagina: number;
}

/** O `?pagina=` da URL: número inteiro a partir de 1. Sem ele, ou inválido, é a primeira. */
export const esquemaPaginaPedida = z.object({
  pagina: z.coerce.number().int().min(1).catch(1),
});

/** Monta a página: com página pedida além da última, fica na última (a lista pode ter encolhido). */
export function calcularPagina(total: number, pedida: number, porPagina: number): Pagina {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  const pagina = Math.min(Math.max(1, Math.floor(pedida)), paginas);
  return { pagina, paginas, total, porPagina };
}

/** Onde a página começa na lista (o OFFSET da consulta). */
export const inicioDaPagina = ({ pagina, porPagina }: Pagina) => (pagina - 1) * porPagina;

/** Uma página de uma lista que já está na memória. */
export function fatiar<T>(
  lista: readonly T[],
  pedida: number,
  porPagina: number,
): { itens: T[]; pagina: Pagina } {
  const pagina = calcularPagina(lista.length, pedida, porPagina);
  const inicio = inicioDaPagina(pagina);
  return { itens: lista.slice(inicio, inicio + porPagina), pagina };
}

/**
 * Os números que a barra mostra: a primeira, a última e as vizinhas da atual, com "…" nos saltos.
 * Ex.: atual 6 de 12 → 1 … 5 6 7 … 12.
 */
export function numerosDaPaginacao(atual: number, paginas: number): (number | '…')[] {
  const mostrar = new Set([1, paginas, atual - 1, atual, atual + 1]);
  const numeros = [...mostrar].filter((n) => n >= 1 && n <= paginas).sort((a, b) => a - b);
  const saida: (number | '…')[] = [];
  for (const n of numeros) {
    const anterior = saida.at(-1);
    if (typeof anterior === 'number' && n - anterior === 2) saida.push(anterior + 1);
    else if (typeof anterior === 'number' && n - anterior > 2) saida.push('…');
    saida.push(n);
  }
  return saida;
}
