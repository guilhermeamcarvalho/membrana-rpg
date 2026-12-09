// Barra de páginas numeradas: "‹ Anterior · 1 … 5 6 7 … 12 · Próxima ›". Com uma página só, some.
// No celular, os números somem e fica "Página 6 de 12" entre as setas (ui.css). Em painel estreito
// numa tela larga, `compacta` faz o mesmo, com as setas só de ícone.
import { numerosDaPaginacao, type Pagina } from '@membrana/shared';
import { cx } from './cx.ts';
import { Icon } from './Icon.tsx';

export interface PaginacaoProps {
  pagina: Pick<Pagina, 'pagina' | 'paginas'>;
  aoMudar: (pagina: number) => void;
  /** O que está sendo paginado, para o leitor de tela: "Páginas do histórico". */
  rotulo?: string;
  /** Enquanto a página nova carrega, os botões ficam desligados. */
  carregando?: boolean;
  className?: string;
  /** Só setas e "6 de 12", para colunas estreitas (painéis da mesa) em qualquer tela. */
  compacta?: boolean;
}

export function Paginacao({
  pagina: { pagina, paginas },
  aoMudar,
  rotulo = 'Páginas',
  carregando = false,
  className,
  compacta = false,
}: PaginacaoProps) {
  if (paginas <= 1) return null;
  const ir = (n: number) => () => {
    if (n !== pagina) aoMudar(n);
  };
  return (
    <nav className={cx('paginacao', compacta && 'compacta', className)} aria-label={rotulo}>
      <button
        type="button"
        className="paginacao-seta"
        disabled={carregando || pagina === 1}
        onClick={ir(pagina - 1)}
      >
        <Icon name="back" size="sm" />
        <span>Anterior</span>
      </button>
      <ol className="paginacao-numeros">
        {numerosDaPaginacao(pagina, paginas).map((n, i) =>
          n === '…' ? (
            <li key={`salto-${String(i)}`} className="paginacao-salto" aria-hidden="true">
              …
            </li>
          ) : (
            <li key={n}>
              <button
                type="button"
                className={cx('paginacao-numero', n === pagina && 'on')}
                aria-current={n === pagina ? 'page' : undefined}
                aria-label={`Página ${String(n)}`}
                disabled={carregando}
                onClick={ir(n)}
              >
                {n}
              </button>
            </li>
          ),
        )}
      </ol>
      <span className="paginacao-onde small muted" aria-hidden="true">
        {pagina} de {paginas}
      </span>
      <button
        type="button"
        className="paginacao-seta"
        disabled={carregando || pagina === paginas}
        onClick={ir(pagina + 1)}
      >
        <span>Próxima</span>
        <Icon name="next" size="sm" />
      </button>
    </nav>
  );
}
