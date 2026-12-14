// O apontador das missões: um anel pulsando em volta do que clicar agora (um botão, ou uma coisa
// no mapa) e um balão com o que fazer. Não bloqueia nada: a pessoa clica no próprio alvo. O passo
// muda sozinho conforme ela abre menus e painéis (sempre o mais adiantado que está na tela).
import { useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '../ui/index.ts';
import { passoDaVez, type PassoDoTutorial, type PontoNaTela, type Retangulo } from './alvo.ts';
import { Balao } from './Balao.tsx';
import { useAcompanhar } from './useAcompanhar.ts';
import './tutorial.css';

interface Vez {
  texto: string;
  retangulo: Retangulo | null;
  noMapa: boolean;
}

const mesmaVez = (a: Vez, b: Vez) =>
  a.texto === b.texto &&
  a.noMapa === b.noMapa &&
  (a.retangulo === b.retangulo ||
    (a.retangulo !== null &&
      b.retangulo !== null &&
      Math.abs(a.retangulo.x - b.retangulo.x) < 0.5 &&
      Math.abs(a.retangulo.y - b.retangulo.y) < 0.5 &&
      Math.abs(a.retangulo.largura - b.retangulo.largura) < 0.5 &&
      Math.abs(a.retangulo.altura - b.retangulo.altura) < 0.5));

/** Folga do anel em volta de um botão. */
const FOLGA = 4;

export function Apontador({
  passos,
  semAlvo,
  pontoNaTela,
  cabecalho,
  rodape,
}: {
  passos: readonly PassoDoTutorial[];
  /** O que dizer quando nada dos passos está na tela (um painel recolhido, o mapa fora de vista). */
  semAlvo: string;
  pontoNaTela?: PontoNaTela;
  cabecalho: ReactNode;
  rodape?: ReactNode;
}) {
  // O alvo novo pode estar fora de vista, no fim de uma lista que rola: traz uma vez para a tela.
  const ultimo = useRef<Element | null>(null);
  const vez = useAcompanhar<Vez>(() => {
    const achado = passoDaVez(passos, pontoNaTela);
    const elemento = achado?.elemento ?? null;
    if (elemento !== ultimo.current) {
      ultimo.current = elemento;
      // Nem todo ambiente tem scrollIntoView (o jsdom dos testes não tem).
      const rolavel: Partial<Element> | null = elemento;
      rolavel?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
    if (!achado) return { texto: semAlvo, retangulo: null, noMapa: false };
    const noMapa = !achado.passo.alvo;
    const folga = noMapa ? 0 : FOLGA;
    const r = achado.retangulo;
    return {
      texto: achado.passo.texto,
      noMapa,
      retangulo: {
        x: r.x - folga,
        y: r.y - folga,
        largura: r.largura + folga * 2,
        altura: r.altura + folga * 2,
      },
    };
  }, mesmaVez);

  return createPortal(
    <>
      {vez.retangulo && (
        <div
          className={cx('tut-anel', vez.noMapa && 'redondo')}
          aria-hidden="true"
          style={{
            left: vez.retangulo.x,
            top: vez.retangulo.y,
            width: vez.retangulo.largura,
            height: vez.retangulo.altura,
          }}
        />
      )}
      <Balao alvo={vez.retangulo} className="tut-missao" role="region" aria-label="Dica do treino">
        {cabecalho}
        <p className="tut-texto" aria-live="polite">
          {vez.texto}
        </p>
        {rodape}
      </Balao>
    </>,
    document.body,
  );
}
