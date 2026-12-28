// Relógios de segmentos (2 a 12), com os passos de cada um, e lista de segredos do Escudo (#93).
import { useState } from 'react';
import type {
  CaminhosDosSegredos,
  PassoDoRelogio,
  PistasDosPassos,
  RelogioDoEscudo,
  SegredoDoEscudo,
} from '@membrana/shared';
import {
  Button,
  Field,
  Icon,
  Input,
  Modal,
  Select,
  Tag,
  Textarea,
  useConfirmacao,
} from '../../ui/index.ts';
import { CaminhosDoSegredo, type OpcoesDeCaminho } from './CaminhosDoSegredo.tsx';
import {
  AvisoDoPasso,
  EditorDosPassos,
  PassosNoCard,
  type AtalhosDoPasso,
} from './PassosDoRelogio.tsx';
import {
  chegouNoPasso,
  gruposDePistas,
  passosParaGuardar,
  passosQueSaem,
  rascunhoDosPassos,
  type GrupoDePistas,
} from './passos.ts';

const SEGMENTOS_DISPONIVEIS = [2, 3, 4, 5, 6, 8, 10, 12] as const;

function opcoesDeSegmentos(atual?: number): number[] {
  if (atual === undefined || SEGMENTOS_DISPONIVEIS.some((n) => n === atual)) {
    return [...SEGMENTOS_DISPONIVEIS];
  }
  return [...SEGMENTOS_DISPONIVEIS, atual].sort((a, b) => a - b);
}

