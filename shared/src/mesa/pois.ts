// Perícias e informações dos pontos de interesse (#193): cada informação sai só pela sua perícia.
import type { InformacaoDoPoi, PericiaDoPoi } from '../schemas/mesa.ts';

/**
 * As perícias do ponto, sem repetir: as que o mestre pôs (mesmo sem informação, um ponto pode só
 * gastar o tempo do grupo) e as de cada informação, na ordem em que aparecem.
 */
export function periciasDoPoi(
  pericias: readonly PericiaDoPoi[],
  informacoes: readonly Pick<InformacaoDoPoi, 'periciaId'>[],
): PericiaDoPoi[] {
  const vistas = new Set<string>();
  const lista: PericiaDoPoi[] = [];
  for (const { periciaId } of [...pericias, ...informacoes]) {
    if (vistas.has(periciaId)) continue;
    vistas.add(periciaId);
    lista.push({ periciaId });
  }
  return lista;
}

export interface DescobertasDaPericia {
  periciaId: string;
  descobertas: number;
  total: number;
}

/** Quanto já se descobriu em cada perícia do ponto (ex.: Percepção 1/2 · Pesquisa 1/1). */
export function descobertasPorPericia(
  informacoes: readonly Pick<InformacaoDoPoi, 'periciaId' | 'descoberta'>[],
): DescobertasDaPericia[] {
  const porPericia = new Map<string, DescobertasDaPericia>();
  for (const info of informacoes) {
    const linha = porPericia.get(info.periciaId) ?? {
      periciaId: info.periciaId,
      descobertas: 0,
      total: 0,
    };
    linha.total += 1;
    if (info.descoberta) linha.descobertas += 1;
    porPericia.set(info.periciaId, linha);
  }
  return [...porPericia.values()];
}
