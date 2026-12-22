// Camadas que só mostram: salas (só o mestre recebe) e pistas. As ferramentas delas chegam na
// Fase 3. Tokens e props, que se arrastam, ficam em Tokens.tsx e Props.tsx.
import { memo, useEffect, useRef, useState } from 'react';
import type Konva from 'konva';
import { Group, Image, Layer, Line, Path, Rect, Text, Transformer } from 'react-konva';
import type {
  PistaNaMesa,
  PistaParaJogador,
  PoiNaMesa,
  PoiParaJogador,
  SalaNaMesa,
  TokenNaMesa,
} from '@membrana/shared';
import { cores } from '../cores.ts';
import { marcadorDoPoi } from '../poiDoNpc.ts';
import { useImagem } from '../useImagem.ts';
import { MarcadorDePoi } from './MarcadorDePoi.tsx';

/* ---------- Salas (só o mestre recebe) ---------- */

export const CamadaDeSalas = memo(function CamadaDeSalas({
  salas,
  salaDestacadaId = null,
  salaHoverId = null,
}: {
  salas: SalaNaMesa[];
  salaDestacadaId?: string | null;
  salaHoverId?: string | null;
}) {
  const c = cores();
  if (salas.length === 0) return null;
  return (
    <Layer listening={false}>
      {salas.map((sala) => {
        const destacada = sala.id === salaDestacadaId;
        const hover = !destacada && sala.id === salaHoverId;
        const fill = destacada
          ? 'rgba(220, 38, 38, 0.16)'
          : hover
            ? 'rgba(220, 38, 38, 0.08)'
            : undefined;
        return (
          <Group key={sala.id}>
            <Line
              points={sala.area.flatMap((p) => [p.x, p.y])}
              closed
              {...(fill && { fill })}
              stroke={destacada ? c['red-hi'] : hover ? c['map-ouro'] : c['map-room']}
              strokeWidth={destacada ? 3 : hover ? 2 : 1}
              strokeScaleEnabled={false}
            />
            {sala.area[0] && (
              <Text
                x={sala.area[0].x + 8}
                y={sala.area[0].y + 8}
                text={sala.nome.toUpperCase()}
                fill={destacada ? c['red-hi'] : hover ? c['map-ouro'] : c['map-texto']}
                fontStyle="bold"
                fontSize={14}
              />
            )}
          </Group>
        );
      })}
    </Layer>
  );
});

/* ---------- Pistas (#87, #88; artboards 10 e 11) ---------- */

const CAMINHO_ICONE_PISTA = 'M6 3h9l4 4v14H6z M15 3v4h4 M9 12h7 M9 16h5';

function definirCursor(
  alvo: { getStage: () => { container: () => HTMLElement } | null },
  cursor: string,
) {
  const container = alvo.getStage()?.container();
  if (container) container.style.cursor = cursor;
}

