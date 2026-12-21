// /campanhas/:id/mesa: a mesa ao vivo (artboards "10 · Mesa" e "11 · Mesa-Mestre"). Tela cheia,
// sem o cabeçalho comum: cabeçalho compacto, painel esquerdo (Você / Ordem da rodada), palco com o
// mapa, cartão de resultado no canto, barra de ferramentas em grupos, e painel direito recolhível
// com Chat, Registro, Pistas e Itens. O estado recolhido dos painéis fica salvo no navegador.
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import {
  alcanceDoAtaque,
  armaDoAlcanceDoItem,
  tituloDaPagina,
  type CampanhaDetalhe,
  type ComandoDaMesa,
  type FormaDoBreu,
  type MapaDoCaso,
  type MapaNaMesa,
  type PoiNaMesa,
  type RegistroDeTeste,
  type RespostaDoRegistro,
  type VisaoDaMesa,
} from '@membrana/shared';
import { pedir } from '../../auth/api.ts';
import { useMe } from '../../auth/sessao.tsx';
import { linkDaCampanha } from '../../casos/formatos.ts';
import type { Camera, Ponto } from '../../mesa/camera.ts';
import type { PontoNaTela } from '../../tutorial/alvo.ts';
import { filtrarEventosDoChat } from '../../mesa/Chat.tsx';
import { CombateDaMesa } from '../../mesa/CombateDaMesa.tsx';
import { mesclarEventosRegistrados } from '../../mesa/estado.ts';
import { enviarImagemDaMesa, nomeDoArquivoSemExtensao } from '../../mesa/imagens.ts';
import { dentroDoMapa } from '../../mesa/interacao.ts';
import { CartaoPista } from '../../mesa/CartaoPista.tsx';
import { CartaoPassagem } from '../../mesa/CartaoPassagem.tsx';
import { CartaoPorta } from '../../mesa/CartaoPorta.tsx';
import { CartaoItemNoChao } from '../../mesa/CartaoItemNoChao.tsx';
import { CartaoPoi } from '../../mesa/CartaoPoi.tsx';
import { PedidosDePassagem } from '../../mesa/PedidosDePassagem.tsx';
import { AvisoDoGrupoDividido } from '../../mesa/GrupoDividido.tsx';
import { resumoDaVisao } from '../../mesa/divisaoDoGrupo.ts';
import type { ModoDoPalco } from '../../mesa/medicao.ts';
import { NOMES_DAS_FORMAS, type FormaDoMolde } from '../../mesa/moldes.ts';
import { descreverNevoa, NevoaDaMembrana } from '../../mesa/NevoaDaMembrana.tsx';
import type { PincelDoBreu } from '../../mesa/Breu.tsx';
import type { PincelDaNevoa } from '../../mesa/painel/Nevoa.tsx';
import { DadosETestes } from '../../mesa/painel/DadosETestes.tsx';
import { Jogador } from '../../mesa/painel/Jogador.tsx';
import { Palco } from '../../mesa/Palco.tsx';
import { filtrarAcontecimentos } from '../../mesa/Registro.tsx';
import { Resultado } from '../../mesa/Resultado.tsx';
import { type TracoDaSala } from '../../mesa/Salas.tsx';
import { CartaoReconectando, FaixaSemConexao } from '../../mesa/SemConexao.tsx';
import { TransicaoDeCena } from '../../mesa/TransicaoDeCena.tsx';
import { useMesaAoVivo, type SituacaoDaConexao } from '../../mesa/useMesaAoVivo.ts';
import { dados3dAtivos, transicaoDeCenaAtiva, verDadosDosOutros } from '../../app/preferencias.ts';
import { decidirRolagemAlheia3d, ProvedorDados3d, useDados3d } from '../../dados3d/index.ts';
import {
  alvosParaVerComo,
  FaixaVerComo,
  projetarVisaoComoJogador,
  MenuDaVisao,
  type AlvoVerComo,
} from '../../mesa/VerComo.tsx';
import { ControleCelular } from '../Mestre/ControleCelular.tsx';
import { linkDaFicha, primeiroNome } from '../../personagens/formatos.ts';
import {
  Button,
  Chip,
  cx,
  EmptyState,
  Icon,
  RevelacaoDoDado,
  revelacaoDaRolagem,
  revelacaoDoTeste,
  useCarga,
  useToast,
  type NomeDoIcone,
} from '../../ui/index.ts';
import './mesa.css';
import '../../mesa/celular/celular.css';
import { BarraDeFerramentas } from './BarraDeFerramentas.tsx';
import { CombateNoTopo, type PedidoDeCombate } from './CombateNoTopo.tsx';
import { SessaoNoTopo } from './SessaoNoTopo.tsx';
import { FERRAMENTAS, type Ferramenta } from './ferramentas.ts';
import { PedidoDeTesteDoGrupo } from './jogador/PedidoDeTesteDoGrupo.tsx';
import { FerramentaDoMestre, type EdicaoDeSalas } from './mestre/FerramentaDoMestre.tsx';
import { PainelLateral, type AbaLateral } from './PainelLateral.tsx';
import { TrilhaNoTopo } from '../../mesa/trilha/TrilhaNoTopo.tsx';
import { TrilhaDaCena } from '../../mesa/TrilhaDaCena.tsx';
import { ehMinhaVez, turnoAtual } from '../../mesa/turno.ts';
import { HudCombate, type Mira } from '../../mesa/HudCombate.tsx';
import type { MiraDeItemPedido } from '../../mesa/Inventario.tsx';
import { useFichaDoPersonagem } from '../../mesa/useFichaDoPersonagem.ts';
import { useReacaoAoAtaque } from '../../mesa/useReacaoAoAtaque.ts';
import { CartaoDoAtaque } from '../../mesa/CartaoDoAtaque.tsx';
import { CartaoMaldicoes } from '../../mesa/CartaoMaldicoes.tsx';
import { CartaoDaArea, ModalDoMolde, ModalResolverArea } from '../../mesa/Area.tsx';
import { CartaoDoRitualErrado } from '../../mesa/Rituais.tsx';
import { armaDaMira, ataquePeloToken, motivoNaMira, participanteNoPonto } from '../../mesa/hud.ts';
import { useDesfazer } from '../../mesa/useDesfazer.ts';
import { vidaPorToken } from '../../mesa/vidaNoToken.ts';
import { useAmeacasDoEscudo } from '../../mesa/ameacas.ts';
import { AvisoSoNoComputador } from '../../mesa/celular/Aviso.tsx';
import { BarraDaMesa, type AbaDoCelular } from '../../mesa/celular/BarraDaMesa.tsx';
import { ConversaNoCelular } from '../../mesa/celular/ConversaNoCelular.tsx';
import { Gaveta } from '../../mesa/celular/Gaveta.tsx';
import { PistasNoCelular } from '../../mesa/celular/PistasNoCelular.tsx';
import { useAlturaVisivel, useCelular } from '../../mesa/celular/useCelular.ts';
import { Guia } from '../../mesa/painel/Guia.tsx';
import { GuiaDeAtalhos } from '../../mesa/GuiaDeAtalhos.tsx';
import { ConteudoDaGavetaDaMesa } from '../../mesa/GavetaDaMesa.tsx';
import { ModalDaFicha } from '../../mesa/ModalDaFicha.tsx';
import { PainelDoTreino } from '../../mesa/PainelDoTreino.tsx';
import { gavetaDoToken, mesmaGaveta, type Gaveta as GavetaSobreAMesa } from '../../mesa/gaveta.ts';
import { PaletaDeComandos } from '../../mesa/PaletaDeComandos.tsx';
import { atalhosDaMesa } from './atalhos.ts';
import { comandosDaPaleta } from './comandosDaPaleta.ts';
import { modoAtivo as descreverModoAtivo } from './modoAtivo.ts';

interface PaineisSalvos {
  esquerdo: boolean;
  direito: boolean;
}

const CHAVE_PAINEIS = 'membrana:mesa-paineis';

function lerPaineisSalvos(): PaineisSalvos {
  try {
    const bruto = localStorage.getItem(CHAVE_PAINEIS);
    if (!bruto) return { esquerdo: true, direito: true };
    const lido = JSON.parse(bruto) as Partial<PaineisSalvos>;
    return {
      esquerdo: typeof lido.esquerdo === 'boolean' ? lido.esquerdo : true,
      direito: typeof lido.direito === 'boolean' ? lido.direito : true,
    };
  } catch {
    return { esquerdo: true, direito: true };
  }
}

function salvarPaineis(paineis: PaineisSalvos) {
  try {
    localStorage.setItem(CHAVE_PAINEIS, JSON.stringify(paineis));
  } catch {
    // Armazenamento indisponível não impede de usar a mesa.
  }
}

// "Seguir a vez" (issue 246): ligado por padrão; quem desliga, desliga neste navegador.
const CHAVE_SEGUIR_A_VEZ = 'membrana:mesa-seguir-a-vez';

function lerSeguirAVez(): boolean {
  try {
    return localStorage.getItem(CHAVE_SEGUIR_A_VEZ) !== 'nao';
  } catch {
    return true;
  }
}

function salvarSeguirAVez(ligado: boolean) {
  try {
    localStorage.setItem(CHAVE_SEGUIR_A_VEZ, ligado ? 'sim' : 'nao');
  } catch {
    // Armazenamento indisponível não impede de usar a mesa.
  }
}

const REGISTRO_VAZIO: RespostaDoRegistro = { eventos: [], personagens: [] };

function TextoDaSituacao({ situacao }: { situacao: SituacaoDaConexao }) {
  if (situacao.estado === 'conectada') return <Chip status="online">Ao vivo</Chip>;
  if (situacao.estado === 'conectando') return <Chip status="away">Conectando…</Chip>;
  return <Chip status="off">Sem conexão</Chip>;
}

function TelaFechada({
  icone,
  titulo,
  children,
}: {
  icone: NomeDoIcone;
  titulo: string;
  children: ReactNode;
}) {
  return (
    <div className="mesa">
      <div className="mesa-vazia">
        <EmptyState
          icon={<Icon name={icone} size="xl" />}
          title={titulo}
          action={
            <Link className="btn" to="/">
              Voltar para a Central
            </Link>
          }
        >
          {children}
        </EmptyState>
      </div>
    </div>
  );
}

export function Mesa() {
  const { id = '' } = useParams();
  // Outro caso, outra mesa: tudo recomeça do zero (conexão, estado, câmera).
  return <MesaDoCaso key={id} campanhaId={id} />;
}

