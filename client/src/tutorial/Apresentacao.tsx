// A apresentação de uma tela, como no começo de um jogo: escurece tudo e acende um holofote numa
// área de cada vez, com um balão que diz o que é aquilo. Voltar, Próximo e Pular; Esc pula, as
// setas andam. Bloqueia a tela enquanto está aberta: é para olhar, não para clicar.
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../ui/index.ts';
import { acharAlvo, type Alvo, type Retangulo } from './alvo.ts';
import { Balao } from './Balao.tsx';
import { useAcompanhar } from './useAcompanhar.ts';
import './tutorial.css';

export interface ParadaDaApresentacao {
  /** Sem alvo (ou fora da tela): o balão fica no meio, sem holofote. */
  alvo?: Alvo;
  titulo: string;
  texto: string;
}

/** Folga do holofote em volta da área. */
const FOLGA = 6;

const mesmoRetangulo = (a: Retangulo | null, b: Retangulo | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    Math.abs(a.x - b.x) < 0.5 &&
    Math.abs(a.y - b.y) < 0.5 &&
    Math.abs(a.largura - b.largura) < 0.5 &&
    Math.abs(a.altura - b.altura) < 0.5);

function medir(alvo: Alvo | undefined): Retangulo | null {
  const el = alvo ? acharAlvo(alvo) : null;
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return {
    x: r.left - FOLGA,
    y: r.top - FOLGA,
    largura: r.width + FOLGA * 2,
    altura: r.height + FOLGA * 2,
  };
}

export function Apresentacao({
  paradas,
  aoTerminar,
}: {
  paradas: readonly ParadaDaApresentacao[];
  aoTerminar: () => void;
}) {
  const [indice, setIndice] = useState(0);
  const parada = paradas[indice];
  const ultima = indice === paradas.length - 1;
  const idTitulo = useId();
  const proximo = useRef<HTMLButtonElement>(null);
  const retangulo = useAcompanhar(() => medir(parada?.alvo), mesmoRetangulo);

  const avancar = () => {
    if (ultima) aoTerminar();
    else setIndice((i) => i + 1);
  };
  const voltar = () => {
    setIndice((i) => Math.max(0, i - 1));
  };

  useEffect(() => {
    proximo.current?.focus();
  }, [indice]);

  if (!parada) return null;

  return createPortal(
    <div
      className="tut-veu"
      onKeyDown={(e) => {
        if (e.key === 'Escape') aoTerminar();
        else if (e.key === 'ArrowRight') avancar();
        else if (e.key === 'ArrowLeft') voltar();
        else return;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      {retangulo ? (
        <div
          className="tut-holofote"
          style={{
            left: retangulo.x,
            top: retangulo.y,
            width: retangulo.largura,
            height: retangulo.altura,
          }}
        />
      ) : (
        <div className="tut-escuro" />
      )}
      <Balao
        alvo={retangulo}
        semAlvo="meio"
        className="tut-apresentacao"
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
      >
        <span className="small muted">
          {indice + 1} de {paradas.length}
        </span>
        <h2 id={idTitulo} className="h3 tut-titulo">
          {parada.titulo}
        </h2>
        <p className="tut-texto">{parada.texto}</p>
        <div className="tut-botoes">
          <Button size="sm" variant="ghost" onClick={aoTerminar}>
            Pular
          </Button>
          <div className="row" style={{ gap: 6 }}>
            {indice > 0 && (
              <Button size="sm" variant="ghost" onClick={voltar}>
                Voltar
              </Button>
            )}
            <Button ref={proximo} size="sm" variant="primary" onClick={avancar}>
              {ultima ? 'Começar' : 'Próximo'}
            </Button>
          </div>
        </div>
      </Balao>
    </div>,
    document.body,
  );
}
