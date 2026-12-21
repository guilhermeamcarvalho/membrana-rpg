// Fluxo de ataque (#235): declarar → reagir → resolver → aplicar, com a regra oficial do dano,
// os modos assistido/automático/manual, as permissões e o que o jogador recebe.
import { afterEach, describe, expect, it } from 'vitest';
import {
  fichaDoDavi,
  migrarFicha,
  type EventoDaMesa,
  type FichaDeAmeaca,
  type ParticipanteDoCombate,
  type Rng,
} from '@membrana/shared';
import { eq } from 'drizzle-orm';
import { campaigns, characters } from '../db/schema.ts';
import { bancoDeTeste, casoDeTeste, mapaDeTeste } from '../teste/apoio.ts';
import type { ResultadoDoComando } from './Mesa.ts';
import { Mesas } from './mesas.ts';
import { projetarEstado, projetarEventos } from './projecao.ts';

const bancos: { close: () => void }[] = [];
afterEach(() => {
  for (const banco of bancos.splice(0)) banco.close();
});

/** O sorteio devolve estes valores em ordem, e recomeça: 0 tira 1 no dado; 0,999, o máximo. */
function fila(...valores: number[]): Rng & { trocar: (...novos: number[]) => void } {
  let lista = valores;
  let i = 0;
  const rng = (() => {
    const v = lista[i % lista.length] ?? 0;
    i += 1;
    return v;
  }) as Rng & { trocar: (...novos: number[]) => void };
  rng.trocar = (...novos: number[]) => {
    lista = novos;
    i = 0;
  };
  return rng;
}

const ZUMBI: FichaDeAmeaca = {
  fisico: 'd8',
  mente: 'd4',
  emocao: 'd4',
  acrobacia: 'd4',
  luta: 'd10',
  pontaria: 'd4',
  pvMax: 12,
  rd: 1,
};

function montar(
  modo?: 'manual' | 'assistido' | 'automatico',
  {
    modoDados = 'virtual',
    ocupacao,
    itens = [],
    extra = {},
    zumbi = ZUMBI,
  }: {
    modoDados?: 'virtual' | 'fisico';
    ocupacao?: string;
    /** Itens a mais na ficha da Davi, depois da faca, do escudo e do colete. */
    itens?: Record<string, unknown>[];
    /** Campos da ficha trocados (caminho, nível, PD). */
    extra?: Record<string, unknown>;
    /** A ficha do zumbi no Escudo. */
    zumbi?: FichaDeAmeaca;
  } = {},
) {
  const { db, sqlite } = bancoDeTeste();
  const pessoas = casoDeTeste({ db });
  mapaDeTeste({ db }, pessoas.caso, { ativo: true });
  // A Davi leva uma faca, um escudo e um colete (os textos como o catálogo grava na ficha).
  const ficha = {
    ...fichaDoDavi(),
    ...(ocupacao !== undefined && { ocupacao }),
    modoDados,
    itens: [
      {
        id: 'faca',
        nome: 'Faca',
        descricao: 'Cat. 0 · Corpo a corpo · Dano: RA+1',
        espacos: 1,
        equipado: true,
      },
      {
        id: 'escudo',
        nome: 'Escudo',
        descricao: 'Cat. 0 · Redução de dano +1 (3 ao bloquear)',
        espacos: 2,
      },
      { id: 'colete', nome: 'Colete leve', descricao: 'Redução de dano 2', espacos: 2 },
      ...itens,
    ],
    ...extra,
  };
  db.update(characters).set({ ficha }).where(eq(characters.id, pessoas.davi)).run();

  const sorteio = fila(0.999);
  const mesas = new Mesas(db, { sorteio });
  bancos.push({
    close: () => {
      mesas.salvarTudo();
      sqlite.close();
    },
  });
  const mesa = mesas.obter(pessoas.caso);
  const participantes: ParticipanteDoCombate[] = [
    {
      id: 'p_davi',
      tipo: 'jogador',
      nome: 'Davi',
      tokenId: null,
      donoId: pessoas.bia.id,
      personagemId: pessoas.davi,
      iniciativa: 12,
      oculto: false,
      incapacitado: false,
      condicoes: [],
    },
    {
      id: 'p_zumbi',
      tipo: 'npc',
      nome: 'Zumbi',
      tokenId: null,
      donoId: null,
      personagemId: null,
      iniciativa: 8,
      oculto: false,
      incapacitado: false,
      condicoes: [],
      pv: 12,
      pvMax: 12,
      pd: 0,
      pdMax: 0,
      protecao: 1,
      ficha: zumbi,
    },
  ];
  const inicio = mesa.aplicar(pessoas.ana, {
    type: 'combat.start',
    participantes,
    ...(modo && { modo }),
  });
  if (!inicio.ok) throw new Error(inicio.motivo);
  const fichaDaDavi = () =>
    migrarFicha(db.select().from(characters).where(eq(characters.id, pessoas.davi)).get()?.ficha);
  return { mesa, sorteio, fichaDaDavi, db, ...pessoas };
}

function ok(r: ResultadoDoComando) {
  if (!r.ok) throw new Error(`recusado: ${r.motivo}`);
  return r;
}

function motivo(r: ResultadoDoComando): string {
  if (r.ok) throw new Error('era para recusar');
  return r.motivo;
}

const resolvido = (eventos: EventoDaMesa[]) => {
  const e = eventos.find((x) => x.type === 'combat.attackResolved');
  if (e?.type !== 'combat.attackResolved') throw new Error('sem resolução');
  return e;
};

/** Os dados que o modal de rolagem manda: rolados no app, nesta ordem (atributo, perícia, extras). */
const app = (...valores: number[]) => ({ valores, origem: 'app' as const });

const ataqueId = (r: ReturnType<typeof ok>) => {
  const id = r.depois.combate?.ataque?.id;
  if (!id) throw new Error('sem ataque');
  return id;
};

