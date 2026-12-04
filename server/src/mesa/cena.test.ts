// Recapitular e Compartilhar (RF-34, livro v1.1 p. 25): uma vez por cena com sucesso, DT 10, o
// teste rola pelo servidor e o jogador não recebe a recapitulação dos outros.
import { afterEach, describe, expect, it } from 'vitest';
import { fichaDoDavi, ID_OP2, type EventoDaMesa, type Rng } from '@membrana/shared';
import { characters, memberships } from '../db/schema.ts';
import { bancoDeTeste, casoDeTeste, mapaDeTeste } from '../teste/apoio.ts';
import type { ResultadoDoComando } from './Mesa.ts';
import { projetarEventos } from './projecao.ts';
import { Mesas } from './mesas.ts';
import { and, eq } from 'drizzle-orm';

const bancos: { close: () => void }[] = [];
afterEach(() => {
  for (const banco of bancos.splice(0)) banco.close();
});

/** Dados no máximo (sempre passa da DT 10) ou no mínimo (sempre falha). */
const ALTO: Rng = () => 0.999;
const BAIXO: Rng = () => 0;

/** O caso com a Davi (Bia) e a Edna (Caio), e o sorteio escolhido. */
function montar(sorteio: Rng) {
  const { db, sqlite } = bancoDeTeste();
  const pessoas = casoDeTeste({ db });
  mapaDeTeste({ db }, pessoas.caso, { ativo: true });
  const { id: edna } = db
    .insert(characters)
    .values({
      ownerId: pessoas.caio.id,
      campaignId: pessoas.caso,
      systemId: ID_OP2,
      ficha: { ...fichaDoDavi(), nome: 'Edna Moraes' },
    })
    .returning({ id: characters.id })
    .get();
  db.update(memberships)
    .set({ characterId: edna })
    .where(and(eq(memberships.campaignId, pessoas.caso), eq(memberships.userId, pessoas.caio.id)))
    .run();
  const mesas = new Mesas(db, { sorteio });
  bancos.push({
    close: () => {
      mesas.salvarTudo();
      sqlite.close();
    },
  });
  return { db, mesas, mesa: mesas.obter(pessoas.caso), edna, ...pessoas };
}

function eventos(r: ResultadoDoComando): EventoDaMesa[] {
  if (!r.ok) throw new Error(`recusado: ${r.motivo}`);
  return r.eventos;
}

function motivo(r: ResultadoDoComando): string {
  if (r.ok) throw new Error('era para recusar');
  return r.motivo;
}

const RESUMO =
  'O sinal toca às 3h33 e a rádio estava fechada. Alguém de dentro liga o transmissor.';

