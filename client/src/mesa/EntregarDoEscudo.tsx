// "Entregar do Escudo" na aba Itens do mestre (issue 243): os itens do Escudo dele, com busca, e um
// botão que entrega cada um ao personagem escolhido no seletor da aba. A entrega é a mesma da página
// do Escudo (itens/entrega.ts); a lista de cima se atualiza com o `character.changed` do servidor.
import { useState } from 'react';
import { espacosDeItens, espacosOcupados, fatiar, type ItemDoMestre } from '@membrana/shared';
import { pedir } from '../auth/api.ts';
import {
  combina,
  doMestre,
  motivoParaNaoEntregar,
  nomeDeQuemRecebe,
  semAcento,
  URL_DOS_ITENS,
  useEntregaNaFicha,
} from '../itens/entrega.ts';
import { Async, Button, Paginacao, Select, Skeleton, useCarga } from '../ui/index.ts';
import { CampoBusca } from './CampoBusca.tsx';

/** Onde ficam os itens sem categoria, como na página do Escudo. */
const SEM_CATEGORIA = 'Outros';
const TODAS = '__todas__';

const categoriaDe = (item: { categoria: string }) => item.categoria || SEM_CATEGORIA;

/** As categorias em ordem alfabética, com Outros no fim. */
export function categoriasDosItens(itens: readonly { categoria: string }[]): string[] {
  return [...new Set(itens.map(categoriaDe))].sort((a, b) =>
    a === SEM_CATEGORIA ? 1 : b === SEM_CATEGORIA ? -1 : a.localeCompare(b),
  );
}

/** Quantos itens do Escudo cada página mostra. */
export const ESCUDO_POR_PAGINA = 8;

const textoDosEspacos = (n: number) => `${String(n)} ${n === 1 ? 'espaço' : 'espaços'}`;

export function EntregarDoEscudo({
  personagemId,
  versao,
}: {
  personagemId: string;
  versao: number;
}) {
  const itens = useCarga(URL_DOS_ITENS, (signal) =>
    pedir<{ itens?: ItemDoMestre[] }>(URL_DOS_ITENS, { signal }).then((r) =>
      (r.itens ?? []).map(doMestre),
    ),
  );
  const { uso, salvando, entregar } = useEntregaNaFicha(personagemId, versao);
  const [busca, setBusca] = useState('');
  const [categoria, setCategoria] = useState(TODAS);
  const [paginaPedida, setPaginaPedida] = useState(1);

  return (
    <section className="col item-secao" aria-label="Entregar do Escudo">
      <h3 className="item-secao-titulo">Entregar do Escudo</h3>
      <Async uso={itens} falha="Os itens do Escudo não carregaram." esqueleto={<Skeleton />}>
        {(lista) =>
          lista.length === 0 ? (
            <p className="small muted">Nenhum item no Escudo. Cadastre na página do Escudo.</p>
          ) : (
            <Async uso={uso} falha="A ficha não carregou." esqueleto={<Skeleton width="70%" />}>
              {({ ficha }) => {
                const nome = nomeDeQuemRecebe(ficha);
                const termo = semAcento(busca);
                const categorias = categoriasDosItens(lista);
                // A escolhida pode ter sumido (o último item dela foi excluído no Escudo).
                const atual = categorias.includes(categoria) ? categoria : TODAS;
                const filtrados = lista.filter(
                  (i) => (atual === TODAS || categoriaDe(i) === atual) && combina(i, termo),
                );
                const { itens: visiveis, pagina } = fatiar(
                  filtrados,
                  paginaPedida,
                  ESCUDO_POR_PAGINA,
                );
                return (
                  <>
                    {categorias.length > 1 && (
                      <Select
                        aria-label="Categoria do Escudo"
                        value={atual}
                        onChange={(e) => {
                          setCategoria(e.target.value);
                          setPaginaPedida(1);
                        }}
                      >
                        <option value={TODAS}>Todas as categorias ({lista.length})</option>
                        {categorias.map((nome) => (
                          <option key={nome} value={nome}>
                            {nome} ({lista.filter((i) => categoriaDe(i) === nome).length})
                          </option>
                        ))}
                      </Select>
                    )}
                    <CampoBusca
                      label="Buscar no Escudo"
                      placeholder="Buscar no Escudo…"
                      value={busca}
                      onChange={(texto) => {
                        setBusca(texto);
                        setPaginaPedida(1);
                      }}
                    />
                    <span className="small muted">
                      {nome}: {espacosOcupados(ficha.itens)}/{espacosDeItens(ficha.atributos)}{' '}
                      espaços ocupados
                    </span>
                    {visiveis.length === 0 ? (
                      <p className="small muted">Nenhum item com esse filtro.</p>
                    ) : (
                      <ul className="item-cartoes">
                        {visiveis.map((item) => {
                          const motivo = motivoParaNaoEntregar(ficha, item);
                          return (
                            <li key={item.chave} className="item-cartao">
                              <div className="row between" style={{ gap: 8 }}>
                                <div className="col" style={{ gap: 2, minWidth: 0 }}>
                                  <b className="small">{item.nome}</b>
                                  <span className="small muted">
                                    {textoDosEspacos(item.espacos)}
                                    {item.categoria && ` · ${item.categoria}`}
                                  </span>
                                </div>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  aria-label={`Entregar ${item.nome} a ${nome}`}
                                  disabled={motivo !== null}
                                  loading={salvando}
                                  onClick={() => void entregar(ficha, item)}
                                >
                                  Entregar a {nome}
                                </Button>
                              </div>
                              {motivo && <span className="small red">{motivo}</span>}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    <Paginacao
                      compacta
                      pagina={pagina}
                      rotulo="Páginas do Escudo"
                      aoMudar={setPaginaPedida}
                    />
                  </>
                );
              }}
            </Async>
          )
        }
      </Async>
    </section>
  );
}
