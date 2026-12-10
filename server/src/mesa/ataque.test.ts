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
  pdMax: 0,
  rd: 1,
};

function montar(
  modo?: 'manual' | 'assistido' | 'automatico',
  { modoDados = 'virtual' }: { modoDados?: 'virtual' | 'fisico' } = {},
) {
  const { db, sqlite } = bancoDeTeste();
  const pessoas = casoDeTeste({ db });
  mapaDeTeste({ db }, pessoas.caso, { ativo: true });
  // A Davi leva uma faca, um escudo e um colete (os textos como o catálogo grava na ficha).
  const ficha = {
    ...fichaDoDavi(),
    modoDados,
    itens: [
      { id: 'faca', nome: 'Faca', descricao: 'Cat. 0 · Corpo a corpo · Dano: RA+1', espacos: 1 },
      {
        id: 'escudo',
        nome: 'Escudo',
        descricao: 'Cat. 0 · Redução de dano +1 (3 ao bloquear)',
        espacos: 2,
      },
      { id: 'colete', nome: 'Colete leve', descricao: 'Redução de dano 2', espacos: 2 },
    ],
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
      ficha: ZUMBI,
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
    const { mesa, ana, bia, sorteio } = montar();
    const declarado = ok(
      mesa.aplicar(bia, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_davi',
        alvoId: 'p_zumbi',
        arma: 1,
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

    // Esquiva do zumbi: 1 e 1 (falha crítica); Luta da Davi: 8 e 8 (crítico).
    sorteio.trocar(0, 0, 0.999, 0.999);
    const reagiu = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(declarado),
        reacao: 'esquivar',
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
    const { mesa, ana, bia, caio, davi, sorteio, fichaDaDavi } = montar('automatico');
    const declarado = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_zumbi',
        alvoId: 'p_davi',
        arma: { nome: 'Garras', base: 'RA', bonus: 2, alcance: 'corpo' },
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

    // Luta do zumbi: 8 e 10 = 18 contra DT 7.
    sorteio.trocar(0.999);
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

  it('revidar: o zumbi vence e fere a Davi com a RB, menos a proteção dela', () => {
    const { mesa, ana, bia, sorteio } = montar();
    const declarado = ok(
      mesa.aplicar(bia, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_davi',
        alvoId: 'p_zumbi',
        arma: 1,
      }),
    );
    // Revide do zumbi: 8 e 10 = 18; Luta da Davi: 1 e 1 (falha crítica, d8 = 1).
    sorteio.trocar(0.999, 0.999, 0, 0, 0, 0);
    const reagiu = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(declarado),
        reacao: 'revidar',
      }),
    );
    const r = resolvido(reagiu.eventos);
    // Desarmado: RB 8 − colete 2 = 6.
    expect(r).toMatchObject({ acertou: false, sofreId: 'p_davi', sofreNome: 'Davi', dano: 6 });
    expect(r.calculo?.baseDe).toBe('RB');
  });

  it('a defesa que empata vence a esquiva: ninguém sofre e nada fica esperando', () => {
    const { mesa, ana, bia, sorteio } = montar();
    const declarado = ok(
      mesa.aplicar(bia, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_davi',
        alvoId: 'p_zumbi',
        arma: 0,
      }),
    );
    // Esquiva do zumbi: 8 e 4 = 12; Luta da Davi: 8 e 4... com d8+d8: 0,999 e 0,45 → 8 e 4.
    sorteio.trocar(0.999, 0.999, 0.999, 0.45);
    const reagiu = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(declarado),
        reacao: 'esquivar',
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
      }),
    );
    expect(
      motivo(
        mesa.aplicar(ana, {
          type: 'combat.attackDeclare',
          atacanteId: 'p_zumbi',
          alvoId: 'p_davi',
          arma: 0,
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

  it('sem reação possível (alvo caído), resolve na hora; fora do alcance, recusa', () => {
    const { mesa, ana, bia, davi, sorteio } = montar();
    ok(mesa.aplicar(ana, { type: 'combat.updateParticipant', id: 'p_zumbi', incapacitado: true }));
    sorteio.trocar(0.999);
    const direto = ok(
      mesa.aplicar(bia, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_davi',
        alvoId: 'p_zumbi',
        arma: 1,
      }),
    );
    expect(resolvido(direto.eventos)).toMatchObject({ reacao: 'nenhuma', dt: 7, acertou: true });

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
    const { mesa, ana, bia, davi, sorteio } = montar();
    const declarado = ok(
      mesa.aplicar(bia, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_davi',
        alvoId: 'p_zumbi',
        arma: 1,
      }),
    );
    sorteio.trocar(0, 0, 0.999, 0.999);
    const reagiu = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(declarado),
        reacao: 'esquivar',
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
      }),
    );
    expect(m.fichaDaDavi().impeto).toBeLessThanOrEqual(1);
  });

  it('cada reação conta para o alvo, sem limite, e zera quando chega a vez dele', () => {
    const m = montar();
    const atacar = () =>
      ok(
        m.mesa.aplicar(m.ana, {
          type: 'combat.attackDeclare',
          atacanteId: 'p_zumbi',
          alvoId: 'p_davi',
          arma: { nome: 'Garras', base: 'RA', bonus: 0, alcance: 'corpo' },
        }),
      );
    const reacoes = () =>
      m.mesa.estado.combate?.participantes.find((p) => p.id === 'p_davi')?.reacoes;
    const reagir = (reacao: 'esquivar' | 'nenhuma') => {
      const declarado = atacar();
      const r = ok(
        m.mesa.aplicar(m.bia, {
          type: 'combat.attackReact',
          ataqueId: ataqueId(declarado),
          reacao,
        }),
      );
      const pendente = r.depois.combate?.ataque;
      if (pendente)
        ok(m.mesa.aplicar(m.ana, { type: 'combat.attackCancel', ataqueId: pendente.id }));
    };
    reagir('esquivar');
    reagir('esquivar');
    reagir('nenhuma');
    expect(reacoes()).toBe(2);
    ok(m.mesa.aplicar(m.ana, { type: 'combat.nextTurn' }));
    expect(reacoes()).toBe(2);
    ok(m.mesa.aplicar(m.ana, { type: 'combat.nextTurn' }));
    expect(reacoes()).toBeUndefined();
  });
});

