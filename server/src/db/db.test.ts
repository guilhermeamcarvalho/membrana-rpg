/// <reference types="node" />
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterEach, describe, expect, it } from 'vitest';
import { CONFIG_OP2, esquemaConfigOp2, fichaDoDavi, ID_OP2, migrarFicha } from '@membrana/shared';
import { bancoDeTeste } from '../teste/apoio.ts';
import { abrirBanco, migrar, PASTA_DAS_MIGRACOES, schema } from './index.ts';
import { semear } from './seed.ts';

const { users, campaigns, memberships, gameSystems } = schema;

const abertos: { close: () => void }[] = [];
const pastas: string[] = [];
afterEach(() => {
  for (const banco of abertos.splice(0)) banco.close();
  for (const pasta of pastas.splice(0)) rmSync(pasta, { recursive: true, force: true });
});

function bancoEmArquivo() {
  const pasta = mkdtempSync(join(tmpdir(), 'membrana-'));
  pastas.push(pasta);
  const caminho = join(pasta, 'sub', 'membrana.db');
  const banco = abrirBanco(caminho);
  abertos.push(banco.sqlite);
  return { ...banco, caminho };
}

function emMemoria() {
  const banco = bancoDeTeste();
  abertos.push(banco.sqlite);
  return banco;
}

describe('abrirBanco', () => {
  it('cria o arquivo (e a pasta) do zero, em modo WAL', () => {
    const { db, sqlite, caminho } = bancoEmArquivo();
    migrar(db);

    expect(existsSync(caminho)).toBe(true);
    expect(sqlite.pragma('journal_mode', { simple: true })).toBe('wal');
    expect(sqlite.pragma('foreign_keys', { simple: true })).toBe(1);
    expect(sqlite.pragma('busy_timeout', { simple: true })).toBe(5000);
  });

  it('migrar de novo não faz nada', () => {
    const { db } = bancoEmArquivo();
    migrar(db);

    expect(() => {
      migrar(db);
    }).not.toThrow();
  });
});

describe('memberships', () => {
  it('a mesma pessoa é mestre numa campanha e jogadora noutra', () => {
    const { db } = emMemoria();
    const [ana, bia] = db
      .insert(users)
      .values([{ nome: 'Ana' }, { nome: 'Bia' }])
      .returning()
      .all();
    if (!ana || !bia) throw new Error('usuários não criados');

    const [daAna, daBia] = db
      .insert(campaigns)
      .values([
        { nome: 'O Sinal', systemId: ID_OP2, criadoPor: ana.id },
        { nome: 'Maré de Concreto', systemId: ID_OP2, criadoPor: bia.id },
      ])
      .returning()
      .all();
    if (!daAna || !daBia) throw new Error('campanhas não criadas');

    db.insert(memberships)
      .values([
        { campaignId: daAna.id, userId: ana.id, papel: 'mestre' },
        { campaignId: daBia.id, userId: ana.id, papel: 'jogador' },
      ])
      .run();

    const papeis = db
      .select({ campanha: memberships.campaignId, papel: memberships.papel })
      .from(memberships)
      .where(eq(memberships.userId, ana.id))
      .all();
    expect(papeis).toEqual(
      expect.arrayContaining([
        { campanha: daAna.id, papel: 'mestre' },
        { campanha: daBia.id, papel: 'jogador' },
      ]),
    );
  });

  it('o banco recusa papel fora de mestre/jogador e campanha que não existe', () => {
    const { db } = emMemoria();
    const [ana] = db.insert(users).values({ nome: 'Ana' }).returning().all();
    const [caso] = db
      .insert(campaigns)
      .values({ nome: 'O Sinal', systemId: ID_OP2, criadoPor: ana?.id ?? '' })
      .returning()
      .all();

    expect(() =>
      db
        .insert(memberships)
        .values({ campaignId: caso?.id ?? '', userId: ana?.id ?? '', papel: 'dono' as 'mestre' })
        .run(),
    ).toThrow(/CHECK constraint/);
    expect(() =>
      db
        .insert(memberships)
        .values({ campaignId: 'cmp_inexistente', userId: ana?.id ?? '', papel: 'jogador' })
        .run(),
    ).toThrow(/FOREIGN KEY/);
  });

  it('ids saem com prefixo: usr_ e cmp_', () => {
    const { db } = emMemoria();
    const [ana] = db.insert(users).values({ nome: 'Ana' }).returning().all();
    const [caso] = db
      .insert(campaigns)
      .values({ nome: 'O Sinal', systemId: ID_OP2, criadoPor: ana?.id ?? '' })
      .returning()
      .all();

    expect(ana?.id).toMatch(/^usr_[0-9a-z]{16}$/);
    expect(caso?.id).toMatch(/^cmp_[0-9a-z]{16}$/);
  });
});

