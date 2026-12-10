// Quando a janela de reação abre: a barra do combate (que a mostra) e o cartão do ataque (que tem
// os botões "Reagir" e "Reagir no lugar") dividem este estado.
import { useState } from 'react';

export interface ReacaoAoAtaque {
  /** O ataque cuja janela foi fechada com "Depois": fica fechada até alguém pedir de novo. */
  adiada: string | null;
  /** O ataque em que o mestre pediu para reagir no lugar do jogador. */
  noLugar: string | null;
  adiar: (ataqueId: string) => void;
  /** Reabre a janela (e, para o mestre, reage no lugar do jogador). */
  abrir: (ataqueId: string) => void;
}

export function useReacaoAoAtaque(): ReacaoAoAtaque {
  const [adiada, setAdiada] = useState<string | null>(null);
  const [noLugar, setNoLugar] = useState<string | null>(null);
  return {
    adiada,
    noLugar,
    adiar: setAdiada,
    abrir: (ataqueId) => {
      setAdiada(null);
      setNoLugar(ataqueId);
    },
  };
}
