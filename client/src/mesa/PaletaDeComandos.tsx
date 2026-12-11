// A paleta de comandos da mesa (Ctrl+K, issue 245): um campo de busca e a lista do que dá para
// fazer agora (ferramentas, ações, cenas e o que está na cena). ↑/↓ escolhem, Enter executa, Esc
// fecha. Quem monta os itens é a página da Mesa; aqui só se busca e se escolhe.
import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import { cx, Icon, Modal } from '../ui/index.ts';
import { filtrarPaleta, type ItemDaPaleta } from './paleta.ts';

export interface PaletaDeComandosProps {
  open: boolean;
  onClose: () => void;
  /** Monta os itens ao abrir: a lista fica parada enquanto a pessoa digita. */
  montarItens: () => readonly ItemDaPaleta[];
}

export function PaletaDeComandos({ open, onClose, montarItens }: PaletaDeComandosProps) {
  return (
    <Modal open={open} onClose={onClose} title="Comandos">
      {/* Montada só aberta: a busca recomeça vazia a cada Ctrl+K. */}
      {open && <BuscaDaPaleta montarItens={montarItens} aoFechar={onClose} />}
    </Modal>
  );
}

function BuscaDaPaleta({
  montarItens,
  aoFechar,
}: {
  montarItens: () => readonly ItemDaPaleta[];
  aoFechar: () => void;
}) {
  const id = useId();
  const [itens] = useState(montarItens);
  const [busca, setBusca] = useState('');
  const [ativo, setAtivo] = useState(0);
  // As seções na ordem em que aparecem; a lista plana (na mesma ordem) é a das setas.
  const secoes = useMemo(() => {
    const porSecao = new Map<string, ItemDaPaleta[]>();
    for (const item of filtrarPaleta(itens, busca)) {
      porSecao.set(item.secao, [...(porSecao.get(item.secao) ?? []), item]);
    }
    return [...porSecao];
  }, [itens, busca]);
  const plano = secoes.flatMap(([, lista]) => lista);
  const indice = Math.min(ativo, Math.max(plano.length - 1, 0));
  const idDoItem = (i: number) => `${id}-item-${String(i)}`;

  function executar(item: ItemDaPaleta | undefined) {
    if (!item) return;
    aoFechar();
    item.executar();
  }

  function aoTeclar(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (plano.length === 0) return;
      const passo = e.key === 'ArrowDown' ? 1 : -1;
      const proximo = (indice + passo + plano.length) % plano.length;
      setAtivo(proximo);
      // Nem todo ambiente tem scrollIntoView (o jsdom dos testes não tem).
      const el: Partial<HTMLElement> | null = document.getElementById(idDoItem(proximo));
      el?.scrollIntoView?.({ block: 'nearest' });
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      executar(plano[indice]);
    }
  }

  return (
    <div className="paleta">
      <input
        className="fld"
        type="text"
        role="combobox"
        aria-label="Buscar comando"
        aria-expanded="true"
        aria-controls={`${id}-lista`}
        aria-autocomplete="list"
        aria-activedescendant={plano.length > 0 ? idDoItem(indice) : undefined}
        placeholder="Ferramenta, cena, token, sala, pista…"
        autoComplete="off"
        data-autofocus
        value={busca}
        onChange={(e) => {
          setBusca(e.target.value);
          setAtivo(0);
        }}
        onKeyDown={aoTeclar}
      />
      <div id={`${id}-lista`} className="paleta-lista" role="listbox" aria-label="Comandos">
        {plano.length === 0 && <p className="small muted paleta-vazia">Nada encontrado.</p>}
        {secoes.map(([secao, lista]) => (
          <div key={secao} role="group" aria-label={secao}>
            <div className="paleta-secao" aria-hidden="true">
              {secao}
            </div>
            {lista.map((item) => {
              const i = plano.indexOf(item);
              return (
                <div
                  key={item.id}
                  id={idDoItem(i)}
                  role="option"
                  aria-selected={i === indice}
                  className={cx('paleta-item', i === indice && 'ativo')}
                  onMouseMove={() => {
                    if (i !== indice) setAtivo(i);
                  }}
                  onClick={() => {
                    executar(item);
                  }}
                >
                  {item.icone ? <Icon name={item.icone} size="sm" /> : <span />}
                  <span className="paleta-titulo">{item.titulo}</span>
                  {item.dica && <kbd>{item.dica}</kbd>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
