// Itens no Escudo do mestre (/api/me/itens): são do mestre e valem em todos os casos dele. Na
// primeira vez, o catálogo pronto (que saiu do Arquivo) entra na lista como itens dele, para editar
// ou excluir. A lista fica na seção, uma categoria por vez (escolhida numa lista suspensa), com
// editar, excluir e entregar. O cadastro abre num modal: escolhe a categoria numa lista (ou cria uma
// nova) e pode ligar dados ao item (numa arma, o do teste e o do dano) e a estrutura que a mesa usa
// (issue 239): ações, cargas, efeitos passivos e maldição. Entregar põe o item no inventário de uma
// ficha do caso com tudo isso, respeitando o limite de espaços, com "Desfazer" no aviso.
import { useState, type SyntheticEvent } from 'react';
import {
  espacosDeItens,
  espacosOcupados,
  estruturaDoItem,
  MAX_DADOS_DO_ITEM,
  textoDosDadosDoItem,
  type DadoDoItem,
  type EstruturaDoItem,
  type FichaOp2,
  type ItemDaFicha,
  type ItemDoMestre,
  type Personagem,
  type PersonagemNaMesa,
} from '@membrana/shared';
import { ErroDaApi, pedir } from '../../auth/api.ts';
import { EditorDaEstrutura } from '../../itens/EditorDaEstrutura.tsx';
import { estruturaLimpa, etiquetasDaEstrutura } from '../../itens/estrutura.ts';
import { primeiroNome } from '../../personagens/formatos.ts';
import {
  Async,
  Button,
  Field,
  Icon,
  Input,
  Modal,
  Select,
  Skeleton,
  Tag,
  Textarea,
  useCarga,
  useToast,
} from '../../ui/index.ts';
import { MAX_ITENS, novoIdDeItem } from '../Ficha/Abas.tsx';

const URL_DOS_ITENS = '/api/me/itens';

/** Um item do mestre como a lista e a entrega o veem. */
interface ItemNaLista extends EstruturaDoItem {
  chave: string;
  nome: string;
  categoria: string;
  espacos: number;
  descricao: string;
  dados: DadoDoItem[];
}

const doMestre = (item: ItemDoMestre): ItemNaLista => ({
  chave: item.id,
  nome: item.nome,
  categoria: item.categoria,
  espacos: item.espacos,
  descricao: item.descricao,
  dados: item.dados,
  ...estruturaDoItem(item),
});

/** Para a busca: sem acento e sem diferença de maiúscula. */
const semAcento = (texto: string) =>
  texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const combina = (item: ItemNaLista, termo: string) =>
  !termo ||
  semAcento(
    `${item.nome} ${item.categoria} ${item.descricao} ${textoDosDadosDoItem(item.dados)}`,
  ).includes(termo);

const textoDosEspacos = (n: number) => `${String(n)} ${n === 1 ? 'espaço' : 'espaços'}`;

/** O que o item mostra embaixo do nome: espaços, categoria, os dados e a estrutura. */
function Resumo({ item }: { item: ItemNaLista }) {
  const etiquetas = etiquetasDaEstrutura(item);
  return (
    <>
      <span className="small muted">
        {textoDosEspacos(item.espacos)}
        {item.categoria && ` · ${item.categoria}`}
      </span>
      {item.dados.length > 0 && (
        <span className="row wrapx escudo-item-dados" aria-label="Dados do item">
          {item.dados.map((d, i) => (
            <Tag key={i}>
              {d.rotulo} {d.expressao}
            </Tag>
          ))}
        </span>
      )}
      {etiquetas.length > 0 && (
        <span className="row wrapx escudo-item-dados" aria-label="Ações e efeitos do item">
          {etiquetas.map((texto) => (
            <Tag key={texto} tone="blue">
              {texto}
            </Tag>
          ))}
        </span>
      )}
    </>
  );
}

/* ---------- Entregar a uma ficha do caso ---------- */

