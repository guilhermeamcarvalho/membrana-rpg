// Rota de demonstração (/api/auth/demo): cria sob demanda duas contas já cadastradas (Mestre e
// Jogador) e um caso pronto para testar localmente ou em produção. Controlado por `MODO_DEMO`.
import { eq } from 'drizzle-orm';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { comRecursosCheios, esquemaFichaOp2, fichaNova, ID_OP2 } from '@membrana/shared';
import type { Banco } from '../../db/index.ts';
import {
  campaigns,
  characters,
  clues,
  identities,
  maps,
  memberships,
  pois,
  rooms,
  tokens,
  users,
} from '../../db/schema.ts';
import { semear } from '../../db/seed.ts';
import { proximoNumero } from '../campanhas/dados.ts';
import { ErroDaApi, validar } from '../erros.ts';
import { gerarHash } from './senha.ts';
import { buscarUsuario, criarSessao, gravarCookie } from './sessao.ts';

export const ID_CAMPANHA_DEMO = 'cmp_demo_radio';
export const ID_PERSONAGEM_DEMO = 'chr_demo_clara';
const ID_MAPA_DEMO = 'map_demo_radio';
const ID_TOKEN_DEMO = 'tok_demo_clara';
const ID_SALA_DEMO = 'rom_demo_estudio';
const ID_POI_DEMO = 'poi_demo_mesa';
const ID_PISTA_DEMO = 'pst_demo_fita';

export const SENHA_DEMO = 'demo-membrana-2026';

export interface ContaDemo {
  chave: 'mestre' | 'jogador';
  id: string;
  nome: string;
  email: string;
  papel: 'mestre' | 'jogador';
  descricao: string;
}

export const CONTAS_DEMO: readonly ContaDemo[] = [
  {
    chave: 'mestre',
    id: 'usr_demo_mestre',
    nome: 'Mestre Demo',
    email: 'mestre@demo.membrana.app',
    papel: 'mestre',
    descricao: 'Controla o caso, o Escudo do mestre, o mapa, salas e pistas.',
  },
  {
    chave: 'jogador',
    id: 'usr_demo_jogador',
    nome: 'Jogador Demo',
    email: 'jogador@demo.membrana.app',
    papel: 'jogador',
    descricao: 'Joga com Clara Mendes (Acadêmica), investiga na mesa e rola testes.',
  },
] as const;

const CONTA_POR_CHAVE = Object.fromEntries(
  CONTAS_DEMO.map((conta) => [conta.chave, conta]),
) as Record<ContaDemo['chave'], ContaDemo>;

const esquemaEntrarDemo = z.object({
  conta: z.enum(['mestre', 'jogador']),
  manter: z.boolean().default(true),
});

let hashDemo: Promise<string> | undefined;
function obterHashDemo(): Promise<string> {
  hashDemo ??= gerarHash(SENHA_DEMO);
  return hashDemo;
}

function fichaDemoInicial() {
  const base = fichaNova({
    nome: 'Clara Mendes',
    nivel: 1,
    perfil: 'analista',
    ocupacao: 'Acadêmico',
  });
  return esquemaFichaOp2.parse(
    comRecursosCheios({
      ...base,
      idade: 27,
      origem: 'Jornalista investigativa',
      atributos: { fisico: 'd6', mente: 'd8', emocao: 'd6' },
      pericias: { ...base.pericias, percepcao: 'd6', pesquisa: 'd6' },
      anotacoes: 'Personagem pronta para testar a mesa, a ficha e a investigação.',
    }),
  );
}

type Transacao = Parameters<Parameters<Banco['transaction']>[0]>[0];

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
 * Garante as duas contas demo e o caso de demonstração com mapa, sala, ponto de interesse, pista e
 * personagem. Pode rodar quantas vezes quiser sem duplicar dados.
 */
