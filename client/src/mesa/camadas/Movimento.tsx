// O guia do movimento no turno (issue 238): o halo de até onde o token da vez anda e, durante o
// arrasto, a linha desde onde ele começou e quantos quadrados já foram. Passou do limite, fica
// vermelho antes de soltar. Quem arrasta manda a posição por um canal: só este guia re-renderiza,
// não a camada dos tokens (re-renderizar no meio do arrasto atrapalha o Konva).
import { useEffect, useState } from 'react';
import { Circle, Label, Line, Tag, Text } from 'react-konva';
import type { Ponto } from '@membrana/shared';
import { cores } from '../cores.ts';
import { rotuloDoMovimento, type AlcanceDoMovimento } from '../hud.ts';

/** Um canal simples: quem envia avisa quem ouve, sem passar pelo estado do React. */
export interface Canal<T> {
  enviar: (valor: T) => void;
  ouvir: (ouvinte: (valor: T) => void) => () => void;
}

export function criarCanal<T>(): Canal<T> {
  const ouvintes = new Set<(valor: T) => void>();
  return {
    enviar: (valor) => {
      for (const ouvinte of ouvintes) ouvinte(valor);
    },
    ouvir: (ouvinte) => {
      ouvintes.add(ouvinte);
      return () => {
        ouvintes.delete(ouvinte);
      };
    },
  };
}

export function GuiaDoMovimento({
  halo,
  raioDoToken,
  celula,
  escala,
  deOutraPessoa,
  canal,
}: {
  halo: AlcanceDoMovimento;
  raioDoToken: number;
  celula: number;
  escala: number;
  /** Outra pessoa arrastando o token da vez (o mestre vê o jogador andar). */
  deOutraPessoa: Ponto | undefined;
  /** Onde está o token que eu arrasto: nulo quando solto. */
  canal: Canal<Ponto | null>;
}) {
  const [meu, setMeu] = useState<Ponto | null>(null);
  useEffect(() => canal.ouvir(setMeu), [canal]);
  const c = cores();
  const onde = meu ?? deOutraPessoa;
  const rotulo = onde ? rotuloDoMovimento(halo.inicio, onde, celula, halo.quadrados) : null;
  const linha = rotulo?.fora ? c['red-hi'] : c['map-alcance-linha'];

  return (
    <>
      <Circle
        x={halo.inicio.x}
        y={halo.inicio.y}
        radius={halo.raio}
        fill={c['map-alcance']}
        stroke={linha}
        strokeWidth={1.5}
        dash={[8, 6]}
        strokeScaleEnabled={false}
        listening={false}
      />
      {onde && rotulo && (
        <>
          <Line
            points={[halo.inicio.x, halo.inicio.y, onde.x, onde.y]}
            stroke={linha}
            strokeWidth={1.5}
            dash={[4, 4]}
            strokeScaleEnabled={false}
            listening={false}
          />
          <Label
            x={onde.x}
            y={onde.y + raioDoToken + 10}
            scaleX={1 / escala}
            scaleY={1 / escala}
            listening={false}
          >
            <Tag
              fill={c.bg}
              stroke={rotulo.fora ? c['red-hi'] : c['line-3']}
              pointerDirection="up"
              pointerWidth={10}
              pointerHeight={6}
              cornerRadius={2}
            />
            <Text
              text={rotulo.texto}
              fontSize={13}
              fontStyle="bold"
              padding={6}
              fill={rotulo.fora ? c['red-hi'] : c.text}
            />
          </Label>
        </>
      )}
    </>
  );
}
