// Rituais ativos no combate (Cap. 6, "Duração e sustentação" e Dissipar ritual).
import { afterEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import {
  dadosDoTeste,
  fichaDoDavi,
  migrarFicha,
  prepararTeste,
  type EventoDaMesa,
  type FichaOp2,
  type ParticipanteDoCombate,
  type Rng,
} from '@membrana/shared';
import { characters } from '../db/schema.ts';
import { bancoDeTeste, casoDeTeste, mapaDeTeste } from '../teste/apoio.ts';
import type { ResultadoDoComando } from './Mesa.ts';
import { Mesas } from './mesas.ts';
import { projetarEventos } from './projecao.ts';

const bancos: { close: () => void }[] = [];
afterEach(() => {
  for (const banco of bancos.splice(0)) banco.close();
});

function ok(r: ResultadoDoComando) {
  if (!r.ok) throw new Error(`recusado: ${r.motivo}`);
  return r;
}

function motivo(r: ResultadoDoComando): string {
  if (r.ok) throw new Error('era para recusar');
  return r.motivo;
}

const app = (...valores: number[]) => ({ valores, origem: 'app' as const });

/** Davi (NEX 7) com rituais de cada duração, no combate com o Zumbi; Davi age primeiro. */
function montar(mudar: Partial<FichaOp2> = {}) {
  const { db, sqlite } = bancoDeTeste();
  const pessoas = casoDeTeste({ db });
  mapaDeTeste({ db }, pessoas.caso, { ativo: true });
  const ficha = {
    ...fichaDoDavi(),
    nex: 7,
    pd: 30,
    pdMax: 30,
    rituais: [
      'localizacao',
      'terceiro-olho',
      'velocidade-mortal',
      'contencao-fantasmagorica',
      'dissipar-ritual',
      'eletrocussao',
    ],
    ...mudar,
  };
  db.update(characters).set({ ficha }).where(eq(characters.id, pessoas.davi)).run();
  const sorteio: Rng = () => 0.5;
  const mesas = new Mesas(db, { sorteio });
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
    },
  ];
  ok(mesa.aplicar(pessoas.ana, { type: 'combat.start', participantes }));
  const fichaDaDavi = () =>
    migrarFicha(db.select().from(characters).where(eq(characters.id, pessoas.davi)).get()?.ficha);
  /** Passa a vez até voltar à Davi: a rodada vira. */
  const proximaRodada = () => {
    ok(mesa.aplicar(pessoas.ana, { type: 'combat.nextTurn' }));
    return ok(mesa.aplicar(pessoas.ana, { type: 'combat.nextTurn' }));
  };
  return { mesa, fichaDaDavi, proximaRodada, ...pessoas };
}

const ativos = (r: ResultadoDoComando & { ok: true }) => r.depois.combate?.rituaisAtivos ?? [];
const fins = (eventos: readonly EventoDaMesa[]) =>
  eventos.flatMap((e) => (e.type === 'ritual.ended' ? [[e.ritualNome, e.motivo]] : []));

