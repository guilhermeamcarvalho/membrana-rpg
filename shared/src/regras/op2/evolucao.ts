// Evolução (Cap. 5, pp. 33–39): limites por nível, caminhos de perfil, preço do NEX e caminhos
// paranormais de Ordem 2 · Livro de Regras da Mesa v1.2.
import type { PerfilOp2 } from '../../schemas/ficha-op2.ts';
import type { Dado } from '../dados.ts';

export interface LimiteDeNivel {
  nivel: number;
  xpParaSubir: number | null;
  periciaMaxima: Dado;
  atributoMaximo: Dado;
  ganhaAtributo: boolean;
  ganhaCaminho: boolean;
}

/** Tabela de níveis de 1 a 10 (Cap. 5, pp. 33–34). */
export const TABELA_NIVEIS_OP2: readonly LimiteDeNivel[] = [
  {
    nivel: 1,
    xpParaSubir: 30,
    periciaMaxima: 'd8',
    atributoMaximo: 'd10',
    ganhaAtributo: false,
    ganhaCaminho: false,
  },
  {
    nivel: 2,
    xpParaSubir: 60,
    periciaMaxima: 'd8',
    atributoMaximo: 'd10',
    ganhaAtributo: false,
    ganhaCaminho: false,
  },
  {
    nivel: 3,
    xpParaSubir: 90,
    periciaMaxima: 'd10',
    atributoMaximo: 'd10',
    ganhaAtributo: false,
    ganhaCaminho: false,
  },
  {
    nivel: 4,
    xpParaSubir: 120,
    periciaMaxima: 'd10',
    atributoMaximo: 'd10',
    ganhaAtributo: true,
    ganhaCaminho: true,
  },
  {
    nivel: 5,
    xpParaSubir: 150,
    periciaMaxima: 'd10',
    atributoMaximo: 'd10',
    ganhaAtributo: false,
    ganhaCaminho: false,
  },
  {
    nivel: 6,
    xpParaSubir: 180,
    periciaMaxima: 'd12',
    atributoMaximo: 'd12',
    ganhaAtributo: false,
    ganhaCaminho: false,
  },
  {
    nivel: 7,
    xpParaSubir: 210,
    periciaMaxima: 'd12',
    atributoMaximo: 'd12',
    ganhaAtributo: true,
    ganhaCaminho: true,
  },
  {
    nivel: 8,
    xpParaSubir: 240,
    periciaMaxima: 'd12',
    atributoMaximo: 'd12',
    ganhaAtributo: false,
    ganhaCaminho: false,
  },
  {
    nivel: 9,
    xpParaSubir: 270,
    periciaMaxima: 'd12',
    atributoMaximo: 'd12',
    ganhaAtributo: false,
    ganhaCaminho: false,
  },
  {
    nivel: 10,
    xpParaSubir: null,
    periciaMaxima: 'd12',
    atributoMaximo: 'd12',
    ganhaAtributo: true,
    ganhaCaminho: true,
  },
];

/** Os ids dos 9 caminhos de perfil, na ordem do livro: a ficha guarda um deles (ou nenhum). */
export const IDS_DOS_CAMINHOS_DE_PERFIL = [
  'insistente',
  'aniquilador',
  'tropa-de-choque',
  'estrategista',
  'comandante-de-campo',
  'socorrista',
  'sentinela',
  'atirador-de-elite',
  'infiltrador',
] as const;
export type CaminhoDePerfilId = (typeof IDS_DOS_CAMINHOS_DE_PERFIL)[number];

export interface CaminhoDePerfil {
  id: CaminhoDePerfilId;
  perfil: PerfilOp2;
  nome: string;
  resumo: string;
  habilidades: readonly { nivel: 4 | 7 | 10; nome: string; regra: string }[];
}

