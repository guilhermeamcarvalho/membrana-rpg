// O que os rituais ativos dão enquanto duram (Cap. 6, Rituais de Sangue, Energia, Morte e de qualquer
// elemento):
// - Arma atroz: "uma arma de corpo a corpo: ela causa +2 de dano, e um sucesso crítico com ela deixa
//   o alvo Sangrando." Ampliado: "o bônus vira +d6".
// - Amaldiçoar arma: "A arma [...] causa +d6 de dano do elemento escolhido. Contra uma criatura fraca
//   a esse elemento, o dano todo dobra."
// - Amaldiçoar tecnologia: "uma arma causa +1 de dano e nunca trava nem fica sem munição na cena."
// - Ódio incontrolável: "+1 passo em Luta e Atletismo e +2 de dano corpo a corpo, mas sofre −1
//   passo em todos os testes de Mente". Ampliado: "também +1 passo em Vigor".
// - Armadura de sangue: "proteção +1, que se soma a qualquer outra". Ampliado: "proteção +2".
// - Desacelerar impacto: "Golpes e tiros chegam ao alvo mais devagar: a proteção dele sobe +2 (não
//   vale contra rituais, fogo ou queda)."
// O mesmo ritual duas vezes no mesmo alvo (ou na mesma arma) não se soma: vale um, o ampliado se
// houver.
import {
  DESARMADO,
  ehADistancia,
  type ArmaOp2,
  type BonusDoGolpe,
  type DadoDeDano,
} from './ataque.ts';
import {
  penalidadesDasCondicoes,
  type ContextoDaRolagem,
  type PenalidadeDeCondicao,
} from './condicoes-no-combate.ts';
import { efeitoDoRitual, type RitualDeBonus } from './efeitos-dos-rituais.ts';
import type { ElementoOp2 } from './paranormal.ts';
import { atributoDaPericia } from './pericias.ts';

/** Um ritual ativo, como os bônus precisam dele. */
export interface AtivoComBonus {
  ritualId: string;
  ritualNome: string;
  /** Quem conjurou: o alvo dos rituais pessoais. */
  participanteId: string;
  /** Em quem o ritual foi (o dono da arma, nos de arma). */
  alvoId?: string | undefined;
  /** O nome da arma, nos rituais de arma. */
  arma?: string | undefined;
  /** O elemento do Amaldiçoar arma. */
  elemento?: ElementoOp2 | undefined;
  ampliado?: boolean | undefined;
}

export const BONUS_DA_ARMA_ATROZ = 2;
export const BONUS_DA_TECNOLOGIA = 1;
export const BONUS_DO_ODIO = 2;
export const PROTECAO_DA_ARMADURA_DE_SANGUE = { normal: 1, ampliado: 2 } as const;
export const PROTECAO_DO_DESACELERAR = 2;

/** Quem o ritual ativo afeta: o alvo, ou quem conjurou (pessoal). */
export const afetadoPeloRitual = (a: Pick<AtivoComBonus, 'alvoId' | 'participanteId'>) =>
  a.alvoId ?? a.participanteId;

/** O ritual dá bônus enquanto dura (e qual). */
export function bonusDoRitual(ritualId: string): RitualDeBonus | null {
  const efeito = efeitoDoRitual(ritualId, false);
  return efeito?.tipo === 'bonus' ? efeito : null;
}

/** A arma serve para o ritual: de corpo a corpo, qualquer uma (não desarmado) ou de tiro. */
export function armaServeAoRitual(
  efeito: Pick<RitualDeBonus, 'arma'>,
  arma: Pick<ArmaOp2, 'nome' | 'alcance'>,
): boolean {
  if (arma.nome === DESARMADO.nome) return false;
  if (efeito.arma === 'corpo') return arma.alcance === 'corpo';
  if (efeito.arma === 'distancia') return ehADistancia(arma);
  return true;
}

/** Os rituais ativos em quem, sem repetir o mesmo ritual na mesma arma (o ampliado vale). */
function ativosEm<T extends AtivoComBonus>(
  ativos: readonly T[] | undefined,
  participanteId: string,
): T[] {
  const porChave = new Map<string, T>();
  for (const a of ativos ?? []) {
    if (afetadoPeloRitual(a) !== participanteId || !bonusDoRitual(a.ritualId)) continue;
    const chave = `${a.ritualId}|${a.arma ?? ''}`;
    const ja = porChave.get(chave);
    if (!ja || (a.ampliado && !ja.ampliado)) porChave.set(chave, a);
  }
  return [...porChave.values()];
}

/** O que os rituais ativos põem no golpe de quem ataca com esta arma. */
export interface BonusDeDanoDosRituais {
  /** Os d6 a rolar junto com o ataque (Arma atroz ampliada, Amaldiçoar arma). */
  dados: DadoDeDano[];
  /** Os bônus fixos (Arma atroz, Amaldiçoar tecnologia, Ódio incontrolável). */
  fixos: BonusDoGolpe[];
  /** O elemento da maldição (Amaldiçoar arma): quem é fraco a ele sofre o dobro. */
  elemento: ElementoOp2 | null;
  /** Arma atroz: o sucesso crítico deixa o alvo Sangrando. */
  sangraNoCritico: boolean;
  /** Amaldiçoar tecnologia: a arma não fica sem munição (não gasta carga). */
  semCarga: boolean;
}

