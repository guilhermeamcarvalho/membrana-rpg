// Catálogo de itens prontos de Ordem 2 · Livro de Regras da Mesa v1.2 (Cap. 3, pp. 17–20;
// Cap. 6, pp. 46–47). Todo mestre recebe esta lista em "Meus itens" uma vez só, para editar,
// excluir ou entregar às fichas do caso. Cada item traz a estrutura que a mesa usa (issue 239):
// ações (atacar, curar, efeito, rolar, ligar/desligar), cargas, efeitos passivos e maldição.
import type { DadoDoItem, EstruturaDoItem } from '../schemas/itens.ts';

export interface ItemPronto extends EstruturaDoItem {
  nome: string;
  categoria: string;
  espacos: number;
  descricao: string;
  dados: DadoDoItem[];
}

/**
 * A versão do catálogo: sobe quando entram itens novos, para os mestres que já receberam a lista
 * ganharem só os novos. 1: as armas da tabela do Cap. 3 que faltavam. 2: um kit de componentes
 * por elemento (Cap. 6).
 */
export const VERSAO_DO_CATALOGO = 2;

/** Em que versão do catálogo cada item entrou, pelo nome; os que não estão aqui, desde o começo. */
export const VERSAO_DOS_ITENS_PRONTOS: Readonly<Record<string, number>> = {
  'Besta de caça / Balestra': 1,
  'Fuzil de caça / Espingarda': 1,
  Submetralhadora: 1,
  'Disparador de dardos': 1,
  'Kit de componentes (Sangue)': 2,
  'Kit de componentes (Morte)': 2,
  'Kit de componentes (Conhecimento)': 2,
  'Kit de componentes (Energia)': 2,
};

