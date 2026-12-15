// A barra de ferramentas sobre o mapa: Jogar (mover, medir, marcar e as comuns, como Dados) para
// todos; Preparar (mapa e clima, peças, investigação) só para o mestre, em três botões que abrem um
// submenu ao lado (issue 245). As teclas de cada ferramenta continuam valendo sem abrir o submenu.
import {
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type KeyboardEvent as KeyboardEventReact,
  type SetStateAction,
} from 'react';
import type { ModoDoPalco } from '../../mesa/medicao.ts';
import { cx, Icon } from '../../ui/index.ts';
import {
  FERRAMENTAS,
  ferramentasDoGrupo,
  GRUPOS_DO_MESTRE,
  type DefinicaoDeFerramenta,
  type DefinicaoDeGrupo,
  type Ferramenta,
  type GrupoDoMestre,
} from './ferramentas.ts';

export interface BarraDeFerramentasProps {
  mestre: boolean;
  temMapa: boolean;
  /** O modo do palco agora (nulo enquanto outra ação toma o clique, como escolher um ponto). */
  modoEfetivo: ModoDoPalco | null;
  painel: Ferramenta | null;
  setPainel: Dispatch<SetStateAction<Ferramenta | null>>;
  setModo: Dispatch<SetStateAction<ModoDoPalco>>;
  /** O botão de teclado no pé da barra: abre o guia de atalhos (o mesmo da tecla ?). */
  aoAbrirAtalhos?: () => void;
  /**
   * Celular (4.15, 4.17): só Mover, Medir e Marcar (e Dados para o mestre, que não tem a aba Teste).
   * As ferramentas de preparar a cena ficam no computador.
   */
  celular?: boolean;
}

const tecla = (f: DefinicaoDeFerramenta) => f.tecla.toUpperCase();

/** "Peças: Tokens e NPCs (T), Props (O), Salas (S)". */
function dicaDoGrupo(grupo: DefinicaoDeGrupo): string {
  const itens = ferramentasDoGrupo(grupo).map((f) => `${f.titulo} (${tecla(f)})`);
  return `${grupo.titulo}: ${itens.join(', ')}`;
}

