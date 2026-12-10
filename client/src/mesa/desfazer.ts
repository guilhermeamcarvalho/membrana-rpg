// O Ctrl+Z do palco (issue 244): o servidor não guarda histórico, então quem desfaz é o cliente,
// mandando o comando inverso. A mesa grava na saída: cada comando desfazível que o servidor aceita
// vira uma entrada com o "antes" (a posição do token, os campos do prop, as formas do breu). Ao
// desfazer, a entrada confere se o item ainda está como ficou: se outra pessoa mexeu depois, não
// arranca de volta. Só as ações de quem está olhando, e só as últimas LIMITE_DA_PILHA.
import {
  cobreOMapa,
  type ComandoDaMesa,
  type FormaDoBreu,
  type PropNaMesa,
  type VisaoDaMesa,
} from '@membrana/shared';

export const LIMITE_DA_PILHA = 20;

type CamposDoProp = Partial<
  Pick<PropNaMesa, 'x' | 'y' | 'tamanho' | 'rotacao' | 'travado' | 'ordem'>
>;
const CAMPOS_DO_PROP = ['x', 'y', 'tamanho', 'rotacao', 'travado', 'ordem'] as const;

export type Entrada =
  | {
      tipo: 'token';
      rotulo: string;
      tokenId: string;
      nome: string;
      antes: { x: number; y: number };
      depois: { x: number; y: number };
    }
  | { tipo: 'prop'; rotulo: string; propId: string; antes: CamposDoProp; depois: CamposDoProp }
  | {
      tipo: 'breu';
      rotulo: string;
      modo: 'cobrir' | 'revelar';
      forma: FormaDoBreu;
      /** As áreas que já existiam: a nova é a que não está aqui. */
      idsAntes: readonly string[];
    };

/** O que mandar para desfazer, ou por que não dá. */
export type Inverso = { comando: ComandoDaMesa } | { recusa: string };

/** Folga para conferir posição: o servidor limita ao mapa, e o arredondamento varia. */
const PERTO = 0.5;
const mesmoPonto = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.abs(a.x - b.x) <= PERTO && Math.abs(a.y - b.y) <= PERTO;

const mesmaForma = (a: FormaDoBreu, b: FormaDoBreu) => JSON.stringify(a) === JSON.stringify(b);

/** A entrada de um comando desfazível, com o "antes" lido da visão atual; nula se não desfaz. */
export function registrar(comando: ComandoDaMesa, visao: VisaoDaMesa): Entrada | null {
  switch (comando.type) {
    case 'token.move': {
      const t = visao.tokens.find((x) => x.id === comando.tokenId);
      if (!t) return null;
      return {
        tipo: 'token',
        rotulo: `movimento de ${t.nome}`,
        tokenId: t.id,
        nome: t.nome,
        antes: { x: t.x, y: t.y },
        depois: { x: comando.x, y: comando.y },
      };
    }
    case 'prop.update': {
      const p = visao.props.find((x) => x.id === comando.propId);
      if (!p) return null;
      const antes: Record<string, unknown> = {};
      const depois: Record<string, unknown> = {};
      for (const campo of CAMPOS_DO_PROP) {
        if (comando[campo] === undefined) continue;
        antes[campo] = p[campo];
        depois[campo] = comando[campo];
      }
      return {
        tipo: 'prop',
        rotulo: 'mudança no prop',
        propId: p.id,
        antes: antes,
        depois: depois,
      };
    }
    case 'darkness.add':
    case 'darkness.reveal': {
      // Cobrir ou revelar o mapa inteiro troca o breu todo: não há uma forma só para tirar.
      if (!visao.mapa || cobreOMapa(comando.forma, visao.mapa)) return null;
      return {
        tipo: 'breu',
        rotulo: 'traço do Breu',
        modo: comando.type === 'darkness.add' ? 'cobrir' : 'revelar',
        forma: comando.forma,
        idsAntes: visao.breu.map((a) => a.id),
      };
    }
    default:
      return null;
  }
}

/** O comando que desfaz a entrada, conferindo que o item ainda está como ela deixou. */
export function inverso(entrada: Entrada, visao: VisaoDaMesa): Inverso {
  switch (entrada.tipo) {
    case 'token': {
      const t = visao.tokens.find((x) => x.id === entrada.tokenId);
      if (!t) return { recusa: `${entrada.nome} não está mais no mapa.` };
      if (!mesmoPonto(t, entrada.depois)) {
        return { recusa: `${entrada.nome} mudou depois: não dá para desfazer.` };
      }
      return { comando: { type: 'token.move', tokenId: t.id, ...entrada.antes } };
    }
    case 'prop': {
      const p = visao.props.find((x) => x.id === entrada.propId);
      if (!p) return { recusa: 'Esse prop não está mais no mapa.' };
      const mexido = (Object.keys(entrada.depois) as (keyof CamposDoProp)[]).some((campo) => {
        const quer = entrada.depois[campo];
        const tem = p[campo];
        return typeof quer === 'number' && typeof tem === 'number'
          ? Math.abs(quer - tem) > PERTO
          : quer !== tem;
      });
      if (mexido) return { recusa: 'O prop mudou depois: não dá para desfazer.' };
      return { comando: { type: 'prop.update', propId: p.id, ...entrada.antes } };
    }
    case 'breu': {
      const nova = visao.breu.find(
        (a) =>
          !entrada.idsAntes.includes(a.id) &&
          a.modo === entrada.modo &&
          mesmaForma(a.forma, entrada.forma),
      );
      if (!nova) return { recusa: 'Esse traço do Breu não está mais no mapa.' };
      return { comando: { type: 'darkness.remove', formaId: nova.id } };
    }
  }
}

/** A pilha com a entrada nova no topo, guardando só as últimas LIMITE_DA_PILHA. */
export const empilhar = (pilha: readonly Entrada[], entrada: Entrada): Entrada[] =>
  [...pilha, entrada].slice(-LIMITE_DA_PILHA);
