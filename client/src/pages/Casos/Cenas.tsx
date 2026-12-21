// Aba "Cenas" no Dossiê do caso (issue 232): permite ao mestre preparar cenas em árvore,
// importar conjuntos prontos e revisar contagens fora da mesa ao vivo.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { ConexaoDeCena, MapaDoCaso, ResumoDaCena } from '@membrana/shared';
import { ErroDaApi, pedir } from '../../auth/api.ts';
import { EditarCena } from '../../mesa/EditarCena.tsx';
import { GrafoDeCenas } from '../../mesa/GrafoDeCenas.tsx';
import { NovaCena } from '../../mesa/NovaCena.tsx';
import { cenasEmArvore, semRecolhidas, subcenasDe } from '../../mesa/cenas.ts';
import { urlDaImagem } from '../../mesa/prontos.ts';
import {
  Async,
  BotaoDeRemover,
  Button,
  EspacoDoRemover,
  EmptyState,
  Icon,
  Segmented,
  Skeleton,
  Tag,
  cx,
  useCarga,
  useConfirmacao,
  useEnvio,
  useToast,
} from '../../ui/index.ts';

interface RespostaMapas {
  mapas: MapaDoCaso[];
  conexoes: ConexaoDeCena[];
}

type Janela = { tipo: 'nova'; paiId: string | null } | { tipo: 'editar'; cena: MapaDoCaso };

const erroTexto = (erro: unknown) =>
  erro instanceof ErroDaApi ? erro.message : 'Sem conexão. Tente de novo.';

function ResumoCena({ resumo, subcenas }: { resumo: ResumoDaCena; subcenas: number }) {
  return (
    <span className="dossie-cena-resumo small muted">
      <span className="dossie-cena-item" title="Passagens">
        <Icon name="door2" size="sm" />
        <span>
          {resumo.passagens} {resumo.passagens === 1 ? 'passagem' : 'passagens'}
        </span>
      </span>
      <span className="dossie-cena-item" title="Pontos de interesse">
        <Icon name="pin" size="sm" />
        <span>
          {resumo.pois} {resumo.pois === 1 ? 'POI' : 'POIs'}
        </span>
      </span>
      <span className="dossie-cena-item" title="NPCs">
        <Icon name="token" size="sm" />
        <span>
          {resumo.npcs} {resumo.npcs === 1 ? 'NPC' : 'NPCs'}
        </span>
      </span>
      {subcenas > 0 && (
        <span className="dossie-cena-item">
          {subcenas} {subcenas === 1 ? 'subcena' : 'subcenas'}
        </span>
      )}
    </span>
  );
}

