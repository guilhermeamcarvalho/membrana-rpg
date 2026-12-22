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
  type Ponto,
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
import { criarCanal, GuiaDoMovimento } from './camadas/Movimento.tsx';
import type { AlcanceDoMovimento } from './hud.ts';
import { COR_DA_SAUDE, type VidaNoToken } from './vidaNoToken.ts';

export const raioDoToken = (token: TokenNaMesa, celula: number) =>
  Math.max(4, (token.tamanho * celula) / 2 - 3);

/** Como no site (box-shadow do .tok): fresta escura e aro colorido da mesma largura, por fora. */
const aroDoToken = (raio: number) => Math.max(1.5, Math.min(2.5, raio * 0.1));

/** A fonte da interface, lida do CSS (o Konva desenha fora dele). */
function fonteDaInterface() {
  return (
    getComputedStyle(document.documentElement).getPropertyValue('--f-ui').trim() || 'sans-serif'
  );
}

export const PALETAS_DE_TOKEN = [
  'laranja',
  'amarelo',
  'verde',
  'ciano',
  'azul',
  'roxo',
  'rosa',
] as const;

export type PaletaDeToken = (typeof PALETAS_DE_TOKEN)[number];

/** A cor de um token: o fundo do disco e o aro. Iguais enquanto houver cor livre. */
export interface CorDoToken {
  fundo: PaletaDeToken | 'npc';
  anel: PaletaDeToken | 'npc';
}

/** NPCs e ameaças usam todos a mesma cor; as cores únicas são só dos personagens. */
export const COR_DE_NPC: CorDoToken = { fundo: 'npc', anel: 'npc' };

