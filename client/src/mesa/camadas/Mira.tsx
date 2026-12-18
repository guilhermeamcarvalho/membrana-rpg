// A mira no mapa (issue 238): enquanto quem ataca escolhe o alvo, os anéis do alcance da arma em
// volta dele e, sob o ponteiro, a linha até o alvo com a distância e o aviso do alcance ("Fora de
// alcance", a metade da Dispersa), embaixo do alvo para não cobrir o nome dele. O ponteiro chega por um canal: só esta camada re-renderiza.
import { useEffect, useState } from 'react';
import { Circle, Label, Layer, Line, Tag, Text } from 'react-konva';
import {
  alcanceDoAtaque,
  alvosNaArea,
  aneisDoAlcance,
  type ArmaOp2,
  type EstadoDoCombate,
  type MoldeDeArea,
  type Ponto,
  type TokenNaMesa,
} from '@membrana/shared';
import { cores } from '../cores.ts';
import { participanteNoPonto, textoDaMira } from '../hud.ts';
import { formatarMedicao } from '../medicao.ts';
import { raioDoToken } from '../Tokens.tsx';
import type { Canal } from './Movimento.tsx';

const NOME_DA_FAIXA = { corpo: 'Corpo a corpo', curto: 'Curto', medio: 'Médio', longo: 'Longo' };