function EntregarNaFicha({ item, personagemId }: { item: ItemNaLista; personagemId: string }) {
  const toast = useToast();
  const url = `/api/personagens/${encodeURIComponent(personagemId)}`;
  const uso = useCarga(url, (signal) =>
    pedir<{ personagem: Personagem }>(url, { signal }).then((r) => r.personagem),
  );
  const [salvando, setSalvando] = useState(false);

  async function salvarItens(ficha: FichaOp2, itens: ItemDaFicha[]) {
    const { personagem } = await pedir<{ personagem: Personagem }>(url, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ficha: { ...ficha, itens } }),
    });
    uso.mudar(() => personagem);
    return personagem.ficha;
  }

  return (
    <Async uso={uso} falha="A ficha não carregou." esqueleto={<Skeleton width="60%" />}>
      {({ ficha }) => {
        const espacos = espacosDeItens(ficha.atributos);
        const ocupados = espacosOcupados(ficha.itens);
        const nome = primeiroNome(ficha.nome) || ficha.nome;
        const motivo =
          ficha.itens.length >= MAX_ITENS
            ? `O inventário de ${nome} atingiu o máximo de ${String(MAX_ITENS)} itens.`
            : ocupados + item.espacos > espacos
              ? `Sem espaço no inventário de ${nome} (${String(ocupados)}/${String(espacos)} espaços).`
              : null;

        async function entregar() {
          if (motivo || salvando) return;
          const antes = ficha.itens;
          // O item vai inteiro: dados, ações, cargas, passivo e maldição (issue 239).
          const novo: ItemDaFicha = {
            id: novoIdDeItem(antes, Date.now()),
            nome: item.nome.slice(0, 80),
            descricao: item.descricao.slice(0, 500),
            espacos: item.espacos,
            ...(item.categoria && { categoria: item.categoria }),
            ...(item.dados.length > 0 && { dados: item.dados }),
            ...estruturaDoItem(item),
          };
          setSalvando(true);
          try {
            const salva = await salvarItens(ficha, [...antes, novo]);
            toast.show({
              type: 'ok',
              title: `${item.nome} entregue a ${nome}`,
              text: `${String(espacosOcupados(salva.itens))}/${String(espacos)} espaços ocupados.`,
              action: {
                label: 'Desfazer',
                onClick: () => {
                  void salvarItens(salva, antes).then(
                    () => {
                      toast.show({ type: 'info', title: `${item.nome} saiu do inventário` });
                    },
                    () => {
                      toast.show({
                        type: 'err',
                        title: 'Não foi possível desfazer',
                        text: 'Tire o item direto na ficha.',
                      });
                    },
                  );
                },
              },
            });
          } catch (e) {
            toast.show({
              type: 'err',
              title: 'Não deu para entregar o item',
              text: e instanceof ErroDaApi ? e.message : 'Tente de novo em instantes.',
            });
          } finally {
            setSalvando(false);
          }
        }

        return (
          <div className="col" style={{ gap: 6 }}>
            <span className="small muted">
              {ocupados}/{espacos} espaços ocupados
            </span>
            {motivo && (
              <span className="small red" role="alert">
                {motivo}
              </span>
            )}
            <Button
              size="sm"
              variant="primary"
              disabled={motivo !== null}
              loading={salvando}
              onClick={() => void entregar()}
            >
              Entregar a {nome}
            </Button>
          </div>
        );
      }}
    </Async>
  );
}

function Entregar({
  item,
  personagens,
}: {
  item: ItemNaLista;
  personagens: readonly PersonagemNaMesa[];
}) {
  const [alvo, setAlvo] = useState(personagens[0]?.id ?? '');
  if (personagens.length === 0) {
    return <p className="small muted">Nenhum personagem no caso para receber o item.</p>;
  }
  return (
    <div className="col escudo-item-entrega" style={{ gap: 6 }}>
      <Select
        aria-label={`Personagem que recebe ${item.nome}`}
        value={alvo}
        onChange={(e) => {
          setAlvo(e.target.value);
        }}
      >
        {personagens.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nome}
          </option>
        ))}
      </Select>
      {alvo && <EntregarNaFicha key={alvo} item={item} personagemId={alvo} />}
    </div>
  );
}

/* ---------- Cadastro do mestre ---------- */

interface Rascunho {
  nome: string;
  categoria: string;
  espacos: string;
  descricao: string;
  dados: { rotulo: string; expressao: string }[];
  estrutura: EstruturaDoItem;
}

