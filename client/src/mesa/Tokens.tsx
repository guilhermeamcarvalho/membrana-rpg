// Camada dos tokens (RF-16 a RF-18). O jogador arrasta o próprio token; o mestre, qualquer um.
// Durante o arrasto, a posição vai no máximo 20 vezes por segundo (`token.drag`, não grava); ao
// soltar, vai o `token.move` e o servidor decide. Recusado (como dentro do breu), o token volta
// ao lugar e o motivo aparece. Passar o mouse mostra o nome e de quem é.
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type Konva from 'konva';
import type { KonvaEventObject } from 'konva/lib/Node';
import {
  Circle,
  Group,
  Label,
  Layer,
  Rect,
  Tag,
  Text,
  Transformer,
  type KonvaNodeEvents,
} from 'react-konva';
import {
  TAMANHO_MAX_TOKEN,
  TAMANHO_MIN_TOKEN,
  type ComandoDaMesa,
  type MapaNaMesa,
  type RespostaDoComando,
  type TokenNaMesa,
} from '@membrana/shared';
import { iniciais } from '../casos/formatos.ts';
import { cores } from './cores.ts';
import {
  criarLimitador,
  dentroDoMapa,
  podeArrastar,
  rotuloDoToken,
  tamanhoDoToken,
} from './interacao.ts';
import { useImagem } from './useImagem.ts';
import { COR_DA_SAUDE, type VidaNoToken } from './vidaNoToken.ts';

export const raioDoToken = (token: TokenNaMesa, celula: number) =>
  Math.max(4, (token.tamanho * celula) / 2 - 3);

export type PaletaDeToken =
  'rubi' | 'cobalto' | 'esmeralda' | 'ambar' | 'ametista' | 'cobre' | 'petroleo' | 'bronze';

const PALETAS_DE_ALIADO: readonly PaletaDeToken[] = ['cobalto', 'esmeralda', 'ambar', 'rubi'];
const PALETAS_DE_NPC: readonly PaletaDeToken[] = ['cobre', 'petroleo', 'ametista', 'bronze'];

