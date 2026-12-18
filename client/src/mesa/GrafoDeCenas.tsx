// Mapa de conexões entre cenas (issue 232): cartões HTML + SVG leve, usado tanto na aba Cenas do
// Dossiê quanto na ferramenta de Mapa dentro da Mesa.
import { useId, useState } from 'react';
import type { ConexaoDeCena, MapaDoCaso } from '@membrana/shared';
import { ErroDaApi, pedir } from '../auth/api.ts';
import { Button, Checkbox, Field, Icon, Input, Select, Tag, cx, useToast } from '../ui/index.ts';
import {
  ALTURA_NO,
  LARGURA_NO,
  agruparArestas,
  caminhoDaAresta,
  posicionarGrafo,
} from './layoutDoGrafo.ts';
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
}

const textoErro = (erro: unknown) =>
  erro instanceof ErroDaApi ? erro.message : 'Sem conexão. Tente de novo.';

export function GrafoDeCenas({
  campanhaId,
  cenas,
  conexoes,
  cenaAtivaId,
  aoAbrirCena,
  rotuloAbrir = 'Abrir na mesa',
  aoMudarConexoes,
}: GrafoDeCenasProps) {
  const avisos = useToast();
  const idBase = useId();
  const [selecionadaId, setSelecionadaId] = useState<string | null>(null);
  const [deId, setDeId] = useState<string>(() => cenas[0]?.id ?? '');
  const [paraId, setParaId] = useState<string>(() => cenas[1]?.id ?? '');
  const [rotulo, setRotulo] = useState('');
  const [bidirecional, setBidirecional] = useState(true);
  const [oculto, setOculto] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const idsValidos = new Set(cenas.map((c) => c.id));
  const layout = posicionarGrafo(cenas);
  const nosPorId = new Map(layout.nos.map((n) => [n.cena.id, n]));
  const arestas = agruparArestas(conexoes, idsValidos);
  const nomesPorId = new Map(cenas.map((c) => [c.id, c.nome]));

  const ativaId =
    cenaAtivaId !== undefined ? cenaAtivaId : (cenas.find((c) => c.ativo)?.id ?? null);
  const efetivaSelecionada =
    selecionadaId && idsValidos.has(selecionadaId)
      ? selecionadaId
      : (ativaId ?? cenas[0]?.id ?? null);
  const cenaSelecionada = efetivaSelecionada
    ? (cenas.find((c) => c.id === efetivaSelecionada) ?? null)
    : null;

  const origemForm = idsValidos.has(deId) ? deId : (cenas[0]?.id ?? '');
  const destinosPossiveis = cenas.filter((c) => c.id !== origemForm);
  const destinoForm =
    destinosPossiveis.find((c) => c.id === paraId)?.id ?? destinosPossiveis[0]?.id ?? '';

  const passagensDaCena = cenaSelecionada
    ? conexoes.filter(
        (c) =>
          (c.origemMapaId === cenaSelecionada.id || c.destinoMapaId === cenaSelecionada.id) &&
          idsValidos.has(c.origemMapaId) &&
          idsValidos.has(c.destinoMapaId),
      )
    : [];

  async function conectar() {
    if (!origemForm || !destinoForm || origemForm === destinoForm || ocupado) return;
    setOcupado(true);
    try {
      await pedir(
        `/api/campanhas/${encodeURIComponent(campanhaId)}/mapas/${encodeURIComponent(origemForm)}/passagens`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            destinoMapaId: destinoForm,
            ...(rotulo.trim() && { rotulo: rotulo.trim() }),
            bidirecional,
            oculto,
          }),
        },
      );
      setRotulo('');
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

  if (cenas.length === 0) {
    return <p className="small muted">Nenhuma cena cadastrada neste caso.</p>;
  }

  const mNormal = `${idBase}-seta`;
  const mAtiva = `${idBase}-seta-ativa`;
  const mTrancada = `${idBase}-seta-trancada`;

  return (
    <div className="col grafo-cenas">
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
        <div className="grafo-area" style={{ width: layout.largura, height: layout.altura }}>
          <svg
            className="grafo-linhas"
            viewBox={`0 0 ${String(layout.largura)} ${String(layout.altura)}`}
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
              const { d } = caminhoDaAresta(noDe, noPara);
              const ligadaASelecionada =
                efetivaSelecionada === a.de || efetivaSelecionada === a.para;
              const markerId = a.trancada ? mTrancada : ligadaASelecionada ? mAtiva : mNormal;
              const direcao = a.bidirecional ? 'Bidirecional' : 'Mão única';
              const descricao = `${nomesPorId.get(a.de) ?? ''} → ${nomesPorId.get(a.para) ?? ''}: ${direcao}${a.trancada ? ', trancada' : ''}${a.oculta ? ', oculta' : ''}`;
              return (
                <path
                  key={a.chave}
                  d={d}
                  aria-label={descricao}
                  className={cx(
                    'grafo-linha',
                    ligadaASelecionada && 'ativa',
                    a.trancada && 'trancada',
                    a.oculta && 'oculta',
                  )}
                  markerEnd={`url(#${markerId})`}
                  markerStart={a.bidirecional ? `url(#${markerId})` : undefined}
                />
              );
            })}
          </svg>

          {arestas.map((a) => {
            if (!a.trancada && !a.oculta) return null;
            const noDe = nosPorId.get(a.de);
            const noPara = nosPorId.get(a.para);
            if (!noDe || !noPara) return null;
            const { mx, my } = caminhoDaAresta(noDe, noPara);
            const estado = [
              a.bidirecional ? 'Bidirecional' : 'Mão única',
              a.trancada ? 'trancada' : null,
              a.oculta ? 'oculta' : null,
            ]
              .filter(Boolean)
              .join(', ');
            return (
              <span
                key={`selo-${a.chave}`}
                className={cx('grafo-selo-aresta', a.trancada && 'trancada')}
                style={{ left: mx, top: my }}
                aria-label={`${a.rotulo} (${estado})`}
                title={`${a.rotulo} (${estado})`}
              >
                {a.trancada && <Icon name="lock" size="sm" />}
                {a.oculta && <Icon name="eyeoff" size="sm" />}
              </span>
            );
          })}

          {layout.nos.map(({ cena, x, y }) => {
            const naMesa = cena.id === ativaId;
            const selecionada = cena.id === efetivaSelecionada;
            return (
              <button
                key={cena.id}
                type="button"
                className={cx('grafo-no', naMesa && 'na-mesa', selecionada && 'selecionada')}
                style={{ left: x, top: y, width: LARGURA_NO, height: ALTURA_NO }}
                aria-pressed={selecionada}
                onClick={() => {
                  setSelecionadaId(cena.id);
                }}
              >
                <img src={urlDaImagem(cena.imagem)} alt="" loading="lazy" />
                <span className="grafo-no-rodape">
                  <b className="grafo-no-nome" title={cena.nome}>
                    {cena.nome}
                  </b>
                  {naMesa && <Tag tone="green">Na mesa</Tag>}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {cenaSelecionada && (
        <div
          className="col grafo-detalhe"
          role="region"
          aria-label={`Passagens de ${cenaSelecionada.nome}`}
        >
          <div className="row between wrapx" style={{ gap: 8 }}>
            <div className="row wrapx" style={{ gap: 8, alignItems: 'center' }}>
              <b>{cenaSelecionada.nome}</b>
              <Tag {...(cenaSelecionada.tipo === 'exploracao' ? { tone: 'ink' as const } : {})}>
                {cenaSelecionada.tipo === 'exploracao' ? 'Exploração' : 'Tático'}
              </Tag>
            </div>
            <Button
              size="sm"
              variant="primary"
              icon={<Icon name="play" size="sm" />}
              onClick={() => void aoAbrirCena(cenaSelecionada)}
            >
              {rotuloAbrir}
            </Button>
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
                      <span className="small">
                        {saindo ? `→ ${outraNome}` : `← de ${outraNome}`}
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
          )}
        </div>
      )}

      {cenas.length >= 2 && (
        <form
          className="col grafo-form"
          aria-label="Nova conexão entre cenas"
          onSubmit={(e) => {
            e.preventDefault();
            void conectar();
          }}
        >
          <span className="lab">Conectar cenas pelo grafo</span>
          <div className="grafo-form-campos">
            <Field label="De">
              <Select
                value={origemForm}
                onChange={(e) => {
                  setDeId(e.target.value);
                }}
              >
                {cenas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Para">
              <Select
                value={destinoForm}
                onChange={(e) => {
                  setParaId(e.target.value);
                }}
              >
                {destinosPossiveis.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Rótulo (opcional)">
              <Input
                value={rotulo}
                maxLength={60}
                placeholder={nomesPorId.get(destinoForm) ?? 'Passagem'}
                onChange={(e) => {
                  setRotulo(e.target.value);
                }}
              />
            </Field>
          </div>
          <div className="row between wrapx" style={{ gap: 10 }}>
            <div className="row wrapx" style={{ gap: 12 }}>
              <Checkbox
                label="Ida e volta"
                checked={bidirecional}
                onChange={(e) => {
                  setBidirecional(e.target.checked);
                }}
              />
              <Checkbox
                label="Oculta dos jogadores"
                checked={oculto}
                onChange={(e) => {
                  setOculto(e.target.checked);
                }}
              />
            </div>
            <Button
              type="submit"
              size="sm"
              variant="secondary"
              loading={ocupado}
              disabled={!origemForm || !destinoForm || origemForm === destinoForm}
            >
              Conectar cenas
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
