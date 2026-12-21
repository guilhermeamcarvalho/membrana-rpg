// O caso de demonstração (/demo): quatro investigadores, ameaças com ficha no Escudo, dois mapas
// ligados por um alçapão, salas no breu, névoa, pontos de interesse com desafios, pistas em todos os
// estados e o dossiê já começado. Serve para testar o sistema inteiro sem montar nada à mão.
import { and, eq, inArray } from 'drizzle-orm';
import {
  comRecursosCheios,
  esquemaFichaOp2,
  esquemaItemDoMestre,
  esquemaNotasDoEscudo,
  fichaNova,
  ID_OP2,
  ITENS_PRONTOS,
  migrarFicha,
  modeloPadraoDoEscudo,
  type AreaDeNevoa,
  type AreaDoBreu,
  type Dado,
  type DesafioDoPoi,
  type FichaOp2,
  type InformacaoDoPoi,
  type ItemDaFicha,
  type PericiaOp2,
  type PerfilOp2,
  type QuadroDePistas,
} from '@membrana/shared';
import type { Banco } from '../../db/index.ts';
import {
  campaigns,
  caseObjectives,
  characters,
  clueBoards,
  clueHolders,
  clues,
  gmItems,
  gmNotes,
  maps,
  memberships,
  pois,
  props,
  rooms,
  tokens,
} from '../../db/schema.ts';
import { proximoNumero } from '../campanhas/dados.ts';

export type Transacao = Parameters<Parameters<Banco['transaction']>[0]>[0];

export const ID_CAMPANHA_DEMO = 'cmp_demo_radio';
const ID_MAPA_RADIO = 'map_demo_radio';
const ID_MAPA_PORAO = 'map_demo_porao';

/** As contas de jogador da demo: cada uma joga com um personagem. */
export type ChaveDoJogadorDemo = 'jogador' | 'jogador2' | 'jogador3' | 'jogador4';

/* ---------- Personagens ---------- */

interface PersonagemDemo {
  id: string;
  dono: ChaveDoJogadorDemo;
  /** Onde o token começa no mapa da rádio (no corredor). */
  x: number;
  y: number;
  ficha: () => FichaOp2;
}

export interface MoldeDaFicha {
  nome: string;
  nivel: number;
  perfil: PerfilOp2;
  ocupacao: string;
  idade: number;
  origem: string;
  atributos: FichaOp2['atributos'];
  pericias: Partial<Record<PericiaOp2, Dado>>;
  itens: ItemDaFicha[];
  anotacoes: string;
  impeto?: number;
  /** Quanto falta para o máximo: um personagem já ferido ou abalado ao começar. */
  pvPerdido?: number;
  pdPerdido?: number;
  condicoes?: string[];
  aptidoes?: FichaOp2['aptidoes'];
  marcas?: string[];
  xp?: number;
}

export function montarFicha(m: MoldeDaFicha): FichaOp2 {
  const base = fichaNova({ nome: m.nome, nivel: m.nivel, perfil: m.perfil, ocupacao: m.ocupacao });
  const cheia = comRecursosCheios({
    ...base,
    idade: m.idade,
    origem: m.origem,
    atributos: m.atributos,
    pericias: { ...base.pericias, ...m.pericias },
    itens: m.itens,
    anotacoes: m.anotacoes,
    impeto: m.impeto ?? base.impeto,
    condicoes: m.condicoes ?? [],
    aptidoes: m.aptidoes ?? [],
    marcas: m.marcas ?? [],
    xp: m.xp ?? 0,
  });
  return esquemaFichaOp2.parse({
    ...cheia,
    pv: Math.max(0, cheia.pv - (m.pvPerdido ?? 0)),
    pd: Math.max(0, cheia.pd - (m.pdPerdido ?? 0)),
  });
}

/**
 * Um item do catálogo, com a estrutura toda (ações, cargas, passivo, maldição): é o que a aba Itens
 * da mesa usa (issue 240). `extra` liga o que muda na ficha, como `equipado`.
 */
export function doCatalogo(
  nome: string,
  id: string,
  extra: Partial<ItemDaFicha> = {},
): ItemDaFicha {
  const pronto = ITENS_PRONTOS.find((i) => i.nome === nome);
  if (!pronto) throw new Error(`Item do catálogo não encontrado: ${nome}`);
  const { dados, ...resto } = pronto;
  return { id, ...resto, ...(dados.length > 0 && { dados }), ...extra };
}