function indiceDaChave(chave: string, total: number): number {
  let hash = 2166136261;
  for (let i = 0; i < chave.length; i += 1) {
    hash ^= chave.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % total;
}

/**
 * Escolhe uma paleta viva e determinística para cada token: o próprio jogador usa sempre rubi;
 * aliados e NPCs ganham tons distintos entre si sem mudar de cor entre sessões.
 */
export function paletaDoToken(
  token: Pick<TokenNaMesa, 'id' | 'nome' | 'personagemId'>,
  meu: boolean,
): PaletaDeToken {
  if (meu) return 'rubi';
  if (token.personagemId !== null) {
    return (
      PALETAS_DE_ALIADO[indiceDaChave(token.personagemId, PALETAS_DE_ALIADO.length)] ?? 'cobalto'
    );
  }
  const chaveNpc = token.nome.trim().toLowerCase() || token.id;
  return PALETAS_DE_NPC[indiceDaChave(chaveNpc, PALETAS_DE_NPC.length)] ?? 'cobre';
}

function TokenKonva({
  token,
  celula,
  meu,
  selecionado,
  comAlcas,
  emFoco,
  noTurno,
  posicao,
  arrastavel,
  eventos,
  vida,
}: {
  vida?: VidaNoToken | undefined;
  token: TokenNaMesa;
  celula: number;
  meu: boolean;
  selecionado: boolean;
  comAlcas: boolean;
  emFoco: boolean;
  noTurno: boolean;
  posicao: { x: number; y: number };
  arrastavel: boolean;
  eventos: KonvaNodeEvents;
}) {
  const imagem = useImagem(token.imagem);
  const c = cores();
  const raio = raioDoToken(token, celula);
  const paleta = paletaDoToken(token, meu);
  const claro = c[`tok-${paleta}-claro`];
  const escuro = c[`tok-${paleta}-escuro`];
  const anel = c[`tok-${paleta}-anel`];
  const lado = imagem ? Math.min(imagem.width, imagem.height) : 1;
  const escala = (raio * 2) / Math.max(1, lado);
  const fonte = Math.max(8, raio * 0.6);

  return (
    <Group
      id={token.id}
      x={posicao.x}
      y={posicao.y}
      draggable={arrastavel}
      opacity={token.oculto ? 0.62 : vida?.incapacitado ? 0.55 : 1}
      {...eventos}
    >
      <Circle
        y={Math.min(4, Math.max(1.5, raio * 0.12))}
        radius={raio + 2}
        fill={c['tok-sombra']}
        perfectDrawEnabled={false}
        listening={false}
      />
      {noTurno && (
        <Circle
          radius={raio + 6}
          fill={c['gold-a14']}
          stroke={c['map-ouro']}
          strokeWidth={3}
          strokeScaleEnabled={false}
          listening={false}
        />
      )}
      {emFoco && arrastavel && !selecionado && (
        <Circle
          radius={raio + 3}
          stroke={c['tok-hover']}
          strokeWidth={1.5}
          strokeScaleEnabled={false}
          listening={false}
        />
      )}
      {selecionado && !comAlcas && (
        <Circle
          radius={raio + 4}
          stroke={c['red-hi']}
          strokeWidth={1.5}
          dash={[6, 4]}
          strokeScaleEnabled={false}
          listening={false}
        />
      )}
      <Circle
        radius={raio + 1.5}
        stroke={c['tok-aro-escuro']}
        strokeWidth={3}
        strokeScaleEnabled={false}
        perfectDrawEnabled={false}
        listening={false}
      />
      <Circle
        radius={raio}
        {...(imagem
          ? {
              fillPatternImage: imagem,
              fillPatternRepeat: 'no-repeat',
              fillPatternScale: { x: escala, y: escala },
              fillPatternOffset: { x: imagem.width / 2, y: imagem.height / 2 },
            }
          : {
              fillRadialGradientStartPoint: { x: -raio * 0.32, y: -raio * 0.32 },
              fillRadialGradientStartRadius: raio * 0.08,
              fillRadialGradientEndPoint: { x: 0, y: 0 },
              fillRadialGradientEndRadius: raio * 1.05,
              fillRadialGradientColorStops: [0, claro, 1, escuro],
            })}
        stroke={anel}
        strokeWidth={meu ? 3 : 2.5}
        strokeScaleEnabled={false}
        // Oculto: o mestre vê com o contorno dourado tracejado.
        {...(token.oculto && { dash: [6, 4], stroke: c['map-ouro'] })}
        perfectDrawEnabled={false}
      />
      <Circle
        radius={Math.max(1, raio - 1.2)}
        fillLinearGradientStartPoint={{ x: -raio, y: -raio }}
        fillLinearGradientEndPoint={{ x: raio, y: raio }}
        fillLinearGradientColorStops={[
          0,
          c['tok-brilho-topo'],
          0.45,
          'transparent',
          1,
          c['tok-brilho-base'],
        ]}
        stroke={c['tok-brilho-aro']}
        strokeWidth={1}
        strokeScaleEnabled={false}
        perfectDrawEnabled={false}
        listening={false}
      />
      {!imagem && raio >= 14 && (
        <Circle
          radius={raio * 0.8}
          stroke={c['tok-brilho-aro']}
          strokeWidth={1}
          opacity={0.6}
          strokeScaleEnabled={false}
          perfectDrawEnabled={false}
          listening={false}
        />
      )}
      {!imagem && (
        <Text
          text={iniciais(token.nome)}
          width={raio * 2}
          offsetX={raio}
          y={-fonte / 2}
          align="center"
          fontSize={fonte}
          fontStyle="bold"
          fill={c.white}
          shadowColor={c['black-a85']}
          shadowBlur={3}
          shadowOffsetY={1}
          shadowOpacity={0.9}
          listening={false}
        />
      )}
      {vida && <MarcaDaVida vida={vida} raio={raio} />}
    </Group>
  );
}

/**
 * PV no token (issue 234): barra embaixo para quem tem os números; para os outros, só o ponto com a
 * cor do estado. Caído/incapacitado ganha o aro vermelho tracejado.
 */
function MarcaDaVida({ vida, raio }: { vida: VidaNoToken; raio: number }) {
  const c = cores();
  const cor = c[COR_DA_SAUDE[vida.saude]];
  const largura = raio * 1.6;
  const altura = Math.max(3, raio * 0.16);
  const y = raio + Math.max(3, raio * 0.12);
  return (
    <>
      {vida.incapacitado && (
        <Circle
          radius={raio + 3}
          stroke={c['red-hi']}
          strokeWidth={2}
          dash={[4, 3]}
          strokeScaleEnabled={false}
          listening={false}
        />
      )}
      {vida.fracao !== null ? (
        <>
          <Rect
            x={-largura / 2}
            y={y}
            width={largura}
            height={altura}
            cornerRadius={altura / 2}
            fill={c['black-a85']}
            listening={false}
            perfectDrawEnabled={false}
          />
          <Rect
            x={-largura / 2}
            y={y}
            width={largura * vida.fracao}
            height={altura}
            cornerRadius={altura / 2}
            fill={cor}
            listening={false}
            perfectDrawEnabled={false}
          />
        </>
      ) : (
        <Circle
          x={raio * 0.72}
          y={raio * 0.72}
          radius={Math.max(3, raio * 0.2)}
          fill={cor}
          stroke={c['black-a85']}
          strokeWidth={1.5}
          strokeScaleEnabled={false}
          listening={false}
        />
      )}
    </>
  );
}

export interface CamadaDeTokensProps {
  tokens: TokenNaMesa[];
  mapa: MapaNaMesa;
  meuId: string;
  mestre: boolean;
  /** Nome de cada pessoa do caso, para dizer de quem é o token. */
  nomes: Readonly<Record<string, string>>;
  /** Posições provisórias de quem está arrastando agora (outras pessoas). */
  arrastando: Record<string, { x: number; y: number }>;
  /** Zoom atual: o rótulo fica do mesmo tamanho na tela em qualquer zoom. */
  escala: number;
  /** Navegando o mapa (espaço segurado) ou escolhendo um ponto: nada se arrasta. */
  bloqueado: boolean;
  selecionado: string | null;
  turnoTokenId?: string | null;
  /** PV e estado de cada token no combate (issue 234), como o espectador pode ver. */
  vidas?: ReadonlyMap<string, VidaNoToken>;
  aoSelecionar: (id: string) => void;
  /** Duplo clique (ou duplo toque) no token: abre a ficha dele numa gaveta (issue 246). */
  aoAbrir?: (token: TokenNaMesa) => void;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  aoRecusar: (motivo: string) => void;
  /** Ligado pela pinça: o arrasto em curso é cancelado e o token volta. */
  cancelarArrasto: RefObject<boolean>;
}

export function CamadaDeTokens({
  tokens,
  mapa,
  meuId,
  mestre,
  nomes,
  arrastando,
  escala,
  bloqueado,
  selecionado,
  turnoTokenId = null,
  vidas,
  aoSelecionar,
  aoAbrir,
  enviar,
  aoRecusar,
  cancelarArrasto,
}: CamadaDeTokensProps) {
  const [sobre, setSobre] = useState<string | null>(null);
  const camada = useRef<Konva.Layer>(null);
  const alcas = useRef<Konva.Transformer>(null);
  const podeMandar = useMemo(() => criarLimitador(), []);
  const c = cores();
  const celula = mapa.grade.celula;
  const emFoco = tokens.find((t) => t.id === sobre);
  const escolhido = tokens.find((t) => t.id === selecionado);
  const comAlcas =
    escolhido && !bloqueado && podeArrastar(escolhido, meuId, mestre) ? escolhido : undefined;

  // As alças de redimensionar ficam no token selecionado por quem pode mexer nele.
  useEffect(() => {
    const transformador = alcas.current;
    if (!transformador) return;
    const no = comAlcas ? camada.current?.findOne(`#${comAlcas.id}`) : undefined;
    transformador.nodes(no ? [no] : []);
    transformador.getLayer()?.batchDraw();
  });

  const cursor = (e: KonvaEventObject<Event>, valor: string) => {
    const palco = e.target.getStage();
    if (palco) palco.container().style.cursor = valor;
  };

  if (tokens.length === 0) return null;
  return (
    <Layer ref={camada}>
      {tokens.map((token) => {
        const arrastavel = !bloqueado && podeArrastar(token, meuId, mestre);
        const voltar = (no: Konva.Node) => {
          no.position({ x: token.x, y: token.y });
          no.scale({ x: 1, y: 1 });
        };
        return (
          <TokenKonva
            key={token.id}
            token={token}
            celula={celula}
            meu={token.donoId === meuId}
            selecionado={selecionado === token.id}
            comAlcas={comAlcas?.id === token.id}
            emFoco={sobre === token.id}
            noTurno={turnoTokenId === token.id}
            vida={vidas?.get(token.id)}
            posicao={arrastando[token.id] ?? token}
            arrastavel={arrastavel}
            eventos={{
              onMouseEnter: (e: KonvaEventObject<MouseEvent>) => {
                setSobre(token.id);
                cursor(e, arrastavel ? 'grab' : 'default');
              },
              onMouseLeave: (e: KonvaEventObject<MouseEvent>) => {
                setSobre(null);
                cursor(e, '');
              },
              onClick: () => {
                if (!bloqueado) aoSelecionar(token.id);
              },
              onTap: () => {
                if (bloqueado) return;
                aoSelecionar(token.id);
                // No celular não há "passar o mouse": o toque mostra de quem é.
                setSobre(token.id);
              },
              onDblClick: () => {
                if (!bloqueado) aoAbrir?.(token);
              },
              onDblTap: () => {
                if (!bloqueado) aoAbrir?.(token);
              },
              onDragStart: () => {
                cancelarArrasto.current = false;
                aoSelecionar(token.id);
                setSobre(null);
              },
              onDragMove: (e: KonvaEventObject<DragEvent>) => {
                if (!podeMandar(performance.now())) return;
                const ponto = dentroDoMapa(e.target.position(), mapa);
                void enviar({ type: 'token.drag', tokenId: token.id, ...ponto });
              },
              onDragEnd: (e: KonvaEventObject<DragEvent>) => {
                const no = e.target;
                if (cancelarArrasto.current) {
                  cancelarArrasto.current = false;
                  voltar(no);
                  return;
                }
                const destino = dentroDoMapa(no.position(), mapa);
                no.position(destino);
                void enviar({ type: 'token.move', tokenId: token.id, ...destino }).then((r) => {
                  if (r.ok) return;
                  voltar(no);
                  aoRecusar(r.motivo);
                });
              },
              onTransformStart: () => {
                setSobre(null);
              },
              onTransformEnd: (e: KonvaEventObject<Event>) => {
                const no = e.target;
                const escala = Math.max(Math.abs(no.scaleX()), Math.abs(no.scaleY()));
                no.scale({ x: 1, y: 1 });
                no.position({ x: token.x, y: token.y });
                const tamanho = tamanhoDoToken(token.tamanho, escala);
                if (tamanho === token.tamanho) return;
                void enviar({ type: 'token.update', tokenId: token.id, tamanho }).then((r) => {
                  if (!r.ok) aoRecusar(r.motivo);
                });
              },
            }}
          />
        );
      })}
      <Transformer
        ref={alcas}
        keepRatio
        rotateEnabled={false}
        centeredScaling
        enabledAnchors={['top-left', 'top-right', 'bottom-left', 'bottom-right']}
        borderStroke={c['red-hi']}
        borderDash={[6, 4]}
        anchorStroke={c['red-hi']}
        anchorFill={c.bg}
        anchorSize={10}
        boundBoxFunc={(antes, depois) =>
          depois.width < Math.max(8, celula * TAMANHO_MIN_TOKEN) ||
          depois.width > celula * TAMANHO_MAX_TOKEN
            ? antes
            : depois
        }
      />
      {emFoco && (
        <Label
          x={(arrastando[emFoco.id] ?? emFoco).x}
          y={(arrastando[emFoco.id] ?? emFoco).y - raioDoToken(emFoco, celula) - 6}
          scaleX={1 / escala}
          scaleY={1 / escala}
          listening={false}
        >
          <Tag
            fill={c.bg}
            stroke={c['line-3']}
            pointerDirection="down"
            pointerWidth={10}
            pointerHeight={6}
            cornerRadius={2}
          />
          <Text
            text={rotuloDoToken(emFoco, nomes, meuId)}
            fontSize={13}
            fontStyle="bold"
            padding={6}
            fill={c.text}
          />
        </Label>
      )}
    </Layer>
  );
}
