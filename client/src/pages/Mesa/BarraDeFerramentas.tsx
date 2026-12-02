// A barra de ferramentas sobre o mapa: Jogar (mover, medir, marcar e as comuns, como Dados) para
// todos; Preparar (mapa, breu, salas, peças, pontos, pistas, névoa) só para o mestre.
import type { Dispatch, SetStateAction } from 'react';
import type { ModoDoPalco } from '../../mesa/medicao.ts';
import { cx, Icon } from '../../ui/index.ts';
import { FERRAMENTAS, type Ferramenta } from './ferramentas.ts';

export interface BarraDeFerramentasProps {
  mestre: boolean;
  temMapa: boolean;
  /** O modo do palco agora (nulo enquanto outra ação toma o clique, como escolher um ponto). */
  modoEfetivo: ModoDoPalco | null;
  painel: Ferramenta | null;
  setPainel: Dispatch<SetStateAction<Ferramenta | null>>;
  setModo: Dispatch<SetStateAction<ModoDoPalco>>;
  prepararAberto: boolean;
  aoAlternarPreparar: () => void;
  /**
   * Celular (4.15, 4.17): só Mover, Medir e Marcar (e Dados para o mestre, que não tem a aba Teste).
   * As ferramentas de preparar a cena ficam no computador.
   */
  celular?: boolean;
}

export function BarraDeFerramentas({
  mestre,
  temMapa,
  modoEfetivo,
  painel,
  setPainel,
  setModo,
  prepararAberto,
  aoAlternarPreparar,
  celular = false,
}: BarraDeFerramentasProps) {
  const ferramentasComuns = celular && !mestre ? [] : FERRAMENTAS.filter((f) => !f.soMestre);
  const ferramentasDoMestre = mestre && !celular ? FERRAMENTAS.filter((f) => f.soMestre) : [];
  /** Trocar de modo fecha o breu (que também toma o clique no mapa). */
  const trocarModo = (proximo: (agora: ModoDoPalco) => ModoDoPalco) => {
    setPainel((agora) => (agora === 'breu' ? null : agora));
    setModo(proximo);
  };
  return (
    <div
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
      {ferramentasComuns.map((f) => (
        <button
          key={f.id}
          type="button"
          className={cx('tbtn', painel === f.id && 'on')}
          aria-pressed={painel === f.id}
          aria-label={f.rotulo}
          aria-keyshortcuts={f.tecla}
          title={`${f.titulo} (tecla ${f.tecla.toUpperCase()})`}
          disabled={f.comMapa && !temMapa}
          onClick={() => {
            setPainel((agora) => (agora === f.id ? null : f.id));
          }}
        >
          <Icon name={f.icone} />
          <span className="tbtn-rotulo">{f.curto}</span>
        </button>
      ))}
      {ferramentasDoMestre.length > 0 && (
        <button
          type="button"
          className="tool-grupo tool-grupo-btn"
          aria-expanded={prepararAberto}
          title={
            prepararAberto
              ? 'Recolher ferramentas de preparação'
              : 'Mostrar ferramentas de preparação'
          }
          onClick={aoAlternarPreparar}
        >
          <span>Preparar</span>
          <Icon name={prepararAberto ? 'down' : 'next'} size="sm" />
        </button>
      )}
      {prepararAberto &&
        ferramentasDoMestre.map((f) => (
          <button
            key={f.id}
            type="button"
            className={cx('tbtn gm', painel === f.id && 'on')}
            aria-pressed={painel === f.id}
            aria-label={f.rotulo}
            aria-keyshortcuts={f.tecla}
            title={
              f.comMapa && !temMapa
                ? `${f.titulo}: ponha um mapa na mesa primeiro`
                : `${f.titulo} (tecla ${f.tecla.toUpperCase()})`
            }
            disabled={f.comMapa && !temMapa}
            onClick={() => {
              setPainel((agora) => (agora === f.id ? null : f.id));
            }}
          >
            <Icon name={f.icone} />
            <span className="tbtn-rotulo">{f.curto}</span>
          </button>
        ))}
    </div>
  );
}
