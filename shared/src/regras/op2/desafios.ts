// Regras dos desafios de acesso (Cap. 4, pp. 26–27): destrancar, arrombar, hack (técnico e
// social), alcançar e sustentar.
import { ErroDeRegra, type Dado } from '../dados.ts';

/** Padrão de porta comum no livro v1.1 (Cap. 4, p. 26). */
export const TENTATIVAS_MAXIMAS_PADRAO = 6;
/** PA padrão de porta comum no livro v1.1 (Cap. 4, p. 26). */
export const PA_ARROMBAR_PADRAO = 10;

export const TIPOS_DE_DESAFIO = [
  'destrancar',
  'arrombar',
  'hack',
  'alcancar',
  'sustentar',
] as const;
export type TipoDeDesafio = (typeof TIPOS_DE_DESAFIO)[number];

/** Fechaduras e obstáculos prontos (Cap. 4, p. 26). */
export const OBSTACULOS_OP2 = [
  {
    nome: 'Gaveta, cadeado barato',
    destrancar: '2d4',
    tentativasMaximas: 6,
    arrombarDt: 6,
    pa: 6,
  },
  { nome: 'Porta comum', destrancar: '2d6', tentativasMaximas: 6, arrombarDt: 7, pa: 10 },
  {
    nome: 'Porta reforçada, baú de ferro',
    destrancar: '3d6',
    tentativasMaximas: 8,
    arrombarDt: 8,
    pa: 16,
  },
  { nome: 'Cofre', destrancar: '3d8', tentativasMaximas: 10, arrombarDt: 10, pa: 25 },
  {
    nome: 'Porta de cofre de banco',
    destrancar: '4d8',
    tentativasMaximas: 12,
    arrombarDt: 13,
    pa: 40,
  },
] as const;

export interface EstadoDoDesafio {
  tipo: TipoDeDesafio;
  tentativasUsadas: number;
  tentativasMaximas: number;
  progresso: number;
  meta: number;
  travado: boolean;
  resolvido: boolean;
  ultimaDica?: 'baixo' | 'alto' | 'exato';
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

export function criarEstadoDoDesafio(
  tipo: TipoDeDesafio,
  opcoes: { tentativasMaximas?: number; meta?: number } = {},
): EstadoDoDesafio {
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
  atual: EstadoDoDesafio,
  resultado: {
    sucesso: boolean;
    /** No arrombar, deve receber a RA do teste bem-sucedido. */
    valorObtido?: number;
    dica?: 'baixo' | 'alto' | 'exato';
  },
): EstadoDoDesafio {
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
export function liberarDesafio(atual: EstadoDoDesafio): EstadoDoDesafio {
  return {
    ...atual,
    tentativasUsadas: 0,
    travado: false,
  };
}
