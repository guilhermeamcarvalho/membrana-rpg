// Auxiliares de leitura e interação dos passivos na aba Itens da mesa.
import {
  acoesUsaveis,
  beneficioDoItem,
  itemEquipado,
  nomeDaPericia,
  type ItemDaFicha,
} from '@membrana/shared';
import { etiquetasDoPassivo } from '../itens/estrutura.ts';

const EH_VISAO_TERMICA = /vis[aã]o\s+t[ée]rmica/i;
const TEXTO_VISAO_TERMICA = /anula penalidades por escurid[aã]o/i;

function normalizar(texto: string): string {
  return texto.trim().toLowerCase();
}

function nomeBaseDoItem(nome: string): string {
  return normalizar(nome.split(/[/(]/)[0] ?? nome);
}

/**
 * Etiquetas úteis do passivo dentro do cartão do próprio item: remove repetições redundantes do
 * nome do item (ex.: não repetir a etiqueta "Escudo" dentro do cartão "Escudo").
 */
export function passivosUteisDoItem(item: ItemDaFicha): string[] {
  const nomeCompleto = normalizar(item.nome);
  const nomeBase = nomeBaseDoItem(item.nome);
  return etiquetasDoPassivo(item.passivo).filter((etiqueta) => {
    const chave = normalizar(etiqueta);
    return chave !== nomeCompleto && chave !== nomeBase;
  });
}

export interface AtivoDoInventario {
  texto: string;
  itemId: string | null;
  /** O item liga e desliga e está ligado (a lanterna acesa): o chip fica dourado. */
  ligado: boolean;
  dica: string;
}

function itemDoAtivo(itens: readonly ItemDaFicha[], texto: string): ItemDaFicha | null {
  const equipados = itens.filter((i) => itemEquipado(i) && beneficioDoItem(i));
  if (texto === 'Escudo') {
    return equipados.find((i) => i.passivo?.escudo === true) ?? null;
  }
  if (/^Proteção\b/i.test(texto)) {
    return (
      equipados
        .filter((i) => (i.passivo?.protecao ?? 0) > 0)
        .sort((a, b) => (b.passivo?.protecao ?? 0) - (a.passivo?.protecao ?? 0))[0] ?? null
    );
  }
  if (/^Luz\b/i.test(texto)) {
    return (
      equipados
        .filter((i) => (i.passivo?.luzQuadrados ?? 0) > 0)
        .sort((a, b) => (b.passivo?.luzQuadrados ?? 0) - (a.passivo?.luzQuadrados ?? 0))[0] ?? null
    );
  }
  if (/^Visão térmica\b/i.test(texto)) {
    return (
      equipados.find(
        (i) => EH_VISAO_TERMICA.test(i.nome) || TEXTO_VISAO_TERMICA.test(i.descricao),
      ) ?? null
    );
  }
  const bonus = /^(.+)\s+\+([a-z0-9]+)$/i.exec(texto);
  if (bonus?.[1] && bonus[2]) {
    const pericia = normalizar(bonus[1]);
    const dado = normalizar(bonus[2]);
    return (
      equipados.find((i) => {
        const b = i.passivo?.bonusPericia;
        return (
          b !== undefined &&
          normalizar(nomeDaPericia(b.periciaId)) === pericia &&
          normalizar(b.dado) === dado
        );
      }) ?? null
    );
  }
  const pen = /^(.+)\s+−(\d+)$/.exec(texto);
  if (pen?.[1]) {
    const pericia = normalizar(pen[1]);
    return (
      itens.find(
        (i) =>
          itemEquipado(i) &&
          (i.passivo?.penalidades ?? []).some(
            (p) => normalizar(nomeDaPericia(p.periciaId)) === pericia,
          ),
      ) ?? null
    );
  }
  return null;
}

/**
 * Mapeia os textos de "Ativos dos itens equipados" para chips que levam ao item de onde vem cada
 * um. Só levam: ligar e desligar é no interruptor do cartão, para quem só quer ver de onde vem a luz
 * não apagá-la sem querer.
 */
export function ativosClicaveis(
  itens: readonly ItemDaFicha[],
  textos: readonly string[],
): AtivoDoInventario[] {
  return textos.map((texto) => {
    const item = itemDoAtivo(itens, texto);
    if (!item) return { texto, itemId: null, ligado: false, dica: texto };
    const ligado = acoesUsaveis(item).some((a) => a.tipo === 'alternar' && a.ligado === true);
    return { texto, itemId: item.id, ligado, dica: `Vem de ${item.nome}: clique para ver` };
  });
}
