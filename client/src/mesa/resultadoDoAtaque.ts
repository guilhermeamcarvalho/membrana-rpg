// Como o cartão do resultado conta um ataque: os dois lados (perícia, total e dados), o desfecho
// com o porquê ("A esquiva de Bia venceu (9 contra 6).") e o que houve com o dano.
import {
  DT_DO_SONIFERO,
  DT_DO_TASER,
  nomeDaPericia,
  periciaDaReacao,
  type RolagemDoAtaque,
  type UltimoAtaque,
} from '@membrana/shared';

export interface LadoDoCartao {
  nome: string;
  /** "Luta", "Pontaria", "Esquiva" (Acrobacia), "Revide" (Luta). */
  pericia: string;
  total: number;
  /** "4 + 2", ou "6 + 5 + 4 (1 fora)" com o dado descartado. */
  dados: string;
  destaque: 'crítico' | 'falha crítica' | null;
}

/** Os valores somados e, à parte, o que ficou fora da soma. */
export function textoDosDados(dados: RolagemDoAtaque['dados']): string {
  if (!dados?.length) return '';
  const contam = dados.filter((d) => !d.descartado).map((d) => String(d.valor));
  const fora = dados.filter((d) => d.descartado).map((d) => String(d.valor));
  return `${contam.join(' + ')}${fora.length ? ` (${fora.join(', ')} fora)` : ''}`;
}

const destaqueDa = (r: RolagemDoAtaque): LadoDoCartao['destaque'] =>
  r.veredito === 'critico' ? 'crítico' : r.veredito === 'falhaCritica' ? 'falha crítica' : null;

const NOME_DA_DEFESA = { esquivar: 'Esquiva', revidar: 'Revide' } as const;

/** Os dois lados do teste; sem reação que role, a DT no lugar da defesa. */
export function ladosDoAtaque(u: UltimoAtaque): {
  ataque: LadoDoCartao;
  defesa: LadoDoCartao | null;
  dt: number | null;
} {
  const lado = (nome: string, pericia: string, r: RolagemDoAtaque): LadoDoCartao => ({
    nome,
    pericia,
    total: r.total,
    dados: textoDosDados(r.dados),
    destaque: destaqueDa(r),
  });
  const defesa =
    u.defesa && periciaDaReacao(u.reacao) && (u.reacao === 'esquivar' || u.reacao === 'revidar')
      ? lado(u.alvoNome, NOME_DA_DEFESA[u.reacao], u.defesa)
      : null;
  return {
    ataque: lado(u.atacanteNome, nomeDaPericia(u.periciaDoAtaque), u.ataque),
    defesa,
    dt: defesa ? null : u.dt,
  };
}

export interface DesfechoDoAtaque {
  tom: 'acerto' | 'erro' | 'revide';
  titulo: string;
  texto: string;
}

/** O dardo Sonífero (Cap. 3): o Vigor DT 10 que falta, ou o que houve com ele. */
export function textoDoSonifero(
  alvo: string,
  resistencia: { passou: boolean; total: number | null } | undefined,
): string {
  if (!resistencia) {
    return `O dardo não fere: ${alvo} faz Vigor DT ${String(DT_DO_SONIFERO)}. Falhando, dorme até o fim da cena; passando, fica Exposto por 1 rodada.`;
  }
  const total = resistencia.total === null ? '' : ` (${String(resistencia.total)})`;
  return resistencia.passou
    ? `${alvo} passou no Vigor${total}: fica Exposto por 1 rodada.`
    : `${alvo} falhou no Vigor${total}: dorme até o fim da cena (Inconsciente).`;
}

/** O choque do Taser (Cap. 3, issue 241): o Vigor DT 10 que falta, ou o que houve com ele. */
export function textoDoTaser(
  alvo: string,
  resistencia: { passou: boolean; falhaCritica?: boolean; total: number | null } | undefined,
): string {
  if (!resistencia) {
    return `O choque não fere: ${alvo} faz Vigor DT ${String(DT_DO_TASER)}. Falhando, fica Paralisado por 1 rodada e Caído (falha crítica: desmaia até o fim da cena).`;
  }
  const total = resistencia.total === null ? '' : ` (${String(resistencia.total)})`;
  if (resistencia.passou) return `${alvo} passou no Vigor${total}: sem efeito.`;
  if (resistencia.falhaCritica) {
    return `${alvo} teve falha crítica no Vigor${total}: fica Caído e Inconsciente até o fim da cena.`;
  }
  return `${alvo} falhou no Vigor${total}: fica Paralisado por 1 rodada e Caído.`;
}

