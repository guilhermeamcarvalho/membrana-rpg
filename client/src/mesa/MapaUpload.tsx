// Ferramenta "Mapa e grade" do mestre (RF-14): cria cenas pelo modal "+ Nova cena" (issue 229), troca o
// mapa da mesa (para todos ao mesmo tempo, pelo comando `map.activate`), edita e apaga cenas e ajusta a
// grade da cena tática. As cenas aparecem em árvore que recolhe, as de dentro recuadas. Com o grupo
// dividido (issue 233), trocar de cena muda só a visão do mestre, e cada cena mostra quem está nela.
import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import {
  opacidadeDaGrade,
  type ComandoDaMesa,
  type ConexaoDeCena,
  type GradeDoMapa,
  type MapaDoCaso,
  type MapaNaMesa,
  type Membro,
  type RespostaDoComando,
} from '@membrana/shared';
import { ErroDaApi, pedir } from '../auth/api.ts';
import { EditarCena } from './EditarCena.tsx';
import { GrafoDeCenas } from './GrafoDeCenas.tsx';
import { JogadoresNaCena } from './GrupoDividido.tsx';
import { cenasEmArvore, semRecolhidas, subcenasDe } from './cenas.ts';
import { NovaCena } from './NovaCena.tsx';
import { urlDaImagem } from './prontos.ts';
import {
  Async,
  BotaoDeRemover,
  Button,
  EspacoDoRemover,
  cx,
  Field,
  Icon,
  Input,
  Modal,
  Skeleton,
  useCarga,
  useConfirmacao,
  useEnvio,
  useToast,
} from '../ui/index.ts';

/** Quanto esperar a régua de opacidade parar antes de mandar a grade. */
export const ESPERA_OPACIDADE_GRADE_MS = 150;

const ATALHOS_OPACIDADE = [
  { valor: 0, rotulo: 'Oculta' },
  { valor: 20, rotulo: 'Sutil' },
  { valor: 50, rotulo: 'Média' },
  { valor: 100, rotulo: 'Forte' },
] as const;

interface Props {
  campanhaId: string;
  /** O mapa que está na mesa agora (vale mais que a lista, que pode estar velha). */
  mapaNaMesa: MapaNaMesa | null;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  /** Uma cena foi criada, editada ou apagada (a trilha do topo da mesa se atualiza). */
  aoMudarCenas?: () => void;
  /** Grupo dividido (issue 233): trocar de cena muda só a visão do mestre. */
  dividido?: boolean;
  /** Os jogadores em cada cena (id do mapa), com o grupo dividido. */
  jogadoresPorCena?: ReadonlyMap<string, Membro[]>;
}

const mensagem = (erro: unknown) =>
  erro instanceof ErroDaApi ? erro.message : 'Sem conexão. Tente de novo.';