function arcoSegmento(indice: number, total: number, raio: number, centro: number): string {
  const passo = (Math.PI * 2) / total;
  const inicio = -Math.PI / 2 + indice * passo;
  const fim = inicio + passo;
  const x1 = centro + raio * Math.cos(inicio);
  const y1 = centro + raio * Math.sin(inicio);
  const x2 = centro + raio * Math.cos(fim);
  const y2 = centro + raio * Math.sin(fim);
  const grande = passo > Math.PI ? 1 : 0;
  return `M ${String(centro)} ${String(centro)} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${String(raio)} ${String(raio)} 0 ${String(grande)} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
}

export function MostradorDoRelogio({
  segmentos,
  preenchidos,
  titulo,
}: {
  segmentos: number;
  preenchidos: number;
  titulo: string;
}) {
  const tamanho = 44;
  const centro = tamanho / 2;
  const raio = 19;

  return (
    <svg
      width={tamanho}
      height={tamanho}
      viewBox={`0 0 ${String(tamanho)} ${String(tamanho)}`}
      className="escudo-relogio-svg"
      role="img"
      aria-label={`${titulo}: ${String(preenchidos)} de ${String(segmentos)}`}
    >
      {Array.from({ length: segmentos }, (_, i) => (
        <path
          key={i}
          d={arcoSegmento(i, segmentos, raio, centro)}
          className={i < preenchidos ? 'escudo-relogio-fatia on' : 'escudo-relogio-fatia'}
        />
      ))}
      <circle cx={centro} cy={centro} r={raio} className="escudo-relogio-aro" />
    </svg>
  );
}

export function PainelRelogiosESegredos({
  relogios,
  segredos,
  aoMudarRelogios,
  aoMudarSegredos,
  caminhos = {},
  carregarOpcoesDeCaminho,
  pistasDosPassos = {},
  atalhosDoPasso,
}: {
  relogios: readonly RelogioDoEscudo[];
  segredos: readonly SegredoDoEscudo[];
  aoMudarRelogios: (proximos: RelogioDoEscudo[]) => void;
  aoMudarSegredos: (proximos: SegredoDoEscudo[]) => void;
  /** Os caminhos de cada segredo, como o servidor os resolveu. */
  caminhos?: CaminhosDosSegredos;
  /** As opções da janela "Ligar caminho". Sem ela, os segredos não mostram os caminhos. */
  carregarOpcoesDeCaminho?: () => Promise<OpcoesDeCaminho>;
  /** As pistas dos passos, como o servidor as resolveu (onde estão, se alguém já tem). */
  pistasDosPassos?: PistasDosPassos;
  /** Os atalhos do aviso do passo. Sem eles, o relógio não avisa ao chegar num passo com pista. */
  atalhosDoPasso?: AtalhosDoPasso;
}) {
  const [modalRelogio, setModalRelogio] = useState(false);
  const [tituloRelogio, setTituloRelogio] = useState('');
  const [segmentosRelogio, setSegmentosRelogio] = useState('6');
  /** O relógio em edição no modal, com o rascunho dos campos. */
  const [edicaoRelogio, setEdicaoRelogio] = useState<{
    id: string;
    titulo: string;
    segmentos: string;
    passos: PassoDoRelogio[];
  } | null>(null);
  /** As pistas que um passo pode deixar (de todas as cenas e do caso); nulo enquanto lê. */
  const [pistasParaPassos, setPistasParaPassos] = useState<{
    grupos: GrupoDePistas[] | null;
    aviso?: string | undefined;
  }>({ grupos: null });
  /** O aviso do passo com pista a que o relógio chegou (ou que o mestre reabriu pela lista). */
  const [aviso, setAviso] = useState<{ relogioId: string; indice: number } | null>(null);

  const [modalSegredo, setModalSegredo] = useState(false);
  const [tituloSegredo, setTituloSegredo] = useState('');
  const [textoSegredo, setTextoSegredo] = useState('');
  /** O segredo em edição no modal, com o rascunho dos campos. */
  const [edicao, setEdicao] = useState<{
    id: string;
    titulo: string;
    texto: string;
    revelado: string;
  } | null>(null);
  const { confirmar, janela } = useConfirmacao();

  function criarRelogio() {
    const titulo = tituloRelogio.trim() || `Relógio ${String(relogios.length + 1)}`;
    const segmentos = Math.min(12, Math.max(2, Number(segmentosRelogio) || 6));
    aoMudarRelogios([
      ...relogios,
      {
        id: `rel_${Date.now().toString(36)}`,
        titulo,
        segmentos,
        preenchidos: 0,
      },
    ]);
    setTituloRelogio('');
    setSegmentosRelogio('6');
    setModalRelogio(false);
  }

  function ajustarRelogio(id: string, delta: number) {
    const rel = relogios.find((r) => r.id === id);
    if (rel && atalhosDoPasso) {
      const depois = Math.min(rel.segmentos, Math.max(0, rel.preenchidos + delta));
      const indice = chegouNoPasso(rel.passos, rel.preenchidos, depois);
      if (indice !== null) setAviso({ relogioId: id, indice });
    }
    aoMudarRelogios(
      relogios.map((r) => {
        if (r.id !== id) return r;
        const preenchidos = Math.min(r.segmentos, Math.max(0, r.preenchidos + delta));
        return { ...r, preenchidos };
      }),
    );
  }

  function salvarRelogio() {
    if (!edicaoRelogio) return;
    const titulo = edicaoRelogio.titulo.trim();
    if (!titulo) return;
    const segmentos = Math.min(12, Math.max(2, Number(edicaoRelogio.segmentos) || 6));
    const passos = passosParaGuardar(edicaoRelogio.passos, segmentos);
    aoMudarRelogios(
      relogios.map((r) => {
        if (r.id !== edicaoRelogio.id) return r;
        return {
          id: r.id,
          titulo,
          segmentos,
          preenchidos: Math.min(r.preenchidos, segmentos),
          ...(passos && { passos }),
        };
      }),
    );
    setEdicaoRelogio(null);
  }

  function abrirEdicaoDoRelogio(rel: RelogioDoEscudo) {
    setEdicaoRelogio({
      id: rel.id,
      titulo: rel.titulo,
      segmentos: String(rel.segmentos),
      passos: rascunhoDosPassos(rel.passos, rel.segmentos),
    });
    if (!carregarOpcoesDeCaminho) {
      setPistasParaPassos({ grupos: [] });
      return;
    }
    setPistasParaPassos({ grupos: null });
    void carregarOpcoesDeCaminho().then(
      (opcoes) => {
        setPistasParaPassos({ grupos: gruposDePistas(opcoes.grupos), aviso: opcoes.aviso });
      },
      () => {
        setPistasParaPassos({ grupos: [], aviso: 'Não deu para ler as pistas do caso.' });
      },
    );
  }

  function criarSegredo() {
    const titulo = tituloSegredo.trim() || `Segredo ${String(segredos.length + 1)}`;
    aoMudarSegredos([
      ...segredos,
      {
        id: `seg_${Date.now().toString(36)}`,
        titulo,
        texto: textoSegredo.trim(),
        reveladoNaSessao: null,
      },
    ]);
    setTituloSegredo('');
    setTextoSegredo('');
    setModalSegredo(false);
  }

  function salvarSegredo() {
    if (!edicao) return;
    const titulo = edicao.titulo.trim();
    if (!titulo) return;
    const revelado = edicao.revelado.trim();
    aoMudarSegredos(
      segredos.map((s) =>
        s.id === edicao.id
          ? { ...s, titulo, texto: edicao.texto.trim(), reveladoNaSessao: revelado || null }
          : s,
      ),
    );
    setEdicao(null);
  }

  const relogioEmEdicao = edicaoRelogio
    ? relogios.find((r) => r.id === edicaoRelogio.id)
    : undefined;

  return (
    <div className="col" style={{ gap: 16 }}>
      {janela}
      <div className="col" style={{ gap: 10 }}>
        <div className="row between" style={{ gap: 8 }}>
          <span className="lab">Relógios ({relogios.length})</span>
          <Button
            size="sm"
            variant="primary"
            icon={<Icon name="plus" size="sm" />}
            onClick={() => {
              setModalRelogio(true);
            }}
          >
            Adicionar relógio
          </Button>
        </div>

        {relogios.length === 0 ? (
          <p className="small muted">Nenhum relógio ativo.</p>
        ) : (
          <div className="col" style={{ gap: 8 }}>
            {relogios.map((rel) => (
              <div
                key={rel.id}
                className="mesa-bloco card"
                style={{ padding: '10px 12px' }}
                data-busca={`relogio:${rel.id}`}
              >
                <div className="row between" style={{ gap: 10 }}>
                  <div className="row" style={{ gap: 10, minWidth: 0 }}>
                    <MostradorDoRelogio
                      segmentos={rel.segmentos}
                      preenchidos={rel.preenchidos}
                      titulo={rel.titulo}
                    />
                    <div className="col" style={{ gap: 2, minWidth: 0 }}>
                      <b className="small">{rel.titulo}</b>
                      <span className="small muted">
                        {rel.preenchidos}/{rel.segmentos} segmentos
                      </span>
                    </div>
                  </div>
                  <div className="row" style={{ gap: 4 }}>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Recuar ${rel.titulo}`}
                      disabled={rel.preenchidos <= 0}
                      onClick={() => {
                        ajustarRelogio(rel.id, -1);
                      }}
                    >
                      −
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Avançar ${rel.titulo}`}
                      disabled={rel.preenchidos >= rel.segmentos}
                      onClick={() => {
                        ajustarRelogio(rel.id, 1);
                      }}
                    >
                      +
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Editar ${rel.titulo}`}
                      aria-haspopup="dialog"
                      onClick={() => {
                        abrirEdicaoDoRelogio(rel);
                      }}
                    >
                      Editar
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="btn-excluir"
                      icon={<Icon name="trash" size="sm" />}
                      aria-label={`Remover relógio ${rel.titulo}`}
                      onClick={() => {
                        confirmar({
                          titulo: `Remover o relógio ${rel.titulo}?`,
                          mensagem: 'O relógio sai do escudo, com o progresso marcado.',
                          rotulo: 'Remover',
                          aoConfirmar: () => {
                            aoMudarRelogios(relogios.filter((r) => r.id !== rel.id));
                          },
                        });
                      }}
                    />
                  </div>
                </div>
                <PassosNoCard
                  relogio={rel}
                  pistas={pistasDosPassos}
                  aoEntregarDepois={
                    atalhosDoPasso
                      ? (indice) => {
                          setAviso({ relogioId: rel.id, indice });
                        }
                      : undefined
                  }
                />
                {atalhosDoPasso && aviso?.relogioId === rel.id && (
                  <AvisoDoPasso
                    relogio={rel}
                    indice={aviso.indice}
                    pista={pistasDosPassos[rel.passos?.[aviso.indice]?.pista?.pistaId ?? '']}
                    atalhos={atalhosDoPasso}
                    aoFechar={() => {
                      setAviso(null);
                    }}
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="col" style={{ gap: 10 }}>
        <div className="row between" style={{ gap: 8 }}>
          <span className="lab">Segredos ({segredos.length})</span>
          <Button
            size="sm"
            variant="primary"
            icon={<Icon name="plus" size="sm" />}
            onClick={() => {
              setModalSegredo(true);
            }}
          >
            Adicionar segredo
          </Button>
        </div>

        {segredos.length === 0 ? (
          <p className="small muted">Nenhum segredo anotado ainda.</p>
        ) : (
          <div className="col" style={{ gap: 8 }}>
            {segredos.map((seg) => {
              return (
                <div
                  key={seg.id}
                  className="mesa-bloco card"
                  style={{ padding: '10px 12px' }}
                  data-busca={`segredo:${seg.id}`}
                >
                  <div className="row between" style={{ gap: 8 }}>
                    <div className="row wrapx" style={{ gap: 6, minWidth: 0 }}>
                      <b className="small">{seg.titulo}</b>
                      {seg.reveladoNaSessao && (
                        <Tag tone="green">Revelado na sessão {seg.reveladoNaSessao}</Tag>
                      )}
                    </div>
                    <div className="row" style={{ gap: 4 }}>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Editar ${seg.titulo}`}
                        aria-haspopup="dialog"
                        onClick={() => {
                          setEdicao({
                            id: seg.id,
                            titulo: seg.titulo,
                            texto: seg.texto,
                            revelado: seg.reveladoNaSessao ?? '',
                          });
                        }}
                      >
                        Editar
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={<Icon name="trash" size="sm" />}
                        aria-label={`Remover segredo ${seg.titulo}`}
                        onClick={() => {
                          confirmar({
                            titulo: `Remover o segredo ${seg.titulo}?`,
                            mensagem: 'O segredo sai do escudo.',
                            rotulo: 'Remover',
                            aoConfirmar: () => {
                              aoMudarSegredos(segredos.filter((s) => s.id !== seg.id));
                            },
                          });
                        }}
                      />
                    </div>
                  </div>
                  {seg.texto && (
                    <p className="small muted" style={{ marginTop: 4 }}>
                      {seg.texto}
                    </p>
                  )}
                  {carregarOpcoesDeCaminho && (
                    <CaminhosDoSegredo
                      segredo={seg}
                      relogios={relogios}
                      resolvidos={caminhos[seg.id]}
                      carregarOpcoes={carregarOpcoesDeCaminho}
                      aoMudar={(proximos) => {
                        aoMudarSegredos(
                          segredos.map((s) => (s.id === seg.id ? { ...s, caminhos: proximos } : s)),
                        );
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        open={edicaoRelogio !== null}
        title={`Editar relógio · ${relogioEmEdicao?.titulo ?? ''}`}
        onClose={() => {
          setEdicaoRelogio(null);
        }}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setEdicaoRelogio(null);
              }}
            >
              Cancelar
            </Button>
            <Button
              variant="primary"
              disabled={!edicaoRelogio?.titulo.trim()}
              onClick={salvarRelogio}
            >
              Salvar
            </Button>
          </>
        }
      >
        {edicaoRelogio && (
          <form
            className="col"
            style={{ gap: 10 }}
            onSubmit={(e) => {
              e.preventDefault();
              salvarRelogio();
            }}
          >
            <Field label="Título do relógio">
              <Input
                maxLength={120}
                value={edicaoRelogio.titulo}
                onChange={(e) => {
                  setEdicaoRelogio({ ...edicaoRelogio, titulo: e.target.value });
                }}
              />
            </Field>
            <Field label="Segmentos">
              <Select
                value={edicaoRelogio.segmentos}
                onChange={(e) => {
                  const segmentos = e.target.value;
                  setEdicaoRelogio({
                    ...edicaoRelogio,
                    segmentos,
                    passos: rascunhoDosPassos(edicaoRelogio.passos, Number(segmentos)),
                  });
                }}
              >
                {opcoesDeSegmentos(relogioEmEdicao?.segmentos).map((n) => (
                  <option key={n} value={String(n)}>
                    {n} segmentos
                  </option>
                ))}
              </Select>
            </Field>
            {relogioEmEdicao && relogioEmEdicao.preenchidos > Number(edicaoRelogio.segmentos) && (
              <p className="small muted">
                O progresso atual ({relogioEmEdicao.preenchidos}) será ajustado para{' '}
                {edicaoRelogio.segmentos}.
              </p>
            )}
            {(() => {
              const saem = passosQueSaem(edicaoRelogio.passos, Number(edicaoRelogio.segmentos));
              if (saem.length === 0) return null;
              return (
                <p className="small" role="alert">
                  {saem.length === 1
                    ? `O passo ${String(saem[0])} sai do relógio.`
                    : `Os passos ${saem.slice(0, -1).join(', ')} e ${String(saem.at(-1))} saem do relógio.`}
                </p>
              );
            })()}
            <EditorDosPassos
              rascunho={edicaoRelogio.passos}
              segmentos={Number(edicaoRelogio.segmentos)}
              grupos={pistasParaPassos.grupos}
              aviso={pistasParaPassos.aviso}
              aoMudar={(passos) => {
                setEdicaoRelogio({ ...edicaoRelogio, passos });
              }}
            />
          </form>
        )}
      </Modal>

      <Modal
        open={edicao !== null}
        title={`Editar segredo · ${segredos.find((s) => s.id === edicao?.id)?.titulo ?? ''}`}
        onClose={() => {
          setEdicao(null);
        }}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setEdicao(null);
              }}
            >
              Cancelar
            </Button>
            <Button variant="primary" disabled={!edicao?.titulo.trim()} onClick={salvarSegredo}>
              Salvar
            </Button>
          </>
        }
      >
        {edicao && (
          <div className="col" style={{ gap: 10 }}>
            <Field label="Título do segredo">
              <Input
                value={edicao.titulo}
                onChange={(e) => {
                  setEdicao({ ...edicao, titulo: e.target.value });
                }}
              />
            </Field>
            <Field label="Detalhes">
              <Textarea
                rows={3}
                value={edicao.texto}
                onChange={(e) => {
                  setEdicao({ ...edicao, texto: e.target.value });
                }}
              />
            </Field>
            <Field label="Revelado na sessão">
              <Input
                placeholder="Ex.: 3 (deixe vazio se ainda oculto)"
                value={edicao.revelado}
                onChange={(e) => {
                  setEdicao({ ...edicao, revelado: e.target.value });
                }}
              />
            </Field>
          </div>
        )}
      </Modal>

      <Modal
        open={modalRelogio}
        title="Novo relógio"
        onClose={() => {
          setModalRelogio(false);
        }}
      >
        <div className="col" style={{ gap: 10 }}>
          <Field label="Título do relógio">
            <Input
              placeholder="Ex.: A Membrana afina, Chegada da polícia…"
              value={tituloRelogio}
              onChange={(e) => {
                setTituloRelogio(e.target.value);
              }}
            />
          </Field>
          <Field label="Segmentos">
            <Select
              value={segmentosRelogio}
              onChange={(e) => {
                setSegmentosRelogio(e.target.value);
              }}
            >
              {SEGMENTOS_DISPONIVEIS.map((n) => (
                <option key={n} value={String(n)}>
                  {n} segmentos
                </option>
              ))}
            </Select>
          </Field>
          <div className="row">
            <Button size="sm" variant="primary" onClick={criarRelogio}>
              Criar relógio
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={modalSegredo}
        title="Novo segredo"
        onClose={() => {
          setModalSegredo(false);
        }}
      >
        <div className="col" style={{ gap: 10 }}>
          <Field label="Título do segredo">
            <Input
              placeholder="Ex.: O radialista já morreu há 20 anos"
              value={tituloSegredo}
              onChange={(e) => {
                setTituloSegredo(e.target.value);
              }}
            />
          </Field>
          <Field label="Detalhes para o mestre">
            <Textarea
              rows={3}
              placeholder="Como e quando isso pode vir à tona…"
              value={textoSegredo}
              onChange={(e) => {
                setTextoSegredo(e.target.value);
              }}
            />
          </Field>
          <div className="row">
            <Button size="sm" variant="primary" onClick={criarSegredo}>
              Adicionar segredo
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
