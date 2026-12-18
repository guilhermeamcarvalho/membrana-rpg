// Conjuntos de mapas prontos já conectados por hierarquia e passagens ida-e-volta (#232).
// Arquivo separado de `prontos.ts` para não ser sobrescrito por `node design/prontos/gerar.mjs`.
import type { IconeDaPassagem, TipoDeCena } from '../schemas/mesa.ts';
import { MAPAS_PRONTOS } from './prontos.ts';

export type MapaProntoId = (typeof MAPAS_PRONTOS)[number]['id'];

export interface CenaDoConjunto {
  chave: string;
  mapaId: MapaProntoId;
  nome?: string;
  tipo?: TipoDeCena;
  pai?: string;
  comecarComBreu?: boolean;
  nevoaInicial?: number;
}

export interface PassagemDoConjunto {
  de: string;
  para: string;
  rotulo?: string;
  rotuloVolta?: string;
  icone?: IconeDaPassagem;
  iconeVolta?: IconeDaPassagem;
  bidirecional?: boolean;
  trancadaOpcional?: boolean;
  oculta?: boolean;
  posDe?: { fx: number; fy: number };
  posPara?: { fx: number; fy: number };
}

export interface ConjuntoDeMapas {
  id: string;
  nome: string;
  descricao: string;
  cenas: readonly CenaDoConjunto[];
  passagens: readonly PassagemDoConjunto[];
}