describe('fluxo de ataque', () => {
  it('a ficha dá ao personagem as armas, a proteção e o escudo', () => {
    const { mesa } = montar();
    const davi = mesa.estado.combate?.participantes.find((p) => p.id === 'p_davi');
    expect(davi?.armas?.map((a) => a.nome)).toEqual(['Desarmado', 'Faca']);
    expect(davi).toMatchObject({ protecao: 2, escudo: true });
    expect(mesa.estado.combate?.modoAutomacao).toBe('assistido');
  });

  it('assistido: Davi ataca, o mestre esquiva pelo zumbi e aplica o dano em 1 clique', () => {
    const { mesa, ana, bia } = montar();
    // Luta da Davi: 8 e 8 (crítico), rolada ao declarar e guardada até a reação.
    const declarado = ok(
      mesa.aplicar(bia, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_davi',
        alvoId: 'p_zumbi',
        arma: 1,
        dados: app(8, 8),
      }),
    );
    expect(declarado.depois.combate?.ataque).toMatchObject({
      fase: 'reacao',
      reacoes: ['esquivar', 'revidar', 'nenhuma'],
    });
    // Atacar foi a ação importante da Davi.
    expect(declarado.depois.combate?.turno?.acaoImportante).toBe(true);

    // A Bia não reage pelo zumbi.
    expect(
      motivo(
        mesa.aplicar(bia, {
          type: 'combat.attackReact',
          ataqueId: ataqueId(declarado),
          reacao: 'esquivar',
        }),
      ),
    ).toMatch(/Quem reage/);

    // Esquiva do zumbi: 1 e 1 (falha crítica).
    const reagiu = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(declarado),
        reacao: 'esquivar',
        dados: app(1, 1),
      }),
    );
    const r = resolvido(reagiu.eventos);
    expect(r).toMatchObject({
      acertou: true,
      sofreId: 'p_zumbi',
      reacao: 'esquivar',
      dt: null,
      aplicado: false,
      // RA 8 + Faca 1 − proteção 1 = 8.
      dano: 8,
      calculo: { base: 8, baseDe: 'RA', bonusArma: 1, protecao: 1, total: 8 },
    });
    expect(reagiu.eventos.map((e) => e.type)).toContain('test.resolved');
    expect(reagiu.depois.combate?.ataque?.fase).toBe('resolvido');

    // O mestre ajusta para 6 e aplica.
    const aplicado = ok(
      mesa.aplicar(ana, { type: 'combat.attackApply', ataqueId: r.ataqueId, valor: 6 }),
    );
    expect(aplicado.depois.combate?.ataque).toBeNull();
    expect(aplicado.depois.combate?.participantes.find((p) => p.id === 'p_zumbi')?.pv).toBe(6);
    expect(aplicado.eventos.find((e) => e.type === 'combat.vitalsChanged')).toMatchObject({
      aplicado: -6,
      origem: 'Davi · Faca',
    });
  });

  it('automático: o zumbi ataca, a Bia bloqueia com o escudo e o dano entra na ficha', () => {
    const { mesa, ana, bia, caio, davi, fichaDaDavi } = montar('automatico');
    // Luta do zumbi: 8 e 10 = 18 contra DT 7.
    const declarado = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_zumbi',
        alvoId: 'p_davi',
        arma: { nome: 'Garras', base: 'RA', bonus: 2, alcance: 'corpo' },
        dados: app(8, 10),
      }),
    );
    expect(declarado.depois.combate?.ataque?.reacoes).toEqual([
      'esquivar',
      'revidar',
      'bloquear',
      'nenhuma',
    ]);
    const visaoBia = projetarEstado(
      { id: bia.id, papel: 'jogador', personagemId: davi },
      declarado.depois,
    );
    // O jogador vê o pedido de reação, mas não a ficha da ameaça.
    expect(visaoBia.combate?.ataque?.fase).toBe('reacao');
    expect(visaoBia.combate?.participantes.find((p) => p.id === 'p_zumbi')).not.toHaveProperty(
      'ficha',
    );

    expect(
      motivo(
        mesa.aplicar(caio, {
          type: 'combat.attackReact',
          ataqueId: ataqueId(declarado),
          reacao: 'bloquear',
        }),
      ),
    ).toMatch(/Quem reage/);

    const reagiu = ok(
      mesa.aplicar(bia, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(declarado),
        reacao: 'bloquear',
      }),
    );
    const r = resolvido(reagiu.eventos);
    // RA 10 + 2 − (colete 2 + bloqueio 3) = 7.
    expect(r).toMatchObject({ acertou: true, dt: 7, dano: 7, aplicado: true, sofreId: 'p_davi' });
    expect(fichaDaDavi().pv).toBe(10);
    expect(reagiu.depois.combate?.ataque).toBeNull();
    expect(reagiu.eventos.map((e) => e.type)).toContain('combat.vitalsChanged');
  });

  it('Patrulha (Policial, Cap. 1): o tiro contra a Davi precisa de DT 8, e todos veem', () => {
    const { mesa, ana, bia, caio } = montar('automatico', { ocupacao: 'Policial' });
    const participanteDavi = mesa.estado.combate?.participantes.find((p) => p.id === 'p_davi');
    expect(participanteDavi?.patrulha).toBe(true);
    const visaoCaio = projetarEstado(
      { id: caio.id, papel: 'jogador', personagemId: null },
      mesa.estado,
    );
    expect(visaoCaio.combate?.participantes.find((p) => p.id === 'p_davi')?.patrulha).toBe(true);

    // Pontaria do zumbi: 4 e 3 = 7. Contra qualquer outro seria acerto; contra a Davi, não.
    const tiro = (dados: number[]) =>
      ok(
        mesa.aplicar(ana, {
          type: 'combat.attackDeclare',
          atacanteId: 'p_zumbi',
          alvoId: 'p_davi',
          arma: { nome: 'Pistola', base: 'RA', bonus: 3, alcance: 'curto' },
          dados: app(...dados),
        }),
      );
    const errou = ok(
      mesa.aplicar(bia, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(tiro([4, 3])),
        reacao: 'nenhuma',
      }),
    );
    expect(resolvido(errou.eventos)).toMatchObject({ acertou: false, dt: 8 });
  });

  it('afinidade (Cap. 6): o zumbi de Morte dobra o dano em quem tem afinidade com Sangue', () => {
    const { mesa, ana, bia, fichaDaDavi } = montar('automatico', {
      extra: { nex: 3, afinidade: 'sangue' },
      zumbi: { ...ZUMBI, elemento: 'morte' },
    });
    const declarado = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_zumbi',
        alvoId: 'p_davi',
        arma: { nome: 'Garras', base: 'RA', bonus: 2, alcance: 'corpo' },
        dados: app(8, 10),
      }),
    );
    expect(declarado.depois.combate?.ataque?.fracoAoElemento).toBe(true);
    const r = resolvido(
      ok(
        mesa.aplicar(bia, {
          type: 'combat.attackReact',
          ataqueId: ataqueId(declarado),
          reacao: 'bloquear',
        }),
      ).eventos,
    );
    // (RA 10 + 2 − colete 2 − bloqueio 3) × 2 = 14.
    expect(r).toMatchObject({ acertou: true, dano: 14 });
    expect(fichaDaDavi().pv).toBe(3);
  });

  it('afinidade sem fraqueza: o elemento que não vence o seu não dobra', () => {
    const { mesa, ana } = montar('automatico', {
      extra: { nex: 3, afinidade: 'energia' },
      zumbi: { ...ZUMBI, elemento: 'morte' },
    });
    const declarado = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_zumbi',
        alvoId: 'p_davi',
        arma: { nome: 'Garras', base: 'RA', bonus: 2, alcance: 'corpo' },
        dados: app(8, 10),
      }),
    );
    expect(declarado.depois.combate?.ataque?.fracoAoElemento).toBe(false);
  });

  it('revidar: o zumbi vence e fere a Davi com a RB, menos a proteção dela', () => {
    const { mesa, ana, bia } = montar();
    // Luta da Davi: 1 e 1 (falha crítica, d8 = 1).
    const declarado = ok(
      mesa.aplicar(bia, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_davi',
        alvoId: 'p_zumbi',
        arma: 1,
        dados: { ...app(1, 1), falhaCritica: { d8: 1 } },
      }),
    );
    // Revide do zumbi: 8 e 10 = 18.
    const reagiu = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(declarado),
        reacao: 'revidar',
        dados: app(8, 10),
      }),
    );
    const r = resolvido(reagiu.eventos);
    // Desarmado: RB 8 − colete 2 = 6.
    expect(r).toMatchObject({ acertou: false, sofreId: 'p_davi', sofreNome: 'Davi', dano: 6 });
    expect(r.calculo?.baseDe).toBe('RB');
  });

  it('a defesa que empata vence a esquiva: ninguém sofre e nada fica esperando', () => {
    const { mesa, ana, bia } = montar();
    // Luta da Davi: 8 e 4 = 12; esquiva do zumbi: 8 e 4 = 12.
    const declarado = ok(
      mesa.aplicar(bia, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_davi',
        alvoId: 'p_zumbi',
        arma: 0,
        dados: app(8, 4),
      }),
    );
    const reagiu = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(declarado),
        reacao: 'esquivar',
        dados: app(8, 4),
      }),
    );
    const r = resolvido(reagiu.eventos);
    expect(r.ataque.total).toBe(r.defesa?.total);
    expect(r).toMatchObject({ acertou: false, sofreId: null, dano: 0 });
    expect(reagiu.depois.combate?.ataque).toBeNull();
  });

  it('permissões, vez, arma, modo manual e um ataque por vez', () => {
    const { mesa, ana, bia } = montar();
    // A Davi é a primeira; o mestre passa a vez para o zumbi.
    ok(mesa.aplicar(ana, { type: 'combat.nextTurn' }));
    expect(
      motivo(
        mesa.aplicar(bia, {
          type: 'combat.attackDeclare',
          atacanteId: 'p_davi',
          alvoId: 'p_zumbi',
          arma: 1,
        }),
      ),
    ).toMatch(/sua vez/);
    ok(mesa.aplicar(ana, { type: 'combat.prevTurn' }));
    expect(
      motivo(
        mesa.aplicar(bia, {
          type: 'combat.attackDeclare',
          atacanteId: 'p_davi',
          alvoId: 'p_zumbi',
          arma: { nome: 'Bazuca', base: 'RA', bonus: 30, alcance: 'longo' },
        }),
      ),
    ).toMatch(/da sua ficha/);
    expect(
      motivo(
        mesa.aplicar(bia, {
          type: 'combat.attackDeclare',
          atacanteId: 'p_davi',
          alvoId: 'p_zumbi',
          arma: 9,
        }),
      ),
    ).toMatch(/não está na ficha/);
    expect(
      motivo(
        mesa.aplicar(bia, {
          type: 'combat.attackDeclare',
          atacanteId: 'p_zumbi',
          alvoId: 'p_davi',
          arma: 0,
        }),
      ),
    ).toMatch(/seu personagem/);

    const declarado = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_zumbi',
        alvoId: 'p_davi',
        arma: 0,
        dados: app(5, 5),
      }),
    );
    expect(
      motivo(
        mesa.aplicar(ana, {
          type: 'combat.attackDeclare',
          atacanteId: 'p_zumbi',
          alvoId: 'p_davi',
          arma: 0,
          dados: app(5, 5),
        }),
      ),
    ).toMatch(/esperando/);
    expect(
      motivo(mesa.aplicar(bia, { type: 'combat.attackCancel', ataqueId: ataqueId(declarado) })),
    ).toMatch(/mestre/);
    expect(
      motivo(mesa.aplicar(ana, { type: 'combat.attackApply', ataqueId: ataqueId(declarado) })),
    ).toMatch(/espera a reação/);
    ok(mesa.aplicar(ana, { type: 'combat.attackCancel', ataqueId: ataqueId(declarado) }));

    // Manual: o fluxo desliga; a rodada e a iniciativa continuam.
    expect(motivo(mesa.aplicar(bia, { type: 'combat.setMode', modo: 'manual' }))).toMatch(/mestre/);
    const manual = ok(mesa.aplicar(ana, { type: 'combat.setMode', modo: 'manual' }));
    expect(manual.depois.combate).toMatchObject({ modoAutomacao: 'manual', rodada: 1 });
    expect(
      motivo(
        mesa.aplicar(ana, {
          type: 'combat.attackDeclare',
          atacanteId: 'p_zumbi',
          alvoId: 'p_davi',
          arma: 0,
        }),
      ),
    ).toMatch(/manual/);
  });

  it('sem reação possível (alvo caído), resolve na hora e acerta sem DT; fora do alcance, recusa', () => {
    const { mesa, ana, bia, davi } = montar();
    ok(mesa.aplicar(ana, { type: 'combat.updateParticipant', id: 'p_zumbi', incapacitado: true }));
    const direto = ok(
      mesa.aplicar(bia, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_davi',
        alvoId: 'p_zumbi',
        arma: 1,
        dados: app(8, 8),
      }),
    );
    // Indefeso no corpo a corpo (v1.2): acerto automático, dano da soma dos dois dados.
    expect(resolvido(direto.eventos)).toMatchObject({
      reacao: 'nenhuma',
      dt: null,
      acertou: true,
      automatico: true,
      calculo: { baseDe: 'dados', base: 16 },
    });

    // Tokens a 10 quadrados: a faca não alcança.
    const t1 = ok(
      mesa.aplicar(ana, { type: 'token.create', nome: 'Davi', x: 25, y: 25, personagemId: davi }),
    );
    const t2 = ok(mesa.aplicar(ana, { type: 'token.create', nome: 'Zumbi', x: 525, y: 25 }));
    const idDo = (r: ReturnType<typeof ok>) => r.depois.tokens.at(-1)?.id ?? '';
    ok(mesa.aplicar(ana, { type: 'combat.attackApply', ataqueId: ataqueId(direto) }));
    ok(
      mesa.aplicar(ana, {
        type: 'combat.addParticipant',
        participante: {
          id: 'p_vulto',
          tipo: 'npc',
          nome: 'Vulto',
          tokenId: idDo(t2),
          donoId: null,
          personagemId: null,
          iniciativa: 1,
          oculto: false,
          incapacitado: false,
          condicoes: [],
          ficha: ZUMBI,
        },
      }),
    );
    ok(
      mesa.aplicar(ana, {
        type: 'combat.addParticipant',
        participante: {
          id: 'p_davi2',
          tipo: 'npc',
          nome: 'Sombra',
          tokenId: idDo(t1),
          donoId: null,
          personagemId: null,
          iniciativa: 1,
          oculto: false,
          incapacitado: false,
          condicoes: [],
          ficha: ZUMBI,
        },
      }),
    );
    expect(
      motivo(
        mesa.aplicar(ana, {
          type: 'combat.attackDeclare',
          atacanteId: 'p_davi2',
          alvoId: 'p_vulto',
          arma: 0,
        }),
      ),
    ).toMatch(/fora do alcance.*10 quadrados/);
  });

  it('o jogador recebe o resultado sem a proteção da ameaça', () => {
    const { mesa, ana, bia, davi } = montar();
    const declarado = ok(
      mesa.aplicar(bia, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_davi',
        alvoId: 'p_zumbi',
        arma: 1,
        dados: app(8, 8),
      }),
    );
    const reagiu = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(declarado),
        reacao: 'esquivar',
        dados: app(1, 1),
      }),
    );
    const paraBia = projetarEventos(
      { id: bia.id, papel: 'jogador', personagemId: davi },
      reagiu.eventos,
      reagiu.antes,
      reagiu.depois,
    );
    const r = resolvido(paraBia);
    expect(r.calculo?.protecao).toBeNull();
    expect(r.dano).toBe(8);
    // E a fase "resolvido" (esperando o mestre) não vai para o jogador.
    expect(
      projetarEstado({ id: bia.id, papel: 'jogador', personagemId: davi }, reagiu.depois).combate,
    ).not.toHaveProperty('ataque');
  });
});

