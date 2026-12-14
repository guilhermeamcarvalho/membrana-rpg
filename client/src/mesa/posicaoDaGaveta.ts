// Onde a gaveta arrastável (o mini-Escudo) fica sobre o mapa: a distância do canto de cima e da
// esquerda do palco, sempre dentro dele. É uma preferência da pessoa, guardada só neste navegador:
// fechada e aberta de novo, a gaveta volta ao último lugar.

export interface Posicao {
  x: number;
  y: number;
}

export interface Tamanho {
  largura: number;
  altura: number;
}

/** A chave do mini-Escudo no armazenamento do navegador. */
export const CHAVE_POSICAO_DO_ESCUDO = 'membrana:mini-escudo-posicao';

/**
 * Põe a gaveta dentro do palco. Sem o tamanho do palco (ainda não medido), só não a deixa negativa;
 * maior que o palco, ela encosta no canto de cima e da esquerda (o cabeçalho, a alça, fica à vista).
 */
export function limitarPosicao(posicao: Posicao, gaveta: Tamanho, palco: Tamanho): Posicao {
  // Sem a medida do palco, não há o máximo; com a gaveta maior que ele, o máximo é negativo e ela
  // encosta no zero.
  const limite = (valor: number, noPalco: number, naGaveta: number) =>
    Math.max(0, noPalco > 0 ? Math.min(valor, noPalco - naGaveta) : valor);
  return {
    x: limite(posicao.x, palco.largura, gaveta.largura),
    y: limite(posicao.y, palco.altura, gaveta.altura),
  };
}

const ehPosicao = (v: unknown): v is Posicao =>
  typeof v === 'object' &&
  v !== null &&
  Number.isFinite((v as Partial<Posicao>).x) &&
  Number.isFinite((v as Partial<Posicao>).y);

/** O último lugar guardado, ou nulo (nunca movida, apagada ou sem armazenamento). */
export function lerPosicao(chave: string): Posicao | null {
  try {
    const texto = localStorage.getItem(chave);
    const valor: unknown = texto === null ? null : JSON.parse(texto);
    return ehPosicao(valor) ? { x: valor.x, y: valor.y } : null;
  } catch {
    return null;
  }
}

export function gravarPosicao(chave: string, posicao: Posicao) {
  try {
    localStorage.setItem(chave, JSON.stringify(posicao));
  } catch {
    // Sem armazenamento (aba anônima): a gaveta só não lembra o lugar.
  }
}

export function esquecerPosicao(chave: string) {
  try {
    localStorage.removeItem(chave);
  } catch {
    // Idem.
  }
}
