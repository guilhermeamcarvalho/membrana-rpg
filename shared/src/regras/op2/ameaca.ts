// O teste de uma ameaça do Escudo (#94): o dado do atributo e o da perícia, contra a DT, com a
// mesma `resolverTeste` dos jogadores. A ficha da ameaça só tem algumas perícias; as outras são d4.
import type { Dado } from '../dados.ts';
import type { FichaDeAmeaca } from '../../schemas/escudo.ts';
import { atributoDaPericia, type PericiaOp2 } from './pericias.ts';
import type { TesteOp2 } from './teste.ts';

type PericiaNaFichaDeAmeaca =
  'acrobacia' | 'luta' | 'pontaria' | 'percepcao' | 'furtividade' | 'vigor' | 'disciplina';

const PERICIAS_DA_AMEACA = new Set<string>([
  'acrobacia',
  'luta',
  'pontaria',
  'percepcao',
  'furtividade',
  'vigor',
  'disciplina',
]);

export function dadoDePericiaDaAmeaca(ficha: FichaDeAmeaca, periciaId: PericiaOp2): Dado {
  if (PERICIAS_DA_AMEACA.has(periciaId)) {
    return ficha[periciaId as PericiaNaFichaDeAmeaca] ?? 'd4';
  }
  return 'd4';
}

/** O teste de uma perícia da ameaça: o dado do atributo e o da perícia, contra a DT. */
export function testeDeAmeaca(
  ficha: FichaDeAmeaca,
  periciaId: PericiaOp2,
  dt: number | null,
): TesteOp2 {
  return {
    atributo: ficha[atributoDaPericia(periciaId)],
    pericia: dadoDePericiaDaAmeaca(ficha, periciaId),
    extras: [],
    dt,
    periciaId,
  };
}
