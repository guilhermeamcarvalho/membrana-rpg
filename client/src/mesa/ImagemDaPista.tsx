// Anexo visual de uma pista (ilustração genérica `pista:...` ou foto enviada pelo mestre):
// mostra uma prévia clicável e abre o modal em tamanho grande para leitura de documentos/fotos,
// com zoom (botões, roda do mouse, duplo clique e teclado) e arrasto para ler os detalhes.
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Button, cx, Icon, Modal } from '../ui/index.ts';
import { urlDaImagem } from './prontos.ts';
import './pista-imagem.css';

export const ZOOM_MINIMO = 1;
export const ZOOM_MAXIMO = 5;
const PASSO = 1.25;

interface Vista {
  zoom: number;
  x: number;
  y: number;
}

const INICIAL: Vista = { zoom: 1, x: 0, y: 0 };

/** Mantém a imagem dentro do visor: com zoom 1 ela fica centrada; com mais, só anda até a borda. */
export function limitarVista(vista: Vista, largura: number, altura: number): Vista {
  const zoom = Math.min(ZOOM_MAXIMO, Math.max(ZOOM_MINIMO, vista.zoom));
  const folgaX = ((zoom - 1) * largura) / 2;
  const folgaY = ((zoom - 1) * altura) / 2;
  return {
    zoom,
    x: Math.min(folgaX, Math.max(-folgaX, vista.x)),
    y: Math.min(folgaY, Math.max(-folgaY, vista.y)),
  };
}

/**
 * Leva a vista ao zoom pedido mantendo parado o ponto `foco` (relativo ao centro do visor):
 * o que está sob o cursor continua sob o cursor.
 */
export function zoomEm(vista: Vista, zoom: number, foco: { x: number; y: number }): Vista {
  const alvo = Math.min(ZOOM_MAXIMO, Math.max(ZOOM_MINIMO, zoom));
  const razao = alvo / vista.zoom;
  return {
    zoom: alvo,
    x: foco.x - (foco.x - vista.x) * razao,
    y: foco.y - (foco.y - vista.y) * razao,
  };
}

