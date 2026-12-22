// Os treinos (tutorial), de mestre e de jogador: as tarefas do painel e como cada uma se marca
// sozinha, olhando o que a mesa já mostra (o estado e os eventos do registro). Nada aqui manda
// comando: é só leitura.
import {
  ID_DA_RITA_NO_COMBATE,
  moveuNoTreino,
  revelouNoTreino,
  type EventoDaMesa,
  type VisaoDaMesa,
} from '@membrana/shared';
import type { PassoDoTutorial } from '../tutorial/alvo.ts';
import type { ParadaDaApresentacao } from '../tutorial/Apresentacao.tsx';
import type { Gaveta } from './gaveta.ts';

export type IdDaTarefa = IdDaTarefaDoMestre | IdDaTarefaDoJogador;

type IdDaTarefaDoMestre =
  | 'escudo'
  | 'narrar'
  | 'mover'
  | 'breu'
  | 'teste'
  | 'pista'
  | 'vulto'
  | 'combate'
  | 'dano'
  | 'encerrar';

type IdDaTarefaDoJogador =
  | 'ficha'
  | 'chat'
  | 'mover'
  | 'teste'
  | 'investigar'
  | 'guardar'
  | 'apresentar'
  | 'iniciativa'
  | 'atacar'
  | 'turno';

export interface TarefaDoTreino {
  id: IdDaTarefa;
  titulo: string;
  /** Onde fica, em uma frase. */
  dica: string;
  /** A entrada do guia no Arquivo (Como mestrar ou Como jogar) que explica o porquê. */
  porQue: string;
  /**
   * Onde clicar, passo a passo, na ordem em que as coisas vão abrindo: o apontador mostra o mais
   * adiantado que está na tela. Os pontos do mapa vêm do estado da mesa (onde o token está agora).
   */
  passos: (visao: VisaoDaMesa) => PassoDoTutorial[];
  /** A gaveta em que a missão se faz: aberta, ela não atrapalha. */
  gaveta?: Gaveta['tipo'];
  /** O painel da barra de ferramentas em que a missão se faz (os Testes, o Breu). */
  painel?: string;
}

/** Uma gaveta aberta (uma ficha, uma ameaça) cobre a barra de ferramentas e parte do mapa. */
const FECHAR_A_GAVETA: PassoDoTutorial = {
  alvo: { papel: 'button', nome: 'Fechar ', parcial: true, dentro: '.mesa-gaveta' },
  texto:
    'Feche esta janela primeiro (no ×): ela cobre o mapa e a barra de ferramentas. Ela volta quando você quiser.',
};

/** A ficha aberta no modal do topo (tecla C) cobre a mesa inteira. */
const FECHAR_A_FICHA: PassoDoTutorial = {
  alvo: { papel: 'button', nome: 'Fechar a ficha', dentro: '[role="dialog"]' },
  texto: 'Feche a ficha (no × ou com Esc) para voltar à mesa. Ela abre de novo com a tecla C.',
};

/** Um painel da barra (os Testes, as Pistas…) que ficou aberto de outra missão, por cima do mapa. */
const fecharOPainel = (usado: string | undefined): PassoDoTutorial => ({
  alvo: {
    css: `.mesa-painel${usado ? `:not([data-painel="${usado}"])` : ''} button[aria-label^="Fechar"]`,
  },
  texto: 'Feche este painel (no ×): ele cobre o mapa. A barra de ferramentas o abre de novo.',
});

/**
 * Os passos da missão como a tela está: com uma gaveta ou um painel aberto que a missão não usa, o
 * último (o que vale) é fechá-lo, senão o anel apontaria para algo escondido atrás dele. O do
 * painel só vale com ele na tela.
 */
