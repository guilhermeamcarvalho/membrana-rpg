// Helpers compartilhados pelos testes E2E (#125, #126): criação de contextos isolados por IP
// (para cada usuário de teste ter sua própria janela de rate-limit), geração de PNG real para
// upload de mapa e registro de todo o tráfego Socket.IO (long-polling HTTP e WebSocket).
import { deflateSync } from 'node:zlib';
import type {
  APIRequestContext,
  Browser,
  BrowserContext,
  BrowserContextOptions,
  Page,
} from '@playwright/test';
import { expect } from '@playwright/test';

let contador = 1;

export function proximoEmail(prefixo: string): string {
  const n = contador++;
  return `${prefixo}.${String(n)}.${String(Date.now())}@membrana.teste`;
}

export function proximoIp(): string {
  const n = contador++;
  const c = Math.floor(n / 200) % 250;
  const d = (n % 200) + 10;
  return `10.123.${String(c)}.${String(d)}`;
}

/** Cria um contexto de navegador com IP lógico próprio (evita 429 no rate-limit de login/cadastro). */
export async function novoContexto(
  browser: Browser,
  opcoes: BrowserContextOptions = {},
): Promise<BrowserContext> {
  return browser.newContext({
    ...opcoes,
    extraHTTPHeaders: {
      ...opcoes.extraHTTPHeaders,
      'x-forwarded-for': proximoIp(),
    },
  });
}

/**
 * Registra tudo que a mesa recebe pelo Socket.IO — tanto respostas HTTP de long-polling
 * (`/socket.io/`) quanto frames de texto de WebSocket após o upgrade.
 */
export function capturarTrafegoMesa(page: Page): string[] {
  const pacotes: string[] = [];
  page.on('websocket', (ws) => {
    ws.on('framereceived', (evento) => {
      if (typeof evento.payload === 'string') {
        pacotes.push(evento.payload);
      }
    });
  });
  page.on('response', (res) => {
    if (!res.url().includes('/socket.io/')) return;
    void res
      .text()
      .then((corpo) => {
        if (corpo) pacotes.push(corpo);
      })
      .catch(() => undefined);
  });
  return pacotes;
}

/** Cadastra uma conta pelo formulário real `/criar-conta` (e espera sair da página de cadastro). */
export async function cadastrarPelaTela(
  page: Page,
  { nome, email, senha, voltar }: { nome: string; email: string; senha: string; voltar?: string },
) {
  const destino = voltar ? `/criar-conta?voltar=${encodeURIComponent(voltar)}` : '/criar-conta';
  await page.goto(destino);
  await page.getByLabel('Nome que aparece na mesa').fill(nome);
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel('Senha', { exact: true }).fill(senha);
  await page.getByLabel('Confirmar senha', { exact: true }).fill(senha);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Criar conta' }).click();
}

/** Preenche os 5 passos da criação guiada de personagem a partir de `/personagens/novo`. */
export async function criarPersonagemGuiado(page: Page, { nome }: { nome: string }) {
  // Passo 1 · Perfil
  await page.getByRole('heading', { name: 'Que tipo de sobrevivente', level: 1 }).waitFor();
  await page.getByRole('radio', { name: /Executor/ }).check();
  await page.getByRole('button', { name: /^Próximo/ }).click();

  // Passo 2 · Ocupação
  await page.getByRole('heading', { name: 'O que fazia antes disso', level: 1 }).waitFor();
  await page.getByRole('radio', { name: /Técnico/ }).check();
  await page.getByRole('button', { name: /^Próximo/ }).click();

  // Passo 3 · Atributos (5 passos: Físico +2 -> d8, Mente +2 -> d8, Emoção +1 -> d6)
  await page.getByRole('heading', { name: 'Do que é feito', level: 1 }).waitFor();
  await page.getByRole('button', { name: 'Subir Físico' }).click();
  await page.getByRole('button', { name: 'Subir Físico' }).click();
  await page.getByRole('button', { name: 'Subir Mente' }).click();
  await page.getByRole('button', { name: 'Subir Mente' }).click();
  await page.getByRole('button', { name: 'Subir Emoção' }).click();
  await page.getByRole('button', { name: /^Próximo/ }).click();

  // Passo 4 · Perícias (sobe Máquinas e Luta até d8)
  await page.getByRole('heading', { name: 'O que sabe fazer', level: 1 }).waitFor();
  await page.getByRole('button', { name: 'Subir Máquinas' }).click();
  await page.getByRole('button', { name: 'Subir Máquinas' }).click();
  await page.getByRole('button', { name: 'Subir Luta' }).click();
  await page.getByRole('button', { name: 'Subir Luta' }).click();
  await page.getByRole('button', { name: 'Subir Percepção' }).click();
  await page.getByRole('button', { name: 'Subir Percepção' }).click();
  await page.getByRole('button', { name: 'Subir Vigor' }).click();
  await page.getByRole('button', { name: /^Próximo/ }).click();

  // Passo 5 · Toques finais
  await page.getByRole('heading', { name: 'Os toques finais', level: 1 }).waitFor();
  await page.locator('.criar-corpo input[placeholder="Bianca Moreira"]').fill(nome);
  await page.getByRole('button', { name: 'Criar personagem' }).click();
  await page.getByRole('heading', { name: nome, level: 1 }).waitFor();
}

