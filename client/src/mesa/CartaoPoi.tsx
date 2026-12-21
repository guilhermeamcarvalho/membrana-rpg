// Cartão flutuante do ponto de interesse (artboard 10 · Mesa, #84, #85, #86, issue 194):
// - Na visão do jogador: escolhe a perícia antes de agir (mostrando o dado nela), avisa quando
//   não há mais nada a descobrir, oferece Investigar/Examinar/Desafio e agrupa
//   descobertas por perícia. O ponto chega só com a descrição: o que falta descobrir não aparece.
//   O selo mostra "?" no lugar do número.
// - Na visão do mestre: mostra o segredo do mestre (`contextoMestre`), todas as informações
//   disponíveis agrupadas por perícia (com DT, texto completo e botão para revelar/ocultar)
//   e atalho para narrar a descrição, sem exibir os botões de teste do jogador. Cada perícia e o
//   desafio podem ser ocultados dos jogadores (e revelados depois).
import { useEffect, useRef, useState } from 'react';
import {
  dadoEfetivo,
  ehDesafioTranca,
  ehEstadoDaTranca,
  PERICIAS_OP2,
  periciaOculta,
  periciasDoPoi,
  podeExaminar,
  TENTATIVAS_MAXIMAS_PADRAO,
  type ComandoDaMesa,
  type Dado,
  type FichaOp2,
  type InformacaoDoPoi,
  type Papel,
  type PericiaOp2,
  type Personagem,
  type PoiNaMesa,
  type PoiParaJogador,
  type RespostaDoComando,
} from '@membrana/shared';
import { pedir } from '../auth/api.ts';
import { FechaduraDoJogador, FechaduraDoMestre, rotuloDaTranca } from './Fechadura.tsx';
import { Button, cx, Icon, Tag, useCarga, useToast } from '../ui/index.ts';
import { SeloDoPoi } from './SeloDoPoi.tsx';

const rotuloPericia = (id: string) => PERICIAS_OP2.find((p) => p.id === id)?.nome ?? id;

const ehPericiaOp2 = (id: string): id is PericiaOp2 => PERICIAS_OP2.some((p) => p.id === id);

/**
 * A DT de uma perícia, informação ou desafio. Só existe na versão do mestre: o jogador recebe o
 * ponto sem DT nenhuma (projecao.ts), e o cartão simplesmente não a mostra.
 */
function dtDe(item: object | null | undefined, campo: 'dt' | 'nivel' = 'dt'): number | undefined {
  if (!item || !(campo in item)) return undefined;
  const valor = (item as Record<string, unknown>)[campo];
  return typeof valor === 'number' ? valor : undefined;
}

const prefixoDt = (dt: number | undefined) => (dt === undefined ? '' : `DT ${String(dt)} · `);

const ROTULO_DESAFIO: Record<string, string> = {
  tranca: 'Tranca',
  destrancar: 'Destrancar',
  arrombar: 'Arrombar',
  hack: 'Hack técnico / social',
  alcancar: 'Alcançar',
  sustentar: 'Sustentar',
};

function periciaEsgotada(poi: PoiNaMesa | PoiParaJogador, periciaId: string): boolean {
  if (!periciaId) return false;
  if ('periciasEsgotadas' in poi && Array.isArray(poi.periciasEsgotadas)) {
    return poi.periciasEsgotadas.includes(periciaId);
  }
  return !poi.informacoes.some(
    (info) => !info.descoberta && 'periciaId' in info && info.periciaId === periciaId,
  );
}

type InfoDescoberta = Extract<PoiParaJogador['informacoes'][number], { descoberta: true }> & {
  nivel?: number;
};

function ordemDasPericias(poi: PoiNaMesa | PoiParaJogador, extras: readonly string[]) {
  const ordem: string[] = [];
  for (const p of poi.pericias) {
    if (!ordem.includes(p.periciaId)) ordem.push(p.periciaId);
  }
  for (const id of extras) {
    if (!ordem.includes(id)) ordem.push(id);
  }
  return ordem;
}

function agruparDescobertas(poi: PoiNaMesa | PoiParaJogador) {
  const descobertas = poi.informacoes.filter(
    (info): info is InfoDescoberta => info.descoberta === true,
  );
  return ordemDasPericias(
    poi,
    descobertas.map((i) => i.periciaId),
  )
    .map((periciaId) => ({
      periciaId,
      itens: descobertas.filter((info) => info.periciaId === periciaId),
    }))
    .filter((grupo) => grupo.itens.length > 0);
}

