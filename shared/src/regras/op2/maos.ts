// Mãos e itens vestidos (Cap. 3, "Carga e uso"): o que se empunha, o que se veste e o que só vai na
// mochila. "Você empunha no máximo dois itens, um em cada mão. Armas e ferramentas precisam estar
// empunhadas para serem usadas." "Itens que não se empunham são vestidos (...). Você recebe o
// benefício de no máximo 4 itens vestidos ao mesmo tempo." O campo `equipado` da ficha diz se o item
// está nas mãos ou no corpo; o jeito de carregar vem do próprio item, sem marca nova na ficha.
import type { ItemDaFicha } from '../../schemas/ficha-op2.ts';
import type { AcaoDoItem, DadoDoItem, PassivoDoItem } from '../../schemas/itens.ts';
import { itemVestido, MAX_VESTIDOS } from './carga.ts';

/** "Você empunha no máximo dois itens, um em cada mão." */
export const MAX_MAOS = 2;

/**
 * Como o item vai com o personagem: nas mãos (empunhar), no corpo (vestir) ou só na mochila
 * (carregar: cura, explosivos, pistas, kits, que se usam direto ou não se equipam).
 */
export type JeitoDeCarregar = 'empunhar' | 'vestir' | 'carregar';

/** O que estas regras leem de um item. */
interface Carregavel {
  nome?: string | undefined;
  descricao?: string | undefined;
  equipado?: boolean | undefined;
  vestido?: boolean | undefined;
  passivo?: PassivoDoItem | undefined;
  acoes?: readonly AcaoDoItem[] | undefined;
  dados?: readonly DadoDoItem[] | undefined;
}

/** Ação de efeito tático no modelo do Taser (corpo a corpo, Vigor, Paralisado). */
export function ehAcaoTaser(acao: AcaoDoItem): acao is Extract<AcaoDoItem, { tipo: 'efeito' }> {
  return (
    acao.tipo === 'efeito' &&
    acao.alvo === 'unico' &&
    acao.alcance === 'corpo-a-corpo' &&
    acao.resistencia?.periciaId === 'vigor' &&
    acao.condicao?.condicaoId === 'paralisado'
  );
}

/** O dano de arma escrito nos itens de antes da estrutura ("Dano: RA+3"). */
export const DANO_NO_TEXTO = /Dano:\s*(RA|RB)\s*(?:([+\-−])\s*(\d{1,2}))?/i;

const ehEscudoPeloNome = (nome = '') => /^escudo\b/i.test(nome.trim());

/** É arma: tem ataque (ou Taser) ou, nos itens de antes, um dano de arma escrito. */
function ehArma(item: Carregavel): boolean {
  const acoes = item.acoes ?? [];
  if (acoes.some((a) => a.tipo === 'atacar' || ehAcaoTaser(a))) return true;
  if (acoes.length > 0) return false;
  const dados = (item.dados ?? []).map((d) => `Dano: ${d.expressao}`).join(' ');
  return DANO_NO_TEXTO.test(`${item.descricao ?? ''} ${dados}`);
}

/**
 * O jeito de carregar, pelo que o item é. Vestido: a marca do item (roupa, proteção, óculos).
 * Empunhado: a marca desligada à mão ("não é vestido", a escolha de quem fez o item), arma, escudo,
 * o que ilumina ou liga e desliga (lanterna, isqueiro, celular), o que dá bônus a uma perícia ou
 * tem uma rolagem própria (utensílio). O resto vai na mochila.
 */
export function jeitoDeCarregar(item: Carregavel): JeitoDeCarregar {
  if (itemVestido(item)) return 'vestir';
  if (item.vestido === false || ehArma(item)) return 'empunhar';
  const p = item.passivo;
  if (p?.escudo || ehEscudoPeloNome(item.nome)) return 'empunhar';
  if (p?.luzQuadrados || p?.bonusPericia) return 'empunhar';
  if ((item.acoes ?? []).some((a) => a.tipo === 'alternar' || a.tipo === 'rolar')) {
    return 'empunhar';
  }
  return 'carregar';
}

/** Quantas mãos o item ocupa: duas para a arma de "Duas mãos", uma para o resto. */
export function maosDoItem(item: Carregavel): number {
  const acoes = item.acoes ?? [];
  const duas =
    acoes.length > 0
      ? acoes.some((a) => a.tipo === 'atacar' && a.propriedades?.includes('duas-maos') === true)
      : /duas m[aã]os/i.test(item.descricao ?? '');
  return duas ? 2 : 1;
}

