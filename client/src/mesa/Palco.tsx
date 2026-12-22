// O palco da mesa (Konva). Camadas de baixo para cima: mapa e grade, props, salas, breu, pistas
// e tokens. Tudo em pixels do mapa; a câmera (posição e zoom) fica no Stage.
// Navegar: roda do mouse ou pinça para o zoom; arrastar no vazio do mapa, botão direito, botão do
// meio, espaço + arrasto ou dois dedos para mover o mapa. Um dedo (ou botão esquerdo sobre um item)
// arrasta token e prop.
// Clicar num token ou prop seleciona e mostra a barra dele; as setas movem o token uma célula;
// Esc tira a seleção. Com a ferramenta do breu aberta, o botão esquerdo desenha (Breu.tsx).
// Clique direito parado (ou toque longo) abre o menu de contexto do que está sob ele; Alt + clique
// marca um ponto e Shift + clique do mestre puxa a câmera de todos para lá (issue 244).
// Desempenho no celular: as camadas estáticas não escutam clique, a grade é um
// traço só e a densidade de pixels vai no máximo a 2.
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type RefObject,
} from 'react';
import Konva from 'konva';
import type { KonvaEventObject } from 'konva/lib/Node';
import { Stage } from 'react-konva';
import type {
  ArmaOp2,
  ComandoDaMesa,
  FormaDoBreu,
  MapaNaMesa,
  MoldeNaMesa,
  PoiNaMesa,
  RespostaDoComando,
  TokenNaMesa,
  VisaoDaMesa,
} from '@membrana/shared';
import { Icon, useConfirmacao, useToast } from '../ui/index.ts';
import { BarraDoProp, BarraDoToken, nomeDoProp } from './Barras.tsx';
import { MenuDeContexto } from './MenuDeContexto.tsx';
import { ModalEditarPoi } from '../mestre/EditorPoi.tsx';
import {
  alvoNoPonto,
  cliqueParado,
  comandoDoItem,
  criarToqueLongo,
  itensDoMenu,
  type AcaoDoMenu,
  type AlvoDoMenu,
  type ItemDoMenu,
} from './menuDoPalco.ts';
import { CamadaDoMapa } from './camadas/Mapa.tsx';
import { CamadaDoBreu } from './camadas/Breu.tsx';
import { CamadaDeLuz } from './camadas/Luz.tsx';
import { CamadaDePistas, CamadaDePois, CamadaDeSalas } from './camadas/Elementos.tsx';
import { CamadaDePassagens } from './camadas/Passagens.tsx';
import { CamadaDePortas } from './camadas/Portas.tsx';
import { CamadaDeItensNoChao } from './camadas/ItensNoChao.tsx';
import { CamadaDeMedicao, CamadaDePulsos } from './camadas/Ferramentas.tsx';
import { CamadaDoAtaque } from './camadas/Ataque.tsx';
import { CamadaDeDesenhoDaSala, type TracoDaSala } from './Salas.tsx';
import {
  arrastar,
  caminhoDaCamera,
  centralizarEm,
  centroDaArea,
  enquadrar,
  paraOMapa,
  PASSO_DO_ZOOM,
  pinca,
  zoomNoPonto,
  type Camera,
  type Ponto,
  type Tamanho,
} from './camera.ts';
import { dentroDoMapa, destinoDaSeta, digitando, podeArrastar } from './interacao.ts';
import {
  DURACAO_DO_PULSO_MS,
  type Medicao,
  type ModoDoPalco,
  type PulsoNoMapa,
} from './medicao.ts';
import { CamadaDeDesenhoDoBreu, type PincelDoBreu, type TracoDoBreu } from './Breu.tsx';
import { NevoaNasAreas } from './NevoaDaMembrana.tsx';
import { CamadaDeProps } from './Props.tsx';
import { CamadaDaMira } from './camadas/Mira.tsx';
import { criarCanal } from './camadas/Movimento.tsx';
import { CamadaDasEtiquetasDosMoldes, CamadaDosMoldes } from './camadas/Moldes.tsx';
import { moldeDoArrasto, type FormaDoMolde } from './moldes.ts';
import { alcanceDoMovimento } from './hud.ts';
import { CamadaDeTokens, raioDoToken } from './Tokens.tsx';
import type { VidaNoToken } from './vidaNoToken.ts';

Konva.pixelRatio = Math.min(typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1, 2);

export type Selecao = { tipo: 'token' | 'prop' | 'pista'; id: string } | null;

