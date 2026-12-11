// O que a gaveta sobre a mesa mostra (issue 246): a ficha de um personagem, a ficha rápida de uma
// ameaça do Escudo ou o mini-Escudo do mestre. E o que o duplo clique num token abre.
import type { BlocoDoEscudo, EstadoDoCombate, TokenNaMesa } from '@membrana/shared';

export type Gaveta =
  | { tipo: 'ficha'; personagemId: string }
  | { tipo: 'ameaca'; ameacaId: string }
  | { tipo: 'escudo' };

export interface QuemAbre {
  mestre: boolean;
  meuId: string;
  meuPersonagemId: string | null;
  /** As ameaças do Escudo (vazio para o jogador). */
  ameacas: readonly BlocoDoEscudo[];
  combate: EstadoDoCombate | null;
}

const mesmoNome = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * O duplo clique num token: o jogador abre só a própria ficha; o mestre, a de qualquer personagem
 * e, num NPC, a ameaça do Escudo ligada a ele (no combate, pela ficha que entrou; fora dele, pelo
 * nome, como o "Iniciar combate" faz). Nulo quando não há o que abrir.
 */
export function gavetaDoToken(token: TokenNaMesa, quem: QuemAbre): Gaveta | null {
  if (token.personagemId) {
    const meu = token.donoId === quem.meuId || token.personagemId === quem.meuPersonagemId;
    return quem.mestre || meu ? { tipo: 'ficha', personagemId: token.personagemId } : null;
  }
  if (!quem.mestre) return null;
  const noCombate = quem.combate?.participantes.find((p) => p.tokenId === token.id && p.ameacaId);
  if (noCombate?.ameacaId && quem.ameacas.some((a) => a.id === noCombate.ameacaId)) {
    return { tipo: 'ameaca', ameacaId: noCombate.ameacaId };
  }
  const peloNome = quem.ameacas.find((a) => mesmoNome(a.titulo, token.nome));
  return peloNome ? { tipo: 'ameaca', ameacaId: peloNome.id } : null;
}

/** A mesma gaveta (para as teclas C e E fecharem o que abriram). */
export function mesmaGaveta(a: Gaveta | null, b: Gaveta | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
