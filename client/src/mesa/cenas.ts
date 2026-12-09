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
