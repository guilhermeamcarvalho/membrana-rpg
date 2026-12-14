// A moldura da gaveta sobre a mesa (issue 246): o cabeçalho com o título e o fechar, e o corpo que
// rola. A compacta (o mini-Escudo) é estreita e só tão alta quanto o conteúdo, para liberar o mapa;
// ela traz atalhos ao lado do fechar e uma barra de abas fixa logo abaixo do cabeçalho. Com uma
// chave em `lembrarPosicaoEm`, o cabeçalho vira alça: a gaveta vai para onde for arrastada, sempre
// dentro do palco, e volta ao último lugar quando abre de novo. O duplo clique devolve ao canto.
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as EventoDoPonteiro,
  type ReactNode,
} from 'react';
import { Button, cx, Icon } from '../ui/index.ts';
import {
  esquecerPosicao,
  gravarPosicao,
  lerPosicao,
  limitarPosicao,
  type Posicao,
} from './posicaoDaGaveta.ts';

export function GavetaDaMesa({
  titulo,
  aoFechar,
  children,
  compacta = false,
  acoes,
  abas,
  lembrarPosicaoEm,
}: {
  titulo: string;
  aoFechar: () => void;
  children: ReactNode;
  compacta?: boolean;
  /** Ao lado do fechar, à direita do título. */
  acoes?: ReactNode;
  /** A barra de abas, fixa entre o cabeçalho e o corpo. */
  abas?: ReactNode;
  /** A chave do navegador onde fica o último lugar; sem ela, a gaveta não se move. */
  lembrarPosicaoEm?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const [posicao, setPosicao] = useState<Posicao | null>(() =>
    lembrarPosicaoEm ? lerPosicao(lembrarPosicaoEm) : null,
  );
  // O arrasto em andamento, para soltar os ouvintes se a gaveta fechar no meio dele.
  const soltarArrasto = useRef<(() => void) | null>(null);

  /** A posição dentro do palco, pelo tamanho atual da gaveta e do palco. */
  function dentroDoPalco(p: Posicao): Posicao {
    const gaveta = ref.current;
    const palco = gaveta?.offsetParent;
    return limitarPosicao(
      p,
      { largura: gaveta?.offsetWidth ?? 0, altura: gaveta?.offsetHeight ?? 0 },
      { largura: palco?.clientWidth ?? 0, altura: palco?.clientHeight ?? 0 },
    );
  }

  // O lugar guardado pode não caber mais: ao abrir, quando a janela muda e quando a gaveta cresce
  // (uma ameaça aberta, outra aba), ela volta para dentro do palco.
  useLayoutEffect(() => {
    if (!lembrarPosicaoEm) return;
    function ajustar() {
      setPosicao((p) => {
        if (!p) return p;
        const dentro = dentroDoPalco(p);
        return dentro.x === p.x && dentro.y === p.y ? p : dentro;
      });
    }
    ajustar();
    window.addEventListener('resize', ajustar);
    const crescer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(ajustar);
    if (ref.current) crescer?.observe(ref.current);
    return () => {
      window.removeEventListener('resize', ajustar);
      crescer?.disconnect();
    };
  }, [lembrarPosicaoEm]);

  useEffect(
    () => () => {
      soltarArrasto.current?.();
    },
    [],
  );

  function aoApertar(evento: EventoDoPonteiro<HTMLDivElement>) {
    const gaveta = ref.current;
    if (!lembrarPosicaoEm || !gaveta || evento.button !== 0) return;
    // Os botões e o link do cabeçalho continuam sendo clicados, não arrastados.
    if (evento.target instanceof Element && evento.target.closest('button, a, input, select')) {
      return;
    }
    evento.preventDefault();
    const chave = lembrarPosicaoEm;
    const inicio = { x: gaveta.offsetLeft, y: gaveta.offsetTop };
    const de = { x: evento.clientX, y: evento.clientY };
    let ultima: Posicao | null = null;

    function mover(e: PointerEvent) {
      ultima = dentroDoPalco({ x: inicio.x + e.clientX - de.x, y: inicio.y + e.clientY - de.y });
      setPosicao(ultima);
    }
    function soltar() {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      window.removeEventListener('pointercancel', soltar);
      soltarArrasto.current = null;
      if (ultima) gravarPosicao(chave, ultima);
    }
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', soltar);
    soltarArrasto.current = soltar;
  }

  function aoDuploClique(evento: React.MouseEvent<HTMLDivElement>) {
    if (!lembrarPosicaoEm) return;
    if (evento.target instanceof Element && evento.target.closest('button, a')) return;
    setPosicao(null);
    esquecerPosicao(lembrarPosicaoEm);
  }

  return (
    <aside
      ref={ref}
      className={cx('mesa-gaveta', compacta && 'compacta', posicao && 'movida')}
      aria-label={titulo}
      style={
        posicao
          ? { left: `${String(posicao.x)}px`, top: `${String(posicao.y)}px`, right: 'auto' }
          : undefined
      }
    >
      <div
        className={cx('mesa-gaveta-h', lembrarPosicaoEm && 'alca')}
        {...(lembrarPosicaoEm && {
          title: 'Arraste para mover · duplo clique volta ao canto',
          onPointerDown: aoApertar,
          onDoubleClick: aoDuploClique,
        })}
      >
        <h2 className="h3">{titulo}</h2>
        <div className="mesa-gaveta-acoes">
          {acoes}
          <Button
            variant="ghost"
            size="sm"
            icon={<Icon name="close" size="sm" />}
            aria-label={`Fechar ${titulo}`}
            onClick={aoFechar}
          />
        </div>
      </div>
      {abas && <div className="mesa-gaveta-abas">{abas}</div>}
      <div className="mesa-gaveta-b">{children}</div>
    </aside>
  );
}
