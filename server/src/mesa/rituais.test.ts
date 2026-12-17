// Conjurar pela mesa (#236): paga o PD, gasta a ação importante no combate e vai para o registro.
import { afterEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import {
  dadosDoTeste,
  fichaDoDavi,
  migrarFicha,
  pedidoDoRitual,
  prepararTeste,
  type FichaDeAmeaca,
  type FichaOp2,
  type ParticipanteDoCombate,
  type Rng,
} from '@membrana/shared';
import { characters, sessionLog } from '../db/schema.ts';
import { bancoDeTeste, casoDeTeste, mapaDeTeste } from '../teste/apoio.ts';
import type { ResultadoDoComando } from './Mesa.ts';
import { Mesas } from './mesas.ts';
import { projetarEventos } from './projecao.ts';

const bancos: { close: () => void }[] = [];
afterEach(() => {
  for (const banco of bancos.splice(0)) banco.close();
});

/** A Davi (NEX 1, PD 11) conhece Compreensão paranormal (1º) e Localização (2º). */
function montar(mudar: Partial<FichaOp2> = {}) {
  const { db, sqlite } = bancoDeTeste();
  const pessoas = casoDeTeste({ db });
  mapaDeTeste({ db }, pessoas.caso, { ativo: true });
  const ficha = {
    ...fichaDoDavi(),
    nex: 1,
    rituais: ['compreensao-paranormal', 'localizacao'],
    ...mudar,
  };
  db.update(characters).set({ ficha }).where(eq(characters.id, pessoas.davi)).run();
  const mesas = new Mesas(db);
  bancos.push({
    close: () => {
      mesas.salvarTudo();
      sqlite.close();
    },
  });
  const fichaDaDavi = () =>
    migrarFicha(db.select().from(characters).where(eq(characters.id, pessoas.davi)).get()?.ficha);
  return { db, mesas, mesa: mesas.obter(pessoas.caso), fichaDaDavi, ...pessoas };
}

function ok(r: ResultadoDoComando) {
  if (!r.ok) throw new Error(`recusado: ${r.motivo}`);
  return r;
}

function motivo(r: ResultadoDoComando): string {
  if (r.ok) throw new Error('era para recusar');
  return r.motivo;
}

const conjurar = { type: 'ritual.cast', ritualId: 'compreensao-paranormal' };

describe('conjurar ritual', () => {
  it('fora do combate: paga o PD (+1 sem o kit), avisa todos e entra no registro', () => {
    const m = montar();
    const r = ok(m.mesa.aplicar(m.bia, conjurar));
    expect(r.eventos.map((e) => e.type)).toEqual(['character.changed', 'ritual.performed']);
    expect(r.eventos[1]).toMatchObject({
      personagemId: m.davi,
      personagemNome: 'Davi Rocha',
      ritualNome: 'Compreensão paranormal',
      custo: 2,
      semKit: true,
      ampliado: false,
      autorId: m.bia.id,
    });
    expect(m.fichaDaDavi().pd).toBe(9);
    // Rituais são vistos: o outro jogador recebe.
    const caio = { id: m.caio.id, papel: 'jogador' as const, personagemId: null };
    expect(projetarEventos(caio, r.eventos, r.antes, r.depois).map((e) => e.type)).toContain(
      'ritual.performed',
    );
    m.mesas.salvarTudo();
    expect(
      m.db
        .select()
        .from(sessionLog)
        .all()
        .map((l) => l.tipo),
    ).toEqual(['ritual.performed']);
  });

  it('com o kit de componentes custa o do círculo', () => {
    const m = montar({
      itens: [{ id: 'kit', nome: 'Kit de componentes ritualísticos', descricao: '', espacos: 1 }],
    });
    ok(m.mesa.aplicar(m.bia, conjurar));
    expect(m.fichaDaDavi().pd).toBe(10);
  });

  it('recusa: ritual que não conhece, NEX baixo, sem PD e personagem de outro jogador', () => {
    const m = montar({ pd: 1 });
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'ritual.cast', ritualId: 'luz' }))).toBe(
      'Davi Rocha não conhece esse ritual.',
    );
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'ritual.cast', ritualId: 'localizacao' }))).toBe(
      'Localização exige NEX 2.',
    );
    expect(motivo(m.mesa.aplicar(m.bia, { ...conjurar, ampliado: true }))).toBe(
      'A forma ampliada exige NEX 3.',
    );
    expect(motivo(m.mesa.aplicar(m.bia, conjurar))).toMatch(/^Sem PD suficiente/);
    expect(motivo(m.mesa.aplicar(m.caio, { ...conjurar, personagemId: m.davi }))).toBe(
      'Só quem joga com este personagem pode agir por ele.',
    );
    expect(m.fichaDaDavi().pd).toBe(1);
  });

  it('no combate: só na vez, gasta a ação importante e o PD sai como ajuste da vida', () => {
    const m = montar();
    ok(
      m.mesa.aplicar(m.ana, {
        type: 'combat.start',
        participantes: [
          {
            id: 'p_zumbi',
            tipo: 'npc',
            nome: 'Zumbi',
            tokenId: null,
            donoId: null,
            personagemId: null,
            iniciativa: 15,
            oculto: false,
            incapacitado: false,
            condicoes: [],
          },
          {
            id: 'p_davi',
            tipo: 'jogador',
            nome: 'Davi',
            tokenId: null,
            donoId: m.bia.id,
            personagemId: m.davi,
            iniciativa: 10,
            oculto: false,
            incapacitado: false,
            condicoes: [],
          },
        ],
      }),
    );
    expect(motivo(m.mesa.aplicar(m.bia, conjurar))).toBe(
      'Não é o seu turno. Espere a sua vez no combate.',
    );
    ok(m.mesa.aplicar(m.ana, { type: 'combat.nextTurn' }));
    const r = ok(m.mesa.aplicar(m.bia, conjurar));
    expect(r.depois.combate?.turno?.acaoImportante).toBe(true);
    expect(r.eventos.find((e) => e.type === 'combat.vitalsChanged')).toMatchObject({
      participanteId: 'p_davi',
      campo: 'pd',
      aplicado: -2,
      origem: 'Ritual: Compreensão paranormal',
    });
    expect(m.fichaDaDavi().pd).toBe(9);
    expect(motivo(m.mesa.aplicar(m.bia, conjurar))).toBe(
      'Você já usou a ação importante deste turno. Mova-se ou encerre o turno.',
    );
  });
});