function Grade({ mapa, enviar }: { mapa: MapaNaMesa; enviar: Props['enviar'] }) {
  const avisos = useToast();
  const idOpacidade = useId();
  const [campos, setCampos] = useState(() => ({
    celula: String(mapa.grade.celula),
    deslocamentoX: String(mapa.grade.deslocamentoX),
    deslocamentoY: String(mapa.grade.deslocamentoY),
  }));
  const [opacidade, setOpacidade] = useState(() => opacidadeDaGrade(mapa.grade));
  const [erro, setErro] = useState<string | null>(null);
  const pendente = useRef<{ timer: number; opacidade: number } | null>(null);
  const gradeAtualRef = useRef(mapa.grade);
  const enviarRef = useRef(enviar);
  useEffect(() => {
    gradeAtualRef.current = mapa.grade;
    enviarRef.current = enviar;
  }, [mapa.grade, enviar]);

  const opacidadeDoMapa = opacidadeDaGrade(mapa.grade);
  useEffect(() => {
    if (!pendente.current) setOpacidade(opacidadeDoMapa);
  }, [opacidadeDoMapa]);

  function cancelarPendente() {
    if (!pendente.current) return null;
    window.clearTimeout(pendente.current.timer);
    const { opacidade: guardada } = pendente.current;
    pendente.current = null;
    return guardada;
  }

  async function mandarOpacidade(nova: number) {
    const atual = gradeAtualRef.current;
    const r = await enviarRef.current({
      type: 'map.grid',
      grade: {
        celula: atual.celula,
        deslocamentoX: atual.deslocamentoX,
        deslocamentoY: atual.deslocamentoY,
        opacidade: nova,
      },
    });
    if (!r.ok) {
      avisos.show({ type: 'err', title: 'Não deu para ajustar a opacidade', text: r.motivo });
    }
  }

  useEffect(
    () => () => {
      const guardada = cancelarPendente();
      if (guardada !== null) void mandarOpacidade(guardada);
    },
    // Flush apenas na saída do painel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  function aoArrastarOpacidade(nova: number) {
    setOpacidade(nova);
    cancelarPendente();
    const timer = window.setTimeout(() => {
      pendente.current = null;
      void mandarOpacidade(nova);
    }, ESPERA_OPACIDADE_GRADE_MS);
    pendente.current = { timer, opacidade: nova };
  }

  function irParaOpacidade(nova: number) {
    cancelarPendente();
    setOpacidade(nova);
    void mandarOpacidade(nova);
  }

  const aplicar = useEnvio(async () => {
    cancelarPendente();
    const grade: GradeDoMapa = {
      celula: Number(campos.celula),
      deslocamentoX: Number(campos.deslocamentoX),
      deslocamentoY: Number(campos.deslocamentoY),
      opacidade,
    };
    const r = await enviar({ type: 'map.grid', grade });
    if (r.ok) {
      setErro(null);
      avisos.show({ type: 'ok', title: 'Grade ajustada' });
    } else {
      setErro(r.motivo);
    }
  });
  const campo = (nome: keyof typeof campos) => ({
    type: 'number',
    inputMode: 'numeric' as const,
    min: 0,
    value: campos[nome],
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      setCampos((c) => ({ ...c, [nome]: e.target.value }));
    },
  });

  return (
    <form
      className="col"
      style={{ gap: 10 }}
      aria-label="Grade do mapa na mesa"
      onSubmit={(e) => {
        e.preventDefault();
        void aplicar.enviar();
      }}
    >
      <span className="lab">Grade de “{mapa.nome}”</span>
      <Field label="Tamanho da célula (px)" error={erro}>
        <Input {...campo('celula')} min={10} max={500} />
      </Field>
      <div className="row" style={{ gap: 10 }}>
        <Field label="Deslocamento X">
          <Input {...campo('deslocamentoX')} max={500} />
        </Field>
        <Field label="Deslocamento Y">
          <Input {...campo('deslocamentoY')} max={500} />
        </Field>
      </div>
      <div className="col" style={{ gap: 6 }}>
        <div className="row between">
          <label className="lab" htmlFor={idOpacidade}>
            Opacidade da grade
          </label>
          <span className="small" aria-hidden="true">
            {opacidade}%
          </span>
        </div>
        <input
          id={idOpacidade}
          type="range"
          min={0}
          max={100}
          step={1}
          value={opacidade}
          aria-valuetext={`${String(opacidade)}%`}
          onChange={(e) => {
            aoArrastarOpacidade(Number(e.target.value));
          }}
        />
        <div
          className="row"
          style={{ gap: 6, flexWrap: 'wrap' }}
          role="group"
          aria-label="Atalhos de opacidade da grade"
        >
          {ATALHOS_OPACIDADE.map((a) => (
            <Button
              key={a.valor}
              type="button"
              size="sm"
              variant={opacidade === a.valor ? 'primary' : 'secondary'}
              aria-pressed={opacidade === a.valor}
              onClick={() => {
                irParaOpacidade(a.valor);
              }}
            >
              {a.rotulo}
            </Button>
          ))}
        </div>
      </div>
      <Button type="submit" size="sm" loading={aplicar.enviando}>
        Aplicar grade
      </Button>
    </form>
  );
}