function agruparTodasDoMestre(poi: PoiNaMesa) {
  return ordemDasPericias(
    poi,
    poi.informacoes.map((i) => i.periciaId),
  ).map((periciaId) => ({
    periciaId,
    itens: poi.informacoes
      .filter((info) => info.periciaId === periciaId)
      .sort((a, b) => a.nivel - b.nivel),
  }));
}

export function CartaoPoi({
  poi,
  papel,
  meuPersonagemId,
  versaoPersonagem = 0,
  ficha: fichaExterna,
  novasInfoIds,
  enviar,
  aoFechar,
}: {
  poi: PoiNaMesa | PoiParaJogador;
  papel: Papel;
  meuPersonagemId: string | null;
  versaoPersonagem?: number;
  /** Opcional: quando omitida, carrega a ficha do personagem ativo pela API. */
  ficha?: FichaOp2 | null;
  novasInfoIds: readonly string[];
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  aoFechar: () => void;
}) {
  const avisos = useToast();
  const [pericia, setPericia] = useState(poi.pericias[0]?.periciaId ?? '');
  const [enviando, setEnviando] = useState(false);
  const [retornoExaminar, setRetornoExaminar] = useState<{
    texto: string;
    descobertasNaHora: number;
  } | null>(null);
  const examePendente = useRef<{ qtdAntes: number; timer: number | null } | null>(null);

  const mestre = papel === 'mestre' && 'contextoMestre' in poi;
  const urlFicha =
    !mestre && fichaExterna === undefined && meuPersonagemId
      ? `/api/personagens/${encodeURIComponent(meuPersonagemId)}#${String(versaoPersonagem)}`
      : null;
  const cargaFicha = useCarga(urlFicha, (signal) =>
    pedir<{ personagem: Personagem }>(
      `/api/personagens/${encodeURIComponent(meuPersonagemId ?? '')}`,
      { signal },
    ).then((r) => r.personagem.ficha),
  );
  const fichaAtiva =
    fichaExterna !== undefined
      ? fichaExterna
      : cargaFicha.carga.estado === 'pronto'
        ? cargaFicha.carga.dados
        : null;

  const estadoDesafio = poi.estadoDesafio ?? null;
  const estadoSimples = estadoDesafio && estadoDesafio.tipo !== 'tranca' ? estadoDesafio : null;
  const estadoTranca = estadoDesafio?.tipo === 'tranca' ? estadoDesafio : null;
  const travado = Boolean(estadoSimples?.travado);
  const periciaAtiva = poi.pericias.some((p) => p.periciaId === pericia)
    ? pericia
    : (poi.pericias[0]?.periciaId ?? '');
  const periciaNome = periciaAtiva ? rotuloPericia(periciaAtiva) : '';
  const dadoDa = (id: string): Dado | null =>
    fichaAtiva && ehPericiaOp2(id) ? dadoEfetivo(fichaAtiva, id) : null;
  const dadoEscolhido = dadoDa(periciaAtiva);
  // Investigação generosa: o primeiro examinar do ponto sai de graça (o servidor diz qual).
  const gratis = 'examinarGratis' in poi && poi.examinarGratis;
  const exame =
    fichaAtiva && ehPericiaOp2(periciaAtiva)
      ? podeExaminar(fichaAtiva, periciaAtiva, { gratis })
      : null;
  const esgotada = periciaEsgotada(poi, periciaAtiva);

  const gruposDescobertos = agruparDescobertas(poi);
  const escondidas = poi.informacoes.filter((i) => !i.descoberta);
  const ocultas = escondidas.length;
  const descobertasTotal = poi.informacoes.length - ocultas;
  // O jogador só recebe o que já descobriu: quem diz se acabou é o servidor.
  const completo =
    'tudoDescoberto' in poi ? poi.tudoDescoberto : poi.informacoes.length > 0 && ocultas === 0;
  const mensagemRetorno =
    retornoExaminar && retornoExaminar.descobertasNaHora === descobertasTotal
      ? retornoExaminar.texto
      : null;

  useEffect(() => {
    const pend = examePendente.current;
    if (pend && descobertasTotal > pend.qtdAntes) {
      if (pend.timer !== null) window.clearTimeout(pend.timer);
      examePendente.current = null;
    }
  }, [descobertasTotal]);

  useEffect(
    () => () => {
      const pend = examePendente.current;
      if (pend?.timer !== null && pend?.timer !== undefined) window.clearTimeout(pend.timer);
    },
    [],
  );

  async function disparar(comando: ComandoDaMesa) {
    if (enviando) return;
    setEnviando(true);
    try {
      const r = await enviar(comando);
      if (!r.ok) avisos.show({ type: 'warn', title: 'Não deu', text: r.motivo });
      return r.ok;
    } finally {
      setEnviando(false);
    }
  }

  function alternarDescobertaMestre(poiMestre: PoiNaMesa, infoId: string) {
    const informacoes: InformacaoDoPoi[] = poiMestre.informacoes.map((info) =>
      info.id === infoId ? { ...info, descoberta: !info.descoberta } : info,
    );
    void disparar({ type: 'poi.update', poiId: poiMestre.id, informacoes });
  }

  function alternarPericiaOculta(poiMestre: PoiNaMesa, periciaId: string) {
    const pericias = periciasDoPoi(poiMestre.pericias, poiMestre.informacoes).map((p) =>
      p.periciaId === periciaId ? (p.oculta ? { periciaId } : { periciaId, oculta: true }) : p,
    );
    void disparar({ type: 'poi.update', poiId: poiMestre.id, pericias });
  }

  function alternarDesafioOculto(poiMestre: PoiNaMesa) {
    if (!poiMestre.desafio) return;
    const { oculto, ...resto } = poiMestre.desafio;
    void disparar({
      type: 'poi.update',
      poiId: poiMestre.id,
      desafio: oculto ? resto : { ...resto, oculto: true },
    });
  }

  return (
    <div
      className="card cartao-poi"
      role="dialog"
      aria-label={
        mestre ? `Ponto ${String(poi.numero)}: ${poi.nome}` : `Ponto de interesse: ${poi.nome}`
      }
    >
      <header className="cartao-poi-topo">
        <SeloDoPoi
          numero={mestre ? poi.numero : null}
          descoberto={completo}
          oculto={'oculto' in poi && Boolean(poi.oculto)}
          tamanho="md"
        />
        <div className="grow col cartao-poi-cabeca">
          <span className="cartao-poi-sobre">Ponto de interesse</span>
          <h2 className="cartao-poi-titulo">{poi.nome}</h2>
          {(poi.informacoes.length > 0 || poi.desafio) && (
            <div className="row wrapx cartao-poi-meta">
              {poi.informacoes.length > 0 && (
                <span className={cx('cartao-poi-selo', completo && 'ok')}>
                  <Icon name={completo ? 'check' : 'search'} size="sm" />
                  {mestre
                    ? `${String(descobertasTotal)} de ${String(poi.informacoes.length)} ${
                        poi.informacoes.length === 1 ? 'informação' : 'informações'
                      }`
                    : `${String(descobertasTotal)} ${
                        descobertasTotal === 1 ? 'descoberta' : 'descobertas'
                      }`}
                </span>
              )}
              {poi.desafio &&
                (poi.desafio.tipo === 'tranca' ? (
                  <span
                    className={cx(
                      'cartao-poi-selo',
                      estadoTranca?.aberta && 'ok',
                      estadoTranca?.emperrada && 'alerta',
                    )}
                  >
                    <Icon name={estadoTranca?.aberta ? 'key' : 'lock'} size="sm" />
                    {rotuloDaTranca(estadoTranca)}
                  </span>
                ) : (
                  <span
                    className={cx(
                      'cartao-poi-selo',
                      estadoSimples?.resolvido && 'ok',
                      travado && 'alerta',
                    )}
                  >
                    <Icon name="target" size="sm" />
                    {ROTULO_DESAFIO[poi.desafio.tipo] ?? poi.desafio.tipo}
                    {estadoSimples?.resolvido ? ' · superado' : travado ? ' · travado' : ''}
                  </span>
                ))}
            </div>
          )}
        </div>
        <Button
          size="sm"
          variant="ghost"
          icon={<Icon name="close" size="sm" />}
          aria-label="Fechar ponto de interesse"
          onClick={aoFechar}
        />
      </header>
      {poi.descricao && <p className="cartao-poi-desc">{poi.descricao}</p>}

      <div className="col cartao-poi-corpo">
        {travado && estadoSimples && (
          <div className="row between cartao-poi-travado" role="status">
            <span className="small">
              Ponto travado ({estadoSimples.tentativasUsadas}/{estadoSimples.tentativasMaximas}{' '}
              tentativas).
            </span>
            {mestre && (
              <Button
                size="sm"
                onClick={() =>
                  void disparar({ type: 'poi.investigate', poiId: poi.id, modo: 'liberar' })
                }
              >
                Liberar ponto
              </Button>
            )}
          </div>
        )}

        {mestre ? (
          <>
            {poi.contextoMestre.trim() && (
              <div className="col cartao-poi-segredo" aria-label="Segredo do mestre">
                <span className="lab gold">Segredo do mestre</span>
                <p className="small" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
                  {poi.contextoMestre}
                </p>
              </div>
            )}

            {/* Escondido, o jogador nem recebe o ponto; revelado, ele aparece para todos. */}
            <Button
              size="sm"
              variant={poi.oculto ? 'primary' : 'secondary'}
              icon={<Icon name={poi.oculto ? 'eye' : 'eyeoff'} size="sm" />}
              aria-pressed={Boolean(poi.oculto)}
              disabled={enviando}
              onClick={() =>
                void disparar({ type: 'poi.update', poiId: poi.id, oculto: !poi.oculto })
              }
            >
              {poi.oculto ? 'Revelar para os jogadores' : 'Ocultar dos jogadores'}
            </Button>
            {poi.oculto && (
              <span className="small muted" role="status">
                Escondido: os jogadores não veem este ponto.
              </span>
            )}

            {poi.descricao.trim() && (
              <Button
                size="sm"
                variant="secondary"
                icon={<Icon name="chat" size="sm" />}
                disabled={enviando}
                onClick={() =>
                  void disparar({ type: 'chat.send', texto: poi.descricao, narracao: true })
                }
              >
                Narrar descrição
              </Button>
            )}

            {poi.desafio && (
              <Button
                size="sm"
                variant="ghost"
                icon={<Icon name={poi.desafio.oculto ? 'eye' : 'eyeoff'} size="sm" />}
                aria-pressed={Boolean(poi.desafio.oculto)}
                disabled={enviando}
                onClick={() => {
                  alternarDesafioOculto(poi);
                }}
              >
                {poi.desafio.oculto ? 'Revelar desafio' : 'Ocultar desafio'}
              </Button>
            )}
            {poi.desafio &&
              (ehDesafioTranca(poi.desafio) ? (
                <FechaduraDoMestre
                  config={poi.desafio.tranca}
                  estado={ehEstadoDaTranca(poi.estadoDesafio) ? poi.estadoDesafio : null}
                  enviando={enviando}
                  aoMexer={(acao) => void disparar({ type: 'poi.lock', poiId: poi.id, acao })}
                />
              ) : (
                <div className="col poi-info">
                  <span className="lab">Desafio de acesso</span>
                  <span className="small">
                    <b>{ROTULO_DESAFIO[poi.desafio.tipo] ?? poi.desafio.tipo}</b>
                    {poi.desafio.dt !== undefined ? ` · DT ${String(poi.desafio.dt)}` : ''}
                    {estadoSimples?.resolvido
                      ? ' · Resolvido'
                      : ` · ${String(estadoSimples?.tentativasUsadas ?? 0)}/${String(
                          estadoSimples?.tentativasMaximas ?? TENTATIVAS_MAXIMAS_PADRAO,
                        )} tentativas`}
                  </span>
                  {poi.desafio.descricao && (
                    <span className="small muted">{poi.desafio.descricao}</span>
                  )}
                </div>
              ))}

            <div className="col" style={{ gap: 8 }}>
              <span className="lab">
                Informações disponíveis ({poi.informacoes.length - ocultas}/{poi.informacoes.length}{' '}
                reveladas)
              </span>
              {poi.informacoes.length === 0 ? (
                <p className="small muted" style={{ margin: 0 }}>
                  Nenhuma informação cadastrada neste ponto ainda.
                </p>
              ) : (
                agruparTodasDoMestre(poi).map((grupo) => (
                  <div
                    key={grupo.periciaId}
                    className="col poi-grupo"
                    aria-label={`Informações de ${rotuloPericia(grupo.periciaId)}`}
                  >
                    <div className="row between" style={{ gap: 6 }}>
                      <span className="lab">
                        {rotuloPericia(grupo.periciaId)}
                        {periciaOculta(poi.pericias, grupo.periciaId) && ' · teste oculto'}
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={
                          <Icon
                            name={periciaOculta(poi.pericias, grupo.periciaId) ? 'eye' : 'eyeoff'}
                            size="sm"
                          />
                        }
                        aria-pressed={periciaOculta(poi.pericias, grupo.periciaId)}
                        aria-label={
                          periciaOculta(poi.pericias, grupo.periciaId)
                            ? `Revelar o teste de ${rotuloPericia(grupo.periciaId)}`
                            : `Ocultar o teste de ${rotuloPericia(grupo.periciaId)}`
                        }
                        disabled={enviando}
                        onClick={() => {
                          alternarPericiaOculta(poi, grupo.periciaId);
                        }}
                      >
                        {periciaOculta(poi.pericias, grupo.periciaId) ? 'Revelar' : 'Ocultar'}
                      </Button>
                    </div>
                    {grupo.itens.length === 0 ? (
                      <span className="small muted">Sem informações nesta perícia.</span>
                    ) : (
                      grupo.itens.map((info) => (
                        <div
                          key={info.id}
                          className={cx(
                            'poi-info col',
                            novasInfoIds.includes(info.id) && 'destaque',
                          )}
                          style={{ gap: 6 }}
                        >
                          <div className="row between" style={{ gap: 6 }}>
                            <Tag {...(info.descoberta && { tone: 'green' as const })}>
                              DT {info.nivel} · {info.descoberta ? 'revelada' : 'oculta'}
                            </Tag>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={enviando}
                              onClick={() => {
                                alternarDescobertaMestre(poi, info.id);
                              }}
                            >
                              {info.descoberta ? 'Ocultar' : 'Revelar'}
                            </Button>
                          </div>
                          <span className="small">{info.texto}</span>
                        </div>
                      ))
                    )}
                  </div>
                ))
              )}
            </div>
          </>
        ) : (
          <>
            {poi.pericias.length > 0 && (
              <div className="col" style={{ gap: 6 }}>
                <span className="lab">Perícia</span>
                <div
                  className="row wrapx prontos-categorias"
                  role="radiogroup"
                  aria-label="Perícia para investigar"
                >
                  {poi.pericias.map((p) => {
                    const ativa = p.periciaId === periciaAtiva;
                    const dado = dadoDa(p.periciaId);
                    return (
                      <button
                        key={p.periciaId}
                        type="button"
                        role="radio"
                        aria-checked={ativa}
                        className={cx('chip', ativa && 'on')}
                        onClick={() => {
                          setPericia(p.periciaId);
                          setRetornoExaminar(null);
                        }}
                      >
                        {rotuloPericia(p.periciaId)}
                        {dado ? ` · ${dado}` : ''}
                      </button>
                    );
                  })}
                </div>
                {esgotada && (
                  <div className="cartao-poi-aviso small" role="status">
                    {exame?.pode && exame.gratis
                      ? 'Nada mais a descobrir com esta perícia — examinar gastará o examinar grátis do ponto sem revelar nada.'
                      : exame?.pode && exame.usaFaro
                        ? 'Nada mais a descobrir com esta perícia — examinar ainda gastará seu Faro sem revelar nada.'
                        : 'Nada mais a descobrir com esta perícia — examinar ainda custa 1 PD sem revelar nada.'}
                  </div>
                )}
                {mensagemRetorno && !esgotada && (
                  <div className="cartao-poi-aviso small" role="status">
                    {mensagemRetorno}
                  </div>
                )}
              </div>
            )}

            <div className="col" style={{ gap: 8 }}>
              <button
                type="button"
                className="opt red"
                disabled={enviando || travado || !periciaAtiva}
                onClick={() => {
                  setRetornoExaminar(null);
                  void disparar({
                    type: 'poi.investigate',
                    poiId: poi.id,
                    modo: 'investigar',
                    periciaId: periciaAtiva,
                    ...(meuPersonagemId && { personagemId: meuPersonagemId }),
                  });
                }}
              >
                <b>Investigar</b>
                <span>
                  {periciaAtiva
                    ? dadoEscolhido
                      ? `${periciaNome} (${dadoEscolhido}) · rola o teste (grátis, não perde PD)`
                      : `${periciaNome} · rola o teste (grátis, não perde PD)`
                    : 'Nenhuma perícia disponível neste ponto'}
                </span>
              </button>

              <button
                type="button"
                className="opt"
                disabled={enviando || travado || !periciaAtiva || (exame !== null && !exame.pode)}
                onClick={() => {
                  setRetornoExaminar(null);
                  const qtdAntes = descobertasTotal;
                  examePendente.current = { qtdAntes, timer: null };
                  void disparar({
                    type: 'poi.investigate',
                    poiId: poi.id,
                    modo: 'examinar',
                    periciaId: periciaAtiva,
                    ...(meuPersonagemId && { personagemId: meuPersonagemId }),
                  }).then((ok) => {
                    if (!ok) {
                      examePendente.current = null;
                      return;
                    }
                    const timer = window.setTimeout(() => {
                      if (!examePendente.current) return;
                      examePendente.current = null;
                      setRetornoExaminar({
                        descobertasNaHora: qtdAntes,
                        texto: esgotada
                          ? `Nada mais a descobrir com ${periciaNome}.`
                          : `Com ${periciaNome}${dadoEscolhido ? ` (${dadoEscolhido})` : ''} nada novo até DT ${exame?.pode ? String(exame.limiteDt) : '?'} — tente Investigar para rolar o teste.`,
                      });
                    }, 150);
                    if (examePendente.current) {
                      examePendente.current.timer = timer;
                    }
                  });
                }}
              >
                <b>Examinar</b>
                <span>
                  {!periciaAtiva
                    ? 'Nenhuma perícia disponível neste ponto'
                    : exame && !exame.pode
                      ? exame.motivo
                      : exame
                        ? `${periciaNome} (${exame.dado}) · libera até DT ${String(exame.limiteDt)} sem rolar (${exame.gratis ? '1º examinar do ponto: 0 PD' : exame.usaFaro ? 'Faro: 0 PD' : '−1 PD'})`
                        : `${periciaNome} · libera até a face do dado sem rolar (−1 PD, exige d6+)`}
                </span>
              </button>

              {poi.desafio &&
                (poi.desafio.tipo === 'tranca' && 'dados' in poi.desafio ? (
                  <FechaduraDoJogador
                    dados={poi.desafio.dados}
                    tentativasMaximas={poi.desafio.tentativasMaximas}
                    estado={estadoTranca}
                    ficha={fichaAtiva}
                    enviando={enviando}
                    aoTentar={(palpite) =>
                      disparar({
                        type: 'poi.unlock',
                        poiId: poi.id,
                        palpite,
                        ...(meuPersonagemId && { personagemId: meuPersonagemId }),
                      })
                    }
                    aoArrombar={() =>
                      void disparar({
                        type: 'poi.force',
                        poiId: poi.id,
                        ...(meuPersonagemId && { personagemId: meuPersonagemId }),
                      })
                    }
                  />
                ) : (
                  <button
                    type="button"
                    className="opt"
                    disabled={enviando || travado || Boolean(estadoSimples?.resolvido)}
                    onClick={() =>
                      void disparar({
                        type: 'poi.investigate',
                        poiId: poi.id,
                        modo: 'desafio',
                        ...(periciaAtiva && { periciaId: periciaAtiva }),
                        ...(meuPersonagemId && { personagemId: meuPersonagemId }),
                      })
                    }
                  >
                    <b>{ROTULO_DESAFIO[poi.desafio.tipo] ?? poi.desafio.tipo}</b>
                    <span>
                      {estadoSimples?.resolvido
                        ? 'Resolvido'
                        : `${prefixoDt(dtDe(poi.desafio))}${
                            poi.desafio.tipo === 'arrombar' ? '−1 PV por tentativa · ' : ''
                          }${String(estadoSimples?.tentativasUsadas ?? 0)}/${String(
                            estadoSimples?.tentativasMaximas ?? TENTATIVAS_MAXIMAS_PADRAO,
                          )} tentativas`}
                    </span>
                  </button>
                ))}
            </div>

            {gruposDescobertos.length > 0 && (
              <div className="col" style={{ gap: 8 }}>
                {gruposDescobertos.map((grupo) => (
                  <div
                    key={grupo.periciaId}
                    className="col poi-grupo"
                    aria-label={`Descobertas de ${rotuloPericia(grupo.periciaId)}`}
                  >
                    <span className="lab">{rotuloPericia(grupo.periciaId)}</span>
                    {grupo.itens.map((info) => (
                      <div
                        key={info.id}
                        className={cx('poi-info', novasInfoIds.includes(info.id) && 'destaque')}
                      >
                        <span className="small">{info.texto}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