/** Gera um PNG RGB válido (sem dependência externa) para testar o upload real de mapas. */
function crc32(dados: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of dados) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) {
      crc = (crc & 1) !== 0 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunkPng(tipo: string, dados: Buffer): Buffer {
  const tamanho = Buffer.alloc(4);
  tamanho.writeUInt32BE(dados.length, 0);
  const nome = Buffer.from(tipo, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([nome, dados])), 0);
  return Buffer.concat([tamanho, nome, dados, crcBuf]);
}

export function gerarPng(largura = 640, altura = 480): Buffer {
  const assinatura = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(largura, 0);
  ihdr.writeUInt32BE(altura, 4);
  ihdr[8] = 8; // 8 bits por canal
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  // Cada linha começa com o byte de filtro (0) seguido de largura * 3 bytes RGB.
  const stride = 1 + largura * 3;
  const bruto = Buffer.alloc(stride * altura);
  for (let y = 0; y < altura; y++) {
    const base = y * stride;
    bruto[base] = 0;
    for (let x = 0; x < largura; x++) {
      const p = base + 1 + x * 3;
      bruto[p] = 28;
      bruto[p + 1] = 32;
      bruto[p + 2] = 44;
    }
  }

  const idat = deflateSync(bruto);
  return Buffer.concat([
    assinatura,
    chunkPng('IHDR', ihdr),
    chunkPng('IDAT', idat),
    chunkPng('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Dados viciados (#199): as próximas rolagens do servidor de teste tiram estas faces, na ordem
 * (num teste da ficha: atributo, perícia e extras). Só existe no `server/src/e2e.ts`.
 */
export async function viciarDados(
  request: APIRequestContext,
  dados: readonly { valor: number; faces: number }[],
) {
  const r = await request.post('/e2e/dados', { data: { dados } });
  if (!r.ok()) throw new Error(`Não deu para viciar os dados: ${await r.text()}`);
}

/** Troca partes da ficha do personagem pela API (o dono ou o mestre do caso). */
export async function ajustarFicha(
  request: APIRequestContext,
  personagemId: string,
  mudar: (ficha: Record<string, unknown>) => Record<string, unknown>,
) {
  const atual = await request.get(`/api/personagens/${personagemId}`);
  if (!atual.ok()) throw new Error(`Ficha não encontrada: ${await atual.text()}`);
  const { personagem } = (await atual.json()) as {
    personagem: { ficha: Record<string, unknown> };
  };
  const r = await request.put(`/api/personagens/${personagemId}`, {
    data: { ficha: mudar(personagem.ficha) },
  });
  if (!r.ok()) throw new Error(`Não deu para salvar a ficha: ${await r.text()}`);
}

/** PV e PD atuais do personagem, pela API. */
export async function recursosDaFicha(request: APIRequestContext, personagemId: string) {
  const r = await request.get(`/api/personagens/${personagemId}`);
  const { personagem } = (await r.json()) as { personagem: { ficha: { pv: number; pd: number } } };
  return { pv: personagem.ficha.pv, pd: personagem.ficha.pd };
}

interface NoDoKonva {
  id(): string;
  getAbsolutePosition(): { x: number; y: number };
}
interface PalcoDoKonva {
  container(): { getBoundingClientRect(): { left: number; top: number } };
  find(seletor: string | ((no: NoDoKonva) => boolean)): NoDoKonva[];
}

/** Quantos pontos de interesse estão desenhados no palco agora. */
export async function pontosNoPalco(page: Page): Promise<number> {
  return page.evaluate(() => {
    const konva = (globalThis as unknown as { Konva?: { stages: PalcoDoKonva[] } }).Konva;
    return (konva?.stages ?? []).reduce(
      (n, palco) => n + palco.find('.ponto-de-interesse').length,
      0,
    );
  });
}

/** Onde está, na tela, o primeiro token do palco (o grupo do token leva o id `tok_...`). */
export async function posicaoDoPrimeiroToken(page: Page): Promise<{ x: number; y: number }> {
  const alvo = await page.waitForFunction(() => {
    const konva = (globalThis as unknown as { Konva?: { stages: PalcoDoKonva[] } }).Konva;
    for (const palco of konva?.stages ?? []) {
      const [no] = palco.find((n) => n.id().startsWith('tok_'));
      if (!no) continue;
      const caixa = palco.container().getBoundingClientRect();
      const p = no.getAbsolutePosition();
      return { x: caixa.left + p.x, y: caixa.top + p.y };
    }
    return null;
  });
  return (await alvo.jsonValue()) as { x: number; y: number };
}

/**
 * Clica no marcador de um ponto de interesse no palco (Konva desenha no canvas, sem DOM): acha o
 * grupo `.ponto-de-interesse` e converte a posição dele para a tela.
 */
export async function clicarNoPoi(page: Page, indice = 0) {
  const alvo = await page.waitForFunction((i) => {
    const konva = (globalThis as unknown as { Konva?: { stages: PalcoDoKonva[] } }).Konva;
    for (const palco of konva?.stages ?? []) {
      const no = palco.find('.ponto-de-interesse')[i];
      if (!no) continue;
      const caixa = palco.container().getBoundingClientRect();
      const p = no.getAbsolutePosition();
      return { x: caixa.left + p.x, y: caixa.top + p.y };
    }
    return null;
  }, indice);
  const { x, y } = (await alvo.jsonValue()) as { x: number; y: number };
  await page.mouse.click(x, y);
}

/** Abre o Escudo do mestre com todos os cards abertos (eles começam fechados). */
export async function abrirEscudoComCards(page: Page, campanhaId: string) {
  await page.goto(`/campanhas/${campanhaId}/escudo`);
  await expect(page.getByRole('button', { name: 'Mover Grupo' })).toBeVisible();
  const fechados = page.locator('.escudo-cabeca [aria-expanded="false"]');
  while ((await fechados.count()) > 0) await fechados.first().click();
}

/**
 * Pela tela do Escudo do mestre: cria o ponto de interesse, as informações por perícia e a tranca
 * de um modelo pronto. Devolve a senha sorteada, como o mestre a lê na tela.
 */
export async function criarPoiComTrancaPelaTela(
  page: Page,
  campanhaId: string,
  {
    nome,
    informacoes,
    modeloDeTranca,
  }: {
    nome: string;
    informacoes: readonly { periciaId: string; dt: number; texto: string }[];
    /** O nome do modelo em OBSTACULOS_OP2, como "Gaveta, cadeado barato". */
    modeloDeTranca: string;
  },
): Promise<number[]> {
  await abrirEscudoComCards(page, campanhaId);
  await page.getByRole('button', { name: 'Adicionar ponto' }).click();
  const modal = page.getByRole('dialog', { name: 'Novo ponto de interesse' });
  await modal.getByLabel('Nome do ponto de interesse').fill(nome);
  await modal.getByRole('button', { name: 'Criar ponto' }).click();
  await page.getByRole('button', { name: `Editar ${nome}` }).click();

  for (const info of informacoes) {
    await page.getByLabel('Perícia da informação').selectOption(info.periciaId);
    await page.getByLabel('DT', { exact: true }).fill(String(info.dt));
    await page.getByLabel('O que descobrem').fill(info.texto);
    await page.getByRole('button', { name: '+ Info' }).click();
    await page.getByText(info.texto).waitFor();
  }

  const modelo = page.getByLabel('Modelo pronto de tranca');
  const opcao = modelo.locator('option', { hasText: modeloDeTranca });
  await modelo.selectOption((await opcao.getAttribute('value')) ?? '');
  await page.getByRole('button', { name: '+ Adicionar tranca' }).click();

  const senha = page.locator('.escudo-tranca-senha');
  await senha.waitFor();
  return (await senha.innerText()).split('·').map((n) => Number(n.trim()));
}

/**
 * As ferramentas do mestre ficam em grupos na barra da mesa (issue 245): abre o submenu do grupo e
 * clica na ferramenta.
 */
export async function abrirFerramentaDoMestre(page: Page, grupo: string, rotulo: string) {
  await page.getByRole('button', { name: new RegExp(`^${grupo}`) }).click();
  await page.getByRole('group', { name: grupo }).getByRole('button', { name: rotulo }).click();
}