describe('Recapitular', () => {
  it('o pedido espera o mestre; coerente, rola Intuição DT 10 e fecha a ação na cena', () => {
    const m = montar(ALTO);
    eventos(m.mesa.aplicar(m.bia, { type: 'scene.recap', texto: RESUMO }));
    const pedido = m.mesa.estado.cena?.pedidos[0];
    expect(pedido).toMatchObject({ personagemId: m.davi, autorId: m.bia.id, texto: RESUMO });

    const julgado = eventos(
      m.mesa.aplicar(m.ana, {
        type: 'scene.judgeRecap',
        pedidoId: pedido?.id ?? '',
        coerente: true,
      }),
    );
    const teste = julgado.find((e) => e.type === 'test.resolved');
    expect(teste?.type === 'test.resolved' && teste.registro).toMatchObject({
      periciaId: 'intuicao',
      personagemId: m.davi,
      resultado: { dt: 10 },
    });
    expect(m.mesa.estado.cena?.acertos.recapitular?.personagemId).toBe(m.davi);

    // Depois que alguém acerta, ninguém usa de novo na cena.
    expect(motivo(m.mesa.aplicar(m.caio, { type: 'scene.recap', texto: RESUMO }))).toMatch(
      /já deu certo nesta cena/,
    );
  });

  it('incoerente: o pedido sai sem teste e o jogador recebe o aviso só para ele', () => {
    const m = montar(ALTO);
    eventos(m.mesa.aplicar(m.bia, { type: 'scene.recap', texto: RESUMO }));
    const pedidoId = m.mesa.estado.cena?.pedidos[0]?.id ?? '';
    const r = eventos(
      m.mesa.aplicar(m.ana, { type: 'scene.judgeRecap', pedidoId, coerente: false }),
    );
    expect(r.some((e) => e.type === 'test.resolved')).toBe(false);
    const aviso = r.find((e) => e.type === 'chat.message');
    expect(aviso?.type === 'chat.message' && aviso.para).toBe(m.bia.id);
    expect(m.mesa.estado.cena?.pedidos).toEqual([]);
    expect(m.mesa.estado.cena?.acertos.recapitular).toBeNull();
  });

  it('falhou: a ação continua aberta para tentar de novo', () => {
    const m = montar(BAIXO);
    eventos(m.mesa.aplicar(m.bia, { type: 'scene.recap', texto: RESUMO }));
    const pedidoId = m.mesa.estado.cena?.pedidos[0]?.id ?? '';
    eventos(m.mesa.aplicar(m.ana, { type: 'scene.judgeRecap', pedidoId, coerente: true }));
    expect(m.mesa.estado.cena?.acertos.recapitular).toBeNull();
    eventos(m.mesa.aplicar(m.bia, { type: 'scene.recap', texto: RESUMO }));
  });

  it('só o mestre julga; um pedido por personagem; o jogador não vê o pedido dos outros', () => {
    const m = montar(ALTO);
    const antes = structuredClone(m.mesa.estado);
    const r = eventos(m.mesa.aplicar(m.bia, { type: 'scene.recap', texto: RESUMO }));
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'scene.recap', texto: RESUMO }))).toMatch(
      /esperando o mestre/,
    );
    const pedidoId = m.mesa.estado.cena?.pedidos[0]?.id ?? '';
    expect(
      motivo(m.mesa.aplicar(m.bia, { type: 'scene.judgeRecap', pedidoId, coerente: true })),
    ).toMatch(/Só o mestre/);

    const comSeq = r.map((e, i) => ({ ...e, seq: i + 1 }));
    const paraCaio = projetarEventos(
      { id: m.caio.id, papel: 'jogador', personagemId: m.edna },
      comSeq,
      antes,
      m.mesa.estado,
    );
    const cenaDoCaio = paraCaio.find((e) => e.type === 'scene.changed');
    expect(cenaDoCaio?.type === 'scene.changed' && cenaDoCaio.cena.pedidos).toEqual([]);
    expect(JSON.stringify(paraCaio)).not.toContain('3h33');
    const paraBia = projetarEventos(
      { id: m.bia.id, papel: 'jogador', personagemId: m.davi },
      comSeq,
      antes,
      m.mesa.estado,
    );
    const cenaDaBia = paraBia.find((e) => e.type === 'scene.changed');
    expect(cenaDaBia?.type === 'scene.changed' && cenaDaBia.cena.pedidos).toHaveLength(1);
  });
});