/** Quem venceu e por quê, em uma frase. */
export function desfechoDoAtaque(u: UltimoAtaque): DesfechoDoAtaque {
  // Revide vencedor: quem atacou é quem sofre.
  if (u.reacao === 'revidar' && u.sofreId === u.atacanteId) {
    return {
      tom: 'revide',
      titulo: 'Revide',
      texto:
        u.dano > 0
          ? `${u.alvoNome} revidou: ${String(u.dano)} de dano em ${u.atacanteNome}.`
          : `${u.alvoNome} revidou, mas a proteção de ${u.atacanteNome} segurou o dano.`,
    };
  }
  if (u.execucao) {
    return {
      tom: 'acerto',
      titulo: 'Acertou · execução',
      texto: `${u.alvoNome} estava morrendo: o golpe mata na hora.`,
    };
  }
  if (u.acertou && u.automatico) {
    return {
      tom: 'acerto',
      titulo: 'Acertou · alvo indefeso',
      texto:
        u.dano > 0
          ? `Acerto automático: ${String(u.dano)} de dano em ${u.sofreNome ?? u.alvoNome}.`
          : `Acerto automático, mas a proteção de ${u.alvoNome} segurou o dano.`,
    };
  }
  if (u.acertou && u.sonifero) {
    return {
      tom: 'acerto',
      titulo: 'Acertou · Sonífero',
      texto: textoDoSonifero(u.alvoNome, u.sonifero.resistencia),
    };
  }
  if (u.acertou && u.taser) {
    return {
      tom: 'acerto',
      titulo: 'Acertou · Taser',
      texto: textoDoTaser(u.alvoNome, u.taser.resistencia),
    };
  }
  if (u.acertou) {
    return {
      tom: 'acerto',
      titulo: u.ataque.veredito === 'critico' ? 'Acertou · crítico' : 'Acertou',
      texto:
        u.dano > 0
          ? `${String(u.dano)} de dano em ${u.sofreNome ?? u.alvoNome}.`
          : `A proteção de ${u.alvoNome} segurou o dano.`,
    };
  }
  return { tom: 'erro', titulo: 'Errou', texto: porQueErrou(u) };
}

function porQueErrou(u: UltimoAtaque): string {
  const { ataque, defesa } = u;
  if (ataque.veredito === 'falhaCritica') return 'Falha crítica no ataque.';
  if (!defesa) {
    return u.dt === null
      ? 'O ataque não passou.'
      : `Não passou da DT ${String(u.dt)} (tirou ${String(ataque.total)}).`;
  }
  const nomeDaDefesa = u.reacao === 'revidar' ? 'o revide' : 'a esquiva';
  const critico = (r: RolagemDoAtaque) => r.veredito === 'critico';
  if (critico(defesa)) {
    return critico(ataque)
      ? 'Os dois tiraram crítico: vence a defesa.'
      : `${u.alvoNome} tirou crítico n${nomeDaDefesa}.`;
  }
  if (defesa.total === ataque.total) return 'Empate: vence a defesa.';
  const Defesa = nomeDaDefesa.charAt(0).toUpperCase() + nomeDaDefesa.slice(1);
  return `${Defesa} de ${u.alvoNome} venceu (${String(defesa.total)} contra ${String(ataque.total)}).`;
}

/** O que houve com o dano depois do desfecho; nulo quando não houve dano. */
export function estadoDoDano(u: UltimoAtaque): string | null {
  switch (u.estado) {
    case 'esperando':
      return 'Esperando o mestre aplicar o dano.';
    case 'aplicado':
      return u.valorAplicado !== undefined && u.valorAplicado !== u.dano
        ? `Aplicado: ${String(u.valorAplicado)} de dano (ajustado pelo mestre).`
        : 'Dano aplicado.';
    case 'nao-aplicado':
      return 'O dano não entrou: sem PV no combate.';
    case 'descartado':
      return 'Descartado pelo mestre.';
    case 'sem-dano':
      return null;
  }
}