export const PERSONAGENS_DEMO: readonly PersonagemDemo[] = [
  {
    id: 'chr_demo_clara',
    dono: 'jogador',
    x: 360,
    y: 800,
    ficha: () =>
      montarFicha({
        nome: 'Clara Mendes',
        nivel: 1,
        perfil: 'analista',
        ocupacao: 'Acadêmico',
        idade: 27,
        origem: 'Jornalista investigativa',
        atributos: { fisico: 'd6', mente: 'd8', emocao: 'd6' },
        pericias: { percepcao: 'd6', pesquisa: 'd8', ocultismo: 'd6', persuasao: 'd6' },
        itens: [
          doCatalogo('Faca / Canivete (Leve)', 'faca', { equipado: true }),
          doCatalogo('Colete leve', 'colete', { equipado: true }),
          doCatalogo('Lanterna', 'lanterna', { equipado: true }),
          doCatalogo('Kit de primeiros socorros', 'kit'),
          {
            // Item do mestre só com dados: a aba Itens mostra o botão de rolar.
            id: 'gravador',
            nome: 'Gravador de bolso',
            descricao: 'Grava vozes, e às vezes o que não devia estar lá.',
            espacos: 1,
            dados: [{ rotulo: 'Interferência', expressao: 'd6' }],
          },
        ],
        anotacoes:
          'Analista de proteção e pesquisa: teste o Plano, a Pesquisa, o colete (Furtividade −1) e o kit com Medicina.',
      }),
  },
  {
    id: 'chr_demo_rafael',
    dono: 'jogador2',
    x: 520,
    y: 800,
    ficha: () =>
      montarFicha({
        nome: 'Rafael Torres',
        nivel: 3,
        perfil: 'executor',
        ocupacao: 'Policial',
        idade: 38,
        origem: 'Delegacia do centro',
        atributos: { fisico: 'd8', mente: 'd6', emocao: 'd6' },
        pericias: { luta: 'd8', pontaria: 'd8', atletismo: 'd6', intimidacao: 'd6', vigor: 'd6' },
        itens: [
          doCatalogo('Pistola / Revólver', 'pistola', { equipado: true }),
          {
            // Item de antes da estrutura: a mesa ainda lê o dano escrito na descrição.
            id: 'cassetete',
            nome: 'Cassetete',
            descricao: 'Cat. 0 · Corpo a corpo · Dano: RA+2',
            espacos: 1,
          },
          doCatalogo('Escudo', 'escudo', { equipado: true }),
          doCatalogo('Taser', 'taser'),
          doCatalogo('Curativo / Pomada', 'curativo'),
          { id: 'algemas', nome: 'Algemas', descricao: 'Prendem um alvo agarrado.', espacos: 1 },
        ],
        anotacoes:
          'Executor ferido, com Ímpeto: teste Bloquear com o escudo, a pistola, o Taser (volta a cada cena) e o curativo.',
        impeto: 2,
        pvPerdido: 6,
        xp: 3,
      }),
  },
  {
    id: 'chr_demo_bia',
    dono: 'jogador3',
    x: 680,
    y: 800,
    ficha: () =>
      montarFicha({
        nome: 'Bia Okada',
        nivel: 2,
        perfil: 'vigilante',
        ocupacao: 'Atleta',
        idade: 24,
        origem: 'Clube de tiro da zona norte',
        atributos: { fisico: 'd8', mente: 'd6', emocao: 'd4' },
        pericias: {
          acrobacia: 'd8',
          atletismo: 'd8',
          pontaria: 'd6',
          furtividade: 'd6',
          percepcao: 'd6',
        },
        itens: [
          doCatalogo('Escopeta', 'escopeta', { equipado: true }),
          doCatalogo('Fuzil de assalto', 'fuzil'),
          doCatalogo('Jaqueta de couro', 'jaqueta', { equipado: true }),
          doCatalogo('Bebida forte / Café / Calmante', 'bebida'),
          doCatalogo('Adrenalina injetável', 'adrenalina'),
        ],
        anotacoes:
          'Vigilante abalada, abaixo da metade do PD (Perturbada): teste a Dispersa, a Rajada (gasta munição) e a bebida para o PD.',
        pdPerdido: 6,
        condicoes: ['abalado'],
        marcas: ['Insônia'],
      }),
  },
  {
    id: 'chr_demo_joaquim',
    dono: 'jogador4',
    x: 840,
    y: 800,
    ficha: () =>
      montarFicha({
        nome: 'Joaquim Vidal',
        nivel: 2,
        perfil: 'analista',
        ocupacao: 'Ocultista',
        idade: 61,
        origem: 'Seminário abandonado',
        atributos: { fisico: 'd4', mente: 'd8', emocao: 'd8' },
        pericias: { ocultismo: 'd8', disciplina: 'd8', intuicao: 'd6', pesquisa: 'd6', luta: 'd4' },
        itens: [
          doCatalogo('Lança / Bordão (Longa)', 'lanca', { equipado: true }),
          doCatalogo('Arco curto ou recurvo', 'arco'),
          doCatalogo('Spray de pimenta', 'spray'),
          doCatalogo('Lente da verdade (Amaldiçoado · Conhecimento)', 'lente'),
          {
            id: 'giz',
            nome: 'Giz e velas rituais',
            descricao: 'Para desenhar e fechar círculos.',
            espacos: 1,
          },
        ],
        anotacoes: 'Ocultista sangrando, com NEX: teste Ocultismo no porão e a arma Longa.',
        condicoes: ['sangrando'],
        aptidoes: [{ area: 'Latim', dado: 'd6' }],
      }),
  },
];