export const CONJUNTOS_DE_MAPAS: readonly ConjuntoDeMapas[] = [
  {
    id: 'conjunto:residencia-suspeita',
    nome: 'Residência suspeita',
    descricao: 'Casa abandonada ligada ao porão por uma escada (tranca opcional).',
    cenas: [
      { chave: 'casa', mapaId: 'mapa:casa', nome: 'Casa abandonada', tipo: 'tatico' },
      {
        chave: 'porao',
        mapaId: 'mapa:porao',
        nome: 'Porão',
        tipo: 'tatico',
        pai: 'casa',
        comecarComBreu: true,
        nevoaInicial: 35,
      },
    ],
    passagens: [
      {
        de: 'casa',
        para: 'porao',
        rotulo: 'Escada para o porão',
        rotuloVolta: 'Subir para a casa',
        icone: 'escada',
        iconeVolta: 'escada',
        bidirecional: true,
        trancadaOpcional: true,
        posDe: { fx: 0.72, fy: 0.34 },
        posPara: { fx: 0.18, fy: 0.22 },
      },
    ],
  },
  {
    id: 'conjunto:paroquia',
    nome: 'Paróquia e arredores',
    descricao: 'Rua à noite conectada à Igreja, e os fundos da Igreja ligados ao Cemitério.',
    cenas: [
      { chave: 'rua', mapaId: 'mapa:rua', nome: 'Rua da paróquia', tipo: 'exploracao' },
      { chave: 'igreja', mapaId: 'mapa:igreja', nome: 'Igreja', tipo: 'tatico', pai: 'rua' },
      {
        chave: 'cemiterio',
        mapaId: 'mapa:cemiterio',
        nome: 'Cemitério',
        tipo: 'tatico',
        pai: 'igreja',
        nevoaInicial: 40,
      },
    ],
    passagens: [
      {
        de: 'rua',
        para: 'igreja',
        rotulo: 'Entrada da Igreja',
        rotuloVolta: 'Sair para a rua',
        icone: 'entrada',
        iconeVolta: 'saida',
        bidirecional: true,
        posDe: { fx: 0.5, fy: 0.3 },
        posPara: { fx: 0.5, fy: 0.85 },
      },
      {
        de: 'igreja',
        para: 'cemiterio',
        rotulo: 'Fundos para o cemitério',
        rotuloVolta: 'Voltar para a Igreja',
        icone: 'porta',
        iconeVolta: 'porta',
        bidirecional: true,
        trancadaOpcional: true,
        posDe: { fx: 0.84, fy: 0.22 },
        posPara: { fx: 0.18, fy: 0.78 },
      },
    ],
  },
  {
    id: 'conjunto:quarteirao-urbano',
    nome: 'Quarteirão urbano',
    descricao: 'Rua à noite com acessos diretos para Delegacia, Ala 13 do hospital e Biblioteca.',
    cenas: [
      { chave: 'rua', mapaId: 'mapa:rua', nome: 'Rua do centro', tipo: 'exploracao' },
      {
        chave: 'delegacia',
        mapaId: 'mapa:delegacia',
        nome: 'Delegacia',
        tipo: 'tatico',
        pai: 'rua',
      },
      {
        chave: 'hospital',
        mapaId: 'mapa:hospital',
        nome: 'Ala 13 do hospital',
        tipo: 'tatico',
        pai: 'rua',
      },
      {
        chave: 'biblioteca',
        mapaId: 'mapa:biblioteca',
        nome: 'Biblioteca',
        tipo: 'tatico',
        pai: 'rua',
      },
    ],
    passagens: [
      {
        de: 'rua',
        para: 'delegacia',
        rotulo: 'Delegacia',
        rotuloVolta: 'Sair para a rua',
        icone: 'entrada',
        iconeVolta: 'saida',
        bidirecional: true,
        posDe: { fx: 0.22, fy: 0.32 },
        posPara: { fx: 0.5, fy: 0.85 },
      },
      {
        de: 'rua',
        para: 'hospital',
        rotulo: 'Ala 13 do hospital',
        rotuloVolta: 'Sair para a rua',
        icone: 'entrada',
        iconeVolta: 'saida',
        bidirecional: true,
        posDe: { fx: 0.5, fy: 0.32 },
        posPara: { fx: 0.5, fy: 0.85 },
      },
      {
        de: 'rua',
        para: 'biblioteca',
        rotulo: 'Biblioteca',
        rotuloVolta: 'Sair para a rua',
        icone: 'entrada',
        iconeVolta: 'saida',
        bidirecional: true,
        posDe: { fx: 0.78, fy: 0.32 },
        posPara: { fx: 0.5, fy: 0.85 },
      },
    ],
  },
  {
    id: 'conjunto:noite-na-periferia',
    nome: 'Noite na periferia',
    descricao: 'Rua à noite conectada à Estação de metrô (escada) e à Rádio, 2º andar.',
    cenas: [
      { chave: 'rua', mapaId: 'mapa:rua', nome: 'Avenida na periferia', tipo: 'exploracao' },
      {
        chave: 'metro',
        mapaId: 'mapa:metro',
        nome: 'Estação de metrô',
        tipo: 'tatico',
        pai: 'rua',
        comecarComBreu: true,
      },
      {
        chave: 'radio',
        mapaId: 'mapa:radio',
        nome: 'Rádio, 2º andar',
        tipo: 'tatico',
        pai: 'rua',
      },
    ],
    passagens: [
      {
        de: 'rua',
        para: 'metro',
        rotulo: 'Escada do metrô',
        rotuloVolta: 'Subir para a rua',
        icone: 'escada',
        iconeVolta: 'escada',
        bidirecional: true,
        posDe: { fx: 0.28, fy: 0.72 },
        posPara: { fx: 0.22, fy: 0.25 },
      },
      {
        de: 'rua',
        para: 'radio',
        rotulo: 'Entrada da rádio',
        rotuloVolta: 'Descer para a rua',
        icone: 'entrada',
        iconeVolta: 'saida',
        bidirecional: true,
        trancadaOpcional: true,
        posDe: { fx: 0.74, fy: 0.28 },
        posPara: { fx: 0.2, fy: 0.82 },
      },
    ],
  },
];

export function acharConjuntoDeMapas(id: string): ConjuntoDeMapas | undefined {
  return CONJUNTOS_DE_MAPAS.find((c) => c.id === id);
}
