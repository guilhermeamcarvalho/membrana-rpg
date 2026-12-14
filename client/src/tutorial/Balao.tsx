// O balão do tutorial: fica ao lado do que aponta, com uma seta para ele, sem cobrir o alvo e sem
// sair da tela. Sem alvo, fica no pé da tela (ou no meio, na apresentação).
import { useRef, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { cx } from '../ui/index.ts';
import type { Retangulo } from './alvo.ts';
import { posicionarBalao, type LadoDoBalao } from './posicao.ts';
import { useAcompanhar } from './useAcompanhar.ts';

interface Posicao {
  x: number;
  y: number;
  lado: LadoDoBalao | 'solto';
  seta: number;
}

const mesmaPosicao = (a: Posicao | null, b: Posicao | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.lado === b.lado &&
    Math.abs(a.x - b.x) < 0.5 &&
    Math.abs(a.y - b.y) < 0.5 &&
    Math.abs(a.seta - b.seta) < 0.5);

export function Balao({
  alvo,
  semAlvo = 'pe',
  className,
  children,
  ...resto
}: {
  alvo: Retangulo | null;
  /** Sem alvo na tela: no pé da tela (missões) ou no meio (apresentação). */
  semAlvo?: 'pe' | 'meio';
  className?: string;
  children: ReactNode;
} & Omit<HTMLAttributes<HTMLDivElement>, 'className' | 'children'>) {
  const ref = useRef<HTMLDivElement>(null);
  const posicao = useAcompanhar<Posicao | null>(() => {
    const el = ref.current;
    if (!el) return null;
    const balao = { largura: el.offsetWidth, altura: el.offsetHeight };
    const tela = { largura: window.innerWidth, altura: window.innerHeight };
    if (!alvo) {
      return {
        x: (tela.largura - balao.largura) / 2,
        y: semAlvo === 'meio' ? (tela.altura - balao.altura) / 2 : tela.altura - balao.altura - 24,
        lado: 'solto',
        seta: 0,
      };
    }
    const p = posicionarBalao(alvo, balao, tela);
    const centro =
      p.lado === 'baixo' || p.lado === 'cima'
        ? alvo.x + alvo.largura / 2 - p.x
        : alvo.y + alvo.altura / 2 - p.y;
    const limite = p.lado === 'baixo' || p.lado === 'cima' ? balao.largura : balao.altura;
    return { ...p, seta: Math.max(16, Math.min(limite - 16, centro)) };
  }, mesmaPosicao);

  const estilo = {
    left: posicao?.x ?? 0,
    top: posicao?.y ?? 0,
    // Até a primeira medida, transparente (e não invisível: o leitor de tela já pode ler).
    opacity: posicao ? 1 : 0,
    '--seta': `${String(posicao?.seta ?? 0)}px`,
  } as CSSProperties;

  return (
    <div
      ref={ref}
      className={cx('tut-balao', className)}
      data-lado={posicao?.lado ?? 'solto'}
      style={estilo}
      {...resto}
    >
      {children}
    </div>
  );
}