function VisorComZoom({ src, titulo }: { src: string; titulo: string }) {
  const visor = useRef<HTMLDivElement>(null);
  const [vista, setVista] = useState<Vista>(INICIAL);
  const arrasto = useRef<{ id: number; x: number; y: number } | null>(null);

  function medidas() {
    const caixa = visor.current?.getBoundingClientRect();
    return { largura: caixa?.width ?? 0, altura: caixa?.height ?? 0, caixa };
  }

  function aplicar(mudar: (v: Vista) => Vista) {
    const { largura, altura } = medidas();
    setVista((v) => limitarVista(mudar(v), largura, altura));
  }

  /** O ponto do cliente, relativo ao centro do visor. */
  function focoDe(clienteX: number, clienteY: number) {
    const { caixa } = medidas();
    if (!caixa) return { x: 0, y: 0 };
    return {
      x: clienteX - caixa.left - caixa.width / 2,
      y: clienteY - caixa.top - caixa.height / 2,
    };
  }

  // A roda do mouse precisa de um ouvinte não passivo para não rolar a página junto.
  const aplicarRef = useRef(aplicar);
  const focoRef = useRef(focoDe);
  useEffect(() => {
    aplicarRef.current = aplicar;
    focoRef.current = focoDe;
  });
  useEffect(() => {
    const el = visor.current;
    if (!el) return;
    const rodar = (e: WheelEvent) => {
      e.preventDefault();
      const foco = focoRef.current(e.clientX, e.clientY);
      const fator = e.deltaY < 0 ? PASSO : 1 / PASSO;
      aplicarRef.current((v) => zoomEm(v, v.zoom * fator, foco));
    };
    el.addEventListener('wheel', rodar, { passive: false });
    return () => {
      el.removeEventListener('wheel', rodar);
    };
  }, []);

  function aoApertar(e: PointerEvent<HTMLDivElement>) {
    if (vista.zoom <= 1) return;
    arrasto.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function aoMover(e: PointerEvent<HTMLDivElement>) {
    const atual = arrasto.current;
    if (atual?.id !== e.pointerId) return;
    const dx = e.clientX - atual.x;
    const dy = e.clientY - atual.y;
    arrasto.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    aplicar((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
  }

  function aoSoltar(e: PointerEvent<HTMLDivElement>) {
    if (arrasto.current?.id === e.pointerId) arrasto.current = null;
  }

  const porcento = `${String(Math.round(vista.zoom * 100))}%`;

  return (
    <div className="col" style={{ gap: 8 }}>
      <div className="row pista-zoom-controles" role="toolbar" aria-label="Zoom da imagem">
        <Button
          size="sm"
          variant="ghost"
          aria-label="Diminuir zoom"
          disabled={vista.zoom <= ZOOM_MINIMO}
          onClick={() => {
            aplicar((v) => zoomEm(v, v.zoom / PASSO, { x: 0, y: 0 }));
          }}
        >
          −
        </Button>
        <span className="small pista-zoom-valor" aria-live="polite">
          {porcento}
        </span>
        <Button
          size="sm"
          variant="ghost"
          aria-label="Aumentar zoom"
          disabled={vista.zoom >= ZOOM_MAXIMO}
          onClick={() => {
            aplicar((v) => zoomEm(v, v.zoom * PASSO, { x: 0, y: 0 }));
          }}
        >
          +
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={vista.zoom === 1 && vista.x === 0 && vista.y === 0}
          onClick={() => {
            setVista(INICIAL);
          }}
        >
          Ajustar à tela
        </Button>
        <span className="small muted pista-zoom-dica">
          Roda do mouse ou duplo clique para ampliar; arraste para mover.
        </span>
      </div>
      <div
        ref={visor}
        className={cx('pista-visor', vista.zoom > 1 && 'ampliado')}
        tabIndex={0}
        aria-label={`Imagem da pista ${titulo}, zoom ${porcento}`}
        onPointerDown={aoApertar}
        onPointerMove={aoMover}
        onPointerUp={aoSoltar}
        onPointerCancel={aoSoltar}
        onDoubleClick={(e) => {
          const foco = focoDe(e.clientX, e.clientY);
          aplicar((v) => (v.zoom > 1 ? INICIAL : zoomEm(v, 2, foco)));
        }}
        onKeyDown={(e) => {
          if (e.key === '+' || e.key === '=') {
            e.preventDefault();
            aplicar((v) => zoomEm(v, v.zoom * PASSO, { x: 0, y: 0 }));
          } else if (e.key === '-') {
            e.preventDefault();
            aplicar((v) => zoomEm(v, v.zoom / PASSO, { x: 0, y: 0 }));
          } else if (e.key === '0') {
            e.preventDefault();
            setVista(INICIAL);
          }
        }}
      >
        <img
          className="pista-ampliada"
          src={src}
          alt={titulo}
          draggable={false}
          style={{
            transform: `translate(${String(vista.x)}px, ${String(vista.y)}px) scale(${String(vista.zoom)})`,
          }}
        />
      </div>
    </div>
  );
}

export function ImagemDaPista({
  imagem,
  titulo,
  compacta = false,
  miniatura = false,
}: {
  imagem: string;
  titulo: string;
  compacta?: boolean;
  /** Ainda menor, para o cartão da pista numa barra estreita: o selo vira só a lupa. */
  miniatura?: boolean;
}) {
  const [aberta, setAberta] = useState(false);
  const src = urlDaImagem(imagem);

  return (
    <>
      <button
        type="button"
        className={cx('pista-anexo', compacta && 'compacta', miniatura && 'miniatura')}
        aria-label={`Ampliar imagem da pista ${titulo}`}
        onClick={() => {
          setAberta(true);
        }}
      >
        <img src={src} alt={titulo} loading="lazy" />
        <span className="pista-anexo-selo" aria-hidden="true">
          <Icon name="search" size="sm" />
          {!miniatura && 'Ampliar'}
        </span>
      </button>

      <Modal
        open={aberta}
        onClose={() => {
          setAberta(false);
        }}
        title={titulo}
        size="lg"
      >
        <VisorComZoom src={src} titulo={titulo} />
      </Modal>
    </>
  );
}
