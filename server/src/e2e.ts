// Sobe o servidor real num único processo (migrações + seed + Fastify servindo client/dist)
// usando banco SQLite e pasta de uploads temporários para os testes E2E do Playwright (#125, #126).
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { criarApp } from './app.ts';
import { carregarConfig } from './config.ts';
import { abrirBanco, migrar } from './db/index.ts';
import { semear } from './db/seed.ts';

const raiz = join(import.meta.dirname, '../..');
const porta = String(process.env.E2E_PORT ?? 3100);
const pastaClient = join(raiz, 'client/dist');

if (!existsSync(pastaClient)) {
  console.error('client/dist não encontrado. Rode `pnpm build` antes dos testes E2E.');
  process.exit(1);
}

const pastaTemp = mkdtempSync(join(tmpdir(), 'membrana-e2e-'));
const config = carregarConfig({
  NODE_ENV: 'production',
  PORT: porta,
  HOST: '127.0.0.1',
  LOG_LEVEL: 'error',
  BASE_URL: `http://localhost:${porta}`,
  SESSION_SECRET: 'segredo-e2e-com-mais-de-trinta-e-dois-caracteres-membrana',
  DATABASE_PATH: join(pastaTemp, 'membrana.db'),
  UPLOADS_DIR: join(pastaTemp, 'uploads'),
});

const { db, sqlite } = abrirBanco(config.DATABASE_PATH);
migrar(db);
semear(db);

const app = await criarApp({ config, db });

function limpar() {
  try {
    rmSync(pastaTemp, { recursive: true, force: true });
  } catch {
    // No Windows, o SQLite pode demorar alguns milissegundos para liberar o arquivo.
  }
}

let encerrando = false;
function encerrar() {
  if (encerrando) return;
  encerrando = true;
  const limite = setTimeout(() => {
    try {
      sqlite.close();
    } catch {
      // já fechado
    }
    limpar();
    process.exit(0);
  }, 1500);
  limite.unref();

  app.server.closeAllConnections();
  void app
    .close()
    .catch(() => undefined)
    .finally(() => {
      clearTimeout(limite);
      try {
        sqlite.close();
      } catch {
        // já fechado
      }
      limpar();
      process.exit(0);
    });
}

for (const sinal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(sinal, encerrar);
}
process.stdin.resume();
process.stdin.once('end', encerrar);

await app.listen({ port: config.PORT, host: config.HOST });