/** O item está nas mãos (empunhado). */
export const itemNasMaos = (item: Carregavel): boolean =>
  item.equipado === true && jeitoDeCarregar(item) === 'empunhar';

/** O item está no corpo (vestido). */
export const itemNoCorpo = (item: Carregavel): boolean =>
  item.equipado === true && jeitoDeCarregar(item) === 'vestir';

/** Quantas mãos os itens empunhados ocupam. */
export const maosOcupadas = (itens: readonly Carregavel[]): number =>
  itens.filter(itemNasMaos).reduce((soma, item) => soma + maosDoItem(item), 0);

/**
 * Dá para usar o item de onde ele está: o que se empunha só nas mãos ("armas e ferramentas precisam
 * estar empunhadas"); o resto (o vestido tem passivo, não uso; a cura e os explosivos se usam
 * direto da mochila) sempre.
 */
export const prontoParaUsar = (item: Carregavel): boolean =>
  jeitoDeCarregar(item) !== 'empunhar' || item.equipado === true;

/** O passivo do item vale: nas mãos ou no corpo; o que só vai na mochila vale por ser carregado. */
export const passivoValendo = (item: Carregavel): boolean =>
  jeitoDeCarregar(item) === 'carregar' || item.equipado === true;

/** O botão do cartão: sacar ou guardar, vestir ou tirar; nulo para o que não se equipa. */
export function verboDeEquipar(item: Carregavel): 'Sacar' | 'Guardar' | 'Vestir' | 'Tirar' | null {
  const jeito = jeitoDeCarregar(item);
  if (jeito === 'empunhar') return item.equipado === true ? 'Guardar' : 'Sacar';
  if (jeito === 'vestir') return item.equipado === true ? 'Tirar' : 'Vestir';
  return null;
}

/**
 * Por que o item não pode ir para as mãos ou para o corpo agora (as mãos cheias, os 4 vestidos);
 * nulo quando pode, ou quando ele já está lá (tirar e guardar sempre dão).
 */
export function recusaParaEquipar(
  itens: readonly (Carregavel & Pick<ItemDaFicha, 'id' | 'nome'>)[],
  item: Carregavel & Pick<ItemDaFicha, 'id' | 'nome'>,
): string | null {
  if (item.equipado === true) return null;
  const outros = itens.filter((i) => i.id !== item.id);
  switch (jeitoDeCarregar(item)) {
    case 'carregar':
      return `${item.nome} não se empunha nem se veste: fica na mochila.`;
    case 'vestir':
      return outros.filter(itemNoCorpo).length >= MAX_VESTIDOS
        ? `Você já veste ${String(MAX_VESTIDOS)} itens: tire um antes.`
        : null;
    case 'empunhar': {
      if (maosOcupadas(outros) + maosDoItem(item) <= MAX_MAOS) return null;
      const nasMaos = outros.filter(itemNasMaos).map((i) => i.nome);
      return `Mãos ocupadas: guarde ${nasMaos.join(' ou ')} antes.`;
    }
  }
}

/**
 * Quem recebe um item (passado por um aliado, pego do chão) segura o que se empunha, se tiver uma
 * mão livre; senão, e para o resto, ele vai para a mochila. Vestir leva tempo: nunca chega vestido.
 */
export function aoReceber<T extends Carregavel & Pick<ItemDaFicha, 'id' | 'nome'>>(
  itens: readonly (Carregavel & Pick<ItemDaFicha, 'id' | 'nome'>)[],
  item: T,
): T {
  const solto: T = { ...item };
  delete solto.equipado;
  if (jeitoDeCarregar(solto) !== 'empunhar' || recusaParaEquipar(itens, solto) !== null) {
    return solto;
  }
  return { ...solto, equipado: true };
}

/**
 * As armas que a ficha carrega, postas nas mãos até encher as duas, na ordem da lista (o que já
 * estava nas mãos conta primeiro). A arma amaldiçoada sem a ligação fica: não serve de nada (Cap. 6).
 * É a migração das fichas de antes das mãos (versão 1): ali, "equipado" não mudava nada, e quase
 * ninguém marcava as armas; sem isto, entrariam no combate só com o Desarmado.
 */
export function armasNasMaos<
  T extends Carregavel & { maldicao?: unknown; ligado?: boolean | undefined },
>(itens: readonly T[]): T[] {
  let ocupadas = maosOcupadas(itens);
  return itens.map((item) => {
    if (item.equipado === true || !ehArma(item)) return item;
    if (item.maldicao && item.ligado !== true) return item;
    const maos = maosDoItem(item);
    if (ocupadas + maos > MAX_MAOS) return item;
    ocupadas += maos;
    return { ...item, equipado: true };
  });
}
