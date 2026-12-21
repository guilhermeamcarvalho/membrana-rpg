// Itens largados no chão do mapa no palco Konva (issue 242): tamanho fixo na tela.
// Marcador discreto em âmbar com ícone de chave/pacote e tooltip com o nome do item no hover.
import { memo, useState } from 'react';
import { Circle, Group, Label, Layer, Path, Tag, Text } from 'react-konva';
import type { ItemNoChao } from '@membrana/shared';
import { cores } from '../cores.ts';

const RAIO = 11;
const ICONE = 13;
const ESCALA_NO_HOVER = 1.18;
// Ícone simples de chave (viewBox 24x24, mesmo traço do kit de ícones).
const CAMINHO_CHAVE = 'M15.5 7.5a4 4 0 1 1-5.66 5.66L4 19v-3h3v-3h2.17a4 4 0 0 1 6.33-5.5Z';

function definirCursor(
  alvo: { getStage: () => { container: () => HTMLElement } | null },
  cursor: string,
) {
  const container = alvo.getStage()?.container();
  if (container) container.style.cursor = cursor;
}

export function rotuloDoItemNoChao(registro: ItemNoChao): string {
  const { item } = registro;
  const partes = [item.nome];
  if (item.cargas) {
    partes.push(
      `${String(item.cargas.atual)}/${String(item.cargas.maxima)} ${item.cargas.maxima === 1 ? 'carga' : 'cargas'}`,
    );
  }
  partes.push(`${String(item.espacos)} esp.`);
  return partes.length > 1 ? `${partes[0] ?? ''}\n${partes.slice(1).join(' · ')}` : item.nome;
}

export const CamadaDeItensNoChao = memo(function CamadaDeItensNoChao({
  itensNoChao,
  escala,
  bloqueado,
  aoAbrirItemNoChao,
}: {
  itensNoChao: readonly ItemNoChao[];
  escala: number;
  bloqueado: boolean;
  aoAbrirItemNoChao?: (itemChaoId: string) => void;
}) {
  const c = cores();
  const [hoverId, setHoverId] = useState<string | null>(null);
  if (itensNoChao.length === 0) return null;
  const inv = 1 / escala;
  const interativo = Boolean(!bloqueado && aoAbrirItemNoChao);

  return (
    <Layer listening={interativo}>
      {itensNoChao.map((registro) => {
        const hover = hoverId === registro.id;
        const scaleHover = hover ? ESCALA_NO_HOVER : 1;
        return (
          <Group
            key={registro.id}
            name="item-no-chao"
            id={registro.id}
            x={registro.x}
            y={registro.y}
            scaleX={inv}
            scaleY={inv}
            listening={interativo}
            onMouseEnter={(e) => {
              if (interativo) definirCursor(e.target, 'pointer');
              e.currentTarget.moveToTop();
              setHoverId(registro.id);
            }}
            onMouseLeave={(e) => {
              definirCursor(e.target, '');
              setHoverId((atual) => (atual === registro.id ? null : atual));
            }}
            onClick={(e) => {
              if (!interativo) return;
              e.cancelBubble = true;
              aoAbrirItemNoChao?.(registro.id);
            }}
            onTap={(e) => {
              if (!interativo) return;
              e.cancelBubble = true;
              aoAbrirItemNoChao?.(registro.id);
            }}
          >
            <Group scaleX={scaleHover} scaleY={scaleHover}>
              <Circle
                radius={RAIO}
                fill={c.bg}
                stroke={c['map-ouro']}
                strokeWidth={hover ? 2.2 : 1.5}
                shadowColor={c['map-darkness']}
                shadowBlur={6}
                shadowOpacity={0.5}
                perfectDrawEnabled={false}
              />
              <Path
                data={CAMINHO_CHAVE}
                x={-ICONE / 2}
                y={-ICONE / 2}
                scaleX={ICONE / 24}
                scaleY={ICONE / 24}
                stroke={c['map-ouro']}
                strokeWidth={2}
                lineCap="round"
                lineJoin="round"
                listening={false}
              />
            </Group>
            {hover && (
              <Label y={-(RAIO + 8)} listening={false}>
                <Tag
                  fill={c['panel-glass']}
                  stroke={c['line-3']}
                  strokeWidth={1}
                  pointerDirection="down"
                  pointerWidth={8}
                  pointerHeight={5}
                  cornerRadius={4}
                />
                <Text
                  text={rotuloDoItemNoChao(registro)}
                  fill={c.text}
                  fontSize={11}
                  padding={6}
                  align="center"
                  lineHeight={1.25}
                />
              </Label>
            )}
          </Group>
        );
      })}
    </Layer>
  );
});
