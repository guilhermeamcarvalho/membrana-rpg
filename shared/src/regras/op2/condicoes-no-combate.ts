// As condições vivas no combate (#237) · Livro de Regras da Mesa v1.2 (Cap. 4, "Condições", p. 27).
// Uma condição não se acumula com ela mesma: aplicar de novo só renova a duração. O passo que cita
// um atributo (Abalado: Emoção) entra no dado do atributo; o resto entra no dado da perícia.
//
// A lista de ids no participante continua sendo a fonte do que está ativo; a duração fica num mapa
// ao lado, por id. Sem duração guardada, a condição fica até o mestre tirar.
import { CONDICOES_OP2 } from './condicoes.ts';
import { mudarPasso } from './passos.ts';
import { atributoDaPericia, type AtributoOp2, type PericiaOp2 } from './pericias.ts';
import type { TesteOp2 } from './teste.ts';

/**
 * Quando a condição sai sozinha:
 *   - `manual`: só o mestre tira (ou a regra que a pôs, como a cura que acorda).
 *   - `rodadas`: no fim da rodada `ateRodada`.
 *   - `proxima-acao`: no começo da próxima vez, levando a ação importante junto (Paralisado).
 *   - `proximo-ataque`: depois do primeiro ataque sofrido, ou no fim da rodada `ateRodada`.
 */
export type DuracaoDaCondicao =
  | { tipo: 'manual' }
  | { tipo: 'rodadas'; ateRodada: number }
  | { tipo: 'proxima-acao' }
  | { tipo: 'proximo-ataque'; ateRodada: number };

export type DuracoesDasCondicoes = Record<string, DuracaoDaCondicao>;

/** As condições de quem está no combate, com as durações. */
export interface CondicoesComDuracao {
  condicoes: string[];
  duracoes?: DuracoesDasCondicoes | undefined;
}

/** A duração que a condição tem pelo livro, aplicada na rodada `rodada`. */
export function duracaoPadrao(id: string, rodada: number): DuracaoDaCondicao {
  switch (id) {
    case 'exposto':
      return { tipo: 'rodadas', ateRodada: rodada + 1 };
    case 'surpreendido':
      return { tipo: 'proximo-ataque', ateRodada: rodada };
    case 'paralisado':
      return { tipo: 'proxima-acao' };
    default:
      return { tipo: 'manual' };
  }
}

/** Quantas rodadas faltam, contando a atual; nulo quando não vence por rodada. */
export function rodadasRestantes(d: DuracaoDaCondicao, rodada: number): number | null {
  if (d.tipo !== 'rodadas') return null;
  return Math.max(0, d.ateRodada - rodada + 1);
}

/** As durações sem a da condição `id`. */
const semADuracao = (duracoes: DuracoesDasCondicoes | undefined, id: string) =>
  Object.fromEntries(Object.entries(duracoes ?? {}).filter(([chave]) => chave !== id));

/** Põe a condição (ou renova a duração, se já estava). */
export function comCondicao<T extends CondicoesComDuracao>(
  alvo: T,
  id: string,
  rodada: number,
  duracao: DuracaoDaCondicao = duracaoPadrao(id, rodada),
): T & { duracoes: DuracoesDasCondicoes } {
  const condicoes = alvo.condicoes.includes(id) ? alvo.condicoes : [...alvo.condicoes, id];
  const duracoes =
    duracao.tipo === 'manual'
      ? semADuracao(alvo.duracoes, id)
      : { ...alvo.duracoes, [id]: duracao };
  return { ...alvo, condicoes, duracoes };
}

/**
 * As durações depois que o mestre troca a lista de condições: a pedida vale (`manual` tira a
 * duração); sem pedido, a condição nova ganha a do livro e a que ficou mantém a dela.
 */
export function duracoesAoEditar(
  antes: CondicoesComDuracao,
  condicoes: readonly string[],
  pedidas: DuracoesDasCondicoes | undefined,
  rodada: number,
): DuracoesDasCondicoes {
  const duracoes: DuracoesDasCondicoes = {};
  for (const id of condicoes) {
    const d =
      pedidas?.[id] ??
      (antes.condicoes.includes(id) ? antes.duracoes?.[id] : duracaoPadrao(id, rodada));
    if (d && d.tipo !== 'manual') duracoes[id] = d;
  }
  return duracoes;
}

/** Tira a condição e a duração dela. */
export function semCondicao<T extends CondicoesComDuracao>(alvo: T, id: string): T {
  if (!alvo.condicoes.includes(id)) return alvo;
  const duracoes = semADuracao(alvo.duracoes, id);
  return { ...alvo, condicoes: alvo.condicoes.filter((c) => c !== id), duracoes };
}

/**
 * O fim da rodada `rodada`: saem as condições que venciam nela (por rodadas, e o Surpreendido que
 * não chegou a sofrer ataque). Durações de condições que já saíram por outro caminho somem.
 */
export function expirarCondicoes(
  alvo: CondicoesComDuracao,
  rodada: number,
): { condicoes: string[]; duracoes: DuracoesDasCondicoes; removidas: string[] } {
  const removidas: string[] = [];
  const condicoes: string[] = [];
  const duracoes: DuracoesDasCondicoes = {};
  for (const id of alvo.condicoes) {
    const d = alvo.duracoes?.[id];
    const vence = (d?.tipo === 'rodadas' || d?.tipo === 'proximo-ataque') && d.ateRodada <= rodada;
    if (vence) {
      removidas.push(id);
      continue;
    }
    condicoes.push(id);
    if (d) duracoes[id] = d;
  }
  return { condicoes, duracoes, removidas };
}

