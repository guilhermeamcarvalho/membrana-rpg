// Marca (ou desmarca) uma conta como administradora do servidor: ela passa a ver a página /admin.
// Só por aqui, no servidor: nada no app dá esse poder a ninguém.
//
//   pnpm --filter @membrana/server tornar-admin marta@exemplo.com
//   pnpm --filter @membrana/server tornar-admin marta@exemplo.com --tirar
//
// A pessoa precisa ter conta com esse e-mail. A mudança vale no próximo carregamento da página.
import { eq } from 'drizzle-orm';
import { caminhoDoBanco } from '../config.ts';
import { abrirBanco, type Banco } from '../db/index.ts';
import { users } from '../db/schema.ts';

/** Liga ou desliga o administrador. Devolve o nome da pessoa, ou null se o e-mail não existe. */
export function marcarAdmin(db: Banco, emailBruto: string, admin: boolean): string | null {
  const email = emailBruto.trim().toLowerCase();
  const [conta] = db
    .update(users)
    .set({ admin })
    .where(eq(users.email, email))
    .returning({ nome: users.nome })
    .all();
  return conta ? conta.nome : null;
}

// Só roda como script, não quando importado pelos testes.
if (import.meta.main) {
  const argumentos = process.argv.slice(2);
  const tirar = argumentos.includes('--tirar');
  const email = argumentos.find((a) => !a.startsWith('--'));
  if (!email) {
    console.error('Uso: pnpm --filter @membrana/server tornar-admin <e-mail> [--tirar]');
    process.exit(1);
  }
  const { db, sqlite } = abrirBanco(caminhoDoBanco());
  try {
    const nome = marcarAdmin(db, email, !tirar);
    if (nome === null) {
      console.error(`Nenhuma conta com o e-mail ${email}.`);
      process.exitCode = 1;
    } else if (tirar) {
      console.log(`${nome} (${email}) não é mais administrador.`);
    } else {
      console.log(`${nome} (${email}) agora é administrador: a página /admin aparece no menu.`);
    }
  } finally {
    sqlite.close();
  }
}
