// Aba lateral "Guia" só do mestre na mesa (#95): abertura para ler em voz alta, roteiro da cena
// com checklist, pontos de interesse com status e edição rápida, e nota da sala selecionada.
import { useEffect, useState } from 'react';
import {
  modeloPadraoDoEscudo,
  type ComandoDaMesa,
  type GuiaDaCena,
  type ItemDoInventario,
  type NotasDoEscudo,
  type PistaNaMesa,
  type PoiNaMesa,
  type RespostaDoComando,
  type SalaNaMesa,
} from '@membrana/shared';
import { pedir } from '../../auth/api.ts';
import {
  Button,
  Checkbox,
  Field,
  Icon,
  Input,
  Select,
  Tag,
  Textarea,
  useConfirmacao,
  useToast,
} from '../../ui/index.ts';
import { SeloDoPoi } from '../SeloDoPoi.tsx';

const GUIA_VAZIO: GuiaDaCena = { abertura: '', roteiro: [] };

export interface GuiaDaCenaNaMesaProps {
  campanhaId: string;
  salas: readonly SalaNaMesa[];
  pois: readonly PoiNaMesa[];
  pistas?: readonly PistaNaMesa[];
  inventario?: readonly ItemDoInventario[];
  nomesDePersonagens?: Readonly<Record<string, string>>;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  aoFocarSala?: (salaId: string) => void;
  aoAbrirPoi?: (poiId: string) => void;
  aoAbrirPista?: (pistaId: string) => void;
  aoEditarPista?: (pistaId: string) => void;
}

function statusDoPoi(poi: PoiNaMesa): { rotulo: string; classe: string } {
  const totalInfos = poi.informacoes.length;
  const reveladas = poi.informacoes.filter((info) => Boolean(info.descoberta)).length;
  if (
    poi.estadoDesafio &&
    (poi.estadoDesafio.tipo === 'tranca' ? poi.estadoDesafio.aberta : poi.estadoDesafio.resolvido)
  ) {
    return {
      rotulo: poi.estadoDesafio.tipo === 'tranca' ? 'Aberta' : 'Resolvido',
      classe: 'green',
    };
  }
  if (totalInfos > 0 && reveladas >= totalInfos) {
    return { rotulo: `${String(reveladas)}/${String(totalInfos)} · completo`, classe: 'green' };
  }
  if (reveladas > 0) {
    return { rotulo: `${String(reveladas)}/${String(totalInfos)} reveladas`, classe: 'gold' };
  }
  return {
    rotulo: totalInfos > 0 ? `0/${String(totalInfos)} reveladas` : 'Em aberto',
    classe: '',
  };
}

