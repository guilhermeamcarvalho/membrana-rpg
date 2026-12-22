// As ferramentas da barra da mesa: quem pode usar, a tecla e se precisam de um mapa na mesa.
import type { NomeDoIcone } from '../../ui/index.ts';

export type Ferramenta =
  | 'dados'
  | 'testes'
  | 'tokens'
  | 'props'
  | 'breu'
  | 'salas'
  | 'guia'
  | 'pistas'
  | 'passagens'
  | 'nevoa'
  | 'trilha'
  | 'mapa';

export interface DefinicaoDeFerramenta {
  id: Ferramenta;
  titulo: string;
  tecla: string;
  icone: NomeDoIcone;
  /** Nome curto, escrito embaixo do ícone na barra: ninguém precisa adivinhar o desenho. */
  curto: string;
  rotulo: string;
  soMestre: boolean;
  /** Precisa de um mapa na mesa. */
  comMapa: boolean;
}

// Na barra, as do mestre seguem a ordem de preparar uma sessão: mapa, breu, salas, peças,
// pontos de interesse, pistas, passagens para outras cenas e, por fim, o clima (névoa).
export const FERRAMENTAS: DefinicaoDeFerramenta[] = [
  {
    id: 'dados',
    curto: 'Dados',
    titulo: 'Dados avulsos',
    tecla: 'd',
    icone: 'dice',
    rotulo: 'Rolar dados',
    soMestre: false,
    comMapa: false,
  },
  {
    id: 'testes',
    curto: 'Testes',
    titulo: 'Testes da ficha',
    tecla: 'f',
    icone: 'log',
    rotulo: 'Abrir testes da ficha',
    soMestre: false,
    comMapa: false,
  },
  {
    id: 'mapa',
    curto: 'Mapa',
    titulo: 'Mapa e grade',
    tecla: 'g',
    icone: 'grid',
    rotulo: 'Mapa e grade, ferramenta do mestre',
    soMestre: true,
    comMapa: false,
  },
  {
    id: 'breu',
    curto: 'Breu',
    titulo: 'Breu',
    tecla: 'b',
    icone: 'darkness',
    rotulo: 'Breu, ferramenta do mestre',
    soMestre: true,
    comMapa: true,
  },
  {
    id: 'salas',
    curto: 'Salas',
    titulo: 'Salas',
    tecla: 's',
    icone: 'door',
    rotulo: 'Salas, ferramenta do mestre',
    soMestre: true,
    comMapa: true,
  },
  {
    id: 'tokens',
    curto: 'Tokens',
    titulo: 'Tokens e NPCs',
    tecla: 't',
    icone: 'token',
    rotulo: 'Tokens e NPCs, ferramenta do mestre',
    soMestre: true,
    comMapa: true,
  },
  {
    id: 'props',
    curto: 'Props',
    titulo: 'Props',
    tecla: 'o',
    icone: 'image',
    rotulo: 'Props, ferramenta do mestre',
    soMestre: true,
    comMapa: true,
  },
  {
    id: 'guia',
    curto: 'Pontos',
    titulo: 'Pontos de interesse',
    tecla: 'i',
    icone: 'pin',
    rotulo: 'Pontos de interesse, ferramenta do mestre',
    soMestre: true,
    comMapa: true,
  },
  {
    id: 'pistas',
    curto: 'Pistas',
    titulo: 'Pistas',
    tecla: 'c',
    icone: 'clue',
    rotulo: 'Pistas, ferramenta do mestre',
    soMestre: true,
    comMapa: true,
  },
  {
    id: 'passagens',
    curto: 'Passagens',
    titulo: 'Passagens',
    // O E abre o Escudo do mestre numa nova guia (issue 246).
    tecla: 'r',
    icone: 'door2',
    rotulo: 'Passagens para outras cenas, ferramenta do mestre',
    soMestre: true,
    comMapa: true,
  },
  {
    id: 'nevoa',
    curto: 'Névoa',
    titulo: 'Névoa',
    tecla: 'n',
    icone: 'mist',
    rotulo: 'Névoa, ferramenta do mestre',
    soMestre: true,
    // É clima da cena: vale antes mesmo de haver mapa.
    comMapa: false,
  },
  {
    id: 'trilha',
    curto: 'Trilha',
    titulo: 'Trilha sonora',
    tecla: 'a',
    icone: 'music',
    rotulo: 'Trilha sonora, ferramenta do mestre',
    soMestre: true,
    // Também é clima: toca mesmo sem mapa.
    comMapa: false,
  },
];

export type GrupoDoMestre = 'mapa-e-clima' | 'pecas' | 'investigacao';

export interface DefinicaoDeGrupo {
  id: GrupoDoMestre;
  titulo: string;
  icone: NomeDoIcone;
  ferramentas: readonly Ferramenta[];
}

// As ferramentas de preparar a cena, em três botões com submenu (issue 245): a barra cabe num
// notebook de 1366×768 sem rolar. As teclas de cada ferramenta continuam valendo direto.
export const GRUPOS_DO_MESTRE: readonly DefinicaoDeGrupo[] = [
  {
    id: 'mapa-e-clima',
    titulo: 'Mapa e clima',
    icone: 'map',
    ferramentas: ['mapa', 'breu', 'nevoa', 'trilha', 'passagens'],
  },
  { id: 'pecas', titulo: 'Peças', icone: 'token', ferramentas: ['tokens', 'props', 'salas'] },
  { id: 'investigacao', titulo: 'Investigação', icone: 'clue', ferramentas: ['guia', 'pistas'] },
];

export function ferramentasDoGrupo(grupo: DefinicaoDeGrupo): DefinicaoDeFerramenta[] {
  return grupo.ferramentas.flatMap((id) => FERRAMENTAS.filter((f) => f.id === id));
}

/** O grupo de uma ferramenta do mestre (nulo nas comuns, como Dados). */
export function grupoDaFerramenta(id: Ferramenta): DefinicaoDeGrupo | null {
  return GRUPOS_DO_MESTRE.find((g) => g.ferramentas.includes(id)) ?? null;
}
