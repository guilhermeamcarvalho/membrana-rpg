// Ferramenta "Névoa" do mestre. Na cena inteira, uma régua de 0 a 100 diz o quanto a névoa da
// Membrana está densa, mais atalhos para os níveis comuns; enquanto o mestre arrasta, a régua segue
// a mão e o nível vai para a mesa um instante depois de parar (não um comando por pixel). Por área,
// com a ferramenta aberta o mapa vira prancheta, como no breu: o mestre desenha onde a névoa está
// (retângulo ou polígono), com a densidade escolhida, e depois ajusta ou apaga cada área.
// É sempre só visual: todos veem a mesma névoa, e nada fica escondido nem barrado por ela.
import { useEffect, useId, useRef, useState } from 'react';
import {
  NIVEL_MAXIMO_DA_NEVOA,
  type AreaDeNevoa,
  type ComandoDaMesa,
  type RespostaDoComando,
} from '@membrana/shared';
import { Button, Icon, Segmented, useConfirmacao, useToast } from '../../ui/index.ts';
import type { TracoDoBreu } from '../Breu.tsx';
import { descreverNevoa } from '../NevoaDaMembrana.tsx';

/** Quanto esperar a régua parar antes de mandar o nível. */
export const ESPERA_DA_REGUA_MS = 150;

const ATALHOS = [
  { nivel: 0, rotulo: 'Sem névoa' },
  { nivel: 30, rotulo: 'Fina' },
  { nivel: 60, rotulo: 'Densa' },
  { nivel: NIVEL_MAXIMO_DA_NEVOA, rotulo: 'Espessa' },
] as const;

/** As densidades de uma área: sem o "sem névoa" (para tirar, apaga-se a área). */
const DENSIDADES_DA_AREA = ATALHOS.filter((a) => a.nivel > 0);

/** Como desenhar a próxima área: a forma e a densidade dela. */
export interface PincelDaNevoa {
  forma: TracoDoBreu;
  nivel: number;
}

const DICAS: Record<TracoDoBreu, string> = {
  retangulo: 'Arraste no mapa para desenhar a área.',
  poligono:
    'Clique para marcar os cantos; feche no primeiro ponto, com dois cliques ou Enter. Backspace desfaz o último canto, Esc cancela.',
};

interface Props {
  nivel: number;
  areas: AreaDeNevoa[];
  /** Sem mapa na mesa, não há onde desenhar áreas (a névoa da cena vale mesmo assim). */
  temMapa: boolean;
  pincel: PincelDaNevoa;
  aoMudarPincel: (pincel: PincelDaNevoa) => void;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}

