// Entregar um item do Escudo do mestre a uma ficha do caso: o que a página do Escudo e a aba Itens
// da mesa (issue 243) usam em comum. O item vai inteiro (dados, ações, cargas, passivo e maldição,
// issue 239), respeitando o limite de espaços e de itens, com "Desfazer" no aviso.
import { useState } from 'react';
import {
  espacosDeItens,
  espacosOcupados,
  estruturaDoItem,
  textoDosDadosDoItem,
  type DadoDoItem,
  type EstruturaDoItem,
  type FichaOp2,
  type ItemDaFicha,
  type ItemDoMestre,
  type Personagem,
} from '@membrana/shared';
import { ErroDaApi, pedir } from '../auth/api.ts';
import { MAX_ITENS, novoIdDeItem } from '../pages/Ficha/Abas.tsx';
import { primeiroNome } from '../personagens/formatos.ts';
import { useCarga, useToast, type UsoDaCarga } from '../ui/index.ts';

export const URL_DOS_ITENS = '/api/me/itens';

/** Um item do mestre como a lista e a entrega o veem. */
export interface ItemNaLista extends EstruturaDoItem {
  chave: string;
  nome: string;
  categoria: string;
  espacos: number;
  descricao: string;
  dados: DadoDoItem[];
}

export const doMestre = (item: ItemDoMestre): ItemNaLista => ({
  chave: item.id,
  nome: item.nome,
  categoria: item.categoria,
  espacos: item.espacos,
  descricao: item.descricao,
  dados: item.dados,
  ...estruturaDoItem(item),
});

/** Para a busca: sem acento e sem diferença de maiúscula. */
export const semAcento = (texto: string) =>
  texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** `termo` já passado por `semAcento`. */
export const combina = (item: ItemNaLista, termo: string) =>
  !termo ||
  semAcento(
    `${item.nome} ${item.categoria} ${item.descricao} ${textoDosDadosDoItem(item.dados)}`,
  ).includes(termo);

/** Nome curto de quem recebe, para os botões e avisos. */
export const nomeDeQuemRecebe = (ficha: FichaOp2) => primeiroNome(ficha.nome) || ficha.nome;

/** Por que o item não cabe na ficha, ou `null` se cabe. */
export function motivoParaNaoEntregar(ficha: FichaOp2, item: ItemNaLista): string | null {
  const nome = nomeDeQuemRecebe(ficha);
  const espacos = espacosDeItens(ficha.atributos);
  const ocupados = espacosOcupados(ficha.itens);
  if (ficha.itens.length >= MAX_ITENS) {
    return `O inventário de ${nome} atingiu o máximo de ${String(MAX_ITENS)} itens.`;
  }
  if (ocupados + item.espacos > espacos) {
    return `Sem espaço no inventário de ${nome} (${String(ocupados)}/${String(espacos)} espaços).`;
  }
  return null;
}

/** O item como entra na ficha, com um id que não colide com os que ela já tem. */
export function itemEntregue(
  item: ItemNaLista,
  itensAtuais: readonly ItemDaFicha[],
  agora: number,
): ItemDaFicha {
  return {
    id: novoIdDeItem(itensAtuais, agora),
    nome: item.nome.slice(0, 80),
    descricao: item.descricao.slice(0, 500),
    espacos: item.espacos,
    ...(item.categoria && { categoria: item.categoria }),
    ...(item.dados.length > 0 && { dados: item.dados }),
    ...estruturaDoItem(item),
  };
}

export interface EntregaNaFicha {
  uso: UsoDaCarga<Personagem>;
  salvando: boolean;
  /** Põe o item na ficha e avisa, com "Desfazer". Não faz nada se não couber ou já estiver salvando. */
  entregar: (ficha: FichaOp2, item: ItemNaLista) => Promise<void>;
}

/**
 * Carrega a ficha que recebe e entrega itens a ela. `versao` entra na chave da carga para a ficha
 * acompanhar mudanças vindas de fora (na mesa, o `character.changed`).
 */
export function useEntregaNaFicha(personagemId: string, versao = 0): EntregaNaFicha {
  const toast = useToast();
  const url = `/api/personagens/${encodeURIComponent(personagemId)}`;
  const uso = useCarga(`${url}#${String(versao)}`, (signal) =>
    pedir<{ personagem: Personagem }>(url, { signal }).then((r) => r.personagem),
  );
  const [salvando, setSalvando] = useState(false);

  async function salvarItens(ficha: FichaOp2, itens: ItemDaFicha[]) {
    const { personagem } = await pedir<{ personagem: Personagem }>(url, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ficha: { ...ficha, itens } }),
    });
    uso.mudar(() => personagem);
    return personagem.ficha;
  }

  async function entregar(ficha: FichaOp2, item: ItemNaLista) {
    if (salvando || motivoParaNaoEntregar(ficha, item)) return;
    const antes = ficha.itens;
    const nome = nomeDeQuemRecebe(ficha);
    const espacos = espacosDeItens(ficha.atributos);
    setSalvando(true);
    try {
      const salva = await salvarItens(ficha, [...antes, itemEntregue(item, antes, Date.now())]);
      toast.show({
        type: 'ok',
        title: `${item.nome} entregue a ${nome}`,
        text: `${String(espacosOcupados(salva.itens))}/${String(espacos)} espaços ocupados.`,
        action: {
          label: 'Desfazer',
          onClick: () => {
            void salvarItens(salva, antes).then(
              () => {
                toast.show({ type: 'info', title: `${item.nome} saiu do inventário` });
              },
              () => {
                toast.show({
                  type: 'err',
                  title: 'Não foi possível desfazer',
                  text: 'Tire o item direto na ficha.',
                });
              },
            );
          },
        },
      });
    } catch (e) {
      toast.show({
        type: 'err',
        title: 'Não deu para entregar o item',
        text: e instanceof ErroDaApi ? e.message : 'Tente de novo em instantes.',
      });
    } finally {
      setSalvando(false);
    }
  }

  return { uso, salvando, entregar };
}