describe('seed', () => {
  it('rodar duas vezes não duplica Ordem Paranormal II', () => {
    const { db } = emMemoria(); // já semeado uma vez
    semear(db);

    const linhas = db.select().from(gameSystems).all();
    expect(linhas).toHaveLength(1);
    expect(linhas[0]?.id).toBe(ID_OP2);
    expect(linhas[0]?.tipo).toBe('op2');
  });

  it('o config gravado passa no schema Zod do sistema', () => {
    const { db } = emMemoria();
    const [op2] = db.select().from(gameSystems).where(eq(gameSystems.id, ID_OP2)).all();

    expect(esquemaConfigOp2.safeParse(op2?.config).success).toBe(true);
    expect(op2?.config).toEqual(CONFIG_OP2);
  });
});

describe('reparo 0018: PV e PD acima do máximo', () => {
  it('limita ao máximo as fichas gravadas com erro; as certas ficam como estão', () => {
    const banco = bancoDeTeste();
    abertos.push(banco.sqlite);
    const { id: dono } = banco.db
      .insert(users)
      .values({ nome: 'Bia' })
      .returning({ id: users.id })
      .get();
    const certa = fichaDoDavi();
    const quebrada = { ...fichaDoDavi(), pd: certa.pdMax + 2, pv: certa.pvMax + 1 };
    const [idCerta, idQuebrada] = [certa, quebrada].map(
      (ficha) =>
        banco.db
          .insert(schema.characters)
          .values({ ownerId: dono, systemId: ID_OP2, ficha })
          .returning({ id: schema.characters.id })
          .get().id,
    );

    const sql = readFileSync(
      join(PASTA_DAS_MIGRACOES, '0018_reparar_pd_acima_do_maximo.sql'),
      'utf8',
    );
    for (const comando of sql.split('--> statement-breakpoint')) banco.sqlite.exec(comando);

    const ler = (id: string | undefined) =>
      migrarFicha(
        banco.db
          .select({ ficha: schema.characters.ficha })
          .from(schema.characters)
          .where(eq(schema.characters.id, id ?? ''))
          .get()?.ficha,
      );
    expect(ler(idQuebrada)).toMatchObject({ pd: certa.pdMax, pv: certa.pvMax });
    expect(ler(idCerta)).toEqual(certa);
  });

  it('0030 migra POIs destrancar/arrombar e poi_challenges travados para tranca com senha sorteada', () => {
    const banco = emMemoria();
    const mestre = banco.db
      .insert(users)
      .values({ nome: 'Mestre' })
      .returning({ id: users.id })
      .get().id;
    const caso = banco.db
      .insert(campaigns)
      .values({ nome: 'Caso Tranca', criadoPor: mestre, systemId: ID_OP2 })
      .returning({ id: campaigns.id })
      .get().id;
    const mapa = banco.db
      .insert(schema.maps)
      .values({
        campaignId: caso,
        nome: 'Sala',
        imagem: 'mapa:casa',
        largura: 800,
        altura: 600,
        grade: { celula: 50, deslocamentoX: 0, deslocamentoY: 0 },
      })
      .returning({ id: schema.maps.id })
      .get().id;

    // POIs antigos com tipos 'destrancar' e 'arrombar' (forçando o shape legado direto no SQLite).
    banco.sqlite.exec(`
      INSERT INTO pois (id, map_id, numero, nome, x, y, desafio)
      VALUES
        ('poi_destr', '${mapa}', 1, 'Gaveta', 10, 10, '{"tipo":"destrancar","descricao":"Cadeado","dt":8}'),
        ('poi_arrom', '${mapa}', 2, 'Porta', 20, 20, '{"tipo":"arrombar","descricao":"Porta grossa","dt":9}'),
        ('poi_sem_estado', '${mapa}', 3, 'Baú', 25, 25, '{"tipo":"destrancar","descricao":"Sem estado ainda"}'),
        ('poi_hack', '${mapa}', 4, 'Terminal', 30, 30, '{"tipo":"hack","descricao":"PC","dt":7}');
      INSERT INTO poi_challenges (campaign_id, poi_id, estado)
      VALUES
        ('${caso}', 'poi_destr', '{"tipo":"destrancar","tentativasUsadas":6,"tentativasMaximas":6,"progresso":0,"meta":1,"travado":true,"resolvido":false}'),
        ('${caso}', 'poi_arrom', '{"tipo":"arrombar","tentativasUsadas":2,"tentativasMaximas":6,"progresso":5,"meta":10,"travado":false,"resolvido":false}');
    `);

    const sql = readFileSync(join(PASTA_DAS_MIGRACOES, '0030_tranca_nos_pois.sql'), 'utf8');
    for (const comando of sql.split('--> statement-breakpoint')) banco.sqlite.exec(comando);

    const lerPoi = (id: string) =>
      banco.db.select().from(schema.pois).where(eq(schema.pois.id, id)).get();
    const lerEstado = (poiId: string) =>
      banco.db
        .select()
        .from(schema.poiChallenges)
        .where(eq(schema.poiChallenges.poiId, poiId))
        .get()?.estado;

    expect(lerPoi('poi_destr')?.desafio).toEqual({
      tipo: 'tranca',
      descricao: 'Cadeado',
      tranca: {
        dados: { quantidade: 2, faces: 6 },
        tentativasMaximas: 6,
        arrombar: { dt: 8, pa: 10 },
      },
    });
    expect(lerPoi('poi_arrom')?.desafio).toEqual({
      tipo: 'tranca',
      descricao: 'Porta grossa',
      tranca: {
        dados: { quantidade: 2, faces: 6 },
        tentativasMaximas: 6,
        arrombar: { dt: 9, pa: 10 },
      },
    });
    expect(lerPoi('poi_hack')?.desafio).toEqual({
      tipo: 'hack',
      descricao: 'PC',
      dt: 7,
    });

    const estadoDestr = lerEstado('poi_destr');
    expect(estadoDestr).toMatchObject({
      tipo: 'tranca',
      tentativasUsadas: 6,
      emperrada: true,
      progressoArrombar: 0,
      aberta: false,
      historico: [],
    });
    if (estadoDestr?.tipo === 'tranca') {
      expect(estadoDestr.senha).toHaveLength(2);
      for (const n of estadoDestr.senha) {
        expect(n).toBeGreaterThanOrEqual(1);
        expect(n).toBeLessThanOrEqual(6);
      }
    }

    const estadoArrom = lerEstado('poi_arrom');
    expect(estadoArrom).toMatchObject({
      tipo: 'tranca',
      tentativasUsadas: 2,
      emperrada: false,
      progressoArrombar: 5,
      aberta: false,
      historico: [],
    });

    const estadoSem = lerEstado('poi_sem_estado');
    expect(estadoSem).toMatchObject({
      tipo: 'tranca',
      tentativasUsadas: 0,
      emperrada: false,
      progressoArrombar: 0,
      aberta: false,
      historico: [],
    });
    if (estadoSem?.tipo === 'tranca') {
      expect(estadoSem.senha).toHaveLength(2);
    }
  });
});
