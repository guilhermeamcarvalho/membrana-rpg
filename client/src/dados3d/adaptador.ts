// Conversores puros entre os eventos da mesa / Revelacao e os pedidos do motor 3D.
import {
  lerExpressaoDeDados,
  nomeDaPericia,
  type RegistroDeTeste,
  type VisibilidadeDados3d,
} from '@membrana/shared';
import type { PapelDado3d, PedidoDado3d, TipoDado3d } from './tipos.ts';

const TIPOS_3D: readonly TipoDado3d[] = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20'];

export function ehTipoDado3d(tipo: string | null | undefined): tipo is TipoDado3d {
  return typeof tipo === 'string' && (TIPOS_3D as readonly string[]).includes(tipo);
}

export interface DadoDeEntrada3d {
  tipo: string | null;
  valor: number;
  papel: PapelDado3d;
  descartado?: boolean;
  rotulo?: string;
}

export function dados3dDaRevelacao(dados: readonly DadoDeEntrada3d[]): PedidoDado3d[] {
  const saida: PedidoDado3d[] = [];
  for (const d of dados) {
    if (!ehTipoDado3d(d.tipo)) continue;
    saida.push({
      tipo: d.tipo,
      valor: d.valor,
      papel: d.papel,
      ...(d.descartado !== undefined && { descartado: d.descartado }),
      ...(d.rotulo !== undefined && { rotulo: d.rotulo }),
    });
  }
  return saida;
}

export function dados3dDoTeste(registro: RegistroDeTeste): PedidoDado3d[] {
  return dados3dDaRevelacao(registro.resultado.dados);
}

export function dados3dDaRolagemLivre(expressao: string, dados: readonly number[]): PedidoDado3d[] {
  try {
    const tipo = `d${String(lerExpressaoDeDados(expressao).faces)}`;
    if (!ehTipoDado3d(tipo)) return [];
    return dados.map((valor) => ({ tipo, valor, papel: 'atributo' as const }));
  } catch {
    return [];
  }
}

export interface RolagemAlheia3d {
  seq: number;
  chave: string;
  dados: PedidoDado3d[];
  rotulo: string;
  secreta: boolean;
}

export interface DecisaoRolagemAlheiaParams {
  ultimoTeste: { seq: number; registro: RegistroDeTeste } | null;
  ultimaRolagem: {
    seq: number;
    autorId: string;
    expressao: string;
    dados: number[];
    total: number;
    secreta: boolean;
  } | null;
  meuId: string;
  ultimoSeqVisto: number;
  verOutros: VisibilidadeDados3d;
  vendoComo: boolean;
  nomes: Readonly<Record<string, string>>;
}

/**
 * Decide se uma rolagem alheia recém-chegada deve ser lançada em 3D no palco.
 * Rolagens secretas só chegam ao mestre (pela projeção do servidor), e são suprimidas em `vendoComo`.
 */
export function decidirRolagemAlheia3d({
  ultimoTeste,
  ultimaRolagem,
  meuId,
  ultimoSeqVisto,
  verOutros,
  vendoComo,
  nomes,
}: DecisaoRolagemAlheiaParams): RolagemAlheia3d | null {
  if (verOutros !== 'todos') return null;

  const seqTeste = ultimoTeste?.seq ?? 0;
  const seqRolagem = ultimaRolagem?.seq ?? 0;
  const seqMax = Math.max(seqTeste, seqRolagem);
  if (seqMax <= ultimoSeqVisto) return null;

  if (ultimoTeste && seqTeste >= seqRolagem) {
    const { registro } = ultimoTeste;
    const autorId = registro.autor?.id;
    if (!autorId || autorId === meuId) return null;
    if (registro.origem === 'fisico') return null;
    const dados = dados3dDoTeste(registro);
    if (dados.length === 0) return null;
    const nome = registro.autor?.nome ?? nomes[autorId] ?? 'Jogador';
    return {
      seq: seqTeste,
      chave: `alheia-${String(seqTeste)}`,
      dados,
      rotulo: `${nome} · ${nomeDaPericia(registro.periciaId)}`,
      secreta: false,
    };
  }

  if (ultimaRolagem) {
    if (ultimaRolagem.autorId === meuId) return null;
    if (ultimaRolagem.secreta && vendoComo) return null;
    const dados = dados3dDaRolagemLivre(ultimaRolagem.expressao, ultimaRolagem.dados);
    if (dados.length === 0) return null;
    const nome = nomes[ultimaRolagem.autorId] ?? 'Jogador';
    return {
      seq: seqRolagem,
      chave: `alheia-${String(seqRolagem)}`,
      dados,
      rotulo: ultimaRolagem.secreta
        ? `Rolagem secreta · ${nome}`
        : `${nome} · ${ultimaRolagem.expressao}`,
      secreta: ultimaRolagem.secreta,
    };
  }

  return null;
}