function MarcadorDePista({
  pista,
  interativo,
  arrastavel,
  aoSelecionar,
  aoAbrirPista,
  aoMoverPista,
  aoRedimensionarPista,
}: {
  pista: PistaNaMesa | PistaParaJogador;
  interativo: boolean;
  arrastavel: boolean;
  aoSelecionar?: ((pistaId: string) => void) | undefined;
  aoAbrirPista?: ((pistaId: string) => void) | undefined;
  aoMoverPista?: ((pistaId: string, ponto: { x: number; y: number }) => void) | undefined;
  aoRedimensionarPista?:
    ((pistaId: string, dados: { x: number; y: number; tamanho: number }) => void) | undefined;
}) {
  const c = cores();
  const oculta = 'visivel' in pista && !pista.visivel;
  const anexo = 'imagem' in pista ? (pista.imagem ?? null) : null;
  const foto = useImagem(anexo);
  const tamanho = pista.tamanho ?? 1;

  return (
    <Group
      id={pista.id}
      x={pista.x}
      y={pista.y}
      scaleX={tamanho}
      scaleY={tamanho}
      opacity={oculta ? 0.55 : 1}
      draggable={arrastavel}
      listening={interativo || arrastavel}
      onMouseEnter={(e) => {
        if (arrastavel) definirCursor(e.target, 'grab');
        else if (interativo) definirCursor(e.target, 'pointer');
      }}
      onMouseLeave={(e) => {
        definirCursor(e.target, '');
      }}
      onDragStart={(e) => {
        if (arrastavel) {
          aoSelecionar?.(pista.id);
          definirCursor(e.target, 'grabbing');
        }
      }}
      onDragEnd={(e) => {
        if (!arrastavel) return;
        definirCursor(e.target, 'grab');
        aoMoverPista?.(pista.id, { x: e.target.x(), y: e.target.y() });
      }}
      onTransformEnd={(e) => {
        if (!arrastavel || !aoRedimensionarPista) return;
        const no = e.target;
        const escalaNova = Math.min(20, Math.max(0.25, Number(Math.abs(no.scaleX()).toFixed(2))));
        no.scale({ x: escalaNova, y: escalaNova });
        aoRedimensionarPista(pista.id, {
          x: no.x(),
          y: no.y(),
          tamanho: escalaNova,
        });
      }}
      onClick={(e) => {
        if (!interativo && !arrastavel) return;
        e.cancelBubble = true;
        aoSelecionar?.(pista.id);
        aoAbrirPista?.(pista.id);
      }}
      onTap={(e) => {
        if (!interativo && !arrastavel) return;
        e.cancelBubble = true;
        aoSelecionar?.(pista.id);
        aoAbrirPista?.(pista.id);
      }}
    >
      {foto ? (
        <>
          <Image
            x={-18}
            y={-13.5}
            width={36}
            height={27}
            image={foto}
            shadowColor={c.black}
            shadowBlur={4}
            shadowOffsetY={2}
            shadowOpacity={0.45}
          />
          <Rect
            x={-18}
            y={-13.5}
            width={36}
            height={27}
            stroke={oculta ? c['map-ouro'] : c.paper}
            strokeWidth={1}
            {...(oculta && { dash: [4, 3] })}
            listening={false}
          />
        </>
      ) : (
        <>
          {oculta && (
            <Rect
              x={-14}
              y={-16}
              width={28}
              height={32}
              stroke={c['map-ouro']}
              strokeWidth={1}
              dash={[4, 3]}
              listening={false}
            />
          )}
          <Rect
            x={-13}
            y={-15}
            width={26}
            height={30}
            fill={c.paper}
            shadowColor={c.black}
            shadowBlur={4}
            shadowOffsetY={2}
            shadowOpacity={0.45}
          />
          <Path
            x={-7.5}
            y={-7.5}
            scaleX={15 / 24}
            scaleY={15 / 24}
            data={CAMINHO_ICONE_PISTA}
            stroke={c.ink}
            strokeWidth={2}
            lineCap="round"
            lineJoin="round"
            listening={false}
          />
        </>
      )}
    </Group>
  );
}

export const CamadaDePistas = memo(function CamadaDePistas({
  pistas,
  mestre = false,
  bloqueado = false,
  selecionado = null,
  aoSelecionar,
  aoAbrirPista,
  aoMoverPista,
  aoRedimensionarPista,
}: {
  pistas: (PistaNaMesa | PistaParaJogador)[];
  mestre?: boolean;
  bloqueado?: boolean;
  selecionado?: string | null;
  aoSelecionar?: (pistaId: string) => void;
  aoAbrirPista?: (pistaId: string) => void;
  aoMoverPista?: (pistaId: string, ponto: { x: number; y: number }) => void;
  aoRedimensionarPista?: (
    pistaId: string,
    dados: { x: number; y: number; tamanho: number },
  ) => void;
}) {
  const c = cores();
  const camada = useRef<Konva.Layer>(null);
  const alcas = useRef<Konva.Transformer>(null);

  const interativo = Boolean(!bloqueado && aoAbrirPista);
  const arrastavel = Boolean(mestre && !bloqueado && aoMoverPista);
  const comAlcas =
    mestre && !bloqueado && selecionado ? pistas.find((p) => p.id === selecionado) : undefined;

  useEffect(() => {
    const transformador = alcas.current;
    if (!transformador) return;
    const no = comAlcas ? camada.current?.findOne(`#${comAlcas.id}`) : undefined;
    transformador.nodes(no ? [no] : []);
    transformador.getLayer()?.batchDraw();
  });

  if (pistas.length === 0) return null;
  return (
    <Layer ref={camada} listening={interativo || arrastavel}>
      {pistas.map((pista) => (
        <MarcadorDePista
          key={pista.id}
          pista={pista}
          interativo={interativo}
          arrastavel={arrastavel}
          aoSelecionar={aoSelecionar}
          aoAbrirPista={aoAbrirPista}
          aoMoverPista={aoMoverPista}
          aoRedimensionarPista={aoRedimensionarPista}
        />
      ))}
      {mestre && (
        <Transformer
          ref={alcas}
          keepRatio
          rotateEnabled={false}
          enabledAnchors={['top-left', 'top-right', 'bottom-left', 'bottom-right']}
          borderStroke={c['red-hi']}
          anchorStroke={c['red-hi']}
          anchorFill={c.bg}
          anchorSize={9}
          boundBoxFunc={(antes, depois) =>
            depois.width < 10 || depois.width > 800 ? antes : depois
          }
        />
      )}
    </Layer>
  );
});

