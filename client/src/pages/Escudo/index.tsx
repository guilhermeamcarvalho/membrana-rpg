// /campanhas/:id/escudo (artboard "13 · Sala do mestre", #82, #83): só o mestre vê.
// Lê e edita a mesma tabela de salas e pontos de interesse da mesa ao vivo.
import {
  cloneElement,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type DragEvent,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { io, type Socket } from 'socket.io-client';
import {
  ESCALA_DT_OP2,
  fichaNova,
  modeloPadraoDoEscudo,
  tituloDaPagina,
  type CaminhosDosSegredos,
  type PistasDosPassos,
  type ComandoDaMesa,
  type EventosDoCliente,
  type EventosDoServidor,
  type ItemDoInventario,
  type ItemDoMestre,
  type MapaNaMesa,
  type NotasDoEscudo,
  type Personagem,
  type PersonagemNaLista,
  type PersonagemNaMesa,
  type PersonagemNoEscudo,
  type PistaDoCaso,
  type PistaNaMesa,
  type PoiNaMesa,
  type RespostaDoComando,
  type SalaNaMesa,
  type SessaoDeJogo,
  type TokenNaMesa,
} from '@membrana/shared';
import { ErroDaApi, pedir } from '../../auth/api.ts';
import { linkDaCampanha } from '../../casos/formatos.ts';
import { URL_DOS_ITENS } from '../../itens/entrega.ts';
import { MenuSuspenso } from '../../mesa/MenuSuspenso.tsx';
import { urlDaImagem } from '../../mesa/prontos.ts';
import { FerramentaDePistas } from '../../mesa/painel/Pistas.tsx';
import { EditorPoi } from '../../mestre/EditorPoi.tsx';
import { mover, moverPasso, posicaoDe, useArrumacaoDoEscudo, type Direcao } from './arrumacao.ts';
import { MiniMapaSeletor } from '../../mestre/MiniMapaSeletor.tsx';
import {
  Async,
  Button,
  cx,
  EmptyState,
  Field,
  Icon,
  Input,
  Modal,
  Skeleton,
  Tag,
  Textarea,
  useCarga,
  useConfirmacao,
  useToast,
  type NomeDoIcone,
} from '../../ui/index.ts';
import { useSalvar } from '../Ficha/comum.tsx';
import { EdicaoDaFicha } from '../Ficha/Edicao.tsx';
import { BlocosEditaveis } from './BlocosEditaveis.tsx';
import { GrupoDoEscudo } from './GrupoDoEscudo.tsx';
import { ItensDoEscudo } from './Itens.tsx';
import { PainelRelogiosESegredos } from './Relogio.tsx';
import type { AtalhosDoPasso } from './PassosDoRelogio.tsx';
import { FaixaDaCenaFechada, SeletorDeCena, type CenaDoCaso } from './SeletorDeCena.tsx';
import { NpcsDoEscudo } from './NpcsDoEscudo.tsx';
import type { OpcoesDeCaminho } from './CaminhosDoSegredo.tsx';
import { gruposDeCaminhos } from './caminhos.ts';
import {
  SegredosDasInformacoes,
  segredosDaInformacao,
  type OrigemDaInformacao,
} from '../../mestre/segredosDaInformacao.ts';
import { BuscaDoEscudo } from './BuscaDoEscudo.tsx';
import {
  resultadosDaBusca,
  type AlvoDaBusca,
  type CenaNaBusca,
  type IndiceDaBusca,
} from './busca.ts';
import './escudo.css';

interface DadosDoEscudo {
  campanha: { id: string; nome: string };
  /** O mapa da cena que o Escudo mostra: a da mesa ou a escolhida no seletor. */
  mapa: MapaNaMesa | null;
  mapas?: CenaDoCaso[];
  /** A cena que está na mesa agora. */
  cenaDaMesa?: string | null;
  /** O tamanho dela: o passo do relógio põe a pista do caso no centro. */
  tamanhoDaMesa?: { largura: number; altura: number } | null;
  salas: SalaNaMesa[];
  pois: PoiNaMesa[];
  pistas?: PistaNaMesa[];
  /** Pistas guardadas no caso, fora dos mapas. */
  pistasDoCaso?: PistaDoCaso[];
  inventario?: ItemDoInventario[];
  personagens?: PersonagemNaMesa[];
  /** PV e PD reais de cada personagem do caso (RF-61). */
  grupo?: PersonagemNoEscudo[];
  notas?: NotasDoEscudo;
  /** A sessão de jogo aberta na mesa (nula entre sessões). */
  sessao?: SessaoDeJogo | null;
  /** Os tokens da cena mostrada: dizem quais NPCs estão no mapa. */
  tokens?: TokenNaMesa[];
  /** Os caminhos até cada segredo, resolvidos pelo servidor (achado, pendente, sumiu). */
  caminhos?: CaminhosDosSegredos;
  /** As pistas dos passos dos relógios: onde estão, se a cena está aberta, se alguém já tem. */
  pistasDosPassos?: PistasDosPassos;
}

/** O que o servidor manda das ligações: os caminhos dos segredos e as pistas dos passos. */
interface Ligacoes {
  caminhos?: CaminhosDosSegredos;
  pistasDosPassos?: PistasDosPassos;
}

/** Os eventos da mesa que podem mudar um caminho: informação descoberta, pista entregue ou mexida. */
const MUDAM_CAMINHOS: ReadonlySet<string> = new Set([
  'mesa.estado',
  'poi.changed',
  'poi.infoRevealed',
  'clue.changed',
  'clue.caseChanged',
  'clue.received',
  'clue.revoked',
]);

/** Os cards que o modo sessão abre ao entrar; os outros (de preparo) fecham. */
const CARDS_DE_JOGO = [
  'escudo-grupo',
  'escudo-ameacas',
  'escudo-pistas',
  'escudo-segredos',
  'escudo-regras',
] as const;

/** A chave manual do modo sessão: vale só na sessão em que foi virada. */
interface EscolhaDoModoSessao {
  ligado: boolean;
  sessao: number | null;
}

const chaveDoModoSessao = (campanhaId: string) => `membrana:escudo-modo-sessao:${campanhaId}`;

function lerEscolhaDoModoSessao(campanhaId: string): EscolhaDoModoSessao | null {
  try {
    const bruto = window.localStorage.getItem(chaveDoModoSessao(campanhaId));
    if (!bruto) return null;
    const lido = JSON.parse(bruto) as Partial<EscolhaDoModoSessao>;
    if (typeof lido.ligado !== 'boolean') return null;
    return { ligado: lido.ligado, sessao: typeof lido.sessao === 'number' ? lido.sessao : null };
  } catch {
    return null;
  }
}

function guardarEscolhaDoModoSessao(campanhaId: string, escolha: EscolhaDoModoSessao) {
  try {
    window.localStorage.setItem(chaveDoModoSessao(campanhaId), JSON.stringify(escolha));
  } catch {
    // Sem armazenamento (modo privado cheio): a escolha vale só nesta guia.
  }
}

function SalaNoEscudo({
  sala,
  salas,
  mapa,
  campanhaId,
  qtdPois,
  aoExecutar,
}: {
  sala: SalaNaMesa;
  salas: readonly SalaNaMesa[];
  mapa: MapaNaMesa | null;
  campanhaId: string;
  qtdPois: number;
  aoExecutar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}) {
  const avisos = useToast();
  const [editando, setEditando] = useState(false);
  const [mapaAberto, setMapaAberto] = useState(false);
  const [nome, setNome] = useState(sala.nome);
  const [notas, setNotas] = useState(sala.notasMestre);
  const [salvando, setSalvando] = useState(false);
  const { confirmar, janela } = useConfirmacao();

  const limpo = nome.trim();

  function abrirEdicao() {
    setNome(sala.nome);
    setNotas(sala.notasMestre);
    setEditando(true);
  }

  async function salvar() {
    if (!limpo || salvando) return;
    if (limpo === sala.nome && notas === sala.notasMestre) {
      setEditando(false);
      return;
    }
    setSalvando(true);
    try {
      const r = await aoExecutar({
        type: 'room.update',
        salaId: sala.id,
        nome: limpo,
        notasMestre: notas,
      });
      if (!r.ok) {
        avisos.show({ type: 'err', title: 'Não deu para salvar a sala', text: r.motivo });
        return;
      }
      setEditando(false);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div
      className="mesa-bloco card"
      style={{ padding: '10px 12px' }}
      data-busca={`sala:${sala.id}`}
    >
      <div className="row between" style={{ gap: 8 }}>
        <div className="row" style={{ gap: 8, minWidth: 0 }}>
          <Icon name="door" size="sm" />
          <b className="small" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {sala.nome}
          </b>
        </div>
        <div className="row" style={{ gap: 4 }}>
          {qtdPois > 0 && (
            <span className="small muted tabular">
              {qtdPois === 1 ? '1 POI' : `${String(qtdPois)} POIs`}
            </span>
          )}
          {mapa && (
            <Button
              size="sm"
              variant="ghost"
              icon={<Icon name="map" size="sm" />}
              aria-label={`Ver ${sala.nome} no mapa`}
              title="Ver no mapa"
              onClick={() => {
                setMapaAberto(true);
              }}
            />
          )}
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Editar ${sala.nome}`}
            aria-haspopup="dialog"
            onClick={abrirEdicao}
          >
            Editar
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="btn-excluir"
            icon={<Icon name="trash" size="sm" />}
            aria-label={`Remover sala ${sala.nome}`}
            onClick={() => {
              confirmar({
                titulo: `Remover a sala ${sala.nome}?`,
                mensagem: 'A sala sai do mapa, com o contorno e as notas secretas.',
                rotulo: 'Remover',
                aoConfirmar: () => aoExecutar({ type: 'room.delete', salaId: sala.id }),
              });
            }}
          />
          {janela}
        </div>
      </div>

      <Modal
        open={editando}
        title={`Editar sala · ${sala.nome}`}
        onClose={() => {
          setEditando(false);
        }}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setEditando(false);
              }}
            >
              Cancelar
            </Button>
            <Button
              variant="primary"
              loading={salvando}
              disabled={!limpo}
              onClick={() => {
                void salvar();
              }}
            >
              Salvar
            </Button>
          </>
        }
      >
        <form
          className="col"
          style={{ gap: 10 }}
          onSubmit={(e) => {
            e.preventDefault();
            void salvar();
          }}
        >
          <Field label="Nome da sala">
            <Input
              value={nome}
              onChange={(e) => {
                setNome(e.target.value);
              }}
            />
          </Field>
          <Field label="Notas secretas">
            <Textarea
              placeholder="O que só você precisa lembrar sobre esta área…"
              rows={4}
              value={notas}
              onChange={(e) => {
                setNotas(e.target.value);
              }}
            />
          </Field>
        </form>
      </Modal>

      {mapa && (
        <Modal
          open={mapaAberto}
          title={`Sala no mapa · ${sala.nome}`}
          onClose={() => {
            setMapaAberto(false);
          }}
        >
          <div className="col" style={{ gap: 12 }}>
            <div
              className="escudo-mapa-preview"
              style={{ aspectRatio: `${String(mapa.largura)} / ${String(mapa.altura)}` }}
            >
              <img src={urlDaImagem(mapa.imagem)} alt={mapa.nome} />
              <svg
                className="escudo-mapa-preview-svg"
                viewBox={`0 0 ${String(mapa.largura)} ${String(mapa.altura)}`}
                preserveAspectRatio="xMidYMid meet"
                aria-hidden="true"
              >
                {salas.map((outra) =>
                  outra.id !== sala.id && outra.area.length >= 3 ? (
                    <polygon
                      key={outra.id}
                      points={outra.area.map((p) => `${String(p.x)},${String(p.y)}`).join(' ')}
                      className="escudo-minimapa-sala-existente"
                    />
                  ) : null,
                )}
                {sala.area.length >= 3 && (
                  <polygon
                    points={sala.area.map((p) => `${String(p.x)},${String(p.y)}`).join(' ')}
                    className="escudo-mapa-sala-destaque"
                  />
                )}
                {sala.area[0] && (
                  <text
                    x={sala.area[0].x + 8}
                    y={sala.area[0].y + 20}
                    className="escudo-mapa-sala-rotulo"
                  >
                    {sala.nome.toUpperCase()}
                  </text>
                )}
              </svg>
            </div>
            {sala.area.length < 3 && (
              <p className="small muted">
                Esta sala ainda não tem contorno demarcado no mapa. Abra a mesa para desenhar a
                área.
              </p>
            )}
            <div className="row between wrapx" style={{ gap: 8 }}>
              <span className="small muted">{mapa.nome}</span>
              <Link
                className="btn primary sm"
                to={`${linkDaCampanha(campanhaId, 'mesa')}?sala=${encodeURIComponent(sala.id)}`}
              >
                <Icon name="map" size="sm" />
                Abrir na mesa
              </Link>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function areaRetangular(
  centro: { x: number; y: number },
  mapa: MapaNaMesa | null,
): { x: number; y: number }[] {
  const largura = mapa?.largura ?? 800;
  const altura = mapa?.altura ?? 600;
  const meiaLargura = Math.max(40, Math.round(largura * 0.12));
  const meiaAltura = Math.max(40, Math.round(altura * 0.12));
  const x1 = Math.max(0, Math.round(centro.x - meiaLargura));
  const y1 = Math.max(0, Math.round(centro.y - meiaAltura));
  const x2 = Math.min(largura, Math.round(centro.x + meiaLargura));
  const y2 = Math.min(altura, Math.round(centro.y + meiaAltura));
  return [
    { x: x1, y: y1 },
    { x: x2, y: y1 },
    { x: x2, y: y2 },
    { x: x1, y: y2 },
  ];
}

function FichasCompletasDoMestre({
  campanhaId,
  campanhaNome,
}: {
  campanhaId: string;
  campanhaNome: string;
}) {
  const avisos = useToast();
  const [modalAberto, setModalAberto] = useState(false);
  const [versao, setVersao] = useState(0);
  const uso = useCarga(`/api/me/personagens#escudo-${String(versao)}`, (signal) =>
    pedir<{ personagens?: PersonagemNaLista[] }>('/api/me/personagens', { signal }).then(
      (r) => r.personagens ?? [],
    ),
  );
  const envio = useSalvar(async (ficha) => {
    const { personagem } = await pedir<{ personagem: Personagem }>('/api/personagens', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ campanhaId, usarNoCaso: false, ficha }),
    });
    avisos.show({
      type: 'ok',
      title: 'Personagem criado',
      text: `${personagem.ficha.nome}, no Escudo de ${campanhaNome}.`,
    });
    setModalAberto(false);
    setVersao((v) => v + 1);
  });

  return (
    <div className="col" style={{ gap: 10 }}>
      <div className="row between wrapx" style={{ gap: 8 }}>
        <span className="small muted">
          Monte fichas completas para NPCs e ameaças entrarem na cena e no combate.
        </span>
        <Button
          size="sm"
          variant="secondary"
          icon={<Icon name="plus" size="sm" />}
          onClick={() => {
            setModalAberto(true);
          }}
        >
          Montar ficha completa
        </Button>
      </div>

      <Modal
        open={modalAberto}
        size="lg"
        title="Montar ficha completa"
        onClose={() => {
          setModalAberto(false);
        }}
      >
        <EdicaoDaFicha
          inicial={fichaNova({ nivel: 1 })}
          titulo="Ficha em branco"
          contexto={
            <div className="row wrapx" style={{ gap: 6 }}>
              <Tag tone="gold">{campanhaNome}</Tag>
              <Tag>Ordem Paranormal II</Tag>
            </div>
          }
          rotuloDeSalvar="Criar personagem"
          salvando={envio.salvando}
          errosDoServidor={envio.falha ? envio.erros : envio.erros}
          falha={envio.falha}
          aoCancelar={() => {
            setModalAberto(false);
          }}
          aoSalvar={(ficha) => void envio.salvar(ficha)}
        />
      </Modal>

      <Async uso={uso} falha="Não deu para carregar as fichas completas." esqueleto={<Skeleton />}>
        {(lista) => {
          const doCaso = lista.filter((p) => p.campanhaId === campanhaId);
          if (doCaso.length === 0) return null;
          return (
            <div className="col" style={{ gap: 6 }}>
              <span className="lab">Fichas completas do mestre ({doCaso.length})</span>
              {doCaso.map((p) => (
                <div
                  key={p.id}
                  className="mesa-bloco card row between"
                  style={{ padding: '8px 10px', gap: 8 }}
                >
                  <div className="col" style={{ gap: 2, minWidth: 0 }}>
                    <b className="small">{p.ficha.nome}</b>
                    <span className="small muted tabular">
                      PV {p.ficha.pv}/{p.ficha.pvMax} · PD {p.ficha.pd}/{p.ficha.pdMax}
                    </span>
                  </div>
                  <Link className="btn ghost sm" to={`/personagens/${p.id}/ficha`}>
                    Abrir ficha
                  </Link>
                </div>
              ))}
            </div>
          );
        }}
      </Async>
    </div>
  );
}