export const IDS_DOS_PERSONAGENS_DEMO = PERSONAGENS_DEMO.map((p) => p.id);

/* ---------- Escudo do mestre ---------- */

function notasDoEscudo(): ReturnType<typeof modeloPadraoDoEscudo> {
  return esquemaNotasDoEscudo.parse({
    regras: modeloPadraoDoEscudo().regras,
    ameacas: [
      {
        id: 'amc_demo_cultista',
        titulo: 'Cultista de vigia',
        texto: 'Guarda o Estúdio A. Foge se ficar com menos da metade do PV.',
        ficha: {
          fisico: 'd6',
          mente: 'd4',
          emocao: 'd6',
          acrobacia: 'd6',
          luta: 'd6',
          pontaria: 'd4',
          percepcao: 'd6',
          pvMax: 7,
          ataques: 'Faca: Luta, Dano: RA+1',
          patamar: 'capanga',
        },
      },
      {
        id: 'amc_demo_tecnico',
        titulo: 'Técnico possuído',
        texto: 'Escondido na sala técnica, no meio da névoa. Ataca quem tocar no transmissor.',
        ficha: {
          fisico: 'd8',
          mente: 'd6',
          emocao: 'd4',
          acrobacia: 'd6',
          luta: 'd8',
          pontaria: 'd6',
          vigor: 'd8',
          pvMax: 14,
          rd: 1,
          ataques:
            'Chave inglesa: Luta, Dano: RA+2 · Faísca da mesa: Pontaria, alcance curto, Dano: RA+2',
          patamar: 'tenente',
        },
      },
      {
        id: 'amc_demo_voz',
        titulo: 'A Voz da 88.7',
        texto: 'A criatura no círculo do porão. Some quando o transmissor for desligado.',
        ficha: {
          fisico: 'd10',
          mente: 'd8',
          emocao: 'd10',
          acrobacia: 'd8',
          luta: 'd10',
          pontaria: 'd8',
          percepcao: 'd8',
          disciplina: 'd10',
          pvMax: 22,
          rd: 2,
          ataques:
            'Garras de estática: Luta, Dano: RA+3 · Grito na frequência: alcance médio, Dano: RA+2, Dispersa',
          patamar: 'chefe',
        },
      },
      {
        id: 'amc_demo_arlindo',
        titulo: 'Seu Arlindo (vigia)',
        texto:
          'NPC sem ficha: sabe que a rádio fechou em 1998 e tem a chave do arquivo, mas só entrega se convencido (Persuasão DT 8).',
        ficha: null,
      },
    ],
    relogios: [
      { id: 'rel_demo_333', titulo: 'A transmissão das 3h33', segmentos: 6, preenchidos: 2 },
      { id: 'rel_demo_policia', titulo: 'A polícia chega', segmentos: 4, preenchidos: 0 },
    ],
    segredos: [
      {
        id: 'seg_demo_voz',
        titulo: 'Quem é a Voz',
        texto: 'É o radialista que morreu na última transmissão, preso na frequência pelo ritual.',
        reveladoNaSessao: null,
      },
      {
        id: 'seg_demo_arlindo',
        titulo: 'O vigia sabe mais',
        texto: 'Seu Arlindo trancou o arquivo depois do incêndio e nunca mais abriu.',
        reveladoNaSessao: 'Sessão 1',
      },
    ],
    guia: {
      abertura:
        'São 3h20. A rádio está fechada há 26 anos, mas o rádio do carro de vocês acabou de pegar a 88.7.',
      roteiro: [
        { id: 'rot_demo_1', texto: 'Conversar com Seu Arlindo na recepção', feito: true },
        { id: 'rot_demo_2', texto: 'Examinar a mesa de som do Estúdio A', feito: false },
        { id: 'rot_demo_3', texto: 'Abrir o arquivo trancado (senha ou arrombar)', feito: false },
        { id: 'rot_demo_4', texto: 'Descer pelo alçapão até o porão', feito: false },
        { id: 'rot_demo_5', texto: 'Enfrentar a Voz no círculo ritual', feito: false },
      ],
    },
  });
}

/** Itens que o mestre cadastrou, para entregar às fichas pelo Escudo. */
function itensDoMestre(ownerId: string) {
  const itens = [
    {
      id: 'itm_demo_revolver',
      nome: 'Revólver do vigia',
      categoria: 'Armas',
      espacos: 1,
      descricao: 'Cat. I · Alcance curto (9 m / 6 quadrados) · Barulho.',
      dados: [{ rotulo: 'Dano', expressao: 'RA+3' }],
    },
    {
      id: 'itm_demo_kit',
      nome: 'Kit de primeiros socorros',
      categoria: 'Cura',
      espacos: 1,
      descricao: 'Estanca um sangramento e devolve PV.',
      dados: [{ rotulo: 'Cura', expressao: '2d4' }],
    },
    {
      id: 'itm_demo_chave',
      nome: 'Chave do arquivo',
      categoria: 'Objetos',
      espacos: 0,
      descricao: 'Abre o armário do arquivo sem teste.',
      dados: [],
    },
  ];
  return itens.map(({ id, ...item }) => ({ id, ownerId, ...esquemaItemDoMestre.parse(item) }));
}

