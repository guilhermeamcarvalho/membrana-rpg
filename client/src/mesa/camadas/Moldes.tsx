// Os moldes de área no mapa (issue 238): o círculo da granada e o cone da mina, as formas do livro. Todos
// veem; quem pôs (ou o mestre) clica na etiqueta para dar nome, resolver ou tirar. Os tokens que o
// molde pega ganham um anel tracejado. O molde que está sendo arrastado aparece aqui também.
import { Circle, Group, Label, Layer, Tag, Text, Wedge } from 'react-konva';
import {
  alvosNaArea,
  ANGULO_DO_CONE,
  type MoldeDeArea,
  type MoldeNaMesa,
  type TokenNaMesa,
} from '@membrana/shared';
import { cores } from '../cores.ts';
import { ancoraDoMolde, textoDoMolde } from '../moldes.ts';
import { raioDoToken } from '../Tokens.tsx';

const GRAUS = 180 / Math.PI;

function FormaDoMolde({
  molde,
  tipo,
  celula,
}: {
  molde: MoldeDeArea;
  tipo?: MoldeNaMesa['tipo'];
  celula: number;
}) {
  const c = cores();
  if (tipo === 'fumaca' && molde.forma === 'circulo') {
    const r = molde.raio * celula;
    return (
      <Group listening={false}>
        <Circle
          x={molde.centro.x}
          y={molde.centro.y}
          radius={r}
          fill={c.bg}
          opacity={0.78}
          stroke={c['line-3']}
          strokeWidth={1.5}
          dash={[8, 6]}
          strokeScaleEnabled={false}
        />
        <Circle
          x={molde.centro.x}
          y={molde.centro.y}
          radius={r * 0.72}
          fill={c['panel-glass']}
          opacity={0.45}
          stroke={c['line-3']}
          strokeWidth={1}
          dash={[4, 8]}
          strokeScaleEnabled={false}
        />
      </Group>
    );
  }
  const estilo = {
    fill: c['map-area'],
    stroke: c['map-area-linha'],
    strokeWidth: 1.5,
    dash: [8, 5],
    strokeScaleEnabled: false,
    listening: false,
  };
  if (molde.forma === 'circulo') {
    return (
      <Circle x={molde.centro.x} y={molde.centro.y} radius={molde.raio * celula} {...estilo} />
    );
  }
  const abertura = ANGULO_DO_CONE * GRAUS;
  return (
    <Wedge
      x={molde.origem.x}
      y={molde.origem.y}
      radius={molde.comprimento * celula}
      angle={abertura}
      rotation={molde.direcao * GRAUS - abertura / 2}
      {...estilo}
    />
  );
}

function AneisDosAlvos({
  molde,
  tokens,
  celula,
}: {
  molde: MoldeDeArea;
  tokens: readonly TokenNaMesa[];
  celula: number;
}) {
  const c = cores();
  const atingidos = new Set(alvosNaArea(molde, tokens, celula));
  return (
    <>
      {tokens
        .filter((t) => atingidos.has(t.id))
        .map((t) => (
          <Circle
            key={t.id}
            x={t.x}
            y={t.y}
            radius={raioDoToken(t, celula) + Math.max(4, celula * 0.12)}
            stroke={c['red-hi']}
            strokeWidth={2.5}
            dash={[4, 4]}
            strokeScaleEnabled={false}
            listening={false}
          />
        ))}
    </>
  );
}

function Etiqueta({
  molde,
  texto,
  celula,
  escala,
  aoClicar,
}: {
  molde: MoldeDeArea;
  texto: string;
  celula: number;
  escala: number;
  aoClicar?: (() => void) | undefined;
}) {
  const c = cores();
  const ancora = ancoraDoMolde(molde, celula);
  const inv = 1 / Math.max(0.1, escala);
  const clicavel = Boolean(aoClicar);
  return (
    <Label
      x={ancora.x}
      y={ancora.y}
      scaleX={inv}
      scaleY={inv}
      listening={clicavel}
      {...(aoClicar && {
        onClick: aoClicar,
        onTap: aoClicar,
        onMouseEnter: (e) => {
          const palco = e.target.getStage();
          if (palco) palco.container().style.cursor = 'pointer';
        },
        onMouseLeave: (e) => {
          const palco = e.target.getStage();
          if (palco) palco.container().style.cursor = '';
        },
      })}
    >
      <Tag
        fill={c.bg}
        stroke={c['map-area-linha']}
        strokeWidth={1}
        cornerRadius={4}
        pointerDirection="down"
        pointerWidth={6}
        pointerHeight={5}
      />
      <Text text={texto} fontSize={11} fontStyle="bold" fill={c.text} padding={5} />
    </Label>
  );
}

interface PropsDosMoldes {
  moldes: readonly MoldeNaMesa[];
  /** O molde que o arrasto está desenhando agora, ainda só nesta tela. */
  emDesenho: MoldeDeArea | null;
  tokens: readonly TokenNaMesa[];
  celula: number;
}

/** As formas e os anéis dos alvos, embaixo dos tokens. */
export function CamadaDosMoldes({ moldes, emDesenho, tokens, celula }: PropsDosMoldes) {
  if (celula <= 0 || (moldes.length === 0 && !emDesenho)) return null;
  const itens = [
    ...moldes.map((m) => ({ id: m.id, molde: m.molde, tipo: m.tipo })),
    ...(emDesenho ? [{ id: 'novo', molde: emDesenho, tipo: undefined }] : []),
  ];
  return (
    <Layer listening={false}>
      {itens.map(({ id, molde, tipo }) => (
        <Group key={id}>
          <FormaDoMolde molde={molde} tipo={tipo} celula={celula} />
          {tipo !== 'fumaca' && <AneisDosAlvos molde={molde} tokens={tokens} celula={celula} />}
        </Group>
      ))}
    </Layer>
  );
}

function rotuloDoMolde(m: MoldeNaMesa, rodada: number | null | undefined): string {
  const base = m.nome ?? textoDoMolde(m.molde);
  if (m.tipo === 'fumaca' && m.ateRodada !== undefined && rodada) {
    const restantes = Math.max(1, m.ateRodada - rodada + 1);
    return `${base} · ${String(restantes)} ${restantes === 1 ? 'rodada' : 'rodadas'}`;
  }
  return base;
}

/** As etiquetas, por cima dos tokens: a de quem pôs (ou do mestre) abre o molde. */
export function CamadaDasEtiquetasDosMoldes({
  moldes,
  emDesenho,
  tokens,
  celula,
  escala,
  meuId,
  mestre,
  rodada,
  aoAbrirMolde,
}: PropsDosMoldes & {
  escala: number;
  meuId: string;
  mestre: boolean;
  rodada?: number | null | undefined;
  aoAbrirMolde?: ((moldeId: string) => void) | undefined;
}) {
  if (celula <= 0 || (moldes.length === 0 && !emDesenho)) return null;
  return (
    <Layer>
      {moldes.map((m) => (
        <Etiqueta
          key={m.id}
          molde={m.molde}
          texto={rotuloDoMolde(m, rodada)}
          celula={celula}
          escala={escala}
          aoClicar={
            aoAbrirMolde && (mestre || m.autorId === meuId)
              ? () => {
                  aoAbrirMolde(m.id);
                }
              : undefined
          }
        />
      ))}
      {emDesenho && (
        <Etiqueta
          molde={emDesenho}
          texto={`${textoDoMolde(emDesenho)} · ${String(alvosNaArea(emDesenho, tokens, celula).length)} no alcance`}
          celula={celula}
          escala={escala}
        />
      )}
    </Layer>
  );
}
