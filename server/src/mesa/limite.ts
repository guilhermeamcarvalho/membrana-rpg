// Limite de comandos por conexão da mesa: um "balde de fichas". Cada comando gasta uma ficha; as
// fichas voltam a `COMANDOS_POR_SEGUNDO` e o balde guarda no máximo `RAJADA_DE_COMANDOS`. O
// arrasto do client manda no máximo 20 por segundo (mesa/interacao.ts no client): passa sempre.
// Contra um membro mandando chat ou ping sem parar, que lotaria a sala e o registro da sessão.

export const RAJADA_DE_COMANDOS = 40;
export const COMANDOS_POR_SEGUNDO = 30;

export interface Balde {
  /** Gasta uma ficha. `false`: passou do limite, o comando é recusado. */
  tirar(): boolean;
}

export function criarBalde(agora: () => number = Date.now): Balde {
  let fichas = RAJADA_DE_COMANDOS;
  let ultimo = agora();
  return {
    tirar() {
      const instante = agora();
      fichas = Math.min(
        RAJADA_DE_COMANDOS,
        fichas + ((instante - ultimo) / 1000) * COMANDOS_POR_SEGUNDO,
      );
      ultimo = instante;
      if (fichas < 1) return false;
      fichas -= 1;
      return true;
    },
  };
}
