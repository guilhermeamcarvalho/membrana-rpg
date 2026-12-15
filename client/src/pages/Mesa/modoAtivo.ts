// O modo que toma o clique esquerdo no mapa agora (issue 245): a pílula no topo do palco diz qual é
// e sai dele em um clique ou com Esc. Nulo no modo padrão, Mover.
import type { ModoDoPalco } from '../../mesa/medicao.ts';
import type { TracoDaSala } from '../../mesa/Salas.tsx';
import type { Ferramenta } from './ferramentas.ts';

export interface SituacaoDoPalco {
  /** O painel aberto, já filtrado pelo que a pessoa pode abrir. */
  painel: Ferramenta | null;
  modo: ModoDoPalco;
  escolhendoGrupo: boolean;
  escolhendoPoi: boolean;
  escolhendoPista: boolean;
  escolhendoPassagem: boolean;
  desenhandoPassagem: TracoDaSala | null;
  /** O pincel do breu cobre ou revela. */
  breuRevela: boolean;
  desenhandoSala: 'nova' | 'reajuste' | null;
}

/** De onde sai cada modo: diz o que "Sair" (ou Esc) desliga. */
export type OrigemDoModo = 'escolha' | 'painel' | 'sala' | 'modo';

export interface ModoAtivo {
  texto: string;
  origem: OrigemDoModo;
}

export function modoAtivo(s: SituacaoDoPalco): ModoAtivo | null {
  const escolha = (texto: string): ModoAtivo => ({ texto, origem: 'escolha' });
  if (s.escolhendoGrupo) return escolha('Clique no mapa onde o grupo deve ficar.');
  if (s.escolhendoPoi) return escolha('Clique no mapa onde o ponto de interesse deve ficar.');
  if (s.escolhendoPassagem) return escolha('Clique no mapa onde a passagem deve ficar.');
  if (s.desenhandoPassagem === 'retangulo') {
    return escolha('Arraste no mapa para desenhar a área da passagem.');
  }
  if (s.desenhandoPassagem) {
    return escolha('Clique os cantos da área da passagem; feche no primeiro ponto ou com Enter.');
  }
  if (s.escolhendoPista) return escolha('Clique no mapa onde a pista deve ficar.');
  if (s.painel === 'breu') {
    return { texto: s.breuRevela ? 'Revelando Breu' : 'Desenhando Breu', origem: 'painel' };
  }
  if (s.painel === 'nevoa') return { texto: 'Desenhando Névoa', origem: 'painel' };
  if (s.painel === 'salas' && s.desenhandoSala) {
    return {
      texto: s.desenhandoSala === 'nova' ? 'Desenhando sala' : 'Redesenhando sala',
      origem: 'sala',
    };
  }
  if (s.modo === 'medir') return { texto: 'Medindo distância', origem: 'modo' };
  if (s.modo === 'marcar') return { texto: 'Marcando ponto para todos', origem: 'modo' };
  if (s.modo === 'area') {
    return { texto: 'Molde de área', origem: 'modo' };
  }
  return null;
}
