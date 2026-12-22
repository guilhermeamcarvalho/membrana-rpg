// O menu de contexto do palco (issue 244): o que aparece no clique direito parado (ou no toque
// longo) sobre um token, um prop ou o mapa vazio, para quem está olhando. Item que não se aplica
// não aparece. As ações em si a mesa faz (MenuDeContexto.tsx), com os comandos de sempre.
import type { ComandoDaMesa, MapaNaMesa, PropNaMesa, TokenNaMesa } from '@membrana/shared';
import type { Ponto } from './camera.ts';
import type { NomeDoIcone } from '../ui/icones.tsx';
import { dentroDoMapa, girar, ordemDeTras, pontoLivre, proximaOrdem } from './interacao.ts';

export type AlvoDoMenu =
  { tipo: 'token'; token: TokenNaMesa } | { tipo: 'prop'; prop: PropNaMesa } | { tipo: 'mapa' };

export type AcaoDoMenu =
  | 'centralizar'
  | 'atacar'
  | 'ocultar'
  | 'mostrar'
  | 'duplicar-npc'
  | 'investigar-npc'
  | 'editar-investigacao'
  | 'tirar-investigacao'
  | 'apagar-token'
  | 'travar'
  | 'destravar'
  | 'girar'
  | 'frente'
  | 'tras'
  | 'duplicar-prop'
  | 'apagar-prop'
  | 'marcar'
  | 'puxar-camera'
  | 'trazer-grupo';

export interface ItemDoMenu {
  acao: AcaoDoMenu;
  rotulo: string;
  icone: NomeDoIcone;
}

const ITENS: Record<AcaoDoMenu, Omit<ItemDoMenu, 'acao'>> = {
  centralizar: { rotulo: 'Centralizar', icone: 'target' },
  atacar: { rotulo: 'Atacar este alvo', icone: 'sword' },
  ocultar: { rotulo: 'Ocultar dos jogadores', icone: 'eyeoff' },
  mostrar: { rotulo: 'Mostrar aos jogadores', icone: 'eye' },
  'duplicar-npc': { rotulo: 'Duplicar NPC', icone: 'copy' },
  'investigar-npc': { rotulo: 'Tornar investigável', icone: 'search' },
  'editar-investigacao': { rotulo: 'Editar investigação', icone: 'edit' },
  'tirar-investigacao': { rotulo: 'Deixar de ser investigável', icone: 'close' },
  'apagar-token': { rotulo: 'Apagar token', icone: 'trash' },
  travar: { rotulo: 'Travar', icone: 'lock' },
  destravar: { rotulo: 'Destravar', icone: 'lock' },
  girar: { rotulo: 'Girar', icone: 'refresh' },
  frente: { rotulo: 'Trazer para frente', icone: 'layers' },
  tras: { rotulo: 'Enviar para trás', icone: 'layers' },
  'duplicar-prop': { rotulo: 'Duplicar', icone: 'copy' },
  'apagar-prop': { rotulo: 'Apagar prop', icone: 'trash' },
  marcar: { rotulo: 'Marcar ponto aqui', icone: 'pin' },
  'puxar-camera': { rotulo: 'Puxar câmera de todos aqui', icone: 'eye' },
  'trazer-grupo': { rotulo: 'Trazer o grupo aqui', icone: 'users' },
};

const item = (acao: AcaoDoMenu): ItemDoMenu => ({ acao, ...ITENS[acao] });

/**
 * Os itens do menu para este alvo. `podeAtacar`: a HUD do turno pode atacar este token agora
 * (combate, vez de quem olha, nenhum ataque em andamento). `investigavel`: o NPC já é um ponto
 * de interesse (um ponto preso ao token).
 */
export function itensDoMenu(
  alvo: AlvoDoMenu,
  {
    mestre,
    podeAtacar,
    investigavel = false,
  }: { mestre: boolean; podeAtacar: boolean; investigavel?: boolean },
): ItemDoMenu[] {
  if (alvo.tipo === 'token') {
    const { token } = alvo;
    return [
      item('centralizar'),
      ...(podeAtacar ? [item('atacar')] : []),
      ...(mestre
        ? [
            item(token.oculto ? 'mostrar' : 'ocultar'),
            ...(token.personagemId === null
              ? [
                  item('duplicar-npc'),
                  ...(investigavel
                    ? [item('editar-investigacao'), item('tirar-investigacao')]
                    : [item('investigar-npc')]),
                ]
              : []),
            item('apagar-token'),
          ]
        : []),
    ];
  }
  if (alvo.tipo === 'prop' && mestre) {
    return [
      item(alvo.prop.travado ? 'destravar' : 'travar'),
      item('girar'),
      item('frente'),
      item('tras'),
      item('duplicar-prop'),
      item('apagar-prop'),
    ];
  }
  return [item('marcar'), ...(mestre ? [item('puxar-camera'), item('trazer-grupo')] : [])];
}

/** Quanto o ponteiro pode andar entre apertar e soltar para ainda ser um clique, em px da tela. */
export const TOLERANCIA_DO_CLIQUE = 5;