describe('Ímpeto, habilidades e reações no ataque (#236)', () => {
  it('quem ataca gasta o Ímpeto ao declarar: o d4 entra na rolagem e sai da ficha', () => {
    const m = montar();
    const declarado = ok(
      m.mesa.aplicar(m.bia, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_davi',
        alvoId: 'p_zumbi',
        arma: 1,
        impeto: true,
        // Físico d8, Luta d8 e o d4 do Ímpeto.
        dados: app(5, 5, 3),
      }),
    );
    expect(declarado.depois.combate?.ataque).toMatchObject({ impeto: true });
    expect(m.fichaDaDavi().impeto).toBe(1);
    const reagiu = ok(
      m.mesa.aplicar(m.ana, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(declarado),
        reacao: 'nenhuma',
      }),
    );
    const teste = reagiu.eventos.find((e) => e.type === 'test.resolved');
    if (teste?.type !== 'test.resolved') throw new Error('sem teste');
    expect(teste.registro.resultado.dados.some((d) => d.tipo === 'd4')).toBe(true);
    expect(m.fichaDaDavi().impeto).toBe(0);
  });

  it('recusa na hora: ameaça sem ficha, reação sem teste e habilidade de outra ocupação', () => {
    const m = montar();
    expect(
      motivo(
        m.mesa.aplicar(m.ana, {
          type: 'combat.attackDeclare',
          atacanteId: 'p_zumbi',
          alvoId: 'p_davi',
          arma: { nome: 'Garras', base: 'RA', bonus: 2, alcance: 'corpo' },
          impeto: true,
        }),
      ),
    ).toBe('Zumbi não tem ficha de personagem para gastar na rolagem.');

    const declarado = ok(
      m.mesa.aplicar(m.ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_zumbi',
        alvoId: 'p_davi',
        arma: { nome: 'Garras', base: 'RA', bonus: 2, alcance: 'corpo' },
        dados: app(5, 5),
      }),
    );
    expect(
      motivo(
        m.mesa.aplicar(m.bia, {
          type: 'combat.attackReact',
          ataqueId: ataqueId(declarado),
          reacao: 'nenhuma',
          impeto: true,
        }),
      ),
    ).toBe('Esta reação não tem teste: não há onde gastar.');
    expect(
      motivo(
        m.mesa.aplicar(m.bia, {
          type: 'combat.attackReact',
          ataqueId: ataqueId(declarado),
          reacao: 'esquivar',
          habilidades: ['forca-bruta'],
        }),
      ),
    ).toMatch(/Força bruta/);
    // A esquiva com Ímpeto passa e gasta o espaço da barra.
    ok(
      m.mesa.aplicar(m.bia, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(declarado),
        reacao: 'esquivar',
        impeto: true,
        // Físico d8, Acrobacia d6 e o d4 do Ímpeto.
        dados: app(3, 3, 2),
      }),
    );
    expect(m.fichaDaDavi().impeto).toBeLessThanOrEqual(1);
  });

  it('uma reação por rodada: depois dela, o ataque vem sem reação até a rodada virar', () => {
    const m = montar();
    const atacar = () =>
      ok(
        m.mesa.aplicar(m.ana, {
          type: 'combat.attackDeclare',
          atacanteId: 'p_zumbi',
          alvoId: 'p_davi',
          arma: { nome: 'Garras', base: 'RA', bonus: 0, alcance: 'corpo' },
          dados: app(5, 5),
        }),
      );
    const reacoes = () =>
      m.mesa.estado.combate?.participantes.find((p) => p.id === 'p_davi')?.reacoes;
    const cancelarPendente = () => {
      const pendente = m.mesa.estado.combate?.ataque;
      if (pendente)
        ok(m.mesa.aplicar(m.ana, { type: 'combat.attackCancel', ataqueId: pendente.id }));
    };

    // A primeira esquiva gasta a reação da rodada.
    const primeiro = atacar();
    expect(primeiro.depois.combate?.ataque?.reacoes).toContain('esquivar');
    ok(
      m.mesa.aplicar(m.bia, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(primeiro),
        reacao: 'esquivar',
        dados: app(3, 3),
      }),
    );
    cancelarPendente();
    expect(reacoes()).toBe(1);

    // O segundo ataque na mesma rodada já vem sem reação: resolve contra DT 7, sem esperar o alvo.
    atacar();
    const pendente = m.mesa.estado.combate?.ataque;
    expect(pendente?.reacoes).toEqual(['nenhuma']);
    expect(pendente?.fase).toBe('resolvido');
    cancelarPendente();
    expect(reacoes()).toBe(1);

    // A vez do Zumbi não devolve nada; a rodada nova devolve a reação.
    ok(m.mesa.aplicar(m.ana, { type: 'combat.nextTurn' }));
    expect(reacoes()).toBe(1);
    ok(m.mesa.aplicar(m.ana, { type: 'combat.nextTurn' }));
    expect(reacoes()).toBeUndefined();
    expect(atacar().depois.combate?.ataque?.reacoes).toContain('esquivar');
  });
});