export function passosDaTarefa(
  tarefa: TarefaDoTreino,
  visao: VisaoDaMesa,
  gaveta: Gaveta['tipo'] | null,
): PassoDoTutorial[] {
  const passos = [
    ...tarefa.passos(visao),
    fecharOPainel(tarefa.painel),
    // Só vale com a ficha aberta, e não na missão que manda abri-la.
    ...(tarefa.id === 'ficha' ? [] : [FECHAR_A_FICHA]),
  ];
  return gaveta && gaveta !== tarefa.gaveta ? [...passos, FECHAR_A_GAVETA] : passos;
}

const ondeEsta = (visao: VisaoDaMesa, nome: string) => {
  const token = visao.tokens.find((t) => t.nome === nome);
  return token ? { x: token.x, y: token.y } : undefined;
};

const noMapa = (ponto: { x: number; y: number } | undefined, texto: string): PassoDoTutorial[] =>
  ponto ? [{ ponto, texto }] : [];

const pontoDe = (lista: readonly { x: number; y: number }[] | undefined) => {
  const primeiro = lista?.[0];
  return primeiro ? { x: primeiro.x, y: primeiro.y } : undefined;
};

const ESCUDO: PassoDoTutorial = {
  alvo: { papel: 'link', nome: 'Escudo' },
  texto: 'Clique em Escudo, no topo (ou aperte E).',
};