export const IDS_DOS_ITENS_DEMO = ['itm_demo_revolver', 'itm_demo_kit', 'itm_demo_chave'];

/* ---------- Mapas ---------- */

const retangulo = (x: number, y: number, largura: number, altura: number) => ({
  tipo: 'retangulo' as const,
  x,
  y,
  largura,
  altura,
});

const canto = (x1: number, y1: number, x2: number, y2: number) => [
  { x: x1, y: y1 },
  { x: x2, y: y1 },
  { x: x2, y: y2 },
  { x: x1, y: y2 },
];

const BREU_DA_RADIO: AreaDoBreu[] = [
  { id: 'breu_demo_diretor', modo: 'cobrir', forma: retangulo(1680, 80, 640, 960) },
  { id: 'breu_demo_arquivo', modo: 'cobrir', forma: retangulo(80, 960, 800, 560) },
  { id: 'breu_demo_tecnica', modo: 'cobrir', forma: retangulo(880, 960, 800, 560) },
  { id: 'breu_demo_banheiro', modo: 'cobrir', forma: retangulo(1680, 1040, 640, 480) },
];

const NEVOA_DA_RADIO: AreaDeNevoa[] = [
  { id: 'nev_demo_tecnica', nivel: 45, forma: retangulo(880, 960, 800, 560) },
];

// O porão começa todo no escuro, menos a escada por onde se desce.
const BREU_DO_PORAO: AreaDoBreu[] = [
  { id: 'breu_demo_porao', modo: 'cobrir', forma: retangulo(0, 0, 1920, 1440) },
  { id: 'breu_demo_escada', modo: 'revelar', forma: retangulo(80, 80, 480, 320) },
];

const NEVOA_DO_PORAO: AreaDeNevoa[] = [
  {
    id: 'nev_demo_circulo',
    nivel: 70,
    forma: {
      tipo: 'poligono',
      pontos: [
        { x: 960, y: 480 },
        { x: 1180, y: 600 },
        { x: 1180, y: 840 },
        { x: 960, y: 960 },
        { x: 740, y: 840 },
        { x: 740, y: 600 },
      ],
    },
  },
];

const SALAS = [
  {
    id: 'rom_demo_recepcao',
    mapId: ID_MAPA_RADIO,
    nome: 'Recepção',
    area: canto(80, 80, 800, 640),
    notasMestre: 'Seu Arlindo cochila no sofá. A cadeira gira sozinha às 3h33.',
  },
  {
    id: 'rom_demo_estudio_a',
    mapId: ID_MAPA_RADIO,
    nome: 'Estúdio A',
    area: canto(800, 80, 1680, 640),
    notasMestre: 'A mesa de som ainda tem energia mesmo com o disjuntor desligado.',
  },
  {
    id: 'rom_demo_diretor',
    mapId: ID_MAPA_RADIO,
    nome: 'Sala do diretor',
    area: canto(1680, 80, 2320, 1040),
    notasMestre: 'Sangue seco perto da mesa redonda: o diretor foi o primeiro a ouvir a Voz.',
  },
  {
    id: 'rom_demo_corredor',
    mapId: ID_MAPA_RADIO,
    nome: 'Corredor',
    area: canto(80, 640, 1680, 960),
    notasMestre: 'Os investigadores começam aqui.',
  },
  {
    id: 'rom_demo_arquivo',
    mapId: ID_MAPA_RADIO,
    nome: 'Arquivo',
    area: canto(80, 960, 880, 1520),
    notasMestre: 'Os caixotes escondem o alçapão para o porão.',
  },
  {
    id: 'rom_demo_tecnica',
    mapId: ID_MAPA_RADIO,
    nome: 'Sala técnica',
    area: canto(880, 960, 1680, 1520),
    notasMestre: 'O transmissor verde liga sozinho. O Técnico possuído espera na névoa.',
  },
  {
    id: 'rom_demo_banheiro',
    mapId: ID_MAPA_RADIO,
    nome: 'Banheiro',
    area: canto(1680, 1040, 2320, 1520),
    notasMestre: 'A banheira está cheia de fitas derretidas.',
  },
  {
    id: 'rom_demo_porao',
    mapId: ID_MAPA_PORAO,
    nome: 'Porão',
    area: canto(80, 80, 1840, 1360),
    notasMestre: 'Úmido, com cheiro de fita queimada.',
  },
  {
    id: 'rom_demo_circulo',
    mapId: ID_MAPA_PORAO,
    nome: 'Círculo ritual',
    area: canto(720, 480, 1200, 960),
    notasMestre: 'Quem entra no círculo ouve a própria voz no rádio.',
  },
];

