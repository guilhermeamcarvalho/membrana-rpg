// A busca do Escudo (Ctrl+K): junta o que há em todas as cenas do caso (salas, pontos e pistas,
// vindos de GET /escudo/busca) com o que é do caso inteiro (pistas guardadas, NPCs, segredos,
// relógios, regras e os itens do mestre). Aqui se montam, filtram e agrupam os resultados; a
// janela é a BuscaDoEscudo.
import type { ItemDoMestre, NotasDoEscudo, PistaDoCaso } from '@membrana/shared';
import { normalizar } from '../../mesa/paleta.ts';

interface CoisaDaCena {
  id: string;
  texto: string;
}

export interface CenaNaBusca {
  mapaId: string;
  nome: string;
  salas: (CoisaDaCena & { nome: string })[];
  pois: (CoisaDaCena & {
    nome: string;
    /** Preso ao token de um NPC: as informações são do NPC. */
    tokenId?: string | null;
    /** As informações do ponto: a janela "Ligar caminho" liga uma delas a um segredo. */
    informacoes?: { id: string; periciaId: string; nivel: number; texto: string }[];
  })[];
  pistas: (CoisaDaCena & { titulo: string })[];
}

export interface IndiceDaBusca {
  cenas?: CenaNaBusca[];
}

/** Onde fica o que a busca achou: o elemento (`data-busca`), o card dele e, se for de uma cena, qual. */
export interface AlvoDaBusca {
  chave: string;
  card: string;
  /** O mapa da cena; sem ele, é do caso e vale em qualquer cena. */
  cena?: string;
}

export type TipoDaBusca =
  'sala' | 'poi' | 'pista' | 'npc' | 'segredo' | 'relogio' | 'regra' | 'item';

/** Cada tipo: a pill da linha e o rótulo do filtro, na ordem da barra de filtros. */
export const TIPOS_DA_BUSCA: readonly { tipo: TipoDaBusca; pill: string; filtro: string }[] = [
  { tipo: 'sala', pill: 'Sala', filtro: 'Salas' },
  { tipo: 'poi', pill: 'Ponto', filtro: 'Pontos' },
  { tipo: 'pista', pill: 'Pista', filtro: 'Pistas' },
  { tipo: 'npc', pill: 'NPC', filtro: 'NPCs' },
  { tipo: 'segredo', pill: 'Segredo', filtro: 'Segredos' },
  { tipo: 'relogio', pill: 'Relógio', filtro: 'Relógios' },
  { tipo: 'regra', pill: 'Regra', filtro: 'Regras' },
  { tipo: 'item', pill: 'Item', filtro: 'Itens' },
];

export const pillDoTipo = (tipo: TipoDaBusca) =>
  TIPOS_DA_BUSCA.find((t) => t.tipo === tipo)?.pill ?? '';

export interface ResultadoDaBusca {
  /** Estável entre visitas: é o que os recentes guardam. */
  id: string;
  tipo: TipoDaBusca;
  titulo: string;
  /** O grupo na lista: "Cena · Porão", "Pistas do caso", "Itens"… */
  grupo: string;
  /** O grupo é a cena que está na mesa. */
  naMesa: boolean;
  /** O texto em que também se busca (notas, contexto, descrição). */
  palavras: string;
  alvo: AlvoDaBusca;
}

