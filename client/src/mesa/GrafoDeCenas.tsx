// Mapa mental de conexões entre cenas (issue 232): cartões arrastáveis + curvas Bézier SVG,
// usado na aba Cenas do Dossiê e na ferramenta de Mapa dentro da Mesa.
import { type PointerEvent as ReactPointerEvent, useEffect, useId, useRef, useState } from 'react';
import type { ConexaoDeCena, MapaDoCaso, Membro } from '@membrana/shared';
import { ErroDaApi, pedir } from '../auth/api.ts';
import { Button, Checkbox, Icon, Input, Tag, cx, useToast } from '../ui/index.ts';
import {
  ALTURA_NO,
  LARGURA_NO,
  type MapaPosicoes,
  type PosicaoNo,
  acharNoNoPonto,
  agruparArestas,
  caminhoDaAresta,
  caminhoParaPonto,
  posicionarGrafo,
} from './layoutDoGrafo.ts';
import { JogadoresNaCena } from './GrupoDividido.tsx';
import { urlDaImagem } from './prontos.ts';
import './grafo-de-cenas.css';

export interface GrafoDeCenasProps {
  campanhaId: string;
  cenas: readonly MapaDoCaso[];
  conexoes: readonly ConexaoDeCena[];
  /** Cena em destaque como ativa na mesa; omitido usa `cena.ativo`. */
  cenaAtivaId?: string | null;
  aoAbrirCena: (cena: MapaDoCaso) => void | Promise<void>;
  rotuloAbrir?: string;
  aoMudarConexoes: () => void;
  /** Grupo dividido (issue 233): os jogadores em cada cena, pelo id do mapa. */
  jogadoresPorCena?: ReadonlyMap<string, readonly Membro[]>;
}

type SelecaoGrafo = { tipo: 'cena'; id: string } | { tipo: 'aresta'; chave: string };

interface FioAtivo {
  origemId: string;
  x: number;
  y: number;
  alvoId: string | null;
  arrastando: boolean;
}

const LIMIAR_ARRASTE = 6;
const CHAVE_STORAGE = (campanhaId: string) => `membrana.grafo.pos.${campanhaId}`;
const CHAVE_ROTULOS = (campanhaId: string) => `membrana.grafo.rotulos.${campanhaId}`;

const textoErro = (erro: unknown) =>
  erro instanceof ErroDaApi ? erro.message : 'Sem conexão. Tente de novo.';

function carregarPosicoes(chave: string): MapaPosicoes {
  try {
    const bruto = window.localStorage.getItem(chave);
    if (!bruto) return {};
    const parsed: unknown = JSON.parse(bruto);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const limpo: Record<string, { x: number; y: number }> = {};
    for (const [id, valor] of Object.entries(parsed)) {
      if (!valor || typeof valor !== 'object' || Array.isArray(valor)) continue;
      const obj = valor as Record<string, unknown>;
      const x = obj['x'];
      const y = obj['y'];
      if (
        typeof x === 'number' &&
        typeof y === 'number' &&
        Number.isFinite(x) &&
        Number.isFinite(y)
      ) {
        limpo[id] = { x, y };
      }
    }
    return limpo;
  } catch {
    return {};
  }
}

function salvarPosicoes(chave: string, posicoes: MapaPosicoes) {
  try {
    if (Object.keys(posicoes).length === 0) {
      window.localStorage.removeItem(chave);
    } else {
      window.localStorage.setItem(chave, JSON.stringify(posicoes));
    }
  } catch {
    // Armazenamento indisponível não impede o uso do grafo.
  }
}

