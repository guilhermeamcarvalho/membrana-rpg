// Coluna direita da ficha (artboard Ficha): abas Itens, Pistas, Anotações e Histórico.
// Itens ocupam espaços limitados pelo Físico (RF-13); as pistas do inventário da mesa aparecem em
// papel (RF-47; "Apresentar ao grupo" liga na Fase 3); as anotações salvam ao sair do campo; o
// histórico mostra os testes que o servidor registrou.
import { useId, useState, type SyntheticEvent } from 'react';
import {
  espacosDeItens,
  espacosOcupados,
  estadoDaCarga,
  itensLigados,
  MAX_MAOS,
  MAX_VESTIDOS,
  maosOcupadas,
  nomeDaPericia,
  textoDaCarga,
  vestidosEquipados,
  type FichaOp2,
  type ItemDaFicha,
  type RegistroDeTeste,
  type RespostaDoHistorico,
} from '@membrana/shared';
import { ErroDaApi, pedir } from '../../auth/api.ts';
import { quandoCurto } from '../../casos/formatos.ts';
import { ImagemDaPista } from '../../mesa/ImagemDaPista.tsx';
import {
  Async,
  Button,
  Card,
  cx,
  EmptyState,
  Field,
  Icon,
  Input,
  Meter,
  Paginacao,
  Skeleton,
  TabPanel,
  Tabs,
  Textarea,
  textoDaDt,
  textoDoTotal,
  textoDoVeredito,
  useCarga,
  useConfirmacao,
} from '../../ui/index.ts';
import { DefinirDt } from '../../mesa/DefinirDt.tsx';
import { EtiquetasDoItem } from '../../itens/EtiquetasDoItem.tsx';
import { EdicaoDoItem } from './EdicaoDoItem.tsx';

/** Uma pista no inventário do personagem. Chega da mesa (clue_holders) na Fase 2. */
export interface PistaDaFicha {
  id: string;
  titulo: string;
  texto: string;
  imagem?: string | null;
  /** Recebida e ainda não vista. */
  nova: boolean;
  /** Já mostrada ao grupo. */
  apresentada: boolean;
}

export type Aba = 'itens' | 'pistas' | 'anotacoes' | 'historico';

type Mudar = (mudanca: (ficha: FichaOp2) => FichaOp2) => void;

/** Um id que ainda não existe na ficha. */
export function novoIdDeItem(existentes: readonly ItemDaFicha[], semente: number): string {
  let n = semente;
  let id = `item-${n.toString(36)}`;
  while (existentes.some((i) => i.id === id)) {
    n += 1;
    id = `item-${n.toString(36)}`;
  }
  return id;
}

/** O máximo de itens que a ficha guarda (o schema recusa mais). */
export const MAX_ITENS = 100;