function MesaDoCaso({ campanhaId }: { campanhaId: string }) {
  const idAbas = useId();
  const { sessao } = useMe();
  const avisos = useToast();
  const { mesa, situacao, fila, enviar: enviarDaRede, tentarAgora } = useMesaAoVivo(campanhaId);
  // Todo comando passa pelo desfazer (issue 244): o que o servidor aceita e se desfaz entra na
  // pilha do Ctrl+Z (movimento de token, mudança de prop, traço do Breu).
  const { enviar, desfazer } = useDesfazer(mesa.visao, enviarDaRede);
  const [painel, setPainel] = useState<Ferramenta | null>(null);
  const [aba, setAba] = useState<AbaLateral>('chat');
  const [paineis, setPaineis] = useState<PaineisSalvos>(lerPaineisSalvos);
  const [esquerdaMovel, setEsquerdaMovel] = useState(false);
  const [conversaMovel, setConversaMovel] = useState(false);
  const [controleMovel, setControleMovel] = useState(false);
  const [vendoComo, setVendoComo] = useState<AlvoVerComo | null>(null);
  // Celular (4.15): barra de baixo com cinco abas; fora do Mapa, a aba abre numa gaveta.
  const celular = useCelular();
  const alturaVisivel = useAlturaVisivel(celular);
  const [abaCelular, setAbaCelular] = useState<AbaDoCelular>('mapa');
  const [mapasDoCaso, setMapasDoCaso] = useState<MapaDoCaso[]>([]);
  // Sobe quando o mestre cria, edita ou apaga uma cena: a trilha do topo pede a lista de novo.
  const [versaoDasCenas, setVersaoDasCenas] = useState(0);
  const [seqVistoChat, setSeqVistoChat] = useState<number | null>(null);
  const [seqVistoRegistro, setSeqVistoRegistro] = useState<number | null>(null);
  const [seqResultadoFechado, setSeqResultadoFechado] = useState(0);
  // O pop-up do resultado: só para quem rolou, e some depois de visto.
  const [seqRevelacaoFechada, setSeqRevelacaoFechada] = useState(0);
  const [escolhendoGrupo, setEscolhendoGrupo] = useState(false);
  // A mira da HUD do turno (issue 236): o próximo clique no mapa escolhe o alvo do ataque.
  const [mira, setMira] = useState<Mira | null>(null);
  // A mira de item tático em alvo único (issue 241): o próximo clique escolhe o alvo no mapa.
  const [miraItem, setMiraItem] = useState<MiraDeItemPedido | null>(null);
  // A paleta de comandos (Ctrl+K) e o guia de atalhos (?), da issue 245.
  const [paletaAberta, setPaletaAberta] = useState(false);
  const [atalhosAbertos, setAtalhosAbertos] = useState(false);
  const [enquadrarSeq, setEnquadrarSeq] = useState(0);
  // A gaveta sobre a mesa (ficha, ameaça ou mini-Escudo), o Modo Foco e o seguir a vez (issue 246).
  const [gavetaAberta, setGavetaAberta] = useState<GavetaSobreAMesa | null>(null);
  // A ficha completa num modal: a do jogador (o botão "Ficha de …" do topo e a tecla C) ou, no
  // duplo clique num token, a daquele investigador (o mestre abre qualquer um).
  const [fichaNoModal, setFichaNoModal] = useState<{ personagemId: string; nome: string } | null>(
    null,
  );
  const [foco, setFoco] = useState(false);
  // Onde o mapa está na tela agora, para o tutorial pôr o anel em cima de um token (treino).
  const vistaDoPalco = useRef<{ camera: Camera; caixa: HTMLElement } | null>(null);
  const guardarCamera = useCallback((camera: Camera, caixa: HTMLElement) => {
    vistaDoPalco.current = { camera, caixa };
  }, []);
  const pontoNaTela = useCallback<PontoNaTela>((ponto) => {
    const vista = vistaDoPalco.current;
    if (!vista?.caixa.isConnected) return null;
    const { camera } = vista;
    const caixa = vista.caixa.getBoundingClientRect();
    return {
      x: caixa.left + camera.x + ponto.x * camera.escala,
      y: caixa.top + camera.y + ponto.y * camera.escala,
      // Um pouco maior que um token de uma célula (80 px no mapa do treino).
      raio: Math.max(16, 46 * camera.escala),
    };
  }, []);
  const [seguirAVez, setSeguirAVez] = useState(lerSeguirAVez);
  const [pedidoDeCombate, setPedidoDeCombate] = useState<PedidoDeCombate | null>(null);
  // Sobe quando a pílula do combate pede a aba Ordem do painel esquerdo.
  const [pedidoDaOrdem, setPedidoDaOrdem] = useState(0);
  const [escolhendoPoi, setEscolhendoPoi] = useState<((ponto: Ponto) => void) | null>(null);
  const [escolhendoPista, setEscolhendoPista] = useState<((ponto: Ponto) => void) | null>(null);
  const [escolhendoPassagem, setEscolhendoPassagem] = useState<((ponto: Ponto) => void) | null>(
    null,
  );
  const [passagemAbertaId, setPassagemAbertaId] = useState<string | null>(null);
  const [portaAbertaId, setPortaAbertaId] = useState<string | null>(null);
  const [itemChaoAbertoId, setItemChaoAbertoId] = useState<string | null>(null);
  const [desenhandoPassagem, setDesenhandoPassagem] = useState<{
    traco: TracoDaSala;
    aoDesenhar: (area: Ponto[]) => void;
  } | null>(null);
  const [poiAbertoId, setPoiAbertoId] = useState<string | null>(null);
  const [pistaAbertaId, setPistaAbertaId] = useState<string | null>(null);
  const [modo, setModo] = useState<ModoDoPalco>('mover');
  // O modo Área (issue 238): a forma do molde e o molde aberto pela etiqueta no mapa.
  const [formaDoMolde, setFormaDoMolde] = useState<FormaDoMolde>('circulo');
  const [moldeAbertoId, setMoldeAbertoId] = useState<string | null>(null);
  const [resolvendoMolde, setResolvendoMolde] = useState(false);
  const [pincel, setPincel] = useState<PincelDoBreu>({ modo: 'cobrir', forma: 'retangulo' });
  const [pincelDaNevoa, setPincelDaNevoa] = useState<PincelDaNevoa>({
    forma: 'retangulo',
    nivel: 60,
  });
  const [tracoSala, setTracoSala] = useState<TracoDaSala>('retangulo');
  const [nomeNovaSala, setNomeNovaSala] = useState('');
  const [adicionandoSala, setAdicionandoSala] = useState(false);
  const [salaEmReajusteId, setSalaEmReajusteId] = useState<string | null>(null);
  const [salaHoverId, setSalaHoverId] = useState<string | null>(null);
  const [searchParams] = useSearchParams();
  const salaDaUrl = searchParams.get('sala');
  const cenaDaUrl = searchParams.get('cena');
  const [salaFocada, setSalaFocada] = useState<{ salaId: string; seq: number } | null>(null);
  const salaInicialFocada = useRef<string | null>(null);
  const cenaInicialAtivada = useRef<string | null>(null);
  const [pontoFocado, setPontoFocado] = useState<{ x: number; y: number; seq: number } | null>(
    null,
  );
  const [pistaEmEdicao, setPistaEmEdicao] = useState<{ pistaId: string; seq: number } | null>(null);
  const edicaoPistaSeq = useRef(0);
  const centroRef = useRef<Ponto | null>(null);

  function mostrarSalaNoMapa(salaId: string) {
    // O seq sobe a cada pedido: o palco centraliza de novo mesmo na mesma sala.
    setSalaFocada((prev) => ({ salaId, seq: (prev?.seq ?? 0) + 1 }));
  }

  function abrirPistaDaGuia(pistaId: string) {
    const pista = visao?.pistas.find((p) => p.id === pistaId);
    if (pista) {
      focarPonto(pista);
    }
    setPoiAbertoId(null);
    setPistaAbertaId(pistaId);
    setAbaCelular('mapa');
  }

  function focarPonto(ponto: Ponto) {
    setPontoFocado((prev) => ({ x: ponto.x, y: ponto.y, seq: (prev?.seq ?? 0) + 1 }));
  }

  function editarPistaDaGuia(pistaId: string) {
    edicaoPistaSeq.current += 1;
    setPistaEmEdicao({ pistaId, seq: edicaoPistaSeq.current });
    setPainel('pistas');
    setConversaMovel(false);
  }

  const caso = useCarga(`/api/campanhas/${campanhaId}`, (signal) =>
    pedir<{ campanha: CampanhaDetalhe }>(`/api/campanhas/${encodeURIComponent(campanhaId)}`, {
      signal,
    }).then((r) => r.campanha),
  );
  const registroInicial = useCarga(`/api/campanhas/${campanhaId}/registro`, (signal) =>
    pedir<RespostaDoRegistro>(`/api/campanhas/${encodeURIComponent(campanhaId)}/registro`, {
      signal,
    }).catch(() => REGISTRO_VAZIO),
  );

  const detalhe = caso.carga.estado === 'pronto' ? caso.carga.dados : null;
  const historico =
    registroInicial.carga.estado === 'pronto' ? registroInicial.carga.dados : REGISTRO_VAZIO;
  const nomeDoCaso = detalhe?.nome ?? null;
  const nomes = useMemo(
    () => Object.fromEntries((detalhe?.membros ?? []).map((m) => [m.id, m.nome])),
    [detalhe],
  );
  const personagens = useMemo(() => {
    const porId = new Map(historico.personagens.map((p) => [p.id, p]));
    if (detalhe?.meuPersonagem && !porId.has(detalhe.meuPersonagem.id)) {
      const eu = sessao.estado === 'logado' ? sessao.usuario.id : '';
      porId.set(detalhe.meuPersonagem.id, {
        id: detalhe.meuPersonagem.id,
        donoId: eu,
        nome: detalhe.meuPersonagem.nome,
        perfil: null,
      });
    }
    return [...porId.values()];
  }, [historico.personagens, detalhe, sessao]);
  const nomesDePersonagens = useMemo(
    () => Object.fromEntries(personagens.map((p) => [p.id, p.nome])),
    [personagens],
  );
  const eventosRegistrados = useMemo(
    () => mesclarEventosRegistrados(historico.eventos, mesa.eventos),
    [historico.eventos, mesa.eventos],
  );

  const { visao } = mesa;

  useEffect(() => {
    if (!salaDaUrl || !visao?.mapa || !visao.salas?.some((s) => s.id === salaDaUrl)) return;
    if (salaInicialFocada.current === salaDaUrl) return;
    salaInicialFocada.current = salaDaUrl;
    setSalaFocada((prev) => ({ salaId: salaDaUrl, seq: (prev?.seq ?? 0) + 1 }));
  }, [salaDaUrl, visao?.mapa, visao?.salas]);

  const mestre = visao?.papel === 'mestre';

  const idMapaNaMesa = visao?.mapa?.id ?? null;
  useEffect(() => {
    if (!mestre || !cenaDaUrl) return;
    if (cenaInicialAtivada.current === cenaDaUrl) return;
    cenaInicialAtivada.current = cenaDaUrl;
    if (idMapaNaMesa !== cenaDaUrl) {
      void enviar({ type: 'map.activate', mapaId: cenaDaUrl });
    }
  }, [mestre, idMapaNaMesa, cenaDaUrl, enviar]);
  // As ameaças ficam nas notas do Escudo, fora do estado da mesa: o mestre as busca à parte.
  const { ameacas: ameacasDoEscudo, salvar: salvarNpc } = useAmeacasDoEscudo(campanhaId, mestre);
  const temMapa = Boolean(visao?.mapa);
  const meuId = sessao.estado === 'logado' ? sessao.usuario.id : '';

  const maxSeqInicial = historico.eventos.at(-1)?.seq ?? 0;
  const baseChat = seqVistoChat ?? maxSeqInicial;
  const baseRegistro = seqVistoRegistro ?? maxSeqInicial;
  // No celular, o chat só está à vista com a gaveta Chat aberta.
  const conversaAberta = !celular || abaCelular === 'chat';
  const novosNoChat =
    conversaAberta && aba === 'chat'
      ? 0
      : filtrarEventosDoChat(eventosRegistrados).filter((e) => e.seq > baseChat).length;
  const novosNoRegistro =
    conversaAberta && aba === 'registro'
      ? 0
      : filtrarAcontecimentos(eventosRegistrados).filter((e) => e.seq > baseRegistro).length;

  function alternarPainel(lado: keyof PaineisSalvos) {
    setPaineis((atual) => {
      const proximo = { ...atual, [lado]: !atual[lado] };
      salvarPaineis(proximo);
      return proximo;
    });
  }

  /** Os botões da aba Ordem abrem as janelas do combate, que moram no topo (CombateNoTopo). */
  function pedirAoCombate(acao: PedidoDeCombate['acao']) {
    setPedidoDeCombate((p) => ({ acao, seq: (p?.seq ?? 0) + 1 }));
  }

  /** A pílula do combate no topo: traz a aba Ordem para a frente, abrindo o painel se preciso. */
  function abrirOrdem() {
    setPedidoDaOrdem((n) => n + 1);
    setFoco(false);
    if (celular) {
      setAbaCelular('ficha');
      return;
    }
    if (!paineis.esquerdo) {
      setEsquerdaMovel(true);
      setConversaMovel(false);
      setControleMovel(false);
    }
  }

  function trocarAba(nova: AbaLateral) {
    const topoSeq = eventosRegistrados.at(-1)?.seq ?? 0;
    setSeqVistoChat(topoSeq);
    setSeqVistoRegistro(topoSeq);
    setAba(nova);
  }

  /** Celular: tocar numa aba abre a gaveta dela; tocar de novo na aba aberta volta ao mapa. */
  function trocarAbaCelular(nova: AbaDoCelular) {
    const proxima = nova === abaCelular ? 'mapa' : nova;
    if (abaCelular === 'chat' || proxima === 'chat') {
      // Entrar ou sair do chat conta como ter visto o que chegou até agora.
      trocarAba(aba === 'registro' ? 'registro' : 'chat');
    }
    setAbaCelular(proxima);
  }

  useEffect(() => {
    document.title = tituloDaPagina(nomeDoCaso ? `Mesa · ${nomeDoCaso}` : 'Mesa');
  }, [nomeDoCaso]);

  // D abre Dados avulsos e F abre Testes da ficha para qualquer pessoa; T, O, B, N e G abrem as
  // ferramentas do mestre; V, M e P alternam entre Mover, Medir e Marcar ponto quando há mapa.
  useEffect(() => {
    if (!visao) return;
    const aoTeclar = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement | null;
      // Ctrl+K (Cmd+K no Mac): a paleta de comandos, até de dentro de um campo (issue 245).
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAtalhosAbertos(false);
        setPaletaAberta(true);
        return;
      }
      if (alvo && ['INPUT', 'TEXTAREA', 'SELECT'].includes(alvo.tagName)) return;
      // Ctrl+Z (Cmd+Z no Mac): desfaz a última ação sua no mapa (issue 244).
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') {
        if (alvo?.isContentEditable) return;
        e.preventDefault();
        void desfazer().then((r) => {
          avisos.show({ type: r.ok ? 'ok' : 'warn', title: r.texto });
        });
        return;
      }
      if (e.key === 'Escape') {
        if (gavetaAberta) {
          setGavetaAberta(null);
        } else if (mira || miraItem) {
          setMira(null);
          setMiraItem(null);
        } else if (
          escolhendoGrupo ||
          escolhendoPoi ||
          escolhendoPista ||
          escolhendoPassagem ||
          desenhandoPassagem ||
          poiAbertoId ||
          pistaAbertaId ||
          passagemAbertaId ||
          portaAbertaId ||
          itemChaoAbertoId
        ) {
          setEscolhendoGrupo(false);
          setEscolhendoPoi(null);
          setEscolhendoPista(null);
          setEscolhendoPassagem(null);
          setDesenhandoPassagem(null);
          setPoiAbertoId(null);
          setPistaAbertaId(null);
          setPassagemAbertaId(null);
          setPortaAbertaId(null);
          setItemChaoAbertoId(null);
        } else if (painel === 'salas' && (adicionandoSala || salaEmReajusteId !== null)) {
          setAdicionandoSala(false);
          setSalaEmReajusteId(null);
        } else if (modo !== 'mover') {
          setModo('mover');
        } else {
          setPainel(null);
          setPistaEmEdicao(null);
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // "?": o guia de atalhos.
      if (e.key === '?') {
        e.preventDefault();
        setAtalhosAbertos(true);
        return;
      }
      // H: Modo Foco; E: mini-Escudo do mestre; C: a ficha do jogador (issue 246). Para o mestre,
      // o C continua sendo Pistas.
      const letra = e.key.toLowerCase();
      const alternarGaveta = (g: GavetaSobreAMesa) => {
        setGavetaAberta((atual) => (mesmaGaveta(atual, g) ? null : g));
      };
      if (letra === 'h' && !celular) {
        setFoco((ligado) => !ligado);
        return;
      }
      if (letra === 'e' && mestre) {
        alternarGaveta({ tipo: 'escudo' });
        return;
      }
      const meuPersonagem = detalhe?.meuPersonagem;
      if (letra === 'c' && !mestre && meuPersonagem) {
        setFichaNoModal({ personagemId: meuPersonagem.id, nome: meuPersonagem.nome });
        return;
      }
      // "/": escrever no chat. No celular o chat é uma gaveta: abre e foca quando aparecer.
      if (e.key === '/') {
        e.preventDefault();
        setAba('chat');
        const focar = () => {
          const campo = document.querySelector<HTMLInputElement>('[data-atalho="chat"]');
          campo?.focus();
          return Boolean(campo);
        };
        if (!focar()) {
          if (celular) setAbaCelular('chat');
          else setConversaMovel(true);
          requestAnimationFrame(() => requestAnimationFrame(focar));
        }
        return;
      }
      // "]": o mestre passa o turno do combate.
      if (e.key === ']' && mestre && visao.combate?.ativo) {
        void enviar({ type: 'combat.nextTurn' }).then((r) => {
          if (!r.ok) {
            avisos.show({ type: 'err', title: 'Não deu para avançar o turno', text: r.motivo });
          }
        });
        return;
      }
      const tecla = e.key.toLowerCase();
      if (temMapa && (tecla === 'v' || tecla === 'm' || tecla === 'p' || tecla === 'x')) {
        setPainel((aberto) => (aberto === 'breu' || aberto === 'salas' ? null : aberto));
        setModo((agora) => {
          if (tecla === 'v') return 'mover';
          const proximo: ModoDoPalco = tecla === 'm' ? 'medir' : tecla === 'x' ? 'area' : 'marcar';
          return agora === proximo ? 'mover' : proximo;
        });
        return;
      }
      const ferramenta = FERRAMENTAS.find((f) => f.tecla === tecla);
      if (!ferramenta) return;
      if (ferramenta.soMestre && !mestre) return;
      if (ferramenta.comMapa && !temMapa) return;
      setPainel((aberto) => (aberto === ferramenta.id ? null : ferramenta.id));
    };
    window.addEventListener('keydown', aoTeclar);
    return () => {
      window.removeEventListener('keydown', aoTeclar);
    };
  }, [
    visao,
    mestre,
    temMapa,
    mira,
    miraItem,
    desfazer,
    escolhendoGrupo,
    escolhendoPoi,
    escolhendoPista,
    escolhendoPassagem,
    desenhandoPassagem,
    poiAbertoId,
    pistaAbertaId,
    passagemAbertaId,
    portaAbertaId,
    itemChaoAbertoId,
    gavetaAberta,
    detalhe,
    painel,
    adicionandoSala,
    salaEmReajusteId,
    modo,
    enviar,
    avisos,
    celular,
  ]);

  /** RF-24: imagem solta sobre o mapa vira token ali (mestre) ou a imagem do próprio token. */
  async function aoSoltarImagem(
    arquivo: File,
    ponto: Ponto,
    atual: VisaoDaMesa & { mapa: MapaNaMesa },
  ) {
    const meuToken = atual.tokens.find((t) => t.donoId === meuId);
    if (!mestre && !meuToken && arquivo.type.startsWith('image/')) {
      avisos.show({
        type: 'info',
        title: 'Você ainda não tem um token neste mapa',
        text: 'Peça ao mestre para pôr o seu personagem na mesa.',
      });
      return;
    }
    const envio = await enviarImagemDaMesa(campanhaId, arquivo, 'token');
    if (!envio.ok) {
      avisos.show({ type: 'err', title: envio.titulo, text: envio.texto });
      return;
    }
    const resposta =
      mestre || !meuToken
        ? await enviar({
            type: 'token.create',
            nome: nomeDoArquivoSemExtensao(arquivo.name),
            imagem: envio.nome,
            ...dentroDoMapa(ponto, atual.mapa),
          })
        : await enviar({ type: 'token.update', tokenId: meuToken.id, imagem: envio.nome });
    if (!resposta.ok) {
      avisos.show({ type: 'err', title: 'Não deu para usar a imagem', text: resposta.motivo });
    }
  }

  /** A forma desenhada no mapa cobre ou revela, conforme o pincel. */
  async function desenharBreu(forma: FormaDoBreu) {
    const r = await enviar({
      type: pincel.modo === 'cobrir' ? 'darkness.add' : 'darkness.reveal',
      forma,
    });
    if (!r.ok) avisos.show({ type: 'err', title: 'Não deu para mexer no breu', text: r.motivo });
  }

  /** A área desenhada no mapa vira névoa, com a densidade escolhida na ferramenta. */
  async function desenharNevoa(forma: FormaDoBreu) {
    const r = await enviar({ type: 'mist.addArea', forma, nivel: pincelDaNevoa.nivel });
    if (!r.ok) avisos.show({ type: 'err', title: 'Não deu para mexer na névoa', text: r.motivo });
  }

  /** A forma desenhada no mapa cria uma sala exclusiva do mestre (#82) ou reajusta a sala em edição. */
  async function criarOuReajustarSala(area: Ponto[]) {
    if (salaEmReajusteId) {
      const r = await enviar({ type: 'room.update', salaId: salaEmReajusteId, area });
      if (r.ok) {
        mostrarSalaNoMapa(salaEmReajusteId);
        setSalaEmReajusteId(null);
      } else {
        avisos.show({ type: 'err', title: 'Não deu para reajustar a sala', text: r.motivo });
      }
      return;
    }
    if (!adicionandoSala) return;
    const quantidade = visao?.salas?.length ?? 0;
    const nome = nomeNovaSala.trim() || `Sala ${String(quantidade + 1)}`;
    const r = await enviar({ type: 'room.create', nome, area });
    if (r.ok) {
      setNomeNovaSala('');
      setAdicionandoSala(false);
    } else {
      avisos.show({ type: 'err', title: 'Não deu para criar a sala', text: r.motivo });
    }
  }

  async function trazerGrupo(ponto: Ponto) {
    setEscolhendoGrupo(false);
    const r = await enviar({ type: 'token.gather', ...ponto });
    if (!r.ok) avisos.show({ type: 'err', title: 'Não deu para trazer o grupo', text: r.motivo });
  }

  async function marcarPonto(ponto: Ponto) {
    const r = await enviar({ type: 'board.ping', ...ponto });
    if (!r.ok) avisos.show({ type: 'err', title: 'Não deu para marcar o ponto', text: r.motivo });
  }

  const combate = visao?.combate?.ativo ? visao.combate : null;
  // Some sozinho se o molde sair do mapa (outra pessoa tirou, a cena mudou).
  const moldeAberto = moldeAbertoId
    ? (visao?.moldes?.find((m) => m.id === moldeAbertoId) ?? null)
    : null;
  // A janela de reação: a barra do combate a mostra, o cartão do ataque a reabre.
  const reacaoAoAtaque = useReacaoAoAtaque();
  const participanteDaVez = combate ? (combate.participantes[combate.turnoIndex] ?? null) : null;
  const turnoTokenId = participanteDaVez?.tokenId ?? null;
  const vidas = useMemo(() => vidaPorToken(combate), [combate]);
  const meuTurnoCombate = !mestre && ehMinhaVez(combate, meuId, detalhe?.meuPersonagem?.id ?? null);
  // A ficha do jogador para a HUD e para gastar na rolagem do ataque e da reação (issue 236).
  const meuPersonagemId = detalhe?.meuPersonagem?.id ?? null;
  const minhaFicha = useFichaDoPersonagem(
    mestre ? null : meuPersonagemId,
    meuPersonagemId ? (mesa.versaoPersonagens[meuPersonagemId] ?? 0) : 0,
  );
  // A mira só vale enquanto é a vez de quem mira: o turno passou, ela some.
  const miraAtiva = mira && participanteDaVez?.id === mira.atacanteId ? mira : null;
  const miraItemAtiva =
    miraItem && (miraItem.atacanteId === null || participanteDaVez?.id === miraItem.atacanteId)
      ? miraItem
      : null;
  // Escolhendo o alvo no mapa: o palco desenha o alcance da arma/item e a distância (issue 238, issue 241).
  const miraNoMapa = useMemo(() => {
    if (miraItemAtiva) {
      return {
        atacanteId: miraItemAtiva.atacanteId,
        origemTokenId: miraItemAtiva.origemTokenId,
        arma: armaDoAlcanceDoItem(miraItemAtiva.item.nome, miraItemAtiva.acao.alcance),
        ...(miraItemAtiva.acao.alvo === 'area' && {
          area: {
            raio: miraItemAtiva.acao.raioQuadrados ?? 3,
            fumaca: !miraItemAtiva.acao.dano && !miraItemAtiva.acao.resistencia,
          },
        }),
      };
    }
    if (!miraAtiva || miraAtiva.alvoId !== undefined || !participanteDaVez) return null;
    return {
      atacanteId: miraAtiva.atacanteId,
      arma: armaDaMira(miraAtiva.arma, participanteDaVez),
    };
  }, [miraAtiva, miraItemAtiva, participanteDaVez]);
  const acaoDoTurnoUsada = combate !== null && turnoAtual(combate).acaoImportante;

  const alvosVerComo = useMemo(
    () => alvosParaVerComo(detalhe?.membros ?? [], personagens),
    [detalhe?.membros, personagens],
  );
  const nomesDasCenas = useMemo(
    () => Object.fromEntries(mapasDoCaso.map((m) => [m.id, m.nome])),
    [mapasDoCaso],
  );
  const visaoNoPalco = useMemo(
    () => (visao && mestre && vendoComo ? projetarVisaoComoJogador(visao, vendoComo) : visao),
    [visao, mestre, vendoComo],
  );

  // As cenas do caso (para a Guia e a trilha da cena no topo): de novo quando a cena da mesa muda.
  const idDaCena = visao?.mapa?.id ?? null;
  const nomeDaCena = visao?.mapa?.nome ?? null;
  useEffect(() => {
    if (!mestre) return;
    let ativo = true;
    pedir<{ mapas: MapaDoCaso[] }>(`/api/campanhas/${encodeURIComponent(campanhaId)}/mapas`)
      .then((res) => {
        if (ativo) setMapasDoCaso(res.mapas);
      })
      .catch(() => {});
    return () => {
      ativo = false;
    };
  }, [campanhaId, mestre, idDaCena, nomeDaCena, versaoDasCenas]);

  // Avisos ao receber item ou quando alguém fica acima do limite de espaços (issue 242).
  const seqTransferenciaRef = useRef<number | null>(null);
  useEffect(() => {
    const ultimo = [...mesa.eventos]
      .reverse()
      .find((e) => e.type === 'item.transferred' || e.type === 'item.pickedUp');
    if (seqTransferenciaRef.current === null) {
      seqTransferenciaRef.current = ultimo?.seq ?? 0;
      return;
    }
    if (!ultimo || ultimo.seq <= seqTransferenciaRef.current) return;
    seqTransferenciaRef.current = ultimo.seq;
    if (ultimo.type === 'item.pickedUp') {
      const dono = personagens.find((p) => p.id === ultimo.personagemId)?.donoId;
      if (ultimo.sobrecarga && (ultimo.autorId === meuId || dono === meuId || mestre)) {
        avisos.show({
          type: 'warn',
          title: `${ultimo.personagemNome} ficou acima do limite`,
          text: `${ultimo.sobrecarga} (${String(ultimo.espacos?.ocupados ?? 0)}/${String(ultimo.espacos?.maximo ?? 0)} espaços).`,
        });
      }
      return;
    }
    const donoDestino = personagens.find((p) => p.id === ultimo.destinoPersonagemId)?.donoId;
    const souDestino = donoDestino === meuId;
    const souAutor = ultimo.autorId === meuId;
    if (ultimo.sobrecargaDestino && (souAutor || souDestino || mestre)) {
      avisos.show({
        type: 'warn',
        title: `${ultimo.destinoNome} ficou acima do limite`,
        text: `${ultimo.sobrecargaDestino} (${String(ultimo.espacosDestino?.ocupados ?? 0)}/${String(ultimo.espacosDestino?.maximo ?? 0)} espaços).`,
      });
    } else if (souDestino && !souAutor) {
      avisos.show({
        type: 'ok',
        title: `Você recebeu ${ultimo.itemNome}`,
        text: `Passado por ${ultimo.origemNome}.`,
      });
    }
  }, [mesa.eventos, personagens, meuId, mestre, avisos]);

  if (situacao.estado === 'excluido') {
    return (
      <TelaFechada icone="folder" titulo="Caso excluído">
        O mestre excluiu este caso. A mesa foi fechada para todos.
      </TelaFechada>
    );
  }

  if (situacao.estado === 'recusada') {
    return (
      <TelaFechada icone="lock" titulo="Não deu para abrir a mesa">
        {situacao.mensagem}
      </TelaFechada>
    );
  }

  const comMapa = visao?.mapa ? (visao as VisaoDaMesa & { mapa: MapaNaMesa }) : null;
  const comMapaPalco = visaoNoPalco?.mapa
    ? (visaoNoPalco as VisaoDaMesa & { mapa: MapaNaMesa })
    : null;
  // No celular, as ferramentas do mestre não abrem: são só do computador (4.17).
  const aberta = FERRAMENTAS.find(
    (f) => f.id === painel && (!f.soMestre || (mestre && !celular)) && (!f.comMapa || comMapa),
  );
  const modoEfetivo: ModoDoPalco | null =
    !comMapa ||
    escolhendoGrupo ||
    escolhendoPoi !== null ||
    escolhendoPista !== null ||
    escolhendoPassagem !== null ||
    desenhandoPassagem !== null ||
    aberta?.id === 'breu' ||
    (aberta?.id === 'salas' && (adicionandoSala || salaEmReajusteId !== null))
      ? null
      : modo;
  const mostrarBarra = Boolean(visao && (mestre || comMapa));
  const modoAtual = descreverModoAtivo({
    painel: mestre ? (aberta?.id ?? null) : null,
    modo: comMapa ? modo : 'mover',
    escolhendoGrupo,
    escolhendoPoi: escolhendoPoi !== null,
    escolhendoPista: escolhendoPista !== null,
    escolhendoPassagem: escolhendoPassagem !== null,
    desenhandoPassagem: desenhandoPassagem?.traco ?? null,
    breuRevela: pincel.modo === 'revelar',
    desenhandoSala: adicionandoSala ? 'nova' : salaEmReajusteId !== null ? 'reajuste' : null,
  });
  /** "Sair" da pílula: o mesmo que Esc faz com o modo que ela mostra. */
  function sairDoModo() {
    if (!modoAtual) return;
    if (modoAtual.origem === 'escolha') {
      setEscolhendoGrupo(false);
      setEscolhendoPoi(null);
      setEscolhendoPista(null);
      setEscolhendoPassagem(null);
      setDesenhandoPassagem(null);
    } else if (modoAtual.origem === 'painel') {
      setPainel(null);
    } else if (modoAtual.origem === 'sala') {
      setAdicionandoSala(false);
      setSalaEmReajusteId(null);
    } else {
      setModo('mover');
    }
  }
  /** Os itens da paleta (Ctrl+K), montados quando ela abre. */
  const montarComandos = () =>
    visaoNoPalco
      ? comandosDaPaleta({
          visao: visaoNoPalco,
          mestre: mestre && !vendoComo,
          temFicha: Boolean(detalhe?.meuPersonagem),
          celular,
          combateAtivo: combate !== null,
          iniciativaEmCurso: Boolean(visao?.iniciativa),
          mapasDoCaso,
          acoes: {
            trocarModo: (m) => {
              setPainel((agora) => (agora === 'breu' || agora === 'salas' ? null : agora));
              setModo(m);
            },
            abrirFerramenta: (f) => {
              setPainel(f);
            },
            iniciarCombate: () => {
              pedirAoCombate('iniciar');
            },
            encerrarCombate: () => {
              pedirAoCombate('encerrar');
            },
            proximoTurno: () => {
              void enviar({ type: 'combat.nextTurn' }).then((r) => {
                if (!r.ok) {
                  avisos.show({
                    type: 'err',
                    title: 'Não deu para avançar o turno',
                    text: r.motivo,
                  });
                }
              });
            },
            trazerGrupo: () => {
              setEscolhendoGrupo(true);
            },
            enquadrarMapa: () => {
              setEnquadrarSeq((s) => s + 1);
            },
            abrirAtalhos: () => {
              setAtalhosAbertos(true);
            },
            alternarFoco: () => {
              setFoco((ligado) => !ligado);
            },
            abrirMinhaFicha: () => {
              const meu = detalhe?.meuPersonagem;
              if (meu) setFichaNoModal({ personagemId: meu.id, nome: meu.nome });
            },
            abrirEscudo: () => {
              setGavetaAberta({ tipo: 'escudo' });
            },
            trocarCena: (mapaId) => {
              void enviar({ type: 'map.activate', mapaId }).then((r) => {
                if (!r.ok) {
                  avisos.show({
                    type: 'err',
                    title: 'Não deu para trocar de cena',
                    text: r.motivo,
                  });
                }
              });
            },
            focarToken: focarPonto,
            focarSala: (salaId) => {
              mostrarSalaNoMapa(salaId);
              setAbaCelular('mapa');
            },
            abrirPoi: (poiId) => {
              const poi = visaoNoPalco.pois.find((p) => p.id === poiId);
              if (poi) focarPonto(poi);
              setPistaAbertaId(null);
              setPassagemAbertaId(null);
              setPortaAbertaId(null);
              setPoiAbertoId(poiId);
              setAbaCelular('mapa');
            },
            abrirPista: abrirPistaDaGuia,
          },
        })
      : [];
  const minhaRevelacao = (() => {
    const teste = mesa.ultimoTeste?.registro.autor?.id === meuId ? mesa.ultimoTeste : null;
    const rolagem = mesa.ultimaRolagem?.autorId === meuId ? mesa.ultimaRolagem : null;
    const ultima =
      teste && (!rolagem || teste.seq > rolagem.seq)
        ? {
            seq: teste.seq,
            revelacao: revelacaoDoTeste(teste.registro, { ocultarVeredito: !mestre }),
          }
        : rolagem
          ? { seq: rolagem.seq, revelacao: revelacaoDaRolagem({ chave: rolagem.seq, ...rolagem }) }
          : null;
    return ultima && ultima.seq > seqRevelacaoFechada ? ultima : null;
  })();
  const resultadoVisivel =
    mesa.ultimoTeste && mesa.ultimoTeste.seq > seqResultadoFechado
      ? mesa.ultimoTeste.registro
      : null;

  // O painel esquerdo e o direito aparecem fixos ou flutuando (painel recolhido, tela estreita):
  // um conteúdo só para os dois jeitos, para nunca mais divergirem.
  const painelEsquerdo = visao ? (
    <Jogador
      campanhaId={campanhaId}
      caso={detalhe}
      papel={visao.papel}
      meuPersonagemId={detalhe?.meuPersonagem?.id ?? null}
      versaoPersonagens={mesa.versaoPersonagens}
      combate={combate}
      cena={visao.cena}
      meuId={meuId}
      membros={detalhe?.membros ?? []}
      personagens={personagens}
      online={mesa.online}
      ameacas={ameacasDoEscudo}
      aoSalvarNpc={salvarNpc}
      centroRef={centroRef}
      enviar={enviar}
      visao={visao}
      nomesDasCenas={nomesDasCenas}
      abas={!celular}
      pedidoDaOrdem={pedidoDaOrdem}
      aoAtacar={() => {
        pedirAoCombate('atacar');
      }}
      aoEncerrarCombate={() => {
        pedirAoCombate('encerrar');
      }}
      aoMirarItem={(pedido) => {
        setMira(null);
        setMiraItem(pedido);
      }}
      aoMirarArma={({ atacanteId, indiceArma }) => {
        setMiraItem(null);
        setMira({ atacanteId, arma: { tipo: 'arma', indice: indiceArma }, impeto: false });
      }}
      aoAbrirDadosAvulsos={() => {
        if (celular && !mestre) {
          setAbaCelular('teste');
          return;
        }
        setPainel('dados');
        setEsquerdaMovel(false);
      }}
      aoAbrirTestesDaFicha={() => {
        if (celular && !mestre) {
          setAbaCelular('teste');
          return;
        }
        setPainel('testes');
        setEsquerdaMovel(false);
      }}
    />
  ) : null;
  const painelLateral = (flutuante: boolean, acao: ReactNode) =>
    visao && (
      <PainelLateral
        flutuante={flutuante}
        acao={acao}
        idAbas={idAbas}
        aba={aba}
        aoTrocarAba={trocarAba}
        novosNoChat={novosNoChat}
        novosNoRegistro={novosNoRegistro}
        campanhaId={campanhaId}
        visao={visao}
        detalhe={detalhe}
        meuId={meuId}
        eventos={eventosRegistrados}
        personagens={personagens}
        online={mesa.online}
        nomesDePersonagens={nomesDePersonagens}
        versaoPersonagens={mesa.versaoPersonagens}
        enviar={enviar}
        mapasDoCaso={mapasDoCaso}
        aoFocarSala={(salaId) => {
          setSalaFocada((prev) => ({ salaId, seq: (prev?.seq ?? 0) + 1 }));
        }}
        aoAbrirPoi={setPoiAbertoId}
        aoAbrirPista={abrirPistaDaGuia}
        aoEditarPista={editarPistaDaGuia}
        aoMirarItem={(pedido) => {
          setMira(null);
          setMiraItem(pedido);
        }}
        aoMirarArma={({ atacanteId, indiceArma }) => {
          setMiraItem(null);
          setMira({ atacanteId, arma: { tipo: 'arma', indice: indiceArma }, impeto: false });
        }}
      />
    );
  const edicaoDeSalas: EdicaoDeSalas = {
    traco: tracoSala,
    setTraco: setTracoSala,
    nomeNova: nomeNovaSala,
    setNomeNova: setNomeNovaSala,
    adicionando: adicionandoSala,
    alternarAdicionando: () => {
      setAdicionandoSala((atual) => {
        const proximo = !atual;
        if (proximo) setSalaEmReajusteId(null);
        return proximo;
      });
    },
    emReajusteId: salaEmReajusteId,
    reajustar: (salaId) => {
      setSalaEmReajusteId(salaId);
      if (salaId) {
        setAdicionandoSala(false);
        mostrarSalaNoMapa(salaId);
      }
    },
    mostrarNoMapa: mostrarSalaNoMapa,
    setHoverId: setSalaHoverId,
  };

  /** O que a gaveta do celular mostra em cada aba (fora do Mapa, que é o próprio palco). */
  function conteudoDaGaveta(atual: VisaoDaMesa): { titulo: string; corpo: ReactNode } | null {
    const meuPersonagem = detalhe?.meuPersonagem ?? null;
    switch (abaCelular) {
      case 'mapa':
        return null;
      case 'ficha':
        return {
          titulo: 'Ficha',
          corpo: (
            <div className="col mesa-gaveta-ficha">
              {painelEsquerdo}
              {meuPersonagem && (
                <Link className="btn sm" to={linkDaFicha(meuPersonagem.id)}>
                  <Icon name="user" size="sm" />
                  Abrir a ficha completa
                </Link>
              )}
            </div>
          ),
        };
      case 'teste':
        return {
          titulo: 'Teste',
          corpo: (
            <DadosETestes
              papel={atual.papel}
              meuPersonagemId={meuPersonagem?.id ?? null}
              personagens={personagens}
              versaoPersonagens={mesa.versaoPersonagens}
              permitirFisico={detalhe?.dadosFisicos !== false}
              compacto
              enviar={enviar}
            />
          ),
        };
      case 'controle':
        return {
          titulo: 'Controle',
          corpo: (
            <ControleCelular
              campanhaId={campanhaId}
              trilha={atual.trilha}
              tokens={atual.tokens}
              pistas={atual.pistas.filter((p) => 'notaMestre' in p)}
              inventario={atual.inventario}
              membros={detalhe?.membros ?? []}
              personagens={personagens}
              online={mesa.online}
              versaoPersonagens={mesa.versaoPersonagens}
              enviar={enviar}
            />
          ),
        };
      case 'guia':
        return {
          titulo: 'Guia',
          corpo: (
            <Guia
              campanhaId={campanhaId}
              salas={atual.salas ?? []}
              pois={atual.pois.filter((p): p is PoiNaMesa => 'contextoMestre' in p)}
              pistas={atual.pistas.filter((p) => 'notaMestre' in p)}
              inventario={atual.inventario}
              nomesDePersonagens={nomesDePersonagens}
              enviar={enviar}
              mapas={mapasDoCaso}
              aoFocarSala={(salaId) => {
                mostrarSalaNoMapa(salaId);
                setAbaCelular('mapa');
              }}
              aoAbrirPoi={(poiId) => {
                setPistaAbertaId(null);
                setPoiAbertoId(poiId);
                setAbaCelular('mapa');
              }}
              aoAbrirPista={abrirPistaDaGuia}
            />
          ),
        };
      case 'pistas':
        return {
          titulo: 'Pistas',
          corpo: (
            <PistasNoCelular
              inventario={atual.inventario}
              papel={atual.papel}
              meuPersonagemId={meuPersonagem?.id ?? null}
              versaoDoPersonagem={
                meuPersonagem ? (mesa.versaoPersonagens[meuPersonagem.id] ?? 0) : 0
              }
              nomesDePersonagens={nomesDePersonagens}
              enviar={enviar}
              mesa={{
                visao: atual,
                meuId,
                personagens,
                versoes: mesa.versaoPersonagens,
                enviar,
              }}
            />
          ),
        };
      case 'chat':
        return {
          titulo: 'Chat',
          corpo: (
            <ConversaNoCelular
              aba={aba === 'registro' ? 'registro' : 'chat'}
              aoTrocarAba={trocarAba}
              novosNoRegistro={novosNoRegistro}
              eventos={eventosRegistrados}
              meuId={meuId}
              papel={atual.papel}
              membros={detalhe?.membros ?? []}
              personagens={personagens}
              meuPersonagemNome={meuPersonagem?.nome ?? null}
              enviar={enviar}
            />
          ),
        };
    }
  }
  const gaveta = celular && visao ? conteudoDaGaveta(visao) : null;

  const tela = (
    <div
      className={cx('mesa', celular && 'celular', foco && !celular && 'foco')}
      {...(alturaVisivel !== null && { style: { height: alturaVisivel } })}
    >
      <header className="mesa-topo">
        <Link
          className="btn ghost sm"
          to="/"
          aria-label="Voltar para a Central"
          title="Voltar para a Central"
        >
          <Icon name="back" size="sm" />
          <span className="mesa-voltar-rotulo">Central</span>
        </Link>
        <div className="row mesa-titulo-linha">
          <h1 className="mesa-titulo">{nomeDoCaso ?? 'Mesa'}</h1>
          {mestre && <span className="mesa-selo-mestre">Mestre</span>}
          {mestre && visao.mapa && (
            <TrilhaDaCena cenas={mapasDoCaso} mapaId={visao.mapa.id} enviar={enviar} />
          )}
          {/* No combate, a vez do jogador fica visível sem procurar, e o leitor de tela anuncia. */}
          {meuTurnoCombate && (
            <span role="status" className={cx('tag', acaoDoTurnoUsada ? 'ink' : 'green')}>
              {acaoDoTurnoUsada ? 'Ação usada' : 'Sua vez'}
            </span>
          )}
        </div>

        {/* No computador, `display: contents` (nada muda); no celular, uma linha só que rola. O topo
            fica enxuto (issue 246): a sessão com quem está na mesa num controle só, o combate como
            uma pílula de status no meio (os controles moram na aba Ordem) e, à direita, Escudo (ou a
            Ficha) e "Visão ▾", que leva o Modo Foco. */}
        <div className="mesa-topo-acoes">
          {visao && (
            <SessaoNoTopo
              sessao={visao.sessao ?? null}
              mestre={mestre}
              online={mesa.online}
              enviar={enviar}
            />
          )}
          <span className="grow" />
          {visao && (
            <CombateNoTopo
              visao={visao}
              combate={combate}
              mestre={mestre}
              meuId={meuId}
              meuPersonagemId={detalhe?.meuPersonagem?.id ?? null}
              membros={detalhe?.membros ?? []}
              personagens={personagens}
              ameacas={ameacasDoEscudo}
              ficha={minhaFicha}
              enviar={enviar}
              reacao={reacaoAoAtaque}
              pedido={pedidoDeCombate}
              aoAbrirOrdem={abrirOrdem}
            />
          )}

          <span className="grow" />

          {visao && !celular && (
            <Button
              variant="ghost"
              size="sm"
              className="mesa-botao-esquerda"
              icon={<Icon name="user" size="sm" />}
              aria-pressed={esquerdaMovel}
              onClick={() => {
                setEsquerdaMovel((abertaAgora) => !abertaAgora);
                setConversaMovel(false);
                setControleMovel(false);
              }}
            >
              {mestre ? 'Grupo' : 'Você'}
            </Button>
          )}
          {visao && mestre && !celular && (
            <Button
              variant="ghost"
              size="sm"
              className="mesa-botao-controle"
              icon={<Icon name="shield" size="sm" />}
              aria-pressed={controleMovel}
              onClick={() => {
                setControleMovel((abertaAgora) => !abertaAgora);
                setEsquerdaMovel(false);
                setConversaMovel(false);
              }}
            >
              Controle
            </Button>
          )}
          {visao && !celular && (
            <Button
              variant="ghost"
              size="sm"
              className="mesa-botao-dados"
              icon={<Icon name="dice" size="sm" />}
              aria-pressed={painel === 'dados'}
              onClick={() => {
                setPainel((agora) => (agora === 'dados' ? null : 'dados'));
              }}
            >
              Dados
            </Button>
          )}
          {visao && !celular && (
            <Button
              variant="ghost"
              size="sm"
              className="mesa-botao-dados"
              icon={<Icon name="log" size="sm" />}
              aria-pressed={painel === 'testes'}
              onClick={() => {
                setPainel((agora) => (agora === 'testes' ? null : 'testes'));
              }}
            >
              Testes
            </Button>
          )}
          {visao && !celular && (
            <Button
              variant="ghost"
              size="sm"
              className="mesa-botao-chat"
              icon={<Icon name="chat" size="sm" />}
              aria-pressed={conversaMovel}
              onClick={() => {
                setConversaMovel((abertaAgora) => !abertaAgora);
                setEsquerdaMovel(false);
                setControleMovel(false);
              }}
            >
              Chat
            </Button>
          )}
          {visao && <TrilhaNoTopo trilha={visao.trilha} />}
          {/* Escudo e Ficha abrem numa gaveta sobre a mesa (issue 246): ninguém sai da mesa. */}
          {mestre && !celular && (
            <Button
              size="sm"
              className="mesa-link-topo"
              icon={<Icon name="shield" size="sm" />}
              aria-pressed={gavetaAberta?.tipo === 'escudo'}
              aria-keyshortcuts="e"
              title="Mini-Escudo sobre a mesa (tecla E)"
              onClick={() => {
                setGavetaAberta((atual) => (atual?.tipo === 'escudo' ? null : { tipo: 'escudo' }));
              }}
            >
              Escudo
            </Button>
          )}
          {mestre && celular && (
            <Link className="btn sm mesa-link-topo" to={linkDaCampanha(campanhaId, 'escudo')}>
              <Icon name="shield" size="sm" />
              Escudo
            </Link>
          )}
          {!mestre && detalhe?.meuPersonagem && !celular && (
            <Button
              size="sm"
              className="mesa-link-topo"
              icon={<Icon name="user" size="sm" />}
              aria-haspopup="dialog"
              aria-keyshortcuts="c"
              title="Sua ficha completa, sem sair da mesa (tecla C)"
              onClick={() => {
                const meu = detalhe.meuPersonagem;
                if (meu) setFichaNoModal({ personagemId: meu.id, nome: meu.nome });
              }}
            >
              Ficha de {primeiroNome(detalhe.meuPersonagem.nome) || detalhe.meuPersonagem.nome}
            </Button>
          )}
          {!mestre && detalhe?.meuPersonagem && celular && (
            <Link className="btn sm mesa-link-topo" to={linkDaFicha(detalhe.meuPersonagem.id)}>
              <Icon name="user" size="sm" />
              Ficha de {primeiroNome(detalhe.meuPersonagem.nome) || detalhe.meuPersonagem.nome}
            </Link>
          )}
          {visao && (
            <MenuDaVisao
              mestre={mestre}
              alvos={alvosVerComo}
              atual={vendoComo}
              aoEscolher={setVendoComo}
              {...(!celular && {
                foco: {
                  ligado: foco,
                  aoAlternar: () => {
                    setFoco((f) => !f);
                  },
                },
              })}
            />
          )}
        </div>
        <TextoDaSituacao situacao={situacao} />
      </header>

      {celular && mestre && <AvisoSoNoComputador />}

      {situacao.estado === 'caiu' && visao && (
        <FaixaSemConexao
          tentativa={situacao.tentativa}
          emSegundos={situacao.emSegundos}
          aoTentarAgora={tentarAgora}
        />
      )}

      <div className="mesa-corpo">
        {visao &&
          !celular &&
          (paineis.esquerdo ? (
            <aside
              className={cx('pnl mesa-esquerda', esquerdaMovel && 'aberta')}
              aria-label={mestre ? 'Grupo e ordem' : 'Você e o grupo'}
            >
              <div className="pnl-h">
                <span className="lab">{mestre ? 'Grupo' : 'Você'}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<Icon name="back" size="sm" />}
                  aria-label="Recolher painel esquerdo"
                  onClick={() => {
                    alternarPainel('esquerdo');
                    setEsquerdaMovel(false);
                  }}
                />
              </div>
              <div className="pnl-b">{painelEsquerdo}</div>
            </aside>
          ) : (
            <>
              <div className="pnl-tg">
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<Icon name="next" size="sm" />}
                  aria-label="Expandir painel esquerdo"
                  title="Expandir painel esquerdo"
                  onClick={() => {
                    alternarPainel('esquerdo');
                  }}
                />
              </div>
              {esquerdaMovel && (
                <aside
                  className="pnl mesa-esquerda aberta"
                  aria-label={mestre ? 'Grupo e ordem' : 'Você e o grupo'}
                >
                  <div className="pnl-h">
                    <span className="lab">{mestre ? 'Grupo' : 'Você'}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<Icon name="close" size="sm" />}
                      aria-label="Fechar painel esquerdo"
                      onClick={() => {
                        setEsquerdaMovel(false);
                      }}
                    />
                  </div>
                  <div className="pnl-b">{painelEsquerdo}</div>
                </aside>
              )}
            </>
          ))}

        <section
          className={cx('mesa-palco', situacao.estado === 'caiu' && visao && 'offline')}
          aria-label={mestre ? 'Mapa na visão do mestre' : 'Mapa'}
          aria-busy={!visao}
        >
          {!visao ? (
            <div className="mesa-vazia">
              <p className="muted">Conectando à mesa…</p>
            </div>
          ) : comMapaPalco ? (
            <Palco
              visao={comMapaPalco}
              arrastando={mesa.arrastando}
              meuId={vendoComo ? vendoComo.donoId : meuId}
              nomes={nomes}
              campanhaId={campanhaId}
              enviar={enviar}
              centroRef={centroRef}
              aoEscolherPonto={
                escolhendoGrupo
                  ? (ponto) => void trazerGrupo(ponto)
                  : escolhendoPoi
                    ? (ponto) => {
                        const aoClicar = escolhendoPoi;
                        setEscolhendoPoi(null);
                        aoClicar(ponto);
                      }
                    : escolhendoPista
                      ? (ponto) => {
                          const aoClicar = escolhendoPista;
                          setEscolhendoPista(null);
                          aoClicar(ponto);
                        }
                      : escolhendoPassagem
                        ? (ponto) => {
                            const aoClicar = escolhendoPassagem;
                            setEscolhendoPassagem(null);
                            aoClicar(ponto);
                          }
                        : miraItemAtiva && miraItemAtiva.acao.alvo === 'area'
                          ? (ponto) => {
                              const de = miraItemAtiva.origemTokenId
                                ? comMapaPalco.tokens.find(
                                    (t) => t.id === miraItemAtiva.origemTokenId,
                                  )
                                : undefined;
                              if (
                                de &&
                                comMapaPalco.mapa.grade.celula > 0 &&
                                miraItemAtiva.acao.alcance
                              ) {
                                const distancia =
                                  Math.hypot(ponto.x - de.x, ponto.y - de.y) /
                                  comMapaPalco.mapa.grade.celula;
                                const alcance = alcanceDoAtaque(
                                  armaDoAlcanceDoItem(
                                    miraItemAtiva.item.nome,
                                    miraItemAtiva.acao.alcance,
                                  ),
                                  distancia,
                                );
                                if (!alcance.dentro) {
                                  avisos.show({
                                    type: 'warn',
                                    title: 'Fora de alcance',
                                    text: `Esse ponto está fora do alcance de ${miraItemAtiva.item.nome}.`,
                                  });
                                  return;
                                }
                              }
                              const comandoItem: ComandoDaMesa = {
                                type: 'item.use',
                                ...(mestre && { personagemId: miraItemAtiva.personagemId }),
                                itemId: miraItemAtiva.item.id,
                                acaoIndex: miraItemAtiva.acaoIndex,
                                ponto,
                              };
                              setMiraItem(null);
                              void enviar(comandoItem).then((r) => {
                                if (!r.ok) {
                                  avisos.show({
                                    type: 'err',
                                    title: `Não deu para usar ${miraItemAtiva.item.nome}`,
                                    text: r.motivo,
                                  });
                                }
                              });
                            }
                          : combate && miraItemAtiva
                            ? (ponto) => {
                                const alvo = participanteNoPonto(
                                  combate,
                                  comMapaPalco.tokens,
                                  ponto,
                                  comMapaPalco.mapa.grade.celula,
                                  miraItemAtiva.atacanteId ?? undefined,
                                );
                                if (!alvo) return;
                                const atacante = combate.participantes.find(
                                  (p) => p.id === miraItemAtiva.atacanteId,
                                );
                                const de = comMapaPalco.tokens.find(
                                  (t) => t.id === atacante?.tokenId,
                                );
                                const para = comMapaPalco.tokens.find((t) => t.id === alvo.tokenId);
                                if (de && para && comMapaPalco.mapa.grade.celula > 0) {
                                  const distancia =
                                    Math.hypot(para.x - de.x, para.y - de.y) /
                                    comMapaPalco.mapa.grade.celula;
                                  const alcance = alcanceDoAtaque(
                                    armaDoAlcanceDoItem(
                                      miraItemAtiva.item.nome,
                                      miraItemAtiva.acao.alcance,
                                    ),
                                    distancia,
                                  );
                                  if (!alcance.dentro) {
                                    avisos.show({
                                      type: 'warn',
                                      title: 'Fora de alcance',
                                      text: `${alvo.nome} está fora do alcance de ${miraItemAtiva.item.nome}.`,
                                    });
                                    return;
                                  }
                                }
                                const comandoItem: ComandoDaMesa = {
                                  type: 'item.use',
                                  ...(mestre && { personagemId: miraItemAtiva.personagemId }),
                                  itemId: miraItemAtiva.item.id,
                                  acaoIndex: miraItemAtiva.acaoIndex,
                                  alvoParticipanteId: alvo.id,
                                };
                                setMiraItem(null);
                                void enviar(comandoItem).then((r) => {
                                  if (!r.ok) {
                                    avisos.show({
                                      type: 'err',
                                      title: `Não deu para usar ${miraItemAtiva.item.nome}`,
                                      text: r.motivo,
                                    });
                                  }
                                });
                              }
                            : combate && miraAtiva && miraAtiva.alvoId === undefined
                              ? (ponto) => {
                                  const alvo = participanteNoPonto(
                                    combate,
                                    comMapaPalco.tokens,
                                    ponto,
                                    comMapaPalco.mapa.grade.celula,
                                    miraAtiva.atacanteId,
                                  );
                                  if (!alvo) return;
                                  // Não dá para atacar esse alvo (fora do alcance, já morto, sem
                                  // carga…): avisa no canto e a mira continua, para escolher outro.
                                  const motivo = motivoNaMira(
                                    combate,
                                    comMapaPalco.tokens,
                                    comMapaPalco.mapa.grade.celula,
                                    miraAtiva,
                                    alvo,
                                    { mestre, ficha: minhaFicha },
                                  );
                                  if (motivo) {
                                    avisos.show({
                                      type: 'warn',
                                      title: 'Não dá para atacar',
                                      text: motivo,
                                    });
                                    return;
                                  }
                                  setMira({ ...miraAtiva, alvoId: alvo.id });
                                }
                              : null
              }
              aoSoltarImagem={(arquivo, ponto) => void aoSoltarImagem(arquivo, ponto, comMapaPalco)}
              pincelDoBreu={mestre && aberta?.id === 'breu' ? pincel : null}
              aoDesenharBreu={(forma) => void desenharBreu(forma)}
              tracoDaNevoa={mestre && aberta?.id === 'nevoa' ? pincelDaNevoa.forma : null}
              aoDesenharNevoa={(forma) => void desenharNevoa(forma)}
              tracoDaSala={
                // A área de uma passagem se desenha como a de uma sala.
                desenhandoPassagem
                  ? desenhandoPassagem.traco
                  : mestre &&
                      aberta?.id === 'salas' &&
                      (adicionandoSala || salaEmReajusteId !== null)
                    ? tracoSala
                    : null
              }
              aoDesenharSala={(area) => {
                if (desenhandoPassagem) {
                  const { aoDesenhar } = desenhandoPassagem;
                  setDesenhandoPassagem(null);
                  aoDesenhar(area);
                  return;
                }
                void criarOuReajustarSala(area);
              }}
              modo={modoEfetivo ?? 'mover'}
              ultimoPulso={mesa.ultimoPulso}
              aoMarcarPonto={(ponto) => void marcarPonto(ponto)}
              aoAbrirPoi={(id) => {
                const poiClicado = visao.pois.find((p) => p.id === id);
                if (
                  mestre &&
                  !vendoComo &&
                  poiClicado &&
                  'destinoMapaId' in poiClicado &&
                  poiClicado.destinoMapaId
                ) {
                  void enviar({ type: 'map.activate', mapaId: poiClicado.destinoMapaId }).then(
                    (r) => {
                      if (!r.ok) {
                        avisos.show({
                          type: 'err',
                          title: 'Não deu para trocar de mapa',
                          text: r.motivo,
                        });
                      }
                    },
                  );
                  return;
                }
                setPistaAbertaId(null);
                setPassagemAbertaId(null);
                setPortaAbertaId(null);
                setPoiAbertoId(id);
                setAbaCelular('mapa');
              }}
              aoAbrirPassagem={(id) => {
                setPoiAbertoId(null);
                setPistaAbertaId(null);
                setPortaAbertaId(null);
                setPassagemAbertaId(id);
                setAbaCelular('mapa');
              }}
              aoAbrirPorta={(id) => {
                setPoiAbertoId(null);
                setPistaAbertaId(null);
                setPassagemAbertaId(null);
                setItemChaoAbertoId(null);
                setPortaAbertaId(id);
                setAbaCelular('mapa');
              }}
              aoAbrirItemNoChao={(id) => {
                setPoiAbertoId(null);
                setPistaAbertaId(null);
                setPassagemAbertaId(null);
                setPortaAbertaId(null);
                setItemChaoAbertoId(id);
                setAbaCelular('mapa');
              }}
              nomesDasCenas={nomesDasCenas}
              aoAbrirPista={(id) => {
                setPoiAbertoId(null);
                setPassagemAbertaId(null);
                setPortaAbertaId(null);
                setPistaAbertaId(id);
                setAbaCelular('mapa');
              }}
              turnoTokenId={turnoTokenId}
              vidas={vidas}
              salaFocada={salaFocada}
              pontoFocado={pontoFocado}
              enquadrarSeq={enquadrarSeq}
              aoMudarCamera={guardarCamera}
              aoAbrirToken={(token) => {
                if (vendoComo) return;
                const g = gavetaDoToken(token, {
                  mestre,
                  meuId,
                  meuPersonagemId,
                  ameacas: ameacasDoEscudo,
                  combate,
                });
                if (!g) return;
                // A ficha de um investigador abre no modal; a ameaça de um NPC, na gaveta.
                if (g.tipo === 'ficha' && !celular) {
                  setFichaNoModal({ personagemId: g.personagemId, nome: token.nome });
                } else {
                  setGavetaAberta(g);
                }
              }}
              seguirAVez={seguirAVez}
              mira={miraNoMapa}
              formaDoMolde={formaDoMolde}
              aoAbrirMolde={(moldeId) => {
                setResolvendoMolde(false);
                setMoldeAbertoId(moldeId);
              }}
              aoAlternarSeguirAVez={() => {
                setSeguirAVez((ligado) => {
                  salvarSeguirAVez(!ligado);
                  return !ligado;
                });
              }}
              podeAtacarToken={(token) =>
                combate !== null &&
                ataquePeloToken(combate, token, { mestre, meuId, meuPersonagemId }) !== null
              }
              aoAtacarToken={(token) => {
                const ataque =
                  combate && ataquePeloToken(combate, token, { mestre, meuId, meuPersonagemId });
                if (!ataque) return;
                if (ataque.motivo) {
                  avisos.show({ type: 'warn', title: 'Não dá para atacar', text: ataque.motivo });
                  return;
                }
                setMira({
                  atacanteId: ataque.atacanteId,
                  alvoId: ataque.alvoId,
                  arma: { tipo: 'escolher' },
                  impeto: false,
                });
              }}
              {...(mestre && { aoTrazerGrupo: (ponto: Ponto) => void trazerGrupo(ponto) })}
              salaHoverId={aberta?.id === 'salas' ? salaHoverId : null}
            />
          ) : (
            <div className="mesa-vazia">
              <EmptyState
                icon={<Icon name="map" size="xl" />}
                title="Nenhum mapa na mesa"
                {...(mestre && {
                  action: (
                    <Button
                      variant="primary"
                      icon={<Icon name="upload" size="sm" />}
                      onClick={() => {
                        setPainel('mapa');
                      }}
                    >
                      Escolher mapa
                    </Button>
                  ),
                })}
              >
                {mestre
                  ? 'Envie um mapa e ponha na mesa: todos passam a ver na hora.'
                  : 'O mestre ainda não pôs um mapa na mesa.'}
              </EmptyState>
            </div>
          )}

          {visao && <NevoaDaMembrana nivel={visao.nevoa} />}
          <TransicaoDeCena mapa={visao?.mapa ?? null} ativa={transicaoDeCenaAtiva()} />

          {situacao.estado === 'caiu' && visao && (
            <CartaoReconectando
              tentativa={situacao.tentativa}
              emSegundos={situacao.emSegundos}
              fila={fila}
              aoTentarAgora={tentarAgora}
            />
          )}

          {mestre && !vendoComo && (
            <PedidosDePassagem
              pedidos={visao.pedidosDePassagem ?? []}
              nomes={nomes}
              enviar={enviar}
              dividido={visao.grupoDividido === true}
            />
          )}
          {mestre && !vendoComo && visao.mapa && (
            <AvisoDoGrupoDividido
              resumo={resumoDaVisao(
                visao,
                detalhe?.membros ?? [],
                (id) => nomesDasCenas[id] ?? 'outra cena',
              )}
              nomeDaCena={visao.mapa.nome}
              enviar={enviar}
            />
          )}

          {combate && visao && !vendoComo && (
            <HudCombate
              combate={combate}
              tokens={visao.tokens}
              celula={visao.mapa?.grade.celula ?? 0}
              mestre={mestre}
              meuId={meuId}
              meuPersonagemId={meuPersonagemId}
              ficha={minhaFicha}
              celular={celular}
              mira={miraAtiva}
              aoMirar={setMira}
              enviar={enviar}
            />
          )}

          {/* Flutua sobre o mapa: uma faixa no fluxo empurraria o mapa bem na hora do clique. */}
          {miraItemAtiva && !vendoComo && (
            <div className="mesa-dica mesa-modo" role="status">
              <span className="small">
                <span>
                  {miraItemAtiva.item.nome} ·{' '}
                  {miraItemAtiva.acao.alvo === 'area'
                    ? 'clique onde arremessar no mapa'
                    : 'clique no alvo no mapa'}
                </span>
                <span className="muted"> · Esc para cancelar</span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setMiraItem(null);
                }}
              >
                Cancelar
              </Button>
            </div>
          )}

          {/* O modo que toma o clique no mapa (issue 245): sempre à vista, com saída em um clique. */}
          {modoAtual && !vendoComo && (
            <div className="mesa-dica mesa-modo" role="status">
              <span className="small">
                <span>{modoAtual.texto}</span>
                <span className="muted"> · Esc para sair</span>
              </span>
              {modoEfetivo === 'area' && (
                <span className="row mesa-formas" role="group" aria-label="Forma do molde">
                  {(Object.keys(NOMES_DAS_FORMAS) as FormaDoMolde[]).map((forma) => (
                    <Button
                      key={forma}
                      size="sm"
                      variant={formaDoMolde === forma ? 'secondary' : 'ghost'}
                      aria-pressed={formaDoMolde === forma}
                      onClick={() => {
                        setFormaDoMolde(forma);
                      }}
                    >
                      {NOMES_DAS_FORMAS[forma]}
                    </Button>
                  ))}
                </span>
              )}
              <Button size="sm" variant="ghost" onClick={sairDoModo}>
                Sair
              </Button>
            </div>
          )}

          {foco && !celular && (
            <Button
              size="sm"
              variant="secondary"
              className="mesa-sair-foco"
              icon={<Icon name="eyeoff" size="sm" />}
              aria-keyshortcuts="h"
              title="Mostrar a interface de novo (tecla H)"
              onClick={() => {
                setFoco(false);
              }}
            >
              Sair do Modo Foco
            </Button>
          )}

          {/* O treino de mestre para o mestre; o de jogador para quem joga (o mestre é automático). */}
          {visao && detalhe?.treino === (mestre ? 'mestre' : 'jogador') && !celular && !foco && (
            <PainelDoTreino
              papel={detalhe.treino}
              campanhaId={campanhaId}
              visao={visao}
              eventos={eventosRegistrados}
              meuId={meuId}
              gaveta={gavetaAberta?.tipo ?? null}
              fichaAberta={fichaNoModal !== null || gavetaAberta?.tipo === 'ficha'}
              pontoNaTela={pontoNaTela}
            />
          )}

          {fichaNoModal && !celular && (
            <ModalDaFicha
              aberto
              personagemId={fichaNoModal.personagemId}
              nome={fichaNoModal.nome}
              caso={detalhe}
              aoFechar={() => {
                setFichaNoModal(null);
              }}
            />
          )}

          {visao && gavetaAberta && !celular && (
            <ConteudoDaGavetaDaMesa
              gaveta={gavetaAberta}
              campanhaId={campanhaId}
              caso={detalhe}
              ameacas={ameacasDoEscudo}
              personagens={personagens}
              versaoPersonagens={mesa.versaoPersonagens}
              pistas={visao.pistas.filter((p) => 'notaMestre' in p)}
              enviar={enviar}
              aoAbrirPista={abrirPistaDaGuia}
              aoAbrir={setGavetaAberta}
              aoFechar={() => {
                setGavetaAberta(null);
              }}
              aoAbrirItens={() => {
                setFoco(false);
                trocarAba('itens');
                if (!paineis.direito) setConversaMovel(true);
              }}
            />
          )}

          {visaoNoPalco &&
            poiAbertoId &&
            (() => {
              const poiAberto = visaoNoPalco.pois.find((p) => p.id === poiAbertoId);
              if (!poiAberto) return null;
              const novas =
                mesa.ultimasDescobertas?.poiId === poiAberto.id
                  ? mesa.ultimasDescobertas.infoIds
                  : [];
              const personagemPoiId = vendoComo
                ? vendoComo.personagemId
                : (detalhe?.meuPersonagem?.id ?? null);
              return (
                <CartaoPoi
                  poi={poiAberto}
                  papel={visaoNoPalco.papel}
                  meuPersonagemId={personagemPoiId}
                  versaoPersonagem={
                    personagemPoiId ? (mesa.versaoPersonagens[personagemPoiId] ?? 0) : 0
                  }
                  novasInfoIds={novas}
                  enviar={enviar}
                  aoFechar={() => {
                    setPoiAbertoId(null);
                  }}
                />
              );
            })()}

          {visaoNoPalco &&
            passagemAbertaId &&
            (() => {
              const passagem = visaoNoPalco.passagens.find((p) => p.id === passagemAbertaId);
              if (!passagem) return null;
              const personagemId = vendoComo
                ? vendoComo.personagemId
                : (detalhe?.meuPersonagem?.id ?? null);
              return (
                <CartaoPassagem
                  passagem={passagem}
                  meuPersonagemId={personagemId}
                  versaoPersonagem={personagemId ? (mesa.versaoPersonagens[personagemId] ?? 0) : 0}
                  nomeDoDestino={
                    'destinoMapaId' in passagem
                      ? (nomesDasCenas[passagem.destinoMapaId] ?? null)
                      : null
                  }
                  enviar={enviar}
                  jaPediu={(visaoNoPalco.pedidosDePassagem ?? []).some(
                    (p) => p.passagemId === passagem.id && p.autorId === meuId,
                  )}
                  aoFechar={() => {
                    setPassagemAbertaId(null);
                  }}
                />
              );
            })()}

          {visaoNoPalco &&
            portaAbertaId &&
            (() => {
              const porta = (visaoNoPalco.portas ?? []).find((p) => p.id === portaAbertaId);
              if (!porta) return null;
              const personagemId = vendoComo
                ? vendoComo.personagemId
                : (detalhe?.meuPersonagem?.id ?? null);
              const salaNome =
                'salaId' in porta && porta.salaId
                  ? ((visaoNoPalco.salas ?? []).find((s) => s.id === porta.salaId)?.nome ?? null)
                  : null;
              return (
                <CartaoPorta
                  porta={porta}
                  nomeDaSala={salaNome}
                  meuPersonagemId={personagemId}
                  versaoPersonagem={personagemId ? (mesa.versaoPersonagens[personagemId] ?? 0) : 0}
                  enviar={enviar}
                  aoFechar={() => {
                    setPortaAbertaId(null);
                  }}
                />
              );
            })()}

          {visaoNoPalco &&
            itemChaoAbertoId &&
            (() => {
              const itemNoChao = (visaoNoPalco.itensNoChao ?? []).find(
                (i) => i.id === itemChaoAbertoId,
              );
              if (!itemNoChao) return null;
              const personagemId = vendoComo
                ? vendoComo.personagemId
                : (detalhe?.meuPersonagem?.id ?? null);
              return (
                <CartaoItemNoChao
                  itemNoChao={itemNoChao}
                  mestre={mestre && !vendoComo}
                  meuPersonagemId={personagemId}
                  personagens={personagens}
                  enviar={enviar}
                  aoFechar={() => {
                    setItemChaoAbertoId(null);
                  }}
                />
              );
            })()}

          {visao &&
            comMapa &&
            pistaAbertaId &&
            (() => {
              const pistaAberta = visao.pistas.find((p) => p.id === pistaAbertaId);
              if (!pistaAberta) return null;
              const meuToken = visao.tokens.find((t) => t.donoId === meuId);
              return (
                <CartaoPista
                  pista={pistaAberta}
                  papel={visao.papel}
                  meuToken={meuToken}
                  celula={comMapa.mapa.grade.celula}
                  inventario={visao.inventario}
                  personagens={personagens}
                  enviar={enviar}
                  aoFechar={() => {
                    setPistaAbertaId(null);
                  }}
                />
              );
            })()}

          {minhaRevelacao && (
            <RevelacaoDoDado
              key={`revelacao-${String(minhaRevelacao.seq)}`}
              revelacao={minhaRevelacao.revelacao}
              aoFechar={() => {
                setSeqRevelacaoFechada(minhaRevelacao.seq);
              }}
            />
          )}

          {/* A área em andamento toma o lugar do cartão do ataque até o mestre encerrar. */}
          {combate?.area && (
            <CartaoDaArea
              combate={combate}
              mestre={mestre}
              meuId={meuId}
              meuPersonagemId={detalhe?.meuPersonagem?.id ?? null}
              enviar={enviar}
            />
          )}
          {/* Falha crítica no teste de um ritual: o mestre escolhe o que sai errado (Cap. 6). */}
          {mestre && combate?.ritualErrado && (
            <CartaoDoRitualErrado combate={combate} enviar={enviar} />
          )}
          {moldeAberto && !resolvendoMolde && (
            <ModalDoMolde
              molde={moldeAberto}
              mestre={mestre}
              combate={combate}
              enviar={enviar}
              aoResolver={() => {
                setResolvendoMolde(true);
              }}
              aoFechar={() => {
                setMoldeAbertoId(null);
              }}
            />
          )}
          {moldeAberto && resolvendoMolde && mestre && combate && comMapa && (
            <ModalResolverArea
              molde={moldeAberto}
              combate={combate}
              tokens={comMapa.tokens}
              celula={comMapa.mapa.grade.celula}
              enviar={enviar}
              aoFechar={() => {
                setResolvendoMolde(false);
                setMoldeAbertoId(null);
              }}
            />
          )}

          {combate && !combate.area && (
            <CartaoDoAtaque
              combate={combate}
              mestre={mestre}
              meuId={meuId}
              meuPersonagemId={detalhe?.meuPersonagem?.id ?? null}
              reacao={reacaoAoAtaque}
              enviar={enviar}
            />
          )}

          {visao && !vendoComo && (
            <CartaoMaldicoes
              usos={visao.usosDeItens ?? []}
              mestre={mestre}
              meuPersonagemId={detalhe?.meuPersonagem?.id ?? null}
              enviar={enviar}
            />
          )}

          {visao && resultadoVisivel && (
            <Resultado
              key={`resultado-${String(mesa.ultimoTeste?.seq ?? 0)}`}
              registro={resultadoVisivel}
              papel={visao.papel}
              nomesDePersonagens={nomesDePersonagens}
              enviar={enviar}
              aoFechar={() => {
                const seq = mesa.ultimoTeste?.seq ?? 0;
                setSeqResultadoFechado(seq);
                setSeqRevelacaoFechada((atual) => Math.max(atual, seq));
              }}
            />
          )}

          {visao && mestre && vendoComo && (
            <FaixaVerComo
              nome={vendoComo.nome}
              aoSair={() => {
                setVendoComo(null);
              }}
            />
          )}

          {/* Legenda do artboard 11: o mestre vê através, mas o jogador não. */}
          {mestre &&
            !vendoComo &&
            ((comMapa && comMapa.breu.length > 0) ||
              visao.nevoa > 0 ||
              visao.nevoaAreas.length > 0) && (
              <div className="mesa-legenda">
                {comMapa && comMapa.breu.length > 0 && (
                  <Chip status="alert">Breu: jogadores veem preto</Chip>
                )}
                {visao.nevoa > 0 && (
                  <Chip>{`${descreverNevoa(visao.nevoa)} (${String(visao.nevoa)}%)`}</Chip>
                )}
                {visao.nevoaAreas.length > 0 && (
                  <Chip>{`Névoa em ${String(visao.nevoaAreas.length)} ${visao.nevoaAreas.length === 1 ? 'área' : 'áreas'}`}</Chip>
                )}
              </div>
            )}

          {mostrarBarra && (!celular || abaCelular === 'mapa') && (
            <BarraDeFerramentas
              mestre={mestre}
              celular={celular}
              temMapa={Boolean(comMapa)}
              modoEfetivo={modoEfetivo}
              painel={painel}
              setPainel={setPainel}
              setModo={setModo}
              aoAbrirAtalhos={() => {
                setAtalhosAbertos(true);
              }}
            />
          )}

          {visao && (
            <>
              <PaletaDeComandos
                open={paletaAberta}
                onClose={() => {
                  setPaletaAberta(false);
                }}
                montarItens={montarComandos}
              />
              <GuiaDeAtalhos
                open={atalhosAbertos}
                onClose={() => {
                  setAtalhosAbertos(false);
                }}
                secoes={atalhosDaMesa(mestre && !celular)}
              />
            </>
          )}

          {visao && aberta && (
            <aside className="mesa-painel" data-painel={aberta.id} aria-label={aberta.titulo}>
              <div className="row between">
                <h2 className="h3">
                  {aberta.id === 'salas'
                    ? `Salas (${String(visao.salas?.length ?? 0)})`
                    : aberta.id === 'tokens'
                      ? `Tokens e NPCs (${String(visao.tokens.length)})`
                      : aberta.id === 'pistas'
                        ? `Pistas (${String(visao.pistas.length)})`
                        : aberta.id === 'guia'
                          ? `Pontos de interesse (${String(visao.pois.length)})`
                          : aberta.titulo}
                </h2>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<Icon name="close" size="sm" />}
                  aria-label={`Fechar ${aberta.titulo.toLowerCase()}`}
                  onClick={() => {
                    setPainel(null);
                    setPistaEmEdicao(null);
                  }}
                />
              </div>
              {(aberta.id === 'dados' || aberta.id === 'testes') && (
                <DadosETestes
                  secao={aberta.id}
                  papel={visao.papel}
                  meuPersonagemId={detalhe?.meuPersonagem?.id ?? null}
                  personagens={personagens}
                  versaoPersonagens={mesa.versaoPersonagens}
                  permitirFisico={detalhe?.dadosFisicos !== false}
                  enviar={enviar}
                />
              )}
              {mestre && aberta.id !== 'dados' && aberta.id !== 'testes' && (
                <FerramentaDoMestre
                  ferramenta={aberta.id}
                  campanhaId={campanhaId}
                  visao={visao}
                  comMapa={comMapa}
                  enviar={enviar}
                  centroRef={centroRef}
                  nomes={nomes}
                  personagens={personagens}
                  membros={detalhe?.membros ?? []}
                  mapasDoCaso={mapasDoCaso}
                  aoMudarCenas={() => {
                    setVersaoDasCenas((v) => v + 1);
                  }}
                  pincel={pincel}
                  setPincel={setPincel}
                  pincelDaNevoa={pincelDaNevoa}
                  setPincelDaNevoa={setPincelDaNevoa}
                  salas={edicaoDeSalas}
                  aoTrazerGrupo={() => {
                    setEscolhendoGrupo(true);
                  }}
                  aoEscolherPoi={(aoClicar) => {
                    setEscolhendoPoi(() => aoClicar);
                  }}
                  aoEscolherPista={(aoClicar) => {
                    setEscolhendoPista(() => aoClicar);
                  }}
                  aoEscolherPassagem={(aoClicar) => {
                    setEscolhendoPassagem(() => aoClicar);
                  }}
                  aoDesenharPassagem={(traco, aoDesenhar) => {
                    setDesenhandoPassagem({ traco, aoDesenhar });
                  }}
                  pistaEmEdicao={painel === 'pistas' ? pistaEmEdicao : null}
                />
              )}
            </aside>
          )}
        </section>

        {visao &&
          !celular &&
          (paineis.direito ? (
            painelLateral(
              conversaMovel,
              <Button
                variant="ghost"
                size="sm"
                icon={<Icon name="next" size="sm" />}
                aria-label="Recolher painel direito"
                title="Recolher painel"
                onClick={() => {
                  alternarPainel('direito');
                  setConversaMovel(false);
                }}
              />,
            )
          ) : (
            <>
              <div className="pnl-tg r">
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<Icon name="back" size="sm" />}
                  aria-label="Expandir painel direito"
                  title="Expandir painel direito"
                  onClick={() => {
                    alternarPainel('direito');
                  }}
                />
              </div>
              {conversaMovel &&
                painelLateral(
                  true,
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<Icon name="close" size="sm" />}
                    aria-label="Fechar painel direito"
                    onClick={() => {
                      setConversaMovel(false);
                    }}
                  />,
                )}
            </>
          ))}

        {gaveta && (
          <Gaveta
            titulo={gaveta.titulo}
            aoRecolher={() => {
              trocarAbaCelular('mapa');
            }}
          >
            {gaveta.corpo}
          </Gaveta>
        )}
      </div>

      {celular && visao && (
        <BarraDaMesa
          mestre={mestre}
          aba={abaCelular}
          aoTrocar={trocarAbaCelular}
          novosNoChat={novosNoChat}
        />
      )}

      {visao && mestre && controleMovel && !celular && (
        <aside className="pnl l mesa-esquerda aberta" aria-label="Controle do mestre">
          <div className="mesa-lateral-topo">
            <span className="lab">Controle</span>
            <Button
              variant="ghost"
              size="sm"
              icon={<Icon name="close" size="sm" />}
              aria-label="Fechar controle"
              onClick={() => {
                setControleMovel(false);
              }}
            />
          </div>
          <ControleCelular
            campanhaId={campanhaId}
            trilha={visao.trilha}
            tokens={visao.tokens}
            pistas={visao.pistas.filter((p) => 'notaMestre' in p)}
            inventario={visao.inventario}
            membros={detalhe?.membros ?? []}
            personagens={personagens}
            online={mesa.online}
            versaoPersonagens={mesa.versaoPersonagens}
            enviar={enviar}
          />
        </aside>
      )}

      {!mestre && (
        <PedidoDeTesteDoGrupo
          pedido={mesa.ultimoPedidoDeTeste}
          meuPersonagemId={detalhe?.meuPersonagem?.id ?? null}
          enviar={enviar}
        />
      )}
    </div>
  );
  // Os painéis de teste leem o combate daqui (issue 237): as condições descem os dados físicos.
  return (
    <ProvedorDados3d>
      <ObservadorDadosAlheios3d
        ultimoTeste={mesa.ultimoTeste}
        ultimaRolagem={mesa.ultimaRolagem}
        meuId={meuId}
        vendoComo={vendoComo !== null}
        nomes={nomes}
      />
      <CombateDaMesa value={combate}>{tela}</CombateDaMesa>
    </ProvedorDados3d>
  );
}

