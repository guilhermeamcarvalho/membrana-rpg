// Constantes de Ordem 2 · Livro de Regras da Mesa v1.2: condições, tabela de esgotamento mental,
// marcas permanentes, escala de DT, áreas de Aptidão, pesos de carga, patamares de ameaça e XP.

export interface CondicaoOp2 {
  id: string;
  nome: string;
  resumo: string;
  comoSai: string;
}

/** As 13 condições (Cap. 4, p. 29 e Consulta rápida, p. 62). Não acumulam consigo mesmas. */
export const CONDICOES_OP2: readonly CondicaoOp2[] = [
  {
    id: 'abalado',
    nome: 'Abalado',
    resumo: '−1 passo em testes de Emoção e em Disciplina.',
    comoSai: 'Fim da cena, ou ação de alguém que acalme (Persuasão DT 7).',
  },
  {
    id: 'agarrado',
    nome: 'Agarrado',
    resumo: '−1 passo em tudo; não se move; só ataca com armas leves.',
    comoSai: 'Ação importante: Atletismo ou Acrobacia contra a Luta de quem agarra.',
  },
  {
    id: 'apavorado',
    nome: 'Apavorado',
    resumo: 'Precisa usar a ação importante para se afastar da fonte do medo; −1 passo em tudo.',
    comoSai: 'Fim da cena, ou ficar fora da vista da fonte por 1 rodada.',
  },
  {
    id: 'caido',
    nome: 'Caído',
    resumo: '−1 passo em Luta e na esquiva; ataques à distância contra você têm −1 passo.',
    comoSai: 'Levantar é uma ação menor.',
  },
  {
    id: 'cego',
    nome: 'Cego',
    resumo: 'Falha em tudo que dependa da visão; −2 passos em ataques; não esquiva.',
    comoSai: 'Conforme o efeito.',
  },
  {
    id: 'em-chamas',
    nome: 'Em chamas',
    resumo: 'd6 de dano no fim de cada rodada.',
    comoSai: 'Ação importante para rolar no chão ou apagar com água ou um pano.',
  },
  {
    id: 'exposto',
    nome: 'Exposto',
    resumo: '−1 passo em tudo.',
    comoSai: 'Fim da próxima rodada.',
  },
  {
    id: 'inconsciente',
    nome: 'Inconsciente',
    resumo:
      'Não age, não reage; corpo a corpo e tiro à queima-roupa contra você acertam automaticamente (tiro de mais longe continua contra DT 7).',
    comoSai: 'Em personagens, cura de 1 PV ou mais acorda (NPCs a 0 PV não acordam).',
  },
  {
    id: 'lento',
    nome: 'Lento',
    resumo: 'Por rodada, só a ação importante ou o movimento, não os dois.',
    comoSai: 'Conforme o efeito.',
  },
  {
    id: 'paralisado',
    nome: 'Paralisado',
    resumo: 'Perde a próxima ação importante e não pode esquivar.',
    comoSai: 'Depois dessa ação perdida.',
  },
  {
    id: 'sangrando',
    nome: 'Sangrando',
    resumo: 'Perde 1 PV no fim de cada rodada.',
    comoSai: 'Medicina DT 7 (ação importante) ou qualquer cura.',
  },
  {
    id: 'surpreendido',
    nome: 'Surpreendido',
    resumo: 'Não pode esquivar nem revidar o primeiro ataque que sofrer.',
    comoSai: 'Depois desse ataque, ou no fim da primeira rodada.',
  },
  {
    id: 'perturbado',
    nome: 'Perturbado',
    resumo:
      'PD abaixo da metade do máximo: na 1ª vez na cena, role Esgotamento mental (d12); dura até os PD voltarem acima da metade.',
    comoSai: 'Recuperar PD acima da metade.',
  },
] as const;

/** Tabela de Esgotamento mental (d12) ao ficar Perturbado (Cap. 4, p. 31, casa). */
export const TABELA_ESGOTAMENTO_MENTAL_OP2 = [
  { d12: 1, nome: 'Mãos trêmulas', efeito: '−1 passo em Pontaria e Crime.' },
  { d12: 2, nome: 'Branco', efeito: 'Não pode examinar, só investigar.' },
  {
    d12: 3,
    nome: 'Gatilho',
    efeito: '−1 passo em todo teste contra o que você enfrentava quando ficou Perturbado.',
  },
  { d12: 4, nome: 'Disperso', efeito: '−1 passo em testes que usam kit, ferramenta ou aparelho.' },
  { d12: 5, nome: 'Esquecido', efeito: 'Na primeira rodada de cada combate, fica Lento.' },
  { d12: 6, nome: 'Pavio curto', efeito: '−1 passo em Persuasão e Enganação.' },
  { d12: 7, nome: 'Exausto', efeito: '−1 passo em Atletismo e Vigor.' },
  { d12: 8, nome: 'Visão de túnel', efeito: '−1 passo em Percepção.' },
  { d12: 9, nome: 'Reflexo lento', efeito: 'Não pode revidar.' },
  { d12: 10, nome: 'Sobrecarga', efeito: 'Habilidades e rituais custam +1 PD.' },
  { d12: 11, nome: 'Fechado', efeito: 'Não pode ajudar nem receber ajuda.' },
  { d12: 12, nome: 'À beira do colapso', efeito: '−1 passo em Disciplina.' },
] as const;