function NevoaPorArea({
  areas,
  temMapa,
  pincel,
  aoMudarPincel,
  mandar,
}: Pick<Props, 'areas' | 'temMapa' | 'pincel' | 'aoMudarPincel'> & {
  mandar: (comando: ComandoDaMesa) => void;
}) {
  const { confirmar, janela } = useConfirmacao();
  if (!temMapa) {
    return <p className="small muted">Ponha um mapa na mesa para desenhar áreas de névoa.</p>;
  }
  return (
    <>
      <Segmented<TracoDoBreu>
        label="Forma da área"
        value={pincel.forma}
        onChange={(forma) => {
          aoMudarPincel({ ...pincel, forma });
        }}
        options={[
          { value: 'retangulo', label: 'Retângulo' },
          { value: 'poligono', label: 'Polígono' },
        ]}
      />
      <div
        className="row"
        style={{ gap: 8, flexWrap: 'wrap' }}
        role="group"
        aria-label="Densidade da próxima área"
      >
        {DENSIDADES_DA_AREA.map((a) => (
          <Button
            key={a.nivel}
            size="sm"
            variant={pincel.nivel === a.nivel ? 'primary' : 'secondary'}
            aria-pressed={pincel.nivel === a.nivel}
            onClick={() => {
              aoMudarPincel({ ...pincel, nivel: a.nivel });
            }}
          >
            {a.rotulo}
          </Button>
        ))}
      </div>
      <p className="small muted" role="status">
        {DICAS[pincel.forma]} Para mover o mapa, use espaço + arrasto ou o botão do meio.
      </p>

      {areas.length > 0 && (
        <ul className="mesa-mapas" aria-label="Áreas de névoa">
          {areas.map((area, i) => {
            const nome = `Área ${String(i + 1)}`;
            return (
              <li key={area.id} className="mapa-na-lista">
                <span className="mapa-info small">
                  <b>{nome}</b>
                  <span className="muted">
                    {descreverNevoa(area.nivel)} ({area.nivel}%)
                  </span>
                </span>
                <div className="row" style={{ gap: 4 }}>
                  {DENSIDADES_DA_AREA.map((a) => (
                    <Button
                      key={a.nivel}
                      size="sm"
                      variant={area.nivel === a.nivel ? 'primary' : 'ghost'}
                      aria-pressed={area.nivel === a.nivel}
                      aria-label={`${nome}: ${a.rotulo}`}
                      onClick={() => {
                        mandar({ type: 'mist.updateArea', areaId: area.id, nivel: a.nivel });
                      }}
                    >
                      {a.rotulo}
                    </Button>
                  ))}
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Icon name="close" size="sm" />}
                    aria-label={`Apagar ${nome}`}
                    onClick={() => {
                      confirmar({
                        titulo: `Apagar a ${nome}?`,
                        mensagem: 'A área de névoa sai do mapa.',
                        rotulo: 'Apagar',
                        aoConfirmar: () => {
                          mandar({ type: 'mist.removeArea', areaId: area.id });
                        },
                      });
                    }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {areas.length > 0 && (
        <Button
          size="sm"
          onClick={() => {
            confirmar({
              titulo: 'Apagar todas as áreas?',
              mensagem: `As ${String(areas.length)} áreas de névoa saem do mapa.`,
              rotulo: 'Apagar todas',
              aoConfirmar: () => {
                mandar({ type: 'mist.removeArea', tudo: true });
              },
            });
          }}
        >
          Apagar todas as áreas
        </Button>
      )}
      {janela}
    </>
  );
}

export function FerramentaDaNevoa({ nivel, areas, temMapa, pincel, aoMudarPincel, enviar }: Props) {
  const avisos = useToast();
  const id = useId();
  const [local, setLocal] = useState(nivel);
  const pendente = useRef<{ timer: number; nivel: number } | null>(null);

  // O nível muda por outro caminho (outra aba do mestre, a volta de uma queda): a régua acompanha,
  // a não ser que o mestre esteja no meio de um ajuste.
  useEffect(() => {
    if (!pendente.current) setLocal(nivel);
  }, [nivel]);

  async function mandarComando(comando: ComandoDaMesa) {
    const r = await enviar(comando);
    if (!r.ok) avisos.show({ type: 'err', title: 'Não deu para mexer na névoa', text: r.motivo });
  }

  async function mandar(novo: number) {
    await mandarComando({ type: 'mist.set', nivel: novo });
  }

  function cancelarPendente() {
    if (!pendente.current) return null;
    window.clearTimeout(pendente.current.timer);
    const { nivel: guardado } = pendente.current;
    pendente.current = null;
    return guardado;
  }

  // Fechou o painel no meio do ajuste: o último nível ainda vai.
  useEffect(
    () => () => {
      const guardado = cancelarPendente();
      if (guardado !== null) void mandar(guardado);
    },
    // Só na saída do painel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  function aoArrastar(novo: number) {
    setLocal(novo);
    cancelarPendente();
    const timer = window.setTimeout(() => {
      pendente.current = null;
      void mandar(novo);
    }, ESPERA_DA_REGUA_MS);
    pendente.current = { timer, nivel: novo };
  }

  function irPara(novo: number) {
    cancelarPendente();
    setLocal(novo);
    void mandar(novo);
  }

  return (
    <>
      <p className="small muted">
        A névoa da Membrana: quanto mais densa, mais perto o Outro Lado está. É só visual; todos
        veem igual, e ela não esconde nada nem impede ninguém de andar. Para tapar uma área, use o
        breu.
      </p>

      <div className="col" style={{ gap: 6 }}>
        <div className="row between">
          <label className="lab" htmlFor={id}>
            Névoa da cena inteira
          </label>
          <span className="small" aria-hidden="true">
            {local}%
          </span>
        </div>
        <input
          id={id}
          className="mesa-nevoa-regua"
          type="range"
          min={0}
          max={NIVEL_MAXIMO_DA_NEVOA}
          step={1}
          value={local}
          aria-valuetext={`${String(local)}%: ${descreverNevoa(local)}`}
          onChange={(e) => {
            aoArrastar(Number(e.target.value));
          }}
        />
        <p className="small muted" role="status">
          {descreverNevoa(local)}
        </p>
      </div>

      <div
        className="row"
        style={{ gap: 8, flexWrap: 'wrap' }}
        role="group"
        aria-label="Atalhos da névoa da cena"
      >
        {ATALHOS.map((a) => (
          <Button
            key={a.nivel}
            size="sm"
            variant={local === a.nivel ? 'primary' : 'secondary'}
            aria-pressed={local === a.nivel}
            onClick={() => {
              irPara(a.nivel);
            }}
          >
            {a.rotulo}
          </Button>
        ))}
      </div>

      <div className="col" style={{ gap: 8 }}>
        <span className="lab">Névoa por área</span>
        <NevoaPorArea
          areas={areas}
          temMapa={temMapa}
          pincel={pincel}
          aoMudarPincel={aoMudarPincel}
          mandar={(comando) => void mandarComando(comando)}
        />
      </div>
    </>
  );
}