/** Apertou e soltou quase no mesmo lugar: é clique (abre o menu), não arrasto (move a câmera). */
export const cliqueParado = (inicio: Ponto, fim: Ponto) =>
  Math.hypot(fim.x - inicio.x, fim.y - inicio.y) < TOLERANCIA_DO_CLIQUE;

/** Quanto segurar o dedo parado para abrir o menu no toque. */
export const TEMPO_DO_TOQUE_LONGO_MS = 500;

/**
 * O toque longo: um dedo parado por TEMPO_DO_TOQUE_LONGO_MS dispara com o ponto onde começou.
 * Mexer além da tolerância, soltar ou pôr o segundo dedo cancela.
 */
export function criarToqueLongo(aoDisparar: (ponto: Ponto) => void) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let inicio: Ponto | null = null;
  let disparou = false;
  const cancelar = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    inicio = null;
  };
  return {
    comecar(ponto: Ponto) {
      cancelar();
      disparou = false;
      inicio = ponto;
      timer = setTimeout(() => {
        timer = null;
        disparou = true;
        aoDisparar(ponto);
      }, TEMPO_DO_TOQUE_LONGO_MS);
    },
    mover(ponto: Ponto) {
      if (inicio && !cliqueParado(inicio, ponto)) cancelar();
    },
    cancelar,
    /** O último toque virou menu: o "tap" que vem depois não conta como clique. */
    disparou: () => disparou,
  };
}

export interface ContextoDoItem {
  mapa: Pick<MapaNaMesa, 'largura' | 'altura' | 'grade'>;
  tokens: readonly Pick<TokenNaMesa, 'x' | 'y'>[];
  props: readonly PropNaMesa[];
}

/**
 * O comando que o item manda, com o ponto do mapa onde o menu abriu. Nulo para o que a mesa faz
 * por conta própria: centralizar (câmera local), atacar (a mira da HUD), apagar (pede confirmação)
 * e trazer o grupo.
 */
export function comandoDoItem(
  acao: AcaoDoMenu,
  alvo: AlvoDoMenu,
  ponto: Ponto,
  { mapa, tokens, props }: ContextoDoItem,
): ComandoDaMesa | null {
  const celula = mapa.grade.celula;
  if (alvo.tipo === 'token') {
    const t = alvo.token;
    switch (acao) {
      case 'ocultar':
      case 'mostrar':
        return { type: 'token.update', tokenId: t.id, oculto: acao === 'ocultar' };
      case 'duplicar-npc': {
        const ao = pontoLivre({ x: t.x + celula, y: t.y }, tokens, mapa);
        return {
          type: 'token.create',
          nome: t.nome,
          imagem: t.imagem,
          ...ao,
          tamanho: t.tamanho,
          oculto: t.oculto,
        };
      }
      case 'investigar-npc':
        // O ponto nasce com o nome do NPC, preso ao token: o servidor põe onde o token está.
        return { type: 'poi.create', nome: t.nome, x: t.x, y: t.y, tokenId: t.id };
      default:
        return null;
    }
  }
  if (alvo.tipo === 'prop') {
    const p = alvo.prop;
    const mudar = (
      campos: Omit<Extract<ComandoDaMesa, { type: 'prop.update' }>, 'type' | 'propId'>,
    ) => ({ type: 'prop.update', propId: p.id, ...campos }) as const;
    switch (acao) {
      case 'travar':
      case 'destravar':
        return mudar({ travado: acao === 'travar' });
      case 'girar':
        return mudar({ rotacao: girar(p.rotacao) });
      case 'frente':
        return mudar({ ordem: proximaOrdem(props) });
      case 'tras':
        return mudar({ ordem: ordemDeTras(props) });
      case 'duplicar-prop':
        return {
          type: 'prop.create',
          imagem: p.imagem,
          ...dentroDoMapa({ x: p.x + celula, y: p.y + celula }, mapa),
          tamanho: p.tamanho,
          rotacao: p.rotacao,
        };
      default:
        break;
    }
  }
  switch (acao) {
    case 'marcar':
      return { type: 'board.ping', ...dentroDoMapa(ponto, mapa) };
    case 'puxar-camera':
      return { type: 'board.ping', ...dentroDoMapa(ponto, mapa), puxarCamera: true };
    default:
      return null;
  }
}

/**
 * O que está sob o ponto do mapa: o token de cima (o último desenhado), senão o prop de cima (a
 * maior camada), senão o mapa. Pela geometria: o token pelo raio, o prop pelo quadrado do tamanho
 * dele (sem contar a rotação, que só gira a imagem dentro dele).
 */
export function alvoNoPonto(
  ponto: Ponto,
  { tokens, props }: { tokens: readonly TokenNaMesa[]; props: readonly PropNaMesa[] },
  celula: number,
): AlvoDoMenu {
  const token = [...tokens]
    .reverse()
    .find((t) => Math.hypot(ponto.x - t.x, ponto.y - t.y) <= (t.tamanho * celula) / 2);
  if (token) return { tipo: 'token', token };
  const prop = [...props]
    .sort((a, b) => b.ordem - a.ordem)
    .find((p) => {
      const meio = (p.tamanho * celula) / 2;
      return Math.abs(ponto.x - p.x) <= meio && Math.abs(ponto.y - p.y) <= meio;
    });
  return prop ? { tipo: 'prop', prop } : { tipo: 'mapa' };
}