describe('duração e sustentação (Cap. 6)', () => {
  it('cena e sustentada ficam ativos; o sustentado sem manter acaba no fim da rodada', () => {
    const m = montar();
    const r = ok(m.mesa.aplicar(m.bia, { type: 'ritual.cast', ritualId: 'localizacao' }));
    expect(ativos(r)).toMatchObject([
      {
        ritualNome: 'Localização',
        participanteId: 'p_davi',
        nome: 'Davi',
        duracao: 'sustentada',
        desdeRodada: 1,
        sustentadoNaRodada: 1,
        total: null,
      },
    ]);
    // O PD do ritual é custo, não dano: não pede a Disciplina.
    expect(r.depois.combate?.sustentacao).toBeUndefined();
    // Rituais são vistos: o outro jogador recebe a lista.
    const caio = { id: m.caio.id, papel: 'jogador' as const, personagemId: null };
    const visto = projetarEventos(caio, r.eventos, r.antes, r.depois)
      .filter((e) => e.type === 'combat.updated')
      .at(-1);
    expect(visto?.type === 'combat.updated' && visto.combate?.rituaisAtivos).toHaveLength(1);

    // Rodada 2: Davi conjura um de cena e não sustenta a Localização.
    m.proximaRodada();
    ok(m.mesa.aplicar(m.bia, { type: 'ritual.cast', ritualId: 'terceiro-olho' }));
    const virou = m.proximaRodada();
    expect(fins(virou.eventos)).toEqual([['Localização', 'sem-sustentar']]);
    expect(ativos(virou).map((a) => [a.ritualNome, a.duracao])).toEqual([
      ['Terceiro olho', 'cena'],
    ]);
    // O de cena não se sustenta.
    const id = ativos(virou)[0]?.id ?? '';
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'ritual.sustain', ativoId: id }))).toBe(
      'Terceiro olho dura a cena: não precisa ser sustentado.',
    );
    // O fim do combate é o fim da cena: a lista some.
    const fim = ok(m.mesa.aplicar(m.ana, { type: 'combat.end' }));
    expect(fim.depois.combate).toBeNull();
  });

  it('sustentar: na vez de quem conjurou, uma vez por rodada; mantido, continua', () => {
    const m = montar();
    const r = ok(m.mesa.aplicar(m.bia, { type: 'ritual.cast', ritualId: 'localizacao' }));
    const id = ativos(r)[0]?.id ?? '';
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'ritual.sustain', ativoId: id }))).toBe(
      'Localização já foi sustentado nesta rodada.',
    );
    ok(m.mesa.aplicar(m.ana, { type: 'combat.nextTurn' }));
    ok(m.mesa.aplicar(m.ana, { type: 'combat.nextTurn' }));
    ok(m.mesa.aplicar(m.ana, { type: 'combat.nextTurn' }));
    // Rodada 2, vez do Zumbi.
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'ritual.sustain', ativoId: id }))).toBe(
      'Não é o seu turno. Espere a sua vez no combate.',
    );
    expect(motivo(m.mesa.aplicar(m.caio, { type: 'ritual.sustain', ativoId: id }))).toBe(
      'Quem sustenta é quem joga com Davi.',
    );
    // O mestre não é barrado pela vez.
    const s = ok(m.mesa.aplicar(m.ana, { type: 'ritual.sustain', ativoId: id }));
    expect(ativos(s)[0]?.sustentadoNaRodada).toBe(2);
    const virou = ok(m.mesa.aplicar(m.ana, { type: 'combat.nextTurn' }));
    expect(fins(virou.eventos)).toEqual([]);
    // Rodada 3, vez da Davi.
    ok(m.mesa.aplicar(m.bia, { type: 'ritual.sustain', ativoId: id }));
  });

  it('"máx. 3 rodadas": acaba sozinho no fim da 3ª, mesmo sustentado', () => {
    const m = montar();
    const r = ok(m.mesa.aplicar(m.bia, { type: 'ritual.cast', ritualId: 'velocidade-mortal' }));
    const id = ativos(r)[0]?.id ?? '';
    expect(ativos(r)[0]).toMatchObject({ maxRodadas: 3, desdeRodada: 1 });
    m.proximaRodada();
    ok(m.mesa.aplicar(m.bia, { type: 'ritual.sustain', ativoId: id }));
    m.proximaRodada();
    ok(m.mesa.aplicar(m.bia, { type: 'ritual.sustain', ativoId: id }));
    const virou = m.proximaRodada();
    expect(fins(virou.eventos)).toEqual([['Velocidade mortal', 'duracao']]);
  });

  it('dano em quem sustenta pede Disciplina DT 7 + metade; falhou, o ritual acaba', () => {
    const m = montar();
    ok(m.mesa.aplicar(m.bia, { type: 'ritual.cast', ritualId: 'localizacao' }));
    const ferido = ok(
      m.mesa.aplicar(m.ana, {
        type: 'combat.applyDamage',
        participanteId: 'p_davi',
        tipo: 'pv',
        valor: 7,
      }),
    );
    const pedido = ferido.depois.combate?.sustentacao?.[0];
    expect(pedido).toMatchObject({ participanteId: 'p_davi', nome: 'Davi', dano: 7, dt: 10 });
    const pedidoId = pedido?.id ?? '';
    expect(
      motivo(m.mesa.aplicar(m.caio, { type: 'ritual.concentrate', pedidoId, passou: true })),
    ).toBe('Quem rola é quem joga com Davi.');
    expect(
      motivo(m.mesa.aplicar(m.bia, { type: 'ritual.concentrate', pedidoId, passou: true })),
    ).toBe('Role a Disciplina de Davi antes de mandar.');
    // A jogadora rola: 1 e 2, não chega a 10.
    const dados = dadosDoTeste(
      prepararTeste(m.fichaDaDavi(), { periciaId: 'disciplina', dt: 10 }).teste,
    ).map((_, i) => (i === 0 ? 2 : 1));
    const r = ok(
      m.mesa.aplicar(m.bia, { type: 'ritual.concentrate', pedidoId, dados: app(...dados) }),
    );
    expect(r.eventos.find((e) => e.type === 'test.resolved')).toMatchObject({
      registro: { periciaId: 'disciplina' },
    });
    expect(fins(r.eventos)).toEqual([['Localização', 'dano']]);
    expect(r.depois.combate?.rituaisAtivos).toBeUndefined();
    expect(r.depois.combate?.sustentacao).toBeUndefined();
  });

  it('passou na Disciplina (o mestre marca), continua; dano em quem não sustenta não pede nada', () => {
    const m = montar();
    const dano = (participanteId: string) =>
      ok(
        m.mesa.aplicar(m.ana, {
          type: 'combat.applyDamage',
          participanteId,
          tipo: 'pv',
          valor: 2,
        }),
      );
    expect(dano('p_davi').depois.combate?.sustentacao).toBeUndefined();
    ok(m.mesa.aplicar(m.bia, { type: 'ritual.cast', ritualId: 'terceiro-olho' }));
    // Ritual de cena não se sustenta: dano não pede a Disciplina.
    expect(dano('p_davi').depois.combate?.sustentacao).toBeUndefined();
    m.proximaRodada();
    ok(m.mesa.aplicar(m.bia, { type: 'ritual.cast', ritualId: 'localizacao' }));
    expect(dano('p_zumbi').depois.combate?.sustentacao).toBeUndefined();
    const pedidoId = dano('p_davi').depois.combate?.sustentacao?.[0]?.id ?? '';
    const r = ok(m.mesa.aplicar(m.ana, { type: 'ritual.concentrate', pedidoId, passou: true }));
    expect(fins(r.eventos)).toEqual([]);
    expect(ativos(r)).toHaveLength(2);
  });

  it('encerrar: quem conjurou ou o mestre, não outro jogador', () => {
    const m = montar();
    const r = ok(m.mesa.aplicar(m.bia, { type: 'ritual.cast', ritualId: 'terceiro-olho' }));
    const id = ativos(r)[0]?.id ?? '';
    expect(motivo(m.mesa.aplicar(m.caio, { type: 'ritual.end', ativoId: id }))).toBe(
      'Quem encerra é quem conjurou Terceiro olho, ou o mestre.',
    );
    const fim = ok(m.mesa.aplicar(m.bia, { type: 'ritual.end', ativoId: id }));
    expect(fins(fim.eventos)).toEqual([['Terceiro olho', 'encerrado']]);
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'ritual.end', ativoId: id }))).toBe(
      'Esse ritual não está mais ativo.',
    );
  });
});

