// As passagens para outras cenas no palco (issue 230). A de área (uma fachada, uma casa) é um
// contorno azul discreto, clicável inteiro, com o desenho no meio. O desenho é uma placa quadrada de vidro escuro com o desenho
// da passagem em azul frio (os pontos de interesse são losangos dourados; os tokens, círculos).
// - Oculta dos jogadores (só o mestre vê): contorno tracejado e apagada.
// - Trancada: um cadeado dourado no canto da placa, até destrancar.
// O tamanho é fixo na tela (o grupo compensa o zoom). No hover, cresce um pouco e mostra uma
// etiqueta com o nome e, para o mestre, a cena de destino e quem pode atravessar.
import { memo, useState } from 'react';
import { Group, Label, Layer, Line, Path, Rect, Tag, Text } from 'react-konva';
import type { PassagemNaMesa, PassagemParaJogador } from '@membrana/shared';
import { cores } from '../cores.ts';
import {
  DESENHO_DO_CADEADO,
  DESENHOS_DOS_ICONES,
  ehPassagemDoMestre,
  NOMES_DOS_ACESSOS,
  passagemTrancada,
} from '../passagens.ts';

/** Lado da placa, em pixels de tela. */
const LADO = 26;
const ICONE = 16;
const ESCALA_NO_HOVER = 1.15;
const OPACIDADE_OCULTA = 0.55;
/** O selo do cadeado, no canto de cima à direita da placa. */
const SELO = 14;
const CADEADO = 9;

function definirCursor(
  alvo: { getStage: () => { container: () => HTMLElement } | null },
  cursor: string,
) {
  const container = alvo.getStage()?.container();
  if (container) container.style.cursor = cursor;
}

/** O texto da etiqueta: o nome e, para o mestre, para onde leva e quem atravessa. */
export function rotuloDaPassagem(
  passagem: PassagemNaMesa | PassagemParaJogador,
  nomeDoDestino: string | null,
): string {
  const trancada = passagemTrancada(passagem) ? ' · Trancada' : '';
  if (!ehPassagemDoMestre(passagem)) return `${passagem.rotulo}${trancada}`;
  const destino = `Leva a: ${nomeDoDestino ?? 'cena apagada'}`;
  const acesso = NOMES_DOS_ACESSOS[passagem.acesso];
  return `${passagem.rotulo}\n${destino}\n${acesso}${trancada}${passagem.oculto ? ' · Oculta dos jogadores' : ''}`;
}