interface PoiDemo {
  id: string;
  mapId: string;
  roomId: string;
  numero: number;
  nome: string;
  descricao: string;
  x: number;
  y: number;
  informacoes: Omit<InformacaoDoPoi, 'id'>[];
  desafio: DesafioDoPoi;
  contextoMestre: string;
  destinoMapId?: string;
  oculto?: boolean;
}

const POIS: PoiDemo[] = [
  {
    id: 'poi_demo_mesa',
    mapId: ID_MAPA_RADIO,
    roomId: 'rom_demo_estudio_a',
    numero: 1,
    nome: 'Mesa de som',
    descricao: 'Console analógico coberto de poeira, mas com um LED vermelho piscando.',
    x: 1240,
    y: 370,
    informacoes: [
      {
        periciaId: 'percepcao',
        nivel: 6,
        texto: 'O fader do canal 3 está preso na posição máxima.',
      },
      {
        periciaId: 'tecnologia',
        nivel: 8,
        texto: 'Alguém ligou o console direto na rede, sem passar pelo disjuntor.',
      },
      {
        periciaId: 'pesquisa',
        nivel: 10,
        texto: 'Uma etiqueta sob o console anota a frequência 88.7 MHz e a hora 03:33.',
      },
    ],
    desafio: { tipo: 'hack', descricao: 'Reprogramar a mesa para cortar o sinal.', dt: 10 },
    contextoMestre: 'Quem mexer no fader 3 dispara o zumbido e acorda o Cultista de vigia.',
  },
  {
    id: 'poi_demo_armario',
    mapId: ID_MAPA_RADIO,
    roomId: 'rom_demo_arquivo',
    numero: 2,
    nome: 'Armário do arquivo',
    descricao: 'Armário de aço com cadeado de três dígitos.',
    x: 600,
    y: 1020,
    informacoes: [
      {
        periciaId: 'crime',
        nivel: 7,
        texto: 'O cadeado é barato: os dígitos gastos são o 3, o 3 e o 7.',
      },
    ],
    desafio: {
      tipo: 'tranca',
      descricao: 'Acertar a senha do cadeado ou arrombar o armário.',
      tranca: {
        dados: { quantidade: 3, faces: 6 },
        tentativasMaximas: 3,
        arrombar: { dt: 12, pa: 10 },
      },
    },
    contextoMestre: 'Dentro: a lista de funcionários de 1998, com o nome do radialista riscado.',
  },
  {
    id: 'poi_demo_alcapao',
    mapId: ID_MAPA_RADIO,
    roomId: 'rom_demo_arquivo',
    numero: 3,
    nome: 'Alçapão',
    descricao: 'Uma tampa de madeira no chão, debaixo dos caixotes.',
    x: 240,
    y: 1360,
    informacoes: [
      { periciaId: 'percepcao', nivel: 7, texto: 'Sai um ar frio pelas frestas da tampa.' },
    ],
    desafio: { tipo: 'arrombar', descricao: 'A tampa está pregada por dentro.', dt: 8 },
    contextoMestre: 'Leva ao porão: use "Ir para o mapa" quando abrirem.',
    destinoMapId: ID_MAPA_PORAO,
  },
  {
    id: 'poi_demo_sangue',
    mapId: ID_MAPA_RADIO,
    roomId: 'rom_demo_diretor',
    numero: 4,
    nome: 'Mancha de sangue',
    descricao: 'Sangue seco no assoalho, perto da mesa redonda.',
    x: 2120,
    y: 760,
    informacoes: [
      {
        periciaId: 'medicina',
        nivel: 7,
        texto: 'O sangue tem décadas; alguém sangrou muito aqui.',
      },
      { periciaId: 'ocultismo', nivel: 10, texto: 'O desenho da mancha imita o símbolo do porão.' },
    ],
    desafio: null,
    contextoMestre: 'Ponto escondido: revele quando entrarem na sala do diretor.',
    oculto: true,
  },
  {
    id: 'poi_demo_transmissor',
    mapId: ID_MAPA_RADIO,
    roomId: 'rom_demo_tecnica',
    numero: 5,
    nome: 'Transmissor',
    descricao: 'Um transmissor verde, ligado e quente, sem nenhum cabo de energia.',
    x: 1120,
    y: 1390,
    informacoes: [
      {
        periciaId: 'tecnologia',
        nivel: 7,
        texto: 'Não há como ele estar ligado: não tem válvulas.',
      },
      {
        periciaId: 'ocultismo',
        nivel: 10,
        texto: 'A Membrana está fina aqui: o som vem do outro lado.',
      },
    ],
    desafio: {
      tipo: 'sustentar',
      descricao: 'Segurar o botão de desligar enquanto a estática grita.',
      dt: 9,
    },
    contextoMestre: 'Desligar o transmissor tira 2 segmentos do relógio da transmissão.',
  },
  {
    id: 'poi_demo_circulo',
    mapId: ID_MAPA_PORAO,
    roomId: 'rom_demo_circulo',
    numero: 1,
    nome: 'Círculo ritual',
    descricao: 'Um pentagrama de sangue com um crânio no centro e quatro velas acesas.',
    x: 960,
    y: 720,
    informacoes: [
      { periciaId: 'ocultismo', nivel: 8, texto: 'É um ritual de Conhecimento: prende uma voz.' },
      {
        periciaId: 'ocultismo',
        nivel: 12,
        texto: 'Apagar as quatro velas na ordem certa desfaz o ritual.',
      },
    ],
    desafio: { tipo: 'alcancar', descricao: 'Chegar ao crânio sem pisar nas linhas.', dt: 8 },
    contextoMestre: 'A Voz da 88.7 ataca quem entrar no círculo.',
  },
  {
    id: 'poi_demo_livro',
    mapId: ID_MAPA_PORAO,
    roomId: 'rom_demo_circulo',
    numero: 2,
    nome: 'Livro aberto',
    descricao: 'Um caderno de capa dura aberto ao lado do círculo.',
    x: 848,
    y: 832,
    informacoes: [
      {
        periciaId: 'pesquisa',
        nivel: 7,
        texto: 'As últimas páginas listam as velas: norte, leste, sul, oeste.',
      },
    ],
    desafio: null,
    contextoMestre: 'É o diário do radialista (a pista está ao lado).',
  },
];

