// Poderes paranormais pela mesa (Cap. 6): pagar o custo, o ataque do Toque do tempo, a Fúria rubra,
// a Pele de cicatriz na reação, a Faísca e a Descarga em área, e o Adiar a morte.
import { afterEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import {
  fichaDoDavi,
  migrarFicha,
  type EventoDaMesa,
  type FichaDeAmeaca,
  type FichaOp2,
  type ParticipanteDoCombate,
} from '@membrana/shared';
import { characters } from '../db/schema.ts';
import { bancoDeTeste, casoDeTeste, mapaDeTeste } from '../teste/apoio.ts';
import type { ResultadoDoComando } from './Mesa.ts';
import { Mesas } from './mesas.ts';

const bancos: { close: () => void }[] = [];
afterEach(() => {
  for (const banco of bancos.splice(0)) banco.close();
});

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

/** Davi (faca, escudo e colete leve) contra o Zumbi; todo dado do servidor sai no máximo. */
function montar(mudar: Partial<FichaOp2> = {}, combate = true) {
  const { db, sqlite } = bancoDeTeste();
  const pessoas = casoDeTeste({ db });
  mapaDeTeste({ db }, pessoas.caso, { ativo: true });
  const ficha = {
    ...fichaDoDavi(),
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
    ],
    ...mudar,
  };
  db.update(characters).set({ ficha }).where(eq(characters.id, pessoas.davi)).run();
  const mesas = new Mesas(db, { sorteio: () => 0.999 });
  bancos.push({
    close: () => {
      mesas.salvarTudo();
      sqlite.close();
    },
  });
  const mesa = mesas.obter(pessoas.caso);
  const base = { tokenId: null, oculto: false, incapacitado: false, condicoes: [] };
  const participantes: ParticipanteDoCombate[] = [
    {
      ...base,
      id: 'p_davi',
      tipo: 'jogador',
      nome: 'Davi',
      donoId: pessoas.bia.id,
      personagemId: pessoas.davi,
      iniciativa: 12,
    },
    {
      ...base,
      id: 'p_zumbi',
      tipo: 'npc',
      nome: 'Zumbi',
      donoId: null,
      personagemId: null,
      iniciativa: 8,
      pv: 12,
      pvMax: 12,
      pd: 0,
      pdMax: 0,
      protecao: 1,
      ficha: ZUMBI,
    },
  ];
  if (combate) ok(mesa.aplicar(pessoas.ana, { type: 'combat.start', participantes }));
  const fichaDaDavi = () =>
    migrarFicha(db.select().from(characters).where(eq(characters.id, pessoas.davi)).get()?.ficha);
  /** Grava campos na ficha da Davi direto no banco (como se viessem de outro lugar). */
  const gravar = (campos: Partial<FichaOp2>) => {
    db.update(characters)
      .set({ ficha: { ...fichaDaDavi(), ...campos } })
      .where(eq(characters.id, pessoas.davi))
      .run();
  };
  return { mesa, fichaDaDavi, gravar, ...pessoas };
}

function ok(r: ResultadoDoComando) {
  if (!r.ok) throw new Error(`recusado: ${r.motivo}`);
  return r;
}

function motivo(r: ResultadoDoComando): string {
  if (r.ok) throw new Error('era para recusar');
  return r.motivo;
}

const app = (...valores: number[]) => ({ valores, origem: 'app' as const });
const comDano = (valores: number[], dano: number[]) => ({ ...app(...valores), dano });

const resolvido = (eventos: EventoDaMesa[]) => {
  const e = eventos.find((x) => x.type === 'combat.attackResolved');
  if (e?.type !== 'combat.attackResolved') throw new Error('sem resolução');
  return e;
};
const usado = (eventos: EventoDaMesa[]) => eventos.find((e) => e.type === 'power.used');

const ataqueId = (r: ResultadoDoComando & { ok: true }) => r.depois.combate?.ataque?.id ?? '';