function indiceDaChave(chave: string, total: number): number {
  let hash = 2166136261;
  for (let i = 0; i < chave.length; i += 1) {
    hash ^= chave.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % total;
}

/**
 * Dá a cada personagem da mesa uma cor que nenhum outro usa, igual para todo mundo que olha a
 * mesa: a preferida dele (pelo id do personagem) ou, se já foi tomada, a próxima livre. Acabadas
 * as cores puras, o fundo de uma vai com o aro de outra: a combinação continua única. NPCs e
 * ameaças ficam todos com a cor padrão (COR_DE_NPC) e não tiram cor de ninguém.
 */
export function coresDosTokens(
  tokens: readonly Pick<TokenNaMesa, 'id' | 'personagemId'>[],
): Map<string, CorDoToken> {
  const total = PALETAS_DE_TOKEN.length;
  const combinacoes: CorDoToken[] = [];
  for (let i = 0; i < total; i += 1) {
    const fundo = PALETAS_DE_TOKEN[i];
    if (fundo) combinacoes.push({ fundo, anel: fundo });
  }
  for (let passo = 1; passo < total; passo += 1) {
    for (let i = 0; i < total; i += 1) {
      const fundo = PALETAS_DE_TOKEN[i];
      const anel = PALETAS_DE_TOKEN[(i + passo) % total];
      if (fundo && anel) combinacoes.push({ fundo, anel });
    }
  }

  const usadas = new Set<number>();
  const resultado = new Map<string, CorDoToken>();
  for (const token of tokens) {
    if (token.personagemId === null) {
      resultado.set(token.id, COR_DE_NPC);
      continue;
    }
    // Primeiro as cores puras; só quando todas estão tomadas, as combinações.
    const faixa = usadas.size < total ? total : combinacoes.length;
    let indice = indiceDaChave(token.personagemId, faixa);
    for (let tentativas = 0; usadas.has(indice) && tentativas < faixa; tentativas += 1) {
      indice = (indice + 1) % faixa;
    }
    usadas.add(indice);
    const cor = combinacoes[indice % combinacoes.length];
    if (cor) resultado.set(token.id, cor);
  }
  return resultado;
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
  cor,
}: {
  vida?: VidaNoToken | undefined;
  cor: CorDoToken;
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
  const fundo = c[`tok-${cor.fundo}-fundo`];
  const anel = meu ? c['red-hi'] : c[`tok-${cor.anel}-anel`];
  const lado = imagem ? Math.min(imagem.width, imagem.height) : 1;
  const escala = (raio * 2) / Math.max(1, lado);
  const fonte = Math.max(8, raio * 0.55);
  const aro = aroDoToken(raio);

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
        y={Math.min(5, Math.max(1.5, raio * 0.14))}
        radius={raio + aro * 2}
        fill={c['tok-sombra']}
        shadowColor={c.black}
        shadowBlur={Math.min(14, raio * 0.5)}
        shadowOpacity={0.6}
        perfectDrawEnabled={false}
        listening={false}
      />
      {noTurno && (
        <Circle
          radius={raio + aro * 2 + 4}
          fill={c['gold-a14']}
          stroke={c['map-ouro']}
          strokeWidth={3}
          strokeScaleEnabled={false}
          listening={false}
        />
      )}
      {emFoco && arrastavel && !selecionado && (
        <Circle
          radius={raio + aro * 2 + 2}
          stroke={c['tok-hover']}
          strokeWidth={1.5}
          strokeScaleEnabled={false}
          listening={false}
        />
      )}
      {selecionado && !comAlcas && (
        <Circle
          radius={raio + aro * 2 + 3}
          stroke={c['red-hi']}
          strokeWidth={1.5}
          dash={[6, 4]}
          strokeScaleEnabled={false}
          listening={false}
        />
      )}
      {/* Aro na cor do token (o meu, em --red-hi com brilho). Oculto: dourado tracejado. */}
      <Circle
        radius={raio + aro * 1.5}
        stroke={token.oculto ? c['map-ouro'] : anel}
        strokeWidth={aro}
        {...(token.oculto && { dash: [6, 4] })}
        {...(meu &&
          !token.oculto && {
            shadowColor: c['red-hi-a70'],
            shadowBlur: Math.min(18, raio * 0.7),
            shadowOpacity: 1,
          })}
        perfectDrawEnabled={false}
        listening={false}
      />
      <Circle
        radius={raio + aro * 2 + 0.5}
        stroke={c['tok-contraste']}
        strokeWidth={1}
        strokeScaleEnabled={false}
        perfectDrawEnabled={false}
        listening={false}
      />
      <Circle
        radius={raio + aro / 2}
        stroke={c['tok-fresta']}
        strokeWidth={aro}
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
          : { fill: fundo })}
        perfectDrawEnabled={false}
      />
      {!imagem && (
        <Text
          text={iniciais(token.nome)}
          width={raio * 2}
          offsetX={raio}
          y={-fonte / 2}
          align="center"
          fontSize={fonte}
          fontFamily={fonteDaInterface()}
          fontStyle="900"
          fill={c.white}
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
          radius={raio + aroDoToken(raio) * 2 + 3}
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
  /** O token com as alças de redimensionar: só o aberto pelo clique direito (ou o toque longo). */
  alcasEm: string | null;
  turnoTokenId?: string | null;
  /** Até onde o token da vez anda neste turno (issue 238): halo para quem pode movê-lo. */
  movimento?: AlcanceDoMovimento | null;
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
  alcasEm,
  turnoTokenId = null,
  movimento = null,
  vidas,
  aoSelecionar,
  aoAbrir,
  enviar,
  aoRecusar,
  cancelarArrasto,
}: CamadaDeTokensProps) {
  const [sobre, setSobre] = useState<string | null>(null);
  // Onde está o token que eu arrasto agora, para o guia do movimento: vai por um canal, sem
  // re-renderizar a camada (re-renderizar no meio do arrasto atrapalha o Konva).
  const canalDoArrasto = useMemo(() => criarCanal<Ponto | null>(), []);
  const camada = useRef<Konva.Layer>(null);
  const alcas = useRef<Konva.Transformer>(null);
  const podeMandar = useMemo(() => criarLimitador(), []);
  const c = cores();
  const corDe = useMemo(() => coresDosTokens(tokens), [tokens]);
  const celula = mapa.grade.celula;
  const emFoco = tokens.find((t) => t.id === sobre);
  const escolhido = tokens.find((t) => t.id === selecionado && t.id === alcasEm);
  const comAlcas =
    escolhido && !bloqueado && podeArrastar(escolhido, meuId, mestre) ? escolhido : undefined;

  // As alças de redimensionar ficam no token aberto pelo clique direito, por quem pode mexer nele;
  // o clique esquerdo só seleciona (o contorno tracejado).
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
  // O halo do movimento: só para quem pode mover o token da vez (o dono no turno dele, o mestre).
  const tokenQueAnda = movimento ? tokens.find((t) => t.id === movimento.tokenId) : undefined;
  const halo =
    movimento && tokenQueAnda && podeArrastar(tokenQueAnda, meuId, mestre) ? movimento : null;
  return (
    <Layer ref={camada}>
      {halo && tokenQueAnda && (
        <GuiaDoMovimento
          halo={halo}
          raioDoToken={raioDoToken(tokenQueAnda, celula)}
          celula={celula}
          escala={escala}
          deOutraPessoa={arrastando[halo.tokenId]}
          canal={canalDoArrasto}
        />
      )}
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
            cor={corDe.get(token.id) ?? COR_DE_NPC}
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
                if (movimento?.tokenId === token.id) {
                  canalDoArrasto.enviar(e.target.position());
                }
                if (!podeMandar(performance.now())) return;
                const ponto = dentroDoMapa(e.target.position(), mapa);
                void enviar({ type: 'token.drag', tokenId: token.id, ...ponto });
              },
              onDragEnd: (e: KonvaEventObject<DragEvent>) => {
                if (movimento?.tokenId === token.id) canalDoArrasto.enviar(null);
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
