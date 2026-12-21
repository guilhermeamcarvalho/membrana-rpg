// Os casos de treino (tutorial): uma casa abandonada, investigadores prontos e uma ameaça escondida
// no quarto do casal. No treino de mestre, a pessoa conduz a Rita e o Otto; no de jogador, joga com
// a Rita e o Mestre do treino (uma conta sem login) conduz a mesa sozinho: mestre-automatico.ts.
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import {
  BREU_DO_TREINO,
  esquemaNotasDoEscudo,
  ID_OP2,
  MAPA_DO_TREINO,
  modeloPadraoDoEscudo,
  POSICOES_DO_TREINO,
  type FichaDeAmeaca,
  type PapelDoTreino,
  type Ponto,
} from '@membrana/shared';
import {
  campaigns,
  characters,
  clues,
  gmNotes,
  maps,
  memberships,
  pois,
  rooms,
  tokens,
  users,
} from '../../db/schema.ts';
import { novoId } from '../../db/ids.ts';
import { doCatalogo, montarFicha, type Transacao } from '../auth/demo-caso.ts';
import { excluirCaso } from '../campanhas/excluir.ts';
import { proximoNumero } from '../campanhas/dados.ts';

const canto = (x1: number, y1: number, x2: number, y2: number): Ponto[] => [
  { x: x1, y: y1 },
  { x: x2, y: y1 },
  { x: x2, y: y2 },
  { x: x1, y: y2 },
];

const fichaDaRita = () =>
  montarFicha({
    nome: 'Rita Paiva',
    nivel: 1,
    perfil: 'executor',
    ocupacao: 'Policial',
    idade: 34,
    origem: 'Delegacia de Santa Ermida',
    atributos: { fisico: 'd8', mente: 'd8', emocao: 'd6' },
    pericias: { luta: 'd8', pontaria: 'd6', percepcao: 'd8', intimidacao: 'd6', vigor: 'd6' },
    // Nas mãos (Cap. 3): a arma e a luz que ela usa no treino.
    itens: [
      doCatalogo('Pistola / Revólver', 'pistola', { equipado: true }),
      doCatalogo('Lanterna', 'lanterna', { equipado: true }),
    ],
    anotacoes: 'Investigadora de treino: boa de briga e de olho.',
  });

const fichaDoOtto = () =>
  montarFicha({
    nome: 'Otto Brandão',
    nivel: 1,
    perfil: 'analista',
    ocupacao: 'Acadêmico',
    idade: 52,
    origem: 'Professor de história aposentado',
    atributos: { fisico: 'd6', mente: 'd8', emocao: 'd8' },
    pericias: { pesquisa: 'd8', ocultismo: 'd6', percepcao: 'd6', medicina: 'd8', persuasao: 'd6' },
    itens: [
      doCatalogo('Kit de primeiros socorros', 'kit'),
      doCatalogo('Lanterna', 'lanterna', { equipado: true }),
    ],
    anotacoes: 'Investigador de treino: lê, examina e cuida dos feridos.',
  });

/** O nome do token da ameaça no mapa: o mestre automático acha o vulto por ele. */
export const NOME_DO_VULTO = 'Vulto do quarto';
export const ID_DO_VULTO = 'amc_treino_vulto';

/**
 * Um capanga do livro (Cap. 6, "Ameaças"): Físico d8, Mente d4, Emoção d6, PV entre 6 e 8,
 * ataque d6 e dano RA+1. Fraco de propósito: no treino de jogador ele foge antes de alguém cair.
 */
export const FICHA_DO_VULTO: FichaDeAmeaca = {
  fisico: 'd8',
  mente: 'd4',
  emocao: 'd6',
  acrobacia: 'd6',
  luta: 'd6',
  pontaria: 'd4',
  percepcao: 'd6',
  pvMax: 7,
  ataques: 'Garras: Luta, Dano: RA+1',
  golpes: [{ nome: 'Garras', base: 'RA', bonus: 1, alcance: 'corpo', quadrados: 1 }],
  patamar: 'capanga',
};

