// Global setup do Playwright: sobe o servidor E2E (`server/src/e2e.ts`) antes da suíte e encerra
// fechando o stdin do processo filho no teardown (funciona de forma limpa no Windows e no Linux).
import { spawn } from 'node:child_process';
import { join } from 'node:path';

const PORTA = Number(process.env.E2E_PORT ?? 3100);
const HEALTH_URL = `http://localhost:${String(PORTA)}/health`;

async function servidorDePe(): Promise<boolean> {
  try {
    const res = await fetch(HEALTH_URL);
    return res.ok;
  } catch {
    return false;
  }
}

async function aguardarHealth(prazoMs: number) {
  const inicio = Date.now();
  while (Date.now() - inicio < prazoMs) {
    if (await servidorDePe()) return;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`Servidor E2E não respondeu em ${HEALTH_URL} após ${String(prazoMs)}ms.`);
}

export default async function globalSetup() {
  if (!process.env.CI && (await servidorDePe())) {
    return;
  }

  const raiz = join(import.meta.dirname, '..');
  const filho = spawn(process.execPath, [join(raiz, 'server/src/e2e.ts')], {
    cwd: raiz,
    env: { ...process.env, E2E_PORT: String(PORTA) },
    stdio: ['pipe', 'inherit', 'inherit'],
  });

  const saida = new Promise<void>((resolve) => {
    filho.once('exit', () => {
      resolve();
    });
  });

  try {
    await aguardarHealth(30_000);
  } catch (erro) {
    filho.stdin.end();
    filho.kill();
    throw erro;
  }

  return async () => {
    if (filho.exitCode !== null) return;
    filho.stdin.end();
    const resultado = await Promise.race([
      saida.then(() => 'saiu' as const),
      new Promise<'tempo'>((resolve) =>
        setTimeout(() => {
          resolve('tempo');
        }, 3000),
      ),
    ]);
    if (resultado === 'tempo') {
      filho.kill('SIGTERM');
      await Promise.race([saida, new Promise((r) => setTimeout(r, 1000))]);
    }
  };
}
