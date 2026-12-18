// Interações universais de itens na mesa (issue 242): Task 1 — mostrar item no chat e registro.
import { afterEach, describe, expect, it } from 'vitest';
import {
  fichaDoDavi,
  ID_OP2,
  ITENS_PRONTOS,
  migrarFicha,
  projetarEventos,
  projetarRegistro,
  type FichaOp2,
  type ItemDaFicha,
} from '@membrana/shared';
import { eq } from 'drizzle-orm';
import { characters, memberships, sessionLog } from '../db/schema.ts';
import { bancoDeTeste, casoDeTeste } from '../teste/apoio.ts';
import type { ResultadoDoComando } from './Mesa.ts';
import { Mesas } from './mesas.ts';

const bancos: { close: () => void }[] = [];
afterEach(() => {
  for (const banco of bancos.splice(0)) banco.close();
});

function pronto(nome: string, id: string, extra: Partial<ItemDaFicha> = {}): ItemDaFicha {
  const item = ITENS_PRONTOS.find((i) => i.nome === nome);
  if (!item) throw new Error(`sem ${nome}`);
  return { id, ...item, ...extra };
}

function montar() {
  const { db, sqlite } = bancoDeTeste();
  const pessoas = casoDeTeste({ db });
  const mesas = new Mesas(db);
  bancos.push({
    close: () => {
      mesas.salvarTudo();
      sqlite.close();
    },
  });

  const ficha = (id: string) =>
    migrarFicha(db.select().from(characters).where(eq(characters.id, id)).get()?.ficha);
  const mudar = (id: string, mudanca: Partial<FichaOp2>) => {
    db.update(characters)
      .set({ ficha: { ...ficha(id), ...mudanca } })
      .where(eq(characters.id, id))
      .run();
  };

  const chave: ItemDaFicha = {
    id: 'chave_porao',
    nome: 'Chave enferrujada',
    categoria: 'Pista',
    descricao: 'Abre o cadeado do porão antigo.',
    espacos: 0,
  };
  mudar(pessoas.davi, { itens: [chave, pronto('Lanterna', 'lanterna')] });

  const { id: eva } = db
    .insert(characters)
    .values({
      ownerId: pessoas.caio.id,
      campaignId: pessoas.caso,
      systemId: ID_OP2,
      ficha: {
        ...fichaDoDavi(),
        nome: 'Eva',
        itens: [{ id: 'diario', nome: 'Diário', descricao: 'Páginas arrancadas.', espacos: 1 }],
      },
    })
    .returning({ id: characters.id })
    .get();
  db.update(memberships)
    .set({ characterId: eva })
    .where(eq(memberships.userId, pessoas.caio.id))
    .run();

  const mesa = mesas.obter(pessoas.caso);
  return { db, mesa, ficha, eva, ...pessoas };
}

function ok(r: ResultadoDoComando) {
  if (!r.ok) throw new Error(`recusado: ${r.motivo}`);
  return r;
}

function motivo(r: ResultadoDoComando): string {
  if (r.ok) throw new Error('era para recusar');
  return r.motivo;
}

describe('item.share (issue 242)', () => {
  it('jogador compartilha item narrativo, grava no log e projeta para outros jogadores', () => {
    const { db, mesa, ana, bia, caio, davi, eva } = montar();
    const res = ok(mesa.aplicar(bia, { type: 'item.share', itemId: 'chave_porao' }));
    const ev = res.eventos.find((e) => e.type === 'item.shared');
    if (ev?.type !== 'item.shared') throw new Error('faltou item.shared');
    expect(ev).toMatchObject({
      type: 'item.shared',
      autorId: bia.id,
      personagemId: davi,
      personagemNome: 'Davi Rocha',
      item: {
        id: 'chave_porao',
        nome: 'Chave enferrujada',
        categoria: 'Pista',
        descricao: 'Abre o cadeado do porão antigo.',
        espacos: 0,
      },
    });

    const linhas = db.select().from(sessionLog).all();
    expect(linhas.some((l) => l.tipo === 'item.shared')).toBe(true);

    const paraCaio = { id: caio.id, papel: 'jogador' as const, personagemId: eva };
    expect(projetarEventos(paraCaio, [ev], res.antes, res.depois)).toEqual([ev]);
    expect(projetarRegistro(paraCaio, [ev])).toEqual([ev]);

    const paraAna = { id: ana.id, papel: 'mestre' as const, personagemId: null };
    expect(projetarRegistro(paraAna, [ev])).toEqual([ev]);
  });

  it('mestre compartilha item de qualquer personagem', () => {
    const { mesa, ana, eva } = montar();
    const res = ok(mesa.aplicar(ana, { type: 'item.share', personagemId: eva, itemId: 'diario' }));
    const ev = res.eventos.find((e) => e.type === 'item.shared');
    expect(ev).toMatchObject({
      type: 'item.shared',
      autorId: ana.id,
      personagemId: eva,
      personagemNome: 'Eva',
      item: { id: 'diario', nome: 'Diário' },
    });
  });

  it('recusa compartilhar item de outro jogador ou inexistente', () => {
    const { mesa, bia, eva } = montar();
    expect(
      motivo(mesa.aplicar(bia, { type: 'item.share', personagemId: eva, itemId: 'diario' })),
    ).toBe('Só quem joga com este personagem pode agir por ele.');
    expect(motivo(mesa.aplicar(bia, { type: 'item.share', itemId: 'inexistente' }))).toBe(
      'Esse item não está na ficha.',
    );
  });
});
