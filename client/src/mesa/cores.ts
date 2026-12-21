// As cores do canvas vêm dos mesmos tokens do CSS (client/src/styles/tokens.css, carregado pelo
// main.tsx): o Konva desenha fora do CSS, então lê as variáveis e guarda. Cor nenhuma mora aqui.
// O que é desenhado NO mapa usa os tokens --map-* (iguais nos dois temas); o que flutua sobre ele
// como controle (etiquetas, régua, ping) usa os da interface e segue o tema (escuro ou papel).

const NOMES = [
  'map-floor',
  'map-wall',
  'map-room',
  'map-grid',
  'map-grid-sombra',
  'map-darkness',
  'map-poi-vidro',
  'map-poi-descoberto',
  'map-passagem',
  'map-alcance',
  'map-alcance-linha',
  'map-area',
  'map-area-linha',
  'red-hi-a60',
  'map-ouro',
  'map-texto',
  'red-a40',
  'red-hi',
  'red',
  'gold',
  'gold-a14',
  'green',
  'npc',
  'av-red',
  'av-npc',
  'red-hi-a70',
  'tok-sombra',
  'tok-fresta',
  'tok-hover',
  'tok-contraste',
  'tok-laranja-fundo',
  'tok-laranja-anel',
  'tok-amarelo-fundo',
  'tok-amarelo-anel',
  'tok-verde-fundo',
  'tok-verde-anel',
  'tok-ciano-fundo',
  'tok-ciano-anel',
  'tok-azul-fundo',
  'tok-azul-anel',
  'tok-roxo-fundo',
  'tok-roxo-anel',
  'tok-rosa-fundo',
  'tok-rosa-anel',
  'tok-npc-fundo',
  'tok-npc-anel',
  'bg',
  'panel-glass',
  'line-3',
  'text',
  'white',
  'black',
  'black-a85',
  'paper',
  'ink',
] as const;

export type NomeDaCor = (typeof NOMES)[number];

/** A leitura guardada vale para um tema só: trocar o tema no Perfil lê de novo. */
let lidas: { tema: string; valores: Record<NomeDaCor, string> } | null = null;

export function cores(): Record<NomeDaCor, string> {
  const raiz = document.documentElement;
  const tema = raiz.dataset['tema'] ?? 'escuro';
  if (lidas?.tema === tema) return lidas.valores;
  const estilo = getComputedStyle(raiz);
  const valores = Object.fromEntries(
    NOMES.map((nome) => [nome, estilo.getPropertyValue(`--${nome}`).trim()]),
  ) as Record<NomeDaCor, string>;
  // Só guarda quando os tokens já estão na página (sem eles, tenta de novo na próxima vez).
  if (valores.bg) lidas = { tema, valores };
  return valores;
}
