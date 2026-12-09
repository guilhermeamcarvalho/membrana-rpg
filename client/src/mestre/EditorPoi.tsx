// Editor único de pontos de interesse (#83): o mesmo componente roda na aba Guia da mesa e na
// página Escudo do mestre, ligado à tabela única `pois`. Editar aqui reflete na hora para todos.
import { useState } from 'react';
import {
  descobertasPorPericia,
  ehDesafioTranca,
  ehEstadoDaTranca,
  FACES_DA_TRANCA,
  OBSTACULOS_OP2,
  PERICIAS_OP2,
  type ComandoDaMesa,
  type ConfigDaTranca,
  type FacesDaTranca,
  type InformacaoDoPoi,
  type MapaNaMesa,
  type PericiaDoPoi,
  type PoiNaMesa,
  type RespostaDoComando,
  type SalaNaMesa,
} from '@membrana/shared';
import type { Ponto } from '../mesa/camera.ts';
import {
  Button,
  Checkbox,
  Field,
  Icon,
  Input,
  Modal,
  soltarFoco,
  Select,
  Tag,
  Textarea,
  useConfirmacao,
  useToast,
} from '../ui/index.ts';
import { SeloDoPoi } from '../mesa/SeloDoPoi.tsx';
import { MiniMapaSeletor } from './MiniMapaSeletor.tsx';
import { PreviaDoPoi } from './PreviaDoPoi.tsx';
import '../pages/Escudo/escudo.css';

const rotuloPericia = (id: string) => PERICIAS_OP2.find((p) => p.id === id)?.nome ?? id;

const configDoObstaculo = (o: (typeof OBSTACULOS_OP2)[number]): ConfigDaTranca => ({
  dados: { quantidade: o.quantidade, faces: o.faces },
  tentativasMaximas: o.tentativasMaximas,
  arrombar: { dt: o.arrombarDt, pa: o.pa },
});

function indiceDoObstaculo(c: ConfigDaTranca): string {
  const idx = OBSTACULOS_OP2.findIndex(
    (o) =>
      o.quantidade === c.dados.quantidade &&
      o.faces === c.dados.faces &&
      o.tentativasMaximas === c.tentativasMaximas &&
      o.arrombarDt === c.arrombar.dt &&
      o.pa === c.arrombar.pa,
  );
  return idx >= 0 ? String(idx) : 'personalizada';
}

function inteiroNoLimite(texto: string, min: number, max: number, atual: number): number {
  const n = Number.parseInt(texto, 10);
  if (!Number.isFinite(n)) return atual;
  return Math.min(max, Math.max(min, n));
}