interface PistaDemo {
  id: string;
  mapId: string;
  titulo: string;
  texto: string;
  imagem: string;
  notaMestre: string;
  x: number;
  y: number;
  visivel: boolean;
  manterVisivel?: boolean;
  /** Já está no inventário de alguém (e se foi apresentada ao grupo). */
  com?: { personagemId: string; apresentada: boolean };
}

const PISTAS: PistaDemo[] = [
  {
    id: 'pst_demo_fita',
    mapId: ID_MAPA_RADIO,
    titulo: 'Fita cassete 33',
    texto: 'Etiqueta manuscrita: "Última gravação do radialista — não apagar".',
    imagem: 'pista:fita-cassete',
    notaMestre: 'Visível no mapa: qualquer um pode pegar.',
    x: 1340,
    y: 420,
    visivel: true,
    manterVisivel: true,
  },
  {
    id: 'pst_demo_carta',
    mapId: ID_MAPA_RADIO,
    titulo: 'Carta do diretor',
    texto: '"Se a 88.7 voltar a tocar, não abram o porão. Queimem as fitas."',
    imagem: 'pista:carta',
    notaMestre: 'Escondida: mostre quando revistarem a sala do diretor.',
    x: 1880,
    y: 840,
    visivel: false,
  },
  {
    id: 'pst_demo_recorte',
    mapId: ID_MAPA_RADIO,
    titulo: 'Recorte de jornal',
    texto: '"Incêndio fecha a Rádio 88.7; radialista desaparece" — 3 de março de 1998.',
    imagem: 'pista:recorte-jornal',
    notaMestre: 'Já com Clara e apresentada: aparece no quadro de pistas.',
    x: 440,
    y: 480,
    visivel: false,
    com: { personagemId: 'chr_demo_clara', apresentada: true },
  },
  {
    id: 'pst_demo_foto',
    mapId: ID_MAPA_RADIO,
    titulo: 'Fotografia da equipe',
    texto: 'A equipe da rádio em 1998. Um rosto foi riscado com caneta vermelha.',
    imagem: 'pista:fotografia',
    notaMestre: 'Já com Bia e apresentada.',
    x: 520,
    y: 480,
    visivel: false,
    com: { personagemId: 'chr_demo_bia', apresentada: true },
  },
  {
    id: 'pst_demo_cracha',
    mapId: ID_MAPA_RADIO,
    titulo: 'Crachá da rádio',
    texto: 'Crachá de "Técnico de som" com a foto queimada.',
    imagem: 'pista:cracha',
    notaMestre: 'Com Rafael, ainda não apresentada: teste o "Apresentar ao grupo".',
    x: 600,
    y: 480,
    visivel: false,
    com: { personagemId: 'chr_demo_rafael', apresentada: false },
  },
  {
    id: 'pst_demo_diario',
    mapId: ID_MAPA_PORAO,
    titulo: 'Diário do radialista',
    texto:
      '"Ela fala comigo pelo transmissor. Disse que, se eu a deixar entrar, nunca mais saio do ar."',
    imagem: 'pista:diario',
    notaMestre: 'No porão, ao lado do livro aberto.',
    x: 900,
    y: 880,
    visivel: false,
  },
  {
    id: 'pst_demo_amuleto',
    mapId: ID_MAPA_PORAO,
    titulo: 'Amuleto de estática',
    texto: 'Um pingente de cobre que zumbe perto de rádios.',
    imagem: 'pista:amuleto',
    notaMestre: 'Perto do corpo: protege 1 PD contra a Voz.',
    x: 1440,
    y: 1200,
    visivel: false,
  },
];