function Itens({
  ficha,
  podeEditar,
  mudar,
}: {
  ficha: FichaOp2;
  podeEditar: boolean;
  mudar: Mudar;
}) {
  const [nome, setNome] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [editando, setEditando] = useState<ItemDaFicha | null>(null);
  const { confirmar, janela } = useConfirmacao();
  const espacos = espacosDeItens(ficha.atributos);
  const ocupados = espacosOcupados(ficha.itens);
  // Sobrecarga (Cap. 3): −1 passo em Físico e anda até 4; acima do dobro, não sai do lugar.
  const aviso = textoDaCarga(estadoDaCarga(ficha));
  const vestidos = vestidosEquipados(ficha.itens);
  const maos = maosOcupadas(ficha.itens);

  function adicionar(e: SyntheticEvent) {
    e.preventDefault();
    const limpo = nome.trim();
    if (!limpo) {
      setErro('Dê um nome ao item.');
      return;
    }
    mudar((f) => ({
      ...f,
      itens: [
        ...f.itens,
        { id: novoIdDeItem(f.itens, Date.now()), nome: limpo, descricao: '', espacos: 1 },
      ],
    }));
    setNome('');
    setErro(null);
  }

  return (
    <div className="col" style={{ gap: 12 }}>
      <div className="row between">
        <span className="lab">Espaços</span>
        <span className="small">
          {ocupados} de {espacos} ocupados
        </span>
      </div>
      <Meter value={ocupados} max={espacos} label="Espaços de itens ocupados" />
      {aviso && (
        <span className="ficha-aviso" role="status">
          <Icon name="alert" size="sm" />
          {aviso} Limite do Físico: {espacos} espaços.
        </span>
      )}
      {(maos > 0 || vestidos > 0) && (
        <span className="small muted">
          Nas mãos: {maos} de {MAX_MAOS} · Vestidos: {vestidos} de {MAX_VESTIDOS}
        </span>
      )}
      {janela}
      {ocupados === 0 ? (
        <p className="small muted">Nenhum item.</p>
      ) : (
        <ul className="ficha-itens">
          {ficha.itens.map((item) => (
            <li key={item.id} className="kv ficha-item">
              <span className="col" style={{ gap: 4, minWidth: 0 }}>
                <span>
                  {item.nome}
                  {item.descricao && <span className="small muted"> · {item.descricao}</span>}
                </span>
                <EtiquetasDoItem item={item} />
              </span>
              {podeEditar && (
                <span className="row" style={{ gap: 2 }}>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Icon name="edit" size="sm" />}
                    aria-label={`Editar ${item.nome}`}
                    onClick={() => {
                      setEditando(item);
                    }}
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Icon name="trash" size="sm" />}
                    aria-label={`Tirar ${item.nome}`}
                    onClick={() => {
                      confirmar({
                        titulo: `Tirar ${item.nome}?`,
                        mensagem: 'O item sai da ficha.',
                        rotulo: 'Tirar',
                        aoConfirmar: () => {
                          mudar((f) => ({ ...f, itens: f.itens.filter((i) => i.id !== item.id) }));
                        },
                      });
                    }}
                  />
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {editando && (
        <EdicaoDoItem
          item={editando}
          outrosItens={ficha.itens.filter((i) => i.id !== editando.id)}
          nex={ficha.nex}
          ligadosDosOutros={itensLigados(ficha.itens.filter((i) => i.id !== editando.id))}
          aoFechar={() => {
            setEditando(null);
          }}
          aoSalvar={(novo) => {
            mudar((f) => ({ ...f, itens: f.itens.map((i) => (i.id === novo.id ? novo : i)) }));
            setEditando(null);
          }}
        />
      )}
      {podeEditar && ocupados < MAX_ITENS && (
        <form className="row ficha-novo-item" onSubmit={adicionar} noValidate>
          <Field label="Novo item" error={erro ?? undefined} className="grow">
            <Input
              value={nome}
              maxLength={80}
              onChange={(e) => {
                setNome(e.target.value);
                setErro(null);
              }}
            />
          </Field>
          <Button type="submit" icon={<Icon name="plus" size="sm" />}>
            Adicionar
          </Button>
        </form>
      )}
    </div>
  );
}

export function ListaDePistas({
  pistas,
  aoApresentar,
  apresentandoId = null,
}: {
  pistas: readonly PistaDaFicha[];
  aoApresentar?: (pistaId: string) => void;
  apresentandoId?: string | null;
}) {
  if (pistas.length === 0) {
    return (
      <EmptyState icon={<Icon name="clue" size="xl" />} title="Nenhuma pista ainda">
        As pistas que você receber ou guardar na mesa aparecem aqui, em papel.
      </EmptyState>
    );
  }
  return (
    <ul className="col ficha-pistas">
      {pistas.map((p) => (
        <li key={p.id} className={cx('note ficha-pista', p.apresentada && 'apresentada')}>
          <span className="lab">
            {p.titulo}
            {p.nova && ' · nova'}
            {p.apresentada && ' · apresentada'}
          </span>
          {p.imagem && <ImagemDaPista imagem={p.imagem} titulo={p.titulo} />}
          {p.texto && <p>{p.texto}</p>}
          {!p.apresentada && (
            <Button
              size="sm"
              className="ficha-apresentar"
              disabled={!aoApresentar || apresentandoId === p.id}
              loading={apresentandoId === p.id}
              title={
                aoApresentar
                  ? 'Mostra esta pista no Registro e na aba Pistas para todos'
                  : 'Apresentar ao grupo liga junto com a mesa'
              }
              onClick={() => {
                aoApresentar?.(p.id);
              }}
            >
              Apresentar ao grupo
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

function Anotacoes({
  ficha,
  podeEditar,
  mudar,
}: {
  ficha: FichaOp2;
  podeEditar: boolean;
  mudar: Mudar;
}) {
  const [texto, setTexto] = useState(ficha.anotacoes);
  return (
    <Field
      label="Anotações"
      help={
        podeEditar ? 'Salvam quando você sai do campo.' : 'Só quem joga com o personagem edita.'
      }
    >
      <Textarea
        value={texto}
        rows={8}
        maxLength={20000}
        readOnly={!podeEditar}
        onChange={(e) => {
          setTexto(e.target.value);
        }}
        onBlur={() => {
          if (podeEditar && texto !== ficha.anotacoes) {
            mudar((f) => ({ ...f, anotacoes: texto }));
          }
        }}
      />
    </Field>
  );
}

const COR_DO_VEREDITO = {
  sucesso: 'green',
  critico: 'gold',
  falha: 'red',
  falhaCritica: 'red',
  pendente: 'muted',
} as const;

function Historico({
  personagemId,
  versao,
  mestre,
}: {
  personagemId: string;
  versao: number;
  /** O mestre do caso define a DT dos testes rolados sem ela. */
  mestre: boolean;
}) {
  const url = `/api/personagens/${encodeURIComponent(personagemId)}/testes`;
  // Um teste novo volta para a primeira página, onde ele aparece.
  const [pedida, setPedida] = useState({ versao, pagina: 1 });
  const pagina = pedida.versao === versao ? pedida.pagina : 1;
  // A página vai depois do "#": enquanto a próxima carrega, a atual continua na tela.
  const uso = useCarga(`${url}#${String(versao)}-${String(pagina)}`, (signal) =>
    pedir<RespostaDoHistorico>(`${url}?pagina=${String(pagina)}`, { signal }),
  );
  return (
    <Async
      uso={uso}
      falha="O histórico não carregou."
      esqueleto={
        <div className="col">
          <Skeleton />
          <Skeleton width="70%" />
        </div>
      }
      vazio={{
        se: (r) => r.testes.length === 0,
        mostrar: (
          <p className="small muted">Nenhum teste ainda. Clique numa perícia para testar.</p>
        ),
      }}
    >
      {({ testes, pagina: onde }) => (
        <div className="col">
          <ol className="col ficha-historico">
            {testes.map((t) => (
              <li key={t.id} className="ficha-teste">
                <div className="row between">
                  <b>{nomeDaPericia(t.periciaId)}</b>
                  {/* Só o mestre recebe o veredito e a DT; o jogador vê o total. */}
                  <b className={t.resultado.veredito && COR_DO_VEREDITO[t.resultado.veredito]}>
                    {textoDoTotal(t.resultado.total)}
                    {t.resultado.veredito && ` · ${textoDoVeredito(t.resultado.veredito)}`}
                  </b>
                </div>
                <span className="small muted">
                  {t.resultado.dados
                    .map((d) => `${d.tipo}: ${String(d.valor)}${d.descartado ? ' (fora)' : ''}`)
                    .join(', ')}{' '}
                  {t.resultado.dt !== undefined && ` · ${textoDaDt(t.resultado.dt)}`} ·{' '}
                  {quandoCurto(t.em)}
                  {t.autor && ` · ${t.autor.nome}`}
                  {t.origem === 'fisico' && ' · dados físicos'}
                </span>
                {t.efeitos.length > 0 && <span className="small">{t.efeitos.join(' ')}</span>}
                {mestre && t.resultado.veredito === 'pendente' && (
                  <DefinirDt
                    aoDefinir={async (dt) => {
                      try {
                        const r = await pedir<{ teste: RegistroDeTeste }>(
                          `${url}/${encodeURIComponent(t.id)}/dt`,
                          {
                            method: 'POST',
                            headers: { 'content-type': 'application/json' },
                            body: JSON.stringify({ dt }),
                          },
                        );
                        uso.mudar((atual) => ({
                          ...atual,
                          testes: atual.testes.map((x) => (x.id === r.teste.id ? r.teste : x)),
                        }));
                        return { ok: true };
                      } catch (erro) {
                        return {
                          ok: false,
                          motivo:
                            erro instanceof ErroDaApi
                              ? erro.message
                              : 'Sem conexão. Tente de novo.',
                        };
                      }
                    }}
                  />
                )}
              </li>
            ))}
          </ol>
          <Paginacao
            pagina={onde}
            rotulo="Páginas do histórico"
            carregando={onde.pagina !== pagina}
            aoMudar={(n) => {
              setPedida({ versao, pagina: n });
            }}
          />
        </div>
      )}
    </Async>
  );
}

export interface AbasProps {
  personagemId: string;
  ficha: FichaOp2;
  podeEditar: boolean;
  mudar: Mudar;
  /** O inventário de pistas da mesa (#89, RF-47). */
  pistas?: readonly PistaDaFicha[];
  /** Chamado quando o dono clica em "Apresentar ao grupo" (#89). */
  aoApresentarPista?: (pistaId: string) => void;
  apresentandoPistaId?: string | null;
  /** Muda a cada teste feito na tela, para o histórico buscar de novo. */
  versaoDoHistorico: number;
  /** Quem vê é o mestre do caso: define a DT dos testes rolados sem ela. */
  mestre?: boolean;
  /** A aba aberta, quando quem usa quer escolher (a barra da Ficha no celular). */
  aba?: Aba;
  aoMudarAba?: (aba: Aba) => void;
}

const SEM_PISTAS: readonly PistaDaFicha[] = [];

export function AbasDaFicha({
  personagemId,
  ficha,
  podeEditar,
  mudar,
  pistas = SEM_PISTAS,
  aoApresentarPista,
  apresentandoPistaId = null,
  versaoDoHistorico,
  mestre = false,
  aba: abaDeFora,
  aoMudarAba,
}: AbasProps) {
  const idBase = useId();
  const [abaDaqui, setAbaDaqui] = useState<Aba>('itens');
  const aba = abaDeFora ?? abaDaqui;
  const setAba = (nova: Aba) => {
    setAbaDaqui(nova);
    aoMudarAba?.(nova);
  };
  return (
    <Card className="ficha-abas" id="ficha-abas">
      <Tabs
        idBase={idBase}
        label="Partes da ficha"
        dense
        value={aba}
        onChange={setAba}
        items={[
          { id: 'itens', label: 'Itens', count: ficha.itens.length },
          {
            id: 'pistas',
            label: 'Pistas',
            count: pistas.length,
            isNew: pistas.some((p) => p.nova),
          },
          { id: 'anotacoes', label: 'Anotações' },
          { id: 'historico', label: 'Histórico' },
        ]}
      />
      <TabPanel idBase={idBase} id={aba} className="card-b col ficha-aba">
        {aba === 'itens' && <Itens ficha={ficha} podeEditar={podeEditar} mudar={mudar} />}
        {aba === 'pistas' && (
          <ListaDePistas
            pistas={pistas}
            {...(aoApresentarPista && { aoApresentar: aoApresentarPista })}
            apresentandoId={apresentandoPistaId}
          />
        )}
        {aba === 'anotacoes' && <Anotacoes ficha={ficha} podeEditar={podeEditar} mudar={mudar} />}
        {aba === 'historico' && (
          <Historico personagemId={personagemId} versao={versaoDoHistorico} mestre={mestre} />
        )}
      </TabPanel>
    </Card>
  );
}