export function CamadaDaMira({
  combate,
  tokens,
  celula,
  escala,
  atacanteId,
  origemTokenId,
  arma,
  area,
  ponteiro,
}: {
  combate: EstadoDoCombate | null;
  tokens: readonly TokenNaMesa[];
  celula: number;
  escala: number;
  atacanteId?: string | null | undefined;
  origemTokenId?: string | null | undefined;
  /** Nula: a arma é descrita na hora, a mira só mede. */
  arma: ArmaOp2 | null;
  /** Quando definido, mostra a prévia circular de arremesso de explosivo ou fumaça (issue 241). */
  area?: { raio: number; fumaca?: boolean } | undefined;
  ponteiro: Canal<Ponto | null>;
}) {
  const [ponto, setPonto] = useState<Ponto | null>(null);
  useEffect(() => ponteiro.ouvir(setPonto), [ponteiro]);
  const c = cores();
  const atacante = atacanteId ? combate?.participantes.find((p) => p.id === atacanteId) : undefined;
  const tokenIdOrigem = origemTokenId ?? atacante?.tokenId ?? null;
  const de = tokenIdOrigem ? tokens.find((t) => t.id === tokenIdOrigem) : undefined;
  if (celula <= 0 || (!de && !area)) return null;

  const alvo =
    !area && combate && ponto && atacanteId
      ? participanteNoPonto(combate, tokens, ponto, celula, atacanteId)
      : null;
  const tokenDoAlvo = tokens.find((t) => t.id === alvo?.tokenId);
  const mira =
    de && tokenDoAlvo
      ? textoDaMira(arma, Math.hypot(tokenDoAlvo.x - de.x, tokenDoAlvo.y - de.y) / celula)
      : null;
  const corDaLinha = mira?.fora ? c['red-hi'] : c['map-alcance-linha'];
  const aneis = de && arma ? aneisDoAlcance(arma) : [];
  const inv = 1 / Math.max(0.1, escala);

  // Prévia da área de arremesso sob o cursor (granada de fragmentação / fumaça).
  const distanciaPonto = de && ponto ? Math.hypot(ponto.x - de.x, ponto.y - de.y) / celula : null;
  const foraArea =
    distanciaPonto !== null && arma ? !alcanceDoAtaque(arma, distanciaPonto).dentro : false;
  const moldePrevia: MoldeDeArea | null =
    area && ponto ? { forma: 'circulo', centro: ponto, raio: area.raio } : null;
  const atingidosArea =
    moldePrevia && !area?.fumaca
      ? new Set(alvosNaArea(moldePrevia, tokens, celula))
      : new Set<string>();
  const textoArea = (() => {
    if (!area || !ponto) return '';
    const dist =
      de !== undefined ? formatarMedicao(de, ponto, celula) : `Raio ${String(area.raio)} q`;
    if (foraArea) return `${dist}\nFora de alcance`;
    if (area.fumaca) return `${dist}\nFumaça · ${String(area.raio)} quadrados`;
    return `${dist}\n${String(atingidosArea.size)} no alcance`;
  })();

  return (
    <Layer listening={false}>
      {de &&
        aneis.map((anel, i) => (
          <Circle
            key={anel.quadrados}
            x={de.x}
            y={de.y}
            radius={anel.quadrados * celula}
            {...(i === 0 && { fill: c['map-alcance'] })}
            stroke={c['map-alcance-linha']}
            strokeWidth={1.5}
            dash={anel.metade ? [3, 6] : [8, 6]}
            strokeScaleEnabled={false}
          />
        ))}
      {de &&
        arma &&
        aneis.map((anel) => (
          <Text
            key={`t${String(anel.quadrados)}`}
            x={de.x}
            y={de.y - anel.quadrados * celula - 18 * inv}
            scaleX={inv}
            scaleY={inv}
            width={260}
            offsetX={130}
            align="center"
            text={
              anel.metade
                ? 'Médio · metade do dano'
                : `${NOME_DA_FAIXA[arma.alcance]} · ${arma.nome}`
            }
            fontSize={12}
            fontStyle="bold"
            fill={c['map-texto']}
            shadowColor={c.black}
            shadowBlur={4}
            shadowOpacity={0.9}
          />
        ))}
      {area && ponto && (
        <>
          {de && (
            <Line
              points={[de.x, de.y, ponto.x, ponto.y]}
              stroke={foraArea ? c['red-hi'] : c['map-alcance-linha']}
              strokeWidth={2}
              dash={[6, 5]}
              strokeScaleEnabled={false}
            />
          )}
          <Circle
            x={ponto.x}
            y={ponto.y}
            radius={area.raio * celula}
            fill={area.fumaca ? c.bg : c['map-area']}
            opacity={area.fumaca ? 0.55 : 1}
            stroke={foraArea ? c['red-hi'] : area.fumaca ? c['line-3'] : c['map-area-linha']}
            strokeWidth={2}
            dash={[8, 5]}
            strokeScaleEnabled={false}
          />
          {tokens
            .filter((t) => atingidosArea.has(t.id))
            .map((t) => (
              <Circle
                key={t.id}
                x={t.x}
                y={t.y}
                radius={raioDoToken(t, celula) + Math.max(4, celula * 0.12)}
                stroke={foraArea ? c['red-hi'] : c['red-hi-a60']}
                strokeWidth={2.5}
                dash={[4, 4]}
                strokeScaleEnabled={false}
              />
            ))}
          <Label x={ponto.x} y={ponto.y + area.raio * celula + 10} scaleX={inv} scaleY={inv}>
            <Tag
              fill={c.bg}
              stroke={foraArea ? c['red-hi'] : c['line-3']}
              pointerDirection="up"
              pointerWidth={10}
              pointerHeight={6}
              cornerRadius={2}
            />
            <Text
              text={textoArea}
              fontSize={12}
              fontStyle="bold"
              lineHeight={1.35}
              padding={6}
              align="center"
              fill={foraArea ? c['red-hi'] : c.text}
            />
          </Label>
        </>
      )}
      {de && tokenDoAlvo && mira && (
        <>
          <Line
            points={[de.x, de.y, tokenDoAlvo.x, tokenDoAlvo.y]}
            stroke={corDaLinha}
            strokeWidth={2}
            dash={[6, 5]}
            strokeScaleEnabled={false}
          />
          <Circle
            x={tokenDoAlvo.x}
            y={tokenDoAlvo.y}
            radius={raioDoToken(tokenDoAlvo, celula) + 8}
            stroke={mira.fora ? c['red-hi'] : c['red-hi-a60']}
            strokeWidth={2}
            dash={[6, 4]}
            strokeScaleEnabled={false}
          />
          <Label
            x={tokenDoAlvo.x}
            y={tokenDoAlvo.y + raioDoToken(tokenDoAlvo, celula) + 12}
            scaleX={inv}
            scaleY={inv}
          >
            <Tag
              fill={c.bg}
              stroke={mira.fora ? c['red-hi'] : c['line-3']}
              pointerDirection="up"
              pointerWidth={10}
              pointerHeight={6}
              cornerRadius={2}
            />
            <Text
              text={mira.aviso ? `${mira.texto}\n${mira.aviso}` : mira.texto}
              fontSize={13}
              fontStyle="bold"
              lineHeight={1.35}
              padding={6}
              align="center"
              fill={mira.fora ? c['red-hi'] : c.text}
            />
          </Label>
        </>
      )}
    </Layer>
  );
}
