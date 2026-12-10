// A ficha de um personagem lida pela mesa, recarregada quando a mesa avisa que ela mudou.
import type { FichaOp2, Personagem } from '@membrana/shared';
import { pedir } from '../auth/api.ts';
import { useCarga } from '../ui/index.ts';

/** A ficha do personagem, recarregada quando a mesa avisa que ela mudou (`versao`). */
export function useFichaDoPersonagem(personagemId: string | null, versao: number): FichaOp2 | null {
  const url = personagemId ? `/api/personagens/${encodeURIComponent(personagemId)}` : null;
  const uso = useCarga(url && `${url}#${String(versao)}`, (signal) =>
    pedir<{ personagem: Personagem }>(url ?? '', { signal }).then((r) => r.personagem.ficha),
  );
  return uso.carga.estado === 'pronto' ? uso.carga.dados : null;
}