const ANOTACAO_DO_QUADRO = 'anot_demo_datas';

function quadroDePistas(autorId: string): QuadroDePistas {
  return {
    posicoes: {
      pst_demo_recorte: { x: 0.22, y: 0.3 },
      pst_demo_foto: { x: 0.62, y: 0.32 },
      [ANOTACAO_DO_QUADRO]: { x: 0.42, y: 0.7 },
    },
    ligacoes: [
      ['pst_demo_foto', 'pst_demo_recorte'],
      [ANOTACAO_DO_QUADRO, 'pst_demo_recorte'],
    ],
    anotacoes: [
      {
        id: ANOTACAO_DO_QUADRO,
        autorId,
        texto: 'A data do recorte bate com a da foto: 3 de março de 1998.',
      },
    ],
  };
}

/* ---------- Semeadura ---------- */

/** Ameaças e NPCs no mapa: o nome do token é o título no Escudo, como o combate procura. */
const NPCS = [
  {
    id: 'tok_demo_cultista',
    mapId: ID_MAPA_RADIO,
    nome: 'Cultista de vigia',
    imagem: 'npc:cultista',
    x: 1440,
    y: 280,
    oculto: false,
  },
  {
    id: 'tok_demo_tecnico',
    mapId: ID_MAPA_RADIO,
    nome: 'Técnico possuído',
    imagem: 'npc:possuido',
    x: 1360,
    y: 1200,
    oculto: true,
  },
  {
    id: 'tok_demo_arlindo',
    mapId: ID_MAPA_RADIO,
    nome: 'Seu Arlindo (vigia)',
    imagem: 'npc:seguranca',
    x: 440,
    y: 320,
    oculto: false,
  },
  {
    id: 'tok_demo_voz',
    mapId: ID_MAPA_PORAO,
    nome: 'A Voz da 88.7',
    imagem: 'npc:espectro',
    x: 960,
    y: 680,
    oculto: false,
  },
];

/**
 * Cria o caso demo inteiro. Só roda quando a campanha não existe: apaga antes os personagens e
 * itens demo que tenham sobrado, para recriar tudo do zero.
 */
