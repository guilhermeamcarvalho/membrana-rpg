// O treino de mestre (tutorial): as tarefas do painel e como cada uma se marca sozinha, olhando o
// que a mesa já mostra (o estado e os eventos do registro). Nada aqui manda comando: é só leitura.
import {
  moveuNoTreino,
  revelouNoTreino,
  type EventoDaMesa,
  type VisaoDaMesa,
} from '@membrana/shared';
import type { PassoDoTutorial } from '../tutorial/alvo.ts';
import type { ParadaDaApresentacao } from '../tutorial/Apresentacao.tsx';

export type IdDaTarefa =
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

export interface TarefaDoTreino {
  id: IdDaTarefa;
  titulo: string;
  /** Onde fica, em uma frase. */
  dica: string;
  /** A entrada de "Como mestrar" no Arquivo que explica o porquê. */
  porQue: string;
  /**
   * Onde clicar, passo a passo, na ordem em que as coisas vão abrindo: o apontador mostra o mais
   * adiantado que está na tela. Os pontos do mapa vêm do estado da mesa (onde o token está agora).
   */
  passos: (visao: VisaoDaMesa) => PassoDoTutorial[];
}

const ondeEsta = (visao: VisaoDaMesa, nome: string) => {
  const token = visao.tokens.find((t) => t.nome === nome);
  return token ? { x: token.x, y: token.y } : undefined;
};

const noMapa = (ponto: { x: number; y: number } | undefined, texto: string): PassoDoTutorial[] =>
  ponto ? [{ ponto, texto }] : [];

const ESCUDO: PassoDoTutorial = {
  alvo: { papel: 'button', nome: 'Escudo' },
  texto: 'Clique em Escudo, no topo (ou aperte E).',
};

/** Na ordem de uma sessão: preparar, abrir a cena, investigar, lutar. */
export const TAREFAS_DO_MESTRE: readonly TarefaDoTreino[] = [
  {
    id: 'escudo',
    titulo: 'Abra o mini-Escudo',
    dica: 'Aperte E (ou Escudo, na barra de cima) e veja a ameaça e o relógio do caso.',
    porQue: 'o-escudo',
    passos: () => [
      {
        ...ESCUDO,
        texto:
          'Clique em Escudo, no topo (ou aperte E). É a sua tela secreta: a ameaça, o relógio e as pistas do caso, sem os jogadores verem.',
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
    passos: (v) =>
      noMapa(
        ondeEsta(v, 'Rita Paiva'),
        'Arraste a Rita até a mancha de sangue. O jogador move o próprio token; você move qualquer um.',
      ),
  },
  {
    id: 'breu',
    titulo: 'Revele outra parte da casa',
    dica: 'Na ferramenta Breu (B), toque em Revelar numa sala ou desenhe uma área para revelar.',
    porQue: 'montar-a-cena',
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
    passos: () => [
      {
        alvo: { papel: 'button', nome: 'Abrir testes da ficha' },
        texto: 'Abra os Testes da ficha (tecla F). É daqui que se rola por um personagem.',
      },
      {
        alvo: { papel: 'button', nome: 'Testar Medicina', parcial: true },
        texto:
          'Em Personagem para testar, escolha o Otto (o médico do grupo) e toque em Medicina. Com 8 ou mais, ele descobre que o sangue é de ontem.',
      },
    ],
  },
  {
    id: 'pista',
    titulo: 'Mostre o bilhete',
    dica: 'No mini-Escudo, aba Pistas, mostre o Bilhete rasgado, ou entregue-o a alguém.',
    porQue: 'pistas-e-relogios',
    passos: () => [
      ESCUDO,
      {
        alvo: { papel: 'tab', nome: 'Pistas', dentro: '.mesa-gaveta' },
        texto: 'Abra a aba Pistas do mini-Escudo.',
      },
      {
        alvo: { css: '[aria-label="Visível para os jogadores: Bilhete rasgado"]' },
        texto:
          'Ligue o olho do Bilhete rasgado: ele aparece no mapa para os jogadores. Mostre uma pista quando alguém procura no lugar certo.',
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
        texto: 'O vulto acertou alguém? Use o − do PV no cartão de quem levou o golpe.',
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
    titulo: 'Fichas e ordem',
    texto: 'Os investigadores, com PV e PD. No combate, a aba Ordem mostra de quem é a vez.',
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
