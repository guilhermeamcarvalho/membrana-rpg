// Os atalhos da mesa para o guia da tecla ? (issue 245), por seção e conforme o papel: o jogador
// não vê as teclas das ferramentas do mestre. As teclas das ferramentas vêm de FERRAMENTAS, para o
// guia nunca divergir da barra.
import { FERRAMENTAS } from './ferramentas.ts';

/** Uma combinação: as teclas (ou gestos) apertadas juntas, como Ctrl + K. */
export type Combinacao = readonly string[];

export interface Atalho {
  descricao: string;
  /** Jeitos diferentes de fazer a mesma coisa, mostrados com "ou" entre eles. */
  combinacoes: readonly Combinacao[];
}

export interface SecaoDeAtalhos {
  titulo: string;
  /** A coluna do guia (1 a 3): as alturas ficam equilibradas sem rolar no computador. */
  coluna: 1 | 2 | 3;
  atalhos: readonly Atalho[];
}

const um = (descricao: string, ...teclas: string[]): Atalho => ({
  descricao,
  combinacoes: [teclas],
});

export function atalhosDaMesa(mestre: boolean): SecaoDeAtalhos[] {
  const ferramentas = (soMestre: boolean): Atalho[] =>
    FERRAMENTAS.filter((f) => f.soMestre === soMestre).map((f) =>
      um(f.titulo, f.tecla.toUpperCase()),
    );

  const secoes: SecaoDeAtalhos[] = [
    {
      titulo: 'Navegação',
      coluna: 1,
      atalhos: [
        {
          descricao: 'Mover o mapa',
          combinacoes: [
            ['Espaço', 'arrastar'],
            ['Botão direito', 'arrastar'],
          ],
        },
        um('Aproximar e afastar', 'Roda do mouse'),
        um('Menu de contexto', 'Botão direito'),
        um('Marcar ponto rápido', 'Alt', 'clique'),
        um('Mover token 1 casa', 'Setas'),
      ],
    },
    {
      titulo: 'Ferramentas',
      coluna: 2,
      atalhos: [
        um('Mover', 'V'),
        um('Medir distância', 'M'),
        um('Marcar ponto para todos', 'P'),
        um('Molde de área', 'X'),
        ...ferramentas(false),
        // O C do jogador é a ficha; o do mestre, as Pistas.
        ...(mestre ? [] : [um('Minha ficha', 'C')]),
      ],
    },
    {
      titulo: 'Geral',
      coluna: 2,
      atalhos: [
        um('Desfazer última ação', 'Ctrl', 'Z'),
        um('Escrever no chat', '/'),
        um('Buscar ferramentas e cenas', 'Ctrl', 'K'),
        um('Atalhos do teclado', '?'),
        um('Modo Foco', 'H'),
        um('Sair ou fechar painel', 'Esc'),
      ],
    },
  ];
  if (!mestre) return secoes;
  return [
    ...secoes,
    { titulo: 'Combate', coluna: 1, atalhos: [um('Passar o turno', ']')] },
    {
      titulo: 'Mestre',
      coluna: 3,
      atalhos: [
        um('Escudo, numa nova guia', 'E'),
        ...ferramentas(true),
        um('Puxar câmera de todos', 'Shift', 'clique'),
      ],
    },
  ];
}

/** As seções agrupadas por coluna, na ordem; colunas vazias (o jogador não tem a 3ª) somem. */
export function colunasDoGuia(secoes: readonly SecaoDeAtalhos[]): SecaoDeAtalhos[][] {
  return ([1, 2, 3] as const)
    .map((c) => secoes.filter((s) => s.coluna === c))
    .filter((coluna) => coluna.length > 0);
}
