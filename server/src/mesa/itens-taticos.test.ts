// Ações de itens táticos no palco (#241 — Task 1): Spray de pimenta e Taser.
import { afterEach, describe, expect, it } from 'vitest';
import {
  fichaDoDavi,
  GRADE_PADRAO,
  ITENS_PRONTOS,
  type EventoDaMesa,
  type FichaDeAmeaca,
  type ParticipanteDoCombate,
  type Rng,
} from '@membrana/shared';
import { eq } from 'drizzle-orm';
import { characters } from '../db/schema.ts';
import { bancoDeTeste, casoDeTeste, mapaDeTeste } from '../teste/apoio.ts';
import type { ResultadoDoComando } from './Mesa.ts';
import { Mesas } from './mesas.ts';

const bancos: { close: () => void }[] = [];
afterEach(() => {
  for (const banco of bancos.splice(0)) banco.close();
});

function pronto(nome: string, id: string, extra: Record<string, unknown> = {}) {
  const item = ITENS_PRONTOS.find((i) => i.nome === nome);
  if (!item) throw new Error(`item desconhecido: ${nome}`);
  return { id, ...structuredClone(item), ...extra };
}

const ZUMBI: FichaDeAmeaca = {
  fisico: 'd6',
  mente: 'd4',
  emocao: 'd4',
  acrobacia: 'd4',
  luta: 'd6',
  pontaria: 'd4',
  pvMax: 12,
  rd: 1,
};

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

function montar(sorteio?: Rng, itensExtras: Record<string, unknown>[] = []) {
  const { db, sqlite } = bancoDeTeste();
  const pessoas = casoDeTeste({ db });
  mapaDeTeste({ db }, pessoas.caso, { ativo: true });
  const ficha = {
    ...fichaDoDavi(),
    itens: [
      pronto('Spray de pimenta', 'spray'),
      pronto('Taser', 'taser', { equipado: true }),
      pronto('Granada de fragmentação', 'frag'),
      pronto('Granada de fumaça', 'fumaca'),
      pronto('Lanterna', 'lanterna', { equipado: true }),
      pronto('Isqueiro', 'isqueiro', { equipado: true }),
      ...itensExtras,
    ],
  };
  db.update(characters).set({ ficha }).where(eq(characters.id, pessoas.davi)).run();

  const mesas = new Mesas(db, sorteio ? { sorteio } : {});
  let aberto = true;
  bancos.push({
    close: () => {
      if (!aberto) return;
      aberto = false;
      mesas.salvarTudo();
      sqlite.close();
    },
  });
  const mesa = mesas.obter(pessoas.caso);

  const ok = (r: ResultadoDoComando) => {
    if (!r.ok) throw new Error(`recusado: ${r.motivo}`);
    return r.eventos;
  };
  const motivo = (r: ResultadoDoComando) => {
    if (r.ok) throw new Error('era para recusar');
    return r.motivo;
  };

  const evDavi = ok(
    mesa.aplicar(pessoas.ana, {
      type: 'token.create',
      nome: 'Davi',
      x: 100,
      y: 100,
      personagemId: pessoas.davi,
    }),
  );
  const tokDavi = (evDavi[0] as { token: { id: string } }).token.id;
  const evZumbi = ok(
    mesa.aplicar(pessoas.ana, {
      type: 'token.create',
      nome: 'Zumbi',
      x: 100 + GRADE_PADRAO.celula,
      y: 100,
    }),
  );
  const tokZumbi = (evZumbi[0] as { token: { id: string } }).token.id;

  const participantes: ParticipanteDoCombate[] = [
    {
      id: 'p_davi',
      tipo: 'jogador',
      nome: 'Davi',
      tokenId: tokDavi,
      donoId: pessoas.bia.id,
      personagemId: pessoas.davi,
      iniciativa: 14,
      oculto: false,
      incapacitado: false,
      condicoes: [],
    },
    {
      id: 'p_zumbi',
      tipo: 'npc',
      nome: 'Zumbi',
      tokenId: tokZumbi,
      donoId: null,
      personagemId: null,
      iniciativa: 8,
      oculto: false,
      incapacitado: false,
      condicoes: [],
      pv: 12,
      pvMax: 12,
      protecao: 1,
      ficha: ZUMBI,
    },
  ];
  ok(mesa.aplicar(pessoas.ana, { type: 'combat.start', participantes, modo: 'assistido' }));

  return { db, mesas, mesa, tokDavi, tokZumbi, ok, motivo, ...pessoas };
}

