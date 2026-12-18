// Portas internas ligadas ao Breu no palco Konva (issue 231): tamanho fixo na tela.
// Fechada em âmbar (`--map-ouro`); aberta em verde (`--green-hi`); oculta com contorno tracejado.
import { memo, useState } from 'react';
import { Group, Label, Layer, Path, Rect, Tag, Text } from 'react-konva';
import type { PortaNaMesa, PortaParaJogador } from '@membrana/shared';
import { cores } from '../cores.ts';
import {
  DESENHO_DO_CADEADO,
  DESENHOS_DOS_ICONES,
  ehPortaDoMestre,
  NOMES_ACESSOS_PORTA,
  portaTrancada,
} from '../passagens.ts';

const LADO = 24;
const ICONE = 15;
const ESCALA_NO_HOVER = 1.15;
const OPACIDADE_OCULTA = 0.55;
const SELO = 14;
const CADEADO = 9;

function definirCursor(
  alvo: { getStage: () => { container: () => HTMLElement } | null },
  cursor: string,
) {
  const container = alvo.getStage()?.container();
  if (container) container.style.cursor = cursor;
}

export function rotuloDaPorta(
  porta: PortaNaMesa | PortaParaJogador,
  nomesSalas: Readonly<Record<string, string>>,
): string {
  const estado = porta.aberta ? 'Aberta' : portaTrancada(porta) ? 'Trancada' : 'Fechada';
  if (!ehPortaDoMestre(porta)) return `${porta.rotulo}\n${estado}`;
  const sala = porta.salaId ? (nomesSalas[porta.salaId] ?? 'Sala removida') : null;
  const vinculos = [
    ...(sala ? [`Sala: ${sala}`] : []),
    ...(porta.breuIds.length > 0 ? [`${String(porta.breuIds.length)} área(s) de Breu`] : []),
  ];
  const detalhe = vinculos.length > 0 ? vinculos.join(' · ') : 'Sem Breu vinculado';
  return `${porta.rotulo}\n${estado} · ${NOMES_ACESSOS_PORTA[porta.acesso]}\n${detalhe}${porta.oculto ? ' · Oculta' : ''}`;
}

export const CamadaDePortas = memo(function CamadaDePortas({
  portas,
  escala,
  nomesSalas,
  mestre,
  bloqueado,
  aoAbrirPorta,
  aoMoverPorta,
}: {
  portas: readonly (PortaNaMesa | PortaParaJogador)[];
  escala: number;
  nomesSalas: Readonly<Record<string, string>>;
  mestre: boolean;
  bloqueado: boolean;
  aoAbrirPorta?: (portaId: string) => void;
  aoMoverPorta?: (portaId: string, ponto: { x: number; y: number }) => void;
}) {
  const c = cores();
  const [hoverId, setHoverId] = useState<string | null>(null);
  const inv = 1 / escala;
  const interativo = Boolean(!bloqueado && aoAbrirPorta);
  const arrastavel = Boolean(mestre && !bloqueado && aoMoverPorta);

  return (
    <Layer listening={interativo || arrastavel}>
      {portas.map((porta) => {
        const hover = hoverId === porta.id;
        const oculta = ehPortaDoMestre(porta) && porta.oculto;
        const trancada = portaTrancada(porta);
        const corBorda = porta.aberta ? c.green : c['map-ouro'];
        const scaleHover = hover ? ESCALA_NO_HOVER : 1;

        return (
          <Group
            key={porta.id}
            name="porta"
            id={porta.id}
            x={porta.x}
            y={porta.y}
            scaleX={inv}
            scaleY={inv}
            draggable={arrastavel}
            listening={interativo || arrastavel}
            onMouseEnter={(e) => {
              if (arrastavel) definirCursor(e.target, 'grab');
              else if (interativo) definirCursor(e.target, 'pointer');
              e.currentTarget.moveToTop();
              setHoverId(porta.id);
            }}
            onMouseLeave={(e) => {
              definirCursor(e.target, '');
              setHoverId((atual) => (atual === porta.id ? null : atual));
            }}
            onDragStart={(e) => {
              if (arrastavel) definirCursor(e.target, 'grabbing');
            }}
            onDragEnd={(e) => {
              if (!arrastavel) return;
              definirCursor(e.target, 'grab');
              aoMoverPorta?.(porta.id, { x: e.target.x(), y: e.target.y() });
            }}
            onClick={(e) => {
              if (!interativo) return;
              e.cancelBubble = true;
              aoAbrirPorta?.(porta.id);
            }}
            onTap={(e) => {
              if (!interativo) return;
              e.cancelBubble = true;
              aoAbrirPorta?.(porta.id);
            }}
          >
            <Group
              scaleX={scaleHover}
              scaleY={scaleHover}
              opacity={hover ? 1 : oculta ? OPACIDADE_OCULTA : 1}
            >
              <Rect
                x={-LADO / 2 - 3}
                y={-LADO / 2 - 3}
                width={LADO + 6}
                height={LADO + 6}
                cornerRadius={7}
                fill={c['black-a85']}
                shadowColor={c.black}
                shadowBlur={8}
                shadowOpacity={0.9}
                shadowOffsetY={2}
              />
              <Rect
                x={-LADO / 2}
                y={-LADO / 2}
                width={LADO}
                height={LADO}
                cornerRadius={5}
                fill={c['map-poi-vidro']}
                stroke={corBorda}
                strokeWidth={1.5}
                {...(oculta && { dash: [3, 2] })}
              />
              <Path
                data={DESENHOS_DOS_ICONES[porta.aberta ? 'entrada' : 'porta']}
                x={-ICONE / 2}
                y={-ICONE / 2}
                scaleX={ICONE / 24}
                scaleY={ICONE / 24}
                stroke={corBorda}
                strokeWidth={2}
                lineCap="round"
                lineJoin="round"
                listening={false}
              />
              {trancada && (
                <Group x={LADO / 2} y={-LADO / 2} listening={false}>
                  <Rect
                    x={-SELO / 2}
                    y={-SELO / 2}
                    width={SELO}
                    height={SELO}
                    cornerRadius={SELO / 2}
                    fill={c['black-a85']}
                    stroke={c['map-ouro']}
                    strokeWidth={1}
                  />
                  <Path
                    data={DESENHO_DO_CADEADO}
                    x={-CADEADO / 2}
                    y={-CADEADO / 2}
                    scaleX={CADEADO / 24}
                    scaleY={CADEADO / 24}
                    stroke={c['map-ouro']}
                    strokeWidth={2.5}
                    lineCap="round"
                    lineJoin="round"
                  />
                </Group>
              )}
            </Group>
            {hover && (
              <Label x={LADO / 2 + 8} listening={false}>
                <Tag
                  fill={c['panel-glass']}
                  stroke={corBorda}
                  strokeWidth={1}
                  cornerRadius={4}
                  pointerDirection="left"
                  pointerWidth={8}
                  pointerHeight={5}
                  shadowColor={c.black}
                  shadowBlur={6}
                  shadowOpacity={0.45}
                />
                <Text
                  text={rotuloDaPorta(porta, nomesSalas)}
                  fontSize={11}
                  lineHeight={1.3}
                  fill={c.text}
                  padding={6}
                />
              </Label>
            )}
          </Group>
        );
      })}
    </Layer>
  );
});