/** O Zumbi da área: Vigor pela ficha de ameaça; começa ferido para a cura ter onde pegar. */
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

/** Davi (NEX 2) com os rituais de efeito, no combate com o Zumbi; todo dado sai no máximo. */
function montarCombate(mudar: Partial<FichaOp2> = {}) {
  const { db, sqlite } = bancoDeTeste();
  const pessoas = casoDeTeste({ db });
  mapaDeTeste({ db }, pessoas.caso, { ativo: true });
  const ficha = {
    ...fichaDoDavi(),
    nex: 2,
    rituais: ['eletrocussao', 'cicatrizacao', 'transfusao-vital', 'compreensao-paranormal'],
    ...mudar,
  };
  db.update(characters).set({ ficha }).where(eq(characters.id, pessoas.davi)).run();
  const sorteio: Rng = () => 0.999;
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
      pv: 5,
      pvMax: 12,
      pd: 0,
      pdMax: 0,
      protecao: 1,
      ficha: ZUMBI,
    },
  ];
  ok(mesa.aplicar(pessoas.ana, { type: 'combat.start', participantes }));
  const fichaDaDavi = () =>
    migrarFicha(db.select().from(characters).where(eq(characters.id, pessoas.davi)).get()?.ficha);
  // Os dados do teste do ritual (Emoção + Ocultismo) da Davi, na ordem do modal.
  const dados = dadosDoTeste(prepararTeste(fichaDaDavi(), pedidoDoRitual(fichaDaDavi(), {})).teste);
  return { mesa, fichaDaDavi, dados, ...pessoas };
}

const ELETROCUSSAO = { type: 'ritual.cast', ritualId: 'eletrocussao' } as const;
const app = (...valores: number[]) => ({ valores, origem: 'app' as const });
const doRitual = (r: ResultadoDoComando & { ok: true }) =>
  r.eventos.find((e) => e.type === 'ritual.performed');

