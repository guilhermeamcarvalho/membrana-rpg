// O número do ponto de interesse fora do mapa (cartão, editor, Guia), com a mesma cara do marcador
// no mapa: losango de vidro escuro com o número reto. Dourado a investigar, esmeralda descoberto
// (com o ✓, para não depender da cor) e tracejado quando está escondido dos jogadores. Sem número,
// mostra o "?": é como o jogador vê o ponto (o número é a referência do mestre).
import { cx } from '../ui/index.ts';
import './selo-do-poi.css';

export function SeloDoPoi({
  numero,
  descoberto,
  oculto = false,
  tamanho = 'sm',
}: {
  numero: number | null;
  descoberto: boolean;
  oculto?: boolean;
  tamanho?: 'sm' | 'md';
}) {
  return (
    <span
      className={cx('selo-poi', tamanho, descoberto && 'descoberto', oculto && 'oculto')}
      aria-hidden="true"
    >
      <span className="selo-poi-numero">{numero ?? '?'}</span>
      {descoberto && <span className="selo-poi-ok">✓</span>}
    </span>
  );
}
