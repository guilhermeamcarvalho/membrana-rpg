// Regras dos desafios de acesso (Cap. 4, pp. 26–27): tranca (destrancar e arrombar), hack
// (técnico e social), alcançar e sustentar.
import { ErroDeRegra, rolar, type Dado, type Rng } from '../dados.ts';

/** Padrão de porta comum no livro v1.1 (Cap. 4, p. 26). */
export const TENTATIVAS_MAXIMAS_PADRAO = 6;
/** PA padrão de porta comum no livro v1.1 (Cap. 4, p. 26). */
export const PA_ARROMBAR_PADRAO = 10;

export const FACES_DA_TRANCA = [4, 6, 8, 10, 12] as const;
export type FacesDaTranca = (typeof FACES_DA_TRANCA)[number];

export const TIPOS_DE_DESAFIO = [
  'tranca',
  'destrancar',
  'arrombar',
  'hack',
  'alcancar',
  'sustentar',
] as const;
export type TipoDeDesafio = (typeof TIPOS_DE_DESAFIO)[number];
export type TipoDeDesafioSimples = Exclude<TipoDeDesafio, 'tranca'>;

/** Fechaduras e obstáculos prontos (Cap. 4, p. 26). */
export const OBSTACULOS_OP2 = [
  {
    nome: 'Gaveta, cadeado barato',
    destrancar: '2d4',
    quantidade: 2,
    faces: 4 as FacesDaTranca,
    tentativasMaximas: 6,
    arrombarDt: 6,
    pa: 6,
  },
  {
    nome: 'Porta comum',
    destrancar: '2d6',
    quantidade: 2,
    faces: 6 as FacesDaTranca,
    tentativasMaximas: 6,
    arrombarDt: 7,
    pa: 10,
  },
  {
    nome: 'Porta reforçada, baú de ferro',
    destrancar: '3d6',
    quantidade: 3,
    faces: 6 as FacesDaTranca,
    tentativasMaximas: 8,
    arrombarDt: 8,
    pa: 16,
  },
  {
    nome: 'Cofre',
    destrancar: '3d8',
    quantidade: 3,
    faces: 8 as FacesDaTranca,
    tentativasMaximas: 10,
    arrombarDt: 10,
    pa: 25,
  },
  {
    nome: 'Porta de cofre de banco',
    destrancar: '4d8',
    quantidade: 4,
    faces: 8 as FacesDaTranca,
    tentativasMaximas: 12,
    arrombarDt: 13,
    pa: 40,
  },
] as const;

export interface ConfigDaTranca {
  dados: { quantidade: number; faces: FacesDaTranca };
  tentativasMaximas: number;
  arrombar: { dt: number; pa: number };
}

export interface TentativaDeTranca {
  palpite: number[];
  dicas: ('certo' | 'outroLugar' | 'errado')[];
  personagemId?: string;
}

export interface EstadoDaTranca {
  tipo: 'tranca';
  senha: number[];
  tentativasUsadas: number;
  emperrada: boolean;
  progressoArrombar: number;
  aberta: boolean;
  historico: TentativaDeTranca[];
}

export interface EstadoDoDesafioSimples {
  tipo: TipoDeDesafioSimples;
  tentativasUsadas: number;
  tentativasMaximas: number;
  progresso: number;
  meta: number;
  travado: boolean;
  resolvido: boolean;
  ultimaDica?: 'baixo' | 'alto' | 'exato';
}

export type EstadoDoDesafio = EstadoDaTranca | EstadoDoDesafioSimples;

export function ehEstadoDaTranca(
  estado: EstadoDoDesafio | null | undefined,
): estado is EstadoDaTranca {
  return estado?.tipo === 'tranca';
}

const TENTATIVAS_CRIME: Record<Dado, number> = {
  d4: 1,
  d6: 2,
  d8: 3,
  d10: 4,
  d12: 5,
};

