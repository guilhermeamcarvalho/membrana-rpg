// A mesa no celular (4.15): a mesma página, com outra casca. Abaixo de 720 px (o mesmo corte do
// app.css), entram a barra de baixo e a gaveta; acima, os painéis do computador.
import { useEffect, useState, useSyncExternalStore } from 'react';

export const CONSULTA_DO_CELULAR = '(width <= 720px)';

function consulta(): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return null;
  return window.matchMedia(CONSULTA_DO_CELULAR);
}

function assinar(avisar: () => void) {
  const lista = consulta();
  lista?.addEventListener('change', avisar);
  return () => lista?.removeEventListener('change', avisar);
}

/** A tela é de celular? Sem `matchMedia` (testes, navegador antigo), conta como computador. */
export function useCelular(): boolean {
  return useSyncExternalStore(
    assinar,
    () => consulta()?.matches ?? false,
    () => false,
  );
}

/**
 * A altura que sobra acima do teclado (iOS): no Safari, abrir o teclado não encolhe a página, então
 * a mesa mede a área visível e cabe nela, com o campo do chat logo acima do teclado. No Android, o
 * `interactive-widget=resizes-content` do index.html já faz isso, e a altura medida é a mesma.
 */
export function useAlturaVisivel(ativa: boolean): number | null {
  const [altura, setAltura] = useState<number | null>(null);
  useEffect(() => {
    const vv = typeof window === 'undefined' ? undefined : window.visualViewport;
    if (!ativa || !vv) return;
    const medir = () => {
      setAltura(Math.round(vv.height));
      // O Safari rola a página para mostrar o campo; a mesa já está no lugar certo.
      if (window.scrollY !== 0) window.scrollTo(0, 0);
    };
    medir();
    vv.addEventListener('resize', medir);
    return () => {
      vv.removeEventListener('resize', medir);
    };
  }, [ativa]);
  return ativa ? altura : null;
}