export function Guia({
  campanhaId,
  salas,
  pois,
  pistas = [],
  inventario = [],
  nomesDePersonagens = {},
  enviar,
  aoFocarSala,
  aoAbrirPoi,
  aoAbrirPista,
  aoEditarPista,
}: GuiaDaCenaNaMesaProps) {
  const avisos = useToast();
  const { confirmar, janela } = useConfirmacao();
  const [notas, setNotas] = useState<NotasDoEscudo | null>(null);
  const [editandoAbertura, setEditandoAbertura] = useState(false);
  const [aberturaDraft, setAberturaDraft] = useState('');
  const [novoPasso, setNovoPasso] = useState('');
  const [salaId, setSalaId] = useState<string>(() => salas[0]?.id ?? '');
  const [editandoSala, setEditandoSala] = useState(false);
  const [notaSalaDraft, setNotaSalaDraft] = useState('');
  const [editandoPoiId, setEditandoPoiId] = useState<string | null>(null);
  const [poiNomeDraft, setPoiNomeDraft] = useState('');
  const [poiDescDraft, setPoiDescDraft] = useState('');
  const [poiContextoDraft, setPoiContextoDraft] = useState('');

  useEffect(() => {
    let ativo = true;
    pedir<{ notas: NotasDoEscudo }>(`/api/campanhas/${encodeURIComponent(campanhaId)}/escudo`)
      .then((res) => {
        if (!ativo) return;
        setNotas(res.notas);
      })
      .catch(() => {
        if (!ativo) return;
        setNotas(modeloPadraoDoEscudo());
      });
    return () => {
      ativo = false;
    };
  }, [campanhaId]);

  const salaSelecionada =
    salas.find((s) => s.id === salaId) ?? (salas.length > 0 ? salas[0] : null);
  const guia: GuiaDaCena = notas?.guia ?? GUIA_VAZIO;
  const poisDaSala = salaSelecionada
    ? pois.filter((p) => p.salaId === salaSelecionada.id || p.salaId === null)
    : pois;

  async function salvarGuia(proximo: GuiaDaCena) {
    const base = notas ?? modeloPadraoDoEscudo();
    const atualizadas: NotasDoEscudo = { ...base, guia: proximo };
    setNotas(atualizadas);
    try {
      await pedir<{ notas: NotasDoEscudo }>(
        `/api/campanhas/${encodeURIComponent(campanhaId)}/escudo/notas`,
        {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(atualizadas),
        },
      );
    } catch {
      avisos.show({
        type: 'err',
        title: 'Não deu para salvar o guia',
        text: 'Tente novamente em instantes.',
      });
    }
  }

  async function narrarAbertura() {
    const texto = guia.abertura.trim();
    if (!texto) return;
    const r = await enviar({ type: 'chat.send', texto, narracao: true });
    if (!r.ok) {
      avisos.show({ type: 'err', title: 'Não deu para narrar', text: r.motivo });
      return;
    }
    avisos.show({ type: 'ok', title: 'Abertura narrada no chat' });
  }

  function adicionarPasso() {
    const texto = novoPasso.trim();
    if (!texto) return;
    const proximo: GuiaDaCena = {
      ...guia,
      roteiro: [...guia.roteiro, { id: `rot_${Date.now().toString(36)}`, texto, feito: false }],
    };
    setNovoPasso('');
    void salvarGuia(proximo);
  }

  function alternarPasso(id: string, feito: boolean) {
    void salvarGuia({
      ...guia,
      roteiro: guia.roteiro.map((item) => (item.id === id ? { ...item, feito } : item)),
    });
  }

  function removerPasso(id: string) {
    void salvarGuia({
      ...guia,
      roteiro: guia.roteiro.filter((item) => item.id !== id),
    });
  }

  async function salvarNotaDaSala() {
    if (!salaSelecionada) return;
    const r = await enviar({
      type: 'room.update',
      salaId: salaSelecionada.id,
      notasMestre: notaSalaDraft,
    });
    if (!r.ok) {
      avisos.show({ type: 'err', title: 'Não deu para salvar a sala', text: r.motivo });
      return;
    }
    setEditandoSala(false);
  }

  function iniciarEdicaoPoi(poi: PoiNaMesa) {
    setEditandoPoiId(poi.id);
    setPoiNomeDraft(poi.nome);
    setPoiDescDraft(poi.descricao);
    setPoiContextoDraft(poi.contextoMestre);
  }

  async function salvarPoi() {
    if (!editandoPoiId) return;
    const r = await enviar({
      type: 'poi.update',
      poiId: editandoPoiId,
      nome: poiNomeDraft.trim() || 'Ponto de interesse',
      descricao: poiDescDraft,
      contextoMestre: poiContextoDraft,
    });
    if (!r.ok) {
      avisos.show({ type: 'err', title: 'Não deu para atualizar o ponto', text: r.motivo });
      return;
    }
    setEditandoPoiId(null);
  }

  const passosFeitos = guia.roteiro.filter((r) => r.feito).length;

  return (
    <div className="col mesa-guia" style={{ gap: 12, padding: '8px 12px 16px' }}>
      {janela}
      {/* 1. Abertura para ler em voz alta */}
      <section className="col" aria-label="Abertura da cena" style={{ gap: 6 }}>
        <div className="row between" style={{ alignItems: 'center' }}>
          <span className="lab">Abertura (ler em voz alta)</span>
          <div className="row" style={{ gap: 4 }}>
            {!editandoAbertura && guia.abertura.trim() && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void narrarAbertura()}
                title="Enviar abertura como narração no chat"
              >
                Narrar
              </Button>
            )}
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                if (editandoAbertura) {
                  setEditandoAbertura(false);
                } else {
                  setAberturaDraft(guia.abertura);
                  setEditandoAbertura(true);
                }
              }}
            >
              {editandoAbertura ? 'Cancelar' : 'Editar'}
            </Button>
          </div>
        </div>

        {editandoAbertura ? (
          <div className="col" style={{ gap: 6 }}>
            <Textarea
              aria-label="Texto de abertura da cena"
              rows={3}
              placeholder="Descreva a cena para ler em voz alta ao grupo…"
              value={aberturaDraft}
              onChange={(e) => {
                setAberturaDraft(e.target.value);
              }}
            />
            <div className="row end">
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  void salvarGuia({ ...guia, abertura: aberturaDraft });
                  setEditandoAbertura(false);
                }}
              >
                Salvar abertura
              </Button>
            </div>
          </div>
        ) : guia.abertura.trim() ? (
          <blockquote
            className="small"
            style={{
              margin: 0,
              padding: '8px 10px',
              borderLeft: '2px solid var(--gold)',
              background: 'var(--panel-2)',
              borderRadius: '0 6px 6px 0',
              whiteSpace: 'pre-wrap',
            }}
          >
            {guia.abertura}
          </blockquote>
        ) : (
          <p className="small muted">
            Sem abertura escrita ainda. Clique em Editar para preparar o texto da cena.
          </p>
        )}
      </section>

      <hr className="hr" />

      {/* 2. Roteiro da cena com checklist */}
      <section className="col" aria-label="Roteiro da cena" style={{ gap: 6 }}>
        <div className="row between" style={{ alignItems: 'center' }}>
          <span className="lab">Roteiro da cena</span>
          {guia.roteiro.length > 0 && (
            <span className="small muted tabular">
              {passosFeitos}/{guia.roteiro.length}
            </span>
          )}
        </div>

        {guia.roteiro.length === 0 ? (
          <p className="small muted">Adicione etapas da cena para acompanhar o que já aconteceu.</p>
        ) : (
          <div className="col" style={{ gap: 4 }}>
            {guia.roteiro.map((item) => (
              <div key={item.id} className="row between" style={{ gap: 6, alignItems: 'center' }}>
                <Checkbox
                  checked={item.feito}
                  onChange={(e) => {
                    alternarPasso(item.id, e.target.checked);
                  }}
                  label={
                    <span
                      className="small"
                      style={
                        item.feito
                          ? { textDecoration: 'line-through', color: 'var(--muted)' }
                          : undefined
                      }
                    >
                      {item.texto}
                    </span>
                  }
                />
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Icon name="close" size="sm" />}
                  aria-label={`Remover etapa ${item.texto}`}
                  onClick={() => {
                    confirmar({
                      titulo: 'Remover a etapa?',
                      mensagem: `“${item.texto}” sai do roteiro.`,
                      rotulo: 'Remover',
                      aoConfirmar: () => {
                        removerPasso(item.id);
                      },
                    });
                  }}
                />
              </div>
            ))}
          </div>
        )}

        <form
          className="row"
          style={{ gap: 6 }}
          onSubmit={(e) => {
            e.preventDefault();
            adicionarPasso();
          }}
        >
          <Input
            aria-label="Nova etapa do roteiro"
            placeholder="Nova etapa da cena…"
            value={novoPasso}
            onChange={(e) => {
              setNovoPasso(e.target.value);
            }}
          />
          <Button size="sm" variant="secondary" type="submit" disabled={!novoPasso.trim()}>
            Adicionar
          </Button>
        </form>
      </section>

      <hr className="hr" />

      {/* 3. Nota da sala selecionada */}
      <section className="col" aria-label="Nota da sala selecionada" style={{ gap: 6 }}>
        <div className="row between" style={{ alignItems: 'center', gap: 6 }}>
          <span className="lab">Sala selecionada</span>
          {salaSelecionada && (
            <div className="row" style={{ gap: 4 }}>
              {aoFocarSala && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    aoFocarSala(salaSelecionada.id);
                  }}
                >
                  Focar
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  if (editandoSala) {
                    setEditandoSala(false);
                  } else {
                    setNotaSalaDraft(salaSelecionada.notasMestre);
                    setEditandoSala(true);
                  }
                }}
              >
                {editandoSala ? 'Cancelar' : 'Editar nota'}
              </Button>
            </div>
          )}
        </div>

        {salas.length === 0 ? (
          <p className="small muted">Nenhuma sala marcada no mapa ativo.</p>
        ) : (
          <>
            <Select
              aria-label="Selecionar sala no guia"
              value={salaSelecionada?.id ?? ''}
              onChange={(e) => {
                setSalaId(e.target.value);
                setEditandoSala(false);
              }}
            >
              {salas.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome}
                </option>
              ))}
            </Select>

            {salaSelecionada &&
              (editandoSala ? (
                <div className="col" style={{ gap: 6 }}>
                  <Textarea
                    aria-label="Nota do mestre da sala"
                    rows={3}
                    value={notaSalaDraft}
                    onChange={(e) => {
                      setNotaSalaDraft(e.target.value);
                    }}
                  />
                  <div className="row end">
                    <Button size="sm" variant="primary" onClick={() => void salvarNotaDaSala()}>
                      Salvar nota
                    </Button>
                  </div>
                </div>
              ) : salaSelecionada.notasMestre.trim() ? (
                <p className="small muted" style={{ whiteSpace: 'pre-wrap' }}>
                  {salaSelecionada.notasMestre}
                </p>
              ) : (
                <p className="small muted">Sem notas do mestre para {salaSelecionada.nome}.</p>
              ))}
          </>
        )}
      </section>

      <hr className="hr" />

      {/* 4. Pontos de interesse com status e edição rápida */}
      <section className="col" aria-label="Pontos de interesse da cena" style={{ gap: 6 }}>
        <div className="row between" style={{ alignItems: 'center' }}>
          <span className="lab">Pontos de interesse</span>
          <span className="small muted tabular">{poisDaSala.length}</span>
        </div>

        {poisDaSala.length === 0 ? (
          <p className="small muted">Nenhum ponto de interesse nesta sala.</p>
        ) : (
          <div className="col" style={{ gap: 6 }}>
            {poisDaSala.map((poi) => {
              const st = statusDoPoi(poi);
              const editando = editandoPoiId === poi.id;
              return (
                <div
                  key={poi.id}
                  className="col"
                  style={{
                    gap: 6,
                    padding: '8px 10px',
                    borderRadius: 6,
                    border: '1px solid var(--line-2)',
                    background: 'var(--panel-2)',
                  }}
                >
                  <div className="row between" style={{ gap: 6, alignItems: 'center' }}>
                    <div className="row" style={{ gap: 6, minWidth: 0, alignItems: 'center' }}>
                      <SeloDoPoi
                        numero={poi.numero}
                        descoberto={
                          poi.informacoes.length > 0 && poi.informacoes.every((i) => i.descoberta)
                        }
                        oculto={Boolean(poi.oculto)}
                      />
                      <b className="small">{poi.nome}</b>
                      <span className={`tag ${st.classe}`.trim()}>{st.rotulo}</span>
                    </div>
                    <div className="row" style={{ gap: 4 }}>
                      {aoAbrirPoi && !editando && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            aoAbrirPoi(poi.id);
                          }}
                        >
                          Abrir
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          if (editando) {
                            setEditandoPoiId(null);
                          } else {
                            iniciarEdicaoPoi(poi);
                          }
                        }}
                      >
                        {editando ? 'Cancelar' : 'Editar'}
                      </Button>
                    </div>
                  </div>

                  {editando ? (
                    <div className="col" style={{ gap: 6 }}>
                      <Field label="Nome">
                        <Input
                          value={poiNomeDraft}
                          onChange={(e) => {
                            setPoiNomeDraft(e.target.value);
                          }}
                        />
                      </Field>
                      <Field label="Descrição visível">
                        <Textarea
                          rows={2}
                          value={poiDescDraft}
                          onChange={(e) => {
                            setPoiDescDraft(e.target.value);
                          }}
                        />
                      </Field>
                      <Field label="Contexto do mestre">
                        <Textarea
                          rows={2}
                          value={poiContextoDraft}
                          onChange={(e) => {
                            setPoiContextoDraft(e.target.value);
                          }}
                        />
                      </Field>
                      <div className="row end">
                        <Button size="sm" variant="primary" onClick={() => void salvarPoi()}>
                          Salvar ponto
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {poi.descricao && <p className="small muted">{poi.descricao}</p>}
                      {poi.contextoMestre && (
                        <p className="small gold" style={{ margin: 0 }}>
                          Mestre: {poi.contextoMestre}
                        </p>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <hr className="hr" />

      {/* 5. Pistas da cena (visibilidade e posse) */}
      <section className="col" aria-label="Pistas da cena" style={{ gap: 6 }}>
        <div className="row between" style={{ alignItems: 'center' }}>
          <span className="lab">Pistas</span>
          <span className="small muted tabular">{pistas.length}</span>
        </div>

        {pistas.length === 0 ? (
          <p className="small muted">Nenhuma pista cadastrada neste mapa.</p>
        ) : (
          <div className="col" style={{ gap: 6 }}>
            {pistas.map((pista) => {
              const portadores = inventario
                .filter((item) => item.pistaId === pista.id)
                .map(
                  (item) =>
                    `${nomesDePersonagens[item.personagemId] ?? item.personagemId}${item.apresentada ? ' (apresentada)' : ''}`,
                );
              return (
                <div
                  key={pista.id}
                  className="col"
                  style={{
                    gap: 4,
                    padding: '8px 10px',
                    borderRadius: 6,
                    border: '1px solid var(--line-2)',
                    background: 'var(--panel-2)',
                  }}
                >
                  <div className="row between" style={{ gap: 6, alignItems: 'center' }}>
                    <div className="row" style={{ gap: 6, minWidth: 0, alignItems: 'center' }}>
                      <b className="small">{pista.titulo}</b>
                      <Tag {...(pista.visivel && { tone: 'gold' as const })}>
                        {pista.visivel ? 'Visível' : 'Oculta'}
                      </Tag>
                    </div>
                    {(aoAbrirPista || aoEditarPista) && (
                      <div className="row" style={{ gap: 4 }}>
                        {aoAbrirPista && (
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Abrir pista ${pista.titulo}`}
                            onClick={() => {
                              aoAbrirPista(pista.id);
                            }}
                          >
                            Abrir
                          </Button>
                        )}
                        {aoEditarPista && (
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label={`Editar pista ${pista.titulo}`}
                            onClick={() => {
                              aoEditarPista(pista.id);
                            }}
                          >
                            Editar
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                  <span className="small muted">
                    {portadores.length > 0 ? `Com: ${portadores.join(', ')}` : 'Com ninguém ainda'}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
