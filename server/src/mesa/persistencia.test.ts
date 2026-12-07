import { afterEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { criarApp } from '../app.ts';
import { carregarConfig } from '../config.ts';
import { campaigns, characters, maps, props, tableStates, tokens } from '../db/schema.ts';
import { bancoDeTeste, casoDeTeste, ENV_DE_TESTE, mapaDeTeste } from '../teste/apoio.ts';
import { Mesas } from './mesas.ts';
import { criarAgendador } from './persistencia.ts';

afterEach(() => {
  vi.useRealTimers();
});

describe('agendador', () => {
  it('100 mudanças em 1 s geram uma escrita só', () => {
    vi.useFakeTimers();
    const salvar = vi.fn();
    const agendador = criarAgendador(salvar);
    for (let i = 0; i < 100; i++) {
      agendador.agendar('cmp_1');
      vi.advanceTimersByTime(9);
    }
    expect(salvar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(salvar).toHaveBeenCalledTimes(1);
    expect(salvar).toHaveBeenCalledWith('cmp_1');
    expect(agendador.pendentes).toBe(0);
  });

  it('numa mesa que não para de mexer, salva a cada segundo (no máximo 1 s se perde)', () => {
    vi.useFakeTimers();
    const salvar = vi.fn();
    const agendador = criarAgendador(salvar);
    for (let i = 0; i < 300; i++) {
      agendador.agendar('cmp_1');
      vi.advanceTimersByTime(10);
    }
    expect(salvar).toHaveBeenCalledTimes(3);
  });

  it('cada mesa tem o seu tempo', () => {
    vi.useFakeTimers();
    const salvar = vi.fn();
    const agendador = criarAgendador(salvar);
    agendador.agendar('cmp_1');
    vi.advanceTimersByTime(500);
    agendador.agendar('cmp_2');
    vi.advanceTimersByTime(500);
    expect(salvar.mock.calls).toEqual([['cmp_1']]);
    vi.advanceTimersByTime(500);
    expect(salvar.mock.calls).toEqual([['cmp_1'], ['cmp_2']]);
  });

  it('descarregar salva agora o que estiver pendente, uma vez', () => {
    vi.useFakeTimers();
    const salvar = vi.fn();
    const agendador = criarAgendador(salvar);
    agendador.agendar('cmp_1');
    agendador.agendar('cmp_2');
    agendador.descarregar();
    expect(salvar.mock.calls).toEqual([['cmp_1'], ['cmp_2']]);
    vi.advanceTimersByTime(5000);
    expect(salvar).toHaveBeenCalledTimes(2);
  });

  it('falha ao salvar vai para aoFalhar sem derrubar o processo', () => {
    vi.useFakeTimers();
    const erro = new Error('disco cheio');
    const aoFalhar = vi.fn();
    const agendador = criarAgendador(
      () => {
        throw erro;
      },
      { aoFalhar },
    );
    agendador.agendar('cmp_1');
    expect(() => vi.advanceTimersByTime(1000)).not.toThrow();
    expect(aoFalhar).toHaveBeenCalledWith(erro, 'cmp_1');
  });
});

describe('recuperação ao reiniciar', () => {
  function mesaMexida() {
    const banco = bancoDeTeste();
    const pessoas = casoDeTeste(banco);
    const mapa = mapaDeTeste(banco, pessoas.caso, { ativo: true });
    const mesas = new Mesas(banco.db);
    const mesa = mesas.obter(pessoas.caso);
    mesa.aplicar(pessoas.ana, { type: 'token.create', nome: 'Vulto', x: 120, y: 80 });
    mesa.aplicar(pessoas.ana, {
      type: 'darkness.add',
      forma: { tipo: 'retangulo', x: 0, y: 0, largura: 50, altura: 50 },
    });
    mesa.aplicar(pessoas.ana, { type: 'dice.roll', expressao: '1d6' });
    mesa.aplicar(pessoas.ana, { type: 'mist.set', nivel: 55 });
    return { ...banco, ...pessoas, mapa, mesas, mesa };
  }

  it('o estado salvo volta igual: tokens, breu, névoa, rolagem e sequência', () => {
    const m = mesaMexida();
    expect(m.mesas.pendentes).toBe(1);
    m.mesas.salvarTudo();

    const depois = new Mesas(m.db);
    expect(depois.carregarSalvas()).toBe(1);
    const recuperada = depois.existente(m.caso);
    expect(recuperada?.estado).toEqual(m.mesa.estado);
    expect(recuperada?.estado.tokens[0]).toMatchObject({ nome: 'Vulto', x: 120, y: 80 });
    expect(recuperada?.estado.breu).toHaveLength(1);
    expect(recuperada?.estado.nevoa).toBe(55);
    expect(recuperada?.seq).toBe(4);
    m.sqlite.close();
  });

  it('caiu antes de salvar: a sequência continua do registro, sem repetir número', () => {
    const m = mesaMexida();
    // Sem salvarTudo: o estado não chegou ao banco, mas a rolagem (seq 3) já foi registrada.
    const outrasMesas = new Mesas(m.db);
    const depois = outrasMesas.obter(m.caso);
    expect(depois.estado.tokens).toEqual([]);
    expect(depois.seq).toBe(3);
    const r = depois.aplicar(m.ana, { type: 'dice.roll', expressao: '1d6' });
    expect(r.ok && r.eventos[0]?.seq).toBe(4);
    m.mesas.descartar(m.caso);
    outrasMesas.descartar(m.caso);
    m.sqlite.close();
  });

  it('caso encerrado não é carregado ao subir', () => {
    const m = mesaMexida();
    m.mesas.salvarTudo();
    m.db.update(campaigns).set({ encerradoEm: new Date() }).where(eq(campaigns.id, m.caso)).run();
    expect(new Mesas(m.db).carregarSalvas()).toBe(0);
    m.sqlite.close();
  });

  it('fechar o app (SIGTERM) salva o pendente; o app novo sobe com a mesa', async () => {
    const { db, sqlite } = bancoDeTeste();
    const config = carregarConfig(ENV_DE_TESTE);
    const pessoas = casoDeTeste({ db });
    mapaDeTeste({ db }, pessoas.caso, { ativo: true });

    const antes = await criarApp({ config, db, logger: false, discord: null });
    antes.mesas
      .obter(pessoas.caso)
      .aplicar(pessoas.ana, { type: 'token.create', nome: 'Vulto', x: 300, y: 200 });
    expect(db.select().from(tableStates).all()).toEqual([]);
    await antes.close();
    expect(db.select().from(tableStates).all()).toHaveLength(1);

    const depois = await criarApp({ config, db, logger: false, discord: null });
    expect(depois.mesas.existente(pessoas.caso)?.estado.tokens).toMatchObject([
      { nome: 'Vulto', x: 300, y: 200 },
    ]);
    await depois.close();
    sqlite.close();
  });
});

describe('o mapa ativo nas tabelas dele', () => {
  function montar() {
    const banco = bancoDeTeste();
    const pessoas = casoDeTeste(banco);
    const mapa = mapaDeTeste(banco, pessoas.caso, { ativo: true });
    const mesas = new Mesas(banco.db);
    const mesa = mesas.obter(pessoas.caso);
    return { ...banco, ...pessoas, mapa, mesas, mesa };
  }

  it('tokens, props e breu vão para as tabelas do mapa; o dono volta do personagem', () => {
    const m = montar();
    m.mesa.aplicar(m.ana, {
      type: 'token.create',
      nome: 'Davi',
      x: 10,
      y: 20,
      personagemId: m.davi,
    });
    m.mesa.aplicar(m.ana, { type: 'prop.create', imagem: `${'b'.repeat(64)}.webp`, x: 5, y: 5 });
    m.mesa.aplicar(m.ana, {
      type: 'darkness.add',
      forma: { tipo: 'retangulo', x: 0, y: 0, largura: 50, altura: 50 },
    });
    m.mesas.salvarTudo();

    expect(m.db.select().from(tokens).all()).toMatchObject([
      { mapId: m.mapa.id, characterId: m.davi, nome: 'Davi', x: 10, y: 20 },
    ]);
    expect(m.db.select().from(props).all()).toMatchObject([{ mapId: m.mapa.id, ordem: 0 }]);
    expect(m.db.select().from(maps).get()?.breu).toHaveLength(1);
    // O resto do estado não leva o que é do mapa.
    const resto = m.db.select().from(tableStates).get()?.estado;
    expect(resto).not.toHaveProperty('tokens');
    expect(resto).not.toHaveProperty('mapa');

    const recuperada = new Mesas(m.db).obter(m.caso);
    expect(recuperada.estado.tokens).toMatchObject([{ personagemId: m.davi, donoId: m.bia.id }]);
    expect(recuperada.estado).toEqual(m.mesa.estado);
    m.sqlite.close();
  });

  it('apagar um mapa apaga os tokens e os props dele', () => {
    const m = montar();
    m.mesa.aplicar(m.ana, { type: 'token.create', nome: 'Vulto', x: 1, y: 1 });
    m.mesa.aplicar(m.ana, { type: 'prop.create', imagem: `${'b'.repeat(64)}.webp`, x: 5, y: 5 });
    m.mesas.salvarTudo();
    expect(m.db.select().from(tokens).all()).toHaveLength(1);

    m.db.delete(maps).where(eq(maps.id, m.mapa.id)).run();
    expect(m.db.select().from(tokens).all()).toEqual([]);
    expect(m.db.select().from(props).all()).toEqual([]);
    m.sqlite.close();
  });

  it('personagem apagado no meio da sessão: o token fica, como NPC', () => {
    const m = montar();
    m.mesa.aplicar(m.ana, {
      type: 'token.create',
      nome: 'Davi',
      x: 10,
      y: 20,
      personagemId: m.davi,
    });
    m.db.delete(characters).where(eq(characters.id, m.davi)).run();
    m.mesas.salvarTudo();
    expect(m.db.select().from(tokens).all()).toMatchObject([{ nome: 'Davi', characterId: null }]);
    m.sqlite.close();
  });

  it('só um mapa fica ativo, e é o da mesa', () => {
    const m = montar();
    const segundo = mapaDeTeste(m, m.caso, { nome: 'Porão' });
    m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: segundo.id });
    m.mesas.salvarTudo();
    const ativos = m.db
      .select({ id: maps.id })
      .from(maps)
      .where(eq(maps.ativo, true))
      .all()
      .map((l) => l.id);
    expect(ativos).toEqual([segundo.id]);
    expect(new Mesas(m.db).obter(m.caso).estado.mapa?.id).toBe(segundo.id);
    m.sqlite.close();
  });

  it('trocar de mapa e voltar não perde o desafio nem as descobertas dos pontos de interesse', () => {
    const m = montar();
    const segundo = mapaDeTeste(m, m.caso, { nome: 'Porão' });
    m.mesa.aplicar(m.ana, {
      type: 'poi.create',
      nome: 'Porta do arquivo',
      x: 100,
      y: 100,
      informacoes: [
        { id: 'inf_1', periciaId: 'percepcao', nivel: 1, texto: 'Marcas de unha na madeira' },
      ],
      desafio: { tipo: 'destrancar', descricao: 'Cadeado velho', dt: 30 },
    });
    const poiId = m.mesa.estado.pois[0]?.id ?? '';
    const r = m.mesa.aplicar(m.bia, { type: 'poi.investigate', poiId, modo: 'desafio' });
    expect(r.ok).toBe(true);
    m.mesas.salvarTudo();
    const desafio = m.mesa.estado.pois[0]?.estadoDesafio;
    expect(desafio?.tentativasUsadas).toBe(1);

    // A troca de mapa grava o mapa que sai; a volta relê do banco.
    m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: segundo.id });
    m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: m.mapa.id });
    expect(m.mesa.estado.pois[0]?.estadoDesafio).toEqual(desafio);

    m.mesas.salvarTudo();
    expect(new Mesas(m.db).obter(m.caso).estado.pois[0]?.estadoDesafio).toEqual(desafio);
    m.sqlite.close();
  });

  it('o ponto escondido continua escondido depois de trocar de mapa e de reiniciar', () => {
    const m = montar();
    const segundo = mapaDeTeste(m, m.caso, { nome: 'Porão' });
    m.mesa.aplicar(m.ana, { type: 'poi.create', nome: 'Alçapão', x: 100, y: 100, oculto: true });
    m.mesa.aplicar(m.ana, { type: 'poi.create', nome: 'Mesa', x: 200, y: 200 });

    m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: segundo.id });
    m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: m.mapa.id });
    expect(m.mesa.estado.pois.map((p) => [p.nome, p.oculto])).toEqual([
      ['Alçapão', true],
      ['Mesa', false],
    ]);

    m.mesas.salvarTudo();
    const relida = new Mesas(m.db).obter(m.caso).estado.pois;
    expect(relida.map((p) => [p.nome, p.oculto])).toEqual([
      ['Alçapão', true],
      ['Mesa', false],
    ]);
    m.sqlite.close();
  });

  it('um salvamento antigo, com tokens soltos no estado, não traz esses tokens de volta', () => {
    const m = montar();
    m.mesas.salvarTudo();
    m.db
      .insert(tableStates)
      .values({
        campaignId: m.caso,
        estado: {
          nevoa: 40,
          tokens: [{ id: 'tok_velho' }],
        } as unknown as typeof tableStates.$inferInsert.estado,
        seq: 9,
        atualizadoEm: new Date(),
      })
      .onConflictDoUpdate({
        target: tableStates.campaignId,
        set: {
          estado: {
            nevoa: 40,
            tokens: [{ id: 'tok_velho' }],
          } as unknown as typeof tableStates.$inferInsert.estado,
        },
      })
      .run();
    const recuperada = new Mesas(m.db).obter(m.caso);
    expect(recuperada.estado.tokens).toEqual([]);
    expect(recuperada.estado.nevoa).toBe(40);
    expect(recuperada.estado.mapa?.id).toBe(m.mapa.id);
    m.sqlite.close();
  });

  it('tamanho fracionário do token persiste ao salvar e recarregar', () => {
    const m = montar();
    m.mesa.aplicar(m.ana, { type: 'token.create', nome: 'Lobo', x: 100, y: 100, tamanho: 1.5 });
    const tokId = m.mesa.estado.tokens[0]?.id ?? '';
    m.mesa.aplicar(m.ana, { type: 'token.update', tokenId: tokId, tamanho: 2.75 });
    m.mesas.salvarTudo();

    const relida = new Mesas(m.db).obter(m.caso);
    expect(relida.estado.tokens[0]?.tamanho).toBe(2.75);
    m.sqlite.close();
  });
});
