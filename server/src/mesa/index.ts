// O canal por onde as rotas HTTP avisam a mesa ao vivo de uma mudança (como uma ficha editada).
// O socket.ts ouve aqui e repassa para a sala da campanha, com número de sequência.
// A mesa em si: Mesa.ts (estado e comandos), projecao.ts (o que cada um recebe), socket.ts.
import type {
  EstadoDaMesa,
  EventoCasoExcluido,
  EventoDaMesa as EventoDaMesaAoVivo,
  EventoPersonagemMudou,
} from '@membrana/shared';

/** Eventos que nascem fora da mesa (numa rota HTTP) e vão para a sala de uma campanha. */
export type EventoDaMesa =
  | EventoPersonagemMudou
  | EventoCasoExcluido
  /**
   * Só para o servidor: `userId` trocou o personagem com que joga no caso. As conexões dele passam a
   * filtrar a mesa pelo personagem novo e recebem o estado de novo (o inventário muda).
   */
  | { type: 'membro.mudou'; campanhaId: string; userId: string }
  | {
      type: 'mesa.aplicados';
      campanhaId: string;
      eventos: readonly EventoDaMesaAoVivo[];
      antes: EstadoDaMesa;
      depois: EstadoDaMesa;
      /** A cena do comando (grupo dividido, #233), como `Mesa.aplicar` devolve. */
      cena?: string | null;
    }
  /**
   * Só para o servidor (não vai para a sala): um comando mandado pelo socket deu certo. O Mestre do
   * treino ouve aqui para responder à jogadora.
   */
  | {
      type: 'mesa.comando';
      campanhaId: string;
      autorId: string;
      eventos: readonly EventoDaMesaAoVivo[];
    }
  /** Só para o servidor: alguém abriu a mesa (ou voltou de uma queda). */
  | { type: 'mesa.entrou'; campanhaId: string; userId: string };

export type OuvinteDaMesa = (evento: EventoDaMesa) => void;

export interface AvisosDaMesa {
  emitir(evento: EventoDaMesa): void;
  /** Devolve a função que para de ouvir. */
  ouvir(ouvinte: OuvinteDaMesa): () => void;
}

export function criarAvisosDaMesa(): AvisosDaMesa {
  const ouvintes = new Set<OuvinteDaMesa>();
  return {
    emitir(evento) {
      for (const ouvinte of ouvintes) ouvinte(evento);
    },
    ouvir(ouvinte) {
      ouvintes.add(ouvinte);
      return () => ouvintes.delete(ouvinte);
    },
  };
}