export function GrafoDeCenas({
  campanhaId,
  cenas,
  conexoes,
  cenaAtivaId,
  aoAbrirCena,
  rotuloAbrir = 'Abrir na mesa',
  aoMudarConexoes,
  jogadoresPorCena,
}: GrafoDeCenasProps) {
  const avisos = useToast();
  const idBase = useId();
  const areaRef = useRef<HTMLDivElement>(null);
  const suprimirProximoClickRef = useRef(false);

  const [selecao, setSelecao] = useState<SelecaoGrafo | null>(null);
  const [conectandoDeId, setConectandoDeId] = useState<string | null>(null);
  const [rotulo, setRotulo] = useState('');
  const [oculto, setOculto] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const [posicoesPorCampanha, setPosicoesPorCampanha] = useState<Record<string, MapaPosicoes>>(
    () => ({
      [campanhaId]: carregarPosicoes(CHAVE_STORAGE(campanhaId)),
    }),
  );
  const [rotulosPorCampanha, setRotulosPorCampanha] = useState<Record<string, MapaPosicoes>>(
    () => ({
      [campanhaId]: carregarPosicoes(CHAVE_ROTULOS(campanhaId)),
    }),
  );
  const [arrasteNo, setArrasteNo] = useState<{ id: string; x: number; y: number } | null>(null);
  const [arrasteRotulo, setArrasteRotulo] = useState<{
    chave: string;
    x: number;
    y: number;
  } | null>(null);
  const [fioAtivo, setFioAtivo] = useState<FioAtivo | null>(null);

  const posicoesSalvas =
    posicoesPorCampanha[campanhaId] ?? carregarPosicoes(CHAVE_STORAGE(campanhaId));
  const posicoesEfetivas: MapaPosicoes = arrasteNo
    ? { ...posicoesSalvas, [arrasteNo.id]: { x: arrasteNo.x, y: arrasteNo.y } }
    : posicoesSalvas;
  const rotulosSalvos =
    rotulosPorCampanha[campanhaId] ?? carregarPosicoes(CHAVE_ROTULOS(campanhaId));
  const rotulosEfetivos: MapaPosicoes = arrasteRotulo
    ? { ...rotulosSalvos, [arrasteRotulo.chave]: { x: arrasteRotulo.x, y: arrasteRotulo.y } }
    : rotulosSalvos;
  const temPersonalizacao =
    Object.keys(posicoesSalvas).length > 0 || Object.keys(rotulosSalvos).length > 0;

  const idsValidos = new Set(cenas.map((c) => c.id));
  const nomesPorId = new Map(cenas.map((c) => [c.id, c.nome]));
  const layout = posicionarGrafo(cenas, conexoes, posicoesEfetivas);
  const nosPorId = new Map(layout.nos.map((n) => [n.cena.id, n]));
  const arestas = agruparArestas(conexoes, idsValidos, nomesPorId);
  let larguraArea = layout.largura;
  let alturaArea = layout.altura;
  for (const pos of Object.values(rotulosEfetivos)) {
    larguraArea = Math.max(larguraArea, pos.x + 116);
    alturaArea = Math.max(alturaArea, pos.y + 36);
  }

  const ativaId =
    cenaAtivaId !== undefined ? cenaAtivaId : (cenas.find((c) => c.ativo)?.id ?? null);

  const arestaSelecionada =
    selecao?.tipo === 'aresta' ? (arestas.find((a) => a.chave === selecao.chave) ?? null) : null;

  const efetivaCenaId =
    selecao?.tipo === 'cena' && idsValidos.has(selecao.id)
      ? selecao.id
      : (ativaId ?? cenas[0]?.id ?? null);
  const cenaSelecionada =
    !arestaSelecionada && efetivaCenaId
      ? (cenas.find((c) => c.id === efetivaCenaId) ?? null)
      : null;

  const origemModoClique = conectandoDeId && idsValidos.has(conectandoDeId) ? conectandoDeId : null;
  const nomeOrigemModoClique = origemModoClique ? (nomesPorId.get(origemModoClique) ?? '') : '';

  const passagensDaCena = cenaSelecionada
    ? conexoes.filter(
        (c) =>
          (c.origemMapaId === cenaSelecionada.id || c.destinoMapaId === cenaSelecionada.id) &&
          idsValidos.has(c.origemMapaId) &&
          idsValidos.has(c.destinoMapaId),
      )
    : [];

  useEffect(() => {
    if (!origemModoClique) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConectandoDeId(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [origemModoClique]);

  function agendarLimpezaSupressao() {
    suprimirProximoClickRef.current = true;
    window.setTimeout(() => {
      suprimirProximoClickRef.current = false;
    }, 0);
  }

  function atualizarPosicoesSalvas(proximas: MapaPosicoes) {
    setPosicoesPorCampanha((prev) => ({ ...prev, [campanhaId]: proximas }));
    salvarPosicoes(CHAVE_STORAGE(campanhaId), proximas);
  }

  function atualizarRotulosSalvos(proximos: MapaPosicoes) {
    setRotulosPorCampanha((prev) => ({ ...prev, [campanhaId]: proximos }));
    salvarPosicoes(CHAVE_ROTULOS(campanhaId), proximos);
  }

  async function criarConexao(origemId: string, destinoId: string) {
    if (!origemId || !destinoId || origemId === destinoId || ocupado) return;
    setOcupado(true);
    try {
      await pedir(
        `/api/campanhas/${encodeURIComponent(campanhaId)}/mapas/${encodeURIComponent(origemId)}/passagens`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            destinoMapaId: destinoId,
            ...(rotulo.trim() && { rotulo: rotulo.trim() }),
            bidirecional: false,
            oculto,
          }),
        },
      );
      setRotulo('');
      setConectandoDeId(null);
      avisos.show({ type: 'ok', title: 'Conexão criada entre as cenas' });
      aoMudarConexoes();
    } catch (erro) {
      avisos.show({ type: 'err', title: 'Não deu para conectar', text: textoErro(erro) });
    } finally {
      setOcupado(false);
    }
  }

  async function remover(passagem: ConexaoDeCena) {
    if (ocupado) return;
    setOcupado(true);
    try {
      await pedir(
        `/api/campanhas/${encodeURIComponent(campanhaId)}/mapas/${encodeURIComponent(passagem.origemMapaId)}/passagens/${encodeURIComponent(passagem.id)}`,
        { method: 'DELETE' },
      );
      avisos.show({ type: 'info', title: 'Passagem removida', text: passagem.rotulo });
      aoMudarConexoes();
    } catch (erro) {
      avisos.show({ type: 'err', title: 'Não deu para remover', text: textoErro(erro) });
    } finally {
      setOcupado(false);
    }
  }

  async function desconectarAresta(passagens: readonly ConexaoDeCena[]) {
    if (ocupado || passagens.length === 0) return;
    setOcupado(true);
    try {
      for (const passagem of passagens) {
        await pedir(
          `/api/campanhas/${encodeURIComponent(campanhaId)}/mapas/${encodeURIComponent(passagem.origemMapaId)}/passagens/${encodeURIComponent(passagem.id)}`,
          { method: 'DELETE' },
        );
      }
      setSelecao(null);
      avisos.show({ type: 'info', title: 'Conexão removida' });
      aoMudarConexoes();
    } catch (erro) {
      avisos.show({ type: 'err', title: 'Não deu para remover', text: textoErro(erro) });
    } finally {
      setOcupado(false);
    }
  }

  function pontoNaArea(clientX: number, clientY: number): { x: number; y: number } {
    const rect = areaRef.current?.getBoundingClientRect();
    return {
      x: clientX - (rect?.left ?? 0),
      y: clientY - (rect?.top ?? 0),
    };
  }

  function iniciarArrasteNo(e: ReactPointerEvent<HTMLButtonElement>, no: PosicaoNo) {
    if (e.button !== 0) return;
    const inicioClientX = e.clientX;
    const inicioClientY = e.clientY;
    const inicioX = no.x;
    const inicioY = no.y;
    let arrastando = false;

    const aoMover = (ev: PointerEvent) => {
      const dx = ev.clientX - inicioClientX;
      const dy = ev.clientY - inicioClientY;
      if (!arrastando && Math.hypot(dx, dy) < LIMIAR_ARRASTE) return;
      arrastando = true;
      setArrasteNo({
        id: no.cena.id,
        x: Math.max(16, Math.round(inicioX + dx)),
        y: Math.max(16, Math.round(inicioY + dy)),
      });
    };

    const encerrar = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', aoMover);
      window.removeEventListener('pointerup', encerrar);
      window.removeEventListener('pointercancel', encerrar);
      if (!arrastando) return;
      agendarLimpezaSupressao();
      const dx = ev.clientX - inicioClientX;
      const dy = ev.clientY - inicioClientY;
      const finalX = Math.max(16, Math.round(inicioX + dx));
      const finalY = Math.max(16, Math.round(inicioY + dy));
      setArrasteNo(null);
      atualizarPosicoesSalvas({ ...posicoesSalvas, [no.cena.id]: { x: finalX, y: finalY } });
    };

    window.addEventListener('pointermove', aoMover);
    window.addEventListener('pointerup', encerrar);
    window.addEventListener('pointercancel', encerrar);
  }

  function iniciarArrasteRotulo(
    e: ReactPointerEvent<HTMLButtonElement>,
    chave: string,
    fallbackX: number,
    fallbackY: number,
  ) {
    if (e.button !== 0) return;
    e.stopPropagation();
    const existente = rotulosSalvos[chave];
    const areaRect = areaRef.current?.getBoundingClientRect();
    const elRect = e.currentTarget.getBoundingClientRect();
    const inicioX = existente
      ? existente.x
      : areaRect && elRect.width > 0
        ? Math.round(elRect.left + elRect.width / 2 - areaRect.left)
        : fallbackX;
    const inicioY = existente
      ? existente.y
      : areaRect && elRect.height > 0
        ? Math.round(elRect.top + elRect.height / 2 - areaRect.top)
        : fallbackY;

    const inicioClientX = e.clientX;
    const inicioClientY = e.clientY;
    let arrastando = false;

    const aoMover = (ev: PointerEvent) => {
      const dx = ev.clientX - inicioClientX;
      const dy = ev.clientY - inicioClientY;
      if (!arrastando && Math.hypot(dx, dy) < LIMIAR_ARRASTE) return;
      arrastando = true;
      setArrasteRotulo({
        chave,
        x: Math.max(24, Math.round(inicioX + dx)),
        y: Math.max(16, Math.round(inicioY + dy)),
      });
    };

    const encerrar = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', aoMover);
      window.removeEventListener('pointerup', encerrar);
      window.removeEventListener('pointercancel', encerrar);
      if (!arrastando) return;
      agendarLimpezaSupressao();
      const dx = ev.clientX - inicioClientX;
      const dy = ev.clientY - inicioClientY;
      const finalX = Math.max(24, Math.round(inicioX + dx));
      const finalY = Math.max(16, Math.round(inicioY + dy));
      setArrasteRotulo(null);
      atualizarRotulosSalvos({ ...rotulosSalvos, [chave]: { x: finalX, y: finalY } });
    };

    window.addEventListener('pointermove', aoMover);
    window.addEventListener('pointerup', encerrar);
    window.addEventListener('pointercancel', encerrar);
  }

  function iniciarFio(e: ReactPointerEvent<HTMLButtonElement>, no: PosicaoNo) {
    if (e.button !== 0 || ocupado) return;
    e.stopPropagation();
    const inicioClientX = e.clientX;
    const inicioClientY = e.clientY;
    let arrastando = false;
    const nosFixos = layout.nos;

    const aoMover = (ev: PointerEvent) => {
      const dx = ev.clientX - inicioClientX;
      const dy = ev.clientY - inicioClientY;
      if (!arrastando && Math.hypot(dx, dy) < LIMIAR_ARRASTE) return;
      arrastando = true;
      const ponto = pontoNaArea(ev.clientX, ev.clientY);
      const alvo = acharNoNoPonto(nosFixos, ponto, no.cena.id);
      setFioAtivo({
        origemId: no.cena.id,
        x: ponto.x,
        y: ponto.y,
        alvoId: alvo?.cena.id ?? null,
        arrastando: true,
      });
    };

    const encerrar = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', aoMover);
      window.removeEventListener('pointerup', encerrar);
      window.removeEventListener('pointercancel', encerrar);
      setFioAtivo(null);
      if (!arrastando) return;
      agendarLimpezaSupressao();
      const ponto = pontoNaArea(ev.clientX, ev.clientY);
      const alvo = acharNoNoPonto(nosFixos, ponto, no.cena.id);
      if (alvo) {
        void criarConexao(no.cena.id, alvo.cena.id);
      }
    };

    window.addEventListener('pointermove', aoMover);
    window.addEventListener('pointerup', encerrar);
    window.addEventListener('pointercancel', encerrar);
  }

  function clicarCartao(cenaId: string) {
    if (suprimirProximoClickRef.current) {
      suprimirProximoClickRef.current = false;
      return;
    }
    if (origemModoClique) {
      if (origemModoClique === cenaId) {
        setConectandoDeId(null);
        return;
      }
      void criarConexao(origemModoClique, cenaId);
      return;
    }
    setSelecao({ tipo: 'cena', id: cenaId });
  }

  function clicarConector(cenaId: string) {
    if (suprimirProximoClickRef.current) {
      suprimirProximoClickRef.current = false;
      return;
    }
    if (origemModoClique === cenaId) {
      setConectandoDeId(null);
      return;
    }
    setConectandoDeId(cenaId);
    setSelecao({ tipo: 'cena', id: cenaId });
  }

  if (cenas.length === 0) {
    return <p className="small muted">Nenhuma cena cadastrada neste caso.</p>;
  }

  const mNormal = `${idBase}-seta`;
  const mAtiva = `${idBase}-seta-ativa`;
  const mTrancada = `${idBase}-seta-trancada`;
  const noOrigemFio = fioAtivo ? (nosPorId.get(fioAtivo.origemId) ?? null) : null;
  const noAlvoFio = fioAtivo?.alvoId ? (nosPorId.get(fioAtivo.alvoId) ?? null) : null;

  return (
    <div className="col grafo-cenas">
      <div className="grafo-barra">
        <div className={cx('grafo-barra-dica', origemModoClique && 'ativa')}>
          {origemModoClique ? (
            <>
              <span>
                Conectando a partir de <b>{nomeOrigemModoClique}</b> — clique na cena de destino
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setConectandoDeId(null);
                }}
              >
                Cancelar
              </Button>
            </>
          ) : (
            <span className="small muted">
              {cenas.length >= 2
                ? 'Puxe o + de uma cena até outra para ligar (puxe de volta para ida e volta), ou arraste os cartões.'
                : 'Arraste o cartão para posicionar ou crie outra cena para conectar.'}
            </span>
          )}
        </div>

        {temPersonalizacao && (
          <div className="grafo-barra-controles">
            <Button
              size="sm"
              variant="ghost"
              icon={<Icon name="refresh" size="sm" />}
              onClick={() => {
                atualizarPosicoesSalvas({});
                atualizarRotulosSalvos({});
              }}
            >
              Reorganizar
            </Button>
          </div>
        )}
      </div>

      <div className="row wrapx grafo-legenda" aria-label="Legenda do mapa de conexões">
        <span className="grafo-legenda-item">←→ Bidirecional / → Mão única</span>
        <span className="grafo-legenda-item">
          <Icon name="lock" size="sm" /> Trancada
        </span>
        <span className="grafo-legenda-item">
          <Icon name="eyeoff" size="sm" /> Oculta (tracejada)
        </span>
      </div>

      <div className="grafo-palco" role="region" aria-label="Mapa de conexões entre cenas">
        <div
          ref={areaRef}
          className="grafo-area"
          style={{ width: larguraArea, height: alturaArea }}
        >
          <svg
            className="grafo-linhas"
            viewBox={`0 0 ${String(larguraArea)} ${String(alturaArea)}`}
          >
            <defs>
              {[
                { id: mNormal, cls: 'grafo-seta' },
                { id: mAtiva, cls: 'grafo-seta ativa' },
                { id: mTrancada, cls: 'grafo-seta trancada' },
              ].map((m) => (
                <marker
                  key={m.id}
                  id={m.id}
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" className={m.cls} />
                </marker>
              ))}
            </defs>

            {arestas.map((a) => {
              const noDe = nosPorId.get(a.de);
              const noPara = nosPorId.get(a.para);
              if (!noDe || !noPara) return null;
              const { d, mx, my } = caminhoDaAresta(noDe, noPara);
              const posRotulo = rotulosEfetivos[a.chave];
              const longeDaLinha = posRotulo && Math.hypot(posRotulo.x - mx, posRotulo.y - my) > 28;
              const selecionadaPelaAresta = arestaSelecionada?.chave === a.chave;
              const ligadaACena =
                !arestaSelecionada && (efetivaCenaId === a.de || efetivaCenaId === a.para);
              const ativa = selecionadaPelaAresta || ligadaACena;
              const markerId = a.trancada ? mTrancada : ativa ? mAtiva : mNormal;
              const direcao = a.bidirecional ? 'Bidirecional' : 'Mão única';
              const descricao = `${nomesPorId.get(a.de) ?? ''} → ${nomesPorId.get(a.para) ?? ''}: ${direcao}${a.trancada ? ', trancada' : ''}${a.oculta ? ', oculta' : ''}`;
              return (
                <g key={a.chave}>
                  {longeDaLinha && (
                    <line
                      x1={mx}
                      y1={my}
                      x2={posRotulo.x}
                      y2={posRotulo.y}
                      className="grafo-guia-rotulo"
                    />
                  )}
                  <path
                    d={d}
                    className="grafo-linha-alvo"
                    onClick={() => {
                      setSelecao({ tipo: 'aresta', chave: a.chave });
                    }}
                  />
                  <path
                    d={d}
                    aria-label={descricao}
                    className={cx(
                      'grafo-linha',
                      ativa && 'ativa',
                      a.trancada && 'trancada',
                      a.oculta && 'oculta',
                    )}
                    markerEnd={`url(#${markerId})`}
                    markerStart={a.bidirecional ? `url(#${markerId})` : undefined}
                  />
                </g>
              );
            })}

            {fioAtivo?.arrastando && noOrigemFio && (
              <path
                d={
                  noAlvoFio
                    ? caminhoDaAresta(noOrigemFio, noAlvoFio).d
                    : caminhoParaPonto(noOrigemFio, { x: fioAtivo.x, y: fioAtivo.y })
                }
                className="grafo-linha previa"
                markerEnd={`url(#${mAtiva})`}
              />
            )}
          </svg>

          {arestas.map((a) => {
            const noDe = nosPorId.get(a.de);
            const noPara = nosPorId.get(a.para);
            if (!noDe || !noPara) return null;
            const { rotuloX, rotuloY, posicaoRotulo } = caminhoDaAresta(noDe, noPara);
            const posCustom = rotulosEfetivos[a.chave];
            const arrastandoEsteRotulo = arrasteRotulo?.chave === a.chave;
            const estado = [
              a.bidirecional ? 'Bidirecional' : 'Mão única',
              a.trancada ? 'trancada' : null,
              a.oculta ? 'oculta' : null,
            ]
              .filter(Boolean)
              .join(', ');
            const selecionadaPelaAresta = arestaSelecionada?.chave === a.chave;
            const temSetaNoRotulo = a.rotulo.includes('→') || a.rotulo.includes('←→');
            return (
              <button
                key={`selo-${a.chave}`}
                type="button"
                className={cx(
                  'grafo-selo-aresta',
                  posCustom ? 'custom' : posicaoRotulo,
                  arrastandoEsteRotulo && 'arrastando',
                  a.trancada && 'trancada',
                  selecionadaPelaAresta && 'selecionada',
                )}
                style={{
                  left: posCustom ? posCustom.x : rotuloX,
                  top: posCustom ? posCustom.y : rotuloY,
                }}
                aria-label={`${a.rotulo} (${estado})`}
                aria-pressed={selecionadaPelaAresta}
                title={`${a.rotulo} (${estado}) — arraste para mover ou clique para gerenciar`}
                onPointerDown={(e) => {
                  iniciarArrasteRotulo(e, a.chave, rotuloX, rotuloY);
                }}
                onClick={() => {
                  if (suprimirProximoClickRef.current) {
                    suprimirProximoClickRef.current = false;
                    return;
                  }
                  setSelecao({ tipo: 'aresta', chave: a.chave });
                }}
              >
                {!temSetaNoRotulo && <span aria-hidden="true">{a.bidirecional ? '←→' : '→'}</span>}
                {a.trancada && <Icon name="lock" size="sm" />}
                {a.oculta && <Icon name="eyeoff" size="sm" />}
                <span className="grafo-selo-rotulo">{a.rotulo}</span>
              </button>
            );
          })}

          {layout.nos.map((no) => {
            const { cena, x, y } = no;
            const naMesa = cena.id === ativaId;
            const selecionada = !arestaSelecionada && cena.id === efetivaCenaId;
            const arrastandoEste = arrasteNo?.id === cena.id;
            const ehOrigemConexao = origemModoClique === cena.id || fioAtivo?.origemId === cena.id;
            const destinoPorClique = Boolean(origemModoClique && origemModoClique !== cena.id);
            const destinoPorFio = Boolean(
              fioAtivo?.arrastando && fioAtivo.origemId !== cena.id && fioAtivo.alvoId === cena.id,
            );

            return (
              <div
                key={cena.id}
                className="grafo-no-wrap"
                style={{ left: x, top: y, width: LARGURA_NO, height: ALTURA_NO }}
              >
                <button
                  type="button"
                  className={cx(
                    'grafo-no',
                    naMesa && 'na-mesa',
                    selecionada && 'selecionada',
                    arrastandoEste && 'arrastando',
                    ehOrigemConexao && 'origem-conexao',
                    destinoPorClique && 'destino-disponivel',
                    destinoPorFio && 'alvo-conexao',
                  )}
                  aria-pressed={selecionada}
                  onPointerDown={(e) => {
                    iniciarArrasteNo(e, no);
                  }}
                  onClick={() => {
                    clicarCartao(cena.id);
                  }}
                >
                  <img src={urlDaImagem(cena.imagem)} alt="" loading="lazy" draggable={false} />
                  <span className="grafo-no-rodape">
                    <b className="grafo-no-nome" title={cena.nome}>
                      {cena.nome}
                    </b>
                    {naMesa && <Tag tone="green">Na mesa</Tag>}
                    <JogadoresNaCena jogadores={jogadoresPorCena?.get(cena.id) ?? []} />
                  </span>
                  {(destinoPorFio || destinoPorClique) && (
                    <span className="grafo-dica-alvo">
                      {destinoPorFio ? 'Soltar para ligar' : 'Conectar aqui'}
                    </span>
                  )}
                </button>
                {cenas.length >= 2 && (
                  <button
                    type="button"
                    className={cx('grafo-conector', ehOrigemConexao && 'ativo')}
                    aria-label={`Conectar ${cena.nome} a outra cena`}
                    title="Arraste até outra cena ou clique para conectar"
                    disabled={ocupado}
                    onPointerDown={(e) => {
                      iniciarFio(e, no);
                    }}
                    onClick={() => {
                      clicarConector(cena.id);
                    }}
                  >
                    <Icon name="plus" size="sm" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {cenas.length >= 2 && (
        <div className="grafo-nova-conexao" role="region" aria-label="Opções da próxima conexão">
          <span className="lab">Próxima conexão</span>
          <div className="grafo-nova-conexao-campos">
            <div className="grafo-rotulo-input">
              <Input
                value={rotulo}
                maxLength={60}
                aria-label="Rótulo da próxima conexão (opcional)"
                placeholder={
                  origemModoClique
                    ? `Automático (${nomeOrigemModoClique} → Destino)`
                    : 'Automático (Origem → Destino)'
                }
                onChange={(e) => {
                  setRotulo(e.target.value);
                }}
              />
            </div>
            <Checkbox
              label="Oculta"
              checked={oculto}
              onChange={(e) => {
                setOculto(e.target.checked);
              }}
            />
          </div>
        </div>
      )}

      {arestaSelecionada && (
        <div
          className="col grafo-detalhe"
          role="region"
          aria-label={`Conexão ${nomesPorId.get(arestaSelecionada.de) ?? ''} → ${nomesPorId.get(arestaSelecionada.para) ?? ''}`}
        >
          <div className="row between wrapx" style={{ gap: 8 }}>
            <div className="row wrapx" style={{ gap: 8, alignItems: 'center' }}>
              <b>
                {nomesPorId.get(arestaSelecionada.de) ?? ''}{' '}
                {arestaSelecionada.bidirecional ? '←→' : '→'}{' '}
                {nomesPorId.get(arestaSelecionada.para) ?? ''}
              </b>
              {arestaSelecionada.trancada && <Tag tone="gold">Trancada</Tag>}
              {arestaSelecionada.oculta && <Tag tone="ink">Oculta</Tag>}
            </div>
            <div className="row wrapx" style={{ gap: 6 }}>
              <Button
                size="sm"
                variant="danger"
                icon={<Icon name="trash" size="sm" />}
                loading={ocupado}
                onClick={() => void desconectarAresta(arestaSelecionada.passagens)}
              >
                Desconectar
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSelecao(null);
                }}
              >
                Fechar
              </Button>
            </div>
          </div>

          <ul className="col grafo-passagens">
            {arestaSelecionada.passagens.map((p) => {
              const deNome = nomesPorId.get(p.origemMapaId) ?? '';
              const paraNome = nomesPorId.get(p.destinoMapaId) ?? '';
              return (
                <li key={p.id} className="grafo-passagem">
                  <div className="row wrapx" style={{ gap: 6, alignItems: 'center' }}>
                    <span className="small">
                      {deNome} → {paraNome}
                    </span>
                    <span className="small muted">({p.rotulo})</span>
                    {p.trancada && <Tag tone="gold">Trancada</Tag>}
                    {p.oculto && <Tag tone="ink">Oculta</Tag>}
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Icon name="trash" size="sm" />}
                    aria-label={`Remover passagem ${p.rotulo}`}
                    disabled={ocupado}
                    onClick={() => void remover(p)}
                  >
                    Remover
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {cenaSelecionada && (
        <div
          className="col grafo-detalhe"
          role="region"
          aria-label={`Passagens de ${cenaSelecionada.nome}`}
        >
          <div className="row between wrapx" style={{ gap: 8 }}>
            <div className="col" style={{ gap: 4 }}>
              <div className="row wrapx" style={{ gap: 8, alignItems: 'center' }}>
                <b>{cenaSelecionada.nome}</b>
                <Tag {...(cenaSelecionada.tipo === 'exploracao' ? { tone: 'ink' as const } : {})}>
                  {cenaSelecionada.tipo === 'exploracao' ? 'Exploração' : 'Tático'}
                </Tag>
              </div>
              {cenaSelecionada.resumo && (
                <div className="grafo-detalhe-resumo small muted">
                  <span className="grafo-detalhe-item" title="Passagens">
                    <Icon name="door2" size="sm" />
                    <span>
                      {cenaSelecionada.resumo.passagens}{' '}
                      {cenaSelecionada.resumo.passagens === 1 ? 'passagem' : 'passagens'}
                    </span>
                  </span>
                  <span className="grafo-detalhe-item" title="Pontos de interesse">
                    <Icon name="pin" size="sm" />
                    <span>
                      {cenaSelecionada.resumo.pois}{' '}
                      {cenaSelecionada.resumo.pois === 1 ? 'POI' : 'POIs'}
                    </span>
                  </span>
                  <span className="grafo-detalhe-item" title="NPCs">
                    <Icon name="token" size="sm" />
                    <span>
                      {cenaSelecionada.resumo.npcs}{' '}
                      {cenaSelecionada.resumo.npcs === 1 ? 'NPC' : 'NPCs'}
                    </span>
                  </span>
                </div>
              )}
            </div>
            <div className="row wrapx" style={{ gap: 6 }}>
              {cenas.length >= 2 && (
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<Icon name="link" size="sm" />}
                  onClick={() => {
                    setConectandoDeId(cenaSelecionada.id);
                  }}
                >
                  Conectar
                </Button>
              )}
              <Button
                size="sm"
                variant="primary"
                icon={<Icon name="play" size="sm" />}
                onClick={() => void aoAbrirCena(cenaSelecionada)}
              >
                {rotuloAbrir}
              </Button>
            </div>
          </div>

          {passagensDaCena.length === 0 ? (
            <p className="small muted">Nenhuma passagem ligando esta cena ainda.</p>
          ) : (
            <ul className="col grafo-passagens">
              {passagensDaCena.map((p) => {
                const saindo = p.origemMapaId === cenaSelecionada.id;
                const outraId = saindo ? p.destinoMapaId : p.origemMapaId;
                const outraNome = nomesPorId.get(outraId) ?? 'Outra cena';
                return (
                  <li key={p.id} className="grafo-passagem">
                    <div className="row wrapx" style={{ gap: 6, alignItems: 'center' }}>
                      {p.rotulo.includes('→') ? (
                        <span className="small">{p.rotulo}</span>
                      ) : (
                        <>
                          <span className="small">
                            {saindo ? `→ ${outraNome}` : `← de ${outraNome}`}
                          </span>
                          <span className="small muted">({p.rotulo})</span>
                        </>
                      )}
                      {p.trancada && <Tag tone="gold">Trancada</Tag>}
                      {p.oculto && <Tag tone="ink">Oculta</Tag>}
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<Icon name="trash" size="sm" />}
                      aria-label={`Remover passagem ${p.rotulo}`}
                      disabled={ocupado}
                      onClick={() => void remover(p)}
                    >
                      Remover
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
