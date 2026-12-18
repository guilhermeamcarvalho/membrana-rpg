// A conta da HUD do turno (issue 236): quem ela conduz, quanto movimento sobra e qual participante está
// sob a mira quando se clica no mapa. O servidor confere tudo de verdade; aqui é para mostrar.
import {
  alcanceDoAtaque,
  armaDoGolpe,
  DESARMADO,
  FOLGA_DO_MOVIMENTO,
  MOVIMENTO_POR_TURNO,
  motivoParaNaoAtacar,
  travasDoTurno,
  TURNO_NOVO,
  type ArmaOp2,
  type EstadoDoCombate,
  type FichaOp2,
  type ParticipanteDoCombate,
  type Ponto,
  type TokenNaMesa,
  type TurnoNoCombate,
} from '@membrana/shared';
import { ehMeu } from './Ataque.tsx';
import type { ArmaDaMira } from './HudCombate.tsx';
import { formatarMedicao, medirDistancia } from './medicao.ts';
import { quadradosDoTurno } from './turno.ts';

/**
 * O participante do combate cujo token está sob o clique: o mais perto, até meio token mais um
 * quarto de casa do centro dele (o clique não precisa ser exato). `excetoId`: quem está atacando.
 */
export function participanteNoPonto(
  combate: EstadoDoCombate,
  tokens: readonly TokenNaMesa[],
  ponto: Ponto,
  celula: number,
  excetoId?: string,
): ParticipanteDoCombate | null {
  let melhor: { p: ParticipanteDoCombate; d: number } | null = null;
  for (const p of combate.participantes) {
    if (p.id === excetoId || !p.tokenId) continue;
    const t = tokens.find((x) => x.id === p.tokenId);
    if (!t) continue;
    const d = Math.hypot(ponto.x - t.x, ponto.y - t.y);
    const raio = celula * (Math.max(1, t.tamanho) / 2 + 0.25);
    if (d <= raio && (!melhor || d < melhor.d)) melhor = { p, d };
  }
  return melhor?.p ?? null;
}

/** Quadrados que ainda dá para andar no turno: contados de onde o token começou a se mover. */
export function movimentoRestante(
  turno: TurnoNoCombate,
  token: Pick<TokenNaMesa, 'x' | 'y'> | undefined,
  celula: number,
  quadrados = MOVIMENTO_POR_TURNO,
): number {
  if (!turno.inicio || !token || celula <= 0) return quadrados;
  const andou = Math.hypot(token.x - turno.inicio.x, token.y - turno.inicio.y) / celula;
  return Math.max(0, Math.round(quadrados - andou));
}

/** O halo do movimento no turno (issue 238): o token da vez, de onde ele começou a andar e até onde vai, em px. */
export interface AlcanceDoMovimento {
  tokenId: string;
  inicio: Ponto;
  raio: number;
  /** Quantos quadrados anda no turno (menos com a carga). */
  quadrados: number;
}

/**
 * Onde o token da vez pode chegar neste turno: um círculo de MOVIMENTO_POR_TURNO quadrados em volta de
 * onde ele começou a andar (é o que o servidor confere). Some quando as condições não deixam andar,
 * com a automação ligada, como no servidor: Agarrado e Inconsciente, Lento que já agiu, ou carga
 * acima do dobro do limite. Sobrecarregado, o círculo é de 4 quadrados.
 */
export function alcanceDoMovimento(
  combate: EstadoDoCombate,
  tokens: readonly TokenNaMesa[],
  celula: number,
): AlcanceDoMovimento | null {
  const daVez = combate.participantes[combate.turnoIndex];
  const token = tokens.find((t) => t.id === daVez?.tokenId);
  if (!daVez || !token || celula <= 0) return null;
  const turno = combate.turno ?? TURNO_NOVO;
  if ((combate.modoAutomacao ?? 'assistido') !== 'manual') {
    const travas = travasDoTurno(daVez.condicoes);
    if (travas.semMovimento || (travas.lento && turno.acaoImportante)) return null;
  }
  const quadrados = quadradosDoTurno(combate, daVez);
  if (quadrados === 0) return null;
  return {
    tokenId: token.id,
    inicio: turno.inicio ?? { x: token.x, y: token.y },
    raio: quadrados * celula,
    quadrados,
  };
}

