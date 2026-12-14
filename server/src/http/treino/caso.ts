// O caso de treino de mestre (tutorial): uma casa abandonada, dois investigadores prontos e uma
// ameaça escondida no quarto do casal. Pequeno de propósito: cada tarefa do painel de treino tem
// alguma coisa aqui para praticar (narrar, revelar o breu, pedir teste, mostrar a pista, combate).
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import {
  BREU_DO_TREINO,
  esquemaNotasDoEscudo,
  ID_OP2,
  MAPA_DO_TREINO,
  modeloPadraoDoEscudo,
  POSICOES_DO_TREINO,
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
    itens: [doCatalogo('Pistola / Revólver', 'pistola'), doCatalogo('Lanterna', 'lanterna')],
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
    itens: [doCatalogo('Kit de primeiros socorros', 'kit'), doCatalogo('Lanterna', 'lanterna')],
    anotacoes: 'Investigador de treino: lê, examina e cuida dos feridos.',
  });

const AMEACA = 'Vulto do quarto';

function notasDoEscudo() {
  return esquemaNotasDoEscudo.parse({
    regras: modeloPadraoDoEscudo().regras,
    ameacas: [
      {
        id: 'amc_treino_vulto',
        titulo: AMEACA,
        texto: 'Espera no quarto do casal. Ataca quem entrar com a luz apagada.',
        ficha: {
          fisico: 'd6',
          mente: 'd4',
          emocao: 'd6',
          acrobacia: 'd6',
          luta: 'd6',
          pontaria: 'd4',
          percepcao: 'd6',
          pvMax: 7,
          pdMax: 4,
          ataques: 'Garras: Luta, Dano: RA+1',
          patamar: 'capanga',
        },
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

/** Cria o caso de treino de mestre da pessoa e devolve o id dele. */
export function semearTreinoDeMestre(tx: Transacao, userId: string, agora: Date): string {
  const campanhaId = novoId('cmp');
  const mapaId = novoId('map');
  const salaId = novoId('rom');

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
      treino: 'mestre',
    })
    .run();
  tx.insert(memberships)
    .values({ campaignId: campanhaId, userId, papel: 'mestre', entrouEm: agora })
    .run();

  const investigadores = [fichaDaRita(), fichaDoOtto()].map((ficha, i) => ({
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
        nome: AMEACA,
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
  return campanhaId;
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
