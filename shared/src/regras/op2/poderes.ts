// Poderes paranormais (Cap. 6, "Poderes paranormais"): funcionam como habilidades, sem componentes
// nem teste de Ocultismo. Aprendidos ao Transcender: o poder II de um elemento exige o I; o III
// exige o II e NEX 3. O Ocultista pode começar com um poder I (Cap. 1).
// O custo de cada um (PD, PV, ação, reação, uma vez por cena ou por sessão) está em USO_DOS_PODERES;
// a Sobrecarga (Esgotamento mental 10, Cap. 4) põe +1 PD em quem custa PD. O que a mesa aplica:
// - Pele de cicatriz: na reação a um golpe, a proteção sobe +2 (gasta a reação).
// - Fúria rubra: até o fim da cena (o combate), +d6 de dano nos ataques e sem esquivar.
// - Toque do tempo: um ataque de Luta contra a esquiva, 2d6 de dano que ignora a proteção.
// - Faísca: d4 de dano a um alvo (ou o aparelho, narrado).
// - Descarga: área de 4d6, Acrobacia DT 10 reduz à metade, aliados inclusive. O livro diz "RA +
//   2d6", mas o poder não tem teste de onde tirar a RA: regra da casa, 4d6 no lugar.
// - Adiar a morte: quem morreu volta com 1 PV, perde o XP e sobe +1 de NEX; uma vez por sessão.
// Os outros (Banquete, Passo lento, Ler intenções, Compreensão súbita, Ordem mental, Desvio) pagam
// o custo e vão ao mestre como aviso.
import type { FichaOp2 } from '../../schemas/ficha-op2.ts';
import { ErroDeRegra } from '../dados.ts';
import { PODERES_PARANORMAIS_OP2, type PoderParanormalOp2 } from './paranormal.ts';
import { comSobrecarga } from './vida.ts';

/** O NEX que o poder III pede. */
export const NEX_DO_PODER_III = 3;

/** Como o poder se usa: o que custa e quando. */
export interface UsoDoPoder {
  pd: number;
  pv: number;
  /** A ação importante, a reação, ou nenhuma das duas. */
  acao: 'acao' | 'reacao' | null;
  /** Uma vez por cena ou por sessão. */
  limite?: 'cena' | 'sessao';
}

export const USO_DOS_PODERES: Record<string, UsoDoPoder> = {
  'pele-de-cicatriz': { pd: 1, pv: 0, acao: 'reacao' },
  'furia-rubra': { pd: 2, pv: 0, acao: 'acao' },
  banquete: { pd: 3, pv: 1, acao: null },
  'passo-lento': { pd: 1, pv: 0, acao: 'acao' },
  'toque-do-tempo': { pd: 2, pv: 0, acao: 'acao' },
  'adiar-a-morte': { pd: 0, pv: 0, acao: null, limite: 'sessao' },
  'ler-intencoes': { pd: 1, pv: 0, acao: 'acao' },
  'compreensao-subita': { pd: 2, pv: 0, acao: 'acao', limite: 'cena' },
  'ordem-mental': { pd: 3, pv: 0, acao: 'acao' },
  faisca: { pd: 1, pv: 0, acao: 'acao' },
  desvio: { pd: 2, pv: 0, acao: 'reacao' },
  descarga: { pd: 4, pv: 1, acao: 'acao' },
};

/** Pele de cicatriz: a proteção sobe +2 contra o golpe. */
export const PROTECAO_DA_PELE_DE_CICATRIZ = 2;
/** Faísca: d4 de dano. */
export const DANO_DA_FAISCA = '1d4';
/** Descarga: 4d6 (regra da casa no lugar de RA + 2d6), Acrobacia DT 10 reduz à metade. */
export const DANO_DA_DESCARGA = '4d6';
export const DT_DA_DESCARGA = 10;
/** Toque do tempo: 2d6 de dano, que ignora a proteção. */
export const D6_DO_TOQUE_DO_TEMPO = 2;
/** Os poderes que o comando `power.use` não aceita: vão pelo ataque. */
export const PODERES_DO_ATAQUE: ReadonlySet<string> = new Set([
  'pele-de-cicatriz',
  'toque-do-tempo',
]);

export const poderPorId = (id: string): PoderParanormalOp2 | undefined =>
  PODERES_PARANORMAIS_OP2.find((p) => p.id === id);