function PainelDeSalas({
  campanhaId,
  salas,
  pois,
  mapa,
  aoExecutar,
}: {
  campanhaId: string;
  salas: readonly SalaNaMesa[];
  pois: readonly PoiNaMesa[];
  mapa: MapaNaMesa | null;
  aoExecutar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}) {
  const avisos = useToast();
  const [modalAberto, setModalAberto] = useState(false);
  const [nomeNovo, setNomeNovo] = useState('');
  const [notasNovas, setNotasNovas] = useState('');
  const [criando, setCriando] = useState(false);
  const [pontoModal, setPontoModal] = useState<{ x: number; y: number }>({
    x: mapa ? mapa.largura / 2 : 200,
    y: mapa ? mapa.altura / 2 : 200,
  });

  async function criar() {
    if (criando) return;
    const nome = nomeNovo.trim() || `Sala ${String(salas.length + 1)}`;
    setCriando(true);
    try {
      const r = await aoExecutar({
        type: 'room.create',
        nome,
        area: areaRetangular(pontoModal, mapa),
        ...(notasNovas.trim() && { notasMestre: notasNovas.trim() }),
      });
      if (!r.ok) {
        avisos.show({ type: 'err', title: 'Não deu para criar a sala', text: r.motivo });
        return;
      }
      setNomeNovo('');
      setNotasNovas('');
      setModalAberto(false);
    } finally {
      setCriando(false);
    }
  }

  return (
    <div className="col" style={{ gap: 12 }}>
      <p className="small muted">
        Áreas demarcadas no mapa. Só você vê os contornos e as notas de cada sala.
      </p>

      <div>
        <Button
          size="sm"
          variant="primary"
          icon={<Icon name="door" size="sm" />}
          onClick={() => {
            setModalAberto(true);
          }}
        >
          Adicionar sala
        </Button>
      </div>

      <Modal
        open={modalAberto}
        title="Nova sala"
        onClose={() => {
          setModalAberto(false);
        }}
      >
        <div className="col" style={{ gap: 10 }}>
          <Field label="Nome da nova sala">
            <Input
              placeholder="Ex.: Cabine de som, Porão…"
              value={nomeNovo}
              onChange={(e) => {
                setNomeNovo(e.target.value);
              }}
            />
          </Field>
          {mapa && (
            <MiniMapaSeletor
              mapa={mapa}
              ponto={pontoModal}
              aoMudar={setPontoModal}
              rotulo="Posição da sala no mapa"
              salas={salas}
            />
          )}
          <Field label="Notas secretas">
            <Textarea
              rows={3}
              placeholder="O que só você precisa lembrar sobre esta área…"
              value={notasNovas}
              onChange={(e) => {
                setNotasNovas(e.target.value);
              }}
            />
          </Field>
          <div className="row" style={{ gap: 8 }}>
            <Button
              size="sm"
              variant="primary"
              icon={<Icon name="door" size="sm" />}
              loading={criando}
              onClick={() => {
                void criar();
              }}
            >
              Adicionar sala no mapa
            </Button>
          </div>
        </div>
      </Modal>

      {salas.length === 0 ? (
        <EmptyState icon={<Icon name="door" size="xl" />} title="Nenhuma sala ainda">
          Adicione uma sala aqui ou use a ferramenta Salas (S) na mesa para demarcar no mapa.
        </EmptyState>
      ) : (
        <div className="col" style={{ gap: 8 }}>
          {salas.map((sala) => (
            <SalaNoEscudo
              key={sala.id}
              sala={sala}
              salas={salas}
              mapa={mapa}
              campanhaId={campanhaId}
              qtdPois={pois.filter((p) => p.salaId === sala.id).length}
              aoExecutar={aoExecutar}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function colunasAtuais(): 1 | 2 | 3 {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 3;
  if (window.matchMedia('(min-width: 1220px)').matches) return 3;
  if (window.matchMedia('(min-width: 820px)').matches) return 2;
  return 1;
}

function useColunasDoEscudo(): 1 | 2 | 3 {
  const [colunas, setColunas] = useState<1 | 2 | 3>(colunasAtuais);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const largo = window.matchMedia('(min-width: 1220px)');
    const medio = window.matchMedia('(min-width: 820px)');
    const atualizar = () => {
      setColunas(colunasAtuais());
    };
    largo.addEventListener('change', atualizar);
    medio.addEventListener('change', atualizar);
    return () => {
      largo.removeEventListener('change', atualizar);
      medio.removeEventListener('change', atualizar);
    };
  }, []);
  return colunas;
}

/** O que o card precisa para ser arrastado (ou movido pelas setas na alça). */
interface ArrasteDoCard {
  arrastando: boolean;
  solto: boolean;
  aoComecar: (e: DragEvent<HTMLButtonElement>) => void;
  aoTerminar: () => void;
  aoPassar: (e: DragEvent<HTMLElement>) => void;
  aoSoltar: (e: DragEvent<HTMLElement>) => void;
  aoTeclar: (e: KeyboardEvent<HTMLButtonElement>) => void;
}

/** O que o navegador leva junto ao arrastar; o arrastar sintético (testes) chega sem nada. */
function prepararArraste(dados: DataTransfer | null, card: string, secao: HTMLElement | null) {
  if (!dados) return;
  dados.effectAllowed = 'move';
  dados.setData('text/plain', card);
  if (secao) dados.setDragImage(secao, 24, 24);
}

const SETAS: Partial<Record<string, Direcao>> = {
  ArrowUp: 'cima',
  ArrowDown: 'baixo',
  ArrowLeft: 'esquerda',
  ArrowRight: 'direita',
};

function SecaoEscudo({
  id,
  titulo,
  icone,
  children,
  aberta: abertaDeFora,
  aoAlternar,
  arraste,
}: {
  id: string;
  titulo: string;
  icone: NomeDoIcone;
  children: ReactNode;
  /** Quem arruma os cards guarda o aberto/fechado: mudar de coluna não fecha nem abre o card. */
  aberta?: boolean;
  aoAlternar?: () => void;
  arraste?: ArrasteDoCard;
}) {
  const [abertaAqui, setAbertaAqui] = useState(false);
  const aberta = abertaDeFora ?? abertaAqui;
  // O nome sem a contagem: "Mover Salas", não "Mover Salas (3)".
  const nome = titulo.replace(/\s*\(\d+\)$/, '');
  return (
    <section
      className={cx(
        'col escudo-coluna',
        arraste?.arrastando && 'arrastando',
        arraste?.solto && 'solto',
      )}
      aria-labelledby={id}
      onDragOver={arraste?.aoPassar}
      onDrop={arraste?.aoSoltar}
    >
      <div className="escudo-cabeca">
        {arraste && (
          <button
            type="button"
            id={`mover-${id}`}
            className="escudo-alca"
            draggable
            aria-label={`Mover ${nome}`}
            aria-describedby="escudo-dica-mover"
            title="Arraste para mudar de lugar (ou use as setas)"
            onDragStart={arraste.aoComecar}
            onDragEnd={arraste.aoTerminar}
            onKeyDown={arraste.aoTeclar}
          >
            <Icon name="move" size="sm" />
          </button>
        )}
        <button
          type="button"
          id={id}
          className="escudo-faixa escudo-toggle"
          aria-expanded={aberta}
          onClick={() => {
            if (aoAlternar) aoAlternar();
            else setAbertaAqui((v) => !v);
          }}
        >
          <span className="escudo-faixa-titulo">
            <Icon name={icone} size="sm" className="escudo-faixa-icone" />
            <span>{titulo}</span>
          </span>
          <Icon name={aberta ? 'down' : 'next'} size="sm" className="muted" />
        </button>
      </div>
      {aberta && <div className="col escudo-corpo">{children}</div>}
    </section>
  );
}

export function Escudo() {
  const { id = '' } = useParams();
  const avisos = useToast();
  const colunas = useColunasDoEscudo();
  const [atual, setAtual] = useState<DadosDoEscudo | null>(null);
  // A cena escolhida no seletor (`?cena=`); sem ela, o Escudo segue a cena da mesa.
  const [parametros, setParametros] = useSearchParams();
  const cena = parametros.get('cena');
  const daCena = cena ? `?cena=${encodeURIComponent(cena)}` : '';
  const cenaRef = useRef(cena);
  useEffect(() => {
    cenaRef.current = cena;
  }, [cena]);
  // Outra cena: o que veio da anterior (comandos, tempo real) sai, e a carga nova manda.
  const [cenaDoAtual, setCenaDoAtual] = useState(cena);
  if (cenaDoAtual !== cena) {
    setCenaDoAtual(cena);
    setAtual(null);
  }
  function escolherCena(nova: string | null) {
    setParametros(
      (antes) => {
        const proximos = new URLSearchParams(antes);
        if (nova) proximos.set('cena', nova);
        else proximos.delete('cena');
        return proximos;
      },
      { replace: true },
    );
  }
  const [virado, setVirado] = useState(false);
  const [situacaoNotas, setSituacaoNotas] = useState<'ocioso' | 'salvando' | 'salvo'>('ocioso');
  const { confirmar, janela } = useConfirmacao();
  const arrumacao = useArrumacaoDoEscudo(id, colunas);
  // Arrastar: o card que vai, onde ele cairia agora e o que acabou de cair (o brilho de chegada).
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [alvo, setAlvo] = useState<{ trilha: number; indice: number } | null>(null);
  const [solto, setSolto] = useState<string | null>(null);
  const focarAlca = useRef<string | null>(null);
  const [anuncio, setAnuncio] = useState('');
  // Os cards abrem fechados: o mestre abre só o que vai usar.
  const [abertas, setAbertas] = useState<ReadonlySet<string>>(() => new Set());

  // Mudar de coluna remonta o card: a alça volta a ter o foco, para seguir nas setas.
  useEffect(() => {
    if (!focarAlca.current) return;
    document.getElementById(`mover-${focarAlca.current}`)?.focus();
    focarAlca.current = null;
  });
  useEffect(() => {
    if (!solto) return;
    const t = window.setTimeout(() => {
      setSolto(null);
    }, 700);
    return () => {
      window.clearTimeout(t);
    };
  }, [solto]);

  function onde(trilhas: string[][], card: string) {
    const p = posicaoDe(trilhas, card);
    if (!p) return '';
    return colunas === 1
      ? `posição ${String(p.indice + 1)} de ${String(trilhas[0]?.length ?? 0)}`
      : `coluna ${String(p.trilha + 1)}, posição ${String(p.indice + 1)}`;
  }

  function soltarEm(card: string, trilha: number, indice: number) {
    const proximas = mover(arrumacao.trilhas, card, trilha, indice);
    if (proximas !== arrumacao.trilhas) arrumacao.definir(proximas);
    setSolto(card);
  }

  function arrasteDe(card: string, trilha: number, indice: number, nome: string) {
    return {
      arrastando: arrastando === card,
      solto: solto === card,
      aoComecar: (e: DragEvent<HTMLButtonElement>) => {
        prepararArraste(e.dataTransfer, card, e.currentTarget.closest('section'));
        setArrastando(card);
      },
      aoTerminar: () => {
        setArrastando(null);
        setAlvo(null);
      },
      aoPassar: (e: DragEvent<HTMLElement>) => {
        if (!arrastando) return;
        e.preventDefault();
        const caixa = e.currentTarget.getBoundingClientRect();
        const depois = e.clientY > caixa.top + caixa.height / 2;
        const proximo = { trilha, indice: depois ? indice + 1 : indice };
        if (alvo?.trilha !== proximo.trilha || alvo.indice !== proximo.indice) setAlvo(proximo);
      },
      aoSoltar: (e: DragEvent<HTMLElement>) => {
        if (!arrastando || !alvo) return;
        e.preventDefault();
        // A coluna também ouve o soltar: o card resolve aqui e para por aqui.
        e.stopPropagation();
        soltarEm(arrastando, alvo.trilha, alvo.indice);
        setArrastando(null);
        setAlvo(null);
      },
      aoTeclar: (e: KeyboardEvent<HTMLButtonElement>) => {
        const direcao = SETAS[e.key];
        if (!direcao) return;
        e.preventDefault();
        const proximas = moverPasso(arrumacao.trilhas, card, direcao);
        if (proximas === arrumacao.trilhas) {
          setAnuncio(`${nome} já está no limite.`);
          return;
        }
        arrumacao.definir(proximas);
        setSolto(card);
        focarAlca.current = card;
        setAnuncio(`${nome}: ${onde(proximas, card)}.`);
      },
    };
  }

  const uso = useCarga(`/api/campanhas/${id}/escudo${daCena}`, (signal) =>
    pedir<DadosDoEscudo>(`/api/campanhas/${encodeURIComponent(id)}/escudo${daCena}`, { signal }),
  );

  const dados = atual ?? (uso.carga.estado === 'pronto' ? uso.carga.dados : null);
  const cargaRef = useRef(uso.carga);
  useEffect(() => {
    cargaRef.current = uso.carga;
  }, [uso.carga]);
  // Sem caminho ligado nem passo com pista, os eventos da mesa nem pedem as ligações ao servidor.
  const temCaminhos =
    (dados?.notas?.segredos ?? []).some((s) => (s.caminhos?.length ?? 0) > 0) ||
    (dados?.notas?.relogios ?? []).some((r) => (r.passos ?? []).some((p) => p.pista));
  const temCaminhosRef = useRef(temCaminhos);
  useEffect(() => {
    temCaminhosRef.current = temCaminhos;
  }, [temCaminhos]);

  useEffect(() => {
    document.title = tituloDaPagina(dados ? `Escudo · ${dados.campanha.nome}` : 'Escudo');
  }, [dados]);

  // Modo sessão: vale sozinho com uma sessão aberta e o Escudo olhando a cena da mesa. A chave
  // manual reforça, e só até a sessão abrir ou fechar.
  const [escolhaDoModo, setEscolhaDoModo] = useState(() => lerEscolhaDoModoSessao(id));
  const numeroDaSessao = dados?.sessao?.numero ?? null;
  const olhandoACenaDaMesa = Boolean(dados) && (!cena || cena === dados?.cenaDaMesa);
  const escolhaValida = escolhaDoModo?.sessao === numeroDaSessao ? escolhaDoModo : null;
  const modoSessao = olhandoACenaDaMesa && (escolhaValida?.ligado ?? numeroDaSessao !== null);
  function alternarModoSessao() {
    const escolha = { ligado: !modoSessao, sessao: numeroDaSessao };
    setEscolhaDoModo(escolha);
    guardarEscolhaDoModoSessao(id, escolha);
  }
  // Ao entrar, os cards de jogo abrem e os de preparo fecham; ao sair, voltam como estavam.
  const [modoAnterior, setModoAnterior] = useState(false);
  const [abertasAntes, setAbertasAntes] = useState<ReadonlySet<string> | null>(null);
  if (modoAnterior !== modoSessao) {
    setModoAnterior(modoSessao);
    if (modoSessao) {
      setAbertasAntes(abertas);
      setAbertas(new Set(CARDS_DE_JOGO));
    } else {
      setAbertas(abertasAntes ?? new Set());
      setAbertasAntes(null);
    }
  }

  // Busca (Ctrl+K): ao abrir, lê o que há em todas as cenas e os itens do mestre. Escolher leva à
  // cena (se for de outra), abre o card e acende o item por um instante.
  const [busca, setBusca] = useState<{ cenas: CenaNaBusca[]; itens: ItemDoMestre[] } | null>(null);
  const abrindoBusca = useRef(false);
  const [destaque, setDestaque] = useState<AlvoDaBusca | null>(null);
  async function abrirBusca() {
    if (virado || !dados || abrindoBusca.current) return;
    abrindoBusca.current = true;
    const [indice, itens] = await Promise.all([
      pedir<IndiceDaBusca>(`/api/campanhas/${encodeURIComponent(id)}/escudo/busca`).catch(
        () => null,
      ),
      pedir<{ itens?: ItemDoMestre[] }>(URL_DOS_ITENS).then(
        (r) => r.itens ?? [],
        () => [],
      ),
    ]);
    abrindoBusca.current = false;
    if (!indice) {
      avisos.show({
        type: 'warn',
        title: 'Não deu para buscar nas cenas',
        text: 'A busca mostra só as notas, as pistas do caso e os itens.',
      });
    }
    setBusca({ cenas: indice?.cenas ?? [], itens });
  }
  /**
   * As opções da janela "Ligar caminho": os pontos e as pistas de todas as cenas (o índice da busca,
   * lido na hora), os NPCs investigáveis e as pistas do caso.
   */
  async function opcoesDeCaminho(): Promise<OpcoesDeCaminho> {
    const indice = await pedir<IndiceDaBusca>(
      `/api/campanhas/${encodeURIComponent(id)}/escudo/busca`,
    ).catch(() => null);
    return {
      grupos: gruposDeCaminhos({
        cenas: indice?.cenas ?? [],
        npcs: dados?.notas?.ameacas ?? [],
        pistasDoCaso: dados?.pistasDoCaso ?? [],
      }),
      ...(!indice && {
        aviso: 'Não deu para ler as cenas: aparecem só os NPCs e as pistas do caso.',
      }),
    };
  }

  const abrirBuscaRef = useRef(abrirBusca);
  useEffect(() => {
    abrirBuscaRef.current = abrirBusca;
  });
  useEffect(() => {
    const aoTeclar = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        void abrirBuscaRef.current();
      }
    };
    window.addEventListener('keydown', aoTeclar);
    return () => {
      window.removeEventListener('keydown', aoTeclar);
    };
  }, []);
  function irPara(alvo: AlvoDaBusca) {
    const mostrada = cena ?? dados?.cenaDaMesa ?? null;
    if (alvo.cena !== undefined && alvo.cena !== mostrada) {
      escolherCena(alvo.cena === dados?.cenaDaMesa ? null : alvo.cena);
    }
    setDestaque({ ...alvo });
  }
  // Enquanto procura, o card do item fica aberto (mesmo se o modo sessão rearrumar os cards).
  if (destaque && !abertas.has(destaque.card)) {
    setAbertas(new Set(abertas).add(destaque.card));
  }
  useEffect(() => {
    if (!destaque) return;
    let tentativas = 0;
    let apagar: number | undefined;
    // O item pode demorar a aparecer (outra cena carregando, card montando): procura por um tempo.
    const procurar = window.setInterval(() => {
      tentativas += 1;
      const el = document.querySelector<HTMLElement>(`[data-busca="${destaque.chave}"]`);
      if (el) {
        window.clearInterval(procurar);
        // Nem todo ambiente tem scrollIntoView (o jsdom dos testes não tem).
        (el as Partial<HTMLElement>).scrollIntoView?.({ block: 'center', behavior: 'smooth' });
        el.classList.add('escudo-acende');
        apagar = window.setTimeout(() => {
          el.classList.remove('escudo-acende');
          setDestaque(null);
        }, 1600);
      } else if (tentativas > 60) {
        window.clearInterval(procurar);
        setDestaque(null);
      }
    }, 50);
    return () => {
      window.clearInterval(procurar);
      window.clearTimeout(apagar);
    };
  }, [destaque]);

  // Sincronização em tempo real: mantém o Escudo atualizado quando a Mesa sofre alterações.
  useEffect(() => {
    if (!id) return;
    let ativo = true;
    const baseDe = (prev: DadosDoEscudo | null) =>
      prev ?? (cargaRef.current.estado === 'pronto' ? cargaRef.current.dados : null);
    // O que acontece numa cena da mesa só entra se o Escudo estiver olhando essa cena.
    const olhandoAMesa = (base: DadosDoEscudo) =>
      cenaRef.current === null || cenaRef.current === base.cenaDaMesa;
    // Os caminhos são do caso inteiro: relê uma vez depois de uma rajada de eventos.
    let releitura: number | undefined;
    function relerCaminhos() {
      window.clearTimeout(releitura);
      releitura = window.setTimeout(() => {
        void pedir<Required<Ligacoes>>(
          `/api/campanhas/${encodeURIComponent(id)}/escudo/caminhos`,
        ).then(
          ({ caminhos, pistasDosPassos }) => {
            if (!ativo) return;
            setAtual((prev) => {
              const base = baseDe(prev);
              return base ? { ...base, caminhos, pistasDosPassos } : null;
            });
          },
          () => {
            // Sem rede: os caminhos ficam como estavam até o próximo evento.
          },
        );
      }, 300);
    }
    const socket: Socket<EventosDoServidor, EventosDoCliente> = io({ auth: { campanhaId: id } });
    socket.on('evt', (evento) => {
      if (temCaminhosRef.current && MUDAM_CAMINHOS.has(evento.type)) relerCaminhos();
      if (evento.type === 'mesa.estado' && evento.estado.papel === 'mestre') {
        setAtual((prev) => {
          const base = baseDe(prev);
          if (!base) return null;
          const cenaDaMesa = evento.estado.mapa?.id ?? null;
          const olhando = cenaRef.current === null || cenaRef.current === cenaDaMesa;
          const mapaDaMesa = evento.estado.mapa;
          return {
            ...base,
            cenaDaMesa,
            tamanhoDaMesa: mapaDaMesa
              ? { largura: mapaDaMesa.largura, altura: mapaDaMesa.altura }
              : null,
            ...(olhando && {
              mapa: evento.estado.mapa,
              salas: evento.estado.salas ?? base.salas,
              pois: evento.estado.pois.filter((p): p is PoiNaMesa => 'contextoMestre' in p),
              pistas: evento.estado.pistas.filter((p): p is PistaNaMesa => 'notaMestre' in p),
            }),
            ...(olhando && { tokens: evento.estado.tokens }),
            pistasDoCaso: evento.estado.pistasDoCaso ?? base.pistasDoCaso ?? [],
            inventario: evento.estado.inventario,
            sessao: evento.estado.sessao ?? null,
          };
        });
      } else if (evento.type === 'token.changed') {
        const { tokenId, token } = evento;
        setAtual((prev) => {
          const base = baseDe(prev);
          if (!base) return null;
          if (!olhandoAMesa(base)) return base;
          const atuais = base.tokens ?? [];
          if (!token) return { ...base, tokens: atuais.filter((t) => t.id !== tokenId) };
          const existe = atuais.some((t) => t.id === tokenId);
          return {
            ...base,
            tokens: existe ? atuais.map((t) => (t.id === tokenId ? token : t)) : [...atuais, token],
          };
        });
      } else if (evento.type === 'session.started') {
        const { sessao } = evento;
        setAtual((prev) => {
          const base = baseDe(prev);
          return base ? { ...base, sessao } : null;
        });
      } else if (evento.type === 'session.ended') {
        setAtual((prev) => {
          const base = baseDe(prev);
          return base ? { ...base, sessao: null } : null;
        });
      } else if (evento.type === 'clue.changed') {
        const { pistaId, pista } = evento;
        setAtual((prev) => {
          const base = baseDe(prev);
          if (!base) return null;
          if (!olhandoAMesa(base)) return base;
          const atuais = base.pistas ?? [];
          if (!pista) return { ...base, pistas: atuais.filter((p) => p.id !== pistaId) };
          if (!('notaMestre' in pista)) return base;
          const existe = atuais.some((p) => p.id === pistaId);
          return {
            ...base,
            pistas: existe ? atuais.map((p) => (p.id === pistaId ? pista : p)) : [...atuais, pista],
          };
        });
      } else if (evento.type === 'clue.caseChanged') {
        const { pistaId, pista } = evento;
        setAtual((prev) => {
          const base = baseDe(prev);
          if (!base) return null;
          const atuais = (base.pistasDoCaso ?? []).filter((p) => p.id !== pistaId);
          if (!pista) return { ...base, pistasDoCaso: atuais };
          const existe = atuais.length !== (base.pistasDoCaso ?? []).length;
          return {
            ...base,
            pistasDoCaso: existe
              ? (base.pistasDoCaso ?? []).map((p) => (p.id === pistaId ? pista : p))
              : [...atuais, pista],
          };
        });
      } else if (evento.type === 'poi.changed') {
        const { poiId, poi } = evento;
        setAtual((prev) => {
          const base = baseDe(prev);
          if (!base) return null;
          if (!olhandoAMesa(base)) return base;
          if (!poi) return { ...base, pois: base.pois.filter((p) => p.id !== poiId) };
          if (!('contextoMestre' in poi)) return base;
          const existe = base.pois.some((p) => p.id === poiId);
          return {
            ...base,
            pois: existe ? base.pois.map((p) => (p.id === poiId ? poi : p)) : [...base.pois, poi],
          };
        });
      } else if (evento.type === 'clue.received' || evento.type === 'clue.presented') {
        const { item } = evento;
        setAtual((prev) => {
          const base = baseDe(prev);
          if (!base) return null;
          const inv = base.inventario ?? [];
          const existe = inv.some(
            (i) => i.pistaId === item.pistaId && i.personagemId === item.personagemId,
          );
          return {
            ...base,
            inventario: existe
              ? inv.map((i) =>
                  i.pistaId === item.pistaId && i.personagemId === item.personagemId ? item : i,
                )
              : [...inv, item],
          };
        });
      } else if (evento.type === 'clue.revoked') {
        setAtual((prev) => {
          const base = baseDe(prev);
          if (!base) return null;
          return {
            ...base,
            inventario: (base.inventario ?? []).filter(
              (i) => !(i.pistaId === evento.pistaId && i.personagemId === evento.personagemId),
            ),
          };
        });
      } else if (evento.type === 'character.changed') {
        // PV e PD do grupo (RF-61): o evento só diz quem mudou; a ficha vem da API.
        const { personagemId, removido } = evento;
        const trocarNoGrupo = (novo: PersonagemNoEscudo | null) => {
          setAtual((prev) => {
            const base = baseDe(prev);
            if (!base) return null;
            const atuais = base.grupo ?? [];
            if (!novo) return { ...base, grupo: atuais.filter((p) => p.id !== personagemId) };
            const existe = atuais.some((p) => p.id === personagemId);
            return {
              ...base,
              grupo: existe
                ? atuais.map((p) => (p.id === personagemId ? novo : p))
                : [...atuais, novo],
            };
          });
        };
        if (removido) {
          trocarNoGrupo(null);
          return;
        }
        void pedir<{ personagem: Personagem }>(
          `/api/personagens/${encodeURIComponent(personagemId)}`,
        ).then(
          ({ personagem: { ficha, ...p } }) => {
            if (!ativo) return;
            trocarNoGrupo({
              id: p.id,
              donoId: p.donoId,
              nome: ficha.nome,
              perfil: ficha.perfil,
              pv: ficha.pv,
              pvMax: ficha.pvMax,
              pd: ficha.pd,
              pdMax: ficha.pdMax,
            });
          },
          () => {
            // Sem acesso à ficha (saiu do caso no meio do caminho): o grupo fica como estava.
          },
        );
      }
    });
    return () => {
      ativo = false;
      window.clearTimeout(releitura);
      socket.disconnect();
    };
  }, [id]);

  async function executar(comando: ComandoDaMesa): Promise<RespostaDoComando> {
    try {
      const resposta = await pedir<{
        mapa: MapaNaMesa | null;
        salas: SalaNaMesa[];
        pois: PoiNaMesa[];
        pistas?: PistaNaMesa[];
        pistasDoCaso?: PistaDoCaso[];
        inventario?: ItemDoInventario[];
        tokens?: TokenNaMesa[];
        sessao?: SessaoDeJogo | null;
        caminhos?: CaminhosDosSegredos;
        pistasDosPassos?: PistasDosPassos;
      }>(`/api/campanhas/${encodeURIComponent(id)}/escudo/comandos${daCena}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(comando),
      });
      setAtual((prev) => {
        const base = prev ?? (uso.carga.estado === 'pronto' ? uso.carga.dados : null);
        return base ? { ...base, ...resposta } : null;
      });
      return { ok: true };
    } catch (erro) {
      return {
        ok: false,
        motivo: erro instanceof ErroDaApi ? erro.message : 'Não deu para salvar.',
      };
    }
  }

  /**
   * Um comando numa cena que pode não ser a mostrada (a do passo do relógio): `null` é a cena da
   * mesa. Da resposta, só entra o que é do caso inteiro; a cena mostrada fica como está.
   */
  async function executarNaCena(
    comando: ComandoDaMesa,
    mapaId: string | null,
  ): Promise<RespostaDoComando> {
    const mostrada = cena ?? dados?.cenaDaMesa ?? null;
    if ((mapaId ?? dados?.cenaDaMesa ?? null) === mostrada) return executar(comando);
    const naCena = mapaId ? `?cena=${encodeURIComponent(mapaId)}` : '';
    try {
      const resposta = await pedir<
        Ligacoes & { pistasDoCaso?: PistaDoCaso[]; inventario?: ItemDoInventario[] }
      >(`/api/campanhas/${encodeURIComponent(id)}/escudo/comandos${naCena}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(comando),
      });
      const { caminhos, pistasDosPassos, pistasDoCaso, inventario } = resposta;
      setAtual((prev) => {
        const base = prev ?? (uso.carga.estado === 'pronto' ? uso.carga.dados : null);
        if (!base) return null;
        return {
          ...base,
          ...(caminhos && { caminhos }),
          ...(pistasDosPassos && { pistasDosPassos }),
          ...(pistasDoCaso && { pistasDoCaso }),
          ...(inventario && { inventario }),
        };
      });
      return { ok: true };
    } catch (erro) {
      return {
        ok: false,
        motivo: erro instanceof ErroDaApi ? erro.message : 'Não deu para salvar.',
      };
    }
  }

  /** Grava as notas do escudo; devolve o motivo quando não deu (e avisa). */
  async function salvarNotas(proximas: NotasDoEscudo): Promise<string | null> {
    setAtual((prev) => {
      const base = prev ?? (uso.carga.estado === 'pronto' ? uso.carga.dados : null);
      return base ? { ...base, notas: proximas } : null;
    });
    setSituacaoNotas('salvando');
    try {
      const resposta = await pedir<{ notas: NotasDoEscudo } & Ligacoes>(
        `/api/campanhas/${encodeURIComponent(id)}/escudo/notas`,
        {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(proximas),
        },
      );
      // Ligar ou tirar um caminho, ou a pista de um passo, muda o que o servidor resolve.
      const { caminhos, pistasDosPassos } = resposta;
      if (caminhos || pistasDosPassos) {
        setAtual((prev) => {
          const base = prev ?? (uso.carga.estado === 'pronto' ? uso.carga.dados : null);
          if (!base) return null;
          return {
            ...base,
            ...(caminhos && { caminhos }),
            ...(pistasDosPassos && { pistasDosPassos }),
          };
        });
      }
      setSituacaoNotas('salvo');
      return null;
    } catch (erro) {
      setSituacaoNotas('ocioso');
      const motivo = erro instanceof ErroDaApi ? erro.message : 'Tente novamente.';
      avisos.show({ type: 'err', title: 'Não deu para salvar as notas do escudo', text: motivo });
      return motivo;
    }
  }

  /**
   * Os atalhos do aviso do passo do relógio: a pista do mapa fica visível na cena dela; a do caso
   * vai para o centro da cena da mesa, já visível. Entregar é o mesmo envio do card de pistas.
   */
  function atalhosDoPasso(escudo: DadosDoEscudo): AtalhosDoPasso {
    const tamanho = escudo.tamanhoDaMesa;
    return {
      personagens: escudo.personagens ?? [],
      comAlguem: escudo.inventario ?? [],
      temCenaNaMesa: Boolean(escudo.cenaDaMesa && tamanho),
      mostrar: (pistaId, onde) =>
        onde.mapaId === null
          ? executarNaCena(
              {
                type: 'clue.update',
                pistaId,
                x: (tamanho?.largura ?? 0) / 2,
                y: (tamanho?.altura ?? 0) / 2,
                visivel: true,
              },
              null,
            )
          : executarNaCena({ type: 'clue.update', pistaId, visivel: true }, onde.mapaId),
      entregar: (pistaId, personagemId, onde) =>
        executarNaCena({ type: 'clue.send', pistaId, personagemId }, onde.mapaId),
    };
  }

  // No Escudo, a informação ligada a um segredo mostra o segredo nos editores de ponto e de NPC.
  const segredosDe = (origem: OrigemDaInformacao, infoId: string) =>
    segredosDaInformacao(dados?.notas?.segredos ?? [], origem, infoId);

  return (
    <SegredosDasInformacoes.Provider value={segredosDe}>
      <div className="wrap col escudo">
        {cena && uso.carga.estado === 'erro' && (
          <div className="banner err" role="alert">
            <Icon name="alert" size="sm" />
            <span>Esta cena não abriu: ela pode ter sido apagada do caso.</span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                escolherCena(null);
              }}
            >
              Voltar à cena da mesa
            </Button>
          </div>
        )}
        <Async uso={uso} falha="O escudo não abriu." esqueleto={<Skeleton />}>
          {(carregado) => {
            const escudo = atual ?? carregado;
            const notas = escudo.notas ?? modeloPadraoDoEscudo();
            const grupo = escudo.grupo ?? [];
            return (
              <div className="col" style={{ gap: 24 }}>
                <div className="row between wrapx" style={{ alignItems: 'flex-end', gap: 12 }}>
                  <div className="col" style={{ gap: 6 }}>
                    <div className="row wrapx" style={{ alignItems: 'center', gap: 10 }}>
                      <h1 className="h1">Escudo do mestre</h1>
                      <span className="escudo-privado">
                        <Icon name="lock" size="sm" />
                        <span>Só você vê esta página</span>
                      </span>
                      {modoSessao && (
                        <span className="escudo-selo-sessao" role="status">
                          <Icon name="play" size="sm" />
                          <span>
                            {numeroDaSessao !== null
                              ? `Sessão ${String(numeroDaSessao)} em andamento`
                              : 'Modo sessão'}
                          </span>
                        </span>
                      )}
                      {situacaoNotas === 'salvando' && (
                        <span className="small muted" role="status">
                          Salvando…
                        </span>
                      )}
                      {situacaoNotas === 'salvo' && (
                        <span className="small muted" role="status">
                          Salvo
                        </span>
                      )}
                    </div>
                    <p className="muted">
                      Salas e pontos de interesse ligados à mesa ao vivo. Editar aqui atualiza a
                      mesa na hora; notas e contexto nunca vão para os jogadores.
                    </p>
                    {!virado && (
                      <SeletorDeCena
                        mapas={escudo.mapas ?? []}
                        escolhida={cena}
                        cenaDaMesa={escudo.cenaDaMesa ?? null}
                        aoEscolher={escolherCena}
                      />
                    )}
                  </div>
                  <div className="row wrapx" style={{ gap: 8 }}>
                    {!virado && (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Icon name="search" size="sm" />}
                        title="Buscar no Escudo (Ctrl+K)"
                        aria-keyshortcuts="Control+K Meta+K"
                        aria-haspopup="dialog"
                        onClick={() => {
                          void abrirBusca();
                        }}
                      >
                        Buscar
                      </Button>
                    )}
                    {!virado && (
                      <Button
                        size="sm"
                        variant={modoSessao ? 'primary' : 'ghost'}
                        aria-pressed={modoSessao}
                        disabled={!olhandoACenaDaMesa}
                        title={
                          olhandoACenaDaMesa
                            ? 'Abre o que se usa no jogo e põe em cima os NPCs do mapa'
                            : 'Volte à cena da mesa'
                        }
                        icon={<Icon name="play" size="sm" />}
                        onClick={alternarModoSessao}
                      >
                        Modo sessão
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant={virado ? 'primary' : 'ghost'}
                      aria-pressed={virado}
                      icon={<Icon name={virado ? 'eye' : 'eyeoff'} size="sm" />}
                      onClick={() => {
                        setVirado((v) => !v);
                      }}
                    >
                      {virado ? 'Desvirar escudo' : 'Virar o escudo'}
                    </Button>
                    {!virado && arrumacao.personalizada && (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Icon name="grid" size="sm" />}
                        onClick={() => {
                          arrumacao.restaurar();
                          setAnuncio('Os cards voltaram ao lugar de sempre.');
                        }}
                      >
                        Restaurar arrumação
                      </Button>
                    )}
                    {!virado && (
                      // O que se usa pouco e não deve estar à mão no meio do jogo. Escolher só abre a
                      // confirmação.
                      <MenuSuspenso
                        rotulo="Mais ações do Escudo"
                        className="ghost"
                        title="Mais ações do Escudo"
                        conteudo={
                          <>
                            <Icon name="more" size="sm" />
                            Mais
                          </>
                        }
                        itens={[
                          {
                            rotulo: 'Restaurar modelo',
                            icone: 'refresh',
                            perigo: true,
                            aoEscolher: () => {
                              confirmar({
                                titulo: 'Restaurar o modelo do escudo?',
                                mensagem:
                                  'Ameaças, regras, relógios e segredos voltam ao modelo padrão. O que você anotou some.',
                                rotulo: 'Restaurar modelo',
                                aoConfirmar: () => salvarNotas(modeloPadraoDoEscudo()),
                              });
                            },
                          },
                        ]}
                      />
                    )}
                    {janela}
                    <BuscaDoEscudo
                      open={busca !== null && !virado}
                      onClose={() => {
                        setBusca(null);
                      }}
                      campanhaId={id}
                      montarResultados={() =>
                        resultadosDaBusca({
                          cenas: busca?.cenas ?? [],
                          cenaMostrada: cena ?? escudo.cenaDaMesa ?? null,
                          cenaDaMesa: escudo.cenaDaMesa ?? null,
                          notas,
                          pistasDoCaso: escudo.pistasDoCaso ?? [],
                          itens: busca?.itens ?? [],
                        })
                      }
                      aoEscolher={irPara}
                    />
                    <Link className="btn red" to={linkDaCampanha(id, 'mesa')}>
                      <Icon name="map" size="sm" />
                      Abrir mesa
                    </Link>
                  </div>
                </div>

                {!virado && cena && cena !== escudo.cenaDaMesa && (
                  <FaixaDaCenaFechada
                    nome={
                      escudo.mapa?.nome ??
                      escudo.mapas?.find((m) => m.id === cena)?.nome ??
                      'a cena'
                    }
                    aoVoltar={() => {
                      escolherCena(null);
                    }}
                  />
                )}

                {virado ? (
                  <div className="col" style={{ gap: 16 }}>
                    <div className="banner">
                      <Icon name="eyeoff" size="sm" />
                      <span>
                        Escudo virado: salas, pistas, ameaças, relógios e segredos estão ocultos.
                      </span>
                    </div>
                    <SecaoEscudo id="escudo-regras" titulo="Regras na mão" icone="book">
                      <div className="col escudo-bloco">
                        <span className="lab">Dificuldade (DT)</span>
                        {ESCALA_DT_OP2.map((item) => (
                          <div key={item.dt} className="kv">
                            <span>{item.nome}</span>
                            <b>{item.dt}</b>
                          </div>
                        ))}
                      </div>
                    </SecaoEscudo>
                  </div>
                ) : (
                  (() => {
                    const secaoGrupo = (
                      <SecaoEscudo
                        key="escudo-grupo"
                        id="escudo-grupo"
                        titulo={`Grupo (${String(grupo.length)})`}
                        icone="users"
                      >
                        <GrupoDoEscudo grupo={grupo} />
                        <span className="small muted">
                          Só leitura: ajuste PV e PD na mesa ou na ficha.
                        </span>
                      </SecaoEscudo>
                    );

                    const secaoSalas = (
                      <SecaoEscudo
                        key="escudo-salas"
                        id="escudo-salas"
                        titulo={`Salas (${String(escudo.salas.length)})`}
                        icone="door"
                      >
                        <PainelDeSalas
                          campanhaId={id}
                          salas={escudo.salas}
                          pois={escudo.pois}
                          mapa={escudo.mapa}
                          aoExecutar={executar}
                        />
                      </SecaoEscudo>
                    );

                    const secaoPistas = (
                      <SecaoEscudo
                        key="escudo-pistas"
                        id="escudo-pistas"
                        titulo={`Pistas (${String((escudo.pistas ?? []).length + (escudo.pistasDoCaso ?? []).length)})`}
                        icone="clue"
                      >
                        <FerramentaDePistas
                          campanhaId={id}
                          pistas={escudo.pistas ?? []}
                          pistasDoCaso={escudo.pistasDoCaso ?? []}
                          inventario={escudo.inventario ?? []}
                          personagens={escudo.personagens ?? []}
                          temMapa={Boolean(escudo.mapa)}
                          mapa={escudo.mapa}
                          enviar={executar}
                          centroPadrao={
                            escudo.mapa
                              ? { x: escudo.mapa.largura / 2, y: escudo.mapa.altura / 2 }
                              : { x: 200, y: 200 }
                          }
                        />
                      </SecaoEscudo>
                    );

                    const secaoPois = (
                      <SecaoEscudo
                        key="escudo-pois"
                        id="escudo-pois"
                        titulo={`Pontos de interesse (${String(escudo.pois.length)})`}
                        icone="pin"
                      >
                        <p className="small muted" style={{ margin: 0 }}>
                          Lugares clicáveis no mapa. Cada ponto pode pedir perícias e liberar
                          informações conforme a DT alcançada.
                        </p>
                        <EditorPoi
                          salas={escudo.salas}
                          pois={escudo.pois}
                          temMapa={Boolean(escudo.mapa)}
                          mapa={escudo.mapa}
                          mapas={escudo.mapas ?? []}
                          aoExecutar={executar}
                          centroPadrao={
                            escudo.mapa
                              ? { x: escudo.mapa.largura / 2, y: escudo.mapa.altura / 2 }
                              : { x: 200, y: 200 }
                          }
                        />
                      </SecaoEscudo>
                    );

                    const secaoAmeacas = (
                      <SecaoEscudo
                        key="escudo-ameacas"
                        id="escudo-ameacas"
                        titulo={`Ameaças e NPCs (${String(notas.ameacas.length)})`}
                        icone="sword"
                      >
                        <FichasCompletasDoMestre
                          campanhaId={escudo.campanha.id}
                          campanhaNome={escudo.campanha.nome}
                        />
                        <NpcsDoEscudo
                          campanhaId={escudo.campanha.id}
                          npcs={notas.ameacas}
                          tokens={escudo.tokens ?? []}
                          emSessao={modoSessao}
                          destaque={destaque?.chave ?? null}
                          aoMudar={(ameacas) => salvarNotas({ ...notas, ameacas })}
                        />
                      </SecaoEscudo>
                    );

                    const secaoItens = (
                      <SecaoEscudo
                        key="escudo-itens"
                        id="escudo-itens"
                        titulo="Itens"
                        icone="layers"
                      >
                        <ItensDoEscudo
                          personagens={escudo.personagens ?? []}
                          destaque={destaque?.chave ?? null}
                        />
                      </SecaoEscudo>
                    );

                    const secaoSegredos = (
                      <SecaoEscudo
                        key="escudo-segredos"
                        id="escudo-segredos"
                        titulo="Segredos e relógios"
                        icone="clock"
                      >
                        <PainelRelogiosESegredos
                          relogios={notas.relogios}
                          segredos={notas.segredos}
                          aoMudarRelogios={(relogios) => {
                            void salvarNotas({ ...notas, relogios });
                          }}
                          aoMudarSegredos={(segredos) => {
                            void salvarNotas({ ...notas, segredos });
                          }}
                          caminhos={escudo.caminhos ?? {}}
                          carregarOpcoesDeCaminho={opcoesDeCaminho}
                          pistasDosPassos={escudo.pistasDosPassos ?? {}}
                          atalhosDoPasso={atalhosDoPasso(escudo)}
                        />
                      </SecaoEscudo>
                    );

                    const secaoRegras = (
                      <SecaoEscudo
                        key="escudo-regras"
                        id="escudo-regras"
                        titulo="Regras na mão"
                        icone="book"
                      >
                        <div className="col escudo-bloco">
                          <span className="lab">Dificuldade (DT)</span>
                          {ESCALA_DT_OP2.map((item) => (
                            <div key={item.dt} className="kv">
                              <span>{item.nome}</span>
                              <b>{item.dt}</b>
                            </div>
                          ))}
                        </div>
                        <BlocosEditaveis
                          blocos={notas.regras}
                          rotuloAdicionar="Adicionar regra"
                          tituloModal="Nova regra na mão"
                          placeholderTitulo="Ex.: Dano por queda, Furtividade…"
                          placeholderTexto="Resumo rápido para consulta durante a sessão…"
                          vazio="Nenhum bloco de regra extra."
                          aoMudar={(regras) => {
                            void salvarNotas({ ...notas, regras });
                          }}
                        />
                      </SecaoEscudo>
                    );

                    const secoes: Record<
                      string,
                      ReactElement<ComponentProps<typeof SecaoEscudo>>
                    > = {
                      'escudo-grupo': secaoGrupo,
                      'escudo-salas': secaoSalas,
                      'escudo-pistas': secaoPistas,
                      'escudo-pois': secaoPois,
                      'escudo-ameacas': secaoAmeacas,
                      'escudo-itens': secaoItens,
                      'escudo-segredos': secaoSegredos,
                      'escudo-regras': secaoRegras,
                    };
                    const marca = (
                      <div
                        key="marca"
                        className="escudo-marca"
                        aria-hidden="true"
                        onDragOver={(e) => {
                          e.preventDefault();
                        }}
                      />
                    );

                    return (
                      <>
                        <p id="escudo-dica-mover" className="sr-only">
                          Arraste para mudar o card de lugar, ou use as setas.
                        </p>
                        <p className="sr-only" role="status">
                          {anuncio}
                        </p>
                        <div
                          className={cx(
                            'escudo-grade',
                            `cols-${String(colunas)}`,
                            arrastando && 'arrastando',
                          )}
                        >
                          {arrumacao.trilhas.map((trilha, t) => (
                            <div
                              key={t}
                              className="col escudo-trilha"
                              onDragOver={(e) => {
                                // O fim da coluna (ou a coluna vazia): o card vai para o final.
                                if (!arrastando || e.target !== e.currentTarget) return;
                                e.preventDefault();
                                if (alvo?.trilha !== t || alvo.indice !== trilha.length) {
                                  setAlvo({ trilha: t, indice: trilha.length });
                                }
                              }}
                              onDrop={(e) => {
                                if (!arrastando || !alvo) return;
                                e.preventDefault();
                                soltarEm(arrastando, alvo.trilha, alvo.indice);
                                setArrastando(null);
                                setAlvo(null);
                              }}
                            >
                              {trilha.flatMap((card, i) => {
                                const secao = secoes[card];
                                if (!secao) return [];
                                const nome = secao.props.titulo.replace(/\s*\(\d+\)$/, '');
                                const elemento = cloneElement(secao, {
                                  aberta: abertas.has(card),
                                  aoAlternar: () => {
                                    setAbertas((atuais) => {
                                      const proximas = new Set(atuais);
                                      if (!proximas.delete(card)) proximas.add(card);
                                      return proximas;
                                    });
                                  },
                                  arraste: arrasteDe(card, t, i, nome),
                                });
                                return alvo && arrastando && alvo.trilha === t && alvo.indice === i
                                  ? [marca, elemento]
                                  : [elemento];
                              })}
                              {alvo &&
                                arrastando &&
                                alvo.trilha === t &&
                                alvo.indice === trilha.length &&
                                marca}
                            </div>
                          ))}
                        </div>
                      </>
                    );
                  })()
                )}
              </div>
            );
          }}
        </Async>
      </div>
    </SegredosDasInformacoes.Provider>
  );
}
