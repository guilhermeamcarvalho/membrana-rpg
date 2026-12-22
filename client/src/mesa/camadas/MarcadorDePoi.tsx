// O marcador de um ponto de interesse no mapa: um losango de "vidro escuro" (a geometria dos dados da
// barra lateral) com o número reto no centro. Fica legível sobre qualquer piso: o anel escuro com
// sombra separa o marcador de madeira, concreto ou xadrez.
// - Não descoberto: borda dourada acesa, brilho leve e um pulso lento em volta (dá para investigar).
// - Descoberto: esmeralda fechado, 70% de opacidade, sem brilho nem pulso, e um selo ✓ no canto, para
//   o estado não depender só da cor.
// - Oculto dos jogadores (só o mestre vê): contorno tracejado, apagado, sem brilho nem pulso.
// O losango acompanha o zoom (`escala`, de poiDoNpc.ts), mas a etiqueta não: o grupo de fora
// compensa o zoom, e só o losango cresce. No hover, cresce um pouco, fica opaco
// e mostra uma etiqueta ao lado com o número, o nome e o estado. A etiqueta vai à direita (longe da
// barra de ferramentas, que fica à esquerda do mapa) e vira para a esquerda perto da borda direita.
// O losango é do mapa (tokens --map-*, iguais nos dois temas); a etiqueta segue o tema.
// O jogador vê só um "?" no losango: o número é a referência do mestre (Escudo, Guia).
// No canto do token de um NPC investigável, o losango é um selo proporcional ao token.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Konva from 'konva';
import { Circle, Group, Label, Rect, Tag, Text } from 'react-konva';
import { cores } from '../cores.ts';

/** Lado do losango, em pixels de tela (a diagonal fica em ~28 px, o antigo círculo de 26). */
const LADO = 20;
const ANEL = LADO + 5;
const CICLO_DO_PULSO_MS = 2600;
const ESCALA_NO_HOVER = 1.15;
const OPACIDADE_DESCOBERTO = 0.7;
const OPACIDADE_OCULTO = 0.55;
/** Do centro até a ponta do anel girado: a meia-diagonal, não o meio lado. */
const MEIA_DIAGONAL = (ANEL / 2) * Math.SQRT2;
/** Espaço entre a ponta do losango (já crescido no hover) e a etiqueta. */
const DISTANCIA_DA_ETIQUETA = MEIA_DIAGONAL * ESCALA_NO_HOVER + 4;
/** Largura que a etiqueta precisa à direita antes de virar para a esquerda. */
const FOLGA_DA_ETIQUETA = 220;
/** A diagonal do losango (com o anel), em pixels de tela, na escala 1. */
export const DIAGONAL_DO_MARCADOR = ANEL * Math.SQRT2;