describe('os dados vêm do modal de rolagem', () => {
  const daviAtacaComAFaca = (dados?: {
    valores: number[];
    origem: 'app' | 'mao';
    falhaCritica?: { d8: number };
  }) =>
    ({
      type: 'combat.attackDeclare',
      atacanteId: 'p_davi',
      alvoId: 'p_zumbi',
      arma: 1,
      ...(dados && { dados }),
    }) as const;
  const naMao = (...valores: number[]) => ({ valores, origem: 'mao' as const });

  it('valem os valores mandados, nunca o sorteio do servidor; a origem vai para o registro', () => {
    const { mesa, ana, bia, davi, sorteio } = montar();
    // Se o servidor rolasse, sairia 1 em todos os dados (falha crítica dos dois lados).
    sorteio.trocar(0);
    const declarado = ok(mesa.aplicar(bia, daviAtacaComAFaca(naMao(8, 7))));
    // Os dados esperam a reação: o mestre vê, o jogador (nem o dono) não.
    expect(declarado.depois.combate?.ataque?.dados).toEqual(naMao(8, 7));
    const visaoBia = projetarEstado(
      { id: bia.id, papel: 'jogador', personagemId: davi },
      declarado.depois,
    );
    expect(visaoBia.combate?.ataque).not.toHaveProperty('dados');

    // Esquiva do zumbi (Físico d8, Acrobacia d4): 3 e 2 = 5. Luta da Davi: 8 e 7 = 15.
    const reagiu = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(declarado),
        reacao: 'esquivar',
        dados: app(3, 2),
      }),
    );
    expect(resolvido(reagiu.eventos)).toMatchObject({
      acertou: true,
      sofreId: 'p_zumbi',
      ataque: { total: 15, ra: 8, rb: 7, veredito: 'sucesso' },
      defesa: { total: 5, ra: 3, rb: 2 },
      // O dano vem dos dados: RA 8 + Faca 1 − proteção 1.
      dano: 8,
    });
    expect(reagiu.eventos.find((e) => e.type === 'test.resolved')).toMatchObject({
      registro: { origem: 'fisico', periciaId: 'luta' },
    });
  });

  it('rolado no app, o teste fica com a origem virtual', () => {
    const { mesa, ana, bia } = montar('automatico');
    ok(mesa.aplicar(ana, { type: 'combat.updateParticipant', id: 'p_zumbi', incapacitado: true }));
    const direto = ok(mesa.aplicar(bia, daviAtacaComAFaca(app(6, 2))));
    expect(direto.eventos.find((e) => e.type === 'test.resolved')).toMatchObject({
      registro: { origem: 'virtual', periciaId: 'luta' },
    });
  });

  it('o teste do ataque vem marcado: o cartão do ataque já conta o resultado', () => {
    const { mesa, ana, bia } = montar('automatico');
    ok(mesa.aplicar(ana, { type: 'combat.updateParticipant', id: 'p_zumbi', incapacitado: true }));
    const direto = ok(mesa.aplicar(bia, daviAtacaComAFaca(app(6, 2))));
    expect(direto.eventos.find((e) => e.type === 'test.resolved')).toMatchObject({
      doAtaque: true,
    });
  });

  it('sem os dados, recusa: no ataque e na reação que rola', () => {
    const { mesa, ana, bia } = montar();
    expect(motivo(mesa.aplicar(bia, daviAtacaComAFaca()))).toBe(
      'Role os dados de Davi antes de mandar.',
    );
    const declarado = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_zumbi',
        alvoId: 'p_davi',
        arma: { nome: 'Garras', base: 'RA', bonus: 2, alcance: 'corpo' },
        dados: app(5, 5),
      }),
    );
    expect(
      motivo(
        mesa.aplicar(bia, {
          type: 'combat.attackReact',
          ataqueId: ataqueId(declarado),
          reacao: 'esquivar',
        }),
      ),
    ).toBe('Role os dados de Davi antes de mandar.');
    // Bloquear não rola: vai sem dados.
    ok(
      mesa.aplicar(bia, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(declarado),
        reacao: 'bloquear',
      }),
    );
  });

  it('o modo da ficha e a opção do caso não barram mais: qualquer um rola no app ou na mão', () => {
    const fisico = montar('assistido', { modoDados: 'fisico' });
    fisico.db
      .update(campaigns)
      .set({ dadosFisicos: false })
      .where(eq(campaigns.id, fisico.caso))
      .run();
    ok(fisico.mesa.aplicar(fisico.bia, daviAtacaComAFaca(app(8, 7))));

    const virtual = montar('assistido');
    ok(virtual.mesa.aplicar(virtual.bia, daviAtacaComAFaca(naMao(8, 7))));
  });

  it('confere os dados ao declarar: valor fora do dado ou falha crítica sem o d8', () => {
    const { mesa, bia } = montar();
    expect(motivo(mesa.aplicar(bia, daviAtacaComAFaca(naMao(9, 7))))).toMatch(/d8/);
    expect(motivo(mesa.aplicar(bia, daviAtacaComAFaca(app(1, 1))))).toMatch(/Falha crítica/);
    // Nada mudou: a ação importante não foi gasta.
    expect(mesa.estado.combate?.ataque ?? null).toBeNull();
    expect(mesa.estado.combate?.turno?.acaoImportante ?? false).toBe(false);
    // Com o d8 da tabela, vale.
    ok(mesa.aplicar(bia, daviAtacaComAFaca({ ...app(1, 1), falhaCritica: { d8: 2 } })));
  });

  it('a ameaça rola os dados do Escudo, sem a tabela de falha crítica', () => {
    const { mesa, ana } = montar();
    const garras = {
      type: 'combat.attackDeclare',
      atacanteId: 'p_zumbi',
      alvoId: 'p_davi',
      arma: { nome: 'Garras', base: 'RA', bonus: 2, alcance: 'corpo' },
    } as const;
    expect(
      motivo(mesa.aplicar(ana, { ...garras, dados: { ...app(1, 1), falhaCritica: { d8: 2 } } })),
    ).toMatch(/ameaça/i);
    expect(motivo(mesa.aplicar(ana, { ...garras, dados: app(6, 11) }))).toMatch(/d10/);
    // Luta do zumbi (Físico d8, Luta d10): 6 e 9 = 15 contra a DT 7 (a Davi não reage).
    const declarado = ok(mesa.aplicar(ana, { ...garras, dados: app(6, 9) }));
    const reagiu = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(declarado),
        reacao: 'nenhuma',
      }),
    );
    expect(resolvido(reagiu.eventos)).toMatchObject({
      acertou: true,
      ataque: { total: 15, ra: 9, rb: 6 },
    });
  });

  it('sem reação ou bloqueando, não há dados a mandar', () => {
    const { mesa, ana, bia } = montar();
    const declarado = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_zumbi',
        alvoId: 'p_davi',
        arma: { nome: 'Garras', base: 'RA', bonus: 2, alcance: 'corpo' },
        dados: app(5, 5),
      }),
    );
    const reagir = (reacao: 'nenhuma' | 'bloquear') =>
      motivo(
        mesa.aplicar(bia, {
          type: 'combat.attackReact',
          ataqueId: ataqueId(declarado),
          reacao,
          dados: app(3, 3),
        }),
      );
    expect(reagir('nenhuma')).toMatch(/Sem reação/);
    expect(reagir('bloquear')).toMatch(/Bloquear não rola/);
  });
});