export function resultadosDaBusca({
  cenas,
  cenaMostrada,
  cenaDaMesa,
  notas,
  pistasDoCaso,
  itens,
}: {
  cenas: readonly CenaNaBusca[];
  /** A cena que o Escudo mostra agora: vem logo depois da que está na mesa. */
  cenaMostrada: string | null;
  cenaDaMesa: string | null;
  notas: NotasDoEscudo;
  pistasDoCaso: readonly PistaDoCaso[];
  itens: readonly ItemDoMestre[];
}): ResultadoDaBusca[] {
  const peso = (mapaId: string) => (mapaId === cenaDaMesa ? 0 : mapaId === cenaMostrada ? 1 : 2);
  // sort é estável: dentro do mesmo peso, a ordem das cenas do caso fica.
  const ordenadas = [...cenas].sort((a, b) => peso(a.mapaId) - peso(b.mapaId));
  const daCena = ordenadas.flatMap((c): ResultadoDaBusca[] => {
    const grupo = `Cena · ${c.nome}`;
    const naMesa = c.mapaId === cenaDaMesa;
    const base = (tipo: TipoDaBusca, id: string, card: string) => ({
      id: `${c.mapaId}:${tipo}:${id}`,
      tipo,
      grupo,
      naMesa,
      alvo: { chave: `${tipo}:${id}`, card, cena: c.mapaId },
    });
    return [
      ...c.salas.map((s) => ({
        ...base('sala', s.id, 'escudo-salas'),
        titulo: s.nome,
        palavras: s.texto,
      })),
      ...c.pois.map((p) => ({
        ...base('poi', p.id, 'escudo-pois'),
        titulo: p.nome,
        palavras: `ponto de interesse ${p.texto}`,
      })),
      ...c.pistas.map((p) => ({
        ...base('pista', p.id, 'escudo-pistas'),
        titulo: p.titulo,
        palavras: p.texto,
      })),
    ];
  });

  const doCaso = (
    tipo: TipoDaBusca,
    id: string,
    titulo: string,
    grupo: string,
    card: string,
    palavras: string,
  ): ResultadoDaBusca => ({
    id: `caso:${tipo}:${id}`,
    tipo,
    titulo,
    grupo,
    naMesa: false,
    palavras,
    alvo: { chave: `${tipo}:${id}`, card },
  });
  return [
    ...daCena,
    ...pistasDoCaso.map((p) =>
      doCaso(
        'pista',
        p.id,
        p.titulo,
        'Pistas do caso',
        'escudo-pistas',
        `${p.texto} ${p.notaMestre}`,
      ),
    ),
    ...notas.ameacas.map((n) =>
      doCaso('npc', n.id, n.titulo, 'Ameaças e NPCs', 'escudo-ameacas', `ameaça ${n.texto}`),
    ),
    ...notas.segredos.map((s) =>
      doCaso('segredo', s.id, s.titulo, 'Segredos e relógios', 'escudo-segredos', s.texto),
    ),
    ...notas.relogios.map((r) =>
      doCaso('relogio', r.id, r.titulo, 'Segredos e relógios', 'escudo-segredos', ''),
    ),
    ...notas.regras.map((r) =>
      doCaso('regra', r.id, r.titulo, 'Regras na mão', 'escudo-regras', r.texto),
    ),
    ...itens.map((i) =>
      doCaso('item', i.id, i.nome, 'Itens', 'escudo-itens', `${i.categoria} ${i.descricao}`),
    ),
  ];
}

/**
 * Sem acento e sem caixa, cada palavra digitada precisa aparecer no título, no grupo, no tipo ou no
 * texto. Dentro de cada grupo, quem começa com o que foi digitado sobe.
 */
export function filtrarResultados(
  resultados: readonly ResultadoDaBusca[],
  busca: string,
  tipo: TipoDaBusca | null,
): ResultadoDaBusca[] {
  const termos = normalizar(busca).split(/\s+/).filter(Boolean);
  const achados = resultados.filter(
    (r) =>
      (!tipo || r.tipo === tipo) &&
      termos.every((t) =>
        normalizar(`${r.titulo} ${r.grupo} ${pillDoTipo(r.tipo)} ${r.palavras}`).includes(t),
      ),
  );
  const primeiro = termos[0];
  if (!primeiro) return achados;
  const ordemDoGrupo = new Map<string, number>();
  for (const r of achados)
    if (!ordemDoGrupo.has(r.grupo)) ordemDoGrupo.set(r.grupo, ordemDoGrupo.size);
  const comeca = (r: ResultadoDaBusca) => (normalizar(r.titulo).startsWith(primeiro) ? 0 : 1);
  return [...achados].sort(
    (a, b) =>
      (ordemDoGrupo.get(a.grupo) ?? 0) - (ordemDoGrupo.get(b.grupo) ?? 0) || comeca(a) - comeca(b),
  );
}

export interface GrupoDaBusca {
  grupo: string;
  naMesa: boolean;
  resultados: ResultadoDaBusca[];
}

/** Junta os resultados por grupo, na ordem em que cada grupo aparece. */
export function agruparResultados(resultados: readonly ResultadoDaBusca[]): GrupoDaBusca[] {
  const grupos = new Map<string, GrupoDaBusca>();
  for (const r of resultados) {
    const grupo = grupos.get(r.grupo);
    if (grupo) grupo.resultados.push(r);
    else grupos.set(r.grupo, { grupo: r.grupo, naMesa: r.naMesa, resultados: [r] });
  }
  return [...grupos.values()];
}

/* ---------- Recentes: os últimos resultados escolhidos, por caso, neste navegador ---------- */

export const MAX_RECENTES = 5;
const chaveDosRecentes = (campanhaId: string) => `membrana:escudo-busca-recentes:${campanhaId}`;

export function lerRecentes(campanhaId: string): string[] {
  try {
    const lido: unknown = JSON.parse(
      window.localStorage.getItem(chaveDosRecentes(campanhaId)) ?? '[]',
    );
    return Array.isArray(lido)
      ? lido.filter((id): id is string => typeof id === 'string').slice(0, MAX_RECENTES)
      : [];
  } catch {
    return [];
  }
}

export function lembrarRecente(campanhaId: string, id: string): string[] {
  const proximos = [id, ...lerRecentes(campanhaId).filter((r) => r !== id)].slice(0, MAX_RECENTES);
  try {
    window.localStorage.setItem(chaveDosRecentes(campanhaId), JSON.stringify(proximos));
  } catch {
    // Sem armazenamento: os recentes valem só nesta visita.
  }
  return proximos;
}
