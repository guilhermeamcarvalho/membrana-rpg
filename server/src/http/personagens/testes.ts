// Testes de perícia pela ficha. Registradas dentro das rotas de personagens (prefixo /api, login
// exigido).
//   POST /api/personagens/:id/testes   o servidor rola (crypto), aplica as consequências na ficha e
//                                      grava no histórico; o resultado que vale é este
//   POST /api/personagens/:id/testes/informado   dados físicos: o jogador informa o que rolou e o
//                                      servidor aplica as mesmas regras (origem "fisico")
//   GET  /api/personagens/:id/testes   o histórico, do mais novo para o mais antigo
// A Disciplina da transcendência (o preço do NEX, Cap. 5) vai pelas mesmas rotas, com
// `transcendencia`: DT 10, e quem falha perde o d4 de PD máximos (rolado aqui).
// O histórico fica em `test_log` até a Fase 2, quando os testes passam a ir para `session_log`.
import { and, desc, eq, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import {
  atributoDaPericia,
  calcularPagina,
  comPerdaDaTranscendencia,
  ErroDeRegra,
  PERDA_DA_TRANSCENDENCIA,
  rolarExpressao,
  esquemaPaginaPedida,
  inicioDaPagina,
  esquemaPedidoDeTeste,
  esquemaTesteInformado,
  migrarFicha,
  registrarTesteInformado,
  registroParaJogador,
  testarPericia,
  type OrigemDoTeste,
  type PericiaOp2,
  type RegistroDeTeste,
  type RespostaDoHistorico,
  type TesteDaFicha,
} from '@membrana/shared';
import { characters, memberships, testLog, users } from '../../db/schema.ts';
import { z } from 'zod';
import { julgarTeste } from '../../mesa/dados.ts';
import { usuarioLogado } from '../auth/sessao.ts';
import { ErroDaApi, validar } from '../erros.ts';
import {
  acessoAo,
  avisarMesa,
  campanhasDo,
  carregar,
  casoPermiteFisico,
  paraApi,
  PERSONAGEM_NAO_ENCONTRADO,
  validarFicha,
  type LinhaDePersonagem,
} from './dados.ts';

const esquemaDtDoTeste = z
  .object({
    dt: z
      .int({ error: 'A DT precisa ser um número inteiro.' })
      .min(1, { error: 'A DT vai de 1 a 99.' })
      .max(99, { error: 'A DT vai de 1 a 99.' }),
  })
  .strict();

/** Quantos testes cada página do histórico traz. */
export const TESTES_POR_PAGINA = 10;

/** O que fica na coluna `registro`: o RegistroDeTeste sem os ids, o autor e a data. */
type Registro = Pick<
  RegistroDeTeste,
  'periciaId' | 'atributo' | 'resultado' | 'falhaCritica' | 'efeitos'
>;

/** Se quem pediu é o mestre do caso do personagem: só ele escolhe a DT e vê DT e veredito. */
function ehMestreDoCaso(app: FastifyInstance, { personagem }: LinhaDePersonagem, userId: string) {
  if (!personagem.campaignId) return false;
  const vinculo = app.db
    .select({ papel: memberships.papel })
    .from(memberships)
    .where(and(eq(memberships.campaignId, personagem.campaignId), eq(memberships.userId, userId)))
    .get();
  return vinculo?.papel === 'mestre';
}

/**
 * A DT do teste: nunca automática, sempre do mestre. O mestre manda a dele (ou nenhuma); o jogador
 * não escolhe (nem conhece): vale a do último "pedir teste ao grupo" nessa perícia, se a mesa do
 * caso estiver aberta. Sem ela, o teste sai sem DT e o mestre a define depois. É a mesma regra do
 * teste pela mesa (mesa/comandos/testes.ts).
 */
function dtDoTeste(
  app: FastifyInstance,
  { linha, mestre }: { linha: LinhaDePersonagem; mestre: boolean },
  periciaId: PericiaOp2,
  pedida: number | undefined,
): number | null {
  if (mestre) return pedida ?? null;
  const caso = linha.personagem.campaignId;
  const pedido = caso ? app.mesas.existente(caso)?.estado.pedidoDeTeste : undefined;
  return pedido?.periciaId === periciaId ? pedido.dt : null;
}

/** O personagem e a ficha atual, se quem pediu pode testar por ele (o dono ou o mestre). */
function paraTestar(app: FastifyInstance, request: FastifyRequest<{ Params: { id: string } }>) {
  const usuario = usuarioLogado(request);
  const linha = carregar(app.db, request.params.id);
  const acesso = acessoAo(app.db, usuario, linha);
  if (!acesso.conhece) throw PERSONAGEM_NAO_ENCONTRADO;
  if (!acesso.podeEditar) {
    throw new ErroDaApi(
      403,
      'SO_O_DONO_OU_MESTRE',
      'Só quem joga com este personagem ou o mestre do caso pode testar por ele.',
    );
  }
  return {
    usuario,
    linha,
    mestre: ehMestreDoCaso(app, linha, usuario.id),
    ficha: migrarFicha(linha.personagem.ficha),
  };
}

/** Roda a regra; o que ela recusar vira 422 no campo, para a tela marcar o lugar certo. */
function aplicarRegra(regra: () => TesteDaFicha): TesteDaFicha {
  try {
    return regra();
  } catch (e) {
    if (e instanceof ErroDeRegra) {
      throw new ErroDaApi(422, 'TESTE_RECUSADO', e.message, { [e.campo]: e.message });
    }
    throw e;
  }
}

/**
 * Grava a ficha nova e o teste no histórico, avisa a mesa e responde 201 com os dois. Vale para o
 * teste rolado pelo servidor e para o informado (dados físicos).
 */
function gravarTeste(
  app: FastifyInstance,
  reply: FastifyReply,
  { usuario, linha, mestre }: Omit<ReturnType<typeof paraTestar>, 'ficha'>,
  periciaId: PericiaOp2,
  teste: TesteDaFicha,
  origem: OrigemDoTeste,
) {
  // A ficha nova passa pelo schema antes de ir para o banco, como numa edição.
  const fichaNova = validarFicha(teste.ficha);
  const registro: Registro = {
    periciaId,
    atributo: atributoDaPericia(periciaId),
    resultado: teste.resultado,
    falhaCritica: teste.falhaCritica,
    efeitos: teste.efeitos,
  };
  // A ficha e o histórico mudam juntos: não fica teste gravado sem o Ímpeto que ele gastou.
  const gravado = app.db.transaction((tx) => {
    tx.update(characters)
      .set({ ficha: fichaNova, atualizadoEm: new Date() })
      .where(eq(characters.id, linha.personagem.id))
      .run();
    return tx
      .insert(testLog)
      .values({
        characterId: linha.personagem.id,
        campaignId: linha.personagem.campaignId,
        userId: usuario.id,
        origem,
        registro,
      })
      .returning({ id: testLog.id, criadoEm: testLog.criadoEm })
      .get();
  });
  avisarMesa(app, campanhasDo(app.db, linha.personagem), linha.personagem.id);

  const resposta: RegistroDeTeste = {
    id: gravado.id,
    personagemId: linha.personagem.id,
    personagemNome: fichaNova.nome,
    campanhaId: linha.personagem.campaignId,
    autor: { id: usuario.id, nome: usuario.nome },
    origem,
    ...registro,
    em: gravado.criadoEm.toISOString(),
  };
  return reply.status(201).send({
    // DT e veredito só para o mestre, como na mesa (shared/mesa/projecao.ts).
    // Quem testa sem ser o mestre é o dono (paraTestar só deixa os dois): recebe os efeitos.
    teste: mestre ? resposta : registroParaJogador(resposta, { dono: true }),
    personagem: paraApi(carregar(app.db, linha.personagem.id)),
  });
}

/** A Disciplina da transcendência que falhou: o d4 de PD máximos sai rolado pelo servidor. */
const comPerda = (
  app: FastifyInstance,
  teste: TesteDaFicha,
  pedido: { transcendencia?: boolean | undefined },
) =>
  comPerdaDaTranscendencia(
    teste,
    pedido,
    () => rolarExpressao(PERDA_DA_TRANSCENDENCIA, app.sorteio).total,
  );

export function rotasDeTestes(app: FastifyInstance) {
  app.post<{ Params: { id: string } }>('/personagens/:id/testes', (request, reply) => {
    const { ficha, ...quem } = paraTestar(app, request);
    const pedido = validar(esquemaPedidoDeTeste, request.body);
    if (ficha.modoDados === 'fisico') {
      throw new ErroDaApi(
        409,
        'MODO_FISICO',
        'Esta ficha está no modo de dados físicos: role na mão e informe o resultado.',
      );
    }
    const dt = dtDoTeste(app, quem, pedido.periciaId, pedido.dt);
    const teste = aplicarRegra(() => testarPericia(ficha, { ...pedido, dt }, app.sorteio));
    return gravarTeste(app, reply, quem, pedido.periciaId, comPerda(app, teste, pedido), 'virtual');
  });

  // Dados físicos (RF-84 a RF-87): o jogador rolou na mão e informa os valores ou só o veredito.
  // Na Fase 2 isto vira o `test.report` da mesa; a regra e a gravação são as mesmas.
  app.post<{ Params: { id: string } }>('/personagens/:id/testes/informado', (request, reply) => {
    const { ficha, ...quem } = paraTestar(app, request);
    const { resultado, falhaCritica, ...pedido } = validar(esquemaTesteInformado, request.body);
    if (ficha.modoDados !== 'fisico') {
      throw new ErroDaApi(
        409,
        'MODO_VIRTUAL',
        'Esta ficha está no modo de dados virtuais: quem rola é o app.',
      );
    }
    if (!casoPermiteFisico(app.db, quem.linha.personagem.campaignId)) {
      throw new ErroDaApi(
        409,
        'DADOS_FISICOS_DESLIGADOS',
        'O mestre deste caso não permite dados físicos. Troque a ficha para dados virtuais.',
      );
    }
    const dt = dtDoTeste(app, quem, pedido.periciaId, pedido.dt);
    const teste = aplicarRegra(() =>
      registrarTesteInformado(
        ficha,
        { ...pedido, dt },
        { resultado, ...(falhaCritica && { falhaCritica }) },
      ),
    );
    return gravarTeste(app, reply, quem, pedido.periciaId, comPerda(app, teste, pedido), 'fisico');
  });

  // A DT nunca é automática: o mestre define a de um teste rolado sem ela (como `test.judge`
  // na mesa), também pelo histórico da ficha.
  app.post<{ Params: { id: string; testeId: string } }>(
    '/personagens/:id/testes/:testeId/dt',
    (request) => {
      const linha = carregar(app.db, request.params.id);
      const usuario = usuarioLogado(request);
      const acesso = acessoAo(app.db, usuario, linha);
      if (!acesso.conhece) throw PERSONAGEM_NAO_ENCONTRADO;
      const caso = linha.personagem.campaignId;
      if (!caso || !ehMestreDoCaso(app, linha, usuario.id)) {
        throw new ErroDaApi(403, 'SO_O_MESTRE', 'Só o mestre do caso define a DT de um teste.');
      }
      const { dt } = validar(esquemaDtDoTeste, request.body);
      const r = julgarTeste(app.db, caso, request.params.testeId, dt);
      if (r === 'nao-encontrado') {
        throw new ErroDaApi(404, 'TESTE_NAO_ENCONTRADO', 'Não encontramos este teste.');
      }
      if (r === 'ja-julgado') {
        throw new ErroDaApi(409, 'TESTE_JULGADO', 'Este teste já tem veredito.');
      }
      avisarMesa(app, campanhasDo(app.db, linha.personagem), linha.personagem.id);
      return { teste: r };
    },
  );

  app.get<{ Params: { id: string }; Querystring: Record<string, unknown> }>(
    '/personagens/:id/testes',
    (request): RespostaDoHistorico => {
      const linha = carregar(app.db, request.params.id);
      const usuario = usuarioLogado(request);
      const acesso = acessoAo(app.db, usuario, linha);
      const mestre = ehMestreDoCaso(app, linha, usuario.id);
      if (!acesso.conhece) throw PERSONAGEM_NAO_ENCONTRADO;
      if (!acesso.podeVer) {
        throw new ErroDaApi(
          403,
          'FICHA_OCULTA',
          'Esta ficha não está aberta aos outros jogadores (pelo caso ou por quem a criou).',
        );
      }
      const doPersonagem = eq(testLog.characterId, linha.personagem.id);
      const total =
        app.db
          .select({ n: sql<number>`count(*)` })
          .from(testLog)
          .where(doPersonagem)
          .get()?.n ?? 0;
      const pagina = calcularPagina(
        total,
        esquemaPaginaPedida.parse(request.query).pagina,
        TESTES_POR_PAGINA,
      );
      const testes: RegistroDeTeste[] = app.db
        .select({
          id: testLog.id,
          campanhaId: testLog.campaignId,
          origem: testLog.origem,
          registro: testLog.registro,
          criadoEm: testLog.criadoEm,
          autorId: users.id,
          autorNome: users.nome,
        })
        .from(testLog)
        .leftJoin(users, eq(users.id, testLog.userId))
        .where(doPersonagem)
        // Dois testes no mesmo milissegundo: vale a ordem de gravação.
        .orderBy(desc(testLog.criadoEm), sql`${testLog}.rowid desc`)
        .limit(TESTES_POR_PAGINA)
        .offset(inicioDaPagina(pagina))
        .all()
        .map((t) => ({
          id: t.id,
          personagemId: linha.personagem.id,
          campanhaId: t.campanhaId,
          autor: t.autorId && t.autorNome !== null ? { id: t.autorId, nome: t.autorNome } : null,
          origem: t.origem,
          ...(t.registro as Registro),
          em: t.criadoEm.toISOString(),
        }));
      return {
        testes: mestre
          ? testes
          : testes.map((t) => registroParaJogador(t, { dono: acesso.ehDono })),
        pagina,
      };
    },
  );
}