describe('o último ataque fica no combate, para o cartão do resultado', () => {
  const daviAtacaOZumbi = {
    type: 'combat.attackDeclare',
    atacanteId: 'p_davi',
    alvoId: 'p_zumbi',
    arma: 1,
  } as const;

  it('assistido: guarda o desfecho com os dados, espera o mestre e marca o valor aplicado', () => {
    const { mesa, ana, bia, davi } = montar();
    const declarado = ok(mesa.aplicar(bia, { ...daviAtacaOZumbi, dados: app(6, 5) }));
    const reagiu = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(declarado),
        reacao: 'esquivar',
        dados: app(3, 2),
      }),
    );
    expect(reagiu.depois.combate?.ultimoAtaque).toMatchObject({
      ataqueId: ataqueId(declarado),
      atacanteId: 'p_davi',
      atacanteNome: 'Davi',
      alvoId: 'p_zumbi',
      alvoNome: 'Zumbi',
      arma: 'Faca',
      reacao: 'esquivar',
      acertou: true,
      sofreId: 'p_zumbi',
      sofreNome: 'Zumbi',
      // RA 6 + Faca 1 − proteção 1.
      dano: 6,
      estado: 'esperando',
      ataque: {
        total: 11,
        dados: [
          { tipo: 'd8', valor: 6, descartado: false },
          { tipo: 'd8', valor: 5, descartado: false },
        ],
      },
      defesa: { total: 5, dados: [{ valor: 3 }, { valor: 2 }] },
    });
    // O jogador recebe o cartão, sem a proteção da ameaça.
    const visaoBia = projetarEstado(
      { id: bia.id, papel: 'jogador', personagemId: davi },
      reagiu.depois,
    );
    expect(visaoBia.combate?.ultimoAtaque).toMatchObject({ estado: 'esperando', dano: 6 });
    expect(visaoBia.combate?.ultimoAtaque?.calculo?.protecao).toBeNull();

    const aplicado = ok(
      mesa.aplicar(ana, { type: 'combat.attackApply', ataqueId: ataqueId(declarado), valor: 4 }),
    );
    expect(aplicado.depois.combate?.ultimoAtaque).toMatchObject({
      estado: 'aplicado',
      valorAplicado: 4,
    });

    // O próximo ataque tira o cartão.
    const outro = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_zumbi',
        alvoId: 'p_davi',
        arma: { nome: 'Garras', base: 'RA', bonus: 2, alcance: 'corpo' },
        dados: app(5, 5),
      }),
    );
    expect(outro.depois.combate?.ultimoAtaque ?? null).toBeNull();
  });

  it('só derrubar: −1 passo com arma e, a 0 PV, Inconsciente sem morrer (Cap. 4)', () => {
    const { mesa, ana, bia } = montar('automatico');
    const garras = { nome: 'Garras', base: 'RA', bonus: 2, alcance: 'corpo' } as const;
    const declarar = (dados: ReturnType<typeof app>) =>
      mesa.aplicar(ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_zumbi',
        alvoId: 'p_davi',
        arma: garras,
        bonusDano: 40,
        naoLetal: true,
        dados,
      });
    // Luta d10 vira d8: o 10 não cabe mais.
    expect(declarar(app(8, 10)).ok).toBe(false);
    const declarado = ok(declarar(app(8, 8)));
    expect(mesa.estado.combate?.ataque?.penalidades).toEqual([
      { condicaoId: 'nao-letal', nome: 'Só derrubar', passos: -1, dado: 'pericia' },
    ]);
    const reagiu = ok(
      mesa.aplicar(bia, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(declarado),
        reacao: 'nenhuma',
      }),
    );
    expect(reagiu.depois.combate?.ultimoAtaque).toMatchObject({
      naoLetal: true,
      estado: 'aplicado',
    });
    const davi = mesa.estado.combate?.participantes.find((p) => p.id === 'p_davi');
    expect(davi).toMatchObject({ pv: 0, incapacitado: true });
    expect(davi?.condicoes).toContain('inconsciente');
    expect(davi?.morrendo).toBeUndefined();
    expect(davi?.morto).toBeFalsy();
  });

  it('só derrubar desarmado não perde passo', () => {
    const { mesa, ana } = montar('automatico');
    ok(
      mesa.aplicar(ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_zumbi',
        alvoId: 'p_davi',
        arma: { nome: 'Soco', base: 'RB', bonus: 0, alcance: 'corpo' },
        naoLetal: true,
        dados: app(8, 10),
      }),
    );
    expect(mesa.estado.combate?.ataque?.penalidades).toBeUndefined();
    expect(mesa.estado.combate?.ataque?.naoLetal).toBe(true);
  });

  it('automático: o dano entra e o cartão já diz "aplicado"', () => {
    const { mesa, ana, bia } = montar('automatico');
    const declarado = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_zumbi',
        alvoId: 'p_davi',
        arma: { nome: 'Garras', base: 'RA', bonus: 2, alcance: 'corpo' },
        dados: app(8, 10),
      }),
    );
    const reagiu = ok(
      mesa.aplicar(bia, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(declarado),
        reacao: 'bloquear',
      }),
    );
    expect(reagiu.depois.combate?.ultimoAtaque).toMatchObject({
      reacao: 'bloquear',
      defesa: null,
      dt: 7,
      dano: 7,
      estado: 'aplicado',
      valorAplicado: 7,
    });
  });

  it('errou: o cartão fica "sem dano"; descartado pelo mestre: "descartado"', () => {
    const { mesa, ana, bia } = montar();
    const errou = ok(mesa.aplicar(bia, { ...daviAtacaOZumbi, dados: app(2, 2) }));
    const reagiu = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(errou),
        reacao: 'esquivar',
        dados: app(7, 4),
      }),
    );
    expect(reagiu.depois.combate?.ultimoAtaque).toMatchObject({
      acertou: false,
      dano: 0,
      estado: 'sem-dano',
    });

    // O Zumbi já esquivou nesta rodada: o segundo ataque resolve na hora, sem reação.
    const outro = ok(mesa.aplicar(ana, { ...daviAtacaOZumbi, dados: app(8, 8) }));
    expect(outro.depois.combate?.ataque?.fase).toBe('resolvido');
    const descartado = ok(
      mesa.aplicar(ana, { type: 'combat.attackCancel', ataqueId: ataqueId(outro) }),
    );
    expect(descartado.depois.combate?.ultimoAtaque).toMatchObject({
      acertou: true,
      estado: 'descartado',
    });
  });

  it('o jogador que não vê os dois (nem é dono de um deles) não recebe o cartão', () => {
    const { mesa, ana, bia, caio } = montar();
    ok(mesa.aplicar(ana, { type: 'combat.updateParticipant', id: 'p_zumbi', oculto: true }));
    const declarado = ok(mesa.aplicar(bia, { ...daviAtacaOZumbi, dados: app(6, 5) }));
    const reagiu = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(declarado),
        reacao: 'nenhuma',
      }),
    );
    expect(reagiu.depois.combate?.ultimoAtaque).toBeTruthy();
    const visaoCaio = projetarEstado(
      { id: caio.id, papel: 'jogador', personagemId: null },
      reagiu.depois,
    );
    expect(visaoCaio.combate?.ultimoAtaque).toBeUndefined();
  });
});