export async function garantirAmbienteDemo(db: Banco): Promise<Record<ContaDemo['chave'], string>> {
  semear(db);
  const senhaHash = await obterHashDemo();
  const agora = new Date();

  return db.transaction((tx) => {
    const mestreId = garantirUsuarioDemo(tx, CONTA_POR_CHAVE.mestre, senhaHash, agora);
    const jogadorId = garantirUsuarioDemo(tx, CONTA_POR_CHAVE.jogador, senhaHash, agora);

    const campanhaExiste = tx
      .select({ id: campaigns.id })
      .from(campaigns)
      .where(eq(campaigns.id, ID_CAMPANHA_DEMO))
      .get();

    if (!campanhaExiste) {
      tx.insert(campaigns)
        .values({
          id: ID_CAMPANHA_DEMO,
          numero: proximoNumero(tx),
          nome: 'Sinal na Frequência 88.7 (Demo)',
          gancho: 'Uma transmissão fantasma voltou a tocar no Estúdio B às 3h33.',
          tipoDePersonagens: 'Investigadores da Ordem',
          systemId: ID_OP2,
          tom: 'horror-investigativo',
          formato: 'one-shot',
          nivelInicial: 1,
          dadosFisicos: true,
          fichasVisiveis: true,
          criadoPor: mestreId,
        })
        .run();

      const ficha = fichaDemoInicial();
      const personagemExiste = tx
        .select({ id: characters.id })
        .from(characters)
        .where(eq(characters.id, ID_PERSONAGEM_DEMO))
        .get();
      if (personagemExiste) {
        tx.update(characters)
          .set({ ownerId: jogadorId, campaignId: ID_CAMPANHA_DEMO, ficha })
          .where(eq(characters.id, ID_PERSONAGEM_DEMO))
          .run();
      } else {
        tx.insert(characters)
          .values({
            id: ID_PERSONAGEM_DEMO,
            ownerId: jogadorId,
            campaignId: ID_CAMPANHA_DEMO,
            systemId: ID_OP2,
            ficha,
          })
          .run();
      }

      tx.insert(memberships)
        .values([
          {
            campaignId: ID_CAMPANHA_DEMO,
            userId: mestreId,
            papel: 'mestre',
            entrouEm: agora,
          },
          {
            campaignId: ID_CAMPANHA_DEMO,
            userId: jogadorId,
            papel: 'jogador',
            characterId: ID_PERSONAGEM_DEMO,
            entrouEm: agora,
          },
        ])
        .run();

      tx.insert(maps)
        .values({
          id: ID_MAPA_DEMO,
          campaignId: ID_CAMPANHA_DEMO,
          nome: 'Rádio, 2º andar',
          imagem: 'mapa:radio',
          largura: 2400,
          altura: 1600,
          grade: { celula: 80, deslocamentoX: 0, deslocamentoY: 0 },
          breu: [],
          nevoaAreas: [],
          ativo: true,
        })
        .run();

      tx.insert(tokens)
        .values({
          id: ID_TOKEN_DEMO,
          mapId: ID_MAPA_DEMO,
          characterId: ID_PERSONAGEM_DEMO,
          nome: 'Clara Mendes',
          imagem: null,
          x: 440,
          y: 840,
          tamanho: 1,
          oculto: false,
        })
        .run();

      tx.insert(rooms)
        .values({
          id: ID_SALA_DEMO,
          mapId: ID_MAPA_DEMO,
          nome: 'Estúdio B',
          area: [
            { x: 320, y: 640 },
            { x: 880, y: 640 },
            { x: 880, y: 1120 },
            { x: 320, y: 1120 },
          ],
          notasMestre: 'A mesa de som ainda tem energia mesmo com o disjuntor desligado.',
        })
        .run();

      tx.insert(pois)
        .values({
          id: ID_POI_DEMO,
          mapId: ID_MAPA_DEMO,
          roomId: ID_SALA_DEMO,
          numero: 1,
          nome: 'Mesa de som',
          descricao: 'Console analógico coberto de poeira, mas com um LED vermelho piscando.',
          x: 600,
          y: 880,
          pericias: [{ periciaId: 'percepcao' }, { periciaId: 'pesquisa' }],
          informacoes: [
            {
              id: 'inf_demo_1',
              periciaId: 'percepcao',
              nivel: 6,
              texto: 'O fader do canal 3 está preso na posição máxima.',
            },
            {
              id: 'inf_demo_2',
              periciaId: 'pesquisa',
              nivel: 10,
              texto: 'Uma etiqueta sob o console anota a frequência 88.7 MHz e a hora 03:33.',
            },
          ],
          contextoMestre: 'Quem mexer no fader 3 dispara o zumbido na sala.',
          oculto: false,
        })
        .run();

      tx.insert(clues)
        .values({
          id: ID_PISTA_DEMO,
          mapId: ID_MAPA_DEMO,
          titulo: 'Fita cassete 33',
          texto: 'Etiqueta manuscrita: "Última gravação do radialista — não apagar".',
          imagem: 'pista:fita-cassete',
          tamanho: 1,
          notaMestre: 'Pode ser entregue ao jogador ou examinada no dossiê.',
          x: 720,
          y: 920,
          visivel: true,
          manterVisivel: true,
          descoberta: false,
        })
        .run();
    }

    return { mestre: mestreId, jogador: jogadorId };
  });
}

export async function resetarAmbienteDemo(app: FastifyInstance): Promise<void> {
  app.mesas.descartar(ID_CAMPANHA_DEMO);
  app.db.transaction((tx) => {
    tx.delete(campaigns).where(eq(campaigns.id, ID_CAMPANHA_DEMO)).run();
    tx.delete(characters).where(eq(characters.id, ID_PERSONAGEM_DEMO)).run();
  });
  await garantirAmbienteDemo(app.db);
}

export function rotasDeDemo(app: FastifyInstance) {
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
    contas: CONTAS_DEMO.map(({ chave, nome, email, papel, descricao }) => ({
      chave,
      nome,
      email,
      senha: SENHA_DEMO,
      papel,
      descricao,
    })),
  }));

  app.post('/auth/demo', { preHandler: [exigirDemo, limitarDemo] }, async (request, reply) => {
    const dados = validar(esquemaEntrarDemo, request.body);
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