/** Na ordem de uma sessão: preparar, abrir a cena, investigar, lutar. */
export const TAREFAS_DO_MESTRE: readonly TarefaDoTreino[] = [
  {
    id: 'escudo',
    titulo: 'Abra o Escudo',
    dica: 'Aperte E (ou Escudo, na barra de cima): o Escudo abre numa nova guia, com a ameaça e o relógio do caso.',
    porQue: 'o-escudo',
    passos: () => [
      {
        ...ESCUDO,
        texto:
          'Clique em Escudo, no topo (ou aperte E). Ele abre numa nova guia: é a sua tela secreta, com a ameaça, o relógio e as pistas do caso, sem os jogadores verem. Depois, volte para esta guia.',
      },
    ],
  },
  {
    id: 'narrar',
    titulo: 'Narre a abertura',
    dica: 'Na aba Guia, toque em Narrar: a abertura vai para o chat como narração.',
    porQue: 'conduzir-a-investigacao',
    passos: () => [
      {
        alvo: { papel: 'tab', nome: 'Guia', parcial: true },
        texto:
          'Abra a aba Guia, no painel da direita: lá está a abertura do caso, pronta para ler.',
      },
      {
        // O Narrar da aba Guia, não o do chat (que só liga o modo narração).
        alvo: { papel: 'button', nome: 'Narrar', dentro: '.mesa-guia' },
        texto:
          'Toque em Narrar: a abertura vai para o chat como narração, para todos lerem juntos.',
      },
    ],
  },
  {
    id: 'mover',
    titulo: 'Mova um investigador',
    dica: 'Arraste o token da Rita ou do Otto pela sala.',
    porQue: 'montar-a-cena',
    // O anel vai no destino (a mancha); sem ela no mapa, na própria Rita.
    passos: (v) => {
      const mancha = pontoDe(v.pois);
      return mancha
        ? noMapa(
            mancha,
            'Arraste a Rita (o RP) até aqui, na mancha de sangue. O jogador move o próprio token; você move qualquer um.',
          )
        : noMapa(
            ondeEsta(v, 'Rita Paiva'),
            'Arraste a Rita até a mancha de sangue. O jogador move o próprio token; você move qualquer um.',
          );
    },
  },
  {
    id: 'breu',
    titulo: 'Revele outra parte da casa',
    dica: 'Na ferramenta Breu (B), toque em Revelar numa sala ou desenhe uma área para revelar.',
    porQue: 'montar-a-cena',
    painel: 'breu',
    passos: () => [
      {
        alvo: { papel: 'button', nome: 'Mapa e clima', parcial: true, dentro: '[role="toolbar"]' },
        texto: 'Abra o grupo Mapa e clima, na barra de ferramentas.',
      },
      {
        alvo: { papel: 'button', nome: 'Breu, ferramenta do mestre' },
        texto: 'Escolha Breu (tecla B): é o que esconde dos jogadores o que eles ainda não viram.',
      },
      {
        alvo: { papel: 'button', nome: 'Revelar Cozinha' },
        texto: 'Toque em Revelar na Cozinha: o breu sai e os jogadores passam a ver a sala.',
      },
    ],
  },
  {
    id: 'teste',
    titulo: 'Faça um teste',
    dica: 'Dê dois cliques no Otto e role Medicina na ficha para examinar a mancha de sangue (DT 8).',
    porQue: 'pedir-testes',
    painel: 'testes',
    passos: () => [
      {
        alvo: { papel: 'button', nome: 'Abrir testes da ficha' },
        texto: 'Abra os Testes da ficha (tecla F). É daqui que se rola por um personagem.',
      },
      {
        alvo: { papel: 'button', nome: 'Testar Medicina', parcial: true },
        texto:
          'Confira, no alto, que o Otto (o médico do grupo) está escolhido e toque em Medicina. Com 8 ou mais, ele descobre que o sangue é de ontem.',
      },
    ],
  },
  {
    id: 'pista',
    titulo: 'Mostre o bilhete',
    dica: 'Na aba Guia, abra o Bilhete rasgado e marque Visível no mapa, ou entregue-o a alguém.',
    porQue: 'pistas-e-relogios',
    passos: () => [
      {
        alvo: { papel: 'tab', nome: 'Guia' },
        texto: 'Abra a aba Guia, no painel da direita.',
      },
      {
        alvo: { papel: 'button', nome: 'Abrir pista Bilhete rasgado' },
        texto: 'Nas pistas da cena, abra o Bilhete rasgado.',
      },
      {
        alvo: { css: '[aria-label="Visível no mapa para os jogadores"]' },
        texto:
          'Marque Visível no mapa: o bilhete aparece no mapa para os jogadores. Mostre uma pista quando alguém procura no lugar certo.',
      },
    ],
  },
  {
    id: 'vulto',
    titulo: 'Revele o vulto',
    dica: 'Selecione o token escondido no quarto do casal e toque em Revelar para os jogadores.',
    porQue: 'montar-a-cena',
    passos: (v) => [
      ...noMapa(
        ondeEsta(v, 'Vulto do quarto'),
        'O vulto está escondido no quarto do casal: só você o vê, apagado. Clique nele.',
      ),
      {
        alvo: { papel: 'button', nome: 'Revelar para os jogadores' },
        texto: 'Toque em Revelar para os jogadores: agora todos o veem. É hora do susto.',
      },
    ],
  },
  {
    id: 'combate',
    titulo: 'Comece um combate',
    dica: 'Toque em Iniciar combate e chame os dois investigadores e o Vulto do quarto.',
    porQue: 'combate',
    passos: () => [
      {
        alvo: { papel: 'button', nome: 'Iniciar combate' },
        texto: 'Toque em Iniciar combate, no topo.',
      },
      {
        alvo: {
          papel: 'button',
          nome: 'Pedir iniciativa (',
          parcial: true,
          dentro: '[role="dialog"]',
        },
        texto: 'Marque a Rita, o Otto e o Vulto do quarto e peça a iniciativa.',
      },
      {
        alvo: { papel: 'button', nome: 'Começar', parcial: true, dentro: '[role="dialog"]' },
        texto: 'Todos rolaram: toque em Começar.',
      },
      {
        alvo: { papel: 'button', nome: 'Rolar online a iniciativa de ', parcial: true },
        texto:
          'Num caso de verdade, cada jogador rola a sua iniciativa. Aqui você rola por todos: toque em Rolar em cada um.',
      },
    ],
  },
  {
    id: 'dano',
    titulo: 'Aplique dano',
    dica: 'No cartão de quem levou o golpe, use o − do PV.',
    porQue: 'combate',
    passos: () => [
      {
        alvo: { papel: 'tab', nome: 'Ordem' },
        texto: 'Abra a aba Ordem, no painel da esquerda: é a ordem da rodada.',
      },
      {
        alvo: { papel: 'button', nome: 'Tirar 1 PV de ', parcial: true },
        texto:
          'Pratique o dano: faça de conta que o vulto acertou a Rita e use o − do PV no cartão dela. Numa sessão, é no cartão de quem levou o golpe.',
      },
    ],
  },
  {
    id: 'encerrar',
    titulo: 'Encerre o combate',
    dica: 'Quando o vulto cair, toque em Encerrar combate.',
    porQue: 'combate',
    passos: () => [
      {
        alvo: { papel: 'button', nome: 'Encerrar combate' },
        texto: 'Quando o vulto cair (ou quando a cena pedir), toque em Encerrar combate.',
      },
      {
        alvo: { papel: 'button', nome: 'Encerrar combate', dentro: '[role="dialog"]' },
        texto: 'Confirme: a mesa volta ao modo exploração.',
      },
    ],
  },
];

