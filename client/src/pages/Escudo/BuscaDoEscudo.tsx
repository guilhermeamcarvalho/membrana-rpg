// A janela "Buscar no Escudo" (Ctrl+K). Revelação progressiva: com o campo vazio e sem filtro, só
// a barra de filtros e os recentes; a lista inteira aparece ao digitar ou escolher um tipo. Os
// resultados vêm por grupo (cada cena, com a que está na mesa primeiro, e o que é do caso), até
// LIMITE_POR_GRUPO por grupo, com "Mostrar mais". ↑/↓ andam, Enter abre, Esc fecha.
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { cx, Modal } from '../../ui/index.ts';
import {
  agruparResultados,
  filtrarResultados,
  lembrarRecente,
  lerRecentes,
  pillDoTipo,
  TIPOS_DA_BUSCA,
  type AlvoDaBusca,
  type GrupoDaBusca,
  type ResultadoDaBusca,
  type TipoDaBusca,
} from './busca.ts';

export const LIMITE_POR_GRUPO = 5;

export interface BuscaDoEscudoProps {
  open: boolean;
  onClose: () => void;
  campanhaId: string;
  /** Monta os resultados ao abrir: a lista fica parada enquanto o mestre digita. */
  montarResultados: () => readonly ResultadoDaBusca[];
  aoEscolher: (alvo: AlvoDaBusca) => void;
}

export function BuscaDoEscudo({ open, onClose, ...resto }: BuscaDoEscudoProps) {
  return (
    <Modal open={open} onClose={onClose} title="Buscar no Escudo">
      {/* Montada só aberta: a busca recomeça vazia a cada Ctrl+K. */}
      {open && <Busca {...resto} aoFechar={onClose} />}
    </Modal>
  );
}

type Linha =
  | { tipo: 'resultado'; resultado: ResultadoDaBusca }
  | { tipo: 'mais'; grupo: string; resto: number };

