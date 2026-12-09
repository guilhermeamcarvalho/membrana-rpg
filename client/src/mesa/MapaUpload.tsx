// Ferramenta "Mapa e grade" do mestre (RF-14): cria cenas pelo modal "+ Nova cena" (issue 229), troca o
// mapa da mesa (para todos ao mesmo tempo, pelo comando `map.activate`), apaga os que não estão na
// mesa e ajusta a grade. As cenas aparecem em árvore, as de dentro recuadas.
import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import {
  opacidadeDaGrade,
  type ComandoDaMesa,
  type GradeDoMapa,
  type MapaDoCaso,
  type MapaNaMesa,
  type RespostaDoComando,
} from '@membrana/shared';
import { ErroDaApi, pedir } from '../auth/api.ts';
import { cenasEmArvore } from './cenas.ts';
import { NovaCena } from './NovaCena.tsx';
import { urlDaImagem } from './prontos.ts';
import {
  Async,
  Button,
  Field,
  Icon,
  Input,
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
  naMesa,
  aoUsar,
  aoApagar,
}: {
  mapa: MapaDoCaso;
  /** Profundidade na árvore de cenas: 0 na raiz. */
  nivel: number;
  naMesa: boolean;
  aoUsar: () => Promise<void>;
  aoApagar: () => Promise<void>;
}) {
  const usar = useEnvio(aoUsar);
  const apagar = useEnvio(aoApagar);
  const { confirmar, janela } = useConfirmacao();
  return (
    <li
      className="mapa-na-lista"
      style={nivel > 0 ? { paddingLeft: `${String(Math.min(nivel, 4) * 14)}px` } : undefined}
    >
      {janela}
      <img className="mapa-miniatura" src={urlDaImagem(mapa.imagem)} alt="" loading="lazy" />
      <div className="mapa-info">
        <b title={mapa.nome}>{mapa.nome}</b>
        <div className="small muted">
          {mapa.tipo === 'exploracao'
            ? 'Exploração'
            : `${String(mapa.largura)} × ${String(mapa.altura)} px`}
          {naMesa && ' · na mesa'}
        </div>
      </div>
      {!naMesa && (
        <div className="row" style={{ gap: 4 }}>
          <Button size="sm" loading={usar.enviando} onClick={() => void usar.enviar()}>
            Usar
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name="trash" size="sm" />}
            aria-label={`Apagar ${mapa.nome}`}
            loading={apagar.enviando}
            onClick={() => {
              confirmar({
                titulo: `Apagar ${mapa.nome}?`,
                mensagem: 'O mapa sai da lista do caso, com a imagem.',
                rotulo: 'Apagar',
                aoConfirmar: () => apagar.enviar(),
              });
            }}
          />
        </div>
      )}
    </li>
  );
}

export function MapaUpload({ campanhaId, mapaNaMesa, enviar }: Props) {
  const avisos = useToast();
  const caminho = `/api/campanhas/${encodeURIComponent(campanhaId)}/mapas`;
  const mapas = useCarga(caminho, (signal) =>
    pedir<{ mapas: MapaDoCaso[] }>(caminho, { signal }).then((r) => r.mapas),
  );

  const [novaCena, setNovaCena] = useState(false);

  async function usar(mapa: MapaDoCaso) {
    const r = await enviar({ type: 'map.activate', mapaId: mapa.id });
    if (!r.ok) avisos.show({ type: 'err', title: 'Não deu para trocar o mapa', text: r.motivo });
  }

  /** Cena criada no modal: entra na lista e, se pedido, vai para a mesa. */
  async function aoCriar(mapa: MapaDoCaso, irParaMesa: boolean) {
    mapas.mudar((lista) => [mapa, ...lista]);
    if (irParaMesa) {
      await usar(mapa);
    } else {
      avisos.show({ type: 'ok', title: 'Cena salva no caso', text: mapa.nome });
    }
  }

  async function apagar(mapa: MapaDoCaso) {
    try {
      await pedir(`${caminho}/${encodeURIComponent(mapa.id)}`, { method: 'DELETE' });
      mapas.mudar((lista) => lista.filter((m) => m.id !== mapa.id));
      avisos.show({ type: 'info', title: 'Mapa apagado', text: mapa.nome });
    } catch (erro) {
      avisos.show({ type: 'err', title: 'Não deu para apagar o mapa', text: mensagem(erro) });
    }
  }

  return (
    <div className="col" style={{ gap: 18 }}>
      <Button
        variant="primary"
        icon={<Icon name="plus" size="sm" />}
        onClick={() => {
          setNovaCena(true);
        }}
      >
        Nova cena
      </Button>
      {novaCena && (
        <NovaCena
          campanhaId={campanhaId}
          cenas={mapas.carga.estado === 'pronto' ? mapas.carga.dados : []}
          aoFechar={() => {
            setNovaCena(false);
          }}
          aoCriar={aoCriar}
        />
      )}

      {mapaNaMesa && <Grade key={mapaNaMesa.id} mapa={mapaNaMesa} enviar={enviar} />}

      <section aria-label="Cenas do caso" className="col" style={{ gap: 8 }}>
        <span className="lab">Cenas do caso</span>
        <Async
          uso={mapas}
          falha="Os mapas não carregaram."
          esqueleto={
            <div className="col">
              <Skeleton variant="h" />
              <Skeleton variant="h" />
            </div>
          }
          vazio={{
            se: (lista) => lista.length === 0,
            mostrar: <p className="small muted">Nenhuma cena ainda. Crie a primeira.</p>,
          }}
        >
          {(lista) => (
            <ul className="mesa-mapas">
              {cenasEmArvore(lista).map(({ cena: mapa, nivel }) => (
                <MapaNaLista
                  key={mapa.id}
                  mapa={mapa}
                  nivel={nivel}
                  naMesa={mapaNaMesa?.id === mapa.id}
                  aoUsar={() => usar(mapa)}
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
