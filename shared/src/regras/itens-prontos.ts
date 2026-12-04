// Catálogo de itens prontos de Ordem 2 · Livro de Regras da Mesa v1.2 (Cap. 3, pp. 17–20;
// Cap. 6, pp. 46–47). Todo mestre recebe esta lista em "Meus itens" uma vez só, para editar,
// excluir ou entregar às fichas do caso.
import type { DadoDoItem } from '../schemas/itens.ts';

export interface ItemPronto {
  nome: string;
  categoria: string;
  espacos: number;
  descricao: string;
  dados: DadoDoItem[];
}

export const ITENS_PRONTOS: readonly ItemPronto[] = [
  // Luz e utilidades (primeiro item mantém categoria "Luz", 1 espaço)
  {
    nome: 'Lanterna',
    categoria: 'Luz',
    espacos: 1,
    descricao: 'Cat. 0. Ilumina até alcance curto (9 m). Presa ao corpo, conta como item vestido.',
    dados: [],
  },
  {
    nome: 'Isqueiro',
    categoria: 'Luz',
    espacos: 0,
    descricao: 'Cat. 0 (Desprezível). Acende velas, papel e pavios.',
    dados: [],
  },
  {
    nome: 'Óculos de visão térmica',
    categoria: 'Luz',
    espacos: 1,
    descricao: 'Cat. I. Vestido, anula penalidades por escuridão, fumaça e vegetação.',
    dados: [],
  },

  // Armas (Cap. 3, pp. 17–19)
  {
    nome: 'Faca / Canivete (Leve)',
    categoria: 'Armas',
    espacos: 1,
    descricao: 'Cat. 0 · Corpo a corpo · Discreta (+1 passo para esconder no corpo).',
    dados: [{ rotulo: 'Dano', expressao: 'RA+1' }],
  },
  {
    nome: 'Facão / Porrete (Média)',
    categoria: 'Armas',
    espacos: 1,
    descricao: 'Cat. 0 · Corpo a corpo · Também machadinha, taco ou cajado.',
    dados: [{ rotulo: 'Dano', expressao: 'RA+2' }],
  },
  {
    nome: 'Espada / Katana (De guerra)',
    categoria: 'Armas',
    espacos: 1,
    descricao: 'Cat. I · Corpo a corpo · Precisa (+d6 de dano no sucesso crítico).',
    dados: [{ rotulo: 'Dano', expressao: 'RA+2' }],
  },
  {
    nome: 'Lança / Bordão (Longa)',
    categoria: 'Armas',
    espacos: 2,
    descricao: 'Cat. 0 · Alcance 2 quadrados · Duas mãos.',
    dados: [{ rotulo: 'Dano', expressao: 'RA+2' }],
  },
  {
    nome: 'Marreta / Montante (Pesada)',
    categoria: 'Armas',
    espacos: 2,
    descricao: 'Cat. I · Corpo a corpo · Duas mãos, Pesada (−1 passo na esquiva).',
    dados: [{ rotulo: 'Dano', expressao: 'RA+3' }],
  },
  {
    nome: 'Arco curto ou recurvo',
    categoria: 'Armas',
    espacos: 2,
    descricao: 'Cat. 0 · Alcance médio (30 m / 20 quadrados) · Duas mãos.',
    dados: [{ rotulo: 'Dano', expressao: 'RA+2' }],
  },
  {
    nome: 'Pistola / Revólver',
    categoria: 'Armas',
    espacos: 1,
    descricao: 'Cat. I · Alcance curto (9 m / 6 quadrados) · Barulho.',
    dados: [{ rotulo: 'Dano', expressao: 'RA+3' }],
  },
  {
    nome: 'Escopeta',
    categoria: 'Armas',
    espacos: 2,
    descricao: 'Cat. I · Alcance curto · Duas mãos, Barulho, Dispersa (metade além do curto).',
    dados: [{ rotulo: 'Dano', expressao: 'RA+4' }],
  },
  {
    nome: 'Fuzil de assalto',
    categoria: 'Armas',
    espacos: 2,
    descricao:
      'Cat. II · Alcance médio · Duas mãos, Barulho, Automática (rajada: +d6 ao ataque, esvazia munição).',
    dados: [{ rotulo: 'Dano', expressao: 'RA+3' }],
  },
  {
    nome: 'Rifle de precisão',
    categoria: 'Armas',
    espacos: 2,
    descricao:
      'Cat. II · Alcance longo (90 m / 60 quadrados) · Duas mãos, Barulho, Mira (+1 passo mirando sem se mover).',
    dados: [{ rotulo: 'Dano', expressao: 'RA+4' }],
  },

  // Proteções (Cap. 3, p. 19)
  {
    nome: 'Jaqueta de couro',
    categoria: 'Proteções',
    espacos: 1,
    descricao: 'Cat. 0 · Redução de dano 1 (vestida; não reduz rituais, fogo, veneno ou queda).',
    dados: [],
  },
  {
    nome: 'Escudo',
    categoria: 'Proteções',
    espacos: 2,
    descricao:
      'Cat. 0 · Redução de dano +1 (3 ao bloquear) · Ocupa uma mão; soma 1 a qualquer outra proteção; com a reação Bloquear, reduz 3 nesse golpe.',
    dados: [],
  },
  {
    nome: 'Colete leve',
    categoria: 'Proteções',
    espacos: 2,
    descricao: 'Cat. I · Redução de dano 2 · Vestido; −1 passo em Furtividade.',
    dados: [],
  },
  {
    nome: 'Colete tático (Proteção pesada)',
    categoria: 'Proteções',
    espacos: 5,
    descricao:
      'Cat. II · Redução de dano 3 · Vestido (leva uma cena); −1 passo em Furtividade e Acrobacia (inclusive esquiva).',
    dados: [],
  },

  // Ferramentas e utensílios (Cap. 3, pp. 19–20)
  {
    nome: 'Utensílio',
    categoria: 'Ferramentas',
    espacos: 1,
    descricao:
      'Cat. 0 · Objeto com função clara (binóculo, notebook, pé de cabra, gravador). Empunhado, dá +d4 em uma perícia definida (exceto Luta e Pontaria).',
    dados: [{ rotulo: 'Bônus', expressao: 'd4' }],
  },
  {
    nome: 'Vestimenta',
    categoria: 'Ferramentas',
    espacos: 1,
    descricao:
      'Cat. I · Roupa com função (botas de escalada, terno caro, camuflagem). Vestida, dá +d4 em uma perícia (exceto Luta e Pontaria).',
    dados: [{ rotulo: 'Bônus', expressao: 'd4' }],
  },
  {
    nome: 'Kit de perícia',
    categoria: 'Ferramentas',
    espacos: 1,
    descricao:
      'Cat. 0 · Kit médico, gazuas ou kit de perícia criminal. Sem o kit necessário, −1 passo ou impossível.',
    dados: [],
  },
  {
    nome: 'Celular',
    categoria: 'Ferramentas',
    espacos: 1,
    descricao:
      'Cat. 0 · Lanterna fraca, câmera, mensagens e internet, se houver sinal. Pode servir de utensílio para Pesquisa.',
    dados: [],
  },
  {
    nome: 'Bandoleira',
    categoria: 'Ferramentas',
    espacos: 1,
    descricao:
      'Cat. 0 · Guarda até 4 itens pequenos. Uma vez por rodada, sacar ou guardar um deles não gasta ação.',
    dados: [],
  },

  // Cura (Cap. 3, p. 20)
  {
    nome: 'Curativo / Pomada',
    categoria: 'Cura',
    espacos: 1,
    descricao: 'Cat. 0 · Ação importante, uso único. Recupera d6 + 2 PV.',
    dados: [{ rotulo: 'Cura PV', expressao: 'd6+2' }],
  },
  {
    nome: 'Kit de primeiros socorros',
    categoria: 'Cura',
    espacos: 1,
    descricao:
      'Cat. 0 · Ação importante, uso único. Recupera d6 + 2 PV; com Medicina DT 7, recupera 2d6 + 2 PV.',
    dados: [
      { rotulo: 'Cura', expressao: 'd6+2' },
      { rotulo: 'Com Medicina', expressao: '2d6+2' },
    ],
  },
  {
    nome: 'Bebida forte / Café / Calmante',
    categoria: 'Cura',
    espacos: 1,
    descricao: 'Cat. 0 · Ação importante, uso único. Recupera d6 + 2 PD.',
    dados: [{ rotulo: 'Cura PD', expressao: 'd6+2' }],
  },
  {
    nome: 'Adrenalina injetável',
    categoria: 'Cura',
    espacos: 1,
    descricao: 'Cat. I · Ação importante, uso único. Quem está morrendo volta a 1 PV e acorda.',
    dados: [],
  },

  // Táticos e explosivos (Cap. 3, p. 20)
  {
    nome: 'Spray de pimenta',
    categoria: 'Táticos',
    espacos: 1,
    descricao:
      'Cat. 0 · Alvo ao lado faz Vigor DT 10. Se falhar, não enxerga por d4 rodadas. Um uso.',
    dados: [{ rotulo: 'Rodadas', expressao: 'd4' }],
  },
  {
    nome: 'Taser',
    categoria: 'Táticos',
    espacos: 1,
    descricao:
      'Cat. 0 · Ataque corpo a corpo sem dano. Quem perder faz Vigor DT 10: Paralisado 1 rodada e Caído (falha crítica: desmaia até o fim da cena). 1 carga por cena.',
    dados: [],
  },
  {
    nome: 'Granada de fumaça',
    categoria: 'Táticos',
    espacos: 1,
    descricao:
      'Cat. 0 · Raio de 3 quadrados em alcance curto. Cobre de fumaça por 3 rodadas: ninguém enxerga dentro nem através.',
    dados: [],
  },
  {
    nome: 'Granada de fragmentação',
    categoria: 'Táticos',
    espacos: 1,
    descricao:
      'Cat. I · Raio de 3 quadrados em alcance curto. 3d6 de dano; Acrobacia DT 10 reduz à metade.',
    dados: [{ rotulo: 'Dano', expressao: '3d6' }],
  },

  // Ocultismo e itens amaldiçoados (Cap. 6, pp. 42, 46–47)
  {
    nome: 'Kit de componentes ritualísticos',
    categoria: 'Ocultismo',
    espacos: 1,
    descricao:
      'Cat. 0 · Velas, ossos, cobre ou giz de um elemento. Sem o kit do elemento (e sem afinidade), o ritual custa +1 PD.',
    dados: [],
  },
  {
    nome: 'Faca sedenta (Amaldiçoado · Sangue)',
    categoria: 'Ocultismo',
    espacos: 1,
    descricao:
      'Cat. III · Arma leve (RA+2, Sangue). Maldição: em cada cena em que não ferir ninguém, você perde 1 PD.',
    dados: [{ rotulo: 'Dano', expressao: 'RA+2' }],
  },
  {
    nome: 'Lente da verdade (Amaldiçoado · Conhecimento)',
    categoria: 'Ocultismo',
    espacos: 1,
    descricao:
      'Cat. III · Utensílio: +d6 em Percepção e Pesquisa ao investigar pontos de interesse. Maldição: a cada uso, Disciplina DT 7 ou sofre 1 de dano mental.',
    dados: [{ rotulo: 'Bônus', expressao: 'd6' }],
  },
];
