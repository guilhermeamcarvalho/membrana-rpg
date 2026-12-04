/**
 * Tira o foco do campo ativo. Os editores que salvam ao sair do campo (onBlur) usam isto antes de
 * fechar o modal: fechar com Esc desmonta o campo sem o blur, e o último texto digitado se perderia.
 */
export function soltarFoco() {
  const ativo = document.activeElement;
  if (ativo instanceof HTMLElement) ativo.blur();
}