export interface SinaisDoTreino {
  visao: VisaoDaMesa;
  /** Os eventos do registro (o histórico mais os que chegaram ao vivo). */
  eventos: readonly EventoDaMesa[];
  meuId: string;
  escudoAberto: boolean;
}

/** As tarefas que o estado e o registro da mesa já mostram como feitas. */
export function tarefasCumpridas({
  visao,
  eventos,
  meuId,
  escudoAberto,
}: SinaisDoTreino): Set<IdDaTarefa> {
  const feitas = new Set<IdDaTarefa>();
  const houve = (tipo: EventoDaMesa['type']) => eventos.some((e) => e.type === tipo);

  if (escudoAberto) feitas.add('escudo');
  if (eventos.some((e) => e.type === 'chat.message' && e.narracao && e.autorId === meuId)) {
    feitas.add('narrar');
  }
  if (moveuNoTreino(visao.tokens.filter((t) => t.personagemId))) feitas.add('mover');
  if (revelouNoTreino(visao.breu)) feitas.add('breu');
  if (houve('test.resolved')) feitas.add('teste');
  const pistaVisivel = visao.pistas.some((p) => 'visivel' in p && p.visivel);
  if (pistaVisivel || visao.inventario.length > 0) feitas.add('pista');
  if (visao.tokens.some((t) => !t.personagemId && !t.oculto)) feitas.add('vulto');
  if (houve('combat.started') || visao.combate?.ativo) feitas.add('combate');
  if (houve('combat.vitalsChanged')) feitas.add('dano');
  if (houve('combat.ended')) feitas.add('encerrar');
  return feitas;
}

/** A apresentação da mesa, na primeira vez no treino: onde fica cada coisa. */
export const APRESENTACAO_DA_MESA: readonly ParadaDaApresentacao[] = [
  {
    titulo: 'Bem-vindo à mesa',
    texto:
      'Esta é a mesa do mestre, onde a sessão acontece. Em um minuto, mostro onde fica cada coisa. Depois, você mestra o caso de treino com a gente apontando o caminho.',
  },
  {
    alvo: { css: '.mesa-topo' },
    titulo: 'O topo',
    texto:
      'O nome do caso, a sessão, o combate e o Escudo, a sua tela secreta. Quem está online também aparece aqui.',
  },
  {
    alvo: { css: '[role="toolbar"][aria-label="Ferramentas"]' },
    titulo: 'As ferramentas',
    texto:
      'Mover, medir, marcar um ponto e os grupos de ferramentas do mestre: Mapa e clima, Peças e Investigação. Cada uma tem uma tecla.',
  },
  {
    alvo: { css: 'aside.mesa-esquerda' },
    titulo: 'Fichas, NPCs e ordem',
    texto:
      'Os investigadores, com PV e PD. Na aba NPCs, você cria os NPCs do caso e os põe no mapa. No combate, a aba Ordem mostra de quem é a vez.',
  },
  {
    alvo: { css: '.mesa-palco' },
    titulo: 'O mapa',
    texto:
      'Arraste o fundo para mover e use a roda do mouse para o zoom. Dois cliques num token abrem a ficha. O que está hachurado, os jogadores não veem.',
  },
  {
    alvo: { css: '[role="toolbar"][aria-label="Zoom do mapa"]' },
    titulo: 'O zoom',
    texto: 'Aproximar, afastar e enquadrar o mapa inteiro de novo.',
  },
  {
    alvo: { css: '[aria-label="Chat e registros"]' },
    titulo: 'Chat, registro e Guia',
    texto:
      'O chat da mesa, o registro do que aconteceu, as pistas entregues, os itens e o Guia: a abertura do caso e o roteiro.',
  },
  {
    alvo: { css: '.treino' },
    titulo: 'As suas missões',
    texto:
      'Dez missões, uma de cada vez. Um anel mostra onde clicar e cada missão se marca sozinha. Rever a apresentação traz esta volta de novo.',
  },
];