describe('poderes paranormais pela mesa (Cap. 6)', () => {
  it('Toque do tempo: vira um ataque de Luta, paga 2 PD e causa 2d6 ignorando a proteção', () => {
    const m = montar({ poderes: ['passo-lento', 'toque-do-tempo'] });
    const davi = m.mesa.estado.combate?.participantes.find((p) => p.id === 'p_davi');
    expect(davi?.armas?.map((a) => a.nome)).toEqual(['Desarmado', 'Faca', 'Toque do tempo']);
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'power.use', poderId: 'toque-do-tempo' }))).toBe(
      'Toque do tempo é um ataque: escolha-o como arma ao atacar.',
    );
    // Os 2d6 do Toque vêm junto dos dados do ataque.
    expect(
      motivo(
        m.mesa.aplicar(m.bia, {
          type: 'combat.attackDeclare',
          atacanteId: 'p_davi',
          alvoId: 'p_zumbi',
          arma: 2,
          dados: app(8, 8),
        }),
      ),
    ).toMatch(/Toque do tempo/);
    const declarado = ok(
      m.mesa.aplicar(m.bia, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_davi',
        alvoId: 'p_zumbi',
        arma: 2,
        dados: comDano([5, 5], [4, 6]),
      }),
    );
    expect(m.fichaDaDavi().pd).toBe(fichaDoDavi().pd - 2);
    const r = ok(
      m.mesa.aplicar(m.ana, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(declarado),
        reacao: 'nenhuma',
      }),
    );
    // Só os 2d6 (4 + 6), sem a RA e sem a proteção 1 do Zumbi.
    expect(resolvido(r.eventos)).toMatchObject({ acertou: true, dano: 10 });
  });

  it('Fúria rubra: ação + 2 PD; os ataques pedem +d6 e quem está em fúria não esquiva', () => {
    const m = montar({ poderes: ['pele-de-cicatriz', 'furia-rubra'] });
    const r = ok(m.mesa.aplicar(m.bia, { type: 'power.use', poderId: 'furia-rubra' }));
    expect(r.depois.combate?.turno?.acaoImportante).toBe(true);
    expect(usado(r.eventos)).toMatchObject({ poderNome: 'Fúria rubra', pd: 2, pv: 0 });
    expect(m.fichaDaDavi().pd).toBe(fichaDoDavi().pd - 2);
    expect(r.depois.combate?.participantes.find((p) => p.id === 'p_davi')?.furiaRubra).toBe(true);

    // O mestre declara pela Davi: a Faca pede o d6 da fúria.
    const declarado = ok(
      m.mesa.aplicar(m.ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_davi',
        alvoId: 'p_zumbi',
        arma: 1,
        dados: comDano([8, 8], [5]),
      }),
    );
    const golpe = ok(
      m.mesa.aplicar(m.ana, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(declarado),
        reacao: 'nenhuma',
      }),
    );
    // RA 8 + Faca 1 + fúria 5 − proteção 1.
    expect(resolvido(golpe.eventos)).toMatchObject({ dano: 13 });
    ok(
      m.mesa.aplicar(m.ana, {
        type: 'combat.attackApply',
        ataqueId: ataqueId(declarado),
        valor: 1,
      }),
    );

    // O Zumbi ataca a Davi em fúria: sem esquivar.
    const contra = ok(
      m.mesa.aplicar(m.ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_zumbi',
        alvoId: 'p_davi',
        arma: 0,
        dados: app(8, 10),
      }),
    );
    expect(contra.depois.combate?.ataque?.reacoes).toEqual(['revidar', 'bloquear', 'nenhuma']);
  });

  it('Pele de cicatriz: a reação vira +2 de proteção por 1 PD; não vai junto de outra reação', () => {
    const m = montar({ poderes: ['pele-de-cicatriz'] });
    const declarado = ok(
      m.mesa.aplicar(m.ana, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_zumbi',
        alvoId: 'p_davi',
        arma: 0,
        dados: app(8, 10),
      }),
    );
    expect(
      motivo(
        m.mesa.aplicar(m.bia, {
          type: 'combat.attackReact',
          ataqueId: ataqueId(declarado),
          reacao: 'bloquear',
          peleDeCicatriz: true,
        }),
      ),
    ).toMatch(/já é a reação/);
    const r = ok(
      m.mesa.aplicar(m.bia, {
        type: 'combat.attackReact',
        ataqueId: ataqueId(declarado),
        reacao: 'nenhuma',
        peleDeCicatriz: true,
      }),
    );
    // Desarmado: RB 8; proteção 2 do colete + 1 do escudo + 2 da pele.
    expect(resolvido(r.eventos)).toMatchObject({ dano: 3, calculo: { protecao: 5 } });
    expect(r.depois.combate?.participantes.find((p) => p.id === 'p_davi')?.reacoes).toBe(1);
    expect(m.fichaDaDavi().pd).toBe(fichaDoDavi().pd - 1);
  });

  it('Faísca: d4 num alvo, com a proteção; Descarga: 4d6 em área, Acrobacia DT 10 para metade', () => {
    const m = montar({ nex: 3, poderes: ['faisca', 'desvio', 'descarga'] });
    const r = ok(
      m.mesa.aplicar(m.bia, { type: 'power.use', poderId: 'faisca', alvos: ['p_zumbi'] }),
    );
    expect(r.depois.combate?.area).toMatchObject({
      nome: 'Poder: Faísca',
      periciaId: null,
      dano: { expressao: '1d4', total: 4 },
      alvos: [{ participanteId: 'p_zumbi', dano: 3 }],
    });
    expect(usado(r.eventos)).toMatchObject({ alvos: ['Zumbi'] });
    expect(usado(r.eventos)).not.toHaveProperty('aviso');
    ok(
      m.mesa.aplicar(m.ana, { type: 'combat.areaClose', areaId: r.depois.combate?.area?.id ?? '' }),
    );
    ok(m.mesa.aplicar(m.ana, { type: 'combat.nextTurn' }));
    ok(m.mesa.aplicar(m.ana, { type: 'combat.nextTurn' }));

    const descarga = ok(
      m.mesa.aplicar(m.bia, {
        type: 'power.use',
        poderId: 'descarga',
        alvos: ['p_zumbi', 'p_davi'],
      }),
    );
    expect(descarga.depois.combate?.area).toMatchObject({
      periciaId: 'acrobacia',
      dt: 10,
      sucesso: 'metade',
      dano: { expressao: '4d6', total: 24 },
    });
    expect(m.fichaDaDavi()).toMatchObject({
      pd: fichaDoDavi().pd - 1 - 4,
      pv: fichaDoDavi().pv - 1,
    });
  });

  it('a Faísca atinge um alvo só, e só no combate', () => {
    const m = montar({ poderes: ['faisca'] });
    expect(
      motivo(
        m.mesa.aplicar(m.bia, {
          type: 'power.use',
          poderId: 'faisca',
          alvos: ['p_zumbi', 'p_davi'],
        }),
      ),
    ).toBe('A Faísca atinge um alvo só.');
    expect(m.fichaDaDavi().pd).toBe(fichaDoDavi().pd);
  });

  it('o poder narrado paga e vai ao mestre como aviso; sem o poder, recusa', () => {
    const m = montar({ poderes: ['ler-intencoes'] }, false);
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'power.use', poderId: 'faisca' }))).toBe(
      'Davi Rocha não tem esse poder.',
    );
    const r = ok(m.mesa.aplicar(m.bia, { type: 'power.use', poderId: 'ler-intencoes' }));
    expect(usado(r.eventos)).toMatchObject({ pd: 1 });
    expect(usado(r.eventos)?.aviso).toMatch(/Intuição DT 10/);
    expect(m.fichaDaDavi().pd).toBe(fichaDoDavi().pd - 1);
  });

  it('Compreensão súbita: uma vez por cena', () => {
    const m = montar({ poderes: ['ler-intencoes', 'compreensao-subita'] }, false);
    ok(m.mesa.aplicar(m.bia, { type: 'power.use', poderId: 'compreensao-subita' }));
    expect(m.fichaDaDavi().usadasNaCena).toContain('poder:compreensao-subita');
    expect(
      motivo(m.mesa.aplicar(m.bia, { type: 'power.use', poderId: 'compreensao-subita' })),
    ).toBe('Compreensão súbita já foi usado nesta cena.');
  });

  it('Adiar a morte: volta com 1 PV, sem XP e com +1 de NEX; uma vez por sessão', () => {
    const m = montar({
      nex: 3,
      xp: 20,
      poderes: ['passo-lento', 'toque-do-tempo', 'adiar-a-morte'],
    });
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'power.use', poderId: 'adiar-a-morte' }))).toBe(
      'Davi Rocha não morreu.',
    );
    // Morre no meio do combate.
    m.gravar({ pv: 0, morto: true });
    const r = ok(m.mesa.aplicar(m.bia, { type: 'power.use', poderId: 'adiar-a-morte' }));
    expect(m.fichaDaDavi()).toMatchObject({
      morto: false,
      pv: 1,
      xp: 0,
      nex: 4,
      adiouAMorteNaSessao: 0,
    });
    const davi = r.depois.combate?.participantes.find((p) => p.id === 'p_davi');
    expect(davi).toMatchObject({ incapacitado: false, pv: 1 });
    expect(davi?.morto).toBeUndefined();
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'power.use', poderId: 'adiar-a-morte' }))).toBe(
      'Adiar a morte já foi usado nesta sessão.',
    );
  });
});
