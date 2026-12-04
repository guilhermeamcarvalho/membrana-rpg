// O marcador de um ponto de interesse no mapa: um losango de "vidro escuro" (a geometria dos dados da
// barra lateral) com o número reto no centro. Fica legível sobre qualquer piso: o anel escuro com
// sombra separa o marcador de madeira, concreto ou xadrez.
// - Não descoberto: borda dourada acesa, brilho leve e um pulso lento em volta (dá para investigar).
// - Descoberto: esmeralda fechado, 70% de opacidade, sem brilho nem pulso, e um selo ✓ no canto, para
//   o estado não depender só da cor.
// O tamanho é fixo na tela (o grupo de fora compensa o zoom). No hover, cresce um pouco, fica opaco
// e mostra uma etiqueta com o número, o nome e o estado.
import { useEffect, useRef } from 'react';
import Konva from 'konva';
import { Circle, Group, Label, Rect, Tag, Text } from 'react-konva';
import { cores } from '../cores.ts';

/** Lado do losango, em pixels de tela (a diagonal fica em ~28 px, o antigo círculo de 26). */
const LADO = 20;
const ANEL = LADO + 5;
const CICLO_DO_PULSO_MS = 2600;
const ESCALA_NO_HOVER = 1.15;
const OPACIDADE_DESCOBERTO = 0.7;

function menosMovimento(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function rotuloDoPoi(numero: number, nome: string, descoberto: boolean): string {
  return `Ponto ${String(numero)} · ${nome}\n${descoberto ? 'Descoberto' : 'Não investigado'}`;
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
  hover,
}: {
  numero: number;
  nome: string;
  descoberto: boolean;
  hover: boolean;
}) {
  const c = cores();
  const corpo = useRef<Konva.Group>(null);
  const pulso = useRef<Konva.Rect>(null);
  const cor = descoberto ? c['map-poi-descoberto'] : c.gold;
  const pulsa = !descoberto && !menosMovimento();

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
    const alvo = hover ? ESCALA_NO_HOVER : 1;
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
  }, [hover]);

  return (
    <>
      <Group ref={corpo} opacity={descoberto && !hover ? OPACIDADE_DESCOBERTO : 1}>
        {pulsa && (
          <Rect
            ref={pulso}
            {...losango(LADO)}
            stroke={c.gold}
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
          {...(!descoberto && { shadowColor: c.gold, shadowBlur: 10, shadowOpacity: 0.55 })}
        />
        <Text
          x={-LADO}
          y={-6}
          width={LADO * 2}
          align="center"
          text={String(numero)}
          fill={descoberto ? c.text : c.gold}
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
        <Label y={-(ANEL / 2) * ESCALA_NO_HOVER - 8} listening={false}>
          <Tag
            fill={c['map-poi-vidro']}
            stroke={cor}
            strokeWidth={1}
            cornerRadius={4}
            pointerDirection="down"
            pointerWidth={8}
            pointerHeight={5}
            shadowColor={c.black}
            shadowBlur={6}
            shadowOpacity={0.8}
          />
          <Text
            text={rotuloDoPoi(numero, nome, descoberto)}
            fontSize={11}
            lineHeight={1.3}
            fill={c.text}
            padding={6}
            align="center"
          />
        </Label>
      )}
    </>
  );
}