/** O vulto atacou: a janela da reação abre no meio de qualquer missão do combate. */
const ESCOLHER_A_REACAO: PassoDoTutorial = {
  alvo: { papel: 'button', nome: 'Esquivar', parcial: true, dentro: '[role="dialog"]' },
  texto:
    'O vulto atacou a Rita! Escolha a reação: Esquivar rola a Acrobacia dela contra o golpe. Se passar, ela não leva dano.',
};

const REACAO: readonly PassoDoTutorial[] = [
  ESCOLHER_A_REACAO,
  {
    alvo: { papel: 'button', nome: 'Rolar', dentro: '[role="dialog"]' },
    texto: 'Toque em Rolar: o app sorteia os dados e soma os maiores.',
  },
  {
    alvo: { papel: 'button', nome: 'Enviar resultado', dentro: '[role="dialog"]' },
    texto: 'Confira os dados e toque em Enviar resultado: só aí a rolagem vale para a mesa.',
  },
];

/** Na ordem do caso: conhecer a ficha, falar, explorar, investigar e lutar. */
export const TAREFAS_DO_JOGADOR: readonly TarefaDoTreino[] = [
  {
    id: 'ficha',
    titulo: 'Abra a ficha da Rita',
    dica: 'Toque em Ficha de Rita, no topo (ou aperte C).',
    porQue: 'a-ficha',
    passos: () => [
      {
        alvo: { papel: 'button', nome: 'Ficha de Rita' },
        texto:
          'Toque em Ficha de Rita, no topo (ou aperte C). Ali estão os atributos, as perícias, os PV e os PD dela.',
      },
    ],
  },
  {
    id: 'chat',
    titulo: 'Diga o que a Rita faz',
    dica: 'Escreva no chat, no painel da direita, e aperte Enter.',
    porQue: 'na-mesa',
    passos: () => [
      {
        alvo: { css: '[aria-label="Chat e registros"] input[placeholder^="Fale como"]' },
        texto:
          'Escreva aqui o que a Rita faz ("Rita entra devagar, de lanterna na mão") e aperte Enter. O mestre responde.',
      },
    ],
  },
  {
    id: 'mover',
    titulo: 'Leve a Rita até a mancha',
    dica: 'Arraste o token da Rita (RP) até perto do ponto 1, a mancha no tapete.',
    porQue: 'na-mesa',
    // O anel vai no destino (a mancha); sem ela no mapa, na própria Rita.
    passos: (v) => {
      const mancha = pontoDe(v.pois);
      return mancha
        ? noMapa(
            mancha,
            'Arraste o token da Rita (o RP) até aqui, perto da mancha de sangue. Você move só o seu token.',
          )
        : noMapa(
            ondeEsta(v, 'Rita Paiva'),
            'Arraste a Rita até perto da mancha de sangue (o ponto 1). Você move só o seu token.',
          );
    },
  },
  {
    id: 'teste',
    titulo: 'Role o teste pedido',
    dica: 'Quando o mestre pedir um teste, toque em Rolar na janela que abrir.',
    porQue: 'fazer-um-teste',
    passos: () => [
      {
        alvo: { papel: 'button', nome: 'Rolar ', parcial: true, dentro: '[role="dialog"]' },
        texto:
          'O mestre pediu um teste: toque em Rolar. O app soma o atributo e a perícia da ficha e compara com a dificuldade.',
      },
    ],
  },
  {
    id: 'investigar',
    titulo: 'Investigue a mancha',
    dica: 'Clique no ponto 1 do mapa e toque em Investigar.',
    porQue: 'investigar',
    passos: (v) => [
      ...noMapa(
        pontoDe(v.pois),
        'Clique no ponto 1, a mancha de sangue: é um ponto de interesse, algo para examinar.',
      ),
      {
        alvo: { papel: 'button', nome: 'Investigar', parcial: true },
        texto:
          'Toque em Investigar: a Rita rola o teste de graça e descobre o que o total alcançar.',
      },
    ],
  },
  {
    id: 'guardar',
    titulo: 'Guarde o bilhete',
    dica: 'Leve a Rita até o bilhete, clique nele e toque em Guardar pista.',
    porQue: 'pistas',
    passos: (v) => [
      ...noMapa(
        pontoDe(v.pistas),
        'Leve a Rita até o bilhete e clique nele. Uma pista no mapa só vai para quem está perto.',
      ),
      {
        alvo: { papel: 'button', nome: 'Guardar pista' },
        texto: 'Toque em Guardar pista: o bilhete vai para o inventário da Rita.',
      },
    ],
  },
  {
    id: 'apresentar',
    titulo: 'Apresente o bilhete ao grupo',
    dica: 'No painel da direita, abra Pistas e toque em Apresentar ao grupo.',
    porQue: 'pistas',
    passos: () => [
      {
        alvo: {
          papel: 'tab',
          nome: 'Pistas',
          parcial: true,
          dentro: '[aria-label="Chat e registros"]',
        },
        texto: 'Abra Pistas, no painel da direita: as pistas que a Rita guardou.',
      },
      {
        alvo: { papel: 'button', nome: 'Apresentar ao grupo' },
        texto:
          'Toque em Apresentar ao grupo: a pista que só você tinha passa a ser de todos, e o mestre fica sabendo.',
      },
    ],
  },
  {
    id: 'iniciativa',
    titulo: 'Role a iniciativa',
    dica: 'Quando o combate começar, role a iniciativa da Rita na janela que abrir.',
    porQue: 'combate',
    passos: () => [
      {
        alvo: { papel: 'button', nome: 'Rolar online a iniciativa de ', parcial: true },
        texto:
          'Combate! Role a iniciativa da Rita: Físico mais Percepção. Quem tira mais age primeiro.',
      },
    ],
  },
  {
    id: 'atacar',
    titulo: 'Ataque o vulto',
    dica: 'Na sua vez, toque em Atacar com a pistola e clique no vulto.',
    porQue: 'combate',
    passos: (v) => [
      {
        alvo: { papel: 'button', nome: 'Atacar com Pistola', parcial: true },
        texto: 'É a sua vez: toque em Atacar com a pistola.',
      },
      ...noMapa(ondeEsta(v, 'Vulto do quarto'), 'Agora clique no vulto: ele é o alvo.').map(
        (passo) => ({ ...passo, requer: { papel: 'button' as const, nome: 'Cancelar mira' } }),
      ),
      {
        alvo: { papel: 'button', nome: 'Atacar', dentro: '[role="dialog"]' },
        texto:
          'Confira o alvo e a arma e toque em Atacar. O vulto reage, e o app compara a Pontaria da Rita com a reação dele.',
      },
      ...REACAO,
    ],
  },
  {
    id: 'turno',
    titulo: 'Encerre o turno',
    dica: 'Depois de agir, toque em Encerrar turno: a vez passa para o próximo.',
    porQue: 'combate',
    passos: () => [
      {
        alvo: { papel: 'button', nome: 'Encerrar turno' },
        texto: 'Já agiu? Toque em Encerrar turno: a vez passa para o próximo da ordem.',
      },
      ...REACAO,
    ],
  },
];

