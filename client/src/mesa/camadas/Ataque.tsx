// O ataque no mapa: enquanto espera a reação, uma seta tracejada de quem ataca até o alvo; quando
// se resolve, uma pílula sobe e some sobre quem sofreu o dano ("−5", vermelha) ou "Errou" sobre o alvo.
import { useEffect, useRef, useState } from 'react';
import Konva from 'konva';
import { Arrow, Label, Layer, Tag, Text } from 'react-konva';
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

/** A fonte da interface, lida do CSS (o Konva desenha fora dele). */
function fonteDaInterface() {
  return (
    getComputedStyle(document.documentElement).getPropertyValue('--f-ui').trim() || 'sans-serif'
  );
}

const reduzirMovimento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * O número numa pílula sobre o token: vermelha com brilho no dano ("−5"), de vidro neutro no erro
 * ("Errou"). Entra com um salto curto, sobe e some; com movimento reduzido, só aparece e esmaece.
 */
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
  const ref = useRef<Konva.Label>(null);
  const c = cores();
  // O tamanho e a subida usam o zoom de quando o número apareceu: mexer no zoom não recomeça nada.
  const [inv] = useState(() => 1 / Math.max(0.1, escala));
  const tamanho = dano ? 20 : 14;
  const folga = dano ? 7 : 5;

  useEffect(() => {
    const no = ref.current;
    const camada = no?.getLayer();
    if (!no || !camada) return;
    // A pílula cresce a partir do centro de baixo, logo acima do token.
    no.offsetX(no.width() / 2);
    no.offsetY(no.height());
    const base = inv;
    const inicioY = no.y();
    const subida = 26 * base;
    const parado = reduzirMovimento();
    const anim = new Konva.Animation((quadro) => {
      const t = Math.min(1, quadro.time / DURACAO_DO_NUMERO);
      // Salto: 0,6 → 1,15 nos primeiros 12%, assenta em 1 até 22%.
      const salto = parado
        ? 1
        : t < 0.12
          ? 0.6 + (t / 0.12) * 0.55
          : t < 0.22
            ? 1.15 - ((t - 0.12) / 0.1) * 0.15
            : 1;
      no.scale({ x: base * salto, y: base * salto });
      // Sobe devagar depois do salto, com a desaceleração de quem perde força.
      const s = parado || t < 0.22 ? 0 : (t - 0.22) / 0.78;
      no.y(inicioY - subida * (1 - (1 - s) * (1 - s)));
      no.opacity(t < 0.65 ? 1 : 1 - (t - 0.65) / 0.35);
      if (t >= 1) anim.stop();
    }, camada);
    anim.start();
    return () => {
      anim.stop();
    };
  }, [inv]);

  return (
    <Label
      ref={ref}
      x={ponto.x}
      y={ponto.y - 30 * inv}
      scaleX={inv * 0.6}
      scaleY={inv * 0.6}
      listening={false}
    >
      <Tag
        fill={dano ? c.red : c['panel-glass']}
        stroke={dano ? c['red-hi'] : c['line-3']}
        strokeWidth={1.5}
        cornerRadius={(tamanho + folga * 2) / 2}
        shadowColor={dano ? c['red-hi'] : c.black}
        shadowBlur={dano ? 14 : 8}
        shadowOpacity={dano ? 0.7 : 0.5}
        shadowOffsetY={dano ? 0 : 2}
      />
      <Text
        text={dano ? texto : 'Errou'}
        fontFamily={fonteDaInterface()}
        fontSize={tamanho}
        fontStyle={dano ? 'bold' : '600'}
        letterSpacing={dano ? 0.5 : 0.3}
        padding={folga}
        fill={dano ? c.white : c.text}
        listening={false}
      />
    </Label>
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
