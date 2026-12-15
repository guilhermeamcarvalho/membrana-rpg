// Regras dos desafios de acesso (Cap. 4, pp. 26–27): tranca (destrancar e arrombar), hack
// (técnico e social), alcançar e sustentar.
import type { FichaOp2 } from '../../schemas/ficha-op2.ts';
import { ErroDeRegra, rolar, type Dado, type Rng } from '../dados.ts';
import { GAMBIARRA, MAO_LEVE, temHabilidade } from './modificadores.ts';

/** Padrão de porta comum no livro v1.2 (Cap. 4, p. 26). */
export const TENTATIVAS_MAXIMAS_PADRAO = 6;
/** PA padrão de porta comum no livro v1.2 (Cap. 4, p. 26). */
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

/** A resposta da fechadura a cada número do palpite (livro: "tic", "toc" e "click"). */
export type DicaDaTranca = 'baixo' | 'alto' | 'exato';

export interface TentativaDeTranca {
  palpite: number[];
  dicas: DicaDaTranca[];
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

/**
 * Tentativas por rodada pelo dado de Crime (v1.2, Cap. 4). Destrancar exige Crime d6 ou mais.
 */
const TENTATIVAS_CRIME: Record<Dado, number | null> = {
  d4: null,
  d6: 2,
  d8: 3,
  d10: 4,
  d12: 5,
};

/** O dado mínimo de Crime para Destrancar (v1.2, Cap. 4). */
export const CRIME_MINIMO_PARA_DESTRANCAR: Dado = 'd6';

/** Tentativas por rodada para Destrancar pelo dado de Crime; `null` com d4 (não destranca). */
export function tentativasDeDestrancar(dadoCrime: Dado): number | null {
  return TENTATIVAS_CRIME[dadoCrime];
}

/** Uma parcela da conta de tentativas por rodada, para o cartão mostrar. */
export interface ParcelaDeTentativas {
  rotulo: string;
  valor: number;
}

export type TentativasPorRodada =
  | { pode: false; motivo: string }
  | { pode: true; total: number; parcelas: ParcelaDeTentativas[]; texto: string };

const normalizar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

/** Gazuas (kit de Crime, p. 13): um item com "gazua" no nome. */
export function temGazuas(ficha: FichaOp2): boolean {
  return ficha.itens.some((i) => normalizar(i.nome).includes('gazua'));
}

const temMarca = (ficha: FichaOp2, nome: string) =>
  ficha.marcas.some((m) => normalizar(m).includes(normalizar(nome)));

const sinal = (n: number) => (n > 0 ? `+${String(n)}` : String(n));

/**
 * Quantas tentativas de Destrancar o personagem faz por rodada no combate (p. 26, casa):
 * base pelo Crime (d6 = 2 … d12 = 5), −1 sem gazuas, +1 por +d4 em Crime (Mão leve; no Técnico
 * especializado, o +d4 do Tudo tem um jeito com ferramentas), +1 das especializações com
 * "1 tentativa a mais" (Profissional, Tudo tem um jeito), ±1 por passo em Crime (modificadores,
 * Mão trêmula). Nunca menos que 1. Com Crime d4, não destranca.
 */
export function tentativasPorRodada(ficha: FichaOp2): TentativasPorRodada {
  const crime = ficha.pericias.crime;
  const base = tentativasDeDestrancar(crime);
  if (base === null) {
    return {
      pode: false,
      motivo: `Destrancar exige Crime ${CRIME_MINIMO_PARA_DESTRANCAR} ou mais.`,
    };
  }
  const parcelas: ParcelaDeTentativas[] = [{ rotulo: `Crime ${crime}`, valor: base }];
  const gazuas = temGazuas(ficha);
  if (!gazuas) parcelas.push({ rotulo: 'sem gazuas', valor: -1 });
  if (temHabilidade(ficha, MAO_LEVE)) {
    parcelas.push({ rotulo: 'Mão leve', valor: 1 });
    if (ficha.especializado) parcelas.push({ rotulo: 'Profissional', valor: 1 });
  }
  if (temHabilidade(ficha, GAMBIARRA) && ficha.especializado) {
    if (gazuas) parcelas.push({ rotulo: 'Tudo tem um jeito (+d4)', valor: 1 });
    parcelas.push({ rotulo: 'Tudo tem um jeito', valor: 1 });
  }
  for (const m of ficha.modificadores) {
    if (m.alvo === 'crime') parcelas.push({ rotulo: m.origem, valor: m.passos });
  }
  if (temMarca(ficha, 'Mão trêmula') || temMarca(ficha, 'Mãos trêmulas')) {
    parcelas.push({ rotulo: 'Mão trêmula', valor: -1 });
  }

  const soma = parcelas.reduce((t, p) => t + p.valor, 0);
  const total = Math.max(1, soma);
  const conta = parcelas
    .map((p, i) => (i === 0 ? `${p.rotulo}: ${String(p.valor)}` : `${p.rotulo}: ${sinal(p.valor)}`))
    .join(' · ');
  const texto = `${conta} → ${String(total)} por rodada${soma < 1 ? ' (mínimo 1)' : ''}`;
  return { pode: true, total, parcelas, texto };
}

/** Um número por dado: recusa o palpite com números de mais ou de menos. */
function conferirTamanho(palpite: readonly number[], quantidade: number) {
  if (palpite.length !== quantidade) {
    const numeros = quantidade === 1 ? 'número' : 'números';
    throw new ErroDeRegra('tranca', `Coloque ${String(quantidade)} ${numeros}, um por dado.`);
  }
}

/** Compara o palpite com a senha, número a número: baixo, alto ou exato. */
export function compararPalpite(
  palpite: readonly number[],
  senha: readonly number[],
): DicaDaTranca[] {
  conferirTamanho(palpite, senha.length);
  return palpite.map((n, i) => {
    // O tamanho foi conferido: cada número do palpite tem o seu na senha.
    const certo = senha[i] as number;
    return n < certo ? 'baixo' : n > certo ? 'alto' : 'exato';
  });
}

export interface ResultadoDoPalpite {
  estado: EstadoDaTranca;
  /** O palpite acertou: a tranca abriu. */
  abriu: boolean;
  /** A tentativa passou do limite da tranca: ela emperrou, sem conferir o palpite. */
  emperrou: boolean;
  /** As dicas do palpite; vazio quando a tranca emperrou. */
  dicas: DicaDaTranca[];
}

/**
 * Uma tentativa de Destrancar (p. 26). Dentro do limite da tranca, confere o palpite, guarda no
 * histórico e abre se acertar tudo. Esgotado o limite, a próxima tentativa emperra a tranca.
 */
export function tentarDestrancar(
  atual: EstadoDaTranca,
  config: ConfigDaTranca,
  palpite: readonly number[],
  personagemId?: string,
): ResultadoDoPalpite {
  if (atual.aberta) throw new ErroDeRegra('tranca', 'Esta tranca já está aberta.');
  if (atual.emperrada) {
    throw new ErroDeRegra('tranca', 'A tranca emperrou: agora só arrombando ou com a chave.');
  }
  const { quantidade, faces } = config.dados;
  conferirTamanho(palpite, quantidade);
  if (palpite.some((n) => !Number.isInteger(n) || n < 1 || n > faces)) {
    throw new ErroDeRegra('tranca', `Cada número vai de 1 a ${String(faces)}.`);
  }

  if (atual.tentativasUsadas >= config.tentativasMaximas) {
    return {
      estado: { ...atual, tentativasUsadas: atual.tentativasUsadas + 1, emperrada: true },
      abriu: false,
      emperrou: true,
      dicas: [],
    };
  }

  const dicas = compararPalpite(palpite, atual.senha);
  const abriu = dicas.every((d) => d === 'exato');
  return {
    estado: {
      ...atual,
      tentativasUsadas: atual.tentativasUsadas + 1,
      aberta: abriu,
      historico: [
        ...atual.historico,
        { palpite: [...palpite], dicas, ...(personagemId !== undefined && { personagemId }) },
      ],
    },
    abriu,
    emperrou: false,
    dicas,
  };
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

/** A perícia do Arrombar na mesa (casa: o livro, p. 26, usa Atletismo). */
/** Arrombar (Cap. 4): "Gaste 1 PV pelo esforço e faça Atletismo contra a DT do objeto". */
export const PERICIA_DO_ARROMBAR = 'atletismo' as const;

export interface ResultadoDoArrombar {
  estado: EstadoDaTranca;
  /** A soma das RAs chegou à PA: o objeto cedeu. */
  abriu: boolean;
}

/**
 * Uma tentativa de Arrombar (p. 26): se o teste passou, soma o RA; quando a soma chega à PA, o
 * objeto cede e fica aberto. Vale também com a tranca emperrada (o Destrancar não abre mais, a
 * força sim). Não conta nas tentativas do Destrancar.
 */
export function tentarArrombar(
  atual: EstadoDaTranca,
  config: ConfigDaTranca,
  teste: { passou: boolean; ra: number },
): ResultadoDoArrombar {
  if (atual.aberta) throw new ErroDeRegra('tranca', 'Esta tranca já está aberta.');
  if (!teste.passou) return { estado: atual, abriu: false };
  const progressoArrombar = Math.min(config.arrombar.pa, atual.progressoArrombar + teste.ra);
  const abriu = progressoArrombar >= config.arrombar.pa;
  return { estado: { ...atual, progressoArrombar, aberta: abriu }, abriu };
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