function menosMovimento(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function rotuloDoPoi(
  numero: number | null,
  nome: string,
  descoberto: boolean,
  oculto = false,
): string {
  const estado = descoberto ? 'Descoberto' : 'Não investigado';
  const titulo = numero === null ? nome : `Ponto ${String(numero)} · ${nome}`;
  return `${titulo}\n${estado}${oculto ? ' · Oculto dos jogadores' : ''}`;
}

/** Um quadrado girado 45° em volta do centro: o losango. */
const losango = (lado: number) => ({
  width: lado,
  height: lado,
  offsetX: lado / 2,
  offsetY: lado / 2,
  rotation: 45,
  cornerRadius: 2,
});

export function MarcadorDePoi({
  numero,
  nome,
  descoberto,
  oculto = false,
  escala = 1,
  hover,
}: {
  /** Nulo na visão do jogador: o losango mostra "?". */
  numero: number | null;
  nome: string;
  descoberto: boolean;
  /** Escondido dos jogadores: só o mestre recebe o ponto assim. */
  oculto?: boolean;
  /** Tamanho do losango (1 = a base em pixels de tela; proporcional ao mapa e ao zoom). */
  escala?: number;
  hover: boolean;
}) {
  const c = cores();
  const corpo = useRef<Konva.Group>(null);
  const pulso = useRef<Konva.Rect>(null);
  const cor = descoberto ? c['map-poi-descoberto'] : c['map-ouro'];
  const pulsa = !descoberto && !oculto && !menosMovimento();
  const brilha = !descoberto && !oculto;
  const opacidade = hover ? 1 : oculto ? OPACIDADE_OCULTO : descoberto ? OPACIDADE_DESCOBERTO : 1;
  const [etiquetaAEsquerda, setEtiquetaAEsquerda] = useState(false);

  // Perto da borda direita do mapa, a etiqueta vai para a esquerda do losango.
  useLayoutEffect(() => {
    const no = corpo.current;
    const palco = no?.getStage();
    if (!hover || !no || !palco) return;
    setEtiquetaAEsquerda(no.getAbsolutePosition().x + FOLGA_DA_ETIQUETA > palco.width());
  }, [hover]);

  // Pulso lento em volta do ponto ainda por investigar.
  useEffect(() => {
    const no = pulso.current;
    const camada = no?.getLayer();
    if (!pulsa || !no || !camada) return;
    const anim = new Konva.Animation((quadro) => {
      const ciclo = (quadro.time % CICLO_DO_PULSO_MS) / CICLO_DO_PULSO_MS;
      no.scaleX(1 + ciclo * 0.6);
      no.scaleY(1 + ciclo * 0.6);
      no.opacity(0.45 * (1 - ciclo));
    }, camada);
    anim.start();
    return () => {
      anim.stop();
    };
  }, [pulsa]);

  // Hover: cresce de leve, com transição.
  useEffect(() => {
    const no = corpo.current;
    if (!no?.getLayer()) return;
    const alvo = (hover ? ESCALA_NO_HOVER : 1) * escala;
    if (menosMovimento()) {
      no.scale({ x: alvo, y: alvo });
      return;
    }
    const tween = new Konva.Tween({
      node: no,
      duration: 0.14,
      scaleX: alvo,
      scaleY: alvo,
    });
    tween.play();
    return () => {
      tween.destroy();
    };
  }, [hover, escala]);

  return (
    <>
      <Group ref={corpo} opacity={opacidade} scaleX={escala} scaleY={escala}>
        {pulsa && (
          <Rect
            ref={pulso}
            {...losango(LADO)}
            stroke={c['map-ouro']}
            strokeWidth={1.5}
            listening={false}
          />
        )}
        {/* Anel escuro com sombra forte: contraste em piso claro, escuro ou quadriculado. */}
        <Rect
          {...losango(ANEL)}
          fill={c['black-a85']}
          shadowColor={c.black}
          shadowBlur={8}
          shadowOpacity={0.9}
          shadowOffsetY={2}
        />
        <Rect
          {...losango(LADO)}
          fill={c['map-poi-vidro']}
          stroke={cor}
          strokeWidth={1.5}
          {...(oculto && { dash: [3, 2] })}
          {...(brilha && { shadowColor: c['map-ouro'], shadowBlur: 10, shadowOpacity: 0.55 })}
        />
        <Text
          x={-LADO}
          y={-6}
          width={LADO * 2}
          align="center"
          text={numero === null ? '?' : String(numero)}
          fill={descoberto ? c['map-texto'] : c['map-ouro']}
          fontSize={12}
          fontStyle="bold"
          listening={false}
        />
        {descoberto && (
          <Group x={ANEL / 2 - 1} y={-ANEL / 2 + 1} listening={false}>
            <Circle
              radius={6}
              fill={c['map-poi-descoberto']}
              stroke={c['black-a85']}
              strokeWidth={1.5}
            />
            <Text
              x={-6}
              y={-4.5}
              width={12}
              align="center"
              text="✓"
              fill={c.white}
              fontSize={9}
              fontStyle="bold"
            />
          </Group>
        )}
      </Group>
      {hover && (
        <Label x={(etiquetaAEsquerda ? -1 : 1) * DISTANCIA_DA_ETIQUETA * escala} listening={false}>
          {/* A etiqueta flutua sobre o mapa como um controle: segue o tema (escuro ou papel). */}
          <Tag
            fill={c['panel-glass']}
            stroke={descoberto ? c['map-poi-descoberto'] : c.gold}
            strokeWidth={1}
            cornerRadius={4}
            pointerDirection={etiquetaAEsquerda ? 'right' : 'left'}
            pointerWidth={8}
            pointerHeight={5}
            shadowColor={c.black}
            shadowBlur={6}
            shadowOpacity={0.45}
          />
          <Text
            text={rotuloDoPoi(numero, nome, descoberto, oculto)}
            fontSize={11}
            lineHeight={1.3}
            fill={c.text}
            padding={6}
          />
        </Label>
      )}
    </>
  );
}