export function bonusDeDanoDosRituais(
  ativos: readonly AtivoComBonus[] | undefined,
  participanteId: string,
  arma: Pick<ArmaOp2, 'nome' | 'alcance'>,
): BonusDeDanoDosRituais {
  const r: BonusDeDanoDosRituais = {
    dados: [],
    fixos: [],
    elemento: null,
    sangraNoCritico: false,
    semCarga: false,
  };
  const naArma = (a: AtivoComBonus) => a.arma !== undefined && a.arma === arma.nome;
  for (const a of ativosEm(ativos, participanteId)) {
    switch (a.ritualId) {
      case 'arma-atroz':
        if (!naArma(a) || arma.alcance !== 'corpo') break;
        if (a.ampliado) r.dados.push({ tipo: 'd6', origem: a.ritualNome });
        else r.fixos.push({ origem: a.ritualNome, valor: BONUS_DA_ARMA_ATROZ });
        r.sangraNoCritico = true;
        break;
      case 'amaldicoar-arma':
        if (!naArma(a)) break;
        r.dados.push({ tipo: 'd6', origem: a.ritualNome });
        r.elemento ??= a.elemento ?? null;
        break;
      case 'amaldicoar-tecnologia':
        if (!naArma(a)) break;
        r.fixos.push({ origem: a.ritualNome, valor: BONUS_DA_TECNOLOGIA });
        r.semCarga = true;
        break;
      case 'odio-incontrolavel':
        if (arma.alcance === 'corpo') r.fixos.push({ origem: a.ritualNome, valor: BONUS_DO_ODIO });
        break;
    }
  }
  return r;
}

/**
 * A proteção que os rituais ativos dão a quem: Armadura de sangue sempre que a proteção vale;
 * Desacelerar impacto só contra golpes e tiros.
 */
export function protecaoDosRituais(
  ativos: readonly AtivoComBonus[] | undefined,
  participanteId: string,
  { golpe }: { golpe: boolean },
): number {
  let protecao = 0;
  for (const a of ativosEm(ativos, participanteId)) {
    if (a.ritualId === 'armadura-de-sangue') {
      protecao += a.ampliado
        ? PROTECAO_DA_ARMADURA_DE_SANGUE.ampliado
        : PROTECAO_DA_ARMADURA_DE_SANGUE.normal;
    }
    if (a.ritualId === 'desacelerar-impacto' && golpe) protecao += PROTECAO_DO_DESACELERAR;
  }
  return protecao;
}

const passoDoOdio = (
  nome: string,
  passos: number,
  dado: PenalidadeDeCondicao['dado'],
): PenalidadeDeCondicao => ({ condicaoId: 'odio-incontrolavel', nome, passos, dado });

/**
 * Os passos que os rituais ativos põem na rolagem de quem: Ódio incontrolável, +1 passo em Luta e
 * Atletismo (ampliado, em Vigor também) e −1 passo nos testes de Mente.
 */
export function passosDosRituais(
  ativos: readonly AtivoComBonus[] | undefined,
  participanteId: string,
  ctx: ContextoDaRolagem,
  ignorar: readonly string[] = [],
): PenalidadeDeCondicao[] {
  if (ignorar.includes('odio-incontrolavel')) return [];
  const lista: PenalidadeDeCondicao[] = [];
  for (const a of ativosEm(ativos, participanteId)) {
    if (a.ritualId !== 'odio-incontrolavel') continue;
    const pericias = a.ampliado ? ['luta', 'atletismo', 'vigor'] : ['luta', 'atletismo'];
    if (pericias.includes(ctx.periciaId)) lista.push(passoDoOdio(a.ritualNome, 1, 'pericia'));
    if ((ctx.atributo ?? atributoDaPericia(ctx.periciaId)) === 'mente') {
      lista.push(passoDoOdio(a.ritualNome, -1, 'atributo'));
    }
  }
  return lista;
}

/** A arma com que o alvo revida: a primeira de corpo a corpo da ficha, ou desarmado. */
export const armaDoRevide = (p: { armas?: readonly ArmaOp2[] | undefined }): ArmaOp2 =>
  p.armas?.find((a) => a.alcance === 'corpo' && a.nome !== DESARMADO.nome) ?? DESARMADO;

/**
 * Os passos de uma rolagem no combate, como o servidor tira: as condições de quem rola e os rituais
 * ativos nele. No modo manual (ou fora do combate), nada: são só etiquetas.
 */
export function penalidadesNoCombate(
  combate:
    | {
        ativo: boolean;
        modoAutomacao?: 'manual' | 'assistido' | 'automatico' | undefined;
        rituaisAtivos?: readonly AtivoComBonus[] | undefined;
      }
    | null
    | undefined,
  p: { id: string; condicoes: readonly string[] } | null | undefined,
  ctx: ContextoDaRolagem,
  ignorar: readonly string[] = [],
): PenalidadeDeCondicao[] {
  if (!p || !combate?.ativo || (combate.modoAutomacao ?? 'assistido') === 'manual') return [];
  return [
    ...penalidadesDasCondicoes(p.condicoes, ctx, ignorar),
    ...passosDosRituais(combate.rituaisAtivos, p.id, ctx, ignorar),
  ];
}