/** O poder do grau anterior, do mesmo elemento: o II pede o I; o III, o II. */
export function poderAnterior(poder: PoderParanormalOp2): PoderParanormalOp2 | undefined {
  return PODERES_PARANORMAIS_OP2.find(
    (p) => p.elemento === poder.elemento && p.grau === poder.grau - 1,
  );
}

/** O que falta para a ficha ter o poder (o grau anterior, o NEX do III); nulo se nada falta. */
export function faltaParaOPoder(
  ficha: Pick<FichaOp2, 'nex' | 'poderes'>,
  poder: PoderParanormalOp2,
): string | null {
  const anterior = poderAnterior(poder);
  if (anterior && !ficha.poderes.includes(anterior.id)) {
    return `${poder.nome} exige ${anterior.nome}.`;
  }
  if (poder.grau === 3 && ficha.nex < NEX_DO_PODER_III) {
    return `${poder.nome} exige NEX ${String(NEX_DO_PODER_III)}.`;
  }
  return null;
}

export const conhecePoder = (ficha: Partial<Pick<FichaOp2, 'poderes'>>, id: string): boolean =>
  ficha.poderes?.includes(id) ?? false;

/** O PD que o poder custa agora: o da tabela, +1 com a Sobrecarga (quem custa PD). */
export function pdDoPoder(ficha: FichaOp2, id: string): number {
  const uso = USO_DOS_PODERES[id];
  if (!uso || uso.pd === 0) return 0;
  return comSobrecarga(ficha, uso.pd);
}

/** A marca de "uma vez por cena" do poder em `usadasNaCena`. */
export const marcaDoPoderNaCena = (id: string) => `poder:${id}`;

export interface UsoPreparado {
  poder: PoderParanormalOp2;
  uso: UsoDoPoder;
  pd: number;
  pv: number;
  /** Pagou +1 PD pela Sobrecarga. */
  sobrecarga: boolean;
}

/**
 * Confere se a ficha usa o poder agora (conhece, tem PD e PV, não gastou o da cena ou da sessão) e
 * devolve o custo. Não mexe na ficha: quem chama desconta. `sessao` é o número da sessão aberta.
 */
export function prepararPoder(ficha: FichaOp2, id: string, sessao = 0): UsoPreparado {
  const poder = poderPorId(id);
  const uso = USO_DOS_PODERES[id];
  if (!poder || !uso || !conhecePoder(ficha, id)) {
    throw new ErroDeRegra('poderId', `${ficha.nome} não tem esse poder.`);
  }
  if (uso.limite === 'cena' && ficha.usadasNaCena.includes(marcaDoPoderNaCena(id))) {
    throw new ErroDeRegra('poderId', `${poder.nome} já foi usado nesta cena.`);
  }
  if (uso.limite === 'sessao' && ficha.adiouAMorteNaSessao === sessao) {
    throw new ErroDeRegra('poderId', `${poder.nome} já foi usado nesta sessão.`);
  }
  const pd = pdDoPoder(ficha, id);
  if (ficha.pd < pd) {
    throw new ErroDeRegra('pd', `Sem PD suficiente: ${poder.nome} custa ${String(pd)} PD.`);
  }
  if (ficha.pv <= uso.pv && uso.pv > 0) {
    throw new ErroDeRegra('pv', `Sem PV suficiente: ${poder.nome} custa ${String(uso.pv)} PV.`);
  }
  return { poder, uso, pd, pv: uso.pv, sobrecarga: pd > uso.pd };
}

/** O texto do custo, para a ficha e a mesa: "Ação + 2 PD", com a Sobrecarga se houver. */
export function textoDoCustoDoPoder(ficha: FichaOp2, poder: PoderParanormalOp2): string {
  const uso = USO_DOS_PODERES[poder.id];
  if (!uso || uso.pd === 0 || pdDoPoder(ficha, poder.id) === uso.pd) return poder.custo;
  return `${poder.custo} (+1 PD da Sobrecarga)`;
}

/** Adiar a morte: a ficha de volta com 1 PV, sem o XP e com +1 de NEX, marcada na sessão. */
export function adiarAMorte(ficha: FichaOp2, sessao: number): FichaOp2 {
  if (!ficha.morto) throw new ErroDeRegra('poderId', `${ficha.nome} não morreu.`);
  return {
    ...ficha,
    morto: false,
    pv: 1,
    xp: 0,
    nex: Math.min(10, ficha.nex + 1),
    adiouAMorteNaSessao: sessao,
  };
}
