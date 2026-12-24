// O menu de contexto do palco (issue 244): uma lista curta no ponto do clique direito (ou do toque
// longo). Abre com o primeiro item em foco; setas andam, Enter escolhe, Esc e clique fora fecham.
import { useEffect, useRef, type KeyboardEvent } from 'react';
import { Icon } from '../ui/index.ts';
import type { AcaoDoMenu, ItemDoMenu } from './menuDoPalco.ts';
import './menu-suspenso.css';

export function MenuDeContexto({
  titulo,
  itens,
  posicao,
  aoEscolher,
  aoFechar,
}: {
  titulo: string;
  itens: readonly ItemDoMenu[];
  /** Onde o menu abre, em px dentro do palco. */
  posicao: { left: number; top: number };
  aoEscolher: (acao: AcaoDoMenu) => void;
  aoFechar: () => void;
}) {
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    caixa.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    const fora = (e: PointerEvent) => {
      if (!caixa.current?.contains(e.target as Node)) aoFechar();
    };
    document.addEventListener('pointerdown', fora, true);
    return () => {
      document.removeEventListener('pointerdown', fora, true);
    };
  }, [aoFechar]);

  function aoTeclar(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      aoFechar();
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const botoes = [
      ...(caixa.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []),
    ];
    const atual = botoes.indexOf(document.activeElement as HTMLButtonElement);
    const passo = e.key === 'ArrowDown' ? 1 : -1;
    botoes[(atual + passo + botoes.length) % botoes.length]?.focus();
  }

  return (
    <div
      ref={caixa}
      className="menu-contexto"
      role="menu"
      aria-label={titulo}
      style={posicao}
      onKeyDown={aoTeclar}
      onContextMenu={(e) => {
        e.preventDefault();
      }}
    >
      <span className="small menu-contexto-titulo" aria-hidden="true">
        {titulo}
      </span>
      {itens.map((item) => (
        <button
          key={item.acao}
          type="button"
          role="menuitem"
          className="menu-contexto-item"
          onClick={() => {
            aoEscolher(item.acao);
          }}
        >
          <Icon name={item.icone} size="sm" />
          {item.rotulo}
        </button>
      ))}
    </div>
  );
}
