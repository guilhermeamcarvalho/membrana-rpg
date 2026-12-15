// PV e PD no combate (#234): dano, cura e desfazer pelo mestre; 0 PV derruba, PD abaixo da metade
// perturba; a ficha do personagem acompanha; o jogador nunca recebe os números da ameaça.
import { afterEach, describe, expect, it } from 'vitest';
import { migrarFicha, type ParticipanteDoCombate, type Rng } from '@membrana/shared';
import { eq } from 'drizzle-orm';
import { characters } from '../db/schema.ts';
import { bancoDeTeste, casoDeTeste } from '../teste/apoio.ts';
import type { ResultadoDoComando } from './Mesa.ts';
import { Mesas } from './mesas.ts';
import { projetarEstado, projetarEventos } from './projecao.ts';

const bancos: { close: () => void }[] = [];
afterEach(() => {
  for (const banco of bancos.splice(0)) banco.close();
});

/** O d12 do Esgotamento sempre cai no 1 (Mãos trêmulas). */
const BAIXO: Rng = () => 0;

function montar() {
  const { db, sqlite } = bancoDeTeste();
  const pessoas = casoDeTeste({ db });
  const mesas = new Mesas(db, { sorteio: BAIXO });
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
      iniciativa: 10,
      oculto: false,
      incapacitado: false,
      condicoes: [],
      // O cliente não manda os números do personagem; se mandar, valem os da ficha.
      pv: 1,
      pvMax: 1,
    },
    {
      id: 'p_zumbi',
      tipo: 'npc',
      nome: 'Zumbi de Sangue',
      tokenId: null,
      donoId: null,
      personagemId: null,
      iniciativa: 12,
      oculto: false,
      incapacitado: false,
      condicoes: [],
      ameacaId: 'blk_zumbi',
      // Cliente antigo ainda manda PD de ameaça: o servidor descarta (NPCs não têm PD).
      pv: 12,
      pvMax: 12,
      pd: 4,
      pdMax: 4,
      protecao: 2,
    },
    {
      id: 'p_vulto',
      tipo: 'npc',
      nome: 'Vulto',
      tokenId: null,
      donoId: null,
      personagemId: null,
      iniciativa: 8,
      oculto: true,
      incapacitado: false,
      condicoes: [],
      pv: 6,
      pvMax: 6,
      pd: 2,
      pdMax: 2,
    },
  ];
  const inicio = mesa.aplicar(pessoas.ana, { type: 'combat.start', participantes });
  if (!inicio.ok) throw new Error(inicio.motivo);
  const fichaDoDavi = () =>
    migrarFicha(db.select().from(characters).where(eq(characters.id, pessoas.davi)).get()?.ficha);
  return { db, mesa, fichaDoDavi, ...pessoas };
}

function ok(r: ResultadoDoComando) {
  if (!r.ok) throw new Error(`recusado: ${r.motivo}`);
  return r;
}

function motivo(r: ResultadoDoComando): string {
  if (r.ok) throw new Error('era para recusar');
  return r.motivo;
}

const participante = (r: ReturnType<typeof ok>, id: string) =>
  r.depois.combate?.participantes.find((p) => p.id === id);

