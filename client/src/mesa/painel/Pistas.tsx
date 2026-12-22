// Painel da ferramenta Pistas do mestre (#87; RF-40, RF-41, RF-42):
// cria pistas no mapa (com título, texto para o jogador, foto enviada ou ilustração genérica,
// tamanho no mapa, nota secreta do mestre e visibilidade), edita ou apaga, e envia ou recolhe
// do inventário de cada personagem. Pistas do caso ficam fora dos mapas (valem em qualquer cena):
// o mestre as cadastra sem posição, envia direto a quem as achou, põe no mapa ou guarda de volta.
import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  CATEGORIAS_DE_PISTAS,
  PISTAS_PRONTAS,
  type ComandoDaMesa,
  type ItemDoInventario,
  type MapaNaMesa,
  type PersonagemNaMesa,
  type PistaDoCaso,
  type PistaNaMesa,
  type RespostaDoComando,
} from '@membrana/shared';
import type { Ponto } from '../camera.ts';
import { enviarImagemDaMesa } from '../imagens.ts';
import { ImagemDaPista } from '../ImagemDaPista.tsx';
import { urlDaImagem } from '../prontos.ts';
import { MiniMapaSeletor } from '../../mestre/MiniMapaSeletor.tsx';
import {
  Button,
  Checkbox,
  cx,
  Field,
  Icon,
  Input,
  Modal,
  soltarFoco,
  Select,
  Tag,
  Textarea,
  useConfirmacao,
  useEnvio,
  useToast,
} from '../../ui/index.ts';
import { SeletorDePronto } from './SeletorDePronto.tsx';
import './pistas.css';

const TAMANHOS_DE_PISTA = [
  { valor: '0.5', rotulo: '0.5× · Pequena' },
  { valor: '1', rotulo: '1× · Padrão' },
  { valor: '1.5', rotulo: '1.5× · Média' },
  { valor: '2', rotulo: '2× · Grande' },
  { valor: '3', rotulo: '3× · Enorme' },
  { valor: '4', rotulo: '4× · Muito grande' },
] as const;

const nomeDaPistaPronta = (id: string | null | undefined) =>
  PISTAS_PRONTAS.find((p) => p.id === id)?.nome ?? '';

type FiltroDePistaNoPainel = 'todas' | 'visiveis' | 'ocultas';

/** A pista do mapa tem posição e visibilidade; a do caso, não. */
const estaNoMapa = (pista: PistaNaMesa | PistaDoCaso): pista is PistaNaMesa => 'visivel' in pista;