function MarcadorDePassagem({
  passagem,
  nomeDoDestino,
  hover,
}: {
  passagem: PassagemNaMesa | PassagemParaJogador;
  nomeDoDestino: string | null;
  hover: boolean;
}) {
  const c = cores();
  const oculta = ehPassagemDoMestre(passagem) && passagem.oculto;
  const escala = hover ? ESCALA_NO_HOVER : 1;
  return (
    <>
      <Group scaleX={escala} scaleY={escala} opacity={hover ? 1 : oculta ? OPACIDADE_OCULTA : 1}>
        {/* Anel escuro com sombra: legível sobre piso claro, escuro ou quadriculado. */}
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
          stroke={c['map-passagem']}
          strokeWidth={1.5}
          {...(oculta && { dash: [3, 2] })}
        />
        <Path
          data={DESENHOS_DOS_ICONES[passagem.icone]}
          x={-ICONE / 2}
          y={-ICONE / 2}
          scaleX={ICONE / 24}
          scaleY={ICONE / 24}
          stroke={c['map-passagem']}
          strokeWidth={2}
          lineCap="round"
          lineJoin="round"
          listening={false}
        />
        {passagemTrancada(passagem) && (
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
          {/* A etiqueta flutua sobre o mapa como um controle: segue o tema. */}
          <Tag
            fill={c['panel-glass']}
            stroke={c['map-passagem']}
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
            text={rotuloDaPassagem(passagem, nomeDoDestino)}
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

/** A área clicável: um contorno azul discreto, que acende no hover. */
function AreaDaPassagem({
  area,
  hover,
  oculta,
}: {
  area: readonly { x: number; y: number }[];
  hover: boolean;
  oculta: boolean;
}) {
  const c = cores();
  const pontos = area.flatMap((p) => [p.x, p.y]);
  return (
    <>
      <Line
        points={pontos}
        closed
        fill={c['map-passagem']}
        opacity={hover ? 0.28 : 0.1}
        strokeEnabled={false}
      />
      <Line
        points={pontos}
        closed
        stroke={c['map-passagem']}
        strokeWidth={hover ? 2.5 : 1.5}
        strokeScaleEnabled={false}
        opacity={oculta && !hover ? OPACIDADE_OCULTA : 1}
        {...(oculta && { dash: [6, 4] })}
        listening={false}
      />
    </>
  );
}

export const CamadaDePassagens = memo(function CamadaDePassagens({
  passagens,
  escala,
  nomesDasCenas,
  mestre = false,
  bloqueado = false,
  aoAbrirPassagem,
  aoMoverPassagem,
}: {
  passagens: (PassagemNaMesa | PassagemParaJogador)[];
  escala: number;
  /** O nome de cada cena do caso, pelo id (só o mestre tem). */
  nomesDasCenas: Readonly<Record<string, string>>;
  mestre?: boolean;
  bloqueado?: boolean;
  aoAbrirPassagem?: (passagemId: string) => void;
  aoMoverPassagem?: (passagemId: string, ponto: { x: number; y: number }) => void;
}) {
  const [hoverId, setHoverId] = useState<string | null>(null);
  if (passagens.length === 0) return null;
  const inv = 1 / Math.max(0.1, escala);
  const interativo = Boolean(!bloqueado && aoAbrirPassagem);
  const arrastavel = Boolean(mestre && !bloqueado && aoMoverPassagem);

  return (
    <Layer listening={interativo || arrastavel}>
      {passagens.map((passagem) => {
        const hover = hoverId === passagem.id;
        const marcador = (
          <MarcadorDePassagem
            passagem={passagem}
            nomeDoDestino={
              ehPassagemDoMestre(passagem) ? (nomesDasCenas[passagem.destinoMapaId] ?? null) : null
            }
            hover={hover}
          />
        );
        const { area } = passagem;
        // A de ponto: o grupo fica no ponto, com tamanho fixo na tela. A de área: o grupo fica na
        // origem do mapa (a área em pixels do mapa) e o desenho, no centro, com tamanho fixo.
        return (
          <Group
            key={passagem.id}
            // Nome e id para os testes de navegador acharem a passagem no palco.
            name="passagem"
            id={passagem.id}
            {...(area
              ? { x: 0, y: 0 }
              : { x: passagem.x, y: passagem.y, scaleX: inv, scaleY: inv })}
            draggable={arrastavel}
            listening={interativo || arrastavel}
            onMouseEnter={(e) => {
              if (arrastavel) definirCursor(e.target, 'grab');
              else if (interativo) definirCursor(e.target, 'pointer');
              e.currentTarget.moveToTop();
              setHoverId(passagem.id);
            }}
            onMouseLeave={(e) => {
              definirCursor(e.target, '');
              setHoverId((atual) => (atual === passagem.id ? null : atual));
            }}
            onDragStart={(e) => {
              if (arrastavel) definirCursor(e.target, 'grabbing');
            }}
            onDragEnd={(e) => {
              if (!arrastavel) return;
              definirCursor(e.target, 'grab');
              if (!area) {
                aoMoverPassagem?.(passagem.id, { x: e.target.x(), y: e.target.y() });
                return;
              }
              // A área andou o tanto que o grupo andou: o servidor leva todos os pontos junto.
              const [dx, dy] = [e.target.x(), e.target.y()];
              e.target.position({ x: 0, y: 0 });
              aoMoverPassagem?.(passagem.id, { x: passagem.x + dx, y: passagem.y + dy });
            }}
            onClick={(e) => {
              if (!interativo) return;
              e.cancelBubble = true;
              aoAbrirPassagem?.(passagem.id);
            }}
            onTap={(e) => {
              if (!interativo) return;
              e.cancelBubble = true;
              aoAbrirPassagem?.(passagem.id);
            }}
          >
            {area ? (
              <>
                <AreaDaPassagem
                  area={area}
                  hover={hover}
                  oculta={ehPassagemDoMestre(passagem) && passagem.oculto}
                />
                <Group x={passagem.x} y={passagem.y} scaleX={inv} scaleY={inv}>
                  {marcador}
                </Group>
              </>
            ) : (
              marcador
            )}
          </Group>
        );
      })}
    </Layer>
  );
});