const VAZIO: Rascunho = {
  nome: '',
  categoria: '',
  espacos: '1',
  descricao: '',
  dados: [],
  estrutura: {},
};

const rascunhoDe = (item: ItemDoMestre): Rascunho => ({
  nome: item.nome,
  categoria: item.categoria,
  espacos: String(item.espacos),
  descricao: item.descricao,
  dados: item.dados.map((d) => ({ ...d })),
  estrutura: estruturaDoItem(item),
});

/** O valor do seletor de categoria que abre o campo de uma categoria nova. */
const NOVA_CATEGORIA = '__nova__';

/** Para que servem os dados mais comuns (o campo aceita qualquer outro). */
const ROTULOS_DE_DADO = ['Teste', 'Dano', 'Cura'];

function FormularioDoItem({
  inicial,
  categorias,
  aoSalvar,
  aoCancelar,
}: {
  inicial: Rascunho;
  /** As categorias que já existem (catálogo pronto e itens do mestre), para escolher na lista. */
  categorias: readonly string[];
  aoSalvar: (dados: Rascunho) => Promise<Record<string, string> | null>;
  aoCancelar: () => void;
}) {
  const [r, setR] = useState(inicial);
  const [criandoCategoria, setCriandoCategoria] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);
  const mudar = (campos: Partial<Rascunho>) => {
    setR((atual) => ({ ...atual, ...campos }));
  };
  const mudarDado = (i: number, campos: Partial<Rascunho['dados'][number]>) => {
    setR((atual) => ({
      ...atual,
      dados: atual.dados.map((d, j) => (j === i ? { ...d, ...campos } : d)),
    }));
  };
  // A categoria do item em edição sempre aparece na lista, mesmo que só ele a use.
  const opcoes = [...new Set([...categorias, inicial.categoria].filter(Boolean))].sort((a, b) =>
    a.localeCompare(b),
  );

  async function enviar(e: SyntheticEvent) {
    e.preventDefault();
    if (salvando) return;
    setSalvando(true);
    const problemas = await aoSalvar(r);
    setSalvando(false);
    if (problemas) setErros(problemas);
  }

  return (
    <form className="col escudo-item-form" onSubmit={(e) => void enviar(e)} noValidate>
      <Field label="Nome" error={erros['nome']}>
        <Input
          maxLength={80}
          value={r.nome}
          placeholder="Ex.: Facão"
          onChange={(e) => {
            mudar({ nome: e.target.value });
          }}
        />
      </Field>
      <div className="row" style={{ gap: 8, alignItems: 'flex-end' }}>
        {criandoCategoria ? (
          <Field label="Nova categoria" error={erros['categoria']} className="grow">
            <Input
              maxLength={40}
              autoFocus
              value={r.categoria}
              placeholder="Ex.: Armas"
              onChange={(e) => {
                mudar({ categoria: e.target.value });
              }}
            />
          </Field>
        ) : (
          <Field label="Categoria" error={erros['categoria']} className="grow">
            <Select
              value={r.categoria}
              onChange={(e) => {
                if (e.target.value === NOVA_CATEGORIA) {
                  setCriandoCategoria(true);
                  mudar({ categoria: '' });
                } else {
                  mudar({ categoria: e.target.value });
                }
              }}
            >
              <option value="">Sem categoria</option>
              {opcoes.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              <option value={NOVA_CATEGORIA}>+ Nova categoria…</option>
            </Select>
          </Field>
        )}
        <Field label="Espaços" error={erros['espacos']}>
          <Input
            type="number"
            inputMode="numeric"
            min={0}
            max={20}
            style={{ width: 80 }}
            value={r.espacos}
            onChange={(e) => {
              mudar({ espacos: e.target.value });
            }}
          />
        </Field>
      </div>
      {criandoCategoria && (
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setCriandoCategoria(false);
            mudar({ categoria: inicial.categoria });
          }}
        >
          Escolher da lista
        </Button>
      )}
      <Field label="Descrição" error={erros['descricao']}>
        <Textarea
          maxLength={500}
          rows={3}
          value={r.descricao}
          placeholder="O que o item faz na mesa."
          onChange={(e) => {
            mudar({ descricao: e.target.value });
          }}
        />
      </Field>

      <fieldset className="col escudo-item-dados-form">
        <legend className="lab">Dados do item</legend>
        <p className="small muted">
          Numa arma, o do teste e o do dano. Vale um dado (d8, 2d6+1) ou a rolagem alta ou baixa com
          bônus, como no livro (RA+2, RB).
        </p>
        <datalist id="rotulos-de-dado">
          {ROTULOS_DE_DADO.map((rotulo) => (
            <option key={rotulo} value={rotulo} />
          ))}
        </datalist>
        {r.dados.map((d, i) => {
          const numero = String(i + 1);
          const erro = erros[`dados.${String(i)}.rotulo`] ?? erros[`dados.${String(i)}.expressao`];
          return (
            <div key={i} className="col" style={{ gap: 2 }}>
              <div className="row" style={{ gap: 6 }}>
                <Input
                  className="grow"
                  maxLength={30}
                  list="rotulos-de-dado"
                  aria-label={`Para que serve o dado ${numero}`}
                  placeholder="Teste, Dano…"
                  value={d.rotulo}
                  onChange={(e) => {
                    mudarDado(i, { rotulo: e.target.value });
                  }}
                />
                <Input
                  maxLength={20}
                  style={{ width: 96 }}
                  aria-label={`Dado ${numero}`}
                  placeholder="d8, RA+2"
                  value={d.expressao}
                  onChange={(e) => {
                    mudarDado(i, { expressao: e.target.value });
                  }}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Icon name="close" size="sm" />}
                  aria-label={`Tirar o dado ${numero}`}
                  onClick={() => {
                    setR((atual) => ({ ...atual, dados: atual.dados.filter((_, j) => j !== i) }));
                  }}
                />
              </div>
              {erro && (
                <span className="small red" role="alert">
                  {erro}
                </span>
              )}
            </div>
          );
        })}
        {erros['dados'] && (
          <span className="small red" role="alert">
            {erros['dados']}
          </span>
        )}
        <Button
          size="sm"
          icon={<Icon name="dice" size="sm" />}
          disabled={r.dados.length >= MAX_DADOS_DO_ITEM}
          onClick={() => {
            // O primeiro dado costuma ser o do teste; o segundo, o do dano.
            const rotulo = ROTULOS_DE_DADO[Math.min(r.dados.length, 1)] ?? '';
            mudar({ dados: [...r.dados, { rotulo, expressao: '' }] });
          }}
        >
          Adicionar dado
        </Button>
      </fieldset>

      <EditorDaEstrutura
        valor={r.estrutura}
        erros={erros}
        aoMudar={(estrutura) => {
          mudar({ estrutura });
        }}
      />

      <div className="row end" style={{ gap: 6 }}>
        <Button size="sm" variant="ghost" onClick={aoCancelar}>
          Cancelar
        </Button>
        <Button size="sm" variant="primary" type="submit" loading={salvando}>
          Salvar item
        </Button>
      </div>
    </form>
  );
}