function notasDoEscudo() {
  return esquemaNotasDoEscudo.parse({
    regras: modeloPadraoDoEscudo().regras,
    ameacas: [
      {
        id: ID_DO_VULTO,
        titulo: NOME_DO_VULTO,
        texto:
          'Espera no quarto do casal. Ataca quem entrar com a luz apagada. Comportamento: foge quando fica com metade do PV ou quando derruba metade da vida de alguém.',
        ficha: FICHA_DO_VULTO,
      },
    ],
    relogios: [
      { id: 'rel_treino_vulto', titulo: 'O vulto desperta', segmentos: 4, preenchidos: 0 },
    ],
    segredos: [
      {
        id: 'seg_treino_casa',
        titulo: 'O que houve na casa',
        texto: 'A família fugiu às pressas; o vulto ficou preso no quarto do casal.',
        reveladoNaSessao: null,
      },
    ],
    guia: {
      abertura:
        'Chove forte. A porta da casa da Rua das Acácias está entreaberta e a luz da sala pisca. Lá dentro, cheiro de ferrugem.',
      roteiro: [
        { id: 'rot_treino_1', texto: 'Narrar a chegada na sala', feito: false },
        { id: 'rot_treino_2', texto: 'Examinar a mancha de sangue', feito: false },
        { id: 'rot_treino_3', texto: 'Achar o bilhete rasgado', feito: false },
        { id: 'rot_treino_4', texto: 'Enfrentar o vulto no quarto do casal', feito: false },
      ],
    },
  });
}

/** A conta que mestra os treinos de jogador. Sem e-mail nem identidade: ninguém entra com ela. */
export const MESTRE_DO_TREINO = 'usr_mestre_do_treino';

function garantirMestreDoTreino(tx: Transacao) {
  tx.insert(users)
    .values({ id: MESTRE_DO_TREINO, nome: 'Mestre do treino' })
    .onConflictDoNothing()
    .run();
}

function novoCaso(tx: Transacao, userId: string, treino: PapelDoTreino): string {
  const campanhaId = novoId('cmp');
  tx.insert(campaigns)
    .values({
      id: campanhaId,
      numero: proximoNumero(tx),
      nome: 'Treino: A casa da Rua das Acácias',
      gancho: 'Os vizinhos ouvem gritos numa casa vazia há um mês.',
      tipoDePersonagens: 'Investigadores da Ordem',
      systemId: ID_OP2,
      tom: 'horror-investigativo',
      formato: 'one-shot',
      nivelInicial: 1,
      dadosFisicos: false,
      fichasVisiveis: true,
      criadoPor: userId,
      treino,
    })
    .run();
  return campanhaId;
}

/** Cria o caso de treino de mestre da pessoa e devolve o id dele. */
export function semearTreinoDeMestre(tx: Transacao, userId: string, agora: Date): string {
  const campanhaId = novoCaso(tx, userId, 'mestre');
  tx.insert(memberships)
    .values({ campaignId: campanhaId, userId, papel: 'mestre', entrouEm: agora })
    .run();
  semearCasa(tx, campanhaId, userId, [fichaDaRita(), fichaDoOtto()]);
  return campanhaId;
}

/**
 * Cria o caso de treino de jogador: a pessoa joga com a Rita, já pronta, e o Mestre do treino
 * conduz a mesa sozinho (mestre-automatico.ts). Devolve o id do caso.
 */
export function semearTreinoDeJogador(tx: Transacao, userId: string, agora: Date): string {
  garantirMestreDoTreino(tx);
  const campanhaId = novoCaso(tx, userId, 'jogador');
  const [rita] = semearCasa(tx, campanhaId, userId, [fichaDaRita()]);
  tx.insert(memberships)
    .values([
      { campaignId: campanhaId, userId: MESTRE_DO_TREINO, papel: 'mestre', entrouEm: agora },
      {
        campaignId: campanhaId,
        userId,
        papel: 'jogador',
        characterId: rita ?? null,
        entrouEm: agora,
      },
    ])
    .run();
  return campanhaId;
}

/**
 * A casa: os investigadores (de `donoId`), o mapa com breu, as salas, a mancha, o bilhete
 * escondido e as notas do Escudo. Devolve os ids dos investigadores, na ordem das fichas.
 */
