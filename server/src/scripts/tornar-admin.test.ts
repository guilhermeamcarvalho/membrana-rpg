import { describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { users } from '../db/schema.ts';
import { bancoDeTeste } from '../teste/apoio.ts';
import { marcarAdmin } from './tornar-admin.ts';

function comMarta() {
  const { db, sqlite } = bancoDeTeste();
  db.insert(users).values({ nome: 'Marta', email: 'marta@exemplo.com' }).run();
  const admin = () =>
    db.select({ admin: users.admin }).from(users).where(eq(users.email, 'marta@exemplo.com')).get()
      ?.admin;
  return { db, sqlite, admin };
}

describe('tornar-admin', () => {
  it('marca a conta pelo e-mail (sem caixa nem espaços) e devolve o nome', () => {
    const { db, sqlite, admin } = comMarta();
    expect(admin()).toBe(false);
    expect(marcarAdmin(db, ' MARTA@exemplo.com ', true)).toBe('Marta');
    expect(admin()).toBe(true);
    sqlite.close();
  });

  it('com --tirar, desmarca', () => {
    const { db, sqlite, admin } = comMarta();
    marcarAdmin(db, 'marta@exemplo.com', true);
    expect(marcarAdmin(db, 'marta@exemplo.com', false)).toBe('Marta');
    expect(admin()).toBe(false);
    sqlite.close();
  });

  it('e-mail sem conta devolve null e não marca ninguém', () => {
    const { db, sqlite, admin } = comMarta();
    expect(marcarAdmin(db, 'ninguem@exemplo.com', true)).toBeNull();
    expect(admin()).toBe(false);
    sqlite.close();
  });
});