export function BarraDeFerramentas({
  mestre,
  temMapa,
  modoEfetivo,
  painel,
  setPainel,
  setModo,
  aoAbrirAtalhos,
  celular = false,
}: BarraDeFerramentasProps) {
  const ferramentasComuns = celular && !mestre ? [] : FERRAMENTAS.filter((f) => !f.soMestre);
  const grupos = mestre && !celular ? GRUPOS_DO_MESTRE : [];
  const [grupoAberto, setGrupoAberto] = useState<GrupoDoMestre | null>(null);
  const [topoDoSubmenu, setTopoDoSubmenu] = useState(0);
  const barra = useRef<HTMLDivElement>(null);
  const submenu = useRef<HTMLDivElement>(null);
  const botoesDosGrupos = useRef(new Map<GrupoDoMestre, HTMLButtonElement>());

  // Abrir uma ferramenta (pelo submenu ou pela tecla) fecha o submenu.
  const [painelVisto, setPainelVisto] = useState(painel);
  if (painel !== painelVisto) {
    setPainelVisto(painel);
    setGrupoAberto(null);
  }

  const grupo = grupos.find((g) => g.id === grupoAberto) ?? null;

  // O submenu abre com o foco no primeiro item; um clique fora dele (ou na barra) o fecha.
  useEffect(() => {
    if (!grupoAberto) return;
    submenu.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    const fora = (e: PointerEvent) => {
      const alvo = e.target as Node | null;
      if (!alvo || submenu.current?.contains(alvo)) return;
      if (botoesDosGrupos.current.get(grupoAberto)?.contains(alvo)) return;
      setGrupoAberto(null);
    };
    document.addEventListener('pointerdown', fora);
    return () => {
      document.removeEventListener('pointerdown', fora);
    };
  }, [grupoAberto]);

  function alternarGrupo(id: GrupoDoMestre) {
    if (grupoAberto === id) {
      setGrupoAberto(null);
      return;
    }
    const botao = botoesDosGrupos.current.get(id);
    const el = barra.current;
    if (botao && el) setTopoDoSubmenu(el.offsetTop + botao.offsetTop - el.scrollTop);
    setGrupoAberto(id);
  }

  function fecharSubmenu() {
    const id = grupoAberto;
    setGrupoAberto(null);
    if (id) botoesDosGrupos.current.get(id)?.focus();
  }

  /** Setas andam pelo submenu; Esc o fecha e devolve o foco ao botão do grupo. */
  function aoTeclarNoSubmenu(e: KeyboardEventReact<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      e.nativeEvent.stopImmediatePropagation();
      fecharSubmenu();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const itens = [
      ...(submenu.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []),
    ];
    const atual = itens.indexOf(document.activeElement as HTMLButtonElement);
    const passo = e.key === 'ArrowDown' ? 1 : -1;
    itens[(atual + passo + itens.length) % itens.length]?.focus();
  }

  /** Trocar de modo fecha o breu (que também toma o clique no mapa). */
  const trocarModo = (proximo: (agora: ModoDoPalco) => ModoDoPalco) => {
    setPainel((agora) => (agora === 'breu' ? null : agora));
    setModo(proximo);
  };
  return (
    <>
      <div
        ref={barra}
        className="tool"
        role="toolbar"
        aria-label={mestre ? 'Ferramentas' : 'Ferramentas do jogador'}
        aria-orientation="vertical"
      >
        <span className="tool-grupo" aria-hidden="true">
          Jogar
        </span>
        <button
          type="button"
          className={cx('tbtn', modoEfetivo === 'mover' && 'on')}
          aria-pressed={modoEfetivo === 'mover'}
          aria-label={mestre ? 'Mover' : 'Mover meu token'}
          title="Mover peças e o mapa (tecla V)"
          aria-keyshortcuts="v"
          disabled={!temMapa}
          onClick={() => {
            trocarModo(() => 'mover');
          }}
        >
          <Icon name="hand" />
          <span className="tbtn-rotulo">Mover</span>
        </button>
        <button
          type="button"
          className={cx('tbtn', modoEfetivo === 'medir' && 'on')}
          aria-pressed={modoEfetivo === 'medir'}
          aria-label="Medir distância"
          title="Medir distância: 1 quadrado = 1,5 m (tecla M)"
          aria-keyshortcuts="m"
          disabled={!temMapa}
          onClick={() => {
            trocarModo((agora) => (agora === 'medir' ? 'mover' : 'medir'));
          }}
        >
          <Icon name="ruler" />
          <span className="tbtn-rotulo">Medir</span>
        </button>
        <button
          type="button"
          className={cx('tbtn', modoEfetivo === 'marcar' && 'on')}
          aria-pressed={modoEfetivo === 'marcar'}
          aria-label="Marcar um ponto para todos"
          title="Marcar um ponto: todos veem um pulso (tecla P)"
          aria-keyshortcuts="p"
          disabled={!temMapa}
          onClick={() => {
            trocarModo((agora) => (agora === 'marcar' ? 'mover' : 'marcar'));
          }}
        >
          <Icon name="target" />
          <span className="tbtn-rotulo">Marcar</span>
        </button>
        {/* No celular, só Mover, Medir e Marcar (4.15): o molde é do computador. */}
        {!celular && (
          <button
            type="button"
            className={cx('tbtn', modoEfetivo === 'area' && 'on')}
            aria-pressed={modoEfetivo === 'area'}
            aria-label="Pôr molde de área"
            title="Molde de área: círculo, cone ou linha, todos veem (tecla X)"
            aria-keyshortcuts="x"
            disabled={!temMapa}
            onClick={() => {
              trocarModo((agora) => (agora === 'area' ? 'mover' : 'area'));
            }}
          >
            <Icon name="area" />
            <span className="tbtn-rotulo">Área</span>
          </button>
        )}
        {ferramentasComuns.map((f) => (
          <button
            key={f.id}
            type="button"
            className={cx('tbtn', painel === f.id && 'on')}
            aria-pressed={painel === f.id}
            aria-label={f.rotulo}
            aria-keyshortcuts={f.tecla}
            title={`${f.titulo} (tecla ${tecla(f)})`}
            disabled={f.comMapa && !temMapa}
            onClick={() => {
              setPainel((agora) => (agora === f.id ? null : f.id));
            }}
          >
            <Icon name={f.icone} />
            <span className="tbtn-rotulo">{f.curto}</span>
          </button>
        ))}
        {grupos.length > 0 && (
          <span className="tool-grupo" aria-hidden="true">
            Preparar
          </span>
        )}
        {grupos.map((g) => {
          const itens = ferramentasDoGrupo(g);
          // O grupo mostra o ícone e o nome da ferramenta aberta dele.
          const ativa = itens.find((f) => f.id === painel);
          const semUso = !temMapa && itens.every((f) => f.comMapa);
          return (
            <button
              key={g.id}
              ref={(el) => {
                if (el) botoesDosGrupos.current.set(g.id, el);
                else botoesDosGrupos.current.delete(g.id);
              }}
              type="button"
              className={cx('tbtn gm tbtn-grupo', (ativa || grupoAberto === g.id) && 'on')}
              aria-haspopup="true"
              aria-expanded={grupoAberto === g.id}
              aria-label={ativa ? `${g.titulo}: ${ativa.titulo} aberta` : g.titulo}
              title={semUso ? `${g.titulo}: ponha um mapa na mesa primeiro` : dicaDoGrupo(g)}
              disabled={semUso}
              onClick={() => {
                alternarGrupo(g.id);
              }}
            >
              <Icon name={ativa?.icone ?? g.icone} />
              <span className="tbtn-rotulo">{ativa?.curto ?? g.titulo}</span>
              <span className="tbtn-seta" aria-hidden="true" />
            </button>
          );
        })}
        {aoAbrirAtalhos && !celular && (
          <button
            type="button"
            className="tbtn tbtn-atalhos"
            aria-label="Atalhos do teclado"
            title="Atalhos do teclado (tecla ?)"
            aria-keyshortcuts="?"
            onClick={aoAbrirAtalhos}
          >
            <span aria-hidden="true">?</span>
          </button>
        )}
      </div>
      {grupo && (
        <div
          ref={submenu}
          className="tool-submenu"
          role="group"
          aria-label={grupo.titulo}
          style={{ top: topoDoSubmenu }}
          onKeyDown={aoTeclarNoSubmenu}
        >
          <span className="tool-submenu-titulo" aria-hidden="true">
            {grupo.titulo}
          </span>
          {ferramentasDoGrupo(grupo).map((f) => (
            <button
              key={f.id}
              type="button"
              className={cx('tool-submenu-item', painel === f.id && 'on')}
              aria-pressed={painel === f.id}
              aria-label={f.rotulo}
              aria-keyshortcuts={f.tecla}
              title={
                f.comMapa && !temMapa ? `${f.titulo}: ponha um mapa na mesa primeiro` : undefined
              }
              disabled={f.comMapa && !temMapa}
              onClick={() => {
                setPainel((agora) => (agora === f.id ? null : f.id));
                setGrupoAberto(null);
              }}
            >
              <Icon name={f.icone} size="sm" />
              <span className="tool-submenu-nome">{f.titulo}</span>
              <kbd>{tecla(f)}</kbd>
            </button>
          ))}
        </div>
      )}
    </>
  );
}
