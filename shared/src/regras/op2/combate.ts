// Regras de combate de Ordem 2 · Livro de Regras da Mesa v1.2 (Cap. 4, pp. 28–30):
// reação Bloquear com escudo e ordem oficial do cálculo de dano.

/** Redução passiva de um escudo quando o alvo não usa a reação Bloquear. */
export const REDUCAO_ESCUDO_PASSIVA = 1;
/** Redução de dano do escudo ao usar a reação Bloquear (soma com outra proteção). */
export const REDUCAO_ESCUDO_BLOQUEAR = 3;
/** DT padrão do ataque corpo a corpo contra quem escolhe Bloquear (o defensor não rola). */
export const DT_ATAQUE_BLOQUEADO = 7;

export interface CalculoDeDano {
  /** RA do ataque (ou RB desarmado). */
  base: number;
  bonusArma?: number;
  bonusDano?: number;
  /** Algo corta o dano à metade (ex.: arma Dispersa além do alcance curto). */
  metade?: boolean;
  protecao?: number;
  /** Alvo fraco ao elemento do ataque: dobra após a proteção. */
  fracoAoElemento?: boolean;
}

/**
 * Ordem oficial do cálculo de dano (v1.2, Cap. 4, "Ordem do cálculo"):
 * 1. Some RA (ou RB), bônus da arma e bônus de dano.
 * 2. Se algo corta à metade, divida (arredondando para baixo).
 * 3. Subtraia a proteção (nunca fica abaixo de 0).
 * 4. Se o alvo é fraco ao elemento, dobre.
 */
export function calcularDano({
  base,
  bonusArma = 0,
  bonusDano = 0,
  metade = false,
  protecao = 0,
  fracoAoElemento = false,
}: CalculoDeDano): number {
  let total = base + bonusArma + bonusDano;
  if (metade) total = Math.floor(total / 2);
  total = Math.max(0, total - Math.max(0, protecao));
  if (fracoAoElemento) total *= 2;
  return Math.floor(total);
}