describe('o teste do ritual e o efeito (Cap. 6)', () => {
  it('Eletrocussão: o total é a DT, o Zumbi resiste em Vigor, sem proteção, e falhando fica Exposto', () => {
    const m = montarCombate();
    expect(motivo(m.mesa.aplicar(m.bia, ELETROCUSSAO))).toBe(
      'Role o teste do ritual (Emoção + Ocultismo) antes de conjurar.',
    );
    // 2 em cada dado: total 4, sem crítico.
    const valores = m.dados.map(() => 2);
    const r = ok(
      m.mesa.aplicar(m.bia, {
        ...ELETROCUSSAO,
        dados: app(...valores),
        alvos: [{ participanteId: 'p_zumbi', fraco: true }],
      }),
    );
    expect(r.eventos.find((e) => e.type === 'test.resolved')).toMatchObject({
      registro: { periciaId: 'ocultismo' },
    });
    const total = valores.length * 2;
    expect(doRitual(r)).toMatchObject({
      teste: { total, dt: total, critico: false, falhaCritica: false },
      alvos: ['Zumbi'],
    });
    // A DT e o veredito são do mestre: o jogador recebe só o total.
    const caio = { id: m.caio.id, papel: 'jogador' as const, personagemId: null };
    expect(
      projetarEventos(caio, r.eventos, r.antes, r.depois).find(
        (e) => e.type === 'ritual.performed',
      ),
    ).toMatchObject({ teste: { total } });
    expect(
      projetarEventos(caio, r.eventos, r.antes, r.depois).find(
        (e) => e.type === 'ritual.performed',
      ),
    ).not.toHaveProperty('teste.dt');
    expect(r.depois.combate?.area).toMatchObject({
      nome: 'Ritual: Eletrocussão',
      periciaId: 'vigor',
      dt: total,
      sucesso: 'metade',
      protecao: false,
      dano: { expressao: '2d6', total: 12 },
      condicaoNaFalha: 'exposto',
      alvos: [{ participanteId: 'p_zumbi', fraco: true }],
    });
    // 1 PD do círculo +1 sem o kit.
    expect(m.fichaDaDavi().pd).toBe(fichaDoDavi().pd - 2);
    const areaId = r.depois.combate?.area?.id ?? '';
    const resistiu = ok(
      m.mesa.aplicar(m.ana, {
        type: 'combat.areaResist',
        areaId,
        participanteId: 'p_zumbi',
        passou: false,
      }),
    );
    const zumbi = resistiu.depois.combate?.participantes.find((p) => p.id === 'p_zumbi');
    expect(zumbi?.condicoes).toContain('exposto');
  });

  it('afinidade (Cap. 6): a do elemento custa 1 PD sem kit; a vencida pela Energia fica fraca na área', () => {
    const mesma = montarCombate({ nex: 3, afinidade: 'energia' });
    ok(
      mesma.mesa.aplicar(mesma.bia, {
        ...ELETROCUSSAO,
        dados: app(...mesma.dados.map(() => 2)),
        alvos: [{ participanteId: 'p_zumbi' }],
      }),
    );
    expect(mesma.fichaDaDavi().pd).toBe(fichaDoDavi().pd - 1);
    expect(mesma.mesa.estado.combate?.area?.alvos).toMatchObject([
      { participanteId: 'p_zumbi', fraco: false },
    ]);

    const vencida = montarCombate({ nex: 3, afinidade: 'morte' });
    const r = ok(
      vencida.mesa.aplicar(vencida.bia, {
        ...ELETROCUSSAO,
        dados: app(...vencida.dados.map(() => 2)),
        alvos: [{ participanteId: 'p_davi' }],
      }),
    );
    expect(r.depois.combate?.area?.alvos).toMatchObject([
      { participanteId: 'p_davi', fraco: true },
    ]);
    // 1 do círculo, +1 da Energia que vence a Morte, +1 sem o kit.
    expect(vencida.fichaDaDavi().pd).toBe(fichaDoDavi().pd - 3);
  });

  it('sucesso crítico: a DT sobe +3', () => {
    // Emoção d6 e Ocultismo d6: dois 6 são o crítico.
    const m = montarCombate({ pericias: { ...fichaDoDavi().pericias, ocultismo: 'd6' } });
    const valores = m.dados.map(() => 6);
    const r = ok(
      m.mesa.aplicar(m.bia, {
        ...ELETROCUSSAO,
        dados: app(...valores),
        alvos: [{ participanteId: 'p_zumbi' }],
      }),
    );
    const total = valores.reduce((a, b) => a + b, 0);
    expect(doRitual(r)).toMatchObject({ teste: { total, dt: total + 3, critico: true } });
    expect(r.depois.combate?.area?.dt).toBe(total + 3);
  });

  it('recusa alvos demais, alvo de fora e uma área já aberta, sem gastar nada', () => {
    const m = montarCombate();
    const dados = app(...m.dados.map(() => 2));
    expect(
      motivo(
        m.mesa.aplicar(m.bia, {
          ...ELETROCUSSAO,
          dados,
          alvos: [{ participanteId: 'p_zumbi' }, { participanteId: 'p_davi' }],
        }),
      ),
    ).toBe('Esse ritual afeta no máximo 1 alvo.');
    expect(
      motivo(m.mesa.aplicar(m.bia, { ...ELETROCUSSAO, dados, alvos: [{ participanteId: 'p_x' }] })),
    ).toBe('Esse alvo não está no combate.');
    ok(
      m.mesa.aplicar(m.ana, {
        type: 'combat.areaDeclare',
        nome: 'Fumaça',
        alvos: [{ participanteId: 'p_davi' }],
        periciaId: null,
        dt: 10,
        sucesso: 'nada',
        protecao: false,
      }),
    );
    expect(
      motivo(
        m.mesa.aplicar(m.bia, { ...ELETROCUSSAO, dados, alvos: [{ participanteId: 'p_zumbi' }] }),
      ),
    ).toBe('Já há uma área em andamento: encerre-a antes.');
    expect(m.fichaDaDavi().pd).toBe(fichaDoDavi().pd);
  });

  it('falha crítica: o PD já foi, o ritual não atinge, e o mestre escolhe o que sai errado', () => {
    const m = montarCombate();
    const uns = app(...m.dados.map(() => 1));
    const r = ok(
      m.mesa.aplicar(m.bia, {
        ...ELETROCUSSAO,
        dados: uns,
        alvos: [{ participanteId: 'p_zumbi' }],
      }),
    );
    expect(doRitual(r)).toMatchObject({ teste: { falhaCritica: true } });
    expect(r.depois.combate?.area ?? null).toBeNull();
    expect(r.depois.combate?.ritualErrado).toMatchObject({
      participanteId: 'p_davi',
      ritualNome: 'Eletrocussão',
      total: m.dados.length,
    });
    // O jogador não vê nem escolhe: é do mestre.
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'ritual.mishap', escolha: 'mental' }))).toMatch(
      /mestre/,
    );
    const pdAntes = m.fichaDaDavi().pd;
    const mental = ok(m.mesa.aplicar(m.ana, { type: 'ritual.mishap', escolha: 'mental' }));
    expect(mental.depois.combate?.ritualErrado).toBeNull();
    expect(mental.eventos.find((e) => e.type === 'ritual.mishap')).toMatchObject({
      escolha: 'mental',
      texto: 'Davi sofre 6 de dano mental.',
    });
    expect(m.fichaDaDavi().pd).toBe(pdAntes - 6);
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'ritual.mishap', escolha: 'mental' }))).toBe(
      'Nenhum ritual saiu errado agora.',
    );
  });

  it('falha crítica: atinge um aliado (com a DT do teste) ou chama o Outro Lado', () => {
    const m = montarCombate();
    const uns = app(...m.dados.map(() => 1));
    ok(m.mesa.aplicar(m.bia, { ...ELETROCUSSAO, dados: uns }));
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'ritual.mishap', escolha: 'aliado' }))).toBe(
      'Escolha o aliado que o ritual atinge.',
    );
    const aliado = ok(
      m.mesa.aplicar(m.ana, { type: 'ritual.mishap', escolha: 'aliado', aliadoId: 'p_zumbi' }),
    );
    expect(aliado.depois.combate?.area).toMatchObject({
      nome: 'Ritual: Eletrocussão',
      dt: m.dados.length,
      alvos: [{ participanteId: 'p_zumbi' }],
    });
    expect(aliado.eventos.find((e) => e.type === 'ritual.mishap')).toMatchObject({
      texto: 'O ritual atinge Zumbi.',
    });

    const outra = montarCombate();
    ok(outra.mesa.aplicar(outra.bia, { ...ELETROCUSSAO, dados: app(...outra.dados.map(() => 1)) }));
    const r = ok(outra.mesa.aplicar(outra.ana, { type: 'ritual.mishap', escolha: 'outro-lado' }));
    expect(r.eventos.map((e) => e.type)).toEqual(['combat.updated', 'ritual.mishap']);
    expect(r.eventos[1]).toMatchObject({
      texto: 'O ritual chama a atenção de algo do Outro Lado.',
    });
  });

  it('Cicatrização cura o alvo escolhido, sem teste; no PV cheio, só não muda nada', () => {
    const m = montarCombate();
    const r = ok(
      m.mesa.aplicar(m.bia, {
        type: 'ritual.cast',
        ritualId: 'cicatrizacao',
        alvos: [{ participanteId: 'p_zumbi' }],
      }),
    );
    expect(r.eventos.some((e) => e.type === 'test.resolved')).toBe(false);
    expect(doRitual(r)).toMatchObject({ cura: 12, alvos: ['Zumbi'] });
    expect(r.depois.combate?.participantes.find((p) => p.id === 'p_zumbi')?.pv).toBe(12);
    // Cheio: o ritual sai (e o PD também), a cura só não pega.
    ok(m.mesa.aplicar(m.ana, { type: 'combat.nextTurn' }));
    ok(m.mesa.aplicar(m.ana, { type: 'combat.nextTurn' }));
    expect(
      motivo(
        m.mesa.aplicar(m.bia, {
          type: 'ritual.cast',
          ritualId: 'cicatrizacao',
          alvos: [{ participanteId: 'p_zumbi' }, { participanteId: 'p_davi' }],
        }),
      ),
    ).toBe('A cura do ritual vai para um alvo só.');
    const cheio = ok(
      m.mesa.aplicar(m.bia, {
        type: 'ritual.cast',
        ritualId: 'cicatrizacao',
        alvos: [{ participanteId: 'p_zumbi' }],
      }),
    );
    expect(doRitual(cheio)).toMatchObject({ cura: 12 });
  });

  it('Transfusão vital: quem conjura perde a soma e cada aliado recupera a parte dele', () => {
    const m = montarCombate();
    const pv = m.fichaDaDavi().pv;
    expect(
      motivo(
        m.mesa.aplicar(m.bia, {
          type: 'ritual.cast',
          ritualId: 'transfusao-vital',
          transfusao: [{ participanteId: 'p_zumbi', pv: 11 }],
        }),
      ),
    ).toBe('Você perde no máximo 10 PV nesse ritual.');
    expect(
      motivo(
        m.mesa.aplicar(m.bia, {
          type: 'ritual.cast',
          ritualId: 'transfusao-vital',
          transfusao: [{ participanteId: 'p_davi', pv: 2 }],
        }),
      ),
    ).toBe('A transfusão vai para os aliados, não para quem conjura.');
    const r = ok(
      m.mesa.aplicar(m.bia, {
        type: 'ritual.cast',
        ritualId: 'transfusao-vital',
        transfusao: [{ participanteId: 'p_zumbi', pv: 4 }],
      }),
    );
    expect(doRitual(r)).toMatchObject({ cura: 4, alvos: ['Zumbi'] });
    expect(m.fichaDaDavi().pv).toBe(pv - 4);
    expect(r.depois.combate?.participantes.find((p) => p.id === 'p_zumbi')?.pv).toBe(9);
  });

  it('fora do combate: o teste e a DT vão ao registro, sem área nem ritual errado', () => {
    const m = montar({ nex: 1, rituais: ['eletrocussao'] });
    const dados = dadosDoTeste(
      prepararTeste(m.fichaDaDavi(), pedidoDoRitual(m.fichaDaDavi(), {})).teste,
    );
    const r = ok(m.mesa.aplicar(m.bia, { ...ELETROCUSSAO, dados: app(...dados.map(() => 1)) }));
    expect(doRitual(r)).toMatchObject({ teste: { falhaCritica: true } });
    expect(r.depois.combate ?? null).toBeNull();
  });
});