/** Os 9 caminhos de perfil (3 por perfil — Cap. 5, pp. 34–36). */
export const CAMINHOS_DE_PERFIL_OP2: readonly CaminhoDePerfil[] = [
  {
    id: 'insistente',
    perfil: 'executor',
    nome: 'Insistente',
    resumo: 'Quem não desiste.',
    habilidades: [
      {
        nivel: 4,
        nome: 'Insistência',
        regra:
          'Uma vez por cena, quando falhar em um teste, gaste 1 PD para rolar de novo e ficar com o novo resultado. A primeira falha ainda enche o Ímpeto.',
      },
      {
        nivel: 7,
        nome: 'Ímpeto transbordante',
        regra:
          'Sua barra de Ímpeto passa a ter 4 espaços. Nova opção: gaste 2 espaços para fazer uma ação importante extra nesta rodada.',
      },
      {
        nivel: 10,
        nome: 'Imparável',
        regra:
          'Uma vez por sessão, quando chegaria a 0 PV, fique com 1 PV e encha a barra de Ímpeto.',
      },
    ],
  },
  {
    id: 'aniquilador',
    perfil: 'executor',
    nome: 'Aniquilador',
    resumo: 'Uma arma, levada ao limite.',
    habilidades: [
      {
        nivel: 4,
        nome: 'A favorita',
        regra:
          'Escolha uma arma que você carrega. Com ela, o dano sobe +1, ela ocupa 1 espaço a menos (mínimo 0) e nunca se perde numa falha crítica. Trocar de favorita leva um interlúdio.',
      },
      {
        nivel: 7,
        nome: 'Técnica secreta',
        regra:
          'Quando acerta com a favorita, gaste 2 PD e escolha: +d6 de dano; o alvo fica Caído; ou o mesmo dano atinge outro inimigo ao lado do alvo.',
      },
      {
        nivel: 10,
        nome: 'Máquina de matar',
        regra:
          'Uma vez por rodada, quando acerta com a favorita, o dano usa a soma dos dois dados do teste em vez da RA.',
      },
    ],
  },
  {
    id: 'tropa-de-choque',
    perfil: 'executor',
    nome: 'Tropa de choque',
    resumo: 'O escudo do grupo.',
    habilidades: [
      {
        nivel: 4,
        nome: 'Casca grossa',
        regra: '+4 PV máximos agora, e +1 PV a cada nível daqui em diante.',
      },
      {
        nivel: 7,
        nome: 'Cai dentro',
        regra:
          'Quando um inimigo ao seu alcance ataca um aliado, gaste 1 PD: o ataque passa a ser contra você, e você reage normalmente. Uma vez por rodada.',
      },
      {
        nivel: 10,
        nome: 'Inquebrável',
        regra:
          'Enquanto estiver com menos da metade dos PV, sua proteção sobe +2 e você recebe +1 passo nos testes de Vigor.',
      },
    ],
  },
  {
    id: 'estrategista',
    perfil: 'analista',
    nome: 'Estrategista',
    resumo: 'Quem prepara o terreno.',
    habilidades: [
      {
        nivel: 4,
        nome: 'Preparação',
        regra:
          'Quando enche o Plano, um aliado que possa te ouvir recebe +d4 no próximo teste: você avisa o que deu errado.',
      },
      {
        nivel: 7,
        nome: 'Leitura do padrão',
        regra:
          'Uma vez por cena, depois de ver um inimigo agir, pergunte ao mestre o que ele fará na próxima rodada ou qual é uma fraqueza dele. A resposta é verdadeira.',
      },
      {
        nivel: 10,
        nome: 'Plano perfeito',
        regra:
          'Gaste 3 espaços de Plano: você e até dois aliados recebem +1 passo em todos os testes até o fim da rodada seguinte.',
      },
    ],
  },
  {
    id: 'comandante-de-campo',
    perfil: 'analista',
    nome: 'Comandante de campo',
    resumo: 'Quem coordena.',
    habilidades: [
      {
        nivel: 4,
        nome: 'Inspirar confiança',
        regra:
          'Uma vez por rodada, quando um aliado que você vê falhar em um teste, gaste 1 PD: ele rola de novo e fica com o melhor.',
      },
      {
        nivel: 7,
        nome: 'Brecha na guarda',
        regra:
          'Uma vez por rodada, quando um aliado causa dano a um inimigo, gaste 2 PD: outro aliado ao lado desse inimigo faz um ataque contra ele agora, sem gastar ação.',
      },
      {
        nivel: 10,
        nome: 'Oficial comandante',
        regra:
          'Uma vez por cena, gaste a ação e 4 PD: cada aliado que possa te ouvir faz uma ação importante extra, na hora, na ordem que vocês quiserem.',
      },
    ],
  },
  {
    id: 'socorrista',
    perfil: 'analista',
    nome: 'Socorrista',
    resumo: 'Quem mantém todos de pé.',
    habilidades: [
      {
        nivel: 4,
        nome: 'Paramédico',
        regra: 'Gaste a ação e 2 PD: um aliado ao seu lado recupera 2d6 PV, sem teste.',
      },
      {
        nivel: 7,
        nome: 'Resgate',
        regra:
          'Uma vez por rodada, ir até um aliado com 0 PV é uma ação menor, mesmo que você já tenha se movido. Enquanto estiver ao lado dele, os ataques contra ele precisam passar por você (Cai dentro automático, sem custo).',
      },
      {
        nivel: 10,
        nome: 'Reanimação',
        regra:
          'Uma vez por cena, gaste a ação e 4 PD num aliado que morreu nesta rodada ou na anterior: ele volta com 1 PV e Inconsciente até o fim da cena.',
      },
    ],
  },
  {
    id: 'sentinela',
    perfil: 'vigilante',
    nome: 'Sentinela',
    resumo: 'Quem nunca é pego desprevenido.',
    habilidades: [
      {
        nivel: 4,
        nome: 'Sexto sentido',
        regra:
          'Você nunca fica Surpreendido. Quando um aliado ao seu lado ficaria, você pode avisar, e ele também não fica.',
      },
      {
        nivel: 7,
        nome: 'Contra-ataque',
        regra:
          'Quando vence uma esquiva, gaste 1 espaço de Reflexo para causar dano igual à sua RB em quem te atacou.',
      },
      {
        nivel: 10,
        nome: 'Sempre um passo à frente',
        regra:
          'Sua barra de Reflexo passa a ter 4 espaços, e a ação fora do turno custa 2 espaços em vez de 3.',
      },
    ],
  },
  {
    id: 'atirador-de-elite',
    perfil: 'vigilante',
    nome: 'Atirador de elite',
    resumo: 'Um tiro, um alvo.',
    habilidades: [
      {
        nivel: 4,
        nome: 'Mira de elite',
        regra:
          'Toda arma de disparo ou arremesso tem a propriedade Mira para você, e mirar também dá +1 de dano.',
      },
      {
        nivel: 7,
        nome: 'Disparo letal',
        regra: 'Depois de mirar, gaste 1 PD: o tiro causa +d6 de dano.',
      },
      {
        nivel: 10,
        nome: 'Atirar para matar',
        regra: 'Num sucesso crítico com Pontaria, o dano ignora a proteção e dobra.',
      },
    ],
  },
  {
    id: 'infiltrador',
    perfil: 'vigilante',
    nome: 'Infiltrador',
    resumo: 'Ninguém viu, ninguém ouviu.',
    habilidades: [
      {
        nivel: 4,
        nome: 'Gatuno',
        regra:
          '+1 passo em Atletismo e Acrobacia para escalar, saltar e se espremer, e mover-se em silêncio não reduz seu deslocamento.',
      },
      {
        nivel: 7,
        nome: 'Ataque furtivo',
        regra:
          'Ao atacar um alvo Surpreendido, Exposto ou que não te viu, some +d6 ao dano. Soma com o Golpe furtivo do Explorador.',
      },
      {
        nivel: 10,
        nome: 'Assassinar',
        regra:
          'Uma vez por cena, como ação menor, gaste 3 PD e marque um alvo que não te viu. Se o acertar ainda nesta rodada, o dano dobra.',
      },
    ],
  },
];