function MapaNaLista({
  mapa,
  nivel,
  subcenas,
  recolhida,
  naMesa,
  dividido,
  jogadores,
  aoAlternar,
  aoUsar,
  aoNovaSubcena,
  aoEditar,
  aoApagar,
}: {
  mapa: MapaDoCaso;
  /** Profundidade na árvore de cenas: 0 na raiz. */
  nivel: number;
  /** Quantas cenas ficam logo dentro desta. */
  subcenas: number;
  recolhida: boolean;
  naMesa: boolean;
  /** Com o grupo dividido, "na mesa" é a cena que o mestre olha. */
  dividido: boolean;
  /** Os jogadores que estão nesta cena (grupo dividido). */
  jogadores: readonly Membro[];
  aoAlternar: () => void;
  aoUsar: () => Promise<void>;
  aoNovaSubcena: () => void;
  aoEditar: () => void;
  aoApagar: () => Promise<void>;
}) {
  const usar = useEnvio(aoUsar);
  const apagar = useEnvio(aoApagar);
  const { confirmar, janela } = useConfirmacao();
  const detalhes = [
    mapa.tipo === 'exploracao' ? null : `${String(mapa.largura)} × ${String(mapa.altura)} px`,
    subcenas > 0 ? `${String(subcenas)} ${subcenas === 1 ? 'subcena' : 'subcenas'}` : null,
  ].filter(Boolean);
  return (
    <li
      className={cx('mapa-na-lista', naMesa && 'na-mesa')}
      style={nivel > 0 ? { paddingLeft: `${String(Math.min(nivel, 4) * 14)}px` } : undefined}
    >
      {janela}
      <div className="mapa-na-lista-corpo">
        <div className="mapa-na-lista-linha">
          {subcenas > 0 ? (
            <button
              type="button"
              className="mapa-dobra"
              aria-expanded={!recolhida}
              aria-label={`${recolhida ? 'Abrir' : 'Recolher'} as subcenas de ${mapa.nome}`}
              onClick={aoAlternar}
            >
              <Icon name="down" size="sm" className={cx('dados-seta', !recolhida && 'aberta')} />
            </button>
          ) : (
            <span className="mapa-dobra" aria-hidden="true" />
          )}
          <img className="mapa-miniatura" src={urlDaImagem(mapa.imagem)} alt="" loading="lazy" />
          <div className="mapa-info">
            <b title={mapa.nome}>{mapa.nome}</b>
            <div className="row mapa-selos">
              {naMesa && (
                <span className="tag green">{dividido ? 'Você está aqui' : 'Na mesa'}</span>
              )}
              {dividido && <JogadoresNaCena jogadores={jogadores} />}
              {mapa.tipo === 'exploracao' && <span className="tag ink">Exploração</span>}
              {detalhes.length > 0 && <span className="small muted">{detalhes.join(' · ')}</span>}
            </div>
          </div>
        </div>
        <div className="row mapa-na-lista-acoes">
          {!naMesa && (
            <Button size="sm" loading={usar.enviando} onClick={() => void usar.enviar()}>
              {dividido ? 'Ir para esta cena' : 'Usar na mesa'}
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name="plus" size="sm" />}
            aria-label={`Nova subcena em ${mapa.nome}`}
            title="Nova subcena"
            onClick={aoNovaSubcena}
          />
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name="edit" size="sm" />}
            aria-label={`Editar ${mapa.nome}`}
            title="Editar cena"
            onClick={aoEditar}
          />
        </div>
      </div>
      {naMesa || jogadores.length > 0 ? (
        <EspacoDoRemover />
      ) : (
        <BotaoDeRemover
          rotulo={`Apagar ${mapa.nome}`}
          dica="Apagar cena"
          carregando={apagar.enviando}
          onClick={() => {
            confirmar({
              titulo: `Apagar ${mapa.nome}?`,
              mensagem:
                subcenas > 0
                  ? `A cena sai do caso, com a imagem. ${subcenas === 1 ? 'A subcena dela sobe' : `As ${String(subcenas)} subcenas dela sobem`} um nível e continuam no caso.`
                  : 'A cena sai do caso, com a imagem.',
              rotulo: 'Apagar',
              aoConfirmar: () => apagar.enviar(),
            });
          }}
        />
      )}
    </li>
  );
}