describe('0 PV e alvo indefeso (v1.2)', () => {
  /** Davi (17 PV) cai a 0 na vez dela: morrendo, sem perder a vez. */
  function davaACair(modo?: 'assistido' | 'automatico') {
    const m = montar(modo);
    ok(
      m.mesa.aplicar(m.ana, {
        type: 'combat.applyDamage',
        participanteId: 'p_davi',
        valor: 17,
        tipo: 'pv',
      }),
    );
    return m;
  }
  const daDavi = (r: ReturnType<typeof ok>) =>
    r.depois.combate?.participantes.find((p) => p.id === 'p_davi');
  const vez = (r: ReturnType<typeof ok>) =>
    r.depois.combate?.participantes[r.depois.combate.turnoIndex]?.id;

  it('o personagem a 0 PV fica morrendo e não perde a vez', () => {
    const { mesa, ana } = davaACair();
    const davi = mesa.estado.combate?.participantes.find((p) => p.id === 'p_davi');
    expect(davi).toMatchObject({ pv: 0, incapacitado: true, morrendo: { sucessos: 0, falhas: 0 } });
    const zumbi = ok(mesa.aplicar(ana, { type: 'combat.nextTurn' }));
    expect(vez(zumbi)).toBe('p_zumbi');
    // A volta chega na Davi de novo: quem morre usa o turno para o Vigor.
    expect(vez(ok(mesa.aplicar(ana, { type: 'combat.nextTurn' })))).toBe('p_davi');
  });

  it('o Vigor DT 7 anota sucesso e falha, passa a vez, e 3 falhas matam', () => {
    const { mesa, ana, bia } = davaACair();
    // Físico d8 + Vigor d6: 5 + 4 = 9, passou.
    const passou = ok(
      mesa.aplicar(bia, { type: 'combat.deathSave', participanteId: 'p_davi', dados: app(5, 4) }),
    );
    expect(daDavi(passou)?.morrendo).toEqual({ sucessos: 1, falhas: 0 });
    expect(vez(passou)).toBe('p_zumbi');
    expect(passou.eventos.some((e) => e.type === 'test.resolved')).toBe(true);
    expect(passou.eventos).toContainEqual(
      expect.objectContaining({ type: 'combat.vitalsChanged', efeitos: ['sucessoDeMorte'] }),
    );
    // Fora da vez dela, recusa.
    expect(
      motivo(
        mesa.aplicar(bia, { type: 'combat.deathSave', participanteId: 'p_davi', dados: app(5, 4) }),
      ),
    ).toMatch(/turno dele/);

    ok(mesa.aplicar(ana, { type: 'combat.nextTurn' }));
    ok(mesa.aplicar(bia, { type: 'combat.deathSave', participanteId: 'p_davi', dados: app(1, 2) }));
    ok(mesa.aplicar(ana, { type: 'combat.nextTurn' }));
    // O jogador não anota sem rolar; o mestre pode (rolado na mão).
    expect(
      motivo(
        mesa.aplicar(bia, { type: 'combat.deathSave', participanteId: 'p_davi', passou: false }),
      ),
    ).toMatch(/Role o Vigor/);
    ok(mesa.aplicar(ana, { type: 'combat.deathSave', participanteId: 'p_davi', passou: false }));
    ok(mesa.aplicar(ana, { type: 'combat.nextTurn' }));
    const morreu = ok(
      mesa.aplicar(ana, { type: 'combat.deathSave', participanteId: 'p_davi', passou: false }),
    );
    expect(daDavi(morreu)).toMatchObject({ morto: true, incapacitado: true });
    expect(daDavi(morreu)?.morrendo).toBeUndefined();
    expect(morreu.eventos).toContainEqual(
      expect.objectContaining({ efeitos: ['falhaDeMorte', 'morreu'] }),
    );
    // Morto não sofre mais nada nem volta com cura.
    expect(
      motivo(
        mesa.aplicar(ana, {
          type: 'combat.applyHeal',
          participanteId: 'p_davi',
          valor: 5,
          tipo: 'pv',
        }),
      ),
    ).toMatch(/morreu/);
  });

  it('dano em quem morre anota 1 falha, sem mexer na ficha, e o desfazer apaga a falha', () => {
    const { mesa, ana, fichaDaDavi } = davaACair();
    const ferida = ok(
      mesa.aplicar(ana, {
        type: 'combat.applyDamage',
        participanteId: 'p_davi',
        valor: 3,
        tipo: 'pv',
      }),
    );
    expect(daDavi(ferida)).toMatchObject({ pv: 0, morrendo: { sucessos: 0, falhas: 1 } });
    expect(fichaDaDavi().pv).toBe(0);
    const registroId = ferida.depois.combate?.ajustes?.at(-1)?.id ?? '';
    const desfeito = ok(mesa.aplicar(ana, { type: 'combat.undoDamage', registroId }));
    expect(daDavi(desfeito)?.morrendo).toEqual({ sucessos: 0, falhas: 0 });
  });

  it('o mestre estabiliza (Medicina DT 10): sem marcas, e a vez volta a ser pulada; a cura acorda', () => {
    const { mesa, ana } = davaACair();
    const estavel = ok(mesa.aplicar(ana, { type: 'combat.stabilize', participanteId: 'p_davi' }));
    expect(daDavi(estavel)?.morrendo).toBeUndefined();
    expect(daDavi(estavel)?.incapacitado).toBe(true);
    ok(mesa.aplicar(ana, { type: 'combat.nextTurn' }));
    expect(vez(ok(mesa.aplicar(ana, { type: 'combat.nextTurn' })))).toBe('p_zumbi');
    const acordou = ok(
      mesa.aplicar(ana, {
        type: 'combat.applyHeal',
        participanteId: 'p_davi',
        valor: 2,
        tipo: 'pv',
      }),
    );
    expect(daDavi(acordou)).toMatchObject({ pv: 2, incapacitado: false });
  });

  it('golpe corpo a corpo em quem morre acerta sozinho e mata na hora (execução)', () => {
    const { mesa, ana } = davaACair('automatico');
    ok(mesa.aplicar(ana, { type: 'combat.nextTurn' }));
    const golpe = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_zumbi',
        alvoId: 'p_davi',
        arma: {
          nome: 'Garras',
          base: 'RA',
          bonus: 1,
          alcance: 'corpo',
          quadrados: 1,
          dispersa: false,
        },
        dados: app(3, 2),
      }),
    );
    expect(resolvido(golpe.eventos)).toMatchObject({
      acertou: true,
      automatico: true,
      execucao: true,
      aplicado: true,
    });
    expect(daDavi(golpe)).toMatchObject({ morto: true });
  });

  it('tiro à queima-roupa em alvo indefeso acerta sozinho; de longe, continua contra DT 7', () => {
    const { mesa, ana } = montar();
    const token = (x: number) => {
      const r = ok(mesa.aplicar(ana, { type: 'token.create', nome: 'T', x, y: 25 }));
      return r.depois.tokens.at(-1)?.id ?? '';
    };
    const npc = (id: string, tokenId: string, incapacitado: boolean) =>
      ok(
        mesa.aplicar(ana, {
          type: 'combat.addParticipant',
          participante: {
            id,
            tipo: 'npc',
            nome: id,
            tokenId,
            donoId: null,
            personagemId: null,
            iniciativa: 1,
            oculto: false,
            incapacitado,
            condicoes: [],
            pv: 12,
            pvMax: 12,
            pd: 0,
            pdMax: 0,
            ficha: ZUMBI,
          },
        }),
      );
    npc('atirador', token(25), false);
    npc('perto', token(75), true);
    npc('longe', token(225), true);
    const pistola = {
      nome: 'Pistola',
      base: 'RA' as const,
      bonus: 2,
      alcance: 'curto' as const,
      quadrados: 1,
      dispersa: false,
    };
    const perto = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'atirador',
        alvoId: 'perto',
        arma: pistola,
        dados: app(2, 1),
      }),
    );
    // 2 + 1 = 3 não passaria da DT 7, mas à queima-roupa acerta: dano 2 + 1 + 2.
    expect(resolvido(perto.eventos)).toMatchObject({
      acertou: true,
      automatico: true,
      dt: null,
      dano: 5,
    });
    ok(mesa.aplicar(ana, { type: 'combat.attackApply', ataqueId: ataqueId(perto) }));
    const longe = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'atirador',
        alvoId: 'longe',
        arma: pistola,
        dados: app(2, 1),
      }),
    );
    expect(resolvido(longe.eventos)).toMatchObject({ acertou: false, dt: 7 });
    expect(resolvido(longe.eventos).automatico).toBeUndefined();
  });
});