function CenaDoDossie({
  campanhaId,
  mapa,
  nivel,
  subcenas,
  recolhida,
  aoAlternar,
  aoNovaSubcena,
  aoEditar,
  aoApagar,
}: {
  campanhaId: string;
  mapa: MapaDoCaso;
  nivel: number;
  subcenas: number;
  recolhida: boolean;
  aoAlternar: () => void;
  aoNovaSubcena: () => void;
  aoEditar: () => void;
  aoApagar: () => Promise<void>;
}) {
  const apagar = useEnvio(aoApagar);
  const { confirmar, janela } = useConfirmacao();

  return (
    <li
      className="cena-com-remover"
      style={nivel > 0 ? { paddingLeft: `${String(Math.min(nivel, 4) * 18)}px` } : undefined}
    >
      {janela}
      <div className={cx('dossie-cena', mapa.ativo && 'na-mesa')}>
        <div className="dossie-cena-linha">
          {subcenas > 0 ? (
            <button
              type="button"
              className="dossie-cena-dobra"
              aria-expanded={!recolhida}
              aria-label={`${recolhida ? 'Abrir' : 'Recolher'} as subcenas de ${mapa.nome}`}
              onClick={aoAlternar}
            >
              <Icon
                name="down"
                size="sm"
                className={cx('dossie-cena-seta', !recolhida && 'aberta')}
              />
            </button>
          ) : (
            <span className="dossie-cena-dobra" aria-hidden="true" />
          )}
          <img className="dossie-cena-mini" src={urlDaImagem(mapa.imagem)} alt="" loading="lazy" />
          <div className="dossie-cena-info">
            <div className="row wrapx dossie-cena-selos">
              <b>{mapa.nome}</b>
              {mapa.ativo && <Tag tone="green">Na mesa</Tag>}
              <Tag {...(mapa.tipo === 'exploracao' ? { tone: 'ink' as const } : {})}>
                {mapa.tipo === 'exploracao' ? 'Exploração' : 'Tático'}
              </Tag>
            </div>
            {mapa.resumo ? (
              <ResumoCena resumo={mapa.resumo} subcenas={subcenas} />
            ) : (
              <span className="small muted">
                {String(mapa.largura)} × {String(mapa.altura)} px
                {subcenas > 0 &&
                  ` · ${String(subcenas)} ${subcenas === 1 ? 'subcena' : 'subcenas'}`}
              </span>
            )}
          </div>
        </div>

        <div className="row wrapx dossie-cena-acoes">
          <Link
            className="btn sm secondary"
            to={`/campanhas/${encodeURIComponent(campanhaId)}/mesa?cena=${encodeURIComponent(mapa.id)}`}
          >
            <Icon name="play" size="sm" />
            Abrir na mesa
          </Link>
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
      {mapa.ativo ? (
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

export function CenasDoCaso({ campanhaId }: { campanhaId: string }) {
  const navigate = useNavigate();
  const avisos = useToast();
  const caminho = `/api/campanhas/${encodeURIComponent(campanhaId)}/mapas`;
  const carga = useCarga(caminho, (signal) =>
    pedir<{ mapas: MapaDoCaso[]; conexoes?: ConexaoDeCena[] }>(caminho, { signal }).then((r) => ({
      mapas: r.mapas,
      conexoes: r.conexoes ?? [],
    })),
  );

  const [janela, setJanela] = useState<Janela | null>(null);
  const [visao, setVisao] = useState<'arvore' | 'grafo'>('arvore');
  const [recolhidas, setRecolhidas] = useState<ReadonlySet<string>>(() => new Set());

  const dados: RespostaMapas =
    carga.carga.estado === 'pronto' ? carga.carga.dados : { mapas: [], conexoes: [] };

  function alternar(id: string) {
    setRecolhidas((antes) => {
      const depois = new Set(antes);
      if (!depois.delete(id)) depois.add(id);
      return depois;
    });
  }

  function irParaMesa(mapaId: string) {
    void navigate(
      `/campanhas/${encodeURIComponent(campanhaId)}/mesa?cena=${encodeURIComponent(mapaId)}`,
    );
  }

  function aoCriar(mapa: MapaDoCaso, abrirMesa: boolean): Promise<void> {
    if (mapa.paiId) {
      const paiId = mapa.paiId;
      setRecolhidas((antes) => new Set([...antes].filter((id) => id !== paiId)));
    }
    carga.recarregar();
    if (abrirMesa) {
      irParaMesa(mapa.id);
    } else {
      avisos.show({ type: 'ok', title: 'Cena salva no caso', text: mapa.nome });
    }
    return Promise.resolve();
  }

  function aoCriarConjunto(novas: MapaDoCaso[], abrirMesa: boolean): Promise<void> {
    if (novas.length === 0) return Promise.resolve();
    carga.recarregar();
    if (abrirMesa && novas[0]) {
      irParaMesa(novas[0].id);
    } else {
      avisos.show({
        type: 'ok',
        title: 'Conjunto adicionado ao caso',
        text: `${String(novas.length)} cenas prontas e conectadas.`,
      });
    }
    return Promise.resolve();
  }

  function aoEditar(mapa: MapaDoCaso) {
    carga.mudar((atual) => ({
      ...atual,
      mapas: atual.mapas.map((m) => (m.id === mapa.id ? { ...m, ...mapa } : m)),
    }));
    avisos.show({ type: 'ok', title: 'Cena salva', text: mapa.nome });
  }

  async function aoApagar(mapa: MapaDoCaso) {
    try {
      await pedir(`${caminho}/${encodeURIComponent(mapa.id)}`, { method: 'DELETE' });
      carga.recarregar();
      avisos.show({ type: 'info', title: 'Cena apagada', text: mapa.nome });
    } catch (erro) {
      avisos.show({ type: 'err', title: 'Não deu para apagar a cena', text: erroTexto(erro) });
    }
  }

  return (
    <section className="col dossie-secao dossie-cenas" aria-labelledby="dossie-cenas">
      <div className="row between wrapx" style={{ gap: 10 }}>
        <div className="col" style={{ gap: 2 }}>
          <h3 id="dossie-cenas" className="h3">
            Cenas do caso
          </h3>
          <p className="small muted">
            Organize mapas, subcenas e conjuntos prontos antes de abrir a mesa.
          </p>
        </div>
        <div className="row wrapx" style={{ gap: 8, alignItems: 'center' }}>
          {dados.mapas.length > 0 && (
            <Segmented
              label="Visão das cenas"
              value={visao}
              options={[
                { value: 'arvore', label: 'Árvore' },
                { value: 'grafo', label: 'Mapa de conexões' },
              ]}
              onChange={setVisao}
            />
          )}
          <Button
            size="sm"
            variant="primary"
            icon={<Icon name="plus" size="sm" />}
            onClick={() => {
              setJanela({ tipo: 'nova', paiId: null });
            }}
          >
            Nova cena
          </Button>
        </div>
      </div>

      {janela?.tipo === 'nova' && (
        <NovaCena
          campanhaId={campanhaId}
          cenas={dados.mapas}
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
          cenas={dados.mapas}
          aoFechar={() => {
            setJanela(null);
          }}
          aoSalvar={aoEditar}
        />
      )}

      <Async
        uso={carga}
        falha="As cenas não carregaram."
        esqueleto={<Skeleton variant="h" />}
        vazio={{
          se: (d) => d.mapas.length === 0,
          mostrar: (
            <EmptyState
              icon={<Icon name="image" size="lg" />}
              title="Nenhuma cena preparada"
              action={
                <Button
                  size="sm"
                  variant="primary"
                  icon={<Icon name="plus" size="sm" />}
                  onClick={() => {
                    setJanela({ tipo: 'nova', paiId: null });
                  }}
                >
                  Nova cena
                </Button>
              }
            >
              Crie uma cena ou importe um conjunto pronto para começar.
            </EmptyState>
          ),
        }}
      >
        {(d) =>
          visao === 'grafo' ? (
            <GrafoDeCenas
              campanhaId={campanhaId}
              cenas={d.mapas}
              conexoes={d.conexoes}
              aoAbrirCena={(cena) => {
                irParaMesa(cena.id);
              }}
              rotuloAbrir="Abrir na mesa"
              aoMudarConexoes={() => {
                carga.recarregar();
              }}
            />
          ) : (
            <ul className="col dossie-cenas-lista">
              {semRecolhidas(cenasEmArvore(d.mapas), recolhidas).map(({ cena: mapa, nivel }) => (
                <CenaDoDossie
                  key={mapa.id}
                  campanhaId={campanhaId}
                  mapa={mapa}
                  nivel={nivel}
                  subcenas={subcenasDe(d.mapas, mapa.id).length}
                  recolhida={recolhidas.has(mapa.id)}
                  aoAlternar={() => {
                    alternar(mapa.id);
                  }}
                  aoNovaSubcena={() => {
                    setJanela({ tipo: 'nova', paiId: mapa.id });
                  }}
                  aoEditar={() => {
                    setJanela({ tipo: 'editar', cena: mapa });
                  }}
                  aoApagar={() => aoApagar(mapa)}
                />
              ))}
            </ul>
          )
        }
      </Async>
    </section>
  );
}