export function semearCasoDemo(
  tx: Transacao,
  ids: { mestre: string } & Record<ChaveDoJogadorDemo, string>,
  agora: Date,
): void {
  tx.delete(characters).where(inArray(characters.id, IDS_DOS_PERSONAGENS_DEMO)).run();
  tx.delete(gmItems).where(inArray(gmItems.id, IDS_DOS_ITENS_DEMO)).run();

  tx.insert(campaigns)
    .values({
      id: ID_CAMPANHA_DEMO,
      numero: proximoNumero(tx),
      nome: 'Sinal na Frequência 88.7 (Demo)',
      gancho: 'Uma transmissão fantasma voltou a tocar no Estúdio A às 3h33.',
      tipoDePersonagens: 'Investigadores da Ordem',
      systemId: ID_OP2,
      tom: 'horror-investigativo',
      formato: 'one-shot',
      nivelInicial: 1,
      dadosFisicos: true,
      fichasVisiveis: true,
      criadoPor: ids.mestre,
    })
    .run();

  tx.insert(characters)
    .values(
      PERSONAGENS_DEMO.map((p) => ({
        id: p.id,
        ownerId: ids[p.dono],
        campaignId: ID_CAMPANHA_DEMO,
        systemId: ID_OP2,
        ficha: p.ficha(),
      })),
    )
    .run();

  tx.insert(memberships)
    .values([
      { campaignId: ID_CAMPANHA_DEMO, userId: ids.mestre, papel: 'mestre', entrouEm: agora },
      ...PERSONAGENS_DEMO.map((p) => ({
        campaignId: ID_CAMPANHA_DEMO,
        userId: ids[p.dono],
        papel: 'jogador' as const,
        characterId: p.id,
        entrouEm: agora,
      })),
    ])
    .run();

  tx.insert(maps)
    .values([
      {
        id: ID_MAPA_RADIO,
        campaignId: ID_CAMPANHA_DEMO,
        nome: 'Rádio, 2º andar',
        imagem: 'mapa:radio',
        largura: 2400,
        altura: 1600,
        grade: { celula: 80, deslocamentoX: 0, deslocamentoY: 0 },
        breu: BREU_DA_RADIO,
        nevoaAreas: NEVOA_DA_RADIO,
        ativo: true,
      },
      {
        id: ID_MAPA_PORAO,
        campaignId: ID_CAMPANHA_DEMO,
        nome: 'Porão da rádio',
        imagem: 'mapa:porao',
        largura: 1920,
        altura: 1440,
        grade: { celula: 80, deslocamentoX: 0, deslocamentoY: 0 },
        breu: BREU_DO_PORAO,
        nevoaAreas: NEVOA_DO_PORAO,
        ativo: false,
      },
    ])
    .run();

  tx.insert(tokens)
    .values([
      ...PERSONAGENS_DEMO.map((p) => ({
        id: p.id.replace(/^chr_/, 'tok_'),
        mapId: ID_MAPA_RADIO,
        characterId: p.id,
        nome: p.ficha().nome,
        imagem: null,
        x: p.x,
        y: p.y,
        tamanho: 1,
        oculto: false,
      })),
      ...NPCS.map((n) => ({ ...n, characterId: null, tamanho: 1 })),
    ])
    .run();

  tx.insert(props)
    .values([
      { mapId: ID_MAPA_RADIO, imagem: 'pronto:caixote', x: 280, y: 1320, rotacao: 12, ordem: 0 },
      { mapId: ID_MAPA_RADIO, imagem: 'pronto:caixote', x: 200, y: 1400, rotacao: -8, ordem: 1 },
    ])
    .run();

  tx.insert(rooms).values(SALAS).run();

  tx.insert(pois)
    .values(
      POIS.map(({ informacoes, desafio, destinoMapId, oculto, ...poi }) => ({
        ...poi,
        pericias: [...new Set(informacoes.map((i) => i.periciaId))].map((periciaId) => ({
          periciaId,
        })),
        informacoes: informacoes.map((info, i) => ({
          id: `inf_${poi.id}_${String(i + 1)}`,
          ...info,
        })),
        desafio,
        destinoMapId: destinoMapId ?? null,
        oculto: oculto ?? false,
      })),
    )
    .run();

  tx.insert(clues)
    .values(
      PISTAS.map(({ com, manterVisivel, ...pista }) => ({
        ...pista,
        tamanho: 1,
        manterVisivel: manterVisivel ?? false,
        descoberta: com !== undefined,
      })),
    )
    .run();

  const emIso = agora.toISOString();
  tx.insert(clueHolders)
    .values(
      PISTAS.flatMap((p) =>
        p.com
          ? [
              {
                clueId: p.id,
                characterId: p.com.personagemId,
                apresentada: p.com.apresentada,
                em: emIso,
              },
            ]
          : [],
      ),
    )
    .run();

  tx.insert(gmNotes).values({ campaignId: ID_CAMPANHA_DEMO, notas: notasDoEscudo() }).run();
  tx.insert(gmItems).values(itensDoMestre(ids.mestre)).run();

  tx.insert(caseObjectives)
    .values([
      {
        id: 'obj_demo_arlindo',
        campaignId: ID_CAMPANHA_DEMO,
        texto: 'Falar com o vigia, Seu Arlindo',
        feito: true,
      },
      {
        id: 'obj_demo_arquivo',
        campaignId: ID_CAMPANHA_DEMO,
        texto: 'Abrir o arquivo trancado',
        feito: false,
      },
      {
        id: 'obj_demo_voz',
        campaignId: ID_CAMPANHA_DEMO,
        texto: 'Descobrir quem transmite às 3h33',
        feito: false,
      },
    ])
    .run();

  tx.insert(clueBoards)
    .values({
      campaignId: ID_CAMPANHA_DEMO,
      quadro: quadroDePistas(ids.jogador),
      atualizadoEm: agora,
    })
    .run();
}

/**
 * O caso demo existe, mas foi semeado por uma versão anterior: falta algum dos personagens no
 * grupo (antes havia só a Clara). Quem entra recria o caso, em vez de cair num caso sem ele.
 */
export function casoDemoDesatualizado(db: Banco): boolean {
  const caso = db
    .select({ id: campaigns.id })
    .from(campaigns)
    .where(eq(campaigns.id, ID_CAMPANHA_DEMO))
    .get();
  if (!caso) return false;
  const noGrupo = db
    .select({ id: memberships.characterId })
    .from(memberships)
    .where(
      and(
        eq(memberships.campaignId, ID_CAMPANHA_DEMO),
        inArray(memberships.characterId, IDS_DOS_PERSONAGENS_DEMO),
      ),
    )
    .all();
  if (noGrupo.length < IDS_DOS_PERSONAGENS_DEMO.length) return true;
  // Demo de antes da issue 240: os itens sem ações não testam a aba Itens da mesa.
  const fichas = db
    .select({ ficha: characters.ficha })
    .from(characters)
    .where(inArray(characters.id, IDS_DOS_PERSONAGENS_DEMO))
    .all();
  return fichas.some((f) => !migrarFicha(f.ficha).itens.some((i) => i.acoes?.length));
}

/** Apaga o caso, os personagens e os itens do mestre da demo (a semeadura recria tudo). */
export function apagarCasoDemo(tx: Transacao): void {
  tx.delete(campaigns).where(eq(campaigns.id, ID_CAMPANHA_DEMO)).run();
  tx.delete(characters).where(inArray(characters.id, IDS_DOS_PERSONAGENS_DEMO)).run();
  tx.delete(gmItems).where(inArray(gmItems.id, IDS_DOS_ITENS_DEMO)).run();
}
