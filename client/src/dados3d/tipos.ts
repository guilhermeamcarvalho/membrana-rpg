import type { EstiloDeDados } from '@membrana/shared';

export type TipoDado3d = 'd4' | 'd6' | 'd8' | 'd10' | 'd12' | 'd20';

export type PapelDado3d = 'atributo' | 'pericia' | 'bonus' | 'dano';

export interface PedidoDado3d {
  tipo: TipoDado3d;
  valor: number;
  papel: PapelDado3d;
  descartado?: boolean;
  rotulo?: string;
}

export interface QuadroCorpo3d {
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
}

export interface DadoSimulado3d {
  tipo: TipoDado3d;
  papel: PapelDado3d;
  valorAlvo: number;
  descartado: boolean;
  rotulosDasFaces: number[];
  indiceFaceCaida: number;
  quadros: QuadroCorpo3d[];
}

export interface Simulacao3d {
  dados: DadoSimulado3d[];
  duracaoMs: number;
  instantesImpactoMs: number[];
  larguraArena: number;
  alturaArena: number;
}

export interface PropsBandejaDados3d {
  dados: readonly PedidoDado3d[];
  /** Muda a cada rolagem para reiniciar a simulação 3D. */
  chave: string | number;
  estilo?: EstiloDeDados;
  modo?: 'bandeja' | 'sobreposicao';
  tocarSons?: boolean;
  rotulo?: string;
  secreta?: boolean;
  /** Disparado assim que os dados assentam na mesa (antes do fade de saída). */
  aoAssentar?: () => void;
  /** Disparado quando a cena 3D termina completamente (após o fade na sobreposição). */
  aoTerminar?: () => void;
}