describe('Medo, kit do elemento e Sobrecarga (Cap. 4 e 6)', () => {
  const CINERARIA = { type: 'ritual.cast', ritualId: 'cineraria' } as const;

  it('Medo: sem kit, pede a Disciplina DT 10; quem falha sofre d6 de dano mental', () => {
    const m = montarCombate({ nex: 5, rituais: ['cineraria'] });
    expect(motivo(m.mesa.aplicar(m.bia, CINERARIA))).toBe(
      'Ritual de Medo: role a Disciplina DT 10 antes de conjurar.',
    );
    // Emoção d6 + Disciplina d6: 2 e 2 é 4, abaixo de 10.
    const r = ok(m.mesa.aplicar(m.bia, { ...CINERARIA, disciplina: app(2, 2) }));
    expect(r.eventos.find((e) => e.type === 'test.resolved')).toMatchObject({
      registro: { periciaId: 'disciplina' },
    });
    expect(doRitual(r)).toMatchObject({
      custo: 1,
      semKit: false,
      medo: { total: 4, passou: false, dano: 6 },
    });
    expect(m.fichaDaDavi().pd).toBe(fichaDoDavi().pd - 1 - 6);
  });

  it('Medo: quem passa na Disciplina não sofre nada', () => {
    const m = montarCombate({ nex: 5, rituais: ['cineraria'] });
    const r = ok(m.mesa.aplicar(m.bia, { ...CINERARIA, disciplina: app(5, 6) }));
    expect(doRitual(r)).toMatchObject({ medo: { total: 11, passou: true } });
    expect(m.fichaDaDavi().pd).toBe(fichaDoDavi().pd - 1);
  });

  it('dado errado na Disciplina recusa sem gastar nada', () => {
    const m = montarCombate({ nex: 5, rituais: ['cineraria'] });
    expect(motivo(m.mesa.aplicar(m.bia, { ...CINERARIA, disciplina: app(2) }))).toMatch(/valores/);
    expect(m.fichaDaDavi().pd).toBe(fichaDoDavi().pd);
  });

  it('o d12 do esgotamento fica na ficha ao ficar Perturbado e sai ao se recompor', () => {
    const m = montarCombate();
    // PD 11 de 13: cai para 5, abaixo da metade.
    ok(
      m.mesa.aplicar(m.ana, {
        type: 'combat.applyDamage',
        participanteId: 'p_davi',
        valor: 6,
        tipo: 'pd',
      }),
    );
    expect(m.fichaDaDavi().esgotamento).toBe(12);
    ok(
      m.mesa.aplicar(m.ana, {
        type: 'combat.applyHeal',
        participanteId: 'p_davi',
        valor: 4,
        tipo: 'pd',
      }),
    );
    expect(m.fichaDaDavi().esgotamento).toBeNull();
  });

  it('com a Sobrecarga, o ritual custa +1 PD e o registro diz por quê', () => {
    const m = montarCombate({ pd: 5, esgotamento: 10 });
    const r = ok(
      m.mesa.aplicar(m.bia, { type: 'ritual.cast', ritualId: 'compreensao-paranormal' }),
    );
    expect(doRitual(r)).toMatchObject({ custo: 3, sobrecarga: true });
    expect(m.fichaDaDavi().pd).toBe(2);
  });
});

