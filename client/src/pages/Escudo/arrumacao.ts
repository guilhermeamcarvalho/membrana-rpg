// A arrumação dos cards do Escudo: em que coluna (trilha) e em que ordem cada um fica. O mestre
// arrasta os cards (ou usa as setas na alça); a arrumação fica no aparelho, por caso e por número
// de colunas, porque 3 colunas largas e 1 coluna no celular pedem arrumações diferentes.
import { useCallback, useState } from 'react';

export type Colunas = 1 | 2 | 3;
export type Trilhas = string[][];
export type Direcao = 'cima' | 'baixo' | 'esquerda' | 'direita';

/** Os cards na ordem de sempre, para cada largura. */
export const ARRUMACAO_PADRAO: Record<Colunas, Trilhas> = {
  3: [
    ['escudo-grupo', 'escudo-salas', 'escudo-segredos'],
    ['escudo-pistas', 'escudo-pois'],
    ['escudo-ameacas', 'escudo-itens', 'escudo-regras'],
  ],
  2: [
    ['escudo-grupo', 'escudo-salas', 'escudo-pois', 'escudo-segredos'],
    ['escudo-pistas', 'escudo-ameacas', 'escudo-itens', 'escudo-regras'],
  ],
  1: [
    [
      'escudo-grupo',
      'escudo-salas',
      'escudo-pistas',
      'escudo-pois',
      'escudo-ameacas',
      'escudo-itens',
      'escudo-segredos',
      'escudo-regras',
    ],
  ],
};

/**
 * Acerta uma arrumação salva com a de agora: tantas trilhas quanto colunas, sem cards que não
 * existem mais nem repetidos, e os cards novos no lugar padrão deles.
 */
export function normalizar(salva: unknown, colunas: Colunas): Trilhas {
  const padrao = ARRUMACAO_PADRAO[colunas];
  const conhecidos = new Set(padrao.flat());
  if (!Array.isArray(salva) || salva.length !== colunas) return padrao.map((t) => [...t]);
  const vistos = new Set<string>();
  const trilhas: Trilhas = salva.map((trilha) =>
    (Array.isArray(trilha) ? trilha : []).filter((id): id is string => {
      if (typeof id !== 'string' || !conhecidos.has(id) || vistos.has(id)) return false;
      vistos.add(id);
      return true;
    }),
  );
  padrao.forEach((trilha, i) => {
    for (const id of trilha) if (!vistos.has(id)) trilhas[i]?.push(id);
  });
  return trilhas;
}

export function igualAoPadrao(trilhas: Trilhas, colunas: Colunas): boolean {
  return JSON.stringify(trilhas) === JSON.stringify(ARRUMACAO_PADRAO[colunas]);
}

/** Onde o card está: a trilha e a posição nela. */
export function posicaoDe(trilhas: Trilhas, id: string): { trilha: number; indice: number } | null {
  for (const [trilha, cards] of trilhas.entries()) {
    const indice = cards.indexOf(id);
    if (indice !== -1) return { trilha, indice };
  }
  return null;
}

/**
 * Leva o card para a trilha `trilha`, antes do card que hoje está em `indice` (contando com ele
 * ainda no lugar antigo, como o ponteiro vê a tela).
 */
export function mover(trilhas: Trilhas, id: string, trilha: number, indice: number): Trilhas {
  const origem = posicaoDe(trilhas, id);
  if (!origem || trilha < 0 || trilha >= trilhas.length) return trilhas;
  const novas = trilhas.map((t) => t.filter((c) => c !== id));
  const ajuste = origem.trilha === trilha && origem.indice < indice ? 1 : 0;
  const destino = novas[trilha] ?? [];
  const lugar = Math.max(0, Math.min(indice - ajuste, destino.length));
  destino.splice(lugar, 0, id);
  return novas;
}

/** Um passo pelo teclado: sobe, desce ou vai para a coluna ao lado (na mesma altura). */
export function moverPasso(trilhas: Trilhas, id: string, direcao: Direcao): Trilhas {
  const origem = posicaoDe(trilhas, id);
  if (!origem) return trilhas;
  const { trilha, indice } = origem;
  if (direcao === 'cima') return indice === 0 ? trilhas : mover(trilhas, id, trilha, indice - 1);
  if (direcao === 'baixo') {
    const tamanho = trilhas[trilha]?.length ?? 0;
    return indice >= tamanho - 1 ? trilhas : mover(trilhas, id, trilha, indice + 2);
  }
  const ao = direcao === 'esquerda' ? trilha - 1 : trilha + 1;
  if (ao < 0 || ao >= trilhas.length) return trilhas;
  return mover(trilhas, id, ao, Math.min(indice, trilhas[ao]?.length ?? 0));
}

type Salvas = Partial<Record<Colunas, unknown>>;

/** As arrumações sem a desta largura (volta ao padrão). */
const semAs = (salvas: Salvas, colunas: Colunas): Salvas =>
  Object.fromEntries(Object.entries(salvas).filter(([k]) => k !== String(colunas)));

const chave = (campanhaId: string) => `membrana:escudo-arrumacao:${campanhaId}`;

function lerTudo(campanhaId: string): Salvas {
  try {
    const bruto = window.localStorage.getItem(chave(campanhaId));
    const lido: unknown = bruto ? JSON.parse(bruto) : null;
    return lido && typeof lido === 'object' ? lido : {};
  } catch {
    return {};
  }
}

function gravar(campanhaId: string, colunas: Colunas, trilhas: Trilhas | null) {
  try {
    const tudo = semAs(lerTudo(campanhaId), colunas);
    if (trilhas) tudo[colunas] = trilhas;
    window.localStorage.setItem(chave(campanhaId), JSON.stringify(tudo));
  } catch {
    // Sem armazenamento (modo privado cheio): a arrumação vale só até recarregar.
  }
}

/** A arrumação de agora, com o que muda e o que volta ao padrão. */
export function useArrumacaoDoEscudo(campanhaId: string, colunas: Colunas) {
  const [salvas, setSalvas] = useState(() => lerTudo(campanhaId));
  const trilhas = normalizar(salvas[colunas], colunas);

  const definir = useCallback(
    (proximas: Trilhas) => {
      const padrao = igualAoPadrao(proximas, colunas);
      gravar(campanhaId, colunas, padrao ? null : proximas);
      setSalvas((atual) => (padrao ? semAs(atual, colunas) : { ...atual, [colunas]: proximas }));
    },
    [campanhaId, colunas],
  );

  return {
    trilhas,
    personalizada: !igualAoPadrao(trilhas, colunas),
    definir,
    restaurar: () => {
      definir(ARRUMACAO_PADRAO[colunas].map((t) => [...t]));
    },
  };
}