export interface PalcoProps {
  visao: VisaoDaMesa & { mapa: MapaNaMesa };
  arrastando: Record<string, { x: number; y: number }>;
  /** Quem está olhando: o token dele ganha destaque e o botão "centralizar". */
  meuId: string;
  /** Nome de cada pessoa do caso, para dizer de quem é cada token. */
  nomes: Readonly<Record<string, string>>;
  campanhaId: string;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  /** O ponto do mapa no meio da tela, atualizado a cada movimento (onde os painéis põem coisas). */
  centroRef?: RefObject<Ponto | null>;
  /** Escolhendo um ponto (como em "Trazer o grupo"): o próximo clique no mapa responde aqui. */
  aoEscolherPonto?: ((ponto: Ponto) => void) | null;
  /** Uma imagem do computador solta sobre o mapa (RF-24), com o ponto do mapa onde caiu. */
  aoSoltarImagem?: (arquivo: File, ponto: Ponto) => void;
  /** Ferramenta do breu aberta (só o mestre): o botão esquerdo desenha com este pincel. */
  pincelDoBreu?: PincelDoBreu | null;
  /** A forma que o mestre acabou de desenhar, para cobrir ou revelar conforme o pincel. */
  aoDesenharBreu?: (forma: FormaDoBreu) => void;
  /** Ferramenta da névoa aberta (só o mestre): o botão esquerdo desenha uma área de névoa. */
  tracoDaNevoa?: TracoDoBreu | null;
  /** A área de névoa que o mestre acabou de desenhar. */
  aoDesenharNevoa?: (forma: FormaDoBreu) => void;
  /** Ferramenta de salas aberta (só o mestre): o botão esquerdo desenha a área da sala. */
  tracoDaSala?: TracoDaSala | null;
  /** A área que o mestre acabou de desenhar para a sala. */
  aoDesenharSala?: (area: Ponto[]) => void;
  /** Ferramenta ativa no palco (#79): mover (padrão), medir distância ou marcar ponto. */
  modo?: ModoDoPalco;
  /** Último pulso recebido da sala para animar no mapa (#79). */
  ultimoPulso?: PulsoNoMapa | null;
  /** Clique no mapa com a ferramenta "Marcar ponto" ativa. */
  aoMarcarPonto?: (ponto: Ponto) => void;
  /** Clique em um marcador de ponto de interesse para abrir seu cartão (#85). */
  aoAbrirPoi?: (poiId: string) => void;
  /** Clique numa passagem para outra cena (issue 230). */
  aoAbrirPassagem?: (passagemId: string) => void;
  /** Clique numa porta interna ligada ao Breu (issue 231). */
  aoAbrirPorta?: (portaId: string) => void;
  /** Clique num item largado no chão do mapa (issue 242). */
  aoAbrirItemNoChao?: (itemChaoId: string) => void;
  /** O nome de cada cena do caso, pelo id: a etiqueta da passagem diz para onde leva. */
  nomesDasCenas?: Readonly<Record<string, string>>;
  /** Clique em um marcador de pista no mapa para guardá-la ou editá-la (#87, #88). */
  aoAbrirPista?: (pistaId: string) => void;
  /** Token que está no turno atual do combate, para receber destaque no mapa. */
  turnoTokenId?: string | null;
  /** PV e estado de cada token no combate (issue 234). */
  vidas?: ReadonlyMap<string, VidaNoToken>;
  /** Sala que o mestre pediu para mostrar/focar no mapa. */
  salaFocada?: { salaId: string; seq: number } | null;
  /** Ponto (como uma pista vinda da Guia) que o mestre pediu para centralizar no mapa. */
  pontoFocado?: { x: number; y: number; seq: number } | null;
  /** Sobe a cada pedido de ver o mapa inteiro ("Enquadrar mapa" na paleta, issue 245). */
  enquadrarSeq?: number;
  /** Sala sob o cursor do mouse na lista, para destaque suave no mapa. */
  salaHoverId?: string | null;
  /** A HUD do turno pode atacar este token agora: o menu oferece "Atacar este alvo" (issue 244). */
  podeAtacarToken?: (token: TokenNaMesa) => boolean;
  /** "Atacar este alvo" no menu: entra no ataque da HUD com este alvo. */
  aoAtacarToken?: (token: TokenNaMesa) => void;
  /** "Trazer o grupo aqui" no menu do mestre. */
  aoTrazerGrupo?: (ponto: Ponto) => void;
  /** A câmera mudou (zoom, arrasto, enquadrar): o tutorial acompanha onde as coisas estão na tela. */
  aoMudarCamera?: (camera: Camera, caixa: HTMLElement) => void;
  /** Duplo clique num token: a ficha dele numa gaveta sobre a mesa (issue 246). */
  aoAbrirToken?: (token: TokenNaMesa) => void;
  /** No combate, a câmera desliza até o token da vez a cada turno (issue 246). */
  seguirAVez?: boolean;
  /** Liga e desliga o seguir a vez, pelo botão da barra de zoom. */
  aoAlternarSeguirAVez?: () => void;
  /**
   * Mirando um ataque (issue 238): quem ataca e a arma (nula: descrita na hora). O mapa desenha o
   * alcance e, sob o ponteiro, a distância até o alvo.
   */
  mira?: {
    atacanteId?: string | null;
    origemTokenId?: string | null;
    arma: ArmaOp2 | null;
    area?: { raio: number; fumaca?: boolean };
  } | null;
  /** A forma que o modo Área desenha (issue 238). */
  formaDoMolde?: FormaDoMolde;
  /** Clique na etiqueta de um molde (de quem o pôs, ou do mestre). */
  aoAbrirMolde?: (moldeId: string) => void;
}

/** O menu de contexto aberto: o que está sob o clique, o ponto do mapa e onde ele aparece. */
interface MenuAberto {
  alvo: AlvoDoMenu;
  ponto: Ponto;
  tela: Ponto;
  itens: ItemDoMenu[];
}

/** Quanto a câmera leva para chegar ao ponto puxado pelo mestre. */
const DURACAO_DA_CAMERA_PUXADA_MS = 600;

const reduzirMovimento = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Largura e altura aproximadas do menu, para ele não sair do palco. */
const LARGURA_DO_MENU = 240;
const ALTURA_DO_ITEM = 36;

/** Os dois toques, na tela, relativos ao palco. */
function doisToques(evento: TouchEvent, palco: HTMLElement): [Ponto, Ponto] | null {
  const [a, b] = [evento.touches[0], evento.touches[1]];
  if (!a || !b) return null;
  const caixa = palco.getBoundingClientRect();
  return [
    { x: a.clientX - caixa.left, y: a.clientY - caixa.top },
    { x: b.clientX - caixa.left, y: b.clientY - caixa.top },
  ];
}

const SEM_CENAS: Readonly<Record<string, string>> = {};
const SEM_MOLDES: readonly MoldeNaMesa[] = [];
const SEM_SALAS_MAPA: Readonly<Record<string, string>> = {};

/** Altura da barra do item, para ela ficar acima dele sem cobrir. */
const ALTURA_DA_BARRA = 52;