describe('caminho paranormal na conjuração (Cap. 5)', () => {
  const COMPREENSAO = { type: 'ritual.cast', ritualId: 'compreensao-paranormal' } as const;

  it('Acelerar ritual (Conduíte 2): +3 PD, não gasta a ação importante, uma vez por rodada', () => {
    const m = montarCombate({ nex: 4, caminhoParanormal: 'conduite', passosParanormais: 2 });
    const r = ok(m.mesa.aplicar(m.bia, { ...COMPREENSAO, acelerar: true }));
    expect(r.depois.combate?.turno).toMatchObject({
      acaoImportante: false,
      ritualAcelerado: true,
    });
    expect(doRitual(r)).toMatchObject({ custo: 5, acelerado: true });
    // 1 do círculo, +1 sem o kit, +3 do Acelerar.
    expect(m.fichaDaDavi().pd).toBe(fichaDoDavi().pd - 5);
    expect(motivo(m.mesa.aplicar(m.bia, { ...COMPREENSAO, acelerar: true }))).toBe(
      'Você já acelerou um ritual nesta rodada.',
    );
    // A ação importante segue livre.
    const normal = ok(m.mesa.aplicar(m.bia, COMPREENSAO));
    expect(normal.depois.combate?.turno?.acaoImportante).toBe(true);
  });

  it('Ampliar ritual (Conduíte 1): +2 PD e o número de alvos dobra', () => {
    const m = montarCombate({ caminhoParanormal: 'conduite', passosParanormais: 1 });
    const dois = {
      ...ELETROCUSSAO,
      dados: app(...m.dados.map(() => 2)),
      alvos: [{ participanteId: 'p_zumbi' }, { participanteId: 'p_davi' }],
    };
    expect(motivo(m.mesa.aplicar(m.bia, dois))).toBe('Esse ritual afeta no máximo 1 alvo.');
    const r = ok(m.mesa.aplicar(m.bia, { ...dois, ampliarConduite: true }));
    expect(r.depois.combate?.area?.alvos).toHaveLength(2);
    // 1 do círculo, +1 sem o kit, +2 do Ampliar.
    expect(m.fichaDaDavi().pd).toBe(fichaDoDavi().pd - 4);
  });

  it('sem o passo, as opções do caminho são recusadas sem gastar nada', () => {
    const m = montarCombate();
    expect(motivo(m.mesa.aplicar(m.bia, { ...COMPREENSAO, acelerar: true }))).toBe(
      'Acelerar ritual é do 2º passo do Conduíte.',
    );
    expect(motivo(m.mesa.aplicar(m.bia, { ...COMPREENSAO, pagarComPv: true }))).toBe(
      'Pagar com PV é do 1º passo do Flagelador.',
    );
    expect(m.fichaDaDavi().pd).toBe(fichaDoDavi().pd);
  });

  it('Poder do flagelo (Flagelador 1): o custo sai do PV, 2 por PD', () => {
    const m = montarCombate({ caminhoParanormal: 'flagelador', passosParanormais: 1 });
    const r = ok(m.mesa.aplicar(m.bia, { ...COMPREENSAO, pagarComPv: true }));
    expect(doRitual(r)).toMatchObject({ custo: 0, custoPv: 4 });
    expect(r.eventos.find((e) => e.type === 'combat.vitalsChanged')).toMatchObject({
      campo: 'pv',
      aplicado: -4,
    });
    expect(m.fichaDaDavi()).toMatchObject({ pd: fichaDoDavi().pd, pv: fichaDoDavi().pv - 4 });
  });

  it('Inabalável (Intuitivo 3): o dano do ritual cai 2 na área', () => {
    const m = montarCombate({ nex: 6, caminhoParanormal: 'intuitivo', passosParanormais: 3 });
    const r = ok(
      m.mesa.aplicar(m.bia, {
        ...ELETROCUSSAO,
        dados: app(...m.dados.map(() => 2)),
        alvos: [{ participanteId: 'p_davi' }],
      }),
    );
    const areaId = r.depois.combate?.area?.id ?? '';
    const resistiu = ok(
      m.mesa.aplicar(m.ana, {
        type: 'combat.areaResist',
        areaId,
        participanteId: 'p_davi',
        passou: false,
      }),
    );
    // 2d6 no máximo: 12, menos 2.
    expect(resistiu.depois.combate?.area?.alvos[0]?.dano).toBe(10);
  });

  it('Medo com Mente sã e Inabalável: a Disciplina sobe um passo e o dano mental cai 2', () => {
    const m = montarCombate({
      nex: 6,
      rituais: ['cineraria'],
      caminhoParanormal: 'intuitivo',
      passosParanormais: 3,
    });
    const r = ok(
      m.mesa.aplicar(m.bia, { type: 'ritual.cast', ritualId: 'cineraria', disciplina: app(2, 2) }),
    );
    const teste = r.eventos.find((e) => e.type === 'test.resolved');
    expect(teste).toMatchObject({ registro: { periciaId: 'disciplina' } });
    expect(JSON.stringify(teste)).toContain('Mente sã');
    // d6 no máximo: 6, menos 2.
    expect(doRitual(r)).toMatchObject({ medo: { total: 4, passou: false, dano: 4 } });
    expect(m.fichaDaDavi().pd).toBe(fichaDoDavi().pd - 1 - 4);
  });
});