describe('itens táticos de alvo único (#241)', () => {
  it('Spray de pimenta recusa alvo fora de alcance, rola d4 na falha e expira Cego nas rodadas certas', () => {
    // Primeiro rola d4 = 3 (0.6 -> floor(0.6*4)+1 = 3).
    const sorteio = fila(0.6);
    const { mesa, tokZumbi, ana, bia, davi, db, ok, motivo } = montar(sorteio);

    // Move zumbi para longe (6 quadrados) -> recusa corpo a corpo sem gastar carga nem ação.
    ok(
      mesa.aplicar(ana, {
        type: 'token.move',
        tokenId: tokZumbi,
        x: 100 + 6 * GRADE_PADRAO.celula,
        y: 100,
      }),
    );
    expect(
      motivo(
        mesa.aplicar(bia, {
          type: 'item.use',
          itemId: 'spray',
          acaoIndex: 0,
          alvoParticipanteId: 'p_zumbi',
        }),
      ),
    ).toMatch(/fora do alcance/);
    expect(mesa.estado.combate?.turno?.acaoImportante).toBe(false);

    // Aproxima o zumbi (adjacente) e borrifa o Spray de pimenta.
    ok(
      mesa.aplicar(ana, {
        type: 'token.move',
        tokenId: tokZumbi,
        x: 100 + GRADE_PADRAO.celula,
        y: 100,
      }),
    );
    const evsUso: EventoDaMesa[] = ok(
      mesa.aplicar(bia, {
        type: 'item.use',
        itemId: 'spray',
        acaoIndex: 0,
        alvoParticipanteId: 'p_zumbi',
      }),
    );
    expect(evsUso.some((e) => e.type === 'item.used')).toBe(true);
    expect(mesa.estado.combate?.area).toMatchObject({
      nome: 'Spray de pimenta · Borrifar',
      periciaId: 'vigor',
      dt: 10,
      condicaoNaFalha: 'cego',
      duracaoCondicao: 'd4 rodadas',
    });
    expect(mesa.estado.combate?.turno?.acaoImportante).toBe(true);

    // Carga foi consumida na ficha.
    const linha = db.select().from(characters).where(eq(characters.id, davi)).get();
    const spray = (
      linha?.ficha as { itens: { id: string; cargas?: { atual: number } }[] }
    ).itens.find((i) => i.id === 'spray');
    expect(spray?.cargas?.atual).toBe(0);

    // Zumbi falha no Vigor ([2, 3] = 5 < 10) -> rola 3 rodadas de Cego (rodada 1..3).
    const areaId = mesa.estado.combate?.area?.id ?? '';
    const evResist = ok(
      mesa.aplicar(ana, {
        type: 'combat.areaResist',
        areaId,
        participanteId: 'p_zumbi',
        dados: { origem: 'app', valores: [2, 3] },
      }),
    );
    expect(
      evResist.some((e) => e.type === 'dice.rolled' && e.expressao === 'd4' && e.total === 3),
    ).toBe(true);
    expect(mesa.estado.combate?.area?.alvos[0]?.rodadasCondicao).toBe(3);

    const zumbi = mesa.estado.combate?.participantes.find((p) => p.id === 'p_zumbi');
    expect(zumbi?.condicoes).toContain('cego');
    expect(zumbi?.duracoes?.cego).toEqual({ tipo: 'rodadas', ateRodada: 3 });

    ok(mesa.aplicar(ana, { type: 'combat.areaClose', areaId }));

    // Avança rodadas 1 -> 2 -> 3 -> 4: no fim da rodada 3, Cego vence automaticamente.
    for (let r = 0; r < 6; r += 1) {
      ok(mesa.aplicar(ana, { type: 'combat.nextTurn' }));
    }
    expect(mesa.estado.combate?.rodada).toBe(4);
    const zumbiDepois = mesa.estado.combate?.participantes.find((p) => p.id === 'p_zumbi');
    expect(zumbiDepois?.condicoes).not.toContain('cego');
  });

  it('Taser ataca sem dano, gasta carga e aplica Paralisado + Caído na falha (ou Inconsciente na falha crítica)', () => {
    const { mesa, ana, bia, davi, db, ok } = montar();
    const armas = mesa.estado.combate?.participantes.find((p) => p.id === 'p_davi')?.armas ?? [];
    const indiceTaser = armas.findIndex((a) => a.taser === true);
    expect(indiceTaser).toBeGreaterThan(0);

    // Davi acerta o zumbi com o Taser ([5, 4] = 9) e o zumbi escolhe não reagir.
    ok(
      mesa.aplicar(bia, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_davi',
        alvoId: 'p_zumbi',
        arma: indiceTaser,
        dados: { origem: 'app', valores: [5, 4] },
      }),
    );
    ok(
      mesa.aplicar(ana, {
        type: 'combat.attackReact',
        ataqueId: mesa.estado.combate?.ataque?.id ?? '',
        reacao: 'nenhuma',
      }),
    );

    const ultimo = mesa.estado.combate?.ultimoAtaque;
    expect(ultimo).toMatchObject({
      acertou: true,
      dano: 0,
      estado: 'sem-dano',
      taser: {},
    });
    expect(mesa.estado.combate?.participantes.find((p) => p.id === 'p_zumbi')?.pv).toBe(12);

    const linha = db.select().from(characters).where(eq(characters.id, davi)).get();
    const taser = (
      linha?.ficha as { itens: { id: string; cargas?: { atual: number } }[] }
    ).itens.find((i) => i.id === 'taser');
    expect(taser?.cargas?.atual).toBe(0);

    // Falha normal no Vigor ([2, 3] = 5 < 10) -> Paralisado (proxima-acao) e Caído.
    ok(
      mesa.aplicar(ana, {
        type: 'combat.taserResist',
        ataqueId: ultimo?.ataqueId ?? '',
        dados: { origem: 'app', valores: [2, 3] },
      }),
    );
    const zumbiApos = mesa.estado.combate?.participantes.find((p) => p.id === 'p_zumbi');
    expect(zumbiApos?.condicoes).toEqual(expect.arrayContaining(['paralisado', 'caido']));
    expect(zumbiApos?.duracoes?.paralisado).toEqual({ tipo: 'proxima-acao' });
    expect(mesa.estado.combate?.ultimoAtaque?.taser?.resistencia).toEqual({
      passou: false,
      total: 5,
    });

    // Recarrega na nova cena e valida falha crítica -> Caído + Inconsciente.
    ok(mesa.aplicar(ana, { type: 'scene.reset' }));
    const linhaRecarregada = db.select().from(characters).where(eq(characters.id, davi)).get();
    const taserRecarregado = (
      linhaRecarregada?.ficha as { itens: { id: string; cargas?: { atual: number } }[] }
    ).itens.find((i) => i.id === 'taser');
    expect(taserRecarregado?.cargas?.atual).toBe(1);

    // Passa o turno do Davi e o do Zumbi para voltar à vez do Davi e validar falha crítica.
    ok(mesa.aplicar(ana, { type: 'combat.nextTurn' }));
    ok(mesa.aplicar(ana, { type: 'combat.nextTurn' }));
    ok(
      mesa.aplicar(bia, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_davi',
        alvoId: 'p_zumbi',
        arma: indiceTaser,
        dados: { origem: 'app', valores: [5, 4] },
      }),
    );
    ok(
      mesa.aplicar(ana, {
        type: 'combat.attackReact',
        ataqueId: mesa.estado.combate?.ataque?.id ?? '',
        reacao: 'nenhuma',
      }),
    );
    ok(
      mesa.aplicar(ana, {
        type: 'combat.taserResist',
        ataqueId: mesa.estado.combate?.ultimoAtaque?.ataqueId ?? '',
        dados: { origem: 'app', valores: [1, 1] },
      }),
    );
    const zumbiDesmaiado = mesa.estado.combate?.participantes.find((p) => p.id === 'p_zumbi');
    expect(zumbiDesmaiado?.condicoes).toEqual(expect.arrayContaining(['caido', 'inconsciente']));
    expect(mesa.estado.combate?.ultimoAtaque?.taser?.resistencia).toEqual({
      passou: false,
      falhaCritica: true,
      total: 2,
    });
  });

  it('Granada de fragmentação valida alcance curto, cria molde de 3 quadrados e resolve 3d6 com Acrobacia DT 10', () => {
    // 3d6 com sorteio 0.5 -> cada dado = 4, total = 12.
    const sorteio = fila(0.5);
    const { mesa, tokZumbi, ana, bia, davi, db, ok, motivo } = montar(sorteio);

    // Move Zumbi para 4 quadrados do Davi (dentro de alcance curto = 6 q) e adiciona um Cultista fora do raio.
    const pontoExplosao = { x: 100 + 4 * GRADE_PADRAO.celula, y: 100 };
    ok(mesa.aplicar(ana, { type: 'token.move', tokenId: tokZumbi, ...pontoExplosao }));
    const evCult = ok(
      mesa.aplicar(ana, {
        type: 'token.create',
        nome: 'Cultista',
        x: 100 + 10 * GRADE_PADRAO.celula,
        y: 100,
      }),
    );
    const tokCult = (evCult[0] as { token: { id: string } }).token.id;
    ok(
      mesa.aplicar(ana, {
        type: 'combat.addParticipant',
        participante: {
          id: 'p_cult',
          tipo: 'npc',
          nome: 'Cultista',
          tokenId: tokCult,
          donoId: null,
          personagemId: null,
          iniciativa: 6,
          oculto: false,
          incapacitado: false,
          condicoes: [],
          pv: 10,
          pvMax: 10,
        },
      }),
    );

    // Arremesso além do alcance curto (8 quadrados) -> recusa sem gastar carga nem molde.
    expect(
      motivo(
        mesa.aplicar(bia, {
          type: 'item.use',
          itemId: 'frag',
          acaoIndex: 0,
          ponto: { x: 100 + 8 * GRADE_PADRAO.celula, y: 100 },
        }),
      ),
    ).toMatch(/fora do alcance/);
    expect(mesa.estado.moldes).toBeUndefined();

    // Arremessa no centro (4 q) -> pega só o Zumbi (dentro do raio 3 q) e poupa Davi (4 q) e Cultista (6 q).
    const evFrag = ok(
      mesa.aplicar(bia, {
        type: 'item.use',
        itemId: 'frag',
        acaoIndex: 0,
        ponto: pontoExplosao,
      }),
    );
    expect(evFrag.some((e) => e.type === 'template.changed')).toBe(true);
    expect(mesa.estado.moldes).toHaveLength(1);
    expect(mesa.estado.moldes?.[0]).toMatchObject({
      nome: 'Granada de fragmentação',
      molde: { forma: 'circulo', centro: pontoExplosao, raio: 3 },
    });

    const area = mesa.estado.combate?.area;
    expect(area).toMatchObject({
      nome: 'Granada de fragmentação · Lançar',
      periciaId: 'acrobacia',
      dt: 10,
      sucesso: 'metade',
      protecao: false,
      dano: { expressao: '3d6', total: 12 },
    });
    expect(area?.alvos.map((a) => a.participanteId)).toEqual(['p_zumbi']);

    // Carga da granada foi consumida.
    const linha = db.select().from(characters).where(eq(characters.id, davi)).get();
    const frag = (
      linha?.ficha as { itens: { id: string; cargas?: { atual: number } }[] }
    ).itens.find((i) => i.id === 'frag');
    expect(frag?.cargas?.atual).toBe(0);

    // Zumbi passa em Acrobacia DT 10 (Físico d6 = 6, Acrobacia d4 = 4 -> 10) -> metade de 12 = 6 de dano.
    ok(
      mesa.aplicar(ana, {
        type: 'combat.areaResist',
        areaId: area?.id ?? '',
        participanteId: 'p_zumbi',
        dados: { origem: 'app', valores: [6, 4] },
      }),
    );
    expect(mesa.estado.combate?.area?.alvos[0]?.dano).toBe(6);
  });

  it('Granada de fumaça cria zona temporária de 3 rodadas e expira automaticamente na rodada 4', () => {
    const { mesa, ana, bia, davi, db, ok, motivo } = montar();

    // Recusa fora do alcance curto.
    expect(
      motivo(
        mesa.aplicar(bia, {
          type: 'item.use',
          itemId: 'fumaca',
          acaoIndex: 0,
          ponto: { x: 100 + 8 * GRADE_PADRAO.celula, y: 100 },
        }),
      ),
    ).toMatch(/fora do alcance/);

    const centro = { x: 100 + 3 * GRADE_PADRAO.celula, y: 100 };
    const ev = ok(
      mesa.aplicar(bia, {
        type: 'item.use',
        itemId: 'fumaca',
        acaoIndex: 0,
        ponto: centro,
      }),
    );
    expect(ev.some((e) => e.type === 'template.changed')).toBe(true);
    expect(mesa.estado.moldes?.[0]).toMatchObject({
      nome: 'Granada de fumaça',
      tipo: 'fumaca',
      ateRodada: 3,
      molde: { forma: 'circulo', centro, raio: 3 },
    });
    expect(mesa.estado.combate?.area).toBeUndefined();

    const linha = db.select().from(characters).where(eq(characters.id, davi)).get();
    const fumaca = (
      linha?.ficha as { itens: { id: string; cargas?: { atual: number } }[] }
    ).itens.find((i) => i.id === 'fumaca');
    expect(fumaca?.cargas?.atual).toBe(0);

    // Rodadas 1, 2 e 3: fumaça permanece ativa.
    for (let t = 0; t < 4; t += 1) {
      ok(mesa.aplicar(ana, { type: 'combat.nextTurn' }));
    }
    expect(mesa.estado.combate?.rodada).toBe(3);
    expect(mesa.estado.moldes).toHaveLength(1);

    // Virada para a rodada 4: expira sozinha e emite template.changed.
    ok(mesa.aplicar(ana, { type: 'combat.nextTurn' }));
    const virada = ok(mesa.aplicar(ana, { type: 'combat.nextTurn' }));
    expect(mesa.estado.combate?.rodada).toBe(4);
    expect(virada.some((e) => e.type === 'combat.roundChanged')).toBe(true);
    expect(virada.some((e) => e.type === 'template.changed')).toBe(true);
    expect(mesa.estado.moldes).toEqual([]);
  });

  it('Lanterna e Isqueiro sincronizam halo de luz acesa no token e persistem ao recarregar', () => {
    const { db, mesas, mesa, tokDavi, bia, caso, ok } = montar();
    expect(mesa.estado.tokens.find((t) => t.id === tokDavi)?.luzQuadrados).toBeUndefined();

    // Acender o Isqueiro -> luz 2 quadrados no token.
    const evIsq = ok(mesa.aplicar(bia, { type: 'item.use', itemId: 'isqueiro', acaoIndex: 0 }));
    expect(evIsq.some((e) => e.type === 'token.changed')).toBe(true);
    expect(mesa.estado.tokens.find((t) => t.id === tokDavi)?.luzQuadrados).toBe(2);

    // Acender a Lanterna -> sobe para 6 quadrados e sobrevive ao reload do servidor.
    ok(mesa.aplicar(bia, { type: 'item.use', itemId: 'lanterna', acaoIndex: 0 }));
    expect(mesa.estado.tokens.find((t) => t.id === tokDavi)?.luzQuadrados).toBe(6);

    mesas.salvarTudo();
    const recarregada = new Mesas(db).obter(caso);
    expect(recarregada.estado.tokens.find((t) => t.id === tokDavi)?.luzQuadrados).toBe(6);

    // Apagar Lanterna (volta para 2 do Isqueiro) e apagar Isqueiro (limpa luzQuadrados).
    ok(recarregada.aplicar(bia, { type: 'item.use', itemId: 'lanterna', acaoIndex: 0 }));
    expect(recarregada.estado.tokens.find((t) => t.id === tokDavi)?.luzQuadrados).toBe(2);
    ok(recarregada.aplicar(bia, { type: 'item.use', itemId: 'isqueiro', acaoIndex: 0 }));
    expect(recarregada.estado.tokens.find((t) => t.id === tokDavi)?.luzQuadrados).toBeUndefined();
  });

  it('Lente da verdade gera maldição pendente ao usar e permite testar Disciplina DT 7 ou cobrar −1 PD', () => {
    // 0 -> tira 1 em cada dado -> total 2 < DT 7 na falha, depois 0.99 -> passa.
    const sorteio = fila(0);
    const { db, mesa, bia, davi, ok } = montar(sorteio, [
      pronto('Lente da verdade (Amaldiçoado · Conhecimento)', 'lente', {
        ligado: true,
        equipado: true,
      }),
    ]);
    const pdInicial = fichaDoDavi().pd;

    ok(mesa.aplicar(bia, { type: 'item.use', itemId: 'lente', acaoIndex: 0 }));
    const usoFalha = mesa.estado.usosDeItens?.at(-1);
    expect(usoFalha?.maldicao).toMatchObject({
      gatilho: 'ao-usar',
      periciaId: 'disciplina',
      dt: 7,
      danoPd: 1,
      estado: 'pendente',
    });

    // Testa e falha -> desconta 1 PD na hora.
    ok(
      mesa.aplicar(bia, {
        type: 'item.resolveCurse',
        usoId: usoFalha?.id ?? '',
        acao: 'testar',
      }),
    );
    expect(mesa.estado.usosDeItens?.at(-1)?.maldicao?.estado).toBe('aplicada');
    expect(
      (db.select().from(characters).where(eq(characters.id, davi)).get()?.ficha as { pd: number })
        .pd,
    ).toBe(pdInicial - 1);

    // Segundo uso com acerto -> resiste sem perder mais PD.
    sorteio.trocar(0.99);
    ok(mesa.aplicar(bia, { type: 'item.use', itemId: 'lente', acaoIndex: 0 }));
    const usoPassa = mesa.estado.usosDeItens?.at(-1);
    ok(
      mesa.aplicar(bia, {
        type: 'item.resolveCurse',
        usoId: usoPassa?.id ?? '',
        acao: 'testar',
      }),
    );
    expect(mesa.estado.usosDeItens?.at(-1)?.maldicao?.estado).toBe('resistiu');
    expect(
      (db.select().from(characters).where(eq(characters.id, davi)).get()?.ficha as { pd: number })
        .pd,
    ).toBe(pdInicial - 1);
  });

  it('Faca sedenta lembra de cobrar −1 PD no fim de combate/cena sem ferir ninguém, e não cobra se feriu', () => {
    const mSemFerir = montar(undefined, [
      pronto('Faca sedenta (Amaldiçoado · Sangue)', 'faca-sedenta', {
        ligado: true,
        equipado: true,
      }),
    ]);
    const pdInicial = fichaDoDavi().pd;

    // Combate termina sem a Faca sedenta ferir ninguém -> cria 1 lembrete pendente.
    mSemFerir.ok(mSemFerir.mesa.aplicar(mSemFerir.ana, { type: 'combat.end' }));
    const usoPendente = mSemFerir.mesa.estado.usosDeItens?.find(
      (u) => u.maldicao?.gatilho === 'fim-da-cena' && u.itemId === 'faca-sedenta',
    );
    expect(usoPendente?.maldicao).toMatchObject({
      gatilho: 'fim-da-cena',
      danoPd: 1,
      estado: 'pendente',
    });

    // Chamar scene.reset na sequência não duplica o lembrete.
    mSemFerir.ok(mSemFerir.mesa.aplicar(mSemFerir.ana, { type: 'scene.reset' }));
    expect(
      mSemFerir.mesa.estado.usosDeItens?.filter((u) => u.maldicao?.gatilho === 'fim-da-cena'),
    ).toHaveLength(1);

    // Botão rápido −1 PD resolve e desconta 1 PD da ficha.
    mSemFerir.ok(
      mSemFerir.mesa.aplicar(mSemFerir.bia, {
        type: 'item.resolveCurse',
        usoId: usoPendente?.id ?? '',
        acao: 'aplicar',
      }),
    );
    expect(mSemFerir.mesa.estado.usosDeItens?.at(-1)?.maldicao?.estado).toBe('aplicada');
    expect(
      (
        mSemFerir.db.select().from(characters).where(eq(characters.id, mSemFerir.davi)).get()
          ?.ficha as { pd: number }
      ).pd,
    ).toBe(pdInicial - 1);

    // Quando a Faca sedenta fere alguém na cena, combat.end e scene.reset não cobram maldição.
    const mFeriu = montar(undefined, [
      pronto('Faca sedenta (Amaldiçoado · Sangue)', 'faca-sedenta', {
        ligado: true,
        equipado: true,
      }),
    ]);
    const armas =
      mFeriu.mesa.estado.combate?.participantes.find((p) => p.id === 'p_davi')?.armas ?? [];
    const indiceFaca = armas.findIndex((a) => a.itemId === 'faca-sedenta');
    expect(indiceFaca).toBeGreaterThan(0);

    mFeriu.ok(
      mFeriu.mesa.aplicar(mFeriu.bia, {
        type: 'combat.attackDeclare',
        atacanteId: 'p_davi',
        alvoId: 'p_zumbi',
        arma: indiceFaca,
        dados: { origem: 'app', valores: [5, 4] },
      }),
    );
    mFeriu.ok(
      mFeriu.mesa.aplicar(mFeriu.ana, {
        type: 'combat.attackReact',
        ataqueId: mFeriu.mesa.estado.combate?.ataque?.id ?? '',
        reacao: 'nenhuma',
      }),
    );
    mFeriu.ok(
      mFeriu.mesa.aplicar(mFeriu.ana, {
        type: 'combat.attackApply',
        ataqueId: mFeriu.mesa.estado.combate?.ataque?.id ?? '',
      }),
    );
    mFeriu.ok(mFeriu.mesa.aplicar(mFeriu.ana, { type: 'combat.end' }));
    mFeriu.ok(mFeriu.mesa.aplicar(mFeriu.ana, { type: 'scene.reset' }));
    expect(mFeriu.mesa.estado.usosDeItens ?? []).toHaveLength(0);
  });
});
