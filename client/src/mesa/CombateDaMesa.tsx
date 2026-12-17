// O combate da mesa ao alcance dos painéis de teste (issue 237): as condições do personagem tiram passos
// dos testes no combate, e o modal dos dados físicos precisa pedir o dado já descido (o servidor
// confere os valores contra ele). Fora do combate, ou no modo manual, nada pesa.
import { createContext, useContext } from 'react';
import {
  penalidadesNoCombate,
  type EstadoDoCombate,
  type PenalidadeDeCondicao,
  type PericiaOp2,
} from '@membrana/shared';

const Contexto = createContext<EstadoDoCombate | null>(null);

/** A página da mesa põe o combate ativo aqui. */
export const CombateDaMesa = Contexto.Provider;

/** O combate ativo da mesa, ou nulo. */
export const useCombateDaMesa = () => useContext(Contexto);

/**
 * Os passos que as condições e os rituais ativos (Ódio incontrolável) do personagem põem neste
 * teste, como o servidor vai pôr.
 */
export function penalidadesDoTesteNaMesa(
  combate: EstadoDoCombate | null,
  personagemId: string | null | undefined,
  periciaId: PericiaOp2,
): PenalidadeDeCondicao[] {
  if (!combate?.ativo || !personagemId) return [];
  const p = combate.participantes.find((x) => x.personagemId === personagemId);
  return penalidadesNoCombate(combate, p, { periciaId });
}
