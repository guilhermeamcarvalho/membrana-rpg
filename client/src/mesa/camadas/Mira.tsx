// A mira no mapa (issue 238): enquanto quem ataca escolhe o alvo, os anéis do alcance da arma em
// volta dele e, sob o ponteiro, a linha até o alvo com a distância e o aviso do alcance ("Fora de
// alcance", a metade da Dispersa), embaixo do alvo para não cobrir o nome dele. O ponteiro chega por um canal: só esta camada re-renderiza.
import { useEffect, useState } from 'react';
import { Circle, Label, Layer, Line, Tag, Text } from 'react-konva';
import {
  aneisDoAlcance,
  type ArmaOp2,
  type EstadoDoCombate,
  type Ponto,
  type TokenNaMesa,
} from '@membrana/shared';
import { cores } from '../cores.ts';
import { participanteNoPonto, textoDaMira } from '../hud.ts';
import { raioDoToken } from '../Tokens.tsx';
import type { Canal } from './Movimento.tsx';

const NOME_DA_FAIXA = { corpo: 'Corpo a corpo', curto: 'Curto', medio: 'Médio', longo: 'Longo' };

export function CamadaDaMira({
  combate,
  tokens,
  celula,
  escala,
  atacanteId,
  arma,
  ponteiro,
}: {
  combate: EstadoDoCombate;
  tokens: readonly TokenNaMesa[];
  celula: number;
  escala: number;
  atacanteId: string;
  /** Nula: a arma é descrita na hora, a mira só mede. */
  arma: ArmaOp2 | null;
  ponteiro: Canal<Ponto | null>;
}) {
  const [ponto, setPonto] = useState<Ponto | null>(null);
  useEffect(() => ponteiro.ouvir(setPonto), [ponteiro]);
  const c = cores();
  const atacante = combate.participantes.find((p) => p.id === atacanteId);
  const de = tokens.find((t) => t.id === atacante?.tokenId);
  if (!atacante || !de || celula <= 0) return null;

  const alvo = ponto ? participanteNoPonto(combate, tokens, ponto, celula, atacanteId) : null;
  const tokenDoAlvo = tokens.find((t) => t.id === alvo?.tokenId);
  const mira = tokenDoAlvo
    ? textoDaMira(arma, Math.hypot(tokenDoAlvo.x - de.x, tokenDoAlvo.y - de.y) / celula)
    : null;
  const corDaLinha = mira?.fora ? c['red-hi'] : c['map-alcance-linha'];
  const aneis = arma ? aneisDoAlcance(arma) : [];
  const inv = 1 / Math.max(0.1, escala);

  return (
    <Layer listening={false}>
      {aneis.map((anel, i) => (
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
      {arma &&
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
      {tokenDoAlvo && mira && (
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
