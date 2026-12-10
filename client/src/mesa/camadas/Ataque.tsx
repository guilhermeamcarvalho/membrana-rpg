// O ataque no mapa: enquanto espera a reação, uma seta tracejada de quem ataca até o alvo; quando
// se resolve, um número sobe e some sobre quem sofreu o dano ("−5"), ou "errou" sobre o alvo.
import { useEffect, useRef } from 'react';
import Konva from 'konva';
import { Arrow, Layer, Text } from 'react-konva';
import type { EstadoDoCombate, TokenNaMesa, UltimoAtaque } from '@membrana/shared';
import { cores } from '../cores.ts';

/** Quanto tempo o número leva para subir e sumir. */
const DURACAO_DO_NUMERO = 1800;

type Ponto = { x: number; y: number };

/** A seta para na borda dos tokens, não no centro. */
export function pontasDaSeta(de: Ponto, para: Ponto, raio: number): number[] | null {
  const dx = para.x - de.x;
  const dy = para.y - de.y;
  const d = Math.hypot(dx, dy);
  if (d <= raio * 2) return null;
  const ux = dx / d;
  const uy = dy / d;
  return [de.x + ux * raio, de.y + uy * raio, para.x - ux * raio, para.y - uy * raio];
}

/** O que sobe sobre o mapa: o dano em quem sofreu, ou "errou" sobre o alvo. */
export function numeroDoAtaque(u: UltimoAtaque): { participanteId: string; texto: string } | null {
  if (u.sofreId && u.dano > 0) return { participanteId: u.sofreId, texto: `−${String(u.dano)}` };
  if (!u.acertou) return { participanteId: u.alvoId, texto: 'errou' };
  return null;
}

function NumeroQueSobe({
  ponto,
  texto,
  dano,
  escala,
}: {
  ponto: Ponto;
  texto: string;
  dano: boolean;
  escala: number;
}) {
  const ref = useRef<Konva.Text>(null);
  const c = cores();
  const inv = 1 / Math.max(0.1, escala);
  // A subida usa o zoom de quando o número apareceu: mexer no zoom não recomeça a animação.
  const invInicial = useRef(inv);

  useEffect(() => {
    const no = ref.current;
    const camada = no?.getLayer();
    if (!no || !camada) return;
    const inicioY = no.y();
    const subida = 28 * invInicial.current;
    const anim = new Konva.Animation((quadro) => {
      const t = Math.min(1, quadro.time / DURACAO_DO_NUMERO);
      no.y(inicioY - t * subida);
      no.opacity(t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4);
      if (t >= 1) anim.stop();
    }, camada);
    anim.start();
    return () => {
      anim.stop();
    };
  }, []);

  return (
    <Text
      ref={ref}
      x={ponto.x - 40 * inv}
      y={ponto.y - 46 * inv}
      width={80 * inv}
      align="center"
      text={texto}
      fontSize={(dano ? 26 : 18) * inv}
      fontStyle="bold"
      fill={dano ? c['red-hi'] : c['map-texto']}
      stroke={c.bg}
      strokeWidth={3 * inv}
      fillAfterStrokeEnabled
      listening={false}
    />
  );
}

export function CamadaDoAtaque({
  combate,
  tokens,
  celula,
  escala,
}: {
  combate: EstadoDoCombate | null;
  tokens: readonly TokenNaMesa[];
  celula: number;
  escala: number;
}) {
  const c = cores();
  if (!combate) return null;
  const tokenDe = (participanteId: string) => {
    const tokenId = combate.participantes.find((p) => p.id === participanteId)?.tokenId;
    return tokenId ? tokens.find((t) => t.id === tokenId) : undefined;
  };
  const inv = 1 / Math.max(0.1, escala);

  const ataque = combate.ataque?.fase === 'reacao' ? combate.ataque : null;
  const de = ataque ? tokenDe(ataque.atacanteId) : undefined;
  const para = ataque ? tokenDe(ataque.alvoId) : undefined;
  const seta = de && para ? pontasDaSeta(de, para, celula * 0.5) : null;

  const ultimo = combate.ultimoAtaque;
  const numero = !ataque && ultimo ? numeroDoAtaque(ultimo) : null;
  const sobre = numero ? tokenDe(numero.participanteId) : undefined;

  if (!seta && !(numero && sobre)) return null;
  return (
    <Layer listening={false}>
      {seta && (
        <Arrow
          points={seta}
          stroke={c['red-hi']}
          fill={c['red-hi']}
          strokeWidth={3 * inv}
          pointerLength={12 * inv}
          pointerWidth={12 * inv}
          dash={[10 * inv, 6 * inv]}
          lineCap="round"
          opacity={0.9}
          listening={false}
        />
      )}
      {numero && sobre && ultimo && (
        <NumeroQueSobe
          key={ultimo.ataqueId}
          ponto={sobre}
          texto={numero.texto}
          dano={numero.texto !== 'errou'}
          escala={escala}
        />
      )}
    </Layer>
  );
}