function Busca({
  campanhaId,
  montarResultados,
  aoEscolher,
  aoFechar,
}: Omit<BuscaDoEscudoProps, 'open' | 'onClose'> & { aoFechar: () => void }) {
  const id = useId();
  const campo = useRef<HTMLInputElement>(null);
  const [resultados] = useState(montarResultados);
  const [recentes] = useState(() => lerRecentes(campanhaId));
  const [busca, setBusca] = useState('');
  const [tipo, setTipo] = useState<TipoDaBusca | null>(null);
  const [expandidos, setExpandidos] = useState<ReadonlySet<string>>(() => new Set());
  const [ativo, setAtivo] = useState(0);

  const procurando = busca.trim() !== '' || tipo !== null;
  const grupos: GrupoDaBusca[] = procurando
    ? agruparResultados(filtrarResultados(resultados, busca, tipo))
    : (() => {
        const lembrados = recentes.flatMap((r) => resultados.filter((x) => x.id === r));
        return lembrados.length > 0
          ? [{ grupo: 'Recentes', naMesa: false, resultados: lembrados }]
          : [];
      })();
  // Cada grupo mostra até o limite; o resto fica atrás de "Mostrar mais", que também é uma linha.
  const blocos = grupos.map((g) => {
    const todos = !procurando || expandidos.has(g.grupo);
    const visiveis = todos ? g.resultados : g.resultados.slice(0, LIMITE_POR_GRUPO);
    const linhas: Linha[] = visiveis.map((resultado) => ({ tipo: 'resultado', resultado }));
    const resto = g.resultados.length - visiveis.length;
    if (resto > 0) linhas.push({ tipo: 'mais', grupo: g.grupo, resto });
    return { ...g, linhas };
  });
  const plano = blocos.flatMap((b) => b.linhas);
  const indice = Math.min(ativo, Math.max(plano.length - 1, 0));
  const idDaLinha = (i: number) => `${id}-linha-${String(i)}`;

  function usar(linha: Linha | undefined) {
    if (!linha) return;
    if (linha.tipo === 'mais') {
      // A primeira linha nova fica no lugar do "Mostrar mais": o destaque continua nela.
      setExpandidos((atuais) => new Set(atuais).add(linha.grupo));
      return;
    }
    lembrarRecente(campanhaId, linha.resultado.id);
    aoFechar();
    aoEscolher(linha.resultado.alvo);
  }

  function aoTeclar(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (plano.length === 0) return;
      const passo = e.key === 'ArrowDown' ? 1 : -1;
      const proximo = (indice + passo + plano.length) % plano.length;
      setAtivo(proximo);
      // Nem todo ambiente tem scrollIntoView (o jsdom dos testes não tem).
      const el: Partial<HTMLElement> | null = document.getElementById(idDaLinha(proximo));
      el?.scrollIntoView?.({ block: 'nearest' });
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      usar(plano[indice]);
    }
  }

  function filtrar(proximo: TipoDaBusca) {
    setTipo((atual) => (atual === proximo ? null : proximo));
    setAtivo(0);
    campo.current?.focus();
  }

  return (
    <div className="busca-escudo">
      <input
        ref={campo}
        className="fld"
        type="text"
        role="combobox"
        aria-label="Buscar no Escudo"
        aria-expanded={plano.length > 0}
        aria-controls={`${id}-lista`}
        aria-autocomplete="list"
        aria-activedescendant={plano.length > 0 ? idDaLinha(indice) : undefined}
        placeholder="NPC, pista, sala, ponto, segredo, regra, item…"
        autoComplete="off"
        data-autofocus
        value={busca}
        onChange={(e) => {
          setBusca(e.target.value);
          setAtivo(0);
        }}
        onKeyDown={aoTeclar}
      />

      <div className="busca-escudo-filtros" role="group" aria-label="Filtrar por tipo">
        {TIPOS_DA_BUSCA.map((t) => (
          <button
            key={t.tipo}
            type="button"
            className={cx('busca-escudo-filtro', tipo === t.tipo && 'on')}
            aria-pressed={tipo === t.tipo}
            onClick={() => {
              filtrar(t.tipo);
            }}
          >
            {t.filtro}
          </button>
        ))}
      </div>

      <div id={`${id}-lista`} className="busca-escudo-lista" role="listbox" aria-label="Resultados">
        {!procurando && plano.length === 0 && (
          <p className="small muted busca-escudo-vazia">
            Digite para buscar em todas as cenas do caso, ou escolha um tipo.
          </p>
        )}
        {procurando && plano.length === 0 && (
          <p className="small muted busca-escudo-vazia">Nada encontrado.</p>
        )}
        {blocos.map((b) => (
          <div
            key={b.grupo}
            role="group"
            aria-label={b.naMesa ? `${b.grupo} (na mesa)` : b.grupo}
            className="busca-escudo-bloco"
          >
            <div className="busca-escudo-grupo" aria-hidden="true">
              <span className="busca-escudo-grupo-nome">{b.grupo}</span>
              {b.naMesa && <span className="busca-escudo-na-mesa">na mesa</span>}
            </div>
            {b.linhas.map((linha) => {
              const i = plano.indexOf(linha);
              const comum = {
                id: idDaLinha(i),
                role: 'option' as const,
                'aria-selected': i === indice,
                onMouseMove: () => {
                  if (i !== indice) setAtivo(i);
                },
                onClick: () => {
                  usar(linha);
                },
              };
              return linha.tipo === 'mais' ? (
                <div
                  key={`mais:${linha.grupo}`}
                  {...comum}
                  className={cx('busca-escudo-linha busca-escudo-mais', i === indice && 'ativo')}
                >
                  Mostrar mais {linha.resto}
                </div>
              ) : (
                <div
                  key={linha.resultado.id}
                  {...comum}
                  className={cx('busca-escudo-linha', i === indice && 'ativo')}
                >
                  <span className="busca-escudo-titulo">{linha.resultado.titulo}</span>
                  <span className="busca-escudo-pill">{pillDoTipo(linha.resultado.tipo)}</span>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <p className="busca-escudo-teclas" aria-hidden="true">
        <kbd>↑</kbd>
        <kbd>↓</kbd> navegar · <kbd>Enter</kbd> abrir · <kbd>Esc</kbd> fechar
      </p>
    </div>
  );
}