describe('dados físicos no ataque', () => {
  const daviAtacaComAFaca = (dadosFisicos?: { valores: number[]; falhaCritica?: { d8: number } }) =>
    ({
      type: 'combat.attackDeclare',
      atacanteId: 'p_davi',
      alvoId: 'p_zumbi',
      arma: 1,
      ...(dadosFisicos && { dadosFisicos }),
    }) as const;

  it('o jogador informa os dados do ataque e o mestre os da esquiva do zumbi: nada é sorteado', () => {
    const { mesa, ana, bia, davi, sorteio } = montar('assistido', { modoDados: 'fisico' });
    // Se o servidor rolasse, sairia 1 em todos os dados (falha crítica dos dois lados).
    sorteio.trocar(0);
    const declarado = ok(mesa.aplicar(bia, daviAtacaComAFaca({ valores: [8, 7] })));
    // Os dados esperam a reação: o mestre vê, o jogador (nem o dono) não.
    expect(declarado.depois.combate?.ataque?.dadosFisicos).toEqual({ valores: [8, 7] });
    const visaoBia = projetarEstado(
      { id: bia.id, papel: 'jogador', personagemId: davi },
      declarado.depois,
    );
    expect(visaoBia.combate?.ataque).not.toHaveProperty('dadosFisicos');

    // Esquiva do zumbi (Físico d8, Acrobacia d4): 3 e 2 = 5. Luta da Davi: 8 e 7 = 15.
    const reagiu = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(declarado),
        reacao: 'esquivar',
        dadosFisicos: { valores: [3, 2] },
      }),
    );
    const r = resolvido(reagiu.eventos);
    expect(r).toMatchObject({
      acertou: true,
      sofreId: 'p_zumbi',
      ataque: { total: 15, ra: 8, rb: 7, veredito: 'sucesso' },
      defesa: { total: 5, ra: 3, rb: 2 },
      // O dano vem dos dados informados: RA 8 + Faca 1 − proteção 1.
      dano: 8,
    });
    const registro = reagiu.eventos.find((e) => e.type === 'test.resolved');
    expect(registro).toMatchObject({ registro: { origem: 'fisico', periciaId: 'luta' } });
  });

  it('o jogador em dados físicos reage informando os dados da esquiva', () => {
    const { mesa, ana, bia, sorteio } = montar('assistido', { modoDados: 'fisico' });
    // Luta do zumbi: 1 e 1 no sorteio (falha crítica): a esquiva informada vence.
    sorteio.trocar(0);
    const declarado = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_zumbi',
        alvoId: 'p_davi',
        arma: { nome: 'Garras', base: 'RA', bonus: 2, alcance: 'corpo' },
      }),
    );
    const reagiu = ok(
      mesa.aplicar(bia, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(declarado),
        reacao: 'esquivar',
        dadosFisicos: { valores: [6, 4] },
      }),
    );
    const r = resolvido(reagiu.eventos);
    expect(r).toMatchObject({ acertou: false, defesa: { total: 10, ra: 6, rb: 4 } });
    expect(reagiu.eventos.find((e) => e.type === 'test.resolved')).toMatchObject({
      registro: { origem: 'fisico', periciaId: 'acrobacia' },
    });
  });

  it('o mestre informa os dados do ataque da ameaça', () => {
    const { mesa, ana, sorteio } = montar('assistido');
    sorteio.trocar(0);
    // Luta do zumbi (Físico d8, Luta d10): 6 e 9 = 15 contra a DT 7 (a Davi não reage).
    const declarado = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_zumbi',
        alvoId: 'p_davi',
        arma: { nome: 'Garras', base: 'RA', bonus: 2, alcance: 'corpo' },
        dadosFisicos: { valores: [6, 9] },
      }),
    );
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

  it('o mestre rola na mão pela ficha do jogador, mesmo em dados virtuais', () => {
    const { mesa, ana } = montar('assistido');
    const declarado = ok(mesa.aplicar(ana, daviAtacaComAFaca({ valores: [5, 5] })));
    expect(declarado.depois.combate?.ataque?.dadosFisicos).toEqual({ valores: [5, 5] });
  });

  it('confere os dados ao declarar: valor fora do dado ou falha crítica sem o d8', () => {
    const { mesa, bia } = montar('assistido', { modoDados: 'fisico' });
    expect(motivo(mesa.aplicar(bia, daviAtacaComAFaca({ valores: [9, 7] })))).toMatch(/d8/);
    expect(motivo(mesa.aplicar(bia, daviAtacaComAFaca({ valores: [1, 1] })))).toMatch(
      /Falha crítica/,
    );
    // Nada mudou: a ação importante não foi gasta.
    expect(mesa.estado.combate?.ataque ?? null).toBeNull();
    expect(mesa.estado.combate?.turno?.acaoImportante ?? false).toBe(false);
    // Com o d8 da tabela, vale.
    ok(mesa.aplicar(bia, daviAtacaComAFaca({ valores: [1, 1], falhaCritica: { d8: 2 } })));
  });

  it('a ameaça não rola a tabela de falha crítica', () => {
    const { mesa, ana } = montar('assistido');
    expect(
      motivo(
        mesa.aplicar(ana, {
          type: 'combat.attackDeclare',
          atacanteId: 'p_zumbi',
          alvoId: 'p_davi',
          arma: { nome: 'Garras', base: 'RA', bonus: 2, alcance: 'corpo' },
          dadosFisicos: { valores: [1, 1], falhaCritica: { d8: 2 } },
        }),
      ),
    ).toMatch(/ameaça/i);
  });

  it('segue o modo da ficha e a opção do caso', () => {
    const virtual = montar('assistido');
    expect(
      motivo(virtual.mesa.aplicar(virtual.bia, daviAtacaComAFaca({ valores: [8, 7] }))),
    ).toMatch(/dados virtuais/);

    const fisico = montar('assistido', { modoDados: 'fisico' });
    expect(motivo(fisico.mesa.aplicar(fisico.bia, daviAtacaComAFaca()))).toMatch(/dados físicos/);
    fisico.db
      .update(campaigns)
      .set({ dadosFisicos: false })
      .where(eq(campaigns.id, fisico.caso))
      .run();
    expect(motivo(fisico.mesa.aplicar(fisico.bia, daviAtacaComAFaca({ valores: [8, 7] })))).toMatch(
      /não permite dados físicos/,
    );
  });

  it('sem reação, não há o que informar', () => {
    const { mesa, ana, bia } = montar('assistido');
    const declarado = ok(
      mesa.aplicar(ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_zumbi',
        alvoId: 'p_davi',
        arma: { nome: 'Garras', base: 'RA', bonus: 2, alcance: 'corpo' },
      }),
    );
    expect(
      motivo(
        mesa.aplicar(bia, {
          type: 'combat.attackReact',
          ataqueId: ataqueId(declarado),
          reacao: 'nenhuma',
          dadosFisicos: { valores: [3, 3] },
        }),
      ),
    ).toMatch(/Sem reação/);
  });
});
