import { afterEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { migrarFicha } from '@membrana/shared';
import { characters } from '../db/schema.ts';
import { bancoDeTeste, casoDeTeste } from '../teste/apoio.ts';
import { Mesas } from './mesas.ts';

const bancos: { close: () => void }[] = [];
afterEach(() => {
  for (const banco of bancos.splice(0)) banco.close();
});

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
  return { db, mesas, mesa: mesas.obter(pessoas.caso), ...pessoas };
}

describe('ações de grupo do mestre (#96)', () => {
  it('group.requestTest emite group.testRequested para todos os jogadores', () => {
    const { mesa, ana } = montar();
    const res = mesa.aplicar(
      { id: ana.id },
      { type: 'group.requestTest', periciaId: 'percepcao', dt: 10 },
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.eventos).toHaveLength(1);
    expect(res.eventos[0]).toMatchObject({
      type: 'group.testRequested',
      autorId: ana.id,
      periciaId: 'percepcao',
      dt: 10,
    });
  });

  it('jogador não pode executar group.requestTest nem group.adjustPd', () => {
    const { mesa, bia } = montar();
    const r1 = mesa.aplicar(
      { id: bia.id },
      { type: 'group.requestTest', periciaId: 'percepcao', dt: 7 },
    );
    expect(r1.ok).toBe(false);
    const r2 = mesa.aplicar({ id: bia.id }, { type: 'group.adjustPd', modo: 'd4' });
    expect(r2.ok).toBe(false);
  });

  it('group.adjustPd aplica dano emocional (-d4 PD) e descanso (+2 PD) nas fichas reais do grupo', () => {
    const { db, mesa, ana, davi } = montar();

    const lerPd = () => {
      const linha = db
        .select({ ficha: characters.ficha })
        .from(characters)
        .where(eq(characters.id, davi))
        .get();
      return linha?.ficha as { pd: number; pdMax: number };
    };

    const { pd: inicial, pdMax } = lerPd();
    const dano = mesa.aplicar({ id: ana.id }, { type: 'group.adjustPd', modo: 'd4' });
    expect(dano.ok).toBe(true);
    const aposDano = lerPd().pd;
    expect(aposDano).toBeLessThan(inicial);
    expect(aposDano).toBeGreaterThanOrEqual(inicial - 4);

    const descanso = mesa.aplicar({ id: ana.id }, { type: 'group.adjustPd', modo: 'descanso' });
    expect(descanso.ok).toBe(true);
    expect(lerPd().pd).toBe(Math.min(pdMax, aposDano + 2));
  });

  it('descanso com o PD cheio não passa do máximo: a ficha continua válida', () => {
    const { db, mesa, ana, davi } = montar();
    const ficha = () =>
      db.select({ ficha: characters.ficha }).from(characters).where(eq(characters.id, davi)).get()
        ?.ficha;
    const { pdMax } = migrarFicha(ficha());
    db.update(characters)
      .set({ ficha: { ...migrarFicha(ficha()), pd: pdMax } })
      .where(eq(characters.id, davi))
      .run();

    const descanso = mesa.aplicar({ id: ana.id }, { type: 'group.adjustPd', modo: 'descanso' });

    expect(descanso.ok).toBe(true);
    expect(migrarFicha(ficha()).pd).toBe(pdMax);
  });
});
