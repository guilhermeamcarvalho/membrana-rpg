// Sobe o servidor real num único processo (migrações + seed + Fastify servindo client/dist)
// usando banco SQLite e pasta de uploads temporários para os testes E2E do Playwright (#125, #126).
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { criarApp } from './app.ts';
import { carregarConfig } from './config.ts';
import { abrirBanco, migrar } from './db/index.ts';
import { semear } from './db/seed.ts';
import { marcarAdmin } from './scripts/tornar-admin.ts';
import { rngCripto, type Rng } from '@membrana/shared';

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

// Dados viciados, só aqui (#199): o teste põe na fila as faces que quer tirar, e o sorteio as usa
// antes de voltar ao criptográfico. Cada face vira o número do meio da faixa dela em `rolarFaces`.
const fila: number[] = [];
const cripto = rngCripto();
const sorteio: Rng = () => fila.shift() ?? cripto();

const app = await criarApp({ config, db, sorteio });

app.post('/e2e/dados', (request, reply) => {
  const corpo = request.body as { dados?: unknown };
  const dados = Array.isArray(corpo.dados) ? (corpo.dados as unknown[]) : null;
  const validos = dados?.every((d) => {
    const { valor, faces } = (d ?? {}) as { valor?: unknown; faces?: unknown };
    return (
      Number.isInteger(faces) &&
      Number.isInteger(valor) &&
      (faces as number) >= 2 &&
      (valor as number) >= 1 &&
      (valor as number) <= (faces as number)
    );
  });
  if (!dados || !validos)
    return reply.status(400).send({ erro: 'Mande { dados: [{ valor, faces }] }.' });
  fila.length = 0;
  for (const d of dados as { valor: number; faces: number }[]) {
    fila.push((d.valor - 0.5) / d.faces);
  }
  return { naFila: fila.length };
});

// O mesmo que o script tornar-admin faz no servidor de verdade: marca a conta pelo e-mail.
app.post('/e2e/admin', (request, reply) => {
  const { email } = (request.body ?? {}) as { email?: unknown };
  if (typeof email !== 'string') return reply.status(400).send({ erro: 'Mande { email }.' });
  const nome = marcarAdmin(db, email, true);
  return nome === null ? reply.status(404).send({ erro: 'Sem conta.' }) : { nome };
});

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
