// A lista oficial do que não existe no celular (4.17). O mestre conduz a sessão pelo celular
// (Controle, Guia, Pistas, Chat), mas editar o mapa fica no computador: desenhar com o dedo numa
// tela pequena erra demais e cobre o que se está desenhando. A mesma lista está em
// docs/produto-e-funcionalidades.md.
import { Banner } from '../../ui/index.ts';

export const SO_NO_COMPUTADOR = ['Névoa', 'salas', 'props', 'mapa'] as const;

export const TEXTO_SO_NO_COMPUTADOR = 'Névoa, salas, props e mapa só se editam no computador.';

/** Faixa fixa abaixo do cabeçalho, só no celular e só para o mestre. */
export function AvisoSoNoComputador() {
  return (
    <div className="mesa-aviso-celular">
      <Banner tone="warn">{TEXTO_SO_NO_COMPUTADOR}</Banner>
    </div>
  );
}