function CamposDaTranca({
  config,
  aoSalvar,
}: {
  config: ConfigDaTranca;
  aoSalvar: (nova: ConfigDaTranca) => void;
}) {
  const [quantidade, setQuantidade] = useState(String(config.dados.quantidade));
  const [tentativas, setTentativas] = useState(String(config.tentativasMaximas));
  const [dt, setDt] = useState(String(config.arrombar.dt));
  const [pa, setPa] = useState(String(config.arrombar.pa));

  function confirmar() {
    const q = inteiroNoLimite(quantidade, 1, 6, config.dados.quantidade);
    const t = inteiroNoLimite(tentativas, 1, 30, config.tentativasMaximas);
    const d = inteiroNoLimite(dt, 1, 30, config.arrombar.dt);
    const p = inteiroNoLimite(pa, 1, 100, config.arrombar.pa);
    setQuantidade(String(q));
    setTentativas(String(t));
    setDt(String(d));
    setPa(String(p));
    if (
      q === config.dados.quantidade &&
      t === config.tentativasMaximas &&
      d === config.arrombar.dt &&
      p === config.arrombar.pa
    ) {
      return;
    }
    aoSalvar({
      dados: { quantidade: q, faces: config.dados.faces },
      tentativasMaximas: t,
      arrombar: { dt: d, pa: p },
    });
  }

  return (
    <div className="escudo-tranca-grade">
      <Field label="Quantidade">
        <Input
          type="number"
          min={1}
          max={6}
          value={quantidade}
          onChange={(e) => {
            setQuantidade(e.target.value);
          }}
          onBlur={confirmar}
        />
      </Field>
      <Field label="Dado">
        <Select
          aria-label="Dado da senha"
          value={String(config.dados.faces)}
          onChange={(e) => {
            const faces = Number(e.target.value) as FacesDaTranca;
            if (!FACES_DA_TRANCA.includes(faces)) return;
            aoSalvar({ ...config, dados: { ...config.dados, faces } });
          }}
        >
          {FACES_DA_TRANCA.map((f) => (
            <option key={f} value={String(f)}>
              d{f}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Tentativas">
        <Input
          type="number"
          min={1}
          max={30}
          value={tentativas}
          onChange={(e) => {
            setTentativas(e.target.value);
          }}
          onBlur={confirmar}
        />
      </Field>
      <Field label="DT arrombar">
        <Input
          type="number"
          min={1}
          max={30}
          value={dt}
          onChange={(e) => {
            setDt(e.target.value);
          }}
          onBlur={confirmar}
        />
      </Field>
      <Field label="PA arrombar">
        <Input
          type="number"
          min={1}
          max={100}
          value={pa}
          onChange={(e) => {
            setPa(e.target.value);
          }}
          onBlur={confirmar}
        />
      </Field>
    </div>
  );
}

function EdicaoDoPoi({
  poi,
  salas,
  mapas = [],
  atualizar,
  aoExecutar,
  mostrarPrevia,
  aoAlternarPrevia,
}: {
  poi: PoiNaMesa;
  salas: readonly SalaNaMesa[];
  mapas?: readonly { id: string; nome: string }[];
  /** Fica no cartão: a edição remonta a cada salvamento e perderia a escolha. */
  mostrarPrevia: boolean;
  aoAlternarPrevia: () => void;
  atualizar: (
    campos: Omit<Extract<ComandoDaMesa, { type: 'poi.update' }>, 'type' | 'poiId'>,
  ) => Promise<void>;
  aoExecutar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}) {
  const [nome, setNome] = useState(poi.nome);
  const [salaId, setSalaId] = useState(poi.salaId ?? '');
  const [destinoMapaId, setDestinoMapaId] = useState(poi.destinoMapaId ?? '');
  const [descricao, setDescricao] = useState(poi.descricao);
  const [contextoMestre, setContextoMestre] = useState(poi.contextoMestre);
  const [periciaDaInfo, setPericiaDaInfo] = useState<string>(
    poi.pericias[0]?.periciaId ?? 'percepcao',
  );
  const [novoNivel, setNovoNivel] = useState('6');
  const [novoTextoInfo, setNovoTextoInfo] = useState('');
  const [modeloNovo, setModeloNovo] = useState('1');
  const [enviandoTranca, setEnviandoTranca] = useState(false);
  const { confirmar, janela } = useConfirmacao();

  const tranca = ehDesafioTranca(poi.desafio) ? poi.desafio.tranca : null;
  const estadoTranca = ehEstadoDaTranca(poi.estadoDesafio) ? poi.estadoDesafio : null;

  async function comandoTranca(acao: 'sortear' | 'abrirChave' | 'reiniciar') {
    if (enviandoTranca) return;
    setEnviandoTranca(true);
    try {
      await aoExecutar({ type: 'poi.lock', poiId: poi.id, acao });
    } finally {
      setEnviandoTranca(false);
    }
  }

  function salvarTexto() {
    const limpo = nome.trim();
    if (!limpo) return;
    const salaEscolhida = salaId || null;
    if (
      limpo === poi.nome &&
      salaEscolhida === poi.salaId &&
      descricao === poi.descricao &&
      contextoMestre === poi.contextoMestre
    ) {
      return;
    }
    void atualizar({
      nome: limpo,
      salaId: salaEscolhida,
      descricao,
      contextoMestre,
    });
  }

  /** Oferece a perícia sem informação nenhuma: a pista falsa, que só gasta o tempo do grupo. */
  function adicionarPericiaSemInfo() {
    if (poi.pericias.some((p) => p.periciaId === periciaDaInfo)) return;
    const pericias: PericiaDoPoi[] = [...poi.pericias, { periciaId: periciaDaInfo }];
    void atualizar({ pericias });
  }

  function adicionarInfo() {
    const texto = novoTextoInfo.trim();
    const nivel = Number.parseInt(novoNivel, 10);
    if (!texto || !Number.isFinite(nivel) || nivel < 1 || nivel > 30) return;
    const informacoes: InformacaoDoPoi[] = [
      ...poi.informacoes,
      {
        id: `inf_${String(Date.now())}`,
        periciaId: periciaDaInfo,
        nivel,
        texto,
        descoberta: false,
      },
    ];
    setNovoTextoInfo('');
    void atualizar({ informacoes });
  }

  // As informações de cada perícia, da menor DT para a maior.
  const infosPorPericia = poi.pericias.map((p) => ({
    periciaId: p.periciaId,
    infos: poi.informacoes
      .filter((i) => i.periciaId === p.periciaId)
      .sort((a, b) => a.nivel - b.nivel),
  }));

  function alternarDescoberta(infoId: string) {
    const informacoes = poi.informacoes.map((info) =>
      info.id === infoId ? { ...info, descoberta: !info.descoberta } : info,
    );
    void atualizar({ informacoes });
  }

  return (
    <div className="col" style={{ gap: 10 }}>
      {janela}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <Button
          size="sm"
          variant="secondary"
          icon={<Icon name="book" size="sm" />}
          aria-pressed={mostrarPrevia}
          onClick={aoAlternarPrevia}
        >
          {mostrarPrevia ? 'Esconder prévia' : 'Prévia do livro'}
        </Button>
      </div>
      {mostrarPrevia && (
        <PreviaDoPoi
          dados={{
            numero: poi.numero,
            nome,
            sala: salas.find((s) => s.id === salaId)?.nome ?? null,
            descricao,
            contextoMestre,
            pericias: poi.pericias,
            informacoes: poi.informacoes,
            desafio: poi.desafio,
          }}
        />
      )}
      <Field label="Nome do ponto">
        <Input
          value={nome}
          onChange={(e) => {
            setNome(e.target.value);
          }}
          onBlur={salvarTexto}
        />
      </Field>
      <Field label="Sala">
        <Select
          value={salaId}
          onChange={(e) => {
            const v = e.target.value;
            setSalaId(v);
            void atualizar({ salaId: v || null });
          }}
        >
          <option value="">Sem sala definida</option>
          {salas.map((s) => (
            <option key={s.id} value={s.id}>
              {s.nome}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Descrição para cena">
        <Textarea
          rows={2}
          value={descricao}
          onChange={(e) => {
            setDescricao(e.target.value);
          }}
          onBlur={salvarTexto}
        />
      </Field>
      <Field label="Contexto do mestre (secreto)">
        <Textarea
          placeholder="Só você vê este campo; nunca vai para os jogadores…"
          rows={2}
          value={contextoMestre}
          onChange={(e) => {
            setContextoMestre(e.target.value);
          }}
          onBlur={salvarTexto}
        />
      </Field>
      {mapas.length > 0 && (
        <Field label="Atalho para outro mapa (secreto)">
          <Select
            aria-label="Atalho para outro mapa"
            value={destinoMapaId}
            onChange={(e) => {
              const v = e.target.value;
              setDestinoMapaId(v);
              void atualizar({ destinoMapaId: v || null });
            }}
          >
            <option value="">Sem atalho de mapa</option>
            {mapas.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </Select>
        </Field>
      )}

      <div className="escudo-poi-bloco" aria-label="Perícias e informações">
        <span className="lab">Perícias e informações ({poi.informacoes.length})</span>
        <span className="small muted">
          O que cada perícia revela neste ponto. Investigar rola o teste de graça; Examinar (perícia
          d6+) custa 1 PD e dá sem rolar as informações com DT até a face do dado do jogador. Marque
          a caixa para revelar ou ocultar na mão. Uma perícia sem informação é pista falsa: o
          jogador pode tentar, mas não acha nada.
        </span>
        {infosPorPericia.length > 0 && (
          <div className="escudo-poi-lista">
            {infosPorPericia.map(({ periciaId, infos }) => (
              <div
                key={periciaId}
                className="escudo-poi-grupo"
                aria-label={`Perícia ${rotuloPericia(periciaId)}`}
              >
                <div className="row between" style={{ gap: 8 }}>
                  <span className="small">
                    <b>{rotuloPericia(periciaId)}</b>{' '}
                    <span className="muted">
                      ·{' '}
                      {infos.length === 0
                        ? 'sem informação (pista falsa)'
                        : `${String(infos.length)} ${infos.length === 1 ? 'informação' : 'informações'}`}
                    </span>
                  </span>
                  {/* Com informação, a perícia fica: tire as informações dela antes. */}
                  {infos.length === 0 && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Icon name="close" size="sm" />}
                      aria-label={`Remover perícia ${rotuloPericia(periciaId)}`}
                      onClick={() => {
                        confirmar({
                          titulo: `Remover a perícia ${rotuloPericia(periciaId)}?`,
                          mensagem: 'A perícia sai deste ponto de interesse.',
                          rotulo: 'Remover',
                          aoConfirmar: () =>
                            atualizar({
                              pericias: poi.pericias.filter((p) => p.periciaId !== periciaId),
                            }),
                        });
                      }}
                    />
                  )}
                </div>
                {infos.map((info) => (
                  <div key={info.id} className="escudo-poi-info row between">
                    <div className="row grow" style={{ gap: 8, minWidth: 0 }}>
                      <Tag {...(info.descoberta && { tone: 'green' as const })}>
                        DT {info.nivel}
                      </Tag>
                      <Checkbox
                        label={
                          <span>
                            {info.texto}{' '}
                            <span className="small muted">
                              ({info.descoberta ? 'revelada' : 'oculta'})
                            </span>
                          </span>
                        }
                        checked={Boolean(info.descoberta)}
                        onChange={() => {
                          alternarDescoberta(info.id);
                        }}
                      />
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Icon name="close" size="sm" />}
                      aria-label="Remover informação"
                      onClick={() => {
                        confirmar({
                          titulo: 'Remover a informação?',
                          mensagem: `“${info.texto}” sai deste ponto de interesse.`,
                          rotulo: 'Remover',
                          aoConfirmar: () =>
                            atualizar({
                              informacoes: poi.informacoes.filter((i) => i.id !== info.id),
                            }),
                        });
                      }}
                    />
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
        <form
          className="escudo-poi-form"
          onSubmit={(e) => {
            e.preventDefault();
            adicionarInfo();
          }}
        >
          <Field label="Perícia" className="escudo-poi-texto">
            <Select
              aria-label="Perícia da informação"
              value={periciaDaInfo}
              onChange={(e) => {
                setPericiaDaInfo(e.target.value);
              }}
            >
              {PERICIAS_OP2.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="DT" className="escudo-poi-dt">
            <Input
              type="number"
              min={1}
              max={30}
              value={novoNivel}
              onChange={(e) => {
                setNovoNivel(e.target.value);
              }}
            />
          </Field>
          <Field label="O que descobrem" className="escudo-poi-texto">
            <Input
              placeholder="Ex.: O gravador tem fita de 1998…"
              value={novoTextoInfo}
              onChange={(e) => {
                setNovoTextoInfo(e.target.value);
              }}
            />
          </Field>
          <div className="row" style={{ gap: 6 }}>
            <Button type="submit" size="sm">
              + Info
            </Button>
            <Button
              size="sm"
              variant="ghost"
              title="Oferece a perícia sem informação: o jogador tenta e não acha nada"
              disabled={poi.pericias.some((p) => p.periciaId === periciaDaInfo)}
              onClick={adicionarPericiaSemInfo}
            >
              + Sem informação
            </Button>
          </div>
        </form>
      </div>

      <div className="escudo-poi-bloco" aria-label="Tranca">
        <span className="lab">Tranca</span>
        {!tranca ? (
          <>
            <span className="small muted">
              Adicione uma tranca para sortear a senha e permitir Destrancar ou Arrombar.
            </span>
            <div className="escudo-poi-form">
              <Field label="Modelo pronto" className="escudo-poi-texto">
                <Select
                  aria-label="Modelo pronto de tranca"
                  value={modeloNovo}
                  onChange={(e) => {
                    setModeloNovo(e.target.value);
                  }}
                >
                  {OBSTACULOS_OP2.map((o, idx) => (
                    <option key={o.nome} value={String(idx)}>
                      {o.nome} · {o.destrancar} · {o.tentativasMaximas} tent. · DT {o.arrombarDt} ·
                      PA {o.pa}
                    </option>
                  ))}
                </Select>
              </Field>
              <Button
                size="sm"
                onClick={() => {
                  const obs = OBSTACULOS_OP2[Number(modeloNovo)] ?? OBSTACULOS_OP2[1];
                  void atualizar({
                    desafio: { tipo: 'tranca', tranca: configDoObstaculo(obs) },
                  });
                }}
              >
                + Adicionar tranca
              </Button>
            </div>
          </>
        ) : (
          <>
            <Field label="Modelo pronto">
              <Select
                aria-label="Modelo pronto da tranca"
                value={indiceDoObstaculo(tranca)}
                onChange={(e) => {
                  const obs = OBSTACULOS_OP2[Number(e.target.value)];
                  if (!obs) return;
                  void atualizar({
                    desafio: { tipo: 'tranca', tranca: configDoObstaculo(obs) },
                  });
                }}
              >
                {OBSTACULOS_OP2.map((o, idx) => (
                  <option key={o.nome} value={String(idx)}>
                    {o.nome} ({o.destrancar} · {o.tentativasMaximas} tent. · DT {o.arrombarDt} · PA{' '}
                    {o.pa})
                  </option>
                ))}
                <option value="personalizada">Personalizada</option>
              </Select>
            </Field>

            <CamposDaTranca
              key={JSON.stringify(tranca)}
              config={tranca}
              aoSalvar={(nova) => {
                void atualizar({ desafio: { tipo: 'tranca', tranca: nova } });
              }}
            />

            {estadoTranca && (
              <div className="escudo-poi-info col" style={{ alignItems: 'stretch', gap: 6 }}>
                <div className="row between wrapx" style={{ gap: 8 }}>
                  <div className="row" style={{ gap: 6 }}>
                    <Tag
                      {...(estadoTranca.aberta
                        ? { tone: 'green' as const }
                        : estadoTranca.emperrada
                          ? { tone: 'red' as const }
                          : {})}
                    >
                      {estadoTranca.aberta
                        ? 'Aberta'
                        : estadoTranca.emperrada
                          ? 'Emperrada'
                          : 'Trancada'}
                    </Tag>
                    <span className="small muted">
                      {estadoTranca.tentativasUsadas}/{tranca.tentativasMaximas} tentativas · PA{' '}
                      {estadoTranca.progressoArrombar}/{tranca.arrombar.pa}
                    </span>
                  </div>
                  <span className="small">
                    Senha sorteada:{' '}
                    <strong className="escudo-tranca-senha">
                      {estadoTranca.senha.join(' · ')}
                    </strong>
                  </span>
                </div>

                <div className="row wrapx" style={{ gap: 6 }}>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={enviandoTranca}
                    onClick={() => void comandoTranca('sortear')}
                  >
                    Sortear de novo
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={enviandoTranca || estadoTranca.aberta}
                    onClick={() => void comandoTranca('abrirChave')}
                  >
                    Abrir com a chave
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={enviandoTranca}
                    onClick={() => void comandoTranca('reiniciar')}
                  >
                    Reiniciar tranca
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={enviandoTranca}
                    onClick={() => {
                      confirmar({
                        titulo: 'Remover a tranca?',
                        mensagem:
                          'O ponto fica sem tranca: some a senha, as tentativas e o progresso do arrombar.',
                        rotulo: 'Remover',
                        aoConfirmar: () => atualizar({ desafio: null }),
                      });
                    }}
                  >
                    Remover tranca
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/**
 * A edição de um ponto num modal: a mesma no Escudo, na ferramenta Pontos de interesse e na Guia
 * da mesa. Os campos salvam ao perder o foco; Concluir solta o foco antes de fechar.
 */
export function ModalEditarPoi({
  poi,
  salas,
  mapas = [],
  aoExecutar,
  aberto,
  aoFechar,
}: {
  poi: PoiNaMesa;
  salas: readonly SalaNaMesa[];
  mapas?: readonly { id: string; nome: string }[];
  aoExecutar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  aberto: boolean;
  aoFechar: () => void;
}) {
  const avisos = useToast();
  const [mostrarPrevia, setMostrarPrevia] = useState(false);

  async function atualizar(
    campos: Omit<Extract<ComandoDaMesa, { type: 'poi.update' }>, 'type' | 'poiId'>,
  ) {
    const r = await aoExecutar({ type: 'poi.update', poiId: poi.id, ...campos });
    if (!r.ok)
      avisos.show({ type: 'err', title: 'Não deu para atualizar o ponto', text: r.motivo });
  }

  // Os campos de texto salvam ao perder o foco: solta o foco antes de fechar para não perder nada.
  function fechar() {
    soltarFoco();
    aoFechar();
  }

  return (
    <Modal
      open={aberto}
      title={`Editar ponto ${String(poi.numero)} · ${poi.nome}`}
      onClose={fechar}
      footer={
        <Button variant="primary" onClick={fechar}>
          Concluir
        </Button>
      }
    >
      <EdicaoDoPoi
        key={`${poi.id}-${poi.nome}-${poi.salaId ?? ''}-${poi.destinoMapaId ?? ''}-${poi.descricao}-${poi.contextoMestre}`}
        poi={poi}
        salas={salas}
        mapas={mapas}
        atualizar={atualizar}
        aoExecutar={aoExecutar}
        mostrarPrevia={mostrarPrevia}
        aoAlternarPrevia={() => {
          setMostrarPrevia((v) => !v);
        }}
      />
    </Modal>
  );
}

function CartaoDoPoi({
  poi,
  salas,
  mapas = [],
  aoExecutar,
}: {
  poi: PoiNaMesa;
  salas: readonly SalaNaMesa[];
  mapas?: readonly { id: string; nome: string }[];
  aoExecutar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}) {
  const avisos = useToast();
  const [aberto, setAberto] = useState(false);
  const { confirmar, janela } = useConfirmacao();

  const descobertas = poi.informacoes.filter((i) => i.descoberta).length;
  const tudoDescoberto = poi.informacoes.length > 0 && descobertas === poi.informacoes.length;
  const mapaDestino = poi.destinoMapaId ? mapas.find((m) => m.id === poi.destinoMapaId) : undefined;

  async function atualizar(
    campos: Omit<Extract<ComandoDaMesa, { type: 'poi.update' }>, 'type' | 'poiId'>,
  ) {
    const r = await aoExecutar({ type: 'poi.update', poiId: poi.id, ...campos });
    if (!r.ok)
      avisos.show({ type: 'err', title: 'Não deu para atualizar o ponto', text: r.motivo });
  }

  return (
    <div className="mesa-bloco card" style={{ padding: '10px 12px' }}>
      <div className="row between" style={{ gap: 8 }}>
        <div className="row" style={{ gap: 8, minWidth: 0, flex: 1 }}>
          <SeloDoPoi numero={poi.numero} descoberto={tudoDescoberto} oculto={Boolean(poi.oculto)} />
          <div className="col" style={{ gap: 2, minWidth: 0 }}>
            <div className="row" style={{ gap: 6, minWidth: 0 }}>
              <b
                className="small"
                title={poi.nome}
                style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              >
                {poi.nome}
              </b>
              {mapaDestino && <Tag tone="gold">→ {mapaDestino.nome}</Tag>}
              {poi.oculto && <Tag>Oculto</Tag>}
            </div>
            {poi.informacoes.length > 0 && (
              <span
                className="small muted"
                title={`${String(descobertas)}/${String(poi.informacoes.length)} descobertas`}
              >
                {descobertasPorPericia(poi.informacoes)
                  .map(
                    (d) =>
                      `${rotuloPericia(d.periciaId)} ${String(d.descobertas)}/${String(d.total)}`,
                  )
                  .join(' · ')}
              </span>
            )}
          </div>
        </div>
        <div className="row" style={{ gap: 4, flexShrink: 0 }}>
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name={poi.oculto ? 'eyeoff' : 'eye'} size="sm" />}
            aria-label={poi.oculto ? `Revelar ${poi.nome}` : `Ocultar ${poi.nome}`}
            title={poi.oculto ? 'Revelar para os jogadores' : 'Ocultar dos jogadores'}
            aria-pressed={Boolean(poi.oculto)}
            onClick={() => void atualizar({ oculto: !poi.oculto })}
          />
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Editar ${poi.nome}`}
            aria-haspopup="dialog"
            onClick={() => {
              setAberto(true);
            }}
          >
            Editar
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name="trash" size="sm" />}
            aria-label={`Remover ponto ${poi.nome}`}
            onClick={() => {
              confirmar({
                titulo: `Remover o ponto ${poi.nome}?`,
                mensagem: 'O ponto de interesse sai do mapa, com as informações e a tranca.',
                rotulo: 'Remover',
                aoConfirmar: () =>
                  aoExecutar({ type: 'poi.delete', poiId: poi.id }).then((r) => {
                    if (!r.ok)
                      avisos.show({ type: 'err', title: 'Não deu para remover', text: r.motivo });
                  }),
              });
            }}
          />
          {janela}
        </div>
      </div>

      <ModalEditarPoi
        poi={poi}
        salas={salas}
        mapas={mapas}
        aoExecutar={aoExecutar}
        aberto={aberto}
        aoFechar={() => {
          setAberto(false);
        }}
      />
    </div>
  );
}

export function EditorPoi({
  salas,
  pois,
  temMapa,
  mapa = null,
  mapas = [],
  aoExecutar,
  aoEscolherNoMapa,
  centroPadrao,
}: {
  salas: readonly SalaNaMesa[];
  pois: readonly PoiNaMesa[];
  temMapa: boolean;
  mapa?: MapaNaMesa | null;
  mapas?: readonly { id: string; nome: string }[];
  aoExecutar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  aoEscolherNoMapa?: (aoClicar: (ponto: Ponto) => void) => void;
  centroPadrao?: Ponto;
}) {
  const avisos = useToast();
  const [modalAberto, setModalAberto] = useState(false);
  const [nomeNovo, setNomeNovo] = useState('');
  const [salaNova, setSalaNova] = useState('');
  const [destinoNovo, setDestinoNovo] = useState('');
  const [descricaoNova, setDescricaoNova] = useState('');
  const [contextoNovo, setContextoNovo] = useState('');
  const [ocultoNovo, setOcultoNovo] = useState(false);
  const [busca, setBusca] = useState('');
  const [pontoModal, setPontoModal] = useState<Ponto>(
    centroPadrao ?? { x: mapa ? mapa.largura / 2 : 200, y: mapa ? mapa.altura / 2 : 200 },
  );
  const outrosMapas = mapas.filter((m) => m.id !== mapa?.id);

  async function criarEm(ponto: Ponto) {
    const nome = nomeNovo.trim() || `Ponto ${String(pois.length + 1)}`;
    const r = await aoExecutar({
      type: 'poi.create',
      nome,
      ...(salaNova && { salaId: salaNova }),
      ...(destinoNovo && { destinoMapaId: destinoNovo }),
      ...(descricaoNova.trim() && { descricao: descricaoNova.trim() }),
      ...(contextoNovo.trim() && { contextoMestre: contextoNovo.trim() }),
      ...(ocultoNovo && { oculto: true }),
      x: ponto.x,
      y: ponto.y,
    });
    if (r.ok) {
      setNomeNovo('');
      setSalaNova('');
      setDestinoNovo('');
      setDescricaoNova('');
      setContextoNovo('');
      setOcultoNovo(false);
      setModalAberto(false);
    } else {
      avisos.show({ type: 'err', title: 'Não deu para criar o ponto', text: r.motivo });
    }
  }

  const termo = busca.trim().toLowerCase();
  const ordenados = [...pois]
    .sort((a, b) => a.numero - b.numero)
    .filter((poi) => {
      if (!termo) return true;
      const nomeSala = salas.find((s) => s.id === poi.salaId)?.nome ?? '';
      return (
        poi.nome.toLowerCase().includes(termo) ||
        poi.descricao.toLowerCase().includes(termo) ||
        nomeSala.toLowerCase().includes(termo)
      );
    });

  const formularioNovoPoi = (
    <div className="col" style={{ gap: 8 }}>
      <Field label="Nome do ponto de interesse">
        <Input
          placeholder="Ex.: Mesa de som, Armário…"
          value={nomeNovo}
          onChange={(e) => {
            setNomeNovo(e.target.value);
          }}
        />
      </Field>
      {outrosMapas.length > 0 && (
        <Field label="Atalho para outro mapa (opcional)">
          <Select
            aria-label="Atalho para outro mapa no novo ponto"
            value={destinoNovo}
            onChange={(e) => {
              setDestinoNovo(e.target.value);
            }}
          >
            <option value="">Sem atalho de mapa</option>
            {outrosMapas.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nome}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <>
        <Field label="Sala">
          <Select
            value={salaNova}
            onChange={(e) => {
              setSalaNova(e.target.value);
            }}
          >
            <option value="">Sem sala definida</option>
            {salas.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Descrição para cena">
          <Textarea
            rows={2}
            placeholder="O que aparece no cartão do ponto…"
            value={descricaoNova}
            onChange={(e) => {
              setDescricaoNova(e.target.value);
            }}
          />
        </Field>
        {mapa && (
          <MiniMapaSeletor
            mapa={mapa}
            ponto={pontoModal}
            aoMudar={setPontoModal}
            rotulo="Posição do ponto no mapa"
          />
        )}
        <Field label="Contexto do mestre (secreto)">
          <Textarea
            rows={2}
            placeholder="Só você lê este campo…"
            value={contextoNovo}
            onChange={(e) => {
              setContextoNovo(e.target.value);
            }}
          />
        </Field>
      </>
      <Checkbox
        label="Criar escondido dos jogadores"
        checked={ocultoNovo}
        onChange={(e) => {
          setOcultoNovo(e.target.checked);
        }}
      />
      <div className="row wrapx end" style={{ gap: 6 }}>
        {aoEscolherNoMapa && (
          <Button
            variant="secondary"
            icon={<Icon name="pin" size="sm" />}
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
          onClick={() => {
            void criarEm(mapa ? pontoModal : (centroPadrao ?? { x: 200, y: 200 }));
          }}
        >
          Criar ponto
        </Button>
      </div>
    </div>
  );

  return (
    <div className="col" style={{ gap: 10 }}>
      {!temMapa ? (
        <p className="small muted">Ponha um mapa na mesa para criar pontos de interesse.</p>
      ) : (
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
              Adicionar ponto
            </Button>
          </div>
          <Modal
            open={modalAberto}
            onClose={() => {
              setModalAberto(false);
            }}
            title="Novo ponto de interesse"
          >
            {formularioNovoPoi}
          </Modal>
        </>
      )}

      {pois.length > 2 && (
        <Input
          aria-label="Buscar ponto de interesse"
          placeholder="Buscar ponto…"
          value={busca}
          onChange={(e) => {
            setBusca(e.target.value);
          }}
        />
      )}

      {pois.length === 0 ? (
        <p className="small muted">Nenhum ponto de interesse ainda.</p>
      ) : ordenados.length === 0 ? (
        <p className="small muted">Nenhum ponto encontrado para essa busca.</p>
      ) : (
        <div className="col" style={{ gap: 8 }}>
          {ordenados.map((poi) => (
            <CartaoDoPoi
              key={poi.id}
              poi={poi}
              salas={salas}
              mapas={outrosMapas}
              aoExecutar={aoExecutar}
            />
          ))}
        </div>
      )}
    </div>
  );
}