describe('a morte fica na ficha (v1.2)', () => {
  function morta() {
    const m = montar();
    ok(
      m.mesa.aplicar(m.ana, {
        type: 'combat.applyDamage',
        participanteId: 'p_davi',
        valor: 17,
        tipo: 'pv',
      }),
    );
    for (let i = 0; i < 3; i++) {
      ok(
        m.mesa.aplicar(m.ana, {
          type: 'combat.deathSave',
          participanteId: 'p_davi',
          passou: false,
        }),
      );
      if (i < 2) ok(m.mesa.aplicar(m.ana, { type: 'combat.nextTurn' }));
    }
    return m;
  }

  it('3 falhas gravam morto na ficha, e o desfazer tira', () => {
    const { mesa, ana, fichaDaDavi } = morta();
    expect(fichaDaDavi().morto).toBe(true);
    const registroId = mesa.estado.combate?.ajustes?.at(-1)?.id ?? '';
    ok(mesa.aplicar(ana, { type: 'combat.undoDamage', registroId }));
    expect(fichaDaDavi().morto).toBe(false);
  });

  it('o morto continua morto depois do combate e não entra no próximo', () => {
    const { mesa, ana, davi, fichaDaDavi } = morta();
    ok(mesa.aplicar(ana, { type: 'combat.end' }));
    expect(fichaDaDavi()).toMatchObject({ morto: true, pv: 0 });
    const pc: ParticipanteDoCombate = {
      id: 'p_davi',
      tipo: 'jogador',
      nome: 'Davi',
      tokenId: null,
      donoId: null,
      personagemId: davi,
      iniciativa: 12,
      oculto: false,
      incapacitado: false,
      condicoes: [],
    };
    const npc: ParticipanteDoCombate = {
      ...pc,
      id: 'p_vulto',
      tipo: 'npc',
      nome: 'Vulto',
      personagemId: null,
    };
    expect(motivo(mesa.aplicar(ana, { type: 'combat.start', participantes: [pc] }))).toMatch(
      /mortos/,
    );
    const novo = ok(mesa.aplicar(ana, { type: 'combat.start', participantes: [pc, npc] }));
    expect(novo.depois.combate?.participantes.map((p) => p.id)).toEqual(['p_vulto']);
    expect(motivo(mesa.aplicar(ana, { type: 'combat.addParticipant', participante: pc }))).toMatch(
      /morreu/,
    );
  });

  it('reativar pelo ⋯ desfaz a morte também na ficha', () => {
    const { mesa, ana, fichaDaDavi } = morta();
    ok(mesa.aplicar(ana, { type: 'combat.updateParticipant', id: 'p_davi', incapacitado: false }));
    expect(fichaDaDavi().morto).toBe(false);
  });
});

