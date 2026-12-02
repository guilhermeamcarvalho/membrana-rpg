// A gaveta que sobe de baixo no celular (4.15): o conteúdo da aba (Ficha, Teste, Pistas, Chat...)
// por cima do mapa, deixando uma faixa dele à vista. Não é modal: a barra de baixo continua
// clicável, e tocar na alça (ou em Mapa) recolhe a gaveta.
import type { ReactNode } from 'react';

export function Gaveta({
  titulo,
  aoRecolher,
  children,
}: {
  titulo: string;
  aoRecolher: () => void;
  children: ReactNode;
}) {
  return (
    <section className="mesa-gaveta" aria-label={titulo}>
      <button
        type="button"
        className="mesa-gaveta-alca"
        aria-label={`Recolher ${titulo.toLowerCase()} e voltar ao mapa`}
        onClick={aoRecolher}
      >
        <i aria-hidden="true" />
      </button>
      <div className="mesa-gaveta-corpo">{children}</div>
    </section>
  );
}
