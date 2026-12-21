// Grupo dividido (issue 233), do lado do mestre: onde cada jogador está e o resumo da cena que ele
// olha. A visão do mestre traz `cenaDe` (só quem saiu da principal) e `cenaPrincipal`.
import type { Membro, VisaoDaMesa } from '@membrana/shared';

type VisaoDoGrupo = Pick<VisaoDaMesa, 'grupoDividido' | 'cenaDe' | 'cenaPrincipal' | 'mapa'>;

/** A cena em que a pessoa está; com o grupo junto, a da mesa. */
export function cenaDaPessoa(visao: VisaoDoGrupo, usuarioId: string): string | null {
  const daMesa = visao.mapa?.id ?? null;
  if (!visao.grupoDividido) return daMesa;
  return visao.cenaDe?.[usuarioId] ?? visao.cenaPrincipal ?? daMesa;
}

/** Os jogadores do caso, por cena (id do mapa). */
export function jogadoresPorCena(
  visao: VisaoDoGrupo,
  membros: readonly Membro[],
): ReadonlyMap<string, Membro[]> {
  const porCena = new Map<string, Membro[]>();
  for (const membro of membros) {
    if (membro.papel !== 'jogador') continue;
    const cena = cenaDaPessoa(visao, membro.id);
    if (cena === null) continue;
    porCena.set(cena, [...(porCena.get(cena) ?? []), membro]);
  }
  return porCena;
}

export interface ResumoDaVisao {
  /** A cena que o mestre olha. */
  cenaId: string;
  aqui: Membro[];
  /** As outras cenas com alguém, com quantos estão em cada uma. */
  fora: { cenaId: string; nome: string; jogadores: Membro[] }[];
}

/**
 * O que o mestre vê agora, com o grupo dividido: quem está na cena dele e quem está nas outras.
 * Nulo com o grupo junto, sem mapa ou com todos na mesma cena.
 */
export function resumoDaVisao(
  visao: VisaoDoGrupo,
  membros: readonly Membro[],
  nomeDaCena: (id: string) => string,
): ResumoDaVisao | null {
  const cenaId = visao.mapa?.id;
  if (!visao.grupoDividido || !cenaId) return null;
  const porCena = jogadoresPorCena(visao, membros);
  const fora = [...porCena]
    .filter(([id]) => id !== cenaId)
    .map(([id, jogadores]) => ({ cenaId: id, nome: nomeDaCena(id), jogadores }));
  if (fora.length === 0) return null;
  return { cenaId, aqui: porCena.get(cenaId) ?? [], fora };
}

const jogadores = (n: number) => `${String(n)} ${n === 1 ? 'jogador' : 'jogadores'}`;

/** "Visualizando Porão · 2 jogadores aqui, 2 em Térreo". */
export function textoDoResumo(resumo: ResumoDaVisao, nomeDaCenaAtual: string): string {
  const partes = [
    `${jogadores(resumo.aqui.length)} aqui`,
    ...resumo.fora.map((f) => `${String(f.jogadores.length)} em ${f.nome}`),
  ];
  return `Visualizando ${nomeDaCenaAtual} · ${partes.join(', ')}`;
}

/** O que o painel Grupo precisa do grupo dividido. */
export interface DivisaoDoGrupo {
  ligado: boolean;
  /** A cena que o mestre olha. */
  minhaCena: string | null;
  cenaDe: (usuarioId: string) => string | null;
  nomeDaCena: (mapaId: string) => string;
  /** Algum jogador está em outra cena. */
  alguemFora: boolean;
}

/** Monta a divisão a partir da visão do mestre e dos nomes das cenas do caso. */
export function divisaoDoGrupo(
  visao: VisaoDoGrupo,
  membros: readonly Membro[],
  nomesDasCenas: Readonly<Record<string, string>>,
): DivisaoDoGrupo {
  const nomeDaCena = (id: string) =>
    nomesDasCenas[id] ?? (visao.mapa?.id === id ? visao.mapa.nome : 'outra cena');
  const minhaCena = visao.mapa?.id ?? null;
  return {
    ligado: visao.grupoDividido === true,
    minhaCena,
    cenaDe: (usuarioId) => cenaDaPessoa(visao, usuarioId),
    nomeDaCena,
    alguemFora: resumoDaVisao(visao, membros, nomeDaCena) !== null,
  };
}
