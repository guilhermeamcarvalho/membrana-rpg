// Rota de demonstração (/api/auth/demo): cria sob demanda as contas já cadastradas (um Mestre e
// quatro Jogadores) e o caso pronto para testar o sistema inteiro, localmente ou em produção.
// Controlado por `MODO_DEMO`. O caso em si fica em demo-caso.ts.
import { eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Banco } from '../../db/index.ts';
import { campaigns, identities, users } from '../../db/schema.ts';
import { semear } from '../../db/seed.ts';
import { ErroDaApi, validar } from '../erros.ts';
import {
  apagarCasoDemo,
  casoDemoDesatualizado,
  ID_CAMPANHA_DEMO,
  semearCasoDemo,
  type ChaveDoJogadorDemo,
  type Transacao,
} from './demo-caso.ts';
import { gerarHash } from './senha.ts';
import { buscarUsuario, criarSessao, gravarCookie } from './sessao.ts';

export { ID_CAMPANHA_DEMO, PERSONAGENS_DEMO } from './demo-caso.ts';

export const SENHA_DEMO = 'demo-membrana-2026';

export type ChaveDaContaDemo = 'mestre' | ChaveDoJogadorDemo;

export interface ContaDemo {
  chave: ChaveDaContaDemo;
  id: string;
  nome: string;
  email: string;
  papel: 'mestre' | 'jogador';
  descricao: string;
  /** Com quem a conta joga; o mestre, com ninguém. */
  personagem: string | null;
}

const jogadorDemo = (numero: 1 | 2 | 3 | 4, personagem: string, descricao: string): ContaDemo => {
  const sufixo = numero === 1 ? '' : String(numero);
  return {
    chave: `jogador${sufixo}` as ChaveDoJogadorDemo,
    id: `usr_demo_jogador${sufixo}`,
    nome: numero === 1 ? 'Jogador Demo' : `Jogador Demo ${String(numero)}`,
    email: `jogador${sufixo}@demo.membrana.app`,
    papel: 'jogador',
    descricao,
    personagem,
  };
};

export const CONTAS_DEMO: readonly ContaDemo[] = [
  {
    chave: 'mestre',
    id: 'usr_demo_mestre',
    nome: 'Mestre Demo',
    email: 'mestre@demo.membrana.app',
    papel: 'mestre',
    descricao:
      'Controla o caso: Escudo com ameaças, relógios e segredos, dois mapas com breu e névoa, salas, pontos de interesse, pistas e o combate.',
    personagem: null,
  },
  jogadorDemo(
    1,
    'Clara Mendes',
    'Analista (Acadêmica), nível 1: faca e colete leve. Tem o recorte de jornal já apresentado.',
  ),
  jogadorDemo(
    2,
    'Rafael Torres',
    'Executor (Policial), nível 3, ferido e com Ímpeto: pistola, cassetete e escudo para Bloquear.',
  ),
  jogadorDemo(
    3,
    'Bia Okada',
    'Vigilante (Atleta), nível 2, Perturbada e abalada: escopeta (Dispersa) e rifle de longo alcance.',
  ),
  jogadorDemo(
    4,
    'Joaquim Vidal',
    'Analista (Ocultista), nível 2, sangrando: bordão (arma Longa), arco e Ocultismo d8.',
  ),
] as const;

const esquemaEntrarDemo = z.object({
  conta: z.enum(['mestre', 'jogador', 'jogador2', 'jogador3', 'jogador4']),
  manter: z.boolean().default(true),
});

let hashDemo: Promise<string> | undefined;
function obterHashDemo(): Promise<string> {
  hashDemo ??= gerarHash(SENHA_DEMO);
  return hashDemo;
}

function garantirUsuarioDemo(
  tx: Transacao,
  conta: ContaDemo,
  senhaHash: string,
  agora: Date,
): string {
  const existente = tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, conta.email))
    .get();
  const userId = existente?.id ?? conta.id;
  if (!existente) {
    tx.insert(users)
      .values({
        id: userId,
        nome: conta.nome,
        email: conta.email,
        emailConfirmadoEm: agora,
      })
      .onConflictDoNothing()
      .run();
  }
  tx.insert(identities)
    .values({
      userId,
      provedor: 'email',
      idExterno: conta.email,
      senhaHash,
    })
    .onConflictDoNothing()
    .run();
  return userId;
}

