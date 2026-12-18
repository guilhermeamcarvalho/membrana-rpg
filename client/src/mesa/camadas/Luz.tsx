// Camada de luz acesa (Lanterna, Isqueiro, Celular — issue 241): desenha o halo suave ao
// redor dos tokens com fonte de luz ligada, destacando o alcance sobre o Breu e mapas escuros.
import { memo } from 'react';
import { Circle, Group, Layer } from 'react-konva';
import type { Ponto, TokenNaMesa } from '@membrana/shared';
import { cores } from '../cores.ts';

export const CamadaDeLuz = memo(function CamadaDeLuz({
  tokens,
  arrastando,
  celula,
}: {
  tokens: readonly TokenNaMesa[];
  arrastando: Readonly<Record<string, Ponto>>;
  celula: number;
}) {
  const c = cores();
  if (celula <= 0) return null;
  const acesos = tokens.filter((t) => (t.luzQuadrados ?? 0) > 0);
  if (acesos.length === 0) return null;
  return (
    <Layer listening={false}>
      {acesos.map((t) => {
        const pos = arrastando[t.id] ?? t;
        const raio = (t.luzQuadrados ?? 0) * celula;
        return (
          <Group key={t.id}>
            <Circle
              x={pos.x}
              y={pos.y}
              radius={raio}
              fillRadialGradientStartPoint={{ x: 0, y: 0 }}
              fillRadialGradientStartRadius={0}
              fillRadialGradientEndPoint={{ x: 0, y: 0 }}
              fillRadialGradientEndRadius={raio}
              fillRadialGradientColorStops={[0, c.gold, 0.45, c['gold-a14'], 1, 'transparent']}
              opacity={0.28}
              perfectDrawEnabled={false}
            />
            <Circle
              x={pos.x}
              y={pos.y}
              radius={raio}
              stroke={c['map-ouro']}
              strokeWidth={1.5}
              dash={[6, 6]}
              opacity={0.55}
              strokeScaleEnabled={false}
              perfectDrawEnabled={false}
            />
          </Group>
        );
      })}
    </Layer>
  );
});