describe('Precisa, Pesada e Mira (Cap. 3) e o Atirador de elite (Cap. 5)', () => {
  const ESPADA = {
    id: 'espada',
    nome: 'Espada',
    descricao: 'Cat. 0 · Corpo a corpo · Dano: RA+1 · Precisa',
    equipado: true,
    espacos: 1,
  };
  const RIFLE = {
    id: 'rifle',
    nome: 'Rifle',
    descricao: 'Cat. II · Alcance longo · Dano: RA+4 · Duas mãos, Barulho, Mira',
    equipado: true,
    espacos: 2,
  };
  const PISTOLA = {
    id: 'pistola',
    nome: 'Pistola',
    descricao: 'Alcance curto · Dano: RA+3',
    equipado: true,
    espacos: 1,
  };
  const MARRETA = {
    id: 'marreta',
    nome: 'Marreta',
    descricao: 'Corpo a corpo · Dano: RA+3 · Duas mãos, Pesada',
    espacos: 2,
    equipado: true,
  };
  const atirador = (nivel: number) => ({
    perfil: 'vigilante',
    caminho: 'atirador-de-elite',
    nivel,
  });

  const declarar = (m: ReturnType<typeof montar>, campos: Record<string, unknown>) =>
    m.mesa.aplicar(m.bia, {
      type: 'combat.attackDeclare',
      atacanteId: 'p_davi',
      alvoId: 'p_zumbi',
      ...campos,
    });
  const semReacao = (m: ReturnType<typeof montar>, r: ResultadoDoComando) =>
    resolvido(
      ok(
        m.mesa.aplicar(m.ana, {
          type: 'combat.attackReact',
          ataqueId: ataqueId(ok(r)),
          reacao: 'nenhuma',
        }),
      ).eventos,
    );

  it('Arma Precisa: no crítico, o d6 de dano é pedido e soma', () => {
    const m = montar('automatico', { itens: [ESPADA] });
    expect(motivo(declarar(m, { arma: 2, dados: app(8, 8) }))).toBe(
      'Role também o d6 de dano (Arma Precisa), de 1 a 6.',
    );
    expect(motivo(declarar(m, { arma: 1, dados: { ...app(8, 8), dano: [3] } }))).toBe(
      'Este ataque não rola dado de dano.',
    );
    const critico = semReacao(m, declarar(m, { arma: 2, dados: { ...app(8, 8), dano: [5] } }));
    expect(critico.calculo).toMatchObject({ doGolpe: [{ origem: 'Arma Precisa', valor: 5 }] });
    expect(critico.dano).toBe(8 + 1 + 5 - 1);
  });

  it('Arma Precisa sem crítico: o d6 nem é pedido', () => {
    const m = montar('automatico', { itens: [ESPADA] });
    expect(motivo(declarar(m, { arma: 2, dados: { ...app(6, 3), dano: [5] } }))).toBe(
      'Este ataque não rola dado de dano.',
    );
    const comum = semReacao(m, declarar(m, { arma: 2, dados: app(6, 3) }));
    expect(comum.calculo).not.toHaveProperty('doGolpe');
    expect(comum.dano).toBe(6 + 1 - 1);
  });

  it('Mira: +1 passo em Pontaria, e quem mirou não anda mais no turno', () => {
    const m = montar('automatico', { itens: [RIFLE] });
    expect(motivo(declarar(m, { arma: 1, mirar: true, dados: app(3, 3) }))).toBe(
      'Faca não tem Mira.',
    );
    expect(motivo(declarar(m, { arma: 2, disparoLetal: true, dados: app(3, 3) }))).toBe(
      'O Disparo letal vem depois de mirar.',
    );
    expect(
      motivo(declarar(m, { arma: 2, mirar: true, disparoLetal: true, dados: app(3, 3) })),
    ).toBe('Disparo letal é do caminho Atirador de elite, a partir do nível 7.');
    // Pontaria d6 + 1 passo = d8: o 8 só cabe com a Mira.
    const mirou = ok(declarar(m, { arma: 2, mirar: true, dados: app(8, 7) }));
    expect(resolvido(mirou.eventos)).toMatchObject({ acertou: true });
    expect(mirou.depois.combate?.turno?.mirou).toBe(true);

    const token = ok(
      m.mesa.aplicar(m.ana, {
        type: 'token.create',
        nome: 'Davi',
        x: 100,
        y: 100,
        personagemId: m.davi,
      }),
    ).depois.tokens.at(-1);
    expect(
      motivo(m.mesa.aplicar(m.bia, { type: 'token.move', tokenId: token?.id, x: 150, y: 100 })),
    ).toBe('Você mirou neste turno: quem mira não se move até o fim da rodada.');
  });

  it('quem já andou no turno não mira', () => {
    const m = montar('automatico', { itens: [RIFLE] });
    const token = ok(
      m.mesa.aplicar(m.ana, {
        type: 'token.create',
        nome: 'Davi',
        x: 100,
        y: 100,
        personagemId: m.davi,
      }),
    ).depois.tokens.at(-1);
    ok(m.mesa.aplicar(m.bia, { type: 'token.move', tokenId: token?.id, x: 150, y: 100 }));
    expect(motivo(declarar(m, { arma: 2, mirar: true, dados: app(3, 3) }))).toMatch(
      /^Quem já andou neste turno não mira/,
    );
  });

  it('Mira de elite (nível 4): qualquer tiro mira e dá +1 de dano', () => {
    const m = montar('automatico', { itens: [PISTOLA], extra: atirador(4) });
    const r = resolvido(ok(declarar(m, { arma: 2, mirar: true, dados: app(6, 3) })).eventos);
    expect(r.calculo).toMatchObject({ doGolpe: [{ origem: 'Mira de elite', valor: 1 }] });
    expect(r.dano).toBe(6 + 3 + 1 - 1);
  });

  it('Disparo letal (nível 7): depois de mirar, 1 PD dá +d6 de dano', () => {
    const m = montar('automatico', { itens: [RIFLE], extra: { ...atirador(7), pd: 1 } });
    expect(
      motivo(declarar(m, { arma: 2, mirar: true, disparoLetal: true, dados: app(6, 3) })),
    ).toBe('Role também o d6 de dano (Disparo letal), de 1 a 6.');
    const r = resolvido(
      ok(
        declarar(m, {
          arma: 2,
          mirar: true,
          disparoLetal: true,
          dados: { ...app(6, 3), dano: [4] },
        }),
      ).eventos,
    );
    expect(r.calculo).toMatchObject({
      doGolpe: [
        { origem: 'Disparo letal', valor: 4 },
        { origem: 'Mira de elite', valor: 1 },
      ],
    });
    expect(r.dano).toBe(6 + 4 + 4 + 1 - 1);
    expect(m.fichaDaDavi().pd).toBe(0);
  });

  it('sem PD, nada de Disparo letal', () => {
    const m = montar('automatico', { itens: [RIFLE], extra: { ...atirador(7), pd: 0 } });
    expect(
      motivo(
        declarar(m, {
          arma: 2,
          mirar: true,
          disparoLetal: true,
          dados: { ...app(6, 3), dano: [4] },
        }),
      ),
    ).toBe('O Disparo letal custa 1 PD.');
  });

  it('Pesada: empunhada, tira 1 passo da esquiva; só o dono vê', () => {
    const m = montar('assistido', { itens: [MARRETA] });
    const davi = m.mesa.estado.combate?.participantes.find((p) => p.id === 'p_davi');
    expect(davi?.armaPesada).toBe(true);
    const visaoCaio = projetarEstado(
      { id: m.caio.id, papel: 'jogador', personagemId: null },
      m.mesa.estado,
    );
    expect(
      visaoCaio.combate?.participantes.find((p) => p.id === 'p_davi')?.armaPesada,
    ).toBeUndefined();

    ok(m.mesa.aplicar(m.ana, { type: 'combat.nextTurn' }));
    const ataque = ok(
      m.mesa.aplicar(m.ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_zumbi',
        alvoId: 'p_davi',
        arma: { nome: 'Garras', base: 'RA', bonus: 0, alcance: 'corpo' },
        dados: app(5, 5),
      }),
    );
    // Acrobacia d6 − 1 passo = d4: o 6 não cabe mais.
    expect(
      motivo(
        m.mesa.aplicar(m.bia, {
          type: 'combat.attackReact',
          ataqueId: ataqueId(ataque),
          reacao: 'esquivar',
          dados: app(5, 6),
        }),
      ),
    ).toMatch(/d4/);
    ok(
      m.mesa.aplicar(m.bia, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(ataque),
        reacao: 'esquivar',
        dados: app(5, 4),
      }),
    );
  });
});