/** Marcas permanentes (d6) após sobreviver a 0 PV ou 0 PD (Cap. 7, pp. 51–52). */
export const MARCAS_PERMANENTES_OP2 = [
  {
    d6: 1,
    ferimento: 'Cicatriz no rosto: −1 passo em Enganação para passar despercebido',
    trauma: 'Medo do escuro: Abalado em escuridão total',
  },
  {
    d6: 2,
    ferimento: 'Joelho ruim: correr cobre só 10 quadrados',
    trauma: 'Insônia: o descanso recupera 2 PD a menos',
  },
  {
    d6: 3,
    ferimento: 'Mão trêmula: −1 passo em Crime para destrancar',
    trauma: 'Sobressalto: não pode usar a ação preparar',
  },
  {
    d6: 4,
    ferimento: 'Pulmão fraco: −1 passo em Vigor contra asfixia',
    trauma: 'Vozes: −1 passo em Percepção auditiva',
  },
  {
    d6: 5,
    ferimento: 'Costela mal colada: −1 PV máximo',
    trauma: 'Desconfiança: não recebe ajuda de NPCs que acabou de conhecer',
  },
  {
    d6: 6,
    ferimento: 'Marca estranha que não cicatriza: criaturas do mesmo elemento te reconhecem',
    trauma: 'Esgotamento permanente: o efeito de esgotamento mental que você tinha vira permanente',
  },
] as const;

/** As marcas permanentes pelo nome ("Mão trêmula", "Insônia"...), na ordem da tabela: ferimento e trauma. */
export const MARCAS_OP2 = MARCAS_PERMANENTES_OP2.flatMap((m) =>
  [m.ferimento, m.trauma].map((texto) => {
    const [nome = texto, ...efeito] = texto.split(':');
    return { nome: nome.trim(), efeito: efeito.join(':').trim(), d6: m.d6 };
  }),
);

export const AREAS_APTIDAO_OP2 = [
  'Artes',
  'Atualidades',
  'Burocracia',
  'Exatas',
  'Humanas',
  'Tática',
] as const;
export type AreaAptidaoOp2 = (typeof AREAS_APTIDAO_OP2)[number];

export const ESCALA_DT_OP2 = [
  { dt: 4, nome: 'Trivial' },
  { dt: 6, nome: 'Fácil' },
  { dt: 7, nome: 'Padrão' },
  { dt: 8, nome: 'Exige atenção' },
  { dt: 10, nome: 'Difícil' },
  { dt: 13, nome: 'Muito difícil' },
  { dt: 16, nome: 'Quase impossível' },
] as const;

export const PESOS_DE_ESPACO_OP2 = [
  { espacos: 0, nome: 'Desprezível' },
  { espacos: 1, nome: 'Normal' },
  { espacos: 2, nome: 'Volumoso' },
  { espacos: 5, nome: 'Pesado' },
  { espacos: 10, nome: 'Muito pesado' },
] as const;

/** Patamares de ameaça (Cap. 7, p. 50; Cap. 8, p. 53 — valores base para grupos de nível 2). */
export const PATAMARES_AMEACA_OP2 = {
  capanga: {
    nome: 'Capanga',
    pontos: 1,
    pvMin: 6,
    pvMax: 8,
    protecaoMax: 1,
    dt: 5,
    danoMental: '1',
    dano: 'RA+1 ou +2',
  },
  tenente: {
    nome: 'Tenente',
    pontos: 4,
    pvMin: 10,
    pvMax: 16,
    protecaoMax: 2,
    dt: 7,
    danoMental: '2',
    dano: 'RA+1 a +3',
  },
  chefe: {
    nome: 'Chefe',
    pontos: 8,
    pvMin: 20,
    pvMax: 24,
    protecaoMax: 2,
    dt: 10,
    danoMental: 'd4',
    dano: 'RA+2, com alcance',
  },
} as const;

export const XP_POR_NIVEL_MULTIPLICADOR = 30;
export const xpParaProximoNivel = (nivelAtual: number): number =>
  Math.max(1, nivelAtual) * XP_POR_NIVEL_MULTIPLICADOR;
