// Rituais ativos (Cap. 6, "Duração e sustentação" e Dissipar ritual):
// - Instantânea: o efeito acontece e acaba. Cena: dura até o fim da cena. Sustentada: dura enquanto
//   quem conjurou gastar uma ação menor por rodada para mantê-la, até o fim da cena; "máx. 3
//   rodadas" acaba sozinho na 3ª.
// - Quem sofre dano enquanto sustenta faz Disciplina DT 7 + metade do dano; se falhar, o ritual
//   acaba.
// - Dissipar ritual encerra um ritual ativo: Emoção + Ocultismo contra o total de quem o conjurou
//   (DT 10 se ninguém souber). É um teste oposto (Cap. 4): o maior total vence, e no empate vence
//   quem defende (quem conjurou o ritual ativo); o crítico vence qualquer total, e se os dois tirarem
//   crítico vence quem defende. Ampliado (NEX 7), encerra todos os rituais ativos na área.
// Na mesa: os rituais de cena e sustentados conjurados no combate ficam na lista do combate, que
// acaba com ele (o fim da cena).
import type { RitualOp2 } from './paranormal.ts';

export type DuracaoDoRitual =
  | { tipo: 'instantanea' }
  | { tipo: 'cena' }
  | { tipo: 'sustentada'; maxRodadas?: number }
  /** "1 rodada", "até o próximo teste", "veja": o mestre narra. */
  | { tipo: 'outra' };

/** A duração do ritual, lida do uso ("2º · 2 PD · pessoal · sustentada (máx. 3 rodadas)"). */
export function duracaoDoRitual(ritual: Pick<RitualOp2, 'uso'>): DuracaoDoRitual {
  const partes = ritual.uso.split('·').map((p) => p.trim());
  for (const parte of partes) {
    if (parte.startsWith('instantânea')) return { tipo: 'instantanea' };
    if (parte.startsWith('cena')) return { tipo: 'cena' };
    if (parte.startsWith('sustentada')) {
      const max = /máx\. (\d+) rodadas/.exec(parte);
      return max ? { tipo: 'sustentada', maxRodadas: Number(max[1]) } : { tipo: 'sustentada' };
    }
  }
  return { tipo: 'outra' };
}

/** O ritual fica ativo na mesa: dura a cena ou é sustentado. */
export const ficaAtivo = (ritual: Pick<RitualOp2, 'uso'>): boolean => {
  const { tipo } = duracaoDoRitual(ritual);
  return tipo === 'cena' || tipo === 'sustentada';
};

/** A DT da Disciplina de quem sofre dano enquanto sustenta: 7 + metade do dano. */
export const DT_BASE_DA_SUSTENTACAO = 7;
export const dtDaSustentacao = (dano: number): number =>
  DT_BASE_DA_SUSTENTACAO + Math.floor(Math.max(0, dano) / 2);

export const RITUAL_DISSIPAR = 'dissipar-ritual';
/** Dissipar contra um ritual cujo total ninguém sabe. */
export const DT_DO_DISSIPAR_SEM_TOTAL = 10;

/** O lado de um teste oposto: o total e se saiu crítico. */
export interface LadoDoTeste {
  total: number;
  critico?: boolean | undefined;
}

/**
 * Dissipar vence o ritual ativo? Contra o total de quem conjurou, num teste oposto em que quem
 * conjurou defende; sem total, contra DT 10.
 */
export function dissipa(
  teste: LadoDoTeste,
  ativo: { total: number | null; critico?: boolean | undefined },
): boolean {
  if (ativo.total === null)
    return teste.critico === true || teste.total >= DT_DO_DISSIPAR_SEM_TOTAL;
  // O crítico vence qualquer total; os dois críticos, vence quem defende.
  if (ativo.critico) return false;
  if (teste.critico) return true;
  return teste.total > ativo.total;
}

/** Um ritual ativo, como a regra precisa dele. */
export interface RitualAtivoNaRegra {
  duracao: 'cena' | 'sustentada';
  maxRodadas?: number | undefined;
  desdeRodada: number;
  sustentadoNaRodada: number;
}

/** Por que um ritual ativo acabou. */
export type FimDoRitual = 'sem-sustentar' | 'duracao' | 'dano' | 'dissipado' | 'encerrado';

/**
 * No fim da rodada: o sustentado que não foi mantido nela acaba; o de "máx. N rodadas" acaba na
 * N-ésima (a rodada em que foi conjurado conta como a 1ª). Nulo: continua.
 */
export function fimNaRodada(ativo: RitualAtivoNaRegra, rodada: number): FimDoRitual | null {
  if (ativo.duracao !== 'sustentada') return null;
  if (ativo.sustentadoNaRodada < rodada) return 'sem-sustentar';
  if (ativo.maxRodadas !== undefined && rodada >= ativo.desdeRodada + ativo.maxRodadas - 1) {
    return 'duracao';
  }
  return null;
}

/** O texto do fim, para o registro: "Localização (Davi) acabou: não foi sustentado." */
export const TEXTO_DO_FIM: Record<FimDoRitual, string> = {
  'sem-sustentar': 'não foi sustentado na rodada',
  duracao: 'chegou ao máximo de rodadas',
  dano: 'quem sustentava falhou na Disciplina',
  dissipado: 'foi dissipado',
  encerrado: 'quem conjurou encerrou',
};

/** "cena", "sustentada", "sustentada (até a rodada 4)". */
export function textoDaDuracao(ativo: RitualAtivoNaRegra): string {
  if (ativo.duracao === 'cena') return 'até o fim da cena';
  if (ativo.maxRodadas === undefined) return 'sustentada';
  return `sustentada, até a rodada ${String(ativo.desdeRodada + ativo.maxRodadas - 1)}`;
}