/** Um item da lista: editar (abre o cadastro), excluir (pede confirmação) e entregar. */
function LinhaDoItem({
  item,
  personagens,
  aoEditar,
  aoExcluir,
}: {
  item: ItemDoMestre;
  personagens: readonly PersonagemNaMesa[];
  aoEditar: () => void;
  aoExcluir: () => void;
}) {
  const [excluindo, setExcluindo] = useState(false);
  const [entregando, setEntregando] = useState(false);
  const naLista = doMestre(item);
  return (
    <li className="col escudo-item">
      <div className="row between" style={{ gap: 8, alignItems: 'flex-start' }}>
        <div className="col" style={{ gap: 2, minWidth: 0 }}>
          <b className="small">{item.nome}</b>
          <Resumo item={naLista} />
        </div>
        <div className="row" style={{ gap: 2 }}>
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name="edit" size="sm" />}
            aria-label={`Editar ${item.nome}`}
            onClick={aoEditar}
          />
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name="trash" size="sm" />}
            aria-label={`Excluir ${item.nome}`}
            onClick={() => {
              setExcluindo(true);
            }}
          />
          <Button
            size="sm"
            variant={entregando ? 'primary' : 'secondary'}
            aria-expanded={entregando}
            aria-label={`Entregar ${item.nome}`}
            onClick={() => {
              setEntregando((v) => !v);
            }}
          >
            Entregar
          </Button>
        </div>
      </div>
      {item.descricao && <p className="small muted escudo-item-desc">{item.descricao}</p>}
      {excluindo && (
        <div className="row between escudo-item-entrega" role="alert">
          <span className="small">
            Excluir {item.nome}? As fichas que já o receberam ficam com ele.
          </span>
          <div className="row" style={{ gap: 4 }}>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setExcluindo(false);
              }}
            >
              Cancelar
            </Button>
            <Button
              size="sm"
              variant="danger"
              aria-label={`Confirmar a exclusão de ${item.nome}`}
              onClick={aoExcluir}
            >
              Excluir
            </Button>
          </div>
        </div>
      )}
      {entregando && <Entregar item={naLista} personagens={personagens} />}
    </li>
  );
}

