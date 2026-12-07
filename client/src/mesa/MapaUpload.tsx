// Ferramenta "Mapa e grade" do mestre (RF-14): envia mapas, troca o mapa da mesa (para todos ao
// mesmo tempo, pelo comando `map.activate`), apaga os que não estão na mesa e ajusta a grade.
import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import {
  LIMITE_DO_MAPA_ENVIADO,
  MAPAS_PRONTOS,
  opacidadeDaGrade,
  type ComandoDaMesa,
  type GradeDoMapa,
  type MapaDoCaso,
  type MapaNaMesa,
  type RespostaDoComando,
} from '@membrana/shared';
import { ErroDaApi, pedir } from '../auth/api.ts';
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

/** O mesmo aviso do servidor (artboard Componentes), dado antes de enviar 20 MB à toa. */
export const AVISO_DE_MAPA_GRANDE = 'Mapa acima de 20 MB. Reduza para 4096 px.';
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
  naMesa,
  aoUsar,
  aoApagar,
}: {
  mapa: MapaDoCaso;
  naMesa: boolean;
  aoUsar: () => Promise<void>;
  aoApagar: () => Promise<void>;
}) {
  const usar = useEnvio(aoUsar);
  const apagar = useEnvio(aoApagar);
  const { confirmar, janela } = useConfirmacao();
  return (
    <li className="mapa-na-lista">
      {janela}
      <img className="mapa-miniatura" src={urlDaImagem(mapa.imagem)} alt="" loading="lazy" />
      <div className="mapa-info">
        <b title={mapa.nome}>{mapa.nome}</b>
        <div className="small muted">
          {mapa.largura} × {mapa.altura} px{naMesa && ' · na mesa'}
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

function MapaPronto({
  pronto,
  aoUsar,
}: {
  pronto: (typeof MAPAS_PRONTOS)[number];
  aoUsar: () => Promise<void>;
}) {
  const usar = useEnvio(aoUsar);
  return (
    <li className="mapa-pronto">
      <img src={urlDaImagem(pronto.id)} alt="" loading="lazy" />
      <div className="mapa-info">
        <b title={pronto.nome}>{pronto.nome}</b>
        <div className="small muted">{pronto.descricao}</div>
      </div>
      <Button
        size="sm"
        loading={usar.enviando}
        aria-label={`Usar o mapa ${pronto.nome}`}
        onClick={() => void usar.enviar()}
      >
        Usar
      </Button>
    </li>
  );
}

export function MapaUpload({ campanhaId, mapaNaMesa, enviar }: Props) {
  const avisos = useToast();
  const arquivo = useRef<HTMLInputElement>(null);
  const caminho = `/api/campanhas/${encodeURIComponent(campanhaId)}/mapas`;
  const mapas = useCarga(caminho, (signal) =>
    pedir<{ mapas: MapaDoCaso[] }>(caminho, { signal }).then((r) => r.mapas),
  );

  const envio = useEnvio(async (escolhido: File) => {
    if (escolhido.size > LIMITE_DO_MAPA_ENVIADO) {
      avisos.show({ type: 'err', title: 'Mapa grande demais', text: AVISO_DE_MAPA_GRANDE });
      return;
    }
    const corpo = new FormData();
    corpo.append('arquivo', escolhido);
    try {
      const { mapa } = await pedir<{ mapa: MapaDoCaso }>(caminho, { method: 'POST', body: corpo });
      mapas.mudar((lista) => [mapa, ...lista]);
      avisos.show({ type: 'ok', title: 'Mapa enviado', text: mapa.nome });
    } catch (erro) {
      avisos.show({ type: 'err', title: 'Não deu para enviar o mapa', text: mensagem(erro) });
    }
  });

  async function usar(mapa: MapaDoCaso) {
    const r = await enviar({ type: 'map.activate', mapaId: mapa.id });
    if (!r.ok) avisos.show({ type: 'err', title: 'Não deu para trocar o mapa', text: r.motivo });
  }

  /** Mapa pronto (RF-14): entra no caso (ou volta, se já estava) e vai para a mesa. */
  async function usarPronto(id: string) {
    let mapa: MapaDoCaso;
    try {
      ({ mapa } = await pedir<{ mapa: MapaDoCaso }>(`${caminho}/prontos`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id }),
      }));
    } catch (erro) {
      avisos.show({ type: 'err', title: 'Não deu para usar o mapa', text: mensagem(erro) });
      return;
    }
    mapas.mudar((lista) => (lista.some((m) => m.id === mapa.id) ? lista : [mapa, ...lista]));
    await usar(mapa);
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
      <div className="col" style={{ gap: 8 }}>
        <input
          ref={arquivo}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          hidden
          aria-label="Arquivo do mapa"
          onChange={(e) => {
            const escolhido = e.target.files?.[0];
            e.target.value = '';
            if (escolhido) void envio.enviar(escolhido);
          }}
        />
        <Button
          variant="primary"
          icon={<Icon name="upload" size="sm" />}
          loading={envio.enviando}
          onClick={() => arquivo.current?.click()}
        >
          Enviar mapa
        </Button>
        <p className="small muted">JPG, PNG ou WebP até 20 MB. Fica com até 4096 px.</p>
      </div>

      {mapaNaMesa && <Grade key={mapaNaMesa.id} mapa={mapaNaMesa} enviar={enviar} />}

      <section aria-label="Mapas do caso" className="col" style={{ gap: 8 }}>
        <span className="lab">Mapas do caso</span>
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
            mostrar: <p className="small muted">Nenhum mapa ainda. Envie o primeiro.</p>,
          }}
        >
          {(lista) => (
            <ul className="mesa-mapas">
              {lista.map((mapa) => (
                <MapaNaLista
                  key={mapa.id}
                  mapa={mapa}
                  naMesa={mapaNaMesa?.id === mapa.id}
                  aoUsar={() => usar(mapa)}
                  aoApagar={() => apagar(mapa)}
                />
              ))}
            </ul>
          )}
        </Async>
      </section>

      <section aria-label="Mapas prontos" className="col" style={{ gap: 8 }}>
        <span className="lab">Mapas prontos</span>
        <ul className="mesa-mapas">
          {MAPAS_PRONTOS.map((pronto) => (
            <MapaPronto key={pronto.id} pronto={pronto} aoUsar={() => usarPronto(pronto.id)} />
          ))}
        </ul>
      </section>
    </div>
  );
}