export const ITENS_PRONTOS: readonly ItemPronto[] = [
  // Luz e utilidades (primeiro item mantém categoria "Luz", 1 espaço)
  {
    nome: 'Lanterna',
    categoria: 'Luz',
    espacos: 1,
    descricao: 'Cat. 0. Ilumina até alcance curto (9 m). Presa ao corpo, conta como item vestido.',
    dados: [],
    passivo: { luzQuadrados: 6 },
    acoes: [{ tipo: 'alternar', nome: 'Acender / Apagar' }],
  },
  {
    nome: 'Isqueiro',
    categoria: 'Luz',
    espacos: 0,
    descricao: 'Cat. 0 (Desprezível). Acende velas, papel e pavios.',
    dados: [],
    acoes: [{ tipo: 'alternar', nome: 'Acender / Apagar' }],
  },
  {
    nome: 'Óculos de visão térmica',
    categoria: 'Luz',
    espacos: 1,
    vestido: true,
    descricao: 'Cat. I. Vestido, anula penalidades por escuridão, fumaça e vegetação.',
    dados: [],
    acoes: [{ tipo: 'alternar', nome: 'Ligar / Desligar' }],
  },

  // Armas (Cap. 3, pp. 17–19)
  {
    nome: 'Faca / Canivete (Leve)',
    categoria: 'Armas',
    espacos: 1,
    descricao: 'Cat. 0 · Corpo a corpo · Discreta (+1 passo para esconder no corpo).',
    dados: [{ rotulo: 'Dano', expressao: 'RA+1' }],
    acoes: [
      {
        tipo: 'atacar',
        nome: 'Golpe',
        pericia: 'luta',
        alcance: 'corpo-a-corpo',
        dano: 'RA+1',
        propriedades: ['leve', 'discreta'],
      },
    ],
  },
  {
    nome: 'Facão / Porrete (Média)',
    categoria: 'Armas',
    espacos: 1,
    descricao: 'Cat. 0 · Corpo a corpo · Também machadinha, taco ou cajado.',
    dados: [{ rotulo: 'Dano', expressao: 'RA+2' }],
    acoes: [
      { tipo: 'atacar', nome: 'Golpe', pericia: 'luta', alcance: 'corpo-a-corpo', dano: 'RA+2' },
    ],
  },
  {
    nome: 'Espada / Katana (De guerra)',
    categoria: 'Armas',
    espacos: 1,
    descricao: 'Cat. I · Corpo a corpo · Precisa (+d6 de dano no sucesso crítico).',
    dados: [{ rotulo: 'Dano', expressao: 'RA+2' }],
    acoes: [
      {
        tipo: 'atacar',
        nome: 'Golpe',
        pericia: 'luta',
        alcance: 'corpo-a-corpo',
        dano: 'RA+2',
        propriedades: ['precisa'],
      },
    ],
  },
  {
    nome: 'Lança / Bordão (Longa)',
    categoria: 'Armas',
    espacos: 2,
    descricao: 'Cat. 0 · Alcance 2 quadrados · Duas mãos.',
    dados: [{ rotulo: 'Dano', expressao: 'RA+2' }],
    acoes: [
      {
        tipo: 'atacar',
        nome: 'Estocada',
        pericia: 'luta',
        alcance: '2-quadrados',
        dano: 'RA+2',
        propriedades: ['duas-maos'],
      },
    ],
  },
  {
    nome: 'Marreta / Montante (Pesada)',
    categoria: 'Armas',
    espacos: 2,
    descricao: 'Cat. I · Corpo a corpo · Duas mãos, Pesada (−1 passo na esquiva).',
    dados: [{ rotulo: 'Dano', expressao: 'RA+3' }],
    acoes: [
      {
        tipo: 'atacar',
        nome: 'Golpe',
        pericia: 'luta',
        alcance: 'corpo-a-corpo',
        dano: 'RA+3',
        propriedades: ['duas-maos', 'pesada'],
      },
    ],
  },
  {
    nome: 'Arco curto ou recurvo',
    categoria: 'Armas',
    espacos: 2,
    descricao: 'Cat. 0 · Alcance médio (30 m / 20 quadrados) · Duas mãos.',
    dados: [{ rotulo: 'Dano', expressao: 'RA+2' }],
    acoes: [
      {
        tipo: 'atacar',
        nome: 'Flecha',
        pericia: 'pontaria',
        alcance: 'medio',
        dano: 'RA+2',
        propriedades: ['duas-maos'],
      },
    ],
  },
  {
    nome: 'Besta de caça / Balestra',
    categoria: 'Armas',
    espacos: 2,
    descricao:
      'Cat. I · Alcance médio · Duas mãos, Recarga (recarregar é ação menor; não dá para atacar duas vezes seguidas sem ela).',
    dados: [{ rotulo: 'Dano', expressao: 'RA+3' }],
    cargas: { atual: 1, maxima: 1, recarga: 'municao' },
    acoes: [
      {
        tipo: 'atacar',
        nome: 'Virote',
        pericia: 'pontaria',
        alcance: 'medio',
        dano: 'RA+3',
        propriedades: ['duas-maos', 'recarga'],
        consomeCarga: true,
      },
    ],
  },
  {
    nome: 'Pistola / Revólver',
    categoria: 'Armas',
    espacos: 1,
    descricao: 'Cat. I · Alcance curto (9 m / 6 quadrados) · Barulho.',
    dados: [{ rotulo: 'Dano', expressao: 'RA+3' }],
    acoes: [
      {
        tipo: 'atacar',
        nome: 'Tiro',
        pericia: 'pontaria',
        alcance: 'curto',
        dano: 'RA+3',
        propriedades: ['barulho'],
      },
    ],
  },
  {
    nome: 'Escopeta',
    categoria: 'Armas',
    espacos: 2,
    descricao: 'Cat. I · Alcance curto · Duas mãos, Barulho, Dispersa (metade além do curto).',
    dados: [{ rotulo: 'Dano', expressao: 'RA+4' }],
    acoes: [
      {
        tipo: 'atacar',
        nome: 'Tiro',
        pericia: 'pontaria',
        alcance: 'curto',
        dano: 'RA+4',
        propriedades: ['duas-maos', 'barulho', 'dispersa'],
      },
    ],
  },
  {
    nome: 'Fuzil de caça / Espingarda',
    categoria: 'Armas',
    espacos: 2,
    descricao: 'Cat. I · Alcance médio (30 m / 20 quadrados) · Duas mãos, Barulho.',
    dados: [{ rotulo: 'Dano', expressao: 'RA+3' }],
    acoes: [
      {
        tipo: 'atacar',
        nome: 'Tiro',
        pericia: 'pontaria',
        alcance: 'medio',
        dano: 'RA+3',
        propriedades: ['duas-maos', 'barulho'],
      },
    ],
  },
  {
    nome: 'Submetralhadora',
    categoria: 'Armas',
    espacos: 1,
    descricao:
      'Cat. II · Alcance curto · Barulho, Automática (rajada: +d6 ao ataque; a arma fica sem munição até alguém gastar uma ação importante recarregando).',
    dados: [{ rotulo: 'Dano', expressao: 'RA+3' }],
    cargas: { atual: 1, maxima: 1, recarga: 'municao' },
    acoes: [
      {
        tipo: 'atacar',
        nome: 'Tiro',
        pericia: 'pontaria',
        alcance: 'curto',
        dano: 'RA+3',
        propriedades: ['barulho', 'automatica'],
      },
      {
        tipo: 'atacar',
        nome: 'Rajada',
        pericia: 'pontaria',
        alcance: 'curto',
        dano: 'RA+3',
        propriedades: ['barulho', 'automatica'],
        consomeCarga: true,
        rajada: true,
      },
    ],
  },
  {
    nome: 'Fuzil de assalto',
    categoria: 'Armas',
    espacos: 2,
    descricao:
      'Cat. II · Alcance médio · Duas mãos, Barulho, Automática (rajada: +d6 ao ataque; a arma fica sem munição até alguém gastar uma ação importante recarregando).',
    dados: [{ rotulo: 'Dano', expressao: 'RA+3' }],
    cargas: { atual: 1, maxima: 1, recarga: 'municao' },
    acoes: [
      {
        tipo: 'atacar',
        nome: 'Tiro',
        pericia: 'pontaria',
        alcance: 'medio',
        dano: 'RA+3',
        propriedades: ['duas-maos', 'barulho', 'automatica'],
      },
      {
        tipo: 'atacar',
        nome: 'Rajada',
        pericia: 'pontaria',
        alcance: 'medio',
        dano: 'RA+3',
        propriedades: ['duas-maos', 'barulho', 'automatica'],
        consomeCarga: true,
        rajada: true,
      },
    ],
  },
  {
    nome: 'Rifle de precisão',
    categoria: 'Armas',
    espacos: 2,
    descricao:
      'Cat. II · Alcance longo (90 m / 60 quadrados) · Duas mãos, Barulho, Mira (+1 passo mirando sem se mover).',
    dados: [{ rotulo: 'Dano', expressao: 'RA+4' }],
    acoes: [
      {
        tipo: 'atacar',
        nome: 'Tiro',
        pericia: 'pontaria',
        alcance: 'longo',
        dano: 'RA+4',
        // Mirar é uma opção do ataque (ação menor antes do tiro), não um ataque à parte.
        propriedades: ['duas-maos', 'barulho', 'mira'],
      },
    ],
  },
  {
    nome: 'Disparador de dardos',
    categoria: 'Armas',
    espacos: 1,
    descricao:
      'Cat. I · Alcance curto · Sonífero: não causa dano. Quem perder o teste oposto faz Vigor DT 10: se falhar, dorme até o fim da cena; se passar, fica Exposto por 1 rodada. Cinco dardos por carga.',
    dados: [],
    cargas: { atual: 5, maxima: 5, recarga: 'municao' },
    acoes: [
      {
        tipo: 'atacar',
        nome: 'Dardo',
        pericia: 'pontaria',
        alcance: 'curto',
        propriedades: ['sonifero'],
        consomeCarga: true,
      },
    ],
  },

  // Proteções (Cap. 3, p. 19)
  {
    nome: 'Jaqueta de couro',
    categoria: 'Proteções',
    espacos: 1,
    vestido: true,
    descricao: 'Cat. 0 · Redução de dano 1 (vestida; não reduz rituais, fogo, veneno ou queda).',
    dados: [],
    passivo: { protecao: 1 },
  },
  {
    nome: 'Escudo',
    categoria: 'Proteções',
    espacos: 2,
    descricao:
      'Cat. 0 · Redução de dano +1 (3 ao bloquear) · Ocupa uma mão; soma 1 a qualquer outra proteção; com a reação Bloquear, reduz 3 nesse golpe.',
    dados: [],
    passivo: { escudo: true },
  },
  {
    nome: 'Colete leve',
    categoria: 'Proteções',
    espacos: 2,
    vestido: true,
    descricao: 'Cat. I · Redução de dano 2 · Vestido; −1 passo em Furtividade.',
    dados: [],
    passivo: { protecao: 2, penalidades: [{ periciaId: 'furtividade', passos: 1 }] },
  },
  {
    nome: 'Colete tático (Proteção pesada)',
    categoria: 'Proteções',
    espacos: 5,
    vestido: true,
    descricao:
      'Cat. II · Redução de dano 3 · Vestido (leva uma cena); −1 passo em Furtividade e Acrobacia (inclusive esquiva).',
    dados: [],
    passivo: {
      protecao: 3,
      penalidades: [
        { periciaId: 'furtividade', passos: 1 },
        { periciaId: 'acrobacia', passos: 1 },
      ],
    },
  },

  // Ferramentas e utensílios (Cap. 3, pp. 19–20)
  {
    nome: 'Utensílio',
    categoria: 'Ferramentas',
    espacos: 1,
    descricao:
      'Cat. 0 · Objeto com função clara (binóculo, notebook, pé de cabra, gravador). Empunhado, dá +d4 em uma perícia definida (exceto Luta e Pontaria).',
    dados: [{ rotulo: 'Bônus', expressao: 'd4' }],
    acoes: [{ tipo: 'rolar', nome: 'Bônus', expressao: 'd4' }],
  },
  {
    nome: 'Vestimenta',
    categoria: 'Ferramentas',
    espacos: 1,
    vestido: true,
    descricao:
      'Cat. I · Roupa com função (botas de escalada, terno caro, camuflagem). Vestida, dá +d4 em uma perícia (exceto Luta e Pontaria).',
    dados: [{ rotulo: 'Bônus', expressao: 'd4' }],
    acoes: [{ tipo: 'rolar', nome: 'Bônus', expressao: 'd4' }],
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
    acoes: [{ tipo: 'alternar', nome: 'Lanterna do celular' }],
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
    cargas: { atual: 1, maxima: 1, recarga: 'consumivel' },
    acoes: [
      {
        tipo: 'curar',
        nome: 'Aplicar',
        recurso: 'pv',
        formula: 'd6+2',
        alvo: 'aliado',
        consomeCarga: true,
      },
    ],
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
    cargas: { atual: 1, maxima: 1, recarga: 'consumivel' },
    acoes: [
      {
        tipo: 'curar',
        nome: 'Socorrer',
        recurso: 'pv',
        formula: 'd6+2',
        alvo: 'aliado',
        melhoria: { periciaId: 'medicina', dt: 7, formula: '2d6+2' },
        consomeCarga: true,
      },
    ],
  },
  {
    nome: 'Bebida forte / Café / Calmante',
    categoria: 'Cura',
    espacos: 1,
    descricao: 'Cat. 0 · Ação importante, uso único. Recupera d6 + 2 PD.',
    dados: [{ rotulo: 'Cura PD', expressao: 'd6+2' }],
    cargas: { atual: 1, maxima: 1, recarga: 'consumivel' },
    acoes: [
      {
        tipo: 'curar',
        nome: 'Beber',
        recurso: 'pd',
        formula: 'd6+2',
        alvo: 'si',
        consomeCarga: true,
      },
    ],
  },
  {
    nome: 'Adrenalina injetável',
    categoria: 'Cura',
    espacos: 1,
    descricao: 'Cat. I · Ação importante, uso único. Quem está morrendo volta a 1 PV e acorda.',
    dados: [],
    cargas: { atual: 1, maxima: 1, recarga: 'consumivel' },
    acoes: [
      { tipo: 'curar', nome: 'Injetar', recurso: 'acordar', alvo: 'aliado', consomeCarga: true },
    ],
  },

  // Táticos e explosivos (Cap. 3, p. 20)
  {
    nome: 'Spray de pimenta',
    categoria: 'Táticos',
    espacos: 1,
    descricao:
      'Cat. 0 · Alvo ao lado faz Vigor DT 10. Se falhar, não enxerga por d4 rodadas. Um uso.',
    dados: [{ rotulo: 'Rodadas', expressao: 'd4' }],
    cargas: { atual: 1, maxima: 1, recarga: 'consumivel' },
    acoes: [
      {
        tipo: 'efeito',
        nome: 'Borrifar',
        alvo: 'unico',
        alcance: 'corpo-a-corpo',
        resistencia: { periciaId: 'vigor', dt: 10 },
        condicao: { condicaoId: 'cego', duracao: 'd4 rodadas' },
        consomeCarga: true,
      },
    ],
  },
  {
    nome: 'Taser',
    categoria: 'Táticos',
    espacos: 1,
    descricao:
      'Cat. 0 · Ataque corpo a corpo sem dano. Quem perder faz Vigor DT 10: Paralisado 1 rodada e Caído (falha crítica: desmaia até o fim da cena). 1 carga por cena.',
    dados: [],
    cargas: { atual: 1, maxima: 1, recarga: 'cena' },
    acoes: [
      {
        tipo: 'efeito',
        nome: 'Choque',
        alvo: 'unico',
        alcance: 'corpo-a-corpo',
        resistencia: { periciaId: 'vigor', dt: 10 },
        condicao: { condicaoId: 'paralisado', duracao: '1 rodada' },
        consomeCarga: true,
      },
    ],
  },
  {
    nome: 'Granada de fumaça',
    categoria: 'Táticos',
    espacos: 1,
    descricao:
      'Cat. 0 · Raio de 3 quadrados em alcance curto. Cobre de fumaça por 3 rodadas: ninguém enxerga dentro nem através.',
    dados: [],
    cargas: { atual: 1, maxima: 1, recarga: 'consumivel' },
    acoes: [
      {
        tipo: 'efeito',
        nome: 'Lançar',
        alvo: 'area',
        alcance: 'curto',
        raioQuadrados: 3,
        consomeCarga: true,
      },
    ],
  },
  {
    nome: 'Granada de fragmentação',
    categoria: 'Táticos',
    espacos: 1,
    descricao:
      'Cat. I · Raio de 3 quadrados em alcance curto. 3d6 de dano; Acrobacia DT 10 reduz à metade.',
    dados: [{ rotulo: 'Dano', expressao: '3d6' }],
    cargas: { atual: 1, maxima: 1, recarga: 'consumivel' },
    acoes: [
      {
        tipo: 'efeito',
        nome: 'Lançar',
        alvo: 'area',
        alcance: 'curto',
        raioQuadrados: 3,
        resistencia: { periciaId: 'acrobacia', dt: 10, metade: true },
        dano: '3d6',
        consomeCarga: true,
      },
    ],
  },

  // Ocultismo e itens amaldiçoados (Cap. 6, pp. 42, 46–47)
  {
    nome: 'Kit de componentes (Sangue)',
    categoria: 'Ocultismo',
    espacos: 1,
    descricao:
      'Cat. 0 · Velas, ossos, cobre ou giz preparados para Sangue. Sem o kit do elemento (e sem afinidade), o ritual de Sangue custa +1 PD.',
    dados: [],
    componentes: 'sangue',
  },
  {
    nome: 'Kit de componentes (Morte)',
    categoria: 'Ocultismo',
    espacos: 1,
    descricao:
      'Cat. 0 · Velas, ossos, cobre ou giz preparados para Morte. Sem o kit do elemento (e sem afinidade), o ritual de Morte custa +1 PD.',
    dados: [],
    componentes: 'morte',
  },
  {
    nome: 'Kit de componentes (Conhecimento)',
    categoria: 'Ocultismo',
    espacos: 1,
    descricao:
      'Cat. 0 · Velas, ossos, cobre ou giz preparados para Conhecimento. Sem o kit do elemento (e sem afinidade), o ritual de Conhecimento custa +1 PD.',
    dados: [],
    componentes: 'conhecimento',
  },
  {
    nome: 'Kit de componentes (Energia)',
    categoria: 'Ocultismo',
    espacos: 1,
    descricao:
      'Cat. 0 · Velas, ossos, cobre ou giz preparados para Energia. Sem o kit do elemento (e sem afinidade), o ritual de Energia custa +1 PD.',
    dados: [],
    componentes: 'energia',
  },
  {
    nome: 'Faca sedenta (Amaldiçoado · Sangue)',
    categoria: 'Ocultismo',
    espacos: 1,
    descricao:
      'Cat. III · Arma leve (RA+2, Sangue). Maldição: em cada cena em que não ferir ninguém, você perde 1 PD.',
    dados: [{ rotulo: 'Dano', expressao: 'RA+2' }],
    acoes: [
      {
        tipo: 'atacar',
        nome: 'Golpe',
        pericia: 'luta',
        alcance: 'corpo-a-corpo',
        dano: 'RA+2',
        elemento: 'sangue',
        propriedades: ['leve'],
      },
    ],
    maldicao: {
      gatilho: 'fim-da-cena',
      descricao: 'Em cada cena em que não ferir ninguém, você perde 1 PD.',
      danoPd: 1,
    },
  },
  {
    nome: 'Lente da verdade (Amaldiçoado · Conhecimento)',
    categoria: 'Ocultismo',
    espacos: 1,
    descricao:
      'Cat. III · Utensílio: +d6 em Percepção e Pesquisa ao investigar pontos de interesse. Maldição: a cada uso, Disciplina DT 7 ou sofre 1 de dano mental.',
    dados: [{ rotulo: 'Bônus', expressao: 'd6' }],
    acoes: [{ tipo: 'rolar', nome: 'Bônus', expressao: 'd6' }],
    maldicao: {
      gatilho: 'ao-usar',
      descricao: 'A cada uso, Disciplina DT 7 ou sofre 1 de dano mental.',
      periciaId: 'disciplina',
      dt: 7,
      danoPd: 1,
    },
  },
];
