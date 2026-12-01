// Itens do mestre (Escudo): o catálogo pronto fica no Escudo, e o mestre cadastra os próprios,
// que valem em todos os casos dele. Entregues a uma ficha, viram um item do inventário
// (`ItemDaFicha`), com nome, espaços e descrição (os dados vinculados vão escritos na descrição).
import { z } from 'zod';
import { ErroDeRegra } from '../regras/dados.ts';
import { lerExpressaoDeDados } from '../regras/rolagem-livre.ts';

/** Quantos dados um item pode ter vinculados (teste, dano, cura...). */
export const MAX_DADOS_DO_ITEM = 4;

const PADRAO_DE_RA_RB = /^\s*(RA|RB)\s*(?:([+\-−])\s*(\d{1,2}))?\s*$/i;

const DADO_INVALIDO = 'Use um dado (d8, 2d6+1) ou a rolagem alta ou baixa com bônus (RA+2, RB).';

/**
 * Lê o dado de um item e devolve a forma limpa. Vale uma expressão de dados (`d8`, `2d6+1`) ou,
 * como no dano das armas do livro (Cap. 3, "Armas"), a rolagem alta ou baixa do teste com um
 * bônus (`RA+2`, `RB`). Lança `ErroDeRegra` com a mensagem quando não é nenhum dos dois.
 */
export function lerDadoDoItem(texto: string): string {
  const raRb = PADRAO_DE_RA_RB.exec(texto);
  if (raRb) {
    const [, qual = '', sinal, numero] = raRb;
    const valor = Number(numero ?? 0);
    if (valor === 0) return qual.toUpperCase();
    return `${qual.toUpperCase()}${sinal === '+' ? '+' : '-'}${String(valor)}`;
  }
  try {
    return lerExpressaoDeDados(texto).expressao;
  } catch (erro) {
    if (erro instanceof ErroDeRegra) throw new ErroDeRegra('expressao', DADO_INVALIDO);
    throw erro;
  }
}

export const esquemaDadoDoItem = z
  .object({
    /** Para que serve: Teste, Dano, Cura... */
    rotulo: z
      .string()
      .trim()
      .min(1, { error: 'Diga para que serve o dado (Teste, Dano...).' })
      .max(30),
    expressao: z
      .string()
      .trim()
      .max(20)
      .transform((texto, ctx) => {
        try {
          return lerDadoDoItem(texto);
        } catch {
          ctx.addIssue({ code: 'custom', message: DADO_INVALIDO });
          return z.NEVER;
        }
      }),
  })
  .strict();

export type DadoDoItem = z.output<typeof esquemaDadoDoItem>;

export const esquemaItemDoMestre = z
  .object({
    nome: z.string().trim().min(1, { error: 'Dê um nome ao item.' }).max(80),
    /** Agrupa o item no Escudo (Luz, Armas...); vazio fica em "Outros". */
    categoria: z.string().trim().max(40).default(''),
    espacos: z
      .int({ error: 'Os espaços são um número inteiro.' })
      .min(0, { error: 'Os espaços vão de 0 a 20.' })
      .max(20, { error: 'Os espaços vão de 0 a 20.' })
      .default(1),
    descricao: z.string().trim().max(500).default(''),
    /** Os dados ligados ao item: numa arma, o do teste e o do dano. */
    dados: z
      .array(esquemaDadoDoItem)
      .max(MAX_DADOS_DO_ITEM, {
        error: `No máximo ${String(MAX_DADOS_DO_ITEM)} dados por item.`,
      })
      .default([]),
  })
  .strict();

export type DadosDoItemDoMestre = z.input<typeof esquemaItemDoMestre>;

export interface ItemDoMestre {
  id: string;
  nome: string;
  categoria: string;
  espacos: number;
  descricao: string;
  dados: DadoDoItem[];
  /** ISO. */
  criadoEm: string;
}

/** Os dados do item numa linha: "Teste: d8 · Dano: RA+2". */
export const textoDosDadosDoItem = (dados: readonly DadoDoItem[]) =>
  dados.map((d) => `${d.rotulo}: ${d.expressao}`).join(' · ');