function ObservadorDadosAlheios3d({
  ultimoTeste,
  ultimaRolagem,
  meuId,
  vendoComo,
  nomes,
}: {
  ultimoTeste: { seq: number; registro: RegistroDeTeste } | null;
  ultimaRolagem: {
    seq: number;
    autorId: string;
    expressao: string;
    dados: number[];
    total: number;
    secreta: boolean;
  } | null;
  meuId: string;
  vendoComo: boolean;
  nomes: Readonly<Record<string, string>>;
}) {
  const ctx = useDados3d();
  const ultimoSeq = useRef(Math.max(ultimoTeste?.seq ?? 0, ultimaRolagem?.seq ?? 0));

  useEffect(() => {
    const seqAtual = Math.max(ultimoTeste?.seq ?? 0, ultimaRolagem?.seq ?? 0);
    const pedido = decidirRolagemAlheia3d({
      ultimoTeste,
      ultimaRolagem,
      meuId,
      ultimoSeqVisto: ultimoSeq.current,
      verOutros: verDadosDosOutros(),
      vendoComo,
      nomes,
    });
    if (seqAtual > ultimoSeq.current) ultimoSeq.current = seqAtual;
    if (pedido && ctx && dados3dAtivos()) {
      ctx.rolarNoPalco(pedido);
    }
  }, [ctx, meuId, nomes, ultimaRolagem, ultimoTeste, vendoComo]);

  return null;
}