/** Os três caminhos de um perfil. */
export const caminhosDoPerfil = (perfil: PerfilOp2): readonly CaminhoDePerfil[] =>
  CAMINHOS_DE_PERFIL_OP2.filter((c) => c.perfil === perfil);

/** O caminho segue com o personagem: dá a habilidade de cada nível 4, 7 e 10 já alcançado. */
export const habilidadesDoCaminho = (id: CaminhoDePerfilId, nivel: number) =>
  CAMINHOS_DE_PERFIL_OP2.filter((c) => c.id === id).flatMap((c) =>
    c.habilidades.filter((h) => h.nivel <= nivel),
  );

/** Os ids dos 5 caminhos paranormais, na ordem do livro: a ficha guarda um deles (ou nenhum). */
export const IDS_DOS_CAMINHOS_PARANORMAIS = [
  'conduite',
  'flagelador',
  'graduado',
  'intuitivo',
  'lamina-paranormal',
] as const;
export type CaminhoParanormalId = (typeof IDS_DOS_CAMINHOS_PARANORMAIS)[number];

export interface CaminhoParanormal {
  id: CaminhoParanormalId;
  nome: string;
  resumo: string;
  passos: readonly { passo: 1 | 2 | 3; nexMinimo: 2 | 4 | 6; nome: string; regra: string }[];
}