describe('Compartilhar', () => {
  it('o aliado rola a melhor entre Pesquisa e Intuição, DT 10, e a ação fecha na cena', () => {
    const m = montar(ALTO);
    const r = eventos(
      m.mesa.aplicar(m.bia, {
        type: 'scene.share',
        aliadoId: m.edna,
        texto: 'A lama no sapato do zelador é do pântano.',
      }),
    );
    const teste = r.find((e) => e.type === 'test.resolved');
    expect(teste?.type === 'test.resolved' && teste.registro).toMatchObject({
      periciaId: 'pesquisa',
      personagemId: m.edna,
      resultado: { dt: 10 },
    });
    expect(m.mesa.estado.cena?.acertos.compartilhar?.personagemId).toBe(m.edna);
    expect(
      motivo(m.mesa.aplicar(m.caio, { type: 'scene.share', aliadoId: m.davi, texto: 'Outra.' })),
    ).toMatch(/já deu certo nesta cena/);
  });

  it('no combate, quem explica gasta a ação; o aliado não gasta a dele', () => {
    const m = montar(ALTO);
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'combat.start',
        participantes: [
          {
            id: 'p_bia',
            tipo: 'jogador',
            nome: 'Davi',
            tokenId: null,
            donoId: m.bia.id,
            personagemId: m.davi,
            iniciativa: 12,
          },
          {
            id: 'p_caio',
            tipo: 'jogador',
            nome: 'Edna',
            tokenId: null,
            donoId: m.caio.id,
            personagemId: m.edna,
            iniciativa: 8,
          },
        ],
      }),
    );
    // A Edna rola fora da vez dela: o aliado não precisa do turno nem gasta a ação.
    const r = eventos(
      m.mesa.aplicar(m.bia, { type: 'scene.share', aliadoId: m.edna, texto: 'Ouça.' }),
    );
    const teste = r.find((e) => e.type === 'test.resolved');
    expect(teste?.type === 'test.resolved' && teste.registro.personagemId).toBe(m.edna);
    const combate = m.mesa.estado.combate;
    expect(combate?.participantes[combate.turnoIndex]?.id).toBe('p_bia');
    expect(combate?.turno?.acaoImportante).toBe(true);

    // Com a ação gasta, quem explicou não compartilha de novo no mesmo turno.
    eventos(m.mesa.aplicar(m.ana, { type: 'scene.reset' }));
    expect(
      motivo(m.mesa.aplicar(m.bia, { type: 'scene.share', aliadoId: m.edna, texto: 'De novo.' })),
    ).toMatch(/ação importante/);
  });

  it('não dá para compartilhar consigo mesmo nem com quem não é do grupo', () => {
    const m = montar(ALTO);
    expect(
      motivo(m.mesa.aplicar(m.bia, { type: 'scene.share', aliadoId: m.davi, texto: 'Eu.' })),
    ).toMatch(/outro personagem/);
    expect(
      motivo(m.mesa.aplicar(m.bia, { type: 'scene.share', aliadoId: 'chr_x', texto: 'Ei.' })),
    ).toMatch(/não está no grupo/);
  });
});

describe('cena salva', () => {
  it('o acerto e os pedidos sobrevivem a reiniciar o servidor', () => {
    const m = montar(ALTO);
    eventos(m.mesa.aplicar(m.bia, { type: 'scene.share', aliadoId: m.edna, texto: 'Ouça.' }));
    eventos(m.mesa.aplicar(m.caio, { type: 'scene.recap', texto: RESUMO }));
    m.mesas.salvarTudo();
    const cena = new Mesas(m.db).obter(m.caso).estado.cena;
    expect(cena?.acertos.compartilhar?.personagemId).toBe(m.edna);
    expect(cena?.pedidos.map((p) => p.personagemId)).toEqual([m.edna]);
  });
});

describe('cena nova', () => {
  it('o "Nova cena" do mestre e a troca de mapa reabrem as duas ações', () => {
    const m = montar(ALTO);
    eventos(m.mesa.aplicar(m.bia, { type: 'scene.share', aliadoId: m.edna, texto: 'Ouça.' }));
    expect(m.mesa.estado.cena?.acertos.compartilhar).not.toBeNull();
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'scene.reset' }))).toMatch(/Só o mestre/);
    eventos(m.mesa.aplicar(m.ana, { type: 'scene.reset' }));
    expect(m.mesa.estado.cena?.acertos.compartilhar).toBeNull();

    eventos(m.mesa.aplicar(m.bia, { type: 'scene.share', aliadoId: m.edna, texto: 'Ouça.' }));
    const outro = mapaDeTeste({ db: m.db }, m.caso, { nome: 'Porão' });
    const troca = eventos(m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: outro.id }));
    expect(troca.some((e) => e.type === 'scene.changed')).toBe(true);
    expect(m.mesa.estado.cena?.acertos.compartilhar).toBeNull();
  });
});
