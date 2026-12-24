// Que segredos do Escudo usam uma informação como caminho (Cap. 7, "A regra das três pistas"). O
// Escudo fornece; o quadro de perícias (do ponto e da investigação do NPC) mostra "→ <segredo>" ao
// lado da informação. Fora do Escudo, ninguém fornece e a etiqueta não aparece.
import { createContext, useContext } from 'react';
import type { SegredoDoEscudo } from '@membrana/shared';

/** De onde vem a informação: um ponto de interesse ou a investigação de um NPC do Escudo. */
export type OrigemDaInformacao = { tipo: 'poi'; poiId: string } | { tipo: 'npc'; npcId: string };

type SegredosDe = (origem: OrigemDaInformacao, infoId: string) => readonly string[];

export const SegredosDasInformacoes = createContext<SegredosDe>(() => []);

export const useSegredosDasInformacoes = () => useContext(SegredosDasInformacoes);

/** Os títulos dos segredos que têm esta informação como caminho. */
export function segredosDaInformacao(
  segredos: readonly SegredoDoEscudo[],
  origem: OrigemDaInformacao,
  infoId: string,
): string[] {
  return segredos
    .filter((s) =>
      (s.caminhos ?? []).some((c) => {
        if (c.tipo === 'poi') {
          return origem.tipo === 'poi' && c.poiId === origem.poiId && c.infoId === infoId;
        }
        if (c.tipo === 'npc') {
          return origem.tipo === 'npc' && c.npcId === origem.npcId && c.infoId === infoId;
        }
        return false;
      }),
    )
    .map((s) => s.titulo);
}