/** A etiqueta do arrasto no turno: quantos quadrados já andou e se o destino passou do limite. */
export function rotuloDoMovimento(
  inicio: Ponto,
  ponto: Ponto,
  celula: number,
  limite = MOVIMENTO_POR_TURNO,
): { texto: string; fora: boolean } {
  const { quadrados } = medirDistancia(inicio, ponto, celula);
  const fora = quadrados > limite + FOLGA_DO_MOVIMENTO;
  const andou = (Math.round(quadrados * 10) / 10).toLocaleString('pt-BR');
  const texto = `${andou} de ${String(limite)} quadrados`;
  return { texto: fora ? `${texto} · longe demais` : texto, fora };
}

/**
 * Quem a HUD conduz: para o jogador, o próprio participante (na vez dele ou esperando); para o
 * mestre, a ameaça ou NPC da vez. Ninguém: a HUD não aparece.
 */
export function quemAHudConduz(
  combate: EstadoDoCombate,
  quem: { mestre: boolean; meuId: string; meuPersonagemId: string | null },
): { participante: ParticipanteDoCombate; naVez: boolean } | null {
  const daVez = combate.participantes[combate.turnoIndex];
  if (quem.mestre) {
    return daVez?.tipo === 'npc' ? { participante: daVez, naVez: true } : null;
  }
  const meu = combate.participantes.find((p) => ehMeu(p, quem.meuId, quem.meuPersonagemId));
  return meu ? { participante: meu, naVez: daVez?.id === meu.id } : null;
}

/**
 * "Atacar este alvo" no menu do token (issue 244): quem a HUD conduz ataca o participante desse
 * token. Nulo (o menu não oferece): sem HUD, token fora do combate ou o próprio token. Com
 * `motivo`, não dá para atacar agora (fora da vez, ação já usada…): o menu avisa em vez de abrir.
 */
export function ataquePeloToken(
  combate: EstadoDoCombate,
  token: Pick<TokenNaMesa, 'id'>,
  quem: { mestre: boolean; meuId: string; meuPersonagemId: string | null },
): { atacanteId: string; alvoId: string; motivo: string | null } | null {
  const conduz = quemAHudConduz(combate, quem);
  if (!conduz) return null;
  const alvo = combate.participantes.find((p) => p.tokenId === token.id);
  if (!alvo || alvo.id === conduz.participante.id) return null;
  const motivo = motivoParaNaoAtacar({
    combate,
    atacante: conduz.participante,
    mestre: quem.mestre,
    alvo,
  });
  return { atacanteId: conduz.participante.id, alvoId: alvo.id, motivo };
}

/** O item de onde a arma tira carga (Rajada, dardos), lido da ficha; nulo se ela não gasta carga. */
export function cargaDaArma(
  arma: ArmaOp2 | null,
  ficha: FichaOp2 | null,
): { nome: string; atual: number } | null {
  if (!arma?.consomeCarga || !arma.itemId || !ficha) return null;
  const item = ficha.itens.find((i) => i.id === arma.itemId);
  return item?.cargas ? { nome: item.nome, atual: item.cargas.atual } : null;
}

/**
 * Clicou num alvo com a mira: dá para atacar? O motivo (fora do alcance, alvo morto, sem carga…)
 * vira aviso e a mira continua, para escolher outro; `null` abre o ataque.
 */
export function motivoNaMira(
  combate: EstadoDoCombate,
  tokens: readonly TokenNaMesa[],
  celula: number,
  mira: { atacanteId: string; arma: ArmaDaMira },
  alvo: ParticipanteDoCombate,
  quem: { mestre: boolean; ficha: FichaOp2 | null },
): string | null {
  const atacante = combate.participantes.find((p) => p.id === mira.atacanteId);
  if (!atacante) return null;
  const arma = armaDaMira(mira.arma, atacante);
  const de = tokens.find((t) => t.id === atacante.tokenId);
  const para = tokens.find((t) => t.id === alvo.tokenId);
  const distancia =
    de && para && celula > 0 ? Math.hypot(para.x - de.x, para.y - de.y) / celula : null;
  return motivoParaNaoAtacar({
    combate,
    atacante,
    mestre: quem.mestre,
    alvo,
    arma,
    distancia,
    carga: cargaDaArma(arma, quem.ficha),
  });
}

/**
 * A arma que a mira usa, para desenhar o alcance (issue 238): a da ficha ou o golpe da ameaça. A
 * descrita na hora e a "a escolher" (do menu do token) ainda não têm arma: a mira só mede.
 */
export function armaDaMira(arma: ArmaDaMira, participante: ParticipanteDoCombate): ArmaOp2 | null {
  if (arma.tipo === 'arma') return participante.armas?.[arma.indice] ?? null;
  if (arma.tipo === 'golpe') {
    const golpe = participante.ficha?.golpes?.[arma.indice];
    return golpe ? armaDoGolpe(golpe) : null;
  }
  return null;
}