/** Os 5 caminhos paranormais (Cap. 5, pp. 38–39). Abertos a qualquer perfil via Transcender. */
export const CAMINHOS_PARANORMAIS_OP2: readonly CaminhoParanormal[] = [
  {
    id: 'conduite',
    nome: 'Conduíte',
    resumo: 'Quem molda o ritual.',
    passos: [
      {
        passo: 1,
        nexMinimo: 2,
        nome: 'Ampliar ritual',
        regra:
          'Ao conjurar, gaste +2 PD e escolha: o alcance sobe uma categoria ou o número de alvos dobra.',
      },
      {
        passo: 2,
        nexMinimo: 4,
        nome: 'Acelerar ritual',
        regra:
          'Uma vez por rodada, gaste +3 PD para conjurar como ação menor um ritual que pediria a ação importante.',
      },
      {
        passo: 3,
        nexMinimo: 6,
        nome: 'Anular ritual',
        regra:
          'Quando for alvo de um ritual, gaste PD igual ao custo dele e faça Emoção + Ocultismo contra o total de quem conjurou. Se vencer, o ritual não tem efeito em ninguém.',
      },
    ],
  },
  {
    id: 'flagelador',
    nome: 'Flagelador',
    resumo: 'Quem paga com o corpo.',
    passos: [
      {
        passo: 1,
        nexMinimo: 2,
        nome: 'Poder do flagelo',
        regra:
          'Você pode pagar o custo dos seus rituais com PV em vez de PD, à razão de 2 PV por PD.',
      },
      {
        passo: 2,
        nexMinimo: 4,
        nome: 'Abraçar a dor',
        regra: 'Uma vez por rodada, quando sofrer dano de PV, recupere 1 PD.',
      },
      {
        passo: 3,
        nexMinimo: 6,
        nome: 'Absorver agonia',
        regra:
          'Quando um ritual seu derrubar um inimigo, recupere PD igual ao dobro do círculo do ritual.',
      },
    ],
  },
  {
    id: 'graduado',
    nome: 'Graduado',
    resumo: 'Quem estuda tudo.',
    passos: [
      {
        passo: 1,
        nexMinimo: 2,
        nome: 'Saber ampliado',
        regra:
          'Aprenda agora um ritual extra de 1º círculo. Sempre que aprender um ritual daqui em diante, aprenda também outro de círculo menor.',
      },
      {
        passo: 2,
        nexMinimo: 4,
        nome: 'Grimório',
        regra:
          'Você escreve um livro com até 3 rituais que não conhece, de círculos que poderia aprender. Com o livro na mão, conjura-os gastando uma ação importante a mais. Escrever um ritual novo nele leva um interlúdio.',
      },
      {
        passo: 3,
        nexMinimo: 6,
        nome: 'Rituais eficientes',
        regra:
          'Ao conjurar, o teste de Emoção + Ocultismo que define a DT dos seus rituais recebe +1 passo.',
      },
    ],
  },
  {
    id: 'intuitivo',
    nome: 'Intuitivo',
    resumo: 'Quem não se quebra.',
    passos: [
      {
        passo: 1,
        nexMinimo: 2,
        nome: 'Mente sã',
        regra: '+1 passo em Disciplina contra efeitos paranormais e dano mental.',
      },
      {
        passo: 2,
        nexMinimo: 4,
        nome: 'Presença poderosa',
        regra: 'Some +d4 ao teste de Emoção + Ocultismo que define a DT dos seus rituais.',
      },
      {
        passo: 3,
        nexMinimo: 6,
        nome: 'Inabalável',
        regra:
          'Todo dano mental e todo dano de rituais e poderes paranormais que você sofre cai 2.',
      },
    ],
  },
  {
    id: 'lamina-paranormal',
    nome: 'Lâmina paranormal',
    resumo: 'Quem luta com o ritual na mão.',
    passos: [
      {
        passo: 1,
        nexMinimo: 2,
        nome: 'Lâmina maldita',
        regra:
          'Aprenda o ritual Amaldiçoar arma. Para você, ele custa 1 PD a menos, e com a arma amaldiçoada você pode atacar com Emoção + Ocultismo no lugar de Físico + Luta.',
      },
      {
        passo: 2,
        nexMinimo: 4,
        nome: 'Gladiador paranormal',
        regra: 'Uma vez por rodada, quando acertar um ataque corpo a corpo, recupere 1 PD.',
      },
      {
        passo: 3,
        nexMinimo: 6,
        nome: 'Conjuração marcial',
        regra:
          'Uma vez por rodada, depois de conjurar um ritual com a ação importante, faça também um ataque corpo a corpo como ação menor.',
      },
    ],
  },
];

/** O preço do NEX (Cap. 5, p. 38). */
export const PRECO_DO_NEX_OP2 = [
  { faixa: '1–2', efeito: 'Nada visível. Sonhos estranhos, de vez em quando.' },
  {
    faixa: '3–4',
    efeito:
      'Pessoas comuns sentem algo errado em você: −1 passo em Persuasão com quem não conhece o paranormal. Você pode escolher uma afinidade (Cap. 6).',
  },
  {
    faixa: '5–6',
    efeito:
      'O paranormal te nota: criaturas escolhem você como alvo quando podem. Cada transcendência nova pede Disciplina DT 10; se falhar, você perde d4 PD máximos.',
  },
  {
    faixa: '7 ou mais',
    efeito:
      'Uma marca física do seu elemento aparece e não some. Você recebe +1 passo contra dano mental, mas animais fogem de você e crianças choram.',
  },
] as const;
