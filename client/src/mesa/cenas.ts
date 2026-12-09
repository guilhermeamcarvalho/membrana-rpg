// Cenas do caso em árvore (issue 229): cada cena pode ficar dentro de outra (Hospital › Necrotério).

/** O mínimo de uma cena para montar a árvore. */
export interface NoDeCena {
  id: string;
  nome: string;
  paiId: string | null;
}

/**
 * As cenas na ordem da árvore, cada uma com o nível dela (0 na raiz): pai antes dos filhos, irmãos
 * na ordem em que vieram. Cena cujo pai sumiu da lista vai para a raiz.
 */
export function cenasEmArvore<T extends NoDeCena>(
  cenas: readonly T[],
): { cena: T; nivel: number }[] {
  const ids = new Set(cenas.map((c) => c.id));
  const filhos = new Map<string | null, T[]>();
  for (const cena of cenas) {
    const pai = cena.paiId && ids.has(cena.paiId) ? cena.paiId : null;
    filhos.set(pai, [...(filhos.get(pai) ?? []), cena]);
  }
  const saida: { cena: T; nivel: number }[] = [];
  const vistos = new Set<string>();
  const descer = (pai: string | null, nivel: number) => {
    for (const cena of filhos.get(pai) ?? []) {
      if (vistos.has(cena.id)) continue;
      vistos.add(cena.id);
      saida.push({ cena, nivel });
      descer(cena.id, nivel + 1);
    }
  };
  descer(null, 0);
  // Um ciclo (que o servidor não deixa criar) não some da lista: entra na raiz.
  for (const cena of cenas) {
    if (!vistos.has(cena.id)) {
      vistos.add(cena.id);
      saida.push({ cena, nivel: 0 });
      descer(cena.id, 1);
    }
  }
  return saida;
}

/** "porao-da-radio.jpg" → "porao-da-radio", como o servidor faz quando o nome vem vazio. */
export function nomeDoArquivo(nome: string): string {
  return nome
    .replace(/\.[^.]+$/, '')
    .trim()
    .slice(0, 60);
}

/**
 * O caminho da raiz até a cena (Rua › Hospital › Necrotério), a própria cena por último. Vazio se a
 * cena não está na lista. Um ciclo (que o servidor não deixa criar) para no primeiro repetido.
 */
export function caminhoDaCena<T extends NoDeCena>(cenas: readonly T[], id: string): T[] {
  const porId = new Map(cenas.map((c) => [c.id, c]));
  const caminho: T[] = [];
  const vistos = new Set<string>();
  let atual = porId.get(id);
  while (atual && !vistos.has(atual.id)) {
    vistos.add(atual.id);
    caminho.unshift(atual);
    atual = atual.paiId ? porId.get(atual.paiId) : undefined;
  }
  return caminho;
}

/** As cenas logo dentro desta (só um nível), na ordem da lista. */
export function subcenasDe<T extends NoDeCena>(cenas: readonly T[], id: string): T[] {
  return cenas.filter((c) => c.paiId === id && c.id !== id);
}

/** Os ids de todas as cenas dentro desta, em qualquer nível: não servem de pai para ela. */
export function descendentesDe(cenas: readonly NoDeCena[], id: string): Set<string> {
  const saida = new Set<string>();
  const fila = [id];
  for (let atual = fila.shift(); atual !== undefined; atual = fila.shift()) {
    for (const c of cenas) {
      if (c.paiId === atual && c.id !== id && !saida.has(c.id)) {
        saida.add(c.id);
        fila.push(c.id);
      }
    }
  }
  return saida;
}

/**
 * A árvore sem o que está dentro das cenas recolhidas (a recolhida aparece; as de dentro, não).
 */
export function semRecolhidas<T extends NoDeCena>(
  arvore: readonly { cena: T; nivel: number }[],
  recolhidas: ReadonlySet<string>,
): { cena: T; nivel: number }[] {
  const saida: { cena: T; nivel: number }[] = [];
  let escondendoAbaixoDe: number | null = null;
  for (const item of arvore) {
    if (escondendoAbaixoDe !== null) {
      if (item.nivel > escondendoAbaixoDe) continue;
      escondendoAbaixoDe = null;
    }
    saida.push(item);
    if (recolhidas.has(item.cena.id)) escondendoAbaixoDe = item.nivel;
  }
  return saida;
}