/** A grade da cena tática na mesa, recolhida até o mestre abrir. */
function GradeRecolhivel({ mapa, enviar }: { mapa: MapaNaMesa; enviar: Props['enviar'] }) {
  const [aberta, setAberta] = useState(false);
  return (
    <section className="col" style={{ gap: 10 }} aria-label="Grade da cena ativa">
      <button
        type="button"
        className="row between dados-cabeca"
        aria-expanded={aberta}
        onClick={() => {
          setAberta((a) => !a);
        }}
      >
        <span className="lab">Ajustar grade da cena ativa</span>
        <Icon name="down" size="sm" className={cx('dados-seta', aberta && 'aberta')} />
      </button>
      {aberta && <Grade mapa={mapa} enviar={enviar} />}
    </section>
  );
}

/** O que está aberto: modal de nova cena, editar cena ou mapa de conexões. */
type Janela =
  { tipo: 'nova'; paiId: string | null } | { tipo: 'editar'; cena: MapaDoCaso } | { tipo: 'grafo' };

export function MapaUpload({
  campanhaId,
  mapaNaMesa,
  enviar,
  aoMudarCenas,
  dividido = false,
  jogadoresPorCena,
}: Props) {
  const avisos = useToast();
  const caminho = `/api/campanhas/${encodeURIComponent(campanhaId)}/mapas`;
  const carga = useCarga(caminho, (signal) =>
    pedir<{ mapas: MapaDoCaso[]; conexoes?: ConexaoDeCena[] }>(caminho, { signal }).then((r) => ({
      mapas: r.mapas,
      conexoes: r.conexoes ?? [],
    })),
  );

  const [janela, setJanela] = useState<Janela | null>(null);
  const [recolhidas, setRecolhidas] = useState<ReadonlySet<string>>(() => new Set());
  const cenas = carga.carga.estado === 'pronto' ? carga.carga.dados.mapas : [];
  const conexoes = carga.carga.estado === 'pronto' ? carga.carga.dados.conexoes : [];

  function alternar(id: string) {
    setRecolhidas((antes) => {
      const depois = new Set(antes);
      if (!depois.delete(id)) depois.add(id);
      return depois;
    });
  }

  async function usar(mapa: MapaDoCaso) {
    const r = await enviar({ type: 'map.activate', mapaId: mapa.id });
    if (!r.ok) avisos.show({ type: 'err', title: 'Não deu para trocar o mapa', text: r.motivo });
  }

  /** Cena criada no modal: entra na lista (o pai, se recolhido, abre) e, se pedido, vai para a mesa. */
  async function aoCriar(mapa: MapaDoCaso, irParaMesa: boolean) {
    carga.mudar((atual) => ({ ...atual, mapas: [mapa, ...atual.mapas] }));
    if (mapa.paiId) {
      const paiId = mapa.paiId;
      setRecolhidas((antes) => new Set([...antes].filter((id) => id !== paiId)));
    }
    aoMudarCenas?.();
    if (irParaMesa) {
      await usar(mapa);
    } else {
      avisos.show({ type: 'ok', title: 'Cena salva no caso', text: mapa.nome });
    }
  }

  async function aoCriarConjunto(novas: MapaDoCaso[], irParaMesa: boolean) {
    if (novas.length === 0) return;
    carga.recarregar();
    aoMudarCenas?.();
    if (irParaMesa && novas[0]) {
      await usar(novas[0]);
    } else {
      avisos.show({
        type: 'ok',
        title: 'Conjunto adicionado ao caso',
        text: `${String(novas.length)} cenas prontas e conectadas.`,
      });
    }
  }

  function aoEditar(mapa: MapaDoCaso) {
    carga.mudar((atual) => ({
      ...atual,
      mapas: atual.mapas.map((m) => (m.id === mapa.id ? mapa : m)),
    }));
    aoMudarCenas?.();
    avisos.show({ type: 'ok', title: 'Cena salva', text: mapa.nome });
  }

  async function apagar(mapa: MapaDoCaso) {
    try {
      await pedir(`${caminho}/${encodeURIComponent(mapa.id)}`, { method: 'DELETE' });
      // As subcenas sobem um nível, como o servidor fez.
      carga.mudar((atual) => ({
        ...atual,
        mapas: atual.mapas
          .filter((m) => m.id !== mapa.id)
          .map((m) => (m.paiId === mapa.id ? { ...m, paiId: mapa.paiId } : m)),
      }));
      aoMudarCenas?.();
      avisos.show({ type: 'info', title: 'Cena apagada', text: mapa.nome });
    } catch (erro) {
      avisos.show({ type: 'err', title: 'Não deu para apagar a cena', text: mensagem(erro) });
    }
  }

  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="col" style={{ gap: 8 }}>
        <Button
          variant="primary"
          icon={<Icon name="plus" size="sm" />}
          onClick={() => {
            setJanela({ tipo: 'nova', paiId: null });
          }}
        >
          Nova cena
        </Button>
        {cenas.length > 0 && (
          <Button
            size="sm"
            variant="secondary"
            icon={<Icon name="map" size="sm" />}
            onClick={() => {
              setJanela({ tipo: 'grafo' });
            }}
          >
            Mapa de conexões
          </Button>
        )}
      </div>
      {janela?.tipo === 'nova' && (
        <NovaCena
          campanhaId={campanhaId}
          cenas={cenas}
          paiInicial={janela.paiId}
          aoFechar={() => {
            setJanela(null);
          }}
          aoCriar={aoCriar}
          aoCriarConjunto={aoCriarConjunto}
        />
      )}
      {janela?.tipo === 'editar' && (
        <EditarCena
          campanhaId={campanhaId}
          cena={janela.cena}
          cenas={cenas}
          aoFechar={() => {
            setJanela(null);
          }}
          aoSalvar={aoEditar}
        />
      )}
      {janela?.tipo === 'grafo' && (
        <Modal
          open
          size="lg"
          title="Mapa de conexões"
          onClose={() => {
            setJanela(null);
          }}
        >
          <GrafoDeCenas
            campanhaId={campanhaId}
            cenas={cenas}
            conexoes={conexoes}
            cenaAtivaId={mapaNaMesa?.id ?? null}
            aoAbrirCena={async (cena) => {
              await usar(cena);
              setJanela(null);
            }}
            rotuloAbrir={dividido ? 'Ir para esta cena' : 'Usar na mesa'}
            {...(dividido && jogadoresPorCena && { jogadoresPorCena })}
            aoMudarConexoes={() => {
              carga.recarregar();
              aoMudarCenas?.();
            }}
          />
        </Modal>
      )}

      {mapaNaMesa && mapaNaMesa.tipo !== 'exploracao' && (
        <GradeRecolhivel key={mapaNaMesa.id} mapa={mapaNaMesa} enviar={enviar} />
      )}

      <section aria-label="Cenas do caso" className="col" style={{ gap: 8 }}>
        <span className="lab">Cenas do caso</span>
        <Async
          uso={carga}
          falha="Os mapas não carregaram."
          esqueleto={
            <div className="col">
              <Skeleton variant="h" />
              <Skeleton variant="h" />
            </div>
          }
          vazio={{
            se: (d) => d.mapas.length === 0,
            mostrar: <p className="small muted">Nenhuma cena ainda. Crie a primeira.</p>,
          }}
        >
          {(d) => (
            <ul className="mesa-mapas">
              {semRecolhidas(cenasEmArvore(d.mapas), recolhidas).map(({ cena: mapa, nivel }) => (
                <MapaNaLista
                  key={mapa.id}
                  mapa={mapa}
                  nivel={nivel}
                  subcenas={subcenasDe(d.mapas, mapa.id).length}
                  recolhida={recolhidas.has(mapa.id)}
                  naMesa={mapaNaMesa?.id === mapa.id}
                  dividido={dividido}
                  jogadores={dividido ? (jogadoresPorCena?.get(mapa.id) ?? []) : []}
                  aoAlternar={() => {
                    alternar(mapa.id);
                  }}
                  aoUsar={() => usar(mapa)}
                  aoNovaSubcena={() => {
                    setJanela({ tipo: 'nova', paiId: mapa.id });
                  }}
                  aoEditar={() => {
                    setJanela({ tipo: 'editar', cena: mapa });
                  }}
                  aoApagar={() => apagar(mapa)}
                />
              ))}
            </ul>
          )}
        </Async>
      </section>
    </div>
  );
}