export function Palco({
  visao,
  arrastando,
  meuId,
  nomes,
  campanhaId,
  enviar,
  centroRef,
  aoEscolherPonto,
  aoSoltarImagem,
  pincelDoBreu,
  aoDesenharBreu,
  tracoDaNevoa,
  aoDesenharNevoa,
  tracoDaSala,
  aoDesenharSala,
  modo = 'mover',
  ultimoPulso = null,
  aoMarcarPonto,
  aoAbrirPoi,
  aoAbrirPassagem,
  aoAbrirPorta,
  aoAbrirItemNoChao,
  nomesDasCenas = SEM_CENAS,
  aoAbrirPista,
  turnoTokenId = null,
  vidas,
  salaFocada = null,
  pontoFocado = null,
  enquadrarSeq = 0,
  salaHoverId = null,
  podeAtacarToken,
  aoAtacarToken,
  aoTrazerGrupo,
  aoAbrirToken,
  aoMudarCamera,
  seguirAVez = false,
  aoAlternarSeguirAVez,
  mira = null,
  formaDoMolde = 'circulo',
  aoAbrirMolde,
}: PalcoProps) {
  const { mapa } = visao;
  const avisos = useToast();
  const caixa = useRef<HTMLDivElement>(null);
  const [tamanho, setTamanho] = useState<Tamanho | null>(null);
  const [camera, setCamera] = useState<Camera | null>(null);
  const [salaDestacadaId, setSalaDestacadaId] = useState<string | null>(null);
  const [ultimoFocoSalaSeq, setUltimoFocoSalaSeq] = useState(0);
  const [ultimoFocoPontoSeq, setUltimoFocoPontoSeq] = useState(0);
  const [ultimoEnquadrarSeq, setUltimoEnquadrarSeq] = useState(enquadrarSeq);
  const [espaco, setEspaco] = useState(false);
  const [arrastandoMapa, setArrastandoMapa] = useState(false);
  const [selecao, setSelecao] = useState<Selecao>(null);
  const [medicao, setMedicao] = useState<Medicao | null>(null);
  // O ponteiro sobre o mapa, para a mira (issue 238): vai por canal, sem re-renderizar o palco.
  const ponteiroDaMira = useMemo(() => criarCanal<Ponto | null>(), []);
  const [pulsos, setPulsos] = useState<PulsoNoMapa[]>([]);
  const [menu, setMenu] = useState<MenuAberto | null>(null);
  // O token ou o prop com a barra e as alças de redimensionar abertas: só aparecem pelo clique
  // direito (ou o toque longo) no item, não a cada clique que o seleciona.
  const [barraAberta, setBarraAberta] = useState<string | null>(null);
  // Para onde a câmera desliza: o ponto puxado pelo mestre ou o token da vez no combate.
  const [focoPuxado, setFocoPuxado] = useState<Ponto | null>(null);
  const [turnoVisto, setTurnoVisto] = useState(turnoTokenId);
  const { confirmar, janela: janelaDeConfirmacao } = useConfirmacao();
  // O NPC cuja investigação o mestre está editando (o ponto preso ao token). Guarda o token, e não
  // o ponto: logo depois de "Tornar investigável", o ponto ainda não chegou.
  const [npcEmEdicao, setNpcEmEdicao] = useState<string | null>(null);
  const poiDoNpcEmEdicao =
    npcEmEdicao === null
      ? null
      : (visao.pois.find(
          (p): p is PoiNaMesa => p.tokenId === npcEmEdicao && 'contextoMestre' in p,
        ) ?? null);
  /** Onde o botão direito apertou (na tela): soltar perto dali abre o menu. */
  const inicioDoDireito = useRef<Ponto | null>(null);
  const abrirMenuNoToque = useRef<(tela: Ponto) => void>(() => undefined);
  const toqueLongo = useRef<ReturnType<typeof criarToqueLongo> | null>(null);
  useEffect(() => {
    const toque = criarToqueLongo((tela) => {
      abrirMenuNoToque.current(tela);
    });
    toqueLongo.current = toque;
    return () => {
      toque.cancelar();
    };
  }, []);
  const cameraAtual = useRef<Camera | null>(null);
  const [ultimoPulsoVisto, setUltimoPulsoVisto] = useState<number | null>(null);
  const ultimoPonto = useRef<Ponto | null>(null);
  const ultimosToques = useRef<[Ponto, Ponto] | null>(null);
  const cancelarArrasto = useRef(false);
  const timersDosPulsos = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());
  /** O toque ou clique começou no vazio (fora de token e prop): só esse tira a seleção. */
  const comecouNoVazio = useRef(false);
  const stage = useRef<Konva.Stage>(null);
  const mestre = visao.papel === 'mestre';
  const escolhendo = Boolean(aoEscolherPonto);
  const pincel = mestre && !escolhendo && aoDesenharBreu ? (pincelDoBreu ?? null) : null;
  // A névoa usa o mesmo desenho do breu. O pincel precisa ser o mesmo objeto enquanto o traço não
  // muda: trocar de pincel apaga o desenho pela metade.
  const tracoDaNevoaAtivo =
    mestre && !escolhendo && pincel === null && aoDesenharNevoa ? (tracoDaNevoa ?? null) : null;
  const pincelDaNevoa = useMemo<PincelDoBreu | null>(
    () => (tracoDaNevoaAtivo ? { modo: 'cobrir', forma: tracoDaNevoaAtivo } : null),
    [tracoDaNevoaAtivo],
  );
  const salaAtiva =
    mestre && !escolhendo && pincel === null && pincelDaNevoa === null && aoDesenharSala
      ? (tracoDaSala ?? null)
      : null;
  const desenhando = pincel !== null || pincelDaNevoa !== null || salaAtiva !== null;
  const modoAtivo: ModoDoPalco = escolhendo || desenhando ? 'mover' : modo;
  const medindo = modoAtivo === 'medir' && !espaco;
  const marcando = modoAtivo === 'marcar' && !espaco;
  // O modo Área (issue 238) arrasta como a régua: do centro (ou da origem) até o tamanho.
  const pondoMolde = modoAtivo === 'area' && !espaco;
  const arrastaRegua = medindo || pondoMolde;
  const bloqueado = espaco || escolhendo || desenhando || modoAtivo !== 'mover';

  // Começou a desenhar o breu ou sala: a seleção sai (a barra do item ficaria no caminho).
  const [pincelAberto, setPincelAberto] = useState(desenhando);
  if (pincelAberto !== desenhando) {
    setPincelAberto(desenhando);
    if (desenhando) setSelecao(null);
  }

  // O palco ocupa o espaço que a página der, e acompanha quando ele muda.
  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const medir = () => {
      setTamanho({ largura: el.clientWidth, altura: el.clientHeight });
    };
    medir();
    if (typeof ResizeObserver === 'undefined') return;
    const observador = new ResizeObserver(medir);
    observador.observe(el);
    return () => {
      observador.disconnect();
    };
  }, []);

  // Mapa novo (ou o primeiro): enquadra inteiro e esquece a seleção do anterior.
  const enquadradoPara = useRef<string | null>(null);
  useEffect(() => {
    if (!tamanho || tamanho.largura === 0 || enquadradoPara.current === mapa.id) return;
    enquadradoPara.current = mapa.id;
    setCamera(enquadrar(mapa, tamanho));
    setSelecao(null);
  }, [mapa, tamanho]);

  if (salaFocada && tamanho && camera && salaFocada.seq !== ultimoFocoSalaSeq) {
    const sala = visao.salas?.find((s) => s.id === salaFocada.salaId);
    const centro = sala ? centroDaArea(sala.area) : null;
    setUltimoFocoSalaSeq(salaFocada.seq);
    if (sala && centro) {
      setCamera((c) => (c ? centralizarEm(c, centro, tamanho) : c));
      setSalaDestacadaId(sala.id);
    }
  }

  if (pontoFocado && tamanho && camera && pontoFocado.seq !== ultimoFocoPontoSeq) {
    setUltimoFocoPontoSeq(pontoFocado.seq);
    setCamera((c) => (c ? centralizarEm(c, pontoFocado, tamanho) : c));
  }

  if (tamanho && enquadrarSeq !== ultimoEnquadrarSeq) {
    setUltimoEnquadrarSeq(enquadrarSeq);
    setCamera(enquadrar(mapa, tamanho));
  }

  useEffect(() => {
    if (!salaDestacadaId) return;
    const timer = setTimeout(() => {
      setSalaDestacadaId(null);
    }, 4500);
    return () => {
      clearTimeout(timer);
    };
  }, [salaDestacadaId]);

  if (ultimoPulso && ultimoPulso.seq !== ultimoPulsoVisto) {
    setUltimoPulsoVisto(ultimoPulso.seq);
    if (ultimoPulso.puxarCamera) setFocoPuxado({ x: ultimoPulso.x, y: ultimoPulso.y });
    setPulsos((atuais) =>
      atuais.some((p) => p.seq === ultimoPulso.seq) ? atuais : [...atuais, ultimoPulso],
    );
  }

  // A vez passou: com "Seguir a vez" ligado, a câmera vai até o token de quem joga agora.
  if (turnoTokenId !== turnoVisto) {
    setTurnoVisto(turnoTokenId);
    const daVez = turnoTokenId ? visao.tokens.find((t) => t.id === turnoTokenId) : undefined;
    if (seguirAVez && daVez) setFocoPuxado({ x: daVez.x, y: daVez.y });
  }

  // Cada pulso de "marcar ponto" tem seu próprio timer para sumir, mesmo com vários em sequência.
  useEffect(() => {
    const timers = timersDosPulsos.current;
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    };
  }, []);

  useEffect(() => {
    if (!ultimoPulso) return;
    const seq = ultimoPulso.seq;
    if (timersDosPulsos.current.has(seq)) return;
    const timer = setTimeout(() => {
      timersDosPulsos.current.delete(seq);
      setPulsos((atuais) => atuais.filter((p) => p.seq !== seq));
    }, DURACAO_DO_PULSO_MS);
    timersDosPulsos.current.set(seq, timer);
  }, [ultimoPulso]);

  // O mestre puxou a câmera de todos (issue 244) ou a vez passou com "Seguir a vez" ligado (issue
  // 246): ela desliza até o ponto (ou pula, com menos
  // movimento pedido pelo sistema).
  useLayoutEffect(() => {
    cameraAtual.current = camera;
    if (camera && caixa.current) aoMudarCamera?.(camera, caixa.current);
  }, [camera, aoMudarCamera]);
  useEffect(() => {
    const de = cameraAtual.current;
    if (!focoPuxado || !tamanho || !de) return;
    const para = centralizarEm(de, focoPuxado, tamanho);
    const duracao = reduzirMovimento() ? 0 : DURACAO_DA_CAMERA_PUXADA_MS;
    const inicio = performance.now();
    let quadro = 0;
    const passo = (agora: number) => {
      const t = duracao === 0 ? 1 : (agora - inicio) / duracao;
      setCamera(caminhoDaCamera(de, para, t));
      if (t < 1) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => {
      cancelAnimationFrame(quadro);
    };
    // Só quando chega um pulso novo: mudar o tamanho no meio não refaz o caminho.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focoPuxado]);

  const meio = useCallback(
    (): Ponto => ({ x: (tamanho?.largura ?? 0) / 2, y: (tamanho?.altura ?? 0) / 2 }),
    [tamanho],
  );

  // O meio da tela, em pixels do mapa: onde o mestre põe um NPC ou um prop novo.
  useEffect(() => {
    if (centroRef && camera) centroRef.current = dentroDoMapa(paraOMapa(camera, meio()), mapa);
  }, [centroRef, camera, meio, mapa]);

  // O que foi selecionado e saiu do mapa (removido, ou sumiu no breu) deixa de estar selecionado.
  const tokenEscolhido =
    selecao?.tipo === 'token' ? visao.tokens.find((t) => t.id === selecao.id) : undefined;
  const propEscolhido =
    selecao?.tipo === 'prop' && mestre ? visao.props.find((p) => p.id === selecao.id) : undefined;
  const meuToken = visao.tokens.find((t) => t.donoId === meuId);
  // A barra fecha quando a seleção sai do item dela (outro item, o vazio, Esc). O clique que segue
  // o direito e o toque que solta o toque longo selecionam o mesmo item: ela fica.
  if (barraAberta !== null && selecao?.id !== barraAberta) {
    setBarraAberta(null);
  }

  // Teclado: espaço navega, setas movem uma célula, Esc tira a seleção (e cancela a escolha).
  // O evento lê sempre o estado atual (a seleção, o mapa) sem refazer os ouvintes da janela.
  const aoApertarTecla = useEffectEvent((e: KeyboardEvent) => {
    if (digitando(e.target)) return;
    if (e.code === 'Space') {
      e.preventDefault();
      setEspaco(true);
      return;
    }
    if (e.key === 'Escape') {
      setSelecao(null);
      setMedicao(null);
      return;
    }
    // O token escolhido; sem escolha, o jogador move o próprio.
    const alvo = tokenEscolhido ?? (mestre ? undefined : meuToken);
    if (!alvo || !podeArrastar(alvo, meuId, mestre) || escolhendo) return;
    const destino = destinoDaSeta(e.key, alvo, mapa.grade.celula);
    if (!destino) return;
    e.preventDefault();
    void enviar({ type: 'token.move', tokenId: alvo.id, ...dentroDoMapa(destino, mapa) }).then(
      (r) => {
        if (!r.ok) avisos.show({ type: 'warn', title: r.motivo });
      },
    );
  });
  useEffect(() => {
    const apertou = (e: KeyboardEvent) => {
      aoApertarTecla(e);
    };
    const soltou = (e: KeyboardEvent) => {
      if (e.code === 'Space') setEspaco(false);
    };
    const parar = () => {
      ultimoPonto.current = null;
      setArrastandoMapa(false);
    };
    window.addEventListener('keydown', apertou);
    window.addEventListener('keyup', soltou);
    window.addEventListener('mouseup', parar);
    window.addEventListener('blur', parar);
    return () => {
      window.removeEventListener('keydown', apertou);
      window.removeEventListener('keyup', soltou);
      window.removeEventListener('mouseup', parar);
      window.removeEventListener('blur', parar);
    };
  }, []);

  const zoom = (fator: number) => {
    setCamera((c) => c && zoomNoPonto(c, c.escala * fator, meio()));
  };

  const fecharMenu = useCallback(() => {
    setMenu(null);
  }, []);

  const recusado = useCallback(
    (motivo: string) => {
      avisos.show({ type: 'warn', title: motivo });
    },
    [avisos],
  );
  const selecionarToken = useCallback((id: string) => {
    setSelecao({ tipo: 'token', id });
  }, []);
  const selecionarProp = useCallback((id: string) => {
    setSelecao({ tipo: 'prop', id });
  }, []);

  /** Abre o menu de contexto no ponto da tela (relativo ao palco), se houver o que oferecer. */
  function abrirMenu(tela: Ponto) {
    if (!camera || !tamanho || escolhendo || desenhando) return;
    const ponto = dentroDoMapa(paraOMapa(camera, tela), mapa);
    const alvo = alvoNoPonto(ponto, visao, mapa.grade.celula);
    // No token que a pessoa edita (e no prop, para o mestre), o clique direito abre a barra e as alças.
    if (
      alvo.tipo === 'token' &&
      (mestre || (alvo.token.donoId !== null && alvo.token.donoId === meuId))
    ) {
      setSelecao({ tipo: 'token', id: alvo.token.id });
      setBarraAberta(alvo.token.id);
    }
    if (alvo.tipo === 'prop' && mestre) {
      setSelecao({ tipo: 'prop', id: alvo.prop.id });
      setBarraAberta(alvo.prop.id);
    }
    const itens = itensDoMenu(alvo, {
      mestre,
      podeAtacar: alvo.tipo === 'token' && (podeAtacarToken?.(alvo.token) ?? false),
      investigavel: alvo.tipo === 'token' && visao.pois.some((p) => p.tokenId === alvo.token.id),
    });
    if (itens.length === 0) return;
    setMedicao(null);
    setMenu({
      alvo,
      ponto,
      itens,
      tela: {
        x: Math.max(8, Math.min(tela.x, tamanho.largura - LARGURA_DO_MENU)),
        y: Math.max(8, Math.min(tela.y, tamanho.altura - (itens.length + 1) * ALTURA_DO_ITEM - 8)),
      },
    });
  }
  useLayoutEffect(() => {
    abrirMenuNoToque.current = abrirMenu;
  });

  function resposta(r: RespostaDoComando) {
    if (!r.ok) recusado(r.motivo);
  }

  /** Um item do menu: o que a mesa faz aqui, ou o comando dele. */
  function escolherNoMenu(acao: AcaoDoMenu) {
    const aberto = menu;
    setMenu(null);
    if (!aberto) return;
    const { alvo, ponto } = aberto;
    if (alvo.tipo === 'token') {
      const { token } = alvo;
      if (acao === 'centralizar') {
        if (tamanho) setCamera((c) => c && centralizarEm(c, token, tamanho));
        return;
      }
      if (acao === 'atacar') {
        aoAtacarToken?.(token);
        return;
      }
      if (acao === 'investigar-npc' || acao === 'editar-investigacao') {
        if (acao === 'editar-investigacao') {
          setNpcEmEdicao(token.id);
          return;
        }
        const comando = comandoDoItem(acao, alvo, ponto, {
          mapa,
          tokens: visao.tokens,
          props: visao.props,
        });
        if (comando) {
          void enviar(comando).then((r) => {
            resposta(r);
            // Já abre a edição: o mestre escreve o que o NPC sabe.
            if (r.ok) setNpcEmEdicao(token.id);
          });
        }
        return;
      }
      if (acao === 'tirar-investigacao') {
        const poi = visao.pois.find((p) => p.tokenId === token.id);
        if (!poi) return;
        confirmar({
          titulo: `${token.nome} deixa de ser investigável?`,
          mensagem: 'O ponto de interesse do NPC sai do mapa, com as informações dele.',
          rotulo: 'Remover',
          aoConfirmar: () => enviar({ type: 'poi.delete', poiId: poi.id }).then(resposta),
        });
        return;
      }
      if (acao === 'apagar-token') {
        confirmar({
          titulo: `Remover ${token.nome}?`,
          mensagem: `O token de ${token.nome} sai do mapa.`,
          rotulo: 'Remover',
          aoConfirmar: () => enviar({ type: 'token.delete', tokenId: token.id }).then(resposta),
        });
        return;
      }
    }
    if (alvo.tipo === 'prop' && acao === 'apagar-prop') {
      const { prop } = alvo;
      confirmar({
        titulo: `Remover ${nomeDoProp(prop)}?`,
        mensagem: 'O prop sai do mapa.',
        rotulo: 'Remover',
        aoConfirmar: () =>
          enviar({ type: 'prop.delete', propId: prop.id }).then((r) => {
            resposta(r);
            if (r.ok && selecao?.id === prop.id) setSelecao(null);
          }),
      });
      return;
    }
    if (acao === 'trazer-grupo') {
      aoTrazerGrupo?.(ponto);
      return;
    }
    const comando = comandoDoItem(acao, alvo, ponto, {
      mapa,
      tokens: visao.tokens,
      props: visao.props,
    });
    if (comando) void enviar(comando).then(resposta);
  }

  function aoRolar(e: KonvaEventObject<WheelEvent>) {
    e.evt.preventDefault();
    setMenu(null);
    const ponto = e.target.getStage()?.getPointerPosition();
    if (!ponto) return;
    const fator = e.evt.deltaY > 0 ? 1 / PASSO_DO_ZOOM : PASSO_DO_ZOOM;
    setCamera((c) => c && zoomNoPonto(c, c.escala * fator, ponto));
  }

  function aoApertar(e: KonvaEventObject<MouseEvent>) {
    const noVazio = e.target === e.target.getStage();
    comecouNoVazio.current = noVazio;
    const botaoDoMeio = e.evt.button === 1;
    const botaoDireito = e.evt.button === 2;
    const arrastarNoVazio =
      e.evt.button === 0 && noVazio && !escolhendo && !desenhando && modoAtivo === 'mover';
    inicioDoDireito.current = botaoDireito ? { x: e.evt.clientX, y: e.evt.clientY } : null;
    if (botaoDoMeio || botaoDireito || (espaco && e.evt.button === 0) || arrastarNoVazio) {
      e.evt.preventDefault();
      ultimoPonto.current = { x: e.evt.clientX, y: e.evt.clientY };
      setArrastandoMapa(true);
      return;
    }
    if (arrastaRegua && e.evt.button === 0) {
      const ponto = e.target.getStage()?.getRelativePointerPosition();
      if (ponto) {
        const limitado = dentroDoMapa(ponto, mapa);
        setMedicao({ origem: limitado, destino: limitado });
      }
    }
  }

  function aoMoverMouse(e: KonvaEventObject<MouseEvent>) {
    if (mira) ponteiroDaMira.enviar(e.target.getStage()?.getRelativePointerPosition() ?? null);
    const antes = ultimoPonto.current;
    if (antes) {
      const agora = { x: e.evt.clientX, y: e.evt.clientY };
      ultimoPonto.current = agora;
      setCamera((c) => c && arrastar(c, agora.x - antes.x, agora.y - antes.y));
      return;
    }
    if (arrastaRegua && medicao) {
      const ponto = e.target.getStage()?.getRelativePointerPosition();
      if (ponto) setMedicao((m) => (m ? { ...m, destino: dentroDoMapa(ponto, mapa) } : null));
    }
  }

  /** Soltou o arrasto do modo Área: o molde vai para o mapa de todos. */
  function porMolde(arrasto: Medicao) {
    const molde = moldeDoArrasto(formaDoMolde, arrasto.origem, arrasto.destino, mapa.grade.celula);
    if (molde) void enviar({ type: 'template.place', molde }).then(resposta);
  }

  function aoSoltarMouse(e: KonvaEventObject<MouseEvent>) {
    if (medicao) {
      if (pondoMolde && e.evt.button === 0) porMolde(medicao);
      setMedicao(null);
    }
    const inicio = inicioDoDireito.current;
    inicioDoDireito.current = null;
    // Clique direito parado abre o menu; arrastado, só moveu a câmera.
    if (e.evt.button !== 2 || !inicio) return;
    if (!cliqueParado(inicio, { x: e.evt.clientX, y: e.evt.clientY })) return;
    const tela = e.target.getStage()?.getPointerPosition();
    if (tela) abrirMenu(tela);
  }

  /** Clique no vazio tira a seleção; escolhendo ou marcando um ponto, o clique responde ali. */
  function aoClicar(e: KonvaEventObject<MouseEvent | TouchEvent>) {
    // O toque longo já abriu o menu: soltar o dedo não é um toque no mapa.
    if (e.type === 'tap' && toqueLongo.current?.disparou()) return;
    if (aoEscolherPonto) {
      const ponto = e.target.getStage()?.getRelativePointerPosition();
      if (ponto) aoEscolherPonto(dentroDoMapa(ponto, mapa));
      return;
    }
    if (marcando && aoMarcarPonto) {
      const ponto = e.target.getStage()?.getRelativePointerPosition();
      if (ponto) aoMarcarPonto(dentroDoMapa(ponto, mapa));
      return;
    }
    // Alt + clique marca um ponto; Shift + clique do mestre puxa a câmera de todos (issue 244).
    const evt = e.evt;
    if (
      modoAtivo === 'mover' &&
      !desenhando &&
      'altKey' in evt &&
      (evt.altKey || (evt.shiftKey && mestre))
    ) {
      const ponto = e.target.getStage()?.getRelativePointerPosition();
      if (ponto) {
        void enviar({
          type: 'board.ping',
          ...dentroDoMapa(ponto, mapa),
          ...(!evt.altKey && { puxarCamera: true as const }),
        }).then(resposta);
      }
      return;
    }
    // Apertar num item e soltar no vazio (como ao tentar arrastar um prop travado) não conta.
    if (e.target === e.target.getStage() && comecouNoVazio.current) setSelecao(null);
  }

  /** O dedo, na tela, relativo ao palco. */
  function noPalco(toque: Touch | undefined): Ponto | null {
    const caixaDoPalco = caixa.current?.getBoundingClientRect();
    if (!toque || !caixaDoPalco) return null;
    return { x: toque.clientX - caixaDoPalco.left, y: toque.clientY - caixaDoPalco.top };
  }

  function aoTocar(e: KonvaEventObject<TouchEvent>) {
    // Toque longo (issue 244): um dedo parado abre o menu; mexer, soltar ou dois dedos cancelam.
    const dedo = e.evt.touches.length === 1 ? noPalco(e.evt.touches[0]) : null;
    if (!dedo) toqueLongo.current?.cancelar();
    else if (e.type === 'touchstart') toqueLongo.current?.comecar(dedo);
    else toqueLongo.current?.mover(dedo);
    if (e.type === 'touchstart' && e.evt.touches.length === 1) {
      comecouNoVazio.current = e.target === e.target.getStage();
      if (arrastaRegua) {
        const palco = e.target.getStage();
        palco?.setPointersPositions(e.evt);
        const ponto = palco?.getRelativePointerPosition();
        if (ponto) {
          const limitado = dentroDoMapa(ponto, mapa);
          setMedicao({ origem: limitado, destino: limitado });
        }
        return;
      }
    }
    if (e.type === 'touchmove' && e.evt.touches.length === 1 && arrastaRegua && medicao) {
      e.evt.preventDefault();
      const palco = e.target.getStage();
      palco?.setPointersPositions(e.evt);
      const ponto = palco?.getRelativePointerPosition();
      if (ponto) setMedicao((m) => (m ? { ...m, destino: dentroDoMapa(ponto, mapa) } : null));
      return;
    }
    if (!caixa.current) return;
    const toques = doisToques(e.evt, caixa.current);
    if (!toques) return;
    setMedicao(null);
    e.evt.preventDefault();
    // Dois dedos são do mapa: um arrasto de token ou prop em curso é cancelado e o item volta.
    const palco = e.target.getStage();
    palco
      ?.find((no: Konva.Node) => no.isDragging())
      .forEach((no) => {
        cancelarArrasto.current = true;
        no.stopDrag();
      });
    const antes = ultimosToques.current;
    ultimosToques.current = toques;
    if (antes) setCamera((c) => c && pinca(c, antes, toques));
  }

  function aoSoltarDedo(e: KonvaEventObject<TouchEvent>) {
    toqueLongo.current?.cancelar();
    if (e.evt.touches.length < 2) ultimosToques.current = null;
    if (e.evt.touches.length === 0) {
      if (medicao && pondoMolde) porMolde(medicao);
      setMedicao(null);
    }
  }

  function aoArrastarArquivo(e: DragEvent<HTMLDivElement>) {
    if (!aoSoltarImagem || !e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  }

  function aoSoltarArquivo(e: DragEvent<HTMLDivElement>) {
    const arquivo = e.dataTransfer.files[0];
    const palco = stage.current;
    if (!aoSoltarImagem || !arquivo || !palco) return;
    e.preventDefault();
    palco.setPointersPositions(e.nativeEvent);
    const ponto = palco.getRelativePointerPosition();
    if (ponto) aoSoltarImagem(arquivo, ponto);
  }

  /** Onde a barra do item fica na tela: centrada sobre ele, sem sair do palco. */
  function posicaoDaBarra(ponto: Ponto, raio: number) {
    if (!camera || !tamanho) return { display: 'none' };
    const x = camera.x + ponto.x * camera.escala;
    const topo = camera.y + (ponto.y - raio) * camera.escala - ALTURA_DA_BARRA;
    return {
      left: Math.min(tamanho.largura - 8, Math.max(8, x)),
      top: Math.min(tamanho.altura - ALTURA_DA_BARRA, Math.max(8, topo)),
    };
  }

  const medicaoVisivel = medindo ? medicao : null;
  const moldeEmDesenho =
    pondoMolde && medicao
      ? moldeDoArrasto(formaDoMolde, medicao.origem, medicao.destino, mapa.grade.celula)
      : null;
  const celula = mapa.grade.celula;
  const combateAtivo = visao.combate?.ativo ? visao.combate : null;
  // O halo de movimento do token da vez (issue 238); mirando, sai para não se confundir com o alcance da arma.
  const movimento =
    combateAtivo && !mira ? alcanceDoMovimento(combateAtivo, visao.tokens, celula) : null;
  const podeEditarToken =
    tokenEscolhido &&
    barraAberta === tokenEscolhido.id &&
    (mestre || (tokenEscolhido.donoId !== null && tokenEscolhido.donoId === meuId));

  return (
    <div
      ref={caixa}
      className="palco"
      data-arrastando={arrastandoMapa || undefined}
      data-espaco={espaco || undefined}
      data-escolhendo={escolhendo || undefined}
      data-desenhando={(desenhando && !espaco) || undefined}
      data-medindo={medindo || undefined}
      data-marcando={marcando || undefined}
      data-pondo-molde={pondoMolde || undefined}
      onDragOver={aoArrastarArquivo}
      onDrop={aoSoltarArquivo}
    >
      {tamanho && camera && (
        <Stage
          ref={stage}
          width={tamanho.largura}
          height={tamanho.altura}
          x={camera.x}
          y={camera.y}
          scaleX={camera.escala}
          scaleY={camera.escala}
          onWheel={aoRolar}
          onMouseDown={aoApertar}
          onMouseMove={aoMoverMouse}
          onMouseUp={aoSoltarMouse}
          onClick={aoClicar}
          onTap={aoClicar}
          onTouchStart={aoTocar}
          onTouchMove={aoTocar}
          onTouchEnd={aoSoltarDedo}
          onContextMenu={(e) => {
            e.evt.preventDefault();
          }}
        >
          <CamadaDoMapa mapa={mapa} />
          <CamadaDeProps
            props={visao.props}
            mapa={mapa}
            mestre={mestre}
            arrastando={arrastando}
            bloqueado={bloqueado}
            selecionado={selecao?.tipo === 'prop' ? selecao.id : null}
            alcasEm={barraAberta}
            aoSelecionar={selecionarProp}
            enviar={enviar}
            aoRecusar={recusado}
            cancelarArrasto={cancelarArrasto}
          />
          {visao.salas && (
            <CamadaDeSalas
              salas={visao.salas}
              salaDestacadaId={salaDestacadaId}
              salaHoverId={salaHoverId}
            />
          )}
          <CamadaDoBreu breu={visao.breu} mapa={mapa} mestre={mestre} />
          <CamadaDeLuz tokens={visao.tokens} arrastando={arrastando} celula={celula} />
          <CamadaDePistas
            pistas={visao.pistas}
            mestre={mestre}
            bloqueado={bloqueado}
            selecionado={selecao?.tipo === 'pista' ? selecao.id : null}
            aoSelecionar={(pistaId) => {
              if (mestre && !bloqueado) setSelecao({ tipo: 'pista', id: pistaId });
            }}
            {...(aoAbrirPista && { aoAbrirPista })}
            aoMoverPista={(pistaId, ponto) => {
              void enviar({ type: 'clue.update', pistaId, ...dentroDoMapa(ponto, mapa) });
            }}
            aoRedimensionarPista={(pistaId, dados) => {
              void enviar({
                type: 'clue.update',
                pistaId,
                ...dentroDoMapa(dados, mapa),
                tamanho: dados.tamanho,
              });
            }}
          />
          <CamadaDePois
            pois={visao.pois}
            escala={camera.escala}
            celula={celula}
            mestre={mestre}
            bloqueado={bloqueado}
            {...(aoAbrirPoi && { aoAbrirPoi })}
            aoMoverPoi={(poiId, ponto) => {
              void enviar({ type: 'poi.update', poiId, ...dentroDoMapa(ponto, mapa) });
            }}
          />
          <CamadaDePassagens
            passagens={visao.passagens}
            escala={camera.escala}
            nomesDasCenas={nomesDasCenas}
            mestre={mestre}
            bloqueado={bloqueado}
            {...(aoAbrirPassagem && { aoAbrirPassagem })}
            aoMoverPassagem={(passagemId, ponto) => {
              void enviar({ type: 'portal.update', passagemId, ...dentroDoMapa(ponto, mapa) });
            }}
          />
          <CamadaDePortas
            portas={visao.portas ?? []}
            escala={camera.escala}
            nomesSalas={
              visao.salas
                ? Object.fromEntries(visao.salas.map((s) => [s.id, s.nome]))
                : SEM_SALAS_MAPA
            }
            mestre={mestre}
            bloqueado={bloqueado}
            {...(aoAbrirPorta && { aoAbrirPorta })}
            aoMoverPorta={(portaId, ponto) => {
              void enviar({ type: 'door.update', portaId, ...dentroDoMapa(ponto, mapa) });
            }}
          />
          <CamadaDeItensNoChao
            itensNoChao={visao.itensNoChao ?? []}
            escala={camera.escala}
            bloqueado={bloqueado}
            {...(aoAbrirItemNoChao && { aoAbrirItemNoChao })}
          />
          <CamadaDosMoldes
            moldes={visao.moldes ?? SEM_MOLDES}
            emDesenho={moldeEmDesenho}
            tokens={visao.tokens}
            celula={celula}
          />
          <CamadaDeTokens
            tokens={visao.tokens}
            mapa={mapa}
            meuId={meuId}
            mestre={mestre}
            nomes={nomes}
            arrastando={arrastando}
            escala={camera.escala}
            bloqueado={bloqueado}
            selecionado={selecao?.tipo === 'token' ? selecao.id : null}
            alcasEm={barraAberta}
            turnoTokenId={turnoTokenId}
            movimento={movimento}
            {...(vidas && { vidas })}
            aoSelecionar={selecionarToken}
            {...(aoAbrirToken && { aoAbrir: aoAbrirToken })}
            enviar={enviar}
            aoRecusar={recusado}
            cancelarArrasto={cancelarArrasto}
          />
          {/* O "?" dos NPCs investigáveis vai no canto do token, por cima dele. */}
          <CamadaDePois
            pois={visao.pois}
            escala={camera.escala}
            mestre={mestre}
            bloqueado={bloqueado}
            dosNpcs
            tokens={visao.tokens}
            arrastando={arrastando}
            celula={celula}
            {...(aoAbrirPoi && { aoAbrirPoi })}
          />
          {pincelDaNevoa && aoDesenharNevoa && (
            <CamadaDeDesenhoDoBreu
              pincel={pincelDaNevoa}
              mapa={mapa}
              escala={camera.escala}
              pausado={espaco}
              aoDesenhar={aoDesenharNevoa}
            />
          )}
          {pincel && aoDesenharBreu && (
            <CamadaDeDesenhoDoBreu
              pincel={pincel}
              mapa={mapa}
              escala={camera.escala}
              pausado={espaco}
              aoDesenhar={aoDesenharBreu}
            />
          )}
          {salaAtiva && aoDesenharSala && (
            <CamadaDeDesenhoDaSala
              traco={salaAtiva}
              mapa={mapa}
              escala={camera.escala}
              pausado={espaco}
              aoDesenhar={aoDesenharSala}
            />
          )}
          <CamadaDasEtiquetasDosMoldes
            moldes={visao.moldes ?? SEM_MOLDES}
            emDesenho={moldeEmDesenho}
            tokens={visao.tokens}
            celula={celula}
            escala={camera.escala}
            meuId={meuId}
            mestre={mestre}
            rodada={combateAtivo?.rodada ?? null}
            aoAbrirMolde={bloqueado && !pondoMolde ? undefined : aoAbrirMolde}
          />
          <CamadaDeMedicao medicao={medicaoVisivel} celula={celula} escala={camera.escala} />
          <CamadaDePulsos pulsos={pulsos} escala={camera.escala} nomes={nomes} />
          {mira && (
            <CamadaDaMira
              combate={combateAtivo}
              tokens={visao.tokens}
              celula={celula}
              escala={camera.escala}
              atacanteId={mira.atacanteId}
              origemTokenId={mira.origemTokenId}
              arma={mira.arma}
              area={mira.area}
              ponteiro={ponteiroDaMira}
            />
          )}
          <CamadaDoAtaque
            combate={combateAtivo}
            tokens={visao.tokens}
            celula={celula}
            escala={camera.escala}
          />
        </Stage>
      )}
      {/* Névoa por área: o mesmo desenho da névoa da cena, por cima do mapa, no lugar de cada área. */}
      {camera && <NevoaNasAreas areas={visao.nevoaAreas} camera={camera} />}

      {podeEditarToken && !escolhendo && (
        <BarraDoToken
          key={tokenEscolhido.id}
          token={tokenEscolhido}
          mestre={mestre}
          campanhaId={campanhaId}
          enviar={enviar}
          estilo={posicaoDaBarra(
            arrastando[tokenEscolhido.id] ?? tokenEscolhido,
            raioDoToken(tokenEscolhido, celula),
          )}
        />
      )}
      {propEscolhido && barraAberta === propEscolhido.id && !escolhendo && (
        <BarraDoProp
          key={propEscolhido.id}
          prop={propEscolhido}
          props={visao.props}
          mapa={mapa}
          enviar={enviar}
          estilo={posicaoDaBarra(
            arrastando[propEscolhido.id] ?? propEscolhido,
            (propEscolhido.tamanho * celula) / 2,
          )}
          aoRemover={() => {
            setSelecao(null);
          }}
        />
      )}

      {menu && (
        <MenuDeContexto
          titulo={
            menu.alvo.tipo === 'token'
              ? menu.alvo.token.nome
              : menu.alvo.tipo === 'prop' && mestre
                ? nomeDoProp(menu.alvo.prop)
                : 'Mapa'
          }
          itens={menu.itens}
          posicao={{ left: menu.tela.x, top: menu.tela.y }}
          aoEscolher={escolherNoMenu}
          aoFechar={fecharMenu}
        />
      )}
      {janelaDeConfirmacao}
      {mestre && poiDoNpcEmEdicao && (
        <ModalEditarPoi
          poi={poiDoNpcEmEdicao}
          salas={'salas' in visao ? visao.salas : []}
          aoExecutar={enviar}
          aberto
          aoFechar={() => {
            setNpcEmEdicao(null);
          }}
        />
      )}

      <div className="zoom" role="toolbar" aria-label="Zoom do mapa">
        <button
          type="button"
          className="tbtn"
          aria-label="Aproximar"
          title="Aproximar"
          onClick={() => {
            zoom(PASSO_DO_ZOOM);
          }}
        >
          <Icon name="plus" size="sm" />
        </button>
        <button
          type="button"
          className="tbtn zoom-pct"
          aria-label="Redefinir zoom para 100%"
          title="Redefinir zoom para 100%"
          onClick={() => {
            if (tamanho) setCamera((c) => c && zoomNoPonto(c, 1, meio()));
          }}
        >
          {Math.round((camera?.escala ?? 1) * 100)}%
        </button>
        <button
          type="button"
          className="tbtn"
          aria-label="Afastar"
          title="Afastar"
          onClick={() => {
            zoom(1 / PASSO_DO_ZOOM);
          }}
        >
          <span aria-hidden="true">−</span>
        </button>
        <button
          type="button"
          className="tbtn"
          aria-label="Ver o mapa inteiro"
          title="Ver o mapa inteiro"
          onClick={() => {
            if (tamanho) setCamera(enquadrar(mapa, tamanho));
          }}
        >
          <Icon name="map" size="sm" />
        </button>
        <button
          type="button"
          className="tbtn"
          aria-label="Centralizar no meu token"
          title={meuToken ? 'Centralizar no meu token' : 'Você não tem um token neste mapa'}
          disabled={!meuToken}
          onClick={() => {
            if (meuToken && tamanho) setCamera((c) => c && centralizarEm(c, meuToken, tamanho));
          }}
        >
          <Icon name="target" size="sm" />
        </button>
        {aoAlternarSeguirAVez && (
          <button
            type="button"
            className={seguirAVez ? 'tbtn on' : 'tbtn'}
            aria-label="Seguir o token da vez no combate"
            aria-pressed={seguirAVez}
            title={
              seguirAVez
                ? 'Seguindo o token da vez: clique para desligar'
                : 'Seguir o token da vez no combate'
            }
            onClick={aoAlternarSeguirAVez}
          >
            <Icon name="eye" size="sm" />
          </button>
        )}
      </div>
    </div>
  );
}