export interface SinaisDoJogador {
  visao: VisaoDaMesa;
  /** Os eventos do registro (o histórico mais os que chegaram ao vivo). */
  eventos: readonly EventoDaMesa[];
  meuId: string;
  fichaAberta: boolean;
}

/** As tarefas do treino de jogador que o estado e o registro da mesa já mostram como feitas. */
export function tarefasDoJogadorCumpridas({
  visao,
  eventos,
  meuId,
  fichaAberta,
}: SinaisDoJogador): Set<IdDaTarefa> {
  const feitas = new Set<IdDaTarefa>();
  const houve = (tipo: EventoDaMesa['type']) => eventos.some((e) => e.type === tipo);
  const testes = eventos.filter((e) => e.type === 'test.resolved' && !e.doAtaque).length;

  if (fichaAberta) feitas.add('ficha');
  if (eventos.some((e) => e.type === 'chat.message' && !e.narracao && e.autorId === meuId)) {
    feitas.add('chat');
  }
  if (moveuNoTreino(visao.tokens.filter((t) => t.personagemId))) feitas.add('mover');
  // O primeiro teste é o que o mestre pede; o seguinte (ou uma descoberta) é a investigação.
  if (testes >= 1) feitas.add('teste');
  if (testes >= 2 || houve('poi.infoRevealed')) feitas.add('investigar');
  if (visao.inventario.length > 0) feitas.add('guardar');
  if (visao.inventario.some((i) => i.apresentada) || houve('clue.presented')) {
    feitas.add('apresentar');
  }
  if (houve('combat.started') || visao.combate?.ativo) feitas.add('iniciativa');
  if (
    eventos.some(
      (e) => e.type === 'combat.attackResolved' && e.atacanteId === ID_DA_RITA_NO_COMBATE,
    ) ||
    houve('combat.ended')
  ) {
    // Com o combate acabado, não há mais o que atacar: a missão não fica presa.
    feitas.add('atacar');
  }
  if (houve('combat.roundChanged') || houve('combat.ended')) feitas.add('turno');
  return feitas;
}

