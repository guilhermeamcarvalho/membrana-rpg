// Um menu que desce de um botão: "Visão: Mestre ▾" e a sessão no topo da mesa, o "⋯" de cada card
// da ordem de iniciativa. Abre com o primeiro item em foco; setas andam, Esc fecha e devolve o foco
// ao botão, clique fora fecha. Sem itens (o jogador vendo quem está na mesa), é só um quadro.
// A lista vai para o <body> (portal), em posição fixa a partir do botão: nem o card arredondado nem o
// painel que rola cortam as opções; sem espaço embaixo, abre para cima. Rolar ou redimensionar fecha.
import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { cx, Icon, type NomeDoIcone } from '../ui/index.ts';
import './menu-suspenso.css';

export type ItemDoMenuSuspenso =
  | {
      tipo?: 'acao';
      rotulo: string;
      icone?: NomeDoIcone;
      /** Ação que apaga ou encerra: em vermelho. */
      perigo?: boolean;
      desligado?: boolean;
      aoEscolher: () => void;
    }
  | {
      /** Uma escolha entre várias (radio) ou um liga e desliga (checkbox). */
      tipo: 'radio' | 'checkbox';
      rotulo: string;
      marcado: boolean;
      /** A tecla que faz o mesmo, mostrada à direita. */
      tecla?: string;
      aoEscolher: () => void;
    }
  | { tipo: 'separador' };

const PAPEL = { acao: 'menuitem', radio: 'menuitemradio', checkbox: 'menuitemcheckbox' } as const;