function EdicaoDaPista({
  campanhaId,
  pista,
  atualizar,
}: {
  campanhaId: string;
  pista: PistaNaMesa | PistaDoCaso;
  atualizar: (
    campos: Omit<Extract<ComandoDaMesa, { type: 'clue.update' }>, 'type' | 'pistaId'>,
  ) => Promise<void>;
}) {
  const avisos = useToast();
  const arquivo = useRef<HTMLInputElement>(null);
  const [escolhendoGenerica, setEscolhendoGenerica] = useState(false);
  const [titulo, setTitulo] = useState(pista.titulo);
  const [texto, setTexto] = useState(pista.texto);
  const [notaMestre, setNotaMestre] = useState(pista.notaMestre);

  const envioFoto = useEnvio(async (escolhido: File) => {
    const r = await enviarImagemDaMesa(campanhaId, escolhido, 'pista');
    if (!r.ok) {
      avisos.show({ type: 'err', title: r.titulo, text: r.texto });
      return;
    }
    setEscolhendoGenerica(false);
    await atualizar({ imagem: r.nome });
  });

  function salvarTexto() {
    const limpo = titulo.trim();
    if (!limpo) return;
    if (limpo === pista.titulo && texto === pista.texto && notaMestre === pista.notaMestre) return;
    void atualizar({ titulo: limpo, texto, notaMestre });
  }

  return (
    <div className="col" style={{ gap: 8 }}>
      <Field label="Título">
        <Input
          value={titulo}
          onChange={(e) => {
            setTitulo(e.target.value);
          }}
          onBlur={salvarTexto}
        />
      </Field>
      <Field label="Texto para o jogador">
        <Textarea
          rows={2}
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
          }}
          onBlur={salvarTexto}
        />
      </Field>

      <div className="col" style={{ gap: 6 }}>
        <span className="lab">Imagem da pista (opcional)</span>
        <input
          ref={arquivo}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          hidden
          aria-label={`Enviar foto para ${pista.titulo}`}
          onChange={(e) => {
            const escolhido = e.target.files?.[0];
            e.target.value = '';
            if (escolhido) void envioFoto.enviar(escolhido);
          }}
        />
        <div className="row wrapx" style={{ gap: 6 }}>
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name="image" size="sm" />}
            aria-expanded={escolhendoGenerica}
            onClick={() => {
              setEscolhendoGenerica((v) => !v);
            }}
          >
            {nomeDaPistaPronta(pista.imagem)
              ? `Genérica: ${nomeDaPistaPronta(pista.imagem)}`
              : 'Escolher genérica'}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name="upload" size="sm" />}
            loading={envioFoto.enviando}
            onClick={() => arquivo.current?.click()}
          >
            Enviar foto
          </Button>
          {pista.imagem && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setEscolhendoGenerica(false);
                void atualizar({ imagem: null });
              }}
            >
              Sem imagem
            </Button>
          )}
        </div>
        {escolhendoGenerica && (
          <SeletorDePronto
            itens={PISTAS_PRONTAS}
            categorias={CATEGORIAS_DE_PISTAS}
            rotulo="Ilustrações genéricas de pista"
            escolhido={pista.imagem ?? null}
            aoEscolher={(id) => {
              setEscolhendoGenerica(false);
              void atualizar({ imagem: id });
            }}
          />
        )}
      </div>

      {estaNoMapa(pista) && (
        <>
          <Field label="Tamanho no mapa">
            <Select
              value={String(pista.tamanho ?? 1)}
              onChange={(e) => {
                void atualizar({ tamanho: Number(e.target.value) });
              }}
            >
              {TAMANHOS_DE_PISTA.map((t) => (
                <option key={t.valor} value={t.valor}>
                  {t.rotulo}
                </option>
              ))}
            </Select>
          </Field>

          <Checkbox
            label="Manter visível no mapa após examinada"
            checked={Boolean(pista.manterVisivel)}
            onChange={() => {
              void atualizar({ manterVisivel: !pista.manterVisivel });
            }}
          />
        </>
      )}

      <Field label="Nota do mestre (secreta)">
        <Textarea
          rows={2}
          placeholder="Só você lê este campo…"
          value={notaMestre}
          onChange={(e) => {
            setNotaMestre(e.target.value);
          }}
          onBlur={salvarTexto}
        />
      </Field>
    </div>
  );
}

