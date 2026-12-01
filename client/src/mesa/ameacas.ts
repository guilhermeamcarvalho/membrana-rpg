// As ameaças e NPCs anotados no Escudo do mestre. Ficam nas notas do Escudo (`gm_notes`), fora do
// estado da mesa: a mesa as busca em GET /escudo/notas, e de novo quando a janela volta ao foco
// (o mestre costuma editar o Escudo em outra aba). Todas vão para a aba lateral do mestre; só as
// que têm ficha (atributos, perícias, PV) entram no combate e na rolagem.
import { useEffect, useState } from 'react';
import type { BlocoDoEscudo, FichaDeAmeaca, NotasDoEscudo } from '@membrana/shared';
import { pedir } from '../auth/api.ts';

export type AmeacaComFicha = BlocoDoEscudo & { ficha: FichaDeAmeaca };

export const temFicha = (a: BlocoDoEscudo): a is AmeacaComFicha => a.ficha != null;

/**
 * As ameaças do Escudo deste caso, para o mestre; vazio para quem não é (nem pede ao servidor).
 * Uma falha deixa a lista como estava: a mesa segue sem elas.
 */
export function useAmeacasDoEscudo(campanhaId: string | undefined, mestre: boolean) {
  const [ameacas, setAmeacas] = useState<BlocoDoEscudo[]>([]);

  useEffect(() => {
    if (!campanhaId || !mestre) return;
    let controle = new AbortController();
    const url = `/api/campanhas/${encodeURIComponent(campanhaId)}/escudo/notas`;
    function buscar() {
      controle.abort();
      controle = new AbortController();
      pedir<{ notas: NotasDoEscudo }>(url, { signal: controle.signal })
        .then((r) => {
          setAmeacas(r.notas.ameacas);
        })
        .catch(() => {
          // Sem rede ou cancelada: fica a última lista.
        });
    }
    buscar();
    window.addEventListener('focus', buscar);
    return () => {
      window.removeEventListener('focus', buscar);
      controle.abort();
    };
  }, [campanhaId, mestre]);

  return ameacas;
}