function semearCasa(
  tx: Transacao,
  campanhaId: string,
  donoId: string,
  fichas: ReturnType<typeof fichaDaRita>[],
): string[] {
  const mapaId = novoId('map');
  const salaId = novoId('rom');
  const userId = donoId;

  const investigadores = fichas.map((ficha, i) => ({
    id: novoId('chr'),
    ficha,
    posicao: POSICOES_DO_TREINO[i] ?? { x: 360, y: 440 },
  }));
  tx.insert(characters)
    .values(
      investigadores.map((p) => ({
        id: p.id,
        ownerId: userId,
        campaignId: campanhaId,
        systemId: ID_OP2,
        ficha: p.ficha,
      })),
    )
    .run();

  tx.insert(maps)
    .values({
      id: mapaId,
      campaignId: campanhaId,
      nome: 'Casa da Rua das Acácias',
      imagem: MAPA_DO_TREINO,
      largura: 2240,
      altura: 1600,
      grade: { celula: 80, deslocamentoX: 0, deslocamentoY: 0 },
      breu: [...BREU_DO_TREINO],
      nevoaAreas: [],
      ativo: true,
    })
    .run();

  tx.insert(tokens)
    .values([
      ...investigadores.map((p) => ({
        mapId: mapaId,
        characterId: p.id,
        nome: p.ficha.nome,
        imagem: null,
        x: p.posicao.x,
        y: p.posicao.y,
        tamanho: 1,
        oculto: false,
      })),
      {
        mapId: mapaId,
        characterId: null,
        nome: NOME_DO_VULTO,
        imagem: 'npc:sombra',
        x: 1700,
        y: 1300,
        tamanho: 1,
        oculto: true,
      },
    ])
    .run();

  tx.insert(rooms)
    .values([
      {
        id: salaId,
        mapId: mapaId,
        nome: 'Sala',
        area: canto(160, 160, 1120, 880),
        notasMestre: 'Os investigadores entram por aqui. A luz pisca.',
      },
      {
        mapId: mapaId,
        nome: 'Cozinha',
        area: canto(1120, 160, 2080, 640),
        notasMestre: 'Louça suja de um mês. A geladeira zumbe.',
      },
      {
        mapId: mapaId,
        nome: 'Corredor',
        area: canto(1120, 640, 2080, 880),
        notasMestre: 'Arranhões no rodapé, na direção dos quartos.',
      },
      {
        mapId: mapaId,
        nome: 'Quarto',
        area: canto(160, 880, 880, 1440),
        notasMestre: 'O quarto da criança, revirado.',
      },
      {
        mapId: mapaId,
        nome: 'Banheiro',
        area: canto(880, 880, 1280, 1440),
        notasMestre: 'O espelho está coberto com um lençol.',
      },
      {
        mapId: mapaId,
        nome: 'Quarto do casal',
        area: canto(1280, 880, 2080, 1440),
        notasMestre: 'O vulto espera no escuro. Uma lanterna caída no chão.',
      },
    ])
    .run();

  tx.insert(pois)
    .values({
      mapId: mapaId,
      roomId: salaId,
      numero: 1,
      nome: 'Mancha de sangue',
      descricao: 'Uma mancha escura no tapete, arrastada na direção do corredor.',
      x: 400,
      y: 690,
      pericias: [{ periciaId: 'percepcao' }, { periciaId: 'medicina' }],
      informacoes: [
        {
          id: 'inf_treino_1',
          periciaId: 'percepcao',
          nivel: 6,
          texto: 'O rastro segue para os quartos.',
        },
        {
          id: 'inf_treino_2',
          periciaId: 'medicina',
          nivel: 8,
          texto: 'O sangue é de ontem, não de um mês atrás.',
        },
      ],
      desafio: null,
      contextoMestre: 'Peça Percepção ou Medicina a quem examinar a mancha.',
    })
    .run();

  tx.insert(clues)
    .values({
      mapId: mapaId,
      titulo: 'Bilhete rasgado',
      texto: '"Não abram o quarto. Ele só sai no escuro."',
      imagem: 'pista:carta',
      notaMestre: 'Escondido debaixo do tapete: mostre quando alguém procurar na sala.',
      x: 760,
      y: 600,
      tamanho: 1,
      visivel: false,
    })
    .run();

  tx.insert(gmNotes).values({ campaignId: campanhaId, notas: notasDoEscudo() }).run();
  return investigadores.map((p) => p.id);
}

/** Os casos de treino que a pessoa criou. */
export function treinosDe(app: FastifyInstance, userId: string): string[] {
  return app.db
    .select({ id: campaigns.id })
    .from(campaigns)
    .where(and(eq(campaigns.criadoPor, userId), isNotNull(campaigns.treino)))
    .all()
    .map((c) => c.id);
}

/** Apaga o caso de treino e os investigadores dele (que, num caso de verdade, ficariam soltos). */
export async function apagarTreino(app: FastifyInstance, campanhaId: string): Promise<void> {
  app.db
    .delete(characters)
    .where(inArray(characters.campaignId, [campanhaId]))
    .run();
  await excluirCaso(app, campanhaId);
}