/* ---------- Pontos de interesse (#83) ---------- */

const SEM_TOKENS: readonly TokenNaMesa[] = [];
const SEM_ARRASTO: Readonly<Record<string, { x: number; y: number }>> = {};

function poiTudoDescoberto(poi: PoiNaMesa | PoiParaJogador): boolean {
  if ('tudoDescoberto' in poi) return poi.tudoDescoberto;
  return poi.informacoes.length > 0 && poi.informacoes.every((info) => info.descoberta === true);
}

/**
 * Os marcadores dos pontos de interesse. Com `dosNpcs`, só os presos a um NPC, no canto do token
 * (a camada vai por cima dos tokens); sem, só os soltos no mapa, que o mestre arrasta.
 */
export const CamadaDePois = memo(function CamadaDePois({
  pois: todos,
  escala,
  mestre = false,
  bloqueado = false,
  dosNpcs = false,
  tokens = SEM_TOKENS,
  arrastando = SEM_ARRASTO,
  celula,
  aoAbrirPoi,
  aoMoverPoi,
}: {
  pois: (PoiNaMesa | PoiParaJogador)[];
  escala: number;
  mestre?: boolean;
  bloqueado?: boolean;
  dosNpcs?: boolean;
  tokens?: readonly TokenNaMesa[];
  arrastando?: Readonly<Record<string, { x: number; y: number }>>;
  /** A célula da grade, em pixels do mapa: dá o tamanho do marcador. */
  celula: number;
  aoAbrirPoi?: (poiId: string) => void;
  aoMoverPoi?: (poiId: string, ponto: { x: number; y: number }) => void;
}) {
  const [hoverId, setHoverId] = useState<string | null>(null);
  const pois = todos.flatMap((poi) => {
    if (Boolean(poi.tokenId) !== dosNpcs) return [];
    const marcador = marcadorDoPoi(poi, tokens, arrastando, celula, escala);
    return marcador ? [{ poi, marcador }] : [];
  });
  if (pois.length === 0) return null;
  // O grupo compensa o zoom (a etiqueta fica do mesmo tamanho na tela); o losango cresce com o
  // zoom pela `escala` de cada marcador (poiDoNpc.ts).
  const inv = 1 / Math.max(0.1, escala);
  const interativo = Boolean(!bloqueado && aoAbrirPoi);
  // O ponto do NPC anda com o token: não se arrasta sozinho.
  const arrastavel = Boolean(mestre && !bloqueado && aoMoverPoi && !dosNpcs);

  return (
    <Layer listening={interativo || arrastavel}>
      {pois.map(({ poi, marcador }) => (
        <Group
          key={poi.id}
          // Nome e id para os testes de navegador acharem o marcador no palco.
          name="ponto-de-interesse"
          id={poi.id}
          x={marcador.x}
          y={marcador.y}
          scaleX={inv}
          scaleY={inv}
          draggable={arrastavel}
          listening={interativo || arrastavel}
          onMouseEnter={(e) => {
            if (arrastavel) definirCursor(e.target, 'grab');
            else if (interativo) definirCursor(e.target, 'pointer');
            // Por cima dos vizinhos, para a etiqueta não ficar atrás de outro marcador.
            e.currentTarget.moveToTop();
            setHoverId(poi.id);
          }}
          onMouseLeave={(e) => {
            definirCursor(e.target, '');
            setHoverId((atual) => (atual === poi.id ? null : atual));
          }}
          onDragStart={(e) => {
            if (arrastavel) definirCursor(e.target, 'grabbing');
          }}
          onDragEnd={(e) => {
            if (!arrastavel) return;
            definirCursor(e.target, 'grab');
            aoMoverPoi?.(poi.id, { x: e.target.x(), y: e.target.y() });
          }}
          onClick={(e) => {
            if (!interativo) return;
            e.cancelBubble = true;
            aoAbrirPoi?.(poi.id);
          }}
          onTap={(e) => {
            if (!interativo) return;
            e.cancelBubble = true;
            aoAbrirPoi?.(poi.id);
          }}
        >
          <MarcadorDePoi
            numero={'contextoMestre' in poi ? poi.numero : null}
            nome={poi.nome}
            descoberto={poiTudoDescoberto(poi)}
            oculto={'oculto' in poi && Boolean(poi.oculto)}
            escala={marcador.escala}
            hover={hoverId === poi.id}
          />
        </Group>
      ))}
    </Layer>
  );
});