function CartaoDaPistaNoPainel({
  campanhaId,
  pista,
  inventario,
  personagens,
  enviar,
  abrirPedidoSeq = 0,
  porNoMapa,
}: {
  campanhaId: string;
  pista: PistaNaMesa | PistaDoCaso;
  inventario: readonly ItemDoInventario[];
  personagens: readonly PersonagemNaMesa[];
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  /** Incrementa quando o mestre pede para editar esta pista vindo da Guia. */
  abrirPedidoSeq?: number;
  /** Só nas pistas do caso, com um mapa aberto: leva a pista para ele. */
  porNoMapa?: (() => void) | undefined;
}) {
  const doMapa = estaNoMapa(pista) ? pista : null;
  const avisos = useToast();
  const cartaoRef = useRef<HTMLDivElement>(null);
  const [aberto, setAberto] = useState(() => abrirPedidoSeq > 0);
  const [enviando, setEnviando] = useState(false);
  const [ultimoAbrirSeq, setUltimoAbrirSeq] = useState(abrirPedidoSeq);
  const { confirmar, janela } = useConfirmacao();

  if (abrirPedidoSeq > 0 && abrirPedidoSeq !== ultimoAbrirSeq) {
    setUltimoAbrirSeq(abrirPedidoSeq);
    setAberto(true);
  }

  useEffect(() => {
    if (abrirPedidoSeq > 0 && typeof cartaoRef.current?.scrollIntoView === 'function') {
      cartaoRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [abrirPedidoSeq]);

  const possesDesta = inventario.filter((i) => i.pistaId === pista.id);

  async function atualizar(
    campos: Omit<Extract<ComandoDaMesa, { type: 'clue.update' }>, 'type' | 'pistaId'>,
  ) {
    const r = await enviar({ type: 'clue.update', pistaId: pista.id, ...campos });
    if (!r.ok)
      avisos.show({ type: 'err', title: 'Não deu para atualizar a pista', text: r.motivo });
  }

  // Os campos de texto salvam ao perder o foco: solta o foco antes de fechar para não perder nada.
  function fecharEdicao() {
    soltarFoco();
    setAberto(false);
  }

  const edicao = (
    <EdicaoDaPista
      key={`${pista.id}-${pista.titulo}-${pista.texto}-${pista.notaMestre}`}
      campanhaId={campanhaId}
      pista={pista}
      atualizar={atualizar}
    />
  );

  async function alternarPosse(personagemId: string, temAgora: boolean) {
    const r = await enviar({
      type: temAgora ? 'clue.revoke' : 'clue.send',
      pistaId: pista.id,
      personagemId,
    });
    if (!r.ok) avisos.show({ type: 'err', title: 'Não deu', text: r.motivo });
  }

  const semAPista = personagens.filter((p) => !possesDesta.some((i) => i.personagemId === p.id));
  const comAPista = personagens.flatMap((p) => {
    const posse = possesDesta.find((i) => i.personagemId === p.id);
    return posse ? [{ personagem: p, posse }] : [];
  });

  return (
    <div
      ref={cartaoRef}
      className="mesa-bloco card col pista-cartao"
      data-busca={`pista:${pista.id}`}
    >
      <b className="pista-cartao-titulo">{pista.titulo}</b>

      <div className="row">
        {doMapa ? (
          <button
            type="button"
            className={cx('pista-visibilidade', doMapa.visivel && 'on')}
            aria-pressed={doMapa.visivel}
            aria-label={`${doMapa.visivel ? 'Visível' : 'Oculta'} no mapa para os jogadores: ${pista.titulo}`}
            title={
              doMapa.visivel
                ? 'Clique para ocultar dos jogadores'
                : 'Clique para mostrar aos jogadores'
            }
            onClick={() => {
              void atualizar({ visivel: !doMapa.visivel });
            }}
          >
            <Icon name={doMapa.visivel ? 'eye' : 'eyeoff'} size="sm" />
            {doMapa.visivel ? 'Visível' : 'Oculta'}
          </button>
        ) : (
          <Tag>No caso</Tag>
        )}
      </div>

      {pista.imagem && <ImagemDaPista imagem={pista.imagem} titulo={pista.titulo} miniatura />}

      {personagens.length > 0 && (
        <div className="col" style={{ gap: 4 }}>
          <span className="lab">Com quem está</span>
          <div className="prontos-categorias pistas-chips">
            {comAPista.length === 0 && <span className="small muted">Ninguém ainda.</span>}
            {comAPista.map(({ personagem: p, posse }) => (
              <button
                key={p.id}
                type="button"
                className="chip on"
                aria-label={`Recolher pista ${pista.titulo} de ${p.nome}`}
                title="Clique para recolher"
                onClick={() => {
                  void alternarPosse(p.id, true);
                }}
              >
                {p.nome}
                {posse.apresentada ? ' · apresentada' : ' · guardada'}
              </button>
            ))}
            {semAPista.length > 0 && (
              <button
                type="button"
                className={cx('chip', enviando && 'on')}
                aria-expanded={enviando}
                aria-label={`Enviar pista ${pista.titulo}`}
                onClick={() => {
                  setEnviando((v) => !v);
                }}
              >
                + Enviar
              </button>
            )}
          </div>
          {enviando && semAPista.length > 0 && (
            <div className="prontos-categorias pistas-chips pista-enviar-para">
              {semAPista.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="chip"
                  aria-label={`Enviar pista ${pista.titulo} para ${p.nome}`}
                  onClick={() => {
                    setEnviando(false);
                    void alternarPosse(p.id, false);
                  }}
                >
                  {p.nome}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="row between pista-cartao-rodape">
        <div className="row" style={{ gap: 4 }}>
          {doMapa && (
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Guardar pista ${pista.titulo} no caso`}
              title="Tira do mapa e guarda no caso, para usar em outra cena"
              onClick={() => {
                void enviar({ type: 'clue.store', pistaId: pista.id }).then((r) => {
                  if (!r.ok)
                    avisos.show({ type: 'err', title: 'Não deu para guardar', text: r.motivo });
                });
              }}
            >
              Guardar no caso
            </Button>
          )}
          {porNoMapa && (
            <Button
              size="sm"
              variant="ghost"
              aria-label={`Pôr pista ${pista.titulo} no mapa`}
              onClick={porNoMapa}
            >
              Pôr no mapa
            </Button>
          )}
        </div>
        <div className="row" style={{ gap: 4 }}>
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name="edit" size="sm" />}
            aria-label={`Editar pista ${pista.titulo}`}
            title="Editar"
            aria-haspopup="dialog"
            onClick={() => {
              setAberto(true);
            }}
          />
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name="trash" size="sm" />}
            aria-label={`Remover pista ${pista.titulo}`}
            title="Remover"
            onClick={() => {
              confirmar({
                titulo: `Remover a pista ${pista.titulo}?`,
                mensagem: 'A pista sai do caso, também para quem já a recebeu.',
                rotulo: 'Remover',
                aoConfirmar: () =>
                  enviar({ type: 'clue.delete', pistaId: pista.id }).then((r) => {
                    if (!r.ok)
                      avisos.show({ type: 'err', title: 'Não deu para remover', text: r.motivo });
                  }),
              });
            }}
          />
          {janela}
        </div>
      </div>

      <Modal
        open={aberto}
        title={`Editar pista · ${pista.titulo}`}
        onClose={fecharEdicao}
        footer={
          <Button variant="primary" onClick={fecharEdicao}>
            Concluir
          </Button>
        }
      >
        {edicao}
      </Modal>
    </div>
  );
}

export function FerramentaDePistas({
  campanhaId,
  pistas,
  pistasDoCaso = [],
  inventario,
  personagens,
  temMapa,
  mapa = null,
  enviar,
  aoEscolherNoMapa,
  centroRef,
  centroPadrao,
  pistaEmEdicao = null,
}: {
  campanhaId: string;
  pistas: readonly PistaNaMesa[];
  /** As pistas do caso, fora dos mapas: valem em qualquer cena. */
  pistasDoCaso?: readonly PistaDoCaso[];
  inventario: readonly ItemDoInventario[];
  personagens: readonly PersonagemNaMesa[];
  temMapa: boolean;
  mapa?: MapaNaMesa | null;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  aoEscolherNoMapa?: (aoClicar: (ponto: Ponto) => void) => void;
  centroRef?: RefObject<Ponto | null>;
  centroPadrao?: Ponto;
  /** Pedido vindo da Guia para abrir direto a edição de uma pista específica. */
  pistaEmEdicao?: { pistaId: string; seq: number } | null;
}) {
  const avisos = useToast();
  const arquivo = useRef<HTMLInputElement>(null);
  const [modalAberto, setModalAberto] = useState(false);
  const [titulo, setTitulo] = useState('');
  const [texto, setTexto] = useState('');
  const [notaMestre, setNotaMestre] = useState('');
  const [tamanho, setTamanho] = useState('1');
  const [visivel, setVisivel] = useState(false);
  const [manterVisivel, setManterVisivel] = useState(false);
  const [modelo, setModelo] = useState<string | null>(null);
  const [arquivoFoto, setArquivoFoto] = useState<File | null>(null);
  const [escolhendoModelo, setEscolhendoModelo] = useState(false);
  const [criando, setCriando] = useState(false);
  const [escolheuSoNoCaso, setSoNoCaso] = useState(false);
  // Sem mapa aberto, a pista nova só pode ficar no caso.
  const soNoCaso = escolheuSoNoCaso || !temMapa;
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<FiltroDePistaNoPainel>('todas');
  const [ultimoPedidoSeq, setUltimoPedidoSeq] = useState(0);

  if (pistaEmEdicao && pistaEmEdicao.seq !== ultimoPedidoSeq) {
    setUltimoPedidoSeq(pistaEmEdicao.seq);
    setBusca('');
    setFiltro('todas');
  }
  const [pontoModal, setPontoModal] = useState<Ponto>(
    centroPadrao ?? { x: mapa ? mapa.largura / 2 : 200, y: mapa ? mapa.altura / 2 : 200 },
  );

  function escolherModelo(id: string) {
    const anterior = nomeDaPistaPronta(modelo);
    setModelo(id);
    setArquivoFoto(null);
    setEscolhendoModelo(false);
    if (!titulo.trim() || titulo === anterior) setTitulo(nomeDaPistaPronta(id));
  }

  /** O centro da tela da mesa, ou do mapa: onde a pista cai sem o mestre escolher. */
  function pontoPadrao(): Ponto {
    if (centroRef?.current) return centroRef.current;
    if (mapa) return { x: mapa.largura / 2, y: mapa.altura / 2 };
    return centroPadrao ?? { x: 200, y: 200 };
  }

  function porNoMapa(pista: PistaDoCaso) {
    const levar = (ponto: Ponto) => {
      void enviar({ type: 'clue.update', pistaId: pista.id, x: ponto.x, y: ponto.y }).then((r) => {
        if (!r.ok) avisos.show({ type: 'err', title: 'Não deu para pôr no mapa', text: r.motivo });
      });
    };
    if (aoEscolherNoMapa) aoEscolherNoMapa(levar);
    else levar(pontoPadrao());
  }

  async function criarEm(ponto: Ponto | null) {
    if (criando) return;
    setCriando(true);
    try {
      let imagem: string | undefined = modelo ?? undefined;
      if (arquivoFoto) {
        const up = await enviarImagemDaMesa(campanhaId, arquivoFoto, 'pista');
        if (!up.ok) {
          avisos.show({ type: 'err', title: up.titulo, text: up.texto });
          return;
        }
        imagem = up.nome;
      }
      const limpo = titulo.trim() || `Pista ${String(pistas.length + pistasDoCaso.length + 1)}`;
      const r = await enviar({
        type: 'clue.create',
        titulo: limpo,
        texto: texto.trim(),
        ...(imagem && { imagem }),
        ...(Number(tamanho) !== 1 && { tamanho: Number(tamanho) }),
        ...(manterVisivel && { manterVisivel: true }),
        notaMestre: notaMestre.trim(),
        ...(ponto && { x: ponto.x, y: ponto.y, visivel }),
      });
      if (r.ok) {
        setTitulo('');
        setTexto('');
        setNotaMestre('');
        setTamanho('1');
        setManterVisivel(false);
        setSoNoCaso(false);
        setModelo(null);
        setArquivoFoto(null);
        setEscolhendoModelo(false);
        setModalAberto(false);
      } else {
        avisos.show({ type: 'err', title: 'Não deu para criar a pista', text: r.motivo });
      }
    } finally {
      setCriando(false);
    }
  }

  const termo = busca.trim().toLowerCase();
  const filtradas = pistas.filter((p) => {
    if (filtro === 'visiveis' && !p.visivel) return false;
    if (filtro === 'ocultas' && p.visivel) return false;
    if (!termo) return true;
    return p.titulo.toLowerCase().includes(termo) || p.texto.toLowerCase().includes(termo);
  });

  const formularioNovaPista = (
    <div className="col" style={{ gap: 8 }}>
      <Field label="Título da nova pista">
        <Input
          placeholder="Ex.: Fita 33, Chave do porão…"
          value={titulo}
          onChange={(e) => {
            setTitulo(e.target.value);
          }}
        />
      </Field>
      <Field label="Texto para o jogador">
        <Textarea
          rows={2}
          placeholder="O que o jogador lê quando guarda ou recebe a pista…"
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
          }}
        />
      </Field>

      <div className="col" style={{ gap: 6 }}>
        <span className="lab">Imagem da pista (opcional)</span>
        <input
          ref={arquivo}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          hidden
          aria-label="Foto da nova pista"
          onChange={(e) => {
            const escolhido = e.target.files?.[0] ?? null;
            e.target.value = '';
            if (escolhido) {
              if (titulo === nomeDaPistaPronta(modelo)) setTitulo('');
              setModelo(null);
              setEscolhendoModelo(false);
              setArquivoFoto(escolhido);
            }
          }}
        />
        <div className="row wrapx" style={{ gap: 6 }}>
          {modelo && <img className="pista-previa-mini" src={urlDaImagem(modelo)} alt="" />}
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name="image" size="sm" />}
            aria-expanded={escolhendoModelo}
            onClick={() => {
              setEscolhendoModelo((v) => !v);
            }}
          >
            {modelo ? `Genérica: ${nomeDaPistaPronta(modelo)}` : 'Ilustração genérica'}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name="upload" size="sm" />}
            onClick={() => arquivo.current?.click()}
          >
            {arquivoFoto ? 'Trocar foto' : 'Enviar foto'}
          </Button>
          {(modelo || arquivoFoto) && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                if (titulo === nomeDaPistaPronta(modelo)) setTitulo('');
                setModelo(null);
                setArquivoFoto(null);
              }}
            >
              Sem imagem
            </Button>
          )}
        </div>
        {arquivoFoto && <span className="small muted mesa-arquivo">{arquivoFoto.name}</span>}
        {escolhendoModelo && (
          <SeletorDePronto
            itens={PISTAS_PRONTAS}
            categorias={CATEGORIAS_DE_PISTAS}
            rotulo="Ilustrações genéricas de pista"
            escolhido={modelo}
            aoEscolher={escolherModelo}
          />
        )}
      </div>

      <Checkbox
        label="Só no caso, sem lugar no mapa"
        checked={soNoCaso}
        disabled={!temMapa}
        onChange={() => {
          setSoNoCaso((v) => !v);
        }}
      />
      {soNoCaso && (
        <p className="small muted">
          {temMapa
            ? 'A pista fica guardada no caso, valendo em qualquer cena: envie a quem a achou ou ponha no mapa depois.'
            : 'Sem mapa aberto, a pista fica guardada no caso: envie a quem a achou ou ponha num mapa depois.'}
        </p>
      )}

      {!soNoCaso && (
        <Field label="Tamanho no mapa">
          <Select
            value={tamanho}
            onChange={(e) => {
              setTamanho(e.target.value);
            }}
          >
            {TAMANHOS_DE_PISTA.map((t) => (
              <option key={t.valor} value={t.valor}>
                {t.rotulo}
              </option>
            ))}
          </Select>
        </Field>
      )}

      {mapa && !soNoCaso && (
        <MiniMapaSeletor
          mapa={mapa}
          ponto={pontoModal}
          aoMudar={setPontoModal}
          rotulo="Posição da pista no mapa"
        />
      )}

      <Field label="Nota do mestre (secreta)">
        <Textarea
          rows={2}
          placeholder="Contexto só para você…"
          value={notaMestre}
          onChange={(e) => {
            setNotaMestre(e.target.value);
          }}
        />
      </Field>
      {!soNoCaso && (
        <>
          <Checkbox
            label="Já colocar visível no mapa"
            checked={visivel}
            onChange={() => {
              setVisivel((v) => !v);
            }}
          />
          <Checkbox
            label="Manter visível no mapa após examinada"
            checked={manterVisivel}
            onChange={() => {
              setManterVisivel((v) => !v);
            }}
          />
        </>
      )}
      <div className="row wrapx end" style={{ gap: 6 }}>
        {aoEscolherNoMapa && !soNoCaso && (
          <Button
            variant="secondary"
            icon={<Icon name="clue" size="sm" />}
            disabled={criando}
            onClick={() => {
              // O modal sai da frente para o mestre clicar no mapa da mesa; o que já foi preenchido fica.
              setModalAberto(false);
              aoEscolherNoMapa((ponto) => {
                void criarEm(ponto);
              });
            }}
          >
            Marcar no mapa da mesa
          </Button>
        )}
        <Button
          variant="primary"
          icon={<Icon name="plus" size="sm" />}
          loading={criando}
          onClick={() => {
            void criarEm(soNoCaso ? null : mapa ? pontoModal : pontoPadrao());
          }}
        >
          Criar pista
        </Button>
      </div>
    </div>
  );

  return (
    <div className="col" style={{ gap: 12 }}>
      <p className="small muted">
        Coloque pistas no mapa ou guarde no caso, sem lugar no mapa, e envie direto ao inventário de
        quem as encontrou. Notas do mestre e pistas ocultas nunca saem para os jogadores.
      </p>

      <>
        <div className="row">
          <Button
            size="sm"
            variant="primary"
            icon={<Icon name="plus" size="sm" />}
            onClick={() => {
              if (mapa) setPontoModal({ x: mapa.largura / 2, y: mapa.altura / 2 });
              setModalAberto(true);
            }}
          >
            Adicionar pista
          </Button>
        </div>
        <Modal
          open={modalAberto}
          onClose={() => {
            setModalAberto(false);
          }}
          title="Nova pista"
        >
          {formularioNovaPista}
        </Modal>
      </>

      {!temMapa && <p className="small muted">Ative um mapa na mesa para pôr pistas nele.</p>}

      {temMapa && (
        <div className="col" style={{ gap: 8 }}>
          <span className="lab">Pistas neste mapa ({pistas.length})</span>
          {pistas.length > 2 && (
            <div className="col" style={{ gap: 6 }}>
              <Input
                aria-label="Buscar pista neste mapa"
                placeholder="Buscar pista…"
                value={busca}
                onChange={(e) => {
                  setBusca(e.target.value);
                }}
              />
              <div className="prontos-categorias pistas-chips">
                {(
                  [
                    { id: 'todas', rotulo: 'Todas' },
                    { id: 'visiveis', rotulo: 'Visíveis' },
                    { id: 'ocultas', rotulo: 'Ocultas' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={cx('chip', filtro === f.id && 'on')}
                    aria-pressed={filtro === f.id}
                    onClick={() => {
                      setFiltro(f.id);
                    }}
                  >
                    {f.rotulo}
                  </button>
                ))}
              </div>
            </div>
          )}

          {pistas.length === 0 ? (
            <p className="small muted">Nenhuma pista neste mapa ainda.</p>
          ) : filtradas.length === 0 ? (
            <p className="small muted">Nenhuma pista encontrada com esse filtro.</p>
          ) : (
            filtradas.map((pista) => (
              <CartaoDaPistaNoPainel
                key={pista.id}
                campanhaId={campanhaId}
                pista={pista}
                inventario={inventario}
                personagens={personagens}
                enviar={enviar}
                abrirPedidoSeq={pistaEmEdicao?.pistaId === pista.id ? pistaEmEdicao.seq : 0}
              />
            ))
          )}
        </div>
      )}

      <div className="col" style={{ gap: 8 }}>
        <span className="lab">Pistas do caso ({pistasDoCaso.length})</span>
        {pistasDoCaso.length === 0 ? (
          <p className="small muted">
            Nenhuma pista guardada no caso. Elas não ficam em mapa nenhum e valem em qualquer cena.
          </p>
        ) : (
          pistasDoCaso.map((pista) => (
            <CartaoDaPistaNoPainel
              key={pista.id}
              campanhaId={campanhaId}
              pista={pista}
              inventario={inventario}
              personagens={personagens}
              enviar={enviar}
              abrirPedidoSeq={pistaEmEdicao?.pistaId === pista.id ? pistaEmEdicao.seq : 0}
              porNoMapa={
                temMapa
                  ? () => {
                      porNoMapa(pista);
                    }
                  : undefined
              }
            />
          ))
        )}
      </div>
    </div>
  );
}