/** Onde ficam os itens sem categoria. */
const SEM_CATEGORIA = 'Outros';

/** O valor do seletor que mostra todas as categorias de uma vez. */
const TODAS = '__todas__';

/** Agrupa pela categoria, em ordem alfabética; sem categoria vai para "Outros", no fim. */
function porCategoria<T extends { categoria: string }>(itens: readonly T[]): [string, T[]][] {
  const grupos = new Map<string, T[]>();
  for (const item of itens) {
    const nome = item.categoria || SEM_CATEGORIA;
    grupos.set(nome, [...(grupos.get(nome) ?? []), item]);
  }
  return [...grupos].sort(([a], [b]) =>
    a === SEM_CATEGORIA ? 1 : b === SEM_CATEGORIA ? -1 : a.localeCompare(b),
  );
}

/* ---------- A seção ---------- */

export function ItensDoEscudo({ personagens }: { personagens: readonly PersonagemNaMesa[] }) {
  const avisos = useToast();
  const uso = useCarga(URL_DOS_ITENS, (signal) =>
    // Resposta sem a lista (um servidor antigo, sem a rota) vira lista vazia: a página segue.
    pedir<{ itens?: ItemDoMestre[] }>(URL_DOS_ITENS, { signal }).then((r) => r.itens ?? []),
  );
  /** O cadastro aberto (no modal): um item novo (`null`) ou o item em edição. */
  const [cadastro, setCadastro] = useState<{ item: ItemDoMestre | null } | null>(null);
  /** A categoria escolhida para consultar; sem escolha, a primeira da lista. */
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [busca, setBusca] = useState('');

  const meus = uso.carga.estado === 'pronto' ? uso.carga.dados : [];
  const categorias = [...new Set(meus.map((i) => i.categoria).filter(Boolean))];

  async function salvar(dados: Rascunho, id: string | null) {
    const corpo = {
      nome: dados.nome,
      categoria: dados.categoria,
      espacos: Number(dados.espacos),
      descricao: dados.descricao,
      dados: dados.dados,
      ...estruturaLimpa(dados.estrutura),
    };
    try {
      const { item } = await pedir<{ item: ItemDoMestre }>(
        id ? `${URL_DOS_ITENS}/${encodeURIComponent(id)}` : URL_DOS_ITENS,
        {
          method: id ? 'PUT' : 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(corpo),
        },
      );
      // A lista ainda carregando (salvou logo ao abrir): busca de novo, em vez de perder o item.
      if (uso.carga.estado === 'pronto') {
        uso.mudar((lista) => (id ? lista.map((i) => (i.id === id ? item : i)) : [...lista, item]));
      } else {
        uso.recarregar();
      }
      // A lista passa a mostrar a categoria do item salvo, para ele aparecer na hora.
      setEscolhida((atual) => (atual === TODAS ? TODAS : item.categoria || SEM_CATEGORIA));
      avisos.show({ type: 'ok', title: id ? 'Item atualizado' : `${item.nome} cadastrado` });
      return null;
    } catch (e) {
      if (e instanceof ErroDaApi && e.campos) return e.campos;
      avisos.show({
        type: 'err',
        title: 'Não deu para salvar o item',
        text: e instanceof ErroDaApi ? e.message : 'Tente de novo em instantes.',
      });
      return {};
    }
  }

  async function excluir(item: ItemDoMestre) {
    try {
      await pedir(`${URL_DOS_ITENS}/${encodeURIComponent(item.id)}`, { method: 'DELETE' });
      if (uso.carga.estado === 'pronto') {
        uso.mudar((lista) => lista.filter((i) => i.id !== item.id));
      } else {
        uso.recarregar();
      }
      avisos.show({ type: 'info', title: `${item.nome} excluído` });
    } catch {
      avisos.show({ type: 'err', title: 'Não deu para excluir o item' });
    }
  }

  const linha = (item: ItemDoMestre) => (
    <LinhaDoItem
      key={item.id}
      item={item}
      personagens={personagens}
      aoEditar={() => {
        setCadastro({ item });
      }}
      aoExcluir={() => void excluir(item)}
    />
  );

  return (
    <div className="col escudo-itens">
      <section className="col" aria-label="Meus itens" style={{ gap: 10 }}>
        <div className="row between" style={{ gap: 8 }}>
          <span className="lab">Meus itens</span>
          <Button
            size="sm"
            variant="primary"
            icon={<Icon name="plus" size="sm" />}
            onClick={() => {
              setCadastro({ item: null });
            }}
          >
            Novo item
          </Button>
        </div>
        <p className="small muted">Seus itens valem em todos os casos que você mestra.</p>

        <Async uso={uso} falha="Seus itens não carregaram." esqueleto={<Skeleton width="70%" />}>
          {(itens) => {
            if (itens.length === 0) {
              return <p className="small muted">Você ainda não cadastrou nenhum item.</p>;
            }
            const grupos = porCategoria(itens);
            const nomes = grupos.map(([nome]) => nome);
            // A escolhida pode ter sumido (o último item dela foi excluído): volta à primeira.
            const atual =
              escolhida === TODAS || (escolhida !== null && nomes.includes(escolhida))
                ? escolhida
                : (nomes[0] ?? TODAS);
            const termo = semAcento(busca);
            const visiveis = grupos
              .filter(([nome]) => atual === TODAS || nome === atual)
              .map(
                ([nome, grupo]) =>
                  [nome, grupo.filter((i) => combina(doMestre(i), termo))] as const,
              )
              .filter(([, grupo]) => grupo.length > 0);
            return (
              <>
                <div className="row wrapx escudo-itens-filtros">
                  <Select
                    aria-label="Categoria para consultar"
                    value={atual}
                    onChange={(e) => {
                      setEscolhida(e.target.value);
                    }}
                  >
                    {grupos.map(([nome, grupo]) => (
                      <option key={nome} value={nome}>
                        {nome} ({grupo.length})
                      </option>
                    ))}
                    <option value={TODAS}>Todas as categorias ({itens.length})</option>
                  </Select>
                  <Input
                    className="grow"
                    type="search"
                    aria-label="Buscar nos meus itens"
                    placeholder="Buscar…"
                    value={busca}
                    onChange={(e) => {
                      setBusca(e.target.value);
                    }}
                  />
                </div>
                {visiveis.length === 0 && (
                  <p className="small muted">Nenhum item com “{busca.trim()}”.</p>
                )}
                {visiveis.map(([nome, grupo]) => (
                  <section key={nome} className="col" style={{ gap: 6 }} aria-label={nome}>
                    {atual === TODAS && <Tag>{nome}</Tag>}
                    <ul className="col escudo-itens-lista">{grupo.map(linha)}</ul>
                  </section>
                ))}
              </>
            );
          }}
        </Async>
      </section>

      {cadastro && (
        <Modal
          open
          title={cadastro.item ? `Editar ${cadastro.item.nome}` : 'Novo item'}
          onClose={() => {
            setCadastro(null);
          }}
        >
          <FormularioDoItem
            inicial={cadastro.item ? rascunhoDe(cadastro.item) : VAZIO}
            categorias={categorias}
            aoSalvar={async (dados) => {
              const problemas = await salvar(dados, cadastro.item?.id ?? null);
              if (!problemas) setCadastro(null);
              return problemas;
            }}
            aoCancelar={() => {
              setCadastro(null);
            }}
          />
        </Modal>
      )}
    </div>
  );
}
