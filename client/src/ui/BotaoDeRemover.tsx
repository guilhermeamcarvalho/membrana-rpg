// O botão de tirar um item de uma lista: um círculo com o "−" vermelho, fora do card, à direita.
// Entra girando, enche de vermelho ao passar o mouse e pulsa enquanto apaga (ui.css).
import { cx } from './cx.ts';

export interface BotaoDeRemoverProps {
  /** O que o leitor de tela diz, como "Apagar Porão". */
  rotulo: string;
  /** A dica ao passar o mouse. */
  dica?: string;
  /** Enquanto apaga: pulsa e ignora cliques. */
  carregando?: boolean;
  onClick: () => void;
  className?: string;
}

export function BotaoDeRemover({
  rotulo,
  dica,
  carregando = false,
  onClick,
  className,
}: BotaoDeRemoverProps) {
  return (
    <button
      type="button"
      className={cx('btn-remover', carregando && 'carregando', className)}
      aria-label={rotulo}
      title={dica ?? rotulo}
      aria-busy={carregando || undefined}
      disabled={carregando}
      onClick={onClick}
    >
      <span className="btn-remover-traco" aria-hidden="true" />
    </button>
  );
}

/** O lugar do botão quando o item não pode sair: mantém os cards alinhados. */
export function EspacoDoRemover() {
  return <span className="btn-remover-espaco" aria-hidden="true" />;
}
