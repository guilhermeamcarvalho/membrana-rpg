// A busca da paleta de comandos (Ctrl+K, issue 245): sem acento e sem caixa, cada palavra digitada
// precisa aparecer no título, na seção ou nas palavras extras do item. A ordem da lista se mantém,
// mas quem começa com o que foi digitado sobe.
import type { NomeDoIcone } from '../ui/index.ts';

export interface ItemDaPaleta {
  id: string;
  titulo: string;
  /** A seção do item na lista: Ferramentas, Ações, Cenas, Na cena… */
  secao: string;
  /** Texto à direita, como a tecla da ferramenta. */
  dica?: string;
  icone?: NomeDoIcone;
  /** Outros nomes que também acham o item (como "npc" num token). */
  palavras?: string;
  executar: () => void;
}

export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

export function filtrarPaleta(
  itens: readonly ItemDaPaleta[],
  busca: string,
  limite = 60,
): ItemDaPaleta[] {
  const termos = normalizar(busca).split(/\s+/).filter(Boolean);
  if (termos.length === 0) return itens.slice(0, limite);
  const achados = itens.filter((item) => {
    const alvo = normalizar(`${item.titulo} ${item.secao} ${item.palavras ?? ''}`);
    return termos.every((t) => alvo.includes(t));
  });
  const primeiro = termos[0] ?? '';
  const comeca = (item: ItemDaPaleta) => normalizar(item.titulo).startsWith(primeiro);
  return [...achados.filter(comeca), ...achados.filter((i) => !comeca(i))].slice(0, limite);
}