/** A apresentação da mesa para quem joga, na primeira vez no treino. */
export const APRESENTACAO_DO_JOGADOR: readonly ParadaDaApresentacao[] = [
  {
    titulo: 'Bem-vindo à mesa',
    texto:
      'É aqui que o caso acontece. Você joga com a Rita Paiva, investigadora da Ordem, e o Mestre do treino conduz a história. Em um minuto, mostro onde fica cada coisa.',
  },
  {
    alvo: { css: '.mesa-topo' },
    titulo: 'O topo',
    texto: 'O nome do caso, quem está online e a ficha da Rita, sempre a um toque (tecla C).',
  },
  {
    alvo: { css: '.mesa-palco' },
    titulo: 'O mapa',
    texto:
      'Arraste o fundo para mover e use a roda do mouse para o zoom. Você arrasta o token da Rita; o escuro é o que ela ainda não viu.',
  },
  {
    alvo: { css: '[aria-label="Chat e registros"]' },
    titulo: 'Chat e registro',
    texto:
      'Aqui você fala com a mesa e lê a narração do mestre. O registro guarda o que aconteceu, e Pistas, o que a Rita achou.',
  },
  {
    alvo: { css: '.treino' },
    titulo: 'As suas missões',
    texto:
      'Dez missões, uma de cada vez. Um anel mostra onde clicar e cada missão se marca sozinha. O mestre responde a cada passo: espere um instante por ele.',
  },
];