describe('PV e PD no combate', () => {
  it('ao iniciar, o personagem do jogador vem com PV e PD da ficha', () => {
    const { mesa } = montar();
    const davi = mesa.estado.combate?.participantes.find((p) => p.id === 'p_davi');
    expect(davi).toMatchObject({ pv: 17, pvMax: 17, pd: 11, pdMax: 13 });
  });

  it('ameaça não tem PD (Cap. 8): o PD que vier some, e dano ou cura de PD é recusado', () => {
    const { mesa, ana } = montar();
    const zumbi = mesa.estado.combate?.participantes.find((p) => p.id === 'p_zumbi');
    expect(zumbi).toMatchObject({ pv: 12, pvMax: 12 });
    expect(zumbi).not.toHaveProperty('pd');
    expect(zumbi).not.toHaveProperty('pdMax');
    for (const type of ['combat.applyDamage', 'combat.applyHeal'] as const) {
      expect(
        motivo(mesa.aplicar(ana, { type, participanteId: 'p_zumbi', valor: 2, tipo: 'pd' })),
      ).toMatch(/NPCs não têm PD.*Disciplina/);
    }
    // O PV segue valendo e o PD não volta depois do ajuste.
    const r = ok(
      mesa.aplicar(ana, { type: 'combat.applyDamage', participanteId: 'p_zumbi', valor: 2 }),
    );
    expect(participante(r, 'p_zumbi')).toMatchObject({ pv: 10 });
    expect(participante(r, 'p_zumbi')).not.toHaveProperty('pd');
  });

  it('só o mestre aplica dano; ameaça desconta no combate, sem passar de 0', () => {
    const { mesa, ana, bia } = montar();
    expect(
      motivo(
        mesa.aplicar(bia, { type: 'combat.applyDamage', participanteId: 'p_zumbi', valor: 3 }),
      ),
    ).toMatch(/mestre/);

    const r = ok(
      mesa.aplicar(ana, {
        type: 'combat.applyDamage',
        participanteId: 'p_zumbi',
        valor: 5,
        origem: 'Machado',
      }),
    );
    expect(participante(r, 'p_zumbi')).toMatchObject({ pv: 7, incapacitado: false });
    const mudou = r.eventos.find((e) => e.type === 'combat.vitalsChanged');
    expect(mudou).toMatchObject({ aplicado: -5, campo: 'pv', origem: 'Machado', efeitos: [] });

    const caiu = ok(
      mesa.aplicar(ana, { type: 'combat.applyDamage', participanteId: 'p_zumbi', valor: 99 }),
    );
    // A ameaça a 0 PV morre na hora (v1.2, "0 PV de NPCs").
    expect(participante(caiu, 'p_zumbi')).toMatchObject({ pv: 0, incapacitado: true, morto: true });
    expect(caiu.eventos.find((e) => e.type === 'combat.vitalsChanged')).toMatchObject({
      efeitos: ['morreu'],
    });

    // Morta: nem dano nem cura mudam mais.
    expect(
      motivo(
        mesa.aplicar(ana, { type: 'combat.applyDamage', participanteId: 'p_zumbi', valor: 1 }),
      ),
    ).toMatch(/morreu/);
    expect(
      motivo(mesa.aplicar(ana, { type: 'combat.applyHeal', participanteId: 'p_zumbi', valor: 2 })),
    ).toMatch(/morreu/);

    // O mestre reativa à mão (o capturado vivo): a morte sai e a cura volta a valer.
    const reativado = ok(
      mesa.aplicar(ana, { type: 'combat.updateParticipant', id: 'p_zumbi', incapacitado: false }),
    );
    expect(participante(reativado, 'p_zumbi')?.morto).toBeUndefined();
    const curado = ok(
      mesa.aplicar(ana, { type: 'combat.applyHeal', participanteId: 'p_zumbi', valor: 2 }),
    );
    expect(participante(curado, 'p_zumbi')).toMatchObject({ pv: 2 });
  });

  it('dano e cura no personagem gravam na ficha; 0 PV derruba e 1 PV acorda', () => {
    const { mesa, ana, fichaDoDavi } = montar();
    const r = ok(
      mesa.aplicar(ana, { type: 'combat.applyDamage', participanteId: 'p_davi', valor: 20 }),
    );
    expect(fichaDoDavi().pv).toBe(0);
    expect(participante(r, 'p_davi')).toMatchObject({ pv: 0, incapacitado: true });
    expect(r.eventos.map((e) => e.type)).toContain('character.changed');

    const acordou = ok(
      mesa.aplicar(ana, { type: 'combat.applyHeal', participanteId: 'p_davi', valor: 1 }),
    );
    expect(fichaDoDavi().pv).toBe(1);
    expect(participante(acordou, 'p_davi')).toMatchObject({ pv: 1, incapacitado: false });
    expect(participante(acordou, 'p_davi')?.condicoes).not.toContain('inconsciente');
  });

  it('PD abaixo da metade deixa Perturbado e rola o Esgotamento só na 1ª vez', () => {
    const { mesa, ana, fichaDoDavi } = montar();
    // 11/13: a metade é 6,5; com 6 fica Perturbado.
    const r = ok(
      mesa.aplicar(ana, {
        type: 'combat.applyDamage',
        participanteId: 'p_davi',
        valor: 5,
        tipo: 'pd',
      }),
    );
    expect(fichaDoDavi().pd).toBe(6);
    expect(participante(r, 'p_davi')?.condicoes).toContain('perturbado');
    expect(r.eventos.find((e) => e.type === 'combat.vitalsChanged')).toMatchObject({
      efeitos: ['perturbado'],
      esgotamento: { d12: 1, nome: 'Mãos trêmulas' },
    });

    ok(
      mesa.aplicar(ana, {
        type: 'combat.applyHeal',
        participanteId: 'p_davi',
        valor: 3,
        tipo: 'pd',
      }),
    );
    const deNovo = ok(
      mesa.aplicar(ana, {
        type: 'combat.applyDamage',
        participanteId: 'p_davi',
        valor: 3,
        tipo: 'pd',
      }),
    );
    const evento = deNovo.eventos.find((e) => e.type === 'combat.vitalsChanged');
    expect(evento).toMatchObject({ efeitos: ['perturbado'] });
    expect(evento && 'esgotamento' in evento).toBe(false);
  });

  it('desfazer volta PV, condições e a ficha; só o ajuste mais recente do participante', () => {
    const { mesa, ana, fichaDoDavi } = montar();
    const primeiro = ok(
      mesa.aplicar(ana, { type: 'combat.applyDamage', participanteId: 'p_davi', valor: 10 }),
    );
    const segundo = ok(
      mesa.aplicar(ana, { type: 'combat.applyDamage', participanteId: 'p_davi', valor: 10 }),
    );
    const idDe = (r: ReturnType<typeof ok>) => {
      const e = r.eventos.find((x) => x.type === 'combat.vitalsChanged');
      if (e?.type !== 'combat.vitalsChanged') throw new Error('sem ajuste');
      return e.registroId;
    };
    expect(fichaDoDavi().pv).toBe(0);

    expect(
      motivo(mesa.aplicar(ana, { type: 'combat.undoDamage', registroId: idDe(primeiro) })),
    ).toMatch(/mais recente/);

    const desfeito = ok(
      mesa.aplicar(ana, { type: 'combat.undoDamage', registroId: idDe(segundo) }),
    );
    expect(participante(desfeito, 'p_davi')).toMatchObject({
      pv: 7,
      incapacitado: false,
      condicoes: [],
    });
    expect(fichaDoDavi().pv).toBe(7);
    expect(desfeito.eventos.map((e) => e.type)).toContain('combat.vitalsUndone');

    // Não se desfaz duas vezes.
    expect(
      motivo(mesa.aplicar(ana, { type: 'combat.undoDamage', registroId: idDe(segundo) })),
    ).toMatch(/não pode mais/);
  });

  it('o jogador nunca recebe os números da ameaça, só o estado; os do próprio personagem, sim', () => {
    const { mesa, ana, bia, caio, davi } = montar();
    const r = ok(
      mesa.aplicar(ana, { type: 'combat.applyDamage', participanteId: 'p_zumbi', valor: 8 }),
    );
    const visaoBia = projetarEstado({ id: bia.id, papel: 'jogador', personagemId: davi }, r.depois);
    const zumbi = visaoBia.combate?.participantes.find((p) => p.id === 'p_zumbi');
    expect(zumbi?.saude).toBe('machucado');
    for (const segredo of ['pv', 'pvMax', 'pd', 'pdMax', 'protecao', 'ameacaId'] as const) {
      expect(zumbi).not.toHaveProperty(segredo);
    }
    expect(visaoBia.combate).not.toHaveProperty('ajustes');
    expect(visaoBia.combate?.participantes.find((p) => p.id === 'p_davi')).toMatchObject({
      pv: 17,
      pvMax: 17,
    });
    // O vulto oculto não aparece.
    expect(visaoBia.combate?.participantes.map((p) => p.id)).not.toContain('p_vulto');

    // O Caio (sem personagem) vê o Davi só pelo estado.
    const visaoCaio = projetarEstado(
      { id: caio.id, papel: 'jogador', personagemId: null },
      r.depois,
    );
    const daviParaCaio = visaoCaio.combate?.participantes.find((p) => p.id === 'p_davi');
    expect(daviParaCaio?.saude).toBe('ileso');
    expect(daviParaCaio).not.toHaveProperty('pv');

    // O evento do dano chega sem o valor; o do vulto oculto não chega.
    const eventosBia = projetarEventos(
      { id: bia.id, papel: 'jogador', personagemId: davi },
      r.eventos,
      r.antes,
      r.depois,
    );
    const mudou = eventosBia.find((e) => e.type === 'combat.vitalsChanged');
    expect(mudou).toBeDefined();
    expect(mudou).not.toHaveProperty('aplicado');
    expect(JSON.stringify(eventosBia)).not.toContain('"pvMax":12');

    const oculto = ok(
      mesa.aplicar(ana, { type: 'combat.applyDamage', participanteId: 'p_vulto', valor: 1 }),
    );
    const paraBia = projetarEventos(
      { id: bia.id, papel: 'jogador', personagemId: davi },
      oculto.eventos,
      oculto.antes,
      oculto.depois,
    );
    expect(paraBia.map((e) => e.type)).not.toContain('combat.vitalsChanged');
  });

  it('o dono vê o próprio dano com o valor e o Esgotamento rolado', () => {
    const { mesa, ana, bia, davi } = montar();
    const r = ok(
      mesa.aplicar(ana, {
        type: 'combat.applyDamage',
        participanteId: 'p_davi',
        valor: 5,
        tipo: 'pd',
      }),
    );
    const eventos = projetarEventos(
      { id: bia.id, papel: 'jogador', personagemId: davi },
      r.eventos,
      r.antes,
      r.depois,
    );
    expect(eventos.find((e) => e.type === 'combat.vitalsChanged')).toMatchObject({
      aplicado: -5,
      esgotamento: { d12: 1 },
    });
  });

  it('participante sem ficha recusa o ajuste', () => {
    const { mesa, ana } = montar();
    ok(
      mesa.aplicar(ana, {
        type: 'combat.addParticipant',
        participante: {
          id: 'p_figurante',
          tipo: 'npc',
          nome: 'Figurante',
          tokenId: null,
          donoId: null,
          personagemId: null,
          iniciativa: 1,
          oculto: false,
          incapacitado: false,
          condicoes: [],
        },
      }),
    );
    expect(
      motivo(
        mesa.aplicar(ana, { type: 'combat.applyDamage', participanteId: 'p_figurante', valor: 1 }),
      ),
    ).toMatch(/não tem PV/);
  });
});