/** Tentativas por rodada para Destrancar conforme o dado de Crime. */
export function tentativasDeDestrancar(dadoCrime: Dado): number {
  return TENTATIVAS_CRIME[dadoCrime];
}

/** Sorteia a combinação da tranca: `quantidade` dados de `faces` lados. */
export function sortearSenhaDaTranca(
  dados: { quantidade: number; faces: FacesDaTranca },
  rng: Rng,
): number[] {
  const dado: Dado = `d${String(dados.faces)}` as Dado;
  return Array.from({ length: dados.quantidade }, () => rolar(dado, rng));
}

export function criarEstadoDaTranca(config: ConfigDaTranca, rng: Rng): EstadoDaTranca {
  return {
    tipo: 'tranca',
    senha: sortearSenhaDaTranca(config.dados, rng),
    tentativasUsadas: 0,
    emperrada: false,
    progressoArrombar: 0,
    aberta: false,
    historico: [],
  };
}

export function sortearNovaSenhaDaTranca(
  atual: EstadoDaTranca,
  config: ConfigDaTranca,
  rng: Rng,
): EstadoDaTranca {
  return {
    ...atual,
    senha: sortearSenhaDaTranca(config.dados, rng),
    historico: [],
  };
}

export function abrirTrancaComChave(atual: EstadoDaTranca): EstadoDaTranca {
  return {
    ...atual,
    aberta: true,
  };
}

export function reiniciarTranca(
  atual: EstadoDaTranca,
  config: ConfigDaTranca,
  rng: Rng,
): EstadoDaTranca {
  return {
    ...atual,
    senha: sortearSenhaDaTranca(config.dados, rng),
    tentativasUsadas: 0,
    emperrada: false,
    progressoArrombar: 0,
    aberta: false,
    historico: [],
  };
}

export function criarEstadoDoDesafio(
  tipo: TipoDeDesafioSimples,
  opcoes: { tentativasMaximas?: number; meta?: number } = {},
): EstadoDoDesafioSimples {
  const tentativasMaximas = Math.max(1, opcoes.tentativasMaximas ?? TENTATIVAS_MAXIMAS_PADRAO);
  const meta = Math.max(1, opcoes.meta ?? (tipo === 'arrombar' ? PA_ARROMBAR_PADRAO : 1));
  return {
    tipo,
    tentativasUsadas: 0,
    tentativasMaximas,
    progresso: 0,
    meta,
    travado: false,
    resolvido: false,
  };
}

/** Aplica uma tentativa ao desafio; esgotar as tentativas trava o ponto até o mestre liberar. */
export function aplicarTentativaDeDesafio(
  atual: EstadoDoDesafioSimples,
  resultado: {
    sucesso: boolean;
    /** No arrombar, deve receber a RA do teste bem-sucedido. */
    valorObtido?: number;
    dica?: 'baixo' | 'alto' | 'exato';
  },
): EstadoDoDesafioSimples {
  if (atual.travado) {
    throw new ErroDeRegra('desafio', 'Este ponto está travado. Aguarde o mestre liberar.');
  }
  if (atual.resolvido) return atual;

  const tentativasUsadas = atual.tentativasUsadas + 1;
  const ganho = resultado.sucesso ? Math.max(1, resultado.valorObtido ?? 1) : 0;
  const progresso = Math.min(atual.meta, atual.progresso + ganho);
  const resolvido = atual.tipo === 'arrombar' ? progresso >= atual.meta : resultado.sucesso;
  const travado = !resolvido && tentativasUsadas >= atual.tentativasMaximas;

  return {
    ...atual,
    tentativasUsadas,
    progresso,
    resolvido,
    travado,
    ...(resultado.dica !== undefined && { ultimaDica: resultado.dica }),
  };
}

/** O mestre libera o ponto travado, zerando as tentativas usadas. */
export function liberarDesafio(atual: EstadoDoDesafioSimples): EstadoDoDesafioSimples {
  return {
    ...atual,
    tentativasUsadas: 0,
    travado: false,
  };
}
