// Como a mesa conta um ataque (issue 235): as rolagens, o desfecho e o cálculo do dano passo a passo.
// O Registro e a janela de resolução do mestre usam os mesmos textos.
import type { CalculoMostrado, ReacaoOp2, RolagemDoAtaque } from '@membrana/shared';

/** " (Cego: −2 passos.)": as condições que tiraram passos da rolagem (issue 237). */
const pesou = (r: RolagemDoAtaque) =>
  r.penalidades?.length ? ` (${r.penalidades.join(' ')})` : '';

/** "Ataque 14 contra esquiva 9" ou "Ataque 9 contra DT 7". */
export function textoDasRolagens(item: {
  ataque: RolagemDoAtaque;
  defesa: RolagemDoAtaque | null;
  dt: number | null;
  reacao: ReacaoOp2;
  automatico?: boolean | undefined;
}): string {
  const critico = item.ataque.veredito === 'critico' ? ' (crítico)' : '';
  const ataque = `Ataque ${String(item.ataque.total)}${critico}${pesou(item.ataque)}`;
  if (item.automatico) return `${ataque} · acerto automático (alvo indefeso)`;
  if (item.defesa) {
    const nome = item.reacao === 'revidar' ? 'revide' : 'esquiva';
    return `${ataque} contra ${nome} ${String(item.defesa.total)}${pesou(item.defesa)}`;
  }
  return item.dt === null ? ataque : `${ataque} contra DT ${String(item.dt)}`;
}

/** "Zumbi sofre 8 de dano · esperando o mestre." */
export function textoDoDesfecho(item: {
  acertou: boolean;
  atacanteId: string;
  sofreId: string | null;
  sofreNome: string | null;
  dano: number;
  aplicado: boolean;
  execucao?: boolean | undefined;
  /** Arma atroz (Cap. 6): o crítico deixou quem sofre Sangrando. */
  sangrando?: boolean | undefined;
}): string {
  if (item.execucao && item.sofreNome) {
    const estado = item.aplicado ? 'morreu' : 'esperando o mestre';
    return `${item.sofreNome} estava morrendo: o golpe mata na hora · ${estado}.`;
  }
  if (!item.sofreNome || item.dano <= 0) {
    return item.acertou ? 'Acertou, sem dano.' : 'Errou: ninguém sofre dano.';
  }
  const quem = item.sofreId === item.atacanteId ? `${item.sofreNome} (revide)` : item.sofreNome;
  const estado = item.aplicado ? 'aplicado' : 'esperando o mestre';
  const sangra = item.sangrando ? ` ${item.sofreNome} fica Sangrando (Arma atroz).` : '';
  return `${quem} sofre ${String(item.dano)} de dano · ${estado}.${sangra}`;
}

/** O passo a passo: "(RA 8 + arma 1) → metade → − proteção 1 → ×2 (fraqueza) = 8". */
export function textoDoCalculo(c: CalculoMostrado): string {
  const bonus = c.bonusDano ? ` + bônus ${String(c.bonusDano)}` : '';
  // Arma Precisa, Mira de elite, Disparo letal: "+ Arma Precisa 4".
  const doGolpe = (c.doGolpe ?? []).map((b) => ` + ${b.origem} ${String(b.valor)}`).join('');
  const base = c.baseDe === 'dados' ? 'dados' : c.baseDe;
  const partes = [`(${base} ${String(c.base)} + arma ${String(c.bonusArma)}${bonus}${doGolpe})`];
  if (c.metade) partes.push('metade');
  partes.push(c.protecao === null ? '− proteção' : `− proteção ${String(c.protecao)}`);
  if (c.fracoAoElemento) partes.push('×2 (fraqueza)');
  return `${partes.join(' → ')} = ${String(c.total)}`;
}