export function MenuSuspenso({
  rotulo,
  rotuloDoBotao,
  conteudo,
  className,
  titulo,
  title,
  itens = [],
  antes,
  lado = 'direita',
}: {
  /** O nome acessível do menu. */
  rotulo: string;
  /** O nome do botão, quando o que ele mostra não basta (só um ícone). Sem ele, vale o texto. */
  rotuloDoBotao?: string;
  /** O que o botão mostra. */
  conteudo: ReactNode;
  className?: string;
  /** Um cabeçalho curto no alto do menu. */
  titulo?: string;
  title?: string;
  itens?: readonly ItemDoMenuSuspenso[];
  /** Algo para ler antes dos itens (quem está na mesa). */
  antes?: ReactNode;
  /** De que lado do botão o menu se alinha (a borda da lista que bate com a do botão). */
  lado?: 'direita' | 'esquerda';
}) {
  const [aberto, setAberto] = useState(false);
  const [posicao, setPosicao] = useState<CSSProperties>({});
  const raiz = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const id = useId();
  const comItens = itens.some((i) => i.tipo !== 'separador');

  useEffect(() => {
    if (!aberto) return;
    const primeiro = lista.current?.querySelector<HTMLElement>('[role^="menuitem"]:not(:disabled)');
    (primeiro ?? lista.current)?.focus();
    const dentro = (alvo: EventTarget | null) =>
      alvo instanceof Node &&
      (raiz.current?.contains(alvo) === true || lista.current?.contains(alvo) === true);
    const fora = (e: PointerEvent) => {
      if (!dentro(e.target)) setAberto(false);
    };
    // A posição é do momento em que abriu: se o que está atrás rola, o menu fecha.
    const rolou = (e: Event) => {
      if (!dentro(e.target)) setAberto(false);
    };
    const redimensionou = () => {
      setAberto(false);
    };
    document.addEventListener('pointerdown', fora, true);
    window.addEventListener('scroll', rolou, true);
    window.addEventListener('resize', redimensionou);
    return () => {
      document.removeEventListener('pointerdown', fora, true);
      window.removeEventListener('scroll', rolou, true);
      window.removeEventListener('resize', redimensionou);
    };
  }, [aberto]);

  /** Onde a lista abre: embaixo do botão ou, sem espaço, em cima; alinhada pelo lado pedido. */
  function calcularPosicao(): CSSProperties {
    const r = botao.current?.getBoundingClientRect();
    if (!r) return {};
    const altura = window.innerHeight;
    const abaixo = altura - r.bottom - 8;
    const acima = r.top - 8;
    const paraCima = abaixo < 220 && acima > abaixo;
    return {
      ...(paraCima ? { bottom: altura - r.top + 4 } : { top: r.bottom + 4 }),
      ...(lado === 'direita'
        ? { right: Math.max(8, window.innerWidth - r.right) }
        : { left: Math.max(8, r.left) }),
      maxHeight: Math.max(120, paraCima ? acima : abaixo),
    };
  }

  function fechar() {
    setAberto(false);
    botao.current?.focus();
  }

  function aoTeclar(e: KeyboardEvent<HTMLDivElement>) {
    if (!aberto) return;
    if (e.key === 'Escape') {
      // Não deixa o Esc chegar à mesa (que fecharia a gaveta ou a ferramenta junto).
      e.preventDefault();
      e.stopPropagation();
      fechar();
      return;
    }
    if (e.key === 'Tab') {
      setAberto(false);
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const opcoes = [
      ...(lista.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not(:disabled)') ?? []),
    ];
    const atual = opcoes.indexOf(document.activeElement as HTMLElement);
    const passo = e.key === 'ArrowDown' ? 1 : -1;
    opcoes[(atual + passo + opcoes.length) % opcoes.length]?.focus();
  }

  return (
    <div className="menu-suspenso" ref={raiz} onKeyDown={aoTeclar}>
      <button
        ref={botao}
        type="button"
        className={cx('btn sm', className)}
        aria-label={rotuloDoBotao}
        aria-haspopup={comItens ? 'menu' : 'dialog'}
        aria-expanded={aberto}
        aria-controls={aberto ? id : undefined}
        title={title}
        onClick={() => {
          if (!aberto) setPosicao(calcularPosicao());
          setAberto(!aberto);
        }}
      >
        {conteudo}
      </button>
      {aberto &&
        createPortal(
          <div
            ref={lista}
            id={id}
            className="menu-suspenso-lista"
            role={comItens ? 'menu' : 'dialog'}
            aria-label={rotulo}
            tabIndex={-1}
            // O portal tira a lista da raiz no DOM, mas os eventos do React ainda sobem por ela: o
            // teclado continua chegando ao aoTeclar da raiz.
            style={posicao}
          >
            {titulo && (
              <span className="small menu-suspenso-titulo" aria-hidden={comItens}>
                {titulo}
              </span>
            )}
            {antes}
            {itens.map((item, i) => {
              if (item.tipo === 'separador') {
                return (
                  <span key={`sep-${String(i)}`} className="menu-suspenso-sep" role="separator" />
                );
              }
              const escolher = () => {
                fechar();
                item.aoEscolher();
              };
              if ('marcado' in item) {
                return (
                  <button
                    key={item.rotulo}
                    type="button"
                    role={PAPEL[item.tipo]}
                    tabIndex={-1}
                    className="menu-contexto-item marcavel"
                    aria-checked={item.marcado}
                    onClick={escolher}
                  >
                    <span className="menu-suspenso-marca" aria-hidden="true">
                      {item.marcado && <Icon name="check" size="sm" />}
                    </span>
                    <span className="grow">{item.rotulo}</span>
                    {item.tecla && <kbd className="menu-suspenso-tecla">{item.tecla}</kbd>}
                  </button>
                );
              }
              return (
                <button
                  key={item.rotulo}
                  type="button"
                  role={PAPEL.acao}
                  tabIndex={-1}
                  className={cx('menu-contexto-item', item.perigo && 'perigo')}
                  disabled={item.desligado}
                  onClick={escolher}
                >
                  {item.icone && <Icon name={item.icone} size="sm" />}
                  <span className="grow">{item.rotulo}</span>
                </button>
              );
            })}
          </div>,
          document.body,
        )}
    </div>
  );
}