/**
 * A etiqueta da mira sobre o alvo: a distância em quadrados e metros e, com a arma conhecida, o
 * aviso do alcance (a mesma conta que o servidor faz ao declarar o ataque).
 */
export function textoDaMira(
  arma: ArmaOp2 | null,
  distancia: number,
): { texto: string; aviso: string | null; fora: boolean } {
  const texto = formatarMedicao({ x: 0, y: 0 }, { x: distancia, y: 0 }, 1);
  if (!arma) return { texto, aviso: null, fora: false };
  const alcance = alcanceDoAtaque(arma, distancia);
  if (!alcance.dentro) return { texto, aviso: 'Fora de alcance', fora: true };
  if (alcance.metade) {
    return { texto, aviso: 'Alcance médio: Dispersa causa metade do dano', fora: false };
  }
  return { texto, aviso: null, fora: false };
}

/** O ícone do botão de ataque na HUD: punho, lâmina, arma de impacto, de fogo ou de disparo. */
export type IconeDaArma = 'punho' | 'lamina' | 'martelo' | 'pistola' | 'target';

// A arma na mesa não guarda o grupo da tabela do Cap. 3 (Leve, Pesada, Pistola…): o ícone sai do
// alcance e do nome. É só o desenho do botão; a regra não depende dele.
const DE_IMPACTO =
  /\b(marreta|martelo|porrete|taco|bast[ãa]o|cajado|bord[ãa]o|clava|soqueira|acha|picareta|montante|corrente)\b/i;
const DE_DISPARO = /\b(arco|besta|balestra|dardos?|pedra|arremesso)\b/i;

export function iconeDaArma(arma: Pick<ArmaOp2, 'nome' | 'base' | 'alcance'>): IconeDaArma {
  if (arma.nome === DESARMADO.nome || arma.base === 'RB') return 'punho';
  if (arma.alcance !== 'corpo') return DE_DISPARO.test(arma.nome) ? 'target' : 'pistola';
  return DE_IMPACTO.test(arma.nome) ? 'martelo' : 'lamina';
}

const NOMES_DO_ALCANCE = {
  corpo: 'Corpo a corpo',
  curto: 'Alcance curto',
  medio: 'Alcance médio',
  longo: 'Alcance longo',
} as const;

/** A dica do botão de ataque: o nome inteiro, o alcance e o dano ("Faca / Canivete (Leve) · Corpo a corpo · RA+1"). */
export function dicaDaArma(arma: ArmaOp2): string {
  const bonus =
    arma.bonus === 0 ? '' : arma.bonus > 0 ? `+${String(arma.bonus)}` : `−${String(-arma.bonus)}`;
  const dano = arma.sonifero
    ? 'Sonífero, sem dano'
    : arma.taser
      ? 'Taser, sem dano'
      : arma.d6DoPoder
        ? `${String(arma.d6DoPoder)}d6, ignora a proteção · poder`
        : `${arma.base}${bonus}`;
  const partes = [arma.nome, NOMES_DO_ALCANCE[arma.alcance], dano];
  if (arma.rajada) partes.push('rajada +d6');
  return partes.join(' · ');
}

/** O nome sem o grupo entre parênteses e sem os outros nomes depois da barra: "Faca / Canivete (Leve)" → "Faca". */
function nomeBase(nome: string): { base: string; acao: string | null } {
  const acao = /\(([^()]+)\)\s*$/.exec(nome)?.[1]?.trim() ?? null;
  const semParenteses = nome.replace(/\s*\([^()]*\)/g, '').trim();
  const base = (semParenteses.split(/\s*[/,]\s*/)[0] ?? semParenteses).trim();
  return { base: base || nome, acao };
}

/**
 * Os nomes curtos dos botões de ataque, na ordem das armas, para caberem numa linha só. Duas ações
 * da mesma arma ("Fuzil de assalto (Tiro)" e "(Rajada)") ficam com a primeira palavra e a ação:
 * "Fuzil · Tiro", "Fuzil · Rajada". O nome inteiro vai na dica.
 */
export function nomesCurtos(nomes: readonly string[]): string[] {
  const partes = nomes.map(nomeBase);
  const vezes = new Map<string, number>();
  for (const p of partes) vezes.set(p.base, (vezes.get(p.base) ?? 0) + 1);
  return partes.map((p) => {
    if ((vezes.get(p.base) ?? 0) < 2 || !p.acao) return p.base;
    return `${p.base.split(/\s+/)[0] ?? p.base} · ${p.acao}`;
  });
}
