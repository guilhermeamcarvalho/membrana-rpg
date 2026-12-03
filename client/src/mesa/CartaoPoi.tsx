// Cartão flutuante do ponto de interesse (artboard 10 · Mesa, #84, #85, #86, issue 194):
// escolhe a perícia antes de agir (mostrando o dado do jogador nela), avisa quando não há mais
// nada a descobrir naquela perícia, mostra Investigar, Examinar, Interagir e Desafio de acesso,
// e agrupa as informações descobertas por perícia.
import { useState } from 'react';
import {
  dadoEfetivo,
  faces,
  PERICIAS_OP2,
  TENTATIVAS_MAXIMAS_PADRAO,
  type ComandoDaMesa,
  type Dado,
  type FichaOp2,
  type Papel,
  type PericiaOp2,
  type Personagem,
  type PoiNaMesa,
  type PoiParaJogador,
  type RespostaDoComando,
} from '@membrana/shared';
import { pedir } from '../auth/api.ts';
import { Button, cx, Icon, Input, Tag, useCarga, useToast } from '../ui/index.ts';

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

function agruparDescobertas(poi: PoiNaMesa | PoiParaJogador) {
  const descobertas = poi.informacoes.filter(
    (info): info is InfoDescoberta => info.descoberta === true,
  );
  const ordem: string[] = [];
  for (const p of poi.pericias) {
    if (!ordem.includes(p.periciaId)) ordem.push(p.periciaId);
  }
  for (const info of descobertas) {
    if (!ordem.includes(info.periciaId)) ordem.push(info.periciaId);
  }
  return ordem
    .map((periciaId) => ({
      periciaId,
      itens: descobertas.filter((info) => info.periciaId === periciaId),
    }))
    .filter((grupo) => grupo.itens.length > 0);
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
  const [interagindo, setInteragindo] = useState(false);
  const [textoInteracao, setTextoInteracao] = useState('');
  const [enviando, setEnviando] = useState(false);

  const urlFicha =
    fichaExterna === undefined && meuPersonagemId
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

  const mestre = papel === 'mestre';
  const estadoDesafio = poi.estadoDesafio ?? null;
  const travado = Boolean(estadoDesafio?.travado);
  const periciaAtiva = poi.pericias.some((p) => p.periciaId === pericia)
    ? pericia
    : (poi.pericias[0]?.periciaId ?? '');
  const periciaNome = periciaAtiva ? rotuloPericia(periciaAtiva) : '';
  const dadoDa = (id: string): Dado | null =>
    fichaAtiva && ehPericiaOp2(id) ? dadoEfetivo(fichaAtiva, id) : null;
  const dadoEscolhido = dadoDa(periciaAtiva);
  const esgotada = periciaEsgotada(poi, periciaAtiva);

  const gruposDescobertos = agruparDescobertas(poi);
  const escondidas = poi.informacoes.filter((i) => !i.descoberta);
  const ocultas = escondidas.length;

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

  return (
    <div
      className="card cartao-poi"
      role="dialog"
      aria-label={`Ponto ${String(poi.numero)}: ${poi.nome}`}
    >
      <div className="cartao-poi-topo">
        <Tag tone={ocultas === 0 && poi.informacoes.length > 0 ? 'green' : 'red'}>{poi.numero}</Tag>
        <div className="grow col" style={{ gap: 2 }}>
          <b className="cartao-poi-titulo">{poi.nome}</b>
          {poi.descricao && <p className="doc small cartao-poi-desc">{poi.descricao}</p>}
        </div>
        <Button
          size="sm"
          variant="ghost"
          icon={<Icon name="close" size="sm" />}
          aria-label="Fechar ponto de interesse"
          onClick={aoFechar}
        />
      </div>

      <div className="col cartao-poi-corpo">
        {travado && (
          <div className="row between cartao-poi-travado" role="status">
            <span className="small">
              Ponto travado ({estadoDesafio?.tentativasUsadas}/{estadoDesafio?.tentativasMaximas}{' '}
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
                Nada mais a descobrir com esta perícia — examinar vai falhar e custar 1 PD.
              </div>
            )}
          </div>
        )}

        <div className="col" style={{ gap: 8 }}>
          <button
            type="button"
            className="opt red"
            disabled={enviando || travado || !periciaAtiva}
            onClick={() =>
              void disparar({
                type: 'poi.investigate',
                poiId: poi.id,
                modo: 'investigar',
                periciaId: periciaAtiva,
                ...(meuPersonagemId && { personagemId: meuPersonagemId }),
              })
            }
          >
            <b>Investigar</b>
            <span>
              {periciaAtiva
                ? dadoEscolhido
                  ? `${periciaNome} (${dadoEscolhido}) · libera até DT ${String(faces(dadoEscolhido))} sem rolar`
                  : `${periciaNome} · recebe o que o dado alcança (sem rolar)`
                : 'Nenhuma perícia disponível neste ponto'}
            </span>
          </button>

          <button
            type="button"
            className="opt"
            disabled={enviando || travado || !periciaAtiva}
            onClick={() =>
              void disparar({
                type: 'poi.investigate',
                poiId: poi.id,
                modo: 'examinar',
                periciaId: periciaAtiva,
                ...(meuPersonagemId && { personagemId: meuPersonagemId }),
              })
            }
          >
            <b>Examinar</b>
            <span>
              {periciaAtiva
                ? dadoEscolhido
                  ? `${periciaNome} (${dadoEscolhido}) · rola o teste (−1 PD se não achar nada novo)`
                  : `${periciaNome} · custa 1 PD se não houver nada novo`
                : 'Nenhuma perícia disponível neste ponto'}
            </span>
          </button>

          <button
            type="button"
            className="opt"
            disabled={enviando || travado}
            onClick={() => {
              setInteragindo((v) => !v);
            }}
          >
            <b>Interagir</b>
            <span>Descreva a ação; o mestre decide o teste</span>
          </button>

          {interagindo && (
            <form
              className="row"
              style={{ gap: 6 }}
              onSubmit={(e) => {
                e.preventDefault();
                const limpo = textoInteracao.trim();
                if (!limpo) return;
                void disparar({
                  type: 'poi.investigate',
                  poiId: poi.id,
                  modo: 'interagir',
                  texto: limpo,
                }).then((ok) => {
                  if (ok) {
                    setTextoInteracao('');
                    setInteragindo(false);
                  }
                });
              }}
            >
              <Input
                aria-label="Descrever interação"
                placeholder="Ex.: Forço a gaveta com o pé de cabra…"
                value={textoInteracao}
                onChange={(e) => {
                  setTextoInteracao(e.target.value);
                }}
              />
              <Button type="submit" size="sm" variant="primary" disabled={enviando}>
                Enviar
              </Button>
            </form>
          )}

          {poi.desafio && (
            <button
              type="button"
              className="opt"
              disabled={enviando || travado || Boolean(estadoDesafio?.resolvido)}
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
                {estadoDesafio?.resolvido
                  ? 'Resolvido'
                  : `${prefixoDt(dtDe(poi.desafio))}${
                      poi.desafio.tipo === 'arrombar' ? '−1 PV por tentativa · ' : ''
                    }${String(estadoDesafio?.tentativasUsadas ?? 0)}/${String(
                      estadoDesafio?.tentativasMaximas ?? TENTATIVAS_MAXIMAS_PADRAO,
                    )} tentativas`}
              </span>
            </button>
          )}
        </div>

        {poi.informacoes.length > 0 && (
          <div className="col" style={{ gap: 8 }}>
            <div className="row small muted">
              <Icon name="lock" size="sm" />
              <span>
                {ocultas > 0
                  ? `${String(ocultas)} ${ocultas === 1 ? 'informação ainda escondida' : 'informações ainda escondidas'}`
                  : 'Todas as informações descobertas'}
              </span>
            </div>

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
                    {dtDe(info, 'nivel') !== undefined && (
                      <span className="small muted">{prefixoDt(dtDe(info, 'nivel'))}</span>
                    )}
                    <span className="small">{info.texto}</span>
                  </div>
                ))}
              </div>
            ))}

            {escondidas.map((info) => (
              <div key={info.id} className="poi-tarja" aria-label="Informação oculta">
                <Icon name="lock" size="sm" />
                <span className="small">
                  {'periciaId' in info && `${rotuloPericia(info.periciaId)} · `}
                  {prefixoDt(dtDe(info, 'nivel'))}informação escondida
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