/**
 * Garante as contas demo e o caso de demonstração completo (demo-caso.ts). Pode rodar quantas vezes
 * quiser sem duplicar dados: o caso só é semeado quando não existe.
 */
export async function garantirAmbienteDemo(db: Banco): Promise<Record<ChaveDaContaDemo, string>> {
  semear(db);
  const senhaHash = await obterHashDemo();
  const agora = new Date();

  return db.transaction((tx) => {
    const ids = Object.fromEntries(
      CONTAS_DEMO.map((conta) => [conta.chave, garantirUsuarioDemo(tx, conta, senhaHash, agora)]),
    ) as Record<ChaveDaContaDemo, string>;

    const campanhaExiste = tx
      .select({ id: campaigns.id })
      .from(campaigns)
      .where(eq(campaigns.id, ID_CAMPANHA_DEMO))
      .get();
    if (!campanhaExiste) semearCasoDemo(tx, ids, agora);

    return ids;
  });
}

export async function resetarAmbienteDemo(app: FastifyInstance): Promise<void> {
  app.mesas.descartar(ID_CAMPANHA_DEMO);
  app.db.transaction((tx) => {
    apagarCasoDemo(tx);
  });
  await garantirAmbienteDemo(app.db);
}

export function rotasDeDemo(app: FastifyInstance) {
  // Ao subir, troca o caso de uma versão anterior da demo pelo atual: quem entra pela tela
  // normal (/entrar) com uma conta demo também encontra o caso com todos os personagens.
  app.addHook('onReady', async () => {
    if (app.config.MODO_DEMO && casoDemoDesatualizado(app.db)) await resetarAmbienteDemo(app);
  });

  const porIp = app.createRateLimit({
    max: 20,
    timeWindow: 60_000,
    keyGenerator: (request) => `demo:ip:${request.ip}`,
  });

  function exigirDemo(): Promise<void> {
    if (!app.config.MODO_DEMO) {
      throw new ErroDaApi(
        404,
        'DEMO_DESLIGADA',
        'O modo de demonstração está desativado neste servidor.',
      );
    }
    return Promise.resolve();
  }

  async function limitarDemo(request: FastifyRequest) {
    const r = await porIp(request);
    if (!r.isAllowed && r.isExceeded) {
      throw new ErroDaApi(429, 'MUITAS_TENTATIVAS', 'Muitos acessos seguidos. Espere 1 minuto.');
    }
  }

  app.get('/auth/demo', { preHandler: exigirDemo }, () => ({
    habilitado: true,
    campanhaId: ID_CAMPANHA_DEMO,
    contas: CONTAS_DEMO.map(({ chave, nome, email, papel, descricao, personagem }) => ({
      chave,
      nome,
      email,
      senha: SENHA_DEMO,
      papel,
      descricao,
      personagem,
    })),
  }));

  app.post('/auth/demo', { preHandler: [exigirDemo, limitarDemo] }, async (request, reply) => {
    const dados = validar(esquemaEntrarDemo, request.body);
    // Caso semeado por uma versão anterior da demo: recria antes de entrar.
    if (casoDemoDesatualizado(app.db)) await resetarAmbienteDemo(app);
    const ids = await garantirAmbienteDemo(app.db);
    const userId = ids[dados.conta];
    const usuario = buscarUsuario(app.db, userId);
    if (!usuario) {
      throw new ErroDaApi(500, 'DEMO_INDISPONIVEL', 'Não deu para preparar a conta demo.');
    }
    const token = criarSessao(app.db, userId, dados.manter);
    gravarCookie(reply, app.config, token, dados.manter);
    return { usuario, campanhaId: ID_CAMPANHA_DEMO };
  });

  app.post('/auth/demo/resetar', { preHandler: [exigirDemo, limitarDemo] }, async () => {
    await resetarAmbienteDemo(app);
    return { ok: true, campanhaId: ID_CAMPANHA_DEMO };
  });
}