describe('Dissipar ritual (Cap. 6)', () => {
  /** Contenção fantasmagórica com 2 em cada dado; na rodada 2, a vez é da Davi de novo. */
  function comContencao() {
    const m = montar();
    const ficha = m.fichaDaDavi();
    const n = dadosDoTeste(
      prepararTeste(ficha, { periciaId: 'ocultismo', atributo: 'emocao', dt: null }).teste,
    ).length;
    const r = ok(
      m.mesa.aplicar(m.bia, {
        type: 'ritual.cast',
        ritualId: 'contencao-fantasmagorica',
        dados: app(...Array<number>(n).fill(2)),
      }),
    );
    const ativo = ativos(r)[0];
    expect(ativo).toMatchObject({ ritualNome: 'Contenção fantasmagórica', total: 2 * n });
    m.proximaRodada();
    return { ...m, n, id: ativo?.id ?? '' };
  }
  const dissipar = (ids: string[], valores: number[], extra = {}) => ({
    type: 'ritual.cast' as const,
    ritualId: 'dissipar-ritual',
    dissipar: ids,
    dados: app(...valores),
    // Dissipar é de Medo: depois, a Disciplina DT 10 (5 + 6 passa).
    disciplina: app(5, 6),
    ...extra,
  });

  it('o maior total encerra; o empate fica com quem conjurou', () => {
    const m = comContencao();
    const empate = ok(m.mesa.aplicar(m.bia, dissipar([m.id], Array<number>(m.n).fill(2))));
    expect(empate.eventos.find((e) => e.type === 'ritual.performed')).toMatchObject({
      dissipar: [{ ritualNome: 'Contenção fantasmagórica', dissipado: false }],
    });
    expect(ativos(empate)).toHaveLength(1);
    ok(m.mesa.aplicar(m.bia, { type: 'ritual.sustain', ativoId: m.id }));
    m.proximaRodada();
    const venceu = ok(m.mesa.aplicar(m.bia, dissipar([m.id], Array<number>(m.n).fill(3))));
    expect(venceu.eventos.find((e) => e.type === 'ritual.performed')).toMatchObject({
      dissipar: [{ ritualNome: 'Contenção fantasmagórica', dissipado: true }],
    });
    expect(fins(venceu.eventos)).toEqual([['Contenção fantasmagórica', 'dissipado']]);
  });

  it('sem total (ritual sem teste), DT 10; ampliado, vários de uma vez; normal, um só', () => {
    const m = montar();
    const a = ok(m.mesa.aplicar(m.bia, { type: 'ritual.cast', ritualId: 'terceiro-olho' }));
    m.proximaRodada();
    const b = ok(m.mesa.aplicar(m.bia, { type: 'ritual.cast', ritualId: 'localizacao' }));
    m.proximaRodada();
    const ids = [ativos(a)[0]?.id ?? '', ativos(b)[1]?.id ?? ''];
    expect(motivo(m.mesa.aplicar(m.bia, dissipar(ids, [6, 4])))).toBe(
      'Dissipar encerra um ritual; ampliado, todos os da área.',
    );
    expect(
      motivo(
        m.mesa.aplicar(m.bia, { ...dissipar(ids, [5, 5], { ampliado: true }), dados: undefined }),
      ),
    ).toBe('Role o teste do ritual (Emoção + Ocultismo) antes de conjurar.');
    const r = ok(m.mesa.aplicar(m.bia, dissipar(ids, [6, 4], { ampliado: true })));
    expect(fins(r.eventos)).toEqual([
      ['Terceiro olho', 'dissipado'],
      ['Localização', 'dissipado'],
    ]);
  });

  it('recusa: outro ritual com alvos de Dissipar, ou ritual que já acabou', () => {
    const m = montar();
    expect(
      motivo(
        m.mesa.aplicar(m.bia, {
          type: 'ritual.cast',
          ritualId: 'terceiro-olho',
          dissipar: ['rat_x'],
        }),
      ),
    ).toBe('Terceiro olho não encerra rituais.');
    expect(motivo(m.mesa.aplicar(m.bia, dissipar(['rat_x'], [6, 4])))).toBe(
      'Esse ritual não está mais ativo.',
    );
    expect(m.fichaDaDavi().pd).toBe(30);
  });
});
