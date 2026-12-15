// Regras de Investigar e Examinar de Ordem 2 · Livro de Regras da Mesa v1.2 (Cap. 4, pp. 24–25):
// - Investigar: rola atributo + perícia de graça e revela tudo até o total (não perde PD).
// - Examinar: sem rolar, gasta 1 PD e revela até a face do dado da perícia (exige d6+).
// - Investigador (Faro): 1×/cena (2×/cena com Fonte segura) examinar não custa PD.
// - Investigação generosa (Cap. 7, regra opcional que a mesa usa): o primeiro examinar em cada
//   ponto de interesse não custa PD. Vem antes do Faro, que fica guardado.
import type { FichaOp2 } from '../../schemas/ficha-op2.ts';
import { faces, type Dado } from '../dados.ts';
import { ocupacaoConhecida } from './criacao.ts';
import { dadoEfetivo } from './passos.ts';
import type { PericiaOp2 } from './pericias.ts';

export const PERICIA_MINIMA_PARA_EXAMINAR: Dado = 'd6';
export const ID_FARO = 'faro';

/** Quantos usos gratuitos de Examinar pelo Faro restam na cena para esta ficha. */
export function faroRestante(ficha: FichaOp2): number {
  if (ocupacaoConhecida(ficha.ocupacao)?.id !== 'investigador') return 0;
  const limite = ficha.especializado ? 2 : 1;
  const usadas = ficha.usadasNaCena.filter((id) => id === ID_FARO).length;
  return Math.max(0, limite - usadas);
}

/** O primeiro examinar neste ponto ainda sai de graça (investigação generosa)? */
export const examinarGratis = (
  estado: { poisExaminados?: readonly string[] | undefined },
  poiId: string,
) => !(estado.poisExaminados ?? []).includes(poiId);

export type PermissaoDeExaminar =
  | {
      pode: true;
      /** O primeiro examinar do ponto (investigação generosa): não gasta PD nem o Faro. */
      gratis: boolean;
      usaFaro: boolean;
      custoPd: 0 | 1;
      limiteDt: number;
      dado: Dado;
    }
  | { pode: false; motivo: string; dado: Dado };

/**
 * Confere se a ficha pode Examinar nesta perícia e quanto custará em PD. `gratis`: é o primeiro
 * examinar do ponto (investigação generosa).
 */
export function podeExaminar(
  ficha: FichaOp2,
  periciaId: PericiaOp2,
  { gratis = false }: { gratis?: boolean | undefined } = {},
): PermissaoDeExaminar {
  const dado = dadoEfetivo(ficha, periciaId);
  if (faces(dado) < faces(PERICIA_MINIMA_PARA_EXAMINAR)) {
    return { pode: false, motivo: 'Examinar exige a perícia em d6 ou mais.', dado };
  }
  if (gratis) {
    return { pode: true, gratis: true, usaFaro: false, custoPd: 0, limiteDt: faces(dado), dado };
  }
  const usaFaro = faroRestante(ficha) > 0;
  if (!usaFaro && ficha.pd <= 0) {
    return { pode: false, motivo: 'Examinar custa 1 PD, e o personagem está sem PD.', dado };
  }
  return {
    pode: true,
    gratis: false,
    usaFaro,
    custoPd: usaFaro ? 0 : 1,
    limiteDt: faces(dado),
    dado,
  };
}
