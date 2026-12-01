// Os dados do mestre: virtuais (o app rola) ou físicos (ele rola na mão e informa), escolhidos por
// ele e valendo em qualquer ficha ou ameaça que ele testar. O modo gravado em cada ficha é do
// jogador e não muda o do mestre. É uma preferência da pessoa, guardada só neste navegador, e todas
// as telas abertas (painel de dados, aba lateral) leem a mesma escolha.
import { useSyncExternalStore } from 'react';
import type { ModoDeDados } from '../ui/index.ts';

const CHAVE = 'membrana:dados-do-mestre';
const ouvintes = new Set<() => void>();
/** Sem armazenamento (aba anônima), a escolha fica só aqui, até fechar a página. */
let semArmazenamento: ModoDeDados = 'virtual';

function lerModo(): ModoDeDados {
  try {
    return localStorage.getItem(CHAVE) === 'fisico' ? 'fisico' : 'virtual';
  } catch {
    return semArmazenamento;
  }
}

function trocar(novo: ModoDeDados) {
  semArmazenamento = novo;
  try {
    localStorage.setItem(CHAVE, novo);
  } catch {
    // Fica em `semArmazenamento`.
  }
  for (const ouvir of ouvintes) ouvir();
}

function assinar(ouvir: () => void) {
  ouvintes.add(ouvir);
  return () => {
    ouvintes.delete(ouvir);
  };
}

/** O modo dos dados do mestre e o jeito de trocá-lo (já guardando a escolha). */
export function useDadosDoMestre(): [ModoDeDados, (modo: ModoDeDados) => void] {
  const modo = useSyncExternalStore(assinar, lerModo);
  return [modo, trocar];
}