/** Um passo a menos por causa de uma condição, para o modal e o resultado explicarem. */
export interface PenalidadeDeCondicao {
  condicaoId: string;
  nome: string;
  /** Negativo: quantos passos desce. */
  passos: number;
  /** Em que dado entra: o do atributo (passo que cita atributo) ou o da perícia. */
  dado: 'atributo' | 'pericia';
}

/** O que a rolagem é, para saber quais condições pesam nela. */
export interface ContextoDaRolagem {
  periciaId: PericiaOp2;
  /** Outro atributo que o da perícia (o teste do ritual: Emoção + Ocultismo). */
  atributo?: AtributoOp2;
  /** É um ataque (Cego: −2 passos). */
  ataque?: boolean;
  /** É a esquiva (Caído: −1 passo). */
  esquiva?: boolean;
}

/** "Caído" a partir de "caido"; o id, se não for uma das 13. */
export const nomeDaCondicao = (id: string) => CONDICOES_OP2.find((c) => c.id === id)?.nome ?? id;

const penalidade = (
  condicaoId: string,
  passos: number,
  dado: PenalidadeDeCondicao['dado'],
  nome = nomeDaCondicao(condicaoId),
): PenalidadeDeCondicao => ({ condicaoId, nome, passos, dado });

/**
 * As penalidades que as condições de quem rola põem nesta rolagem, na ordem das condições.
 * `ignorar`: as que o mestre deixou de fora desta vez.
 */
export function penalidadesDasCondicoes(
  condicoes: readonly string[],
  ctx: ContextoDaRolagem,
  ignorar: readonly string[] = [],
): PenalidadeDeCondicao[] {
  const lista: PenalidadeDeCondicao[] = [];
  for (const id of condicoes) {
    if (ignorar.includes(id)) continue;
    switch (id) {
      case 'abalado':
        if ((ctx.atributo ?? atributoDaPericia(ctx.periciaId)) === 'emocao')
          lista.push(penalidade(id, -1, 'atributo'));
        break;
      case 'agarrado':
      case 'apavorado':
      case 'exposto':
        lista.push(penalidade(id, -1, 'pericia'));
        break;
      case 'caido':
        if (ctx.periciaId === 'luta' || ctx.esquiva) lista.push(penalidade(id, -1, 'pericia'));
        break;
      case 'cego':
        if (ctx.ataque) lista.push(penalidade(id, -2, 'pericia'));
        break;
    }
  }
  return lista;
}

/** O que a condição do alvo tira de quem ataca: tiro em quem está Caído tem −1 passo. */
export function penalidadesContraOAlvo(
  condicoesDoAlvo: readonly string[],
  ataque: { aDistancia: boolean },
  ignorar: readonly string[] = [],
): PenalidadeDeCondicao[] {
  if (ataque.aDistancia && condicoesDoAlvo.includes('caido') && !ignorar.includes('caido')) {
    return [penalidade('caido', -1, 'pericia', `${nomeDaCondicao('caido')} (alvo)`)];
  }
  return [];
}

/** O teste com os passos descidos (sem passar de d4). */
export function aplicarPenalidades(
  teste: TesteOp2,
  penalidades: readonly PenalidadeDeCondicao[],
): TesteOp2 {
  const soma = (dado: PenalidadeDeCondicao['dado']) =>
    penalidades.filter((p) => p.dado === dado).reduce((s, p) => s + p.passos, 0);
  return {
    ...teste,
    atributo: mudarPasso(teste.atributo, soma('atributo')),
    pericia: mudarPasso(teste.pericia, soma('pericia')),
  };
}

/** "Caído: −1 passo." — a linha do resultado. Um passo a mais (Mirou) sai com "+". */
export const textoDaPenalidade = (p: PenalidadeDeCondicao) =>
  `${p.nome}: ${p.passos > 0 ? '+' : '−'}${String(Math.abs(p.passos))} ${Math.abs(p.passos) === 1 ? 'passo' : 'passos'}.`;

/** O que as condições travam no turno de quem joga (o mestre nunca é barrado). */
export function travasDoTurno(condicoes: readonly string[]) {
  const c = new Set(condicoes);
  return {
    /** Agarrado não se move; Inconsciente não faz nada. */
    semMovimento: c.has('agarrado') || c.has('inconsciente'),
    /** Inconsciente não age. */
    semAcao: c.has('inconsciente'),
    /** Por rodada, só a ação importante ou o movimento. */
    lento: c.has('lento'),
  };
}

const AVISOS_DO_TURNO: Readonly<Record<string, string>> = {
  agarrado: 'Agarrado: não se move e só ataca com armas leves.',
  apavorado: 'Apavorado: use a ação importante para se afastar da fonte do medo.',
  caido: 'Caído: levantar é uma ação menor.',
  inconsciente: 'Inconsciente: não age nem se move.',
  lento: 'Lento: neste turno, a ação importante ou o movimento, não os dois.',
};

/** O que as condições pedem de quem está na vez, para a mesa lembrar (o app não decide por ele). */
export const avisosDoTurno = (condicoes: readonly string[]): string[] =>
  condicoes.flatMap((id) => {
    const aviso = AVISOS_DO_TURNO[id];
    return aviso ? [aviso] : [];
  });
