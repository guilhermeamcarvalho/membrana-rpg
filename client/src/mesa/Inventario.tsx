// Aba Itens da mesa (issue 240): os itens da ficha com o que dá para fazer com eles, em duas
// seções (Equipados e Na mochila) de cards compactos. O cabeçalho do card mostra nome, cargas e
// espaços; clicar nele abre a descrição. No corpo, só as etiquetas dos passivos e a barra de ações:
// o uso (Tiro · RA+4, com alcance e carga embaixo) à esquerda e a gestão (Recarregar, Equipar ou
// Guardar), discreta, à direita. Os usos recentes ficam embaixo, com Aplicar e Desfazer.
import { useState } from 'react';
import {
  acoesUsaveis,
  armasDosItens,
  ehAcaoTaser,
  espacosDeItens,
  espacosOcupados,
  estadoDaCarga,
  itemEquipado,
  itemVestido,
  MAX_VESTIDOS,
  textoDaCarga,
  vestidosEquipados,
  nomeDaPericia,
  passivosAtivos,
  temCargaPara,
  textoDosDadosDoItem,
  textoDosPassivos,
  type AcaoDoItem,
  type ComandoDaMesa,
  type ItemDaFicha,
  type Personagem,
  type PersonagemNaMesa,
  type PresencaNaMesa,
  type RespostaDoComando,
  type UsoDeItem,
  type VisaoDaMesa,
} from '@membrana/shared';
import { pedir } from '../auth/api.ts';
import { botaoDaAcao as textoDoBotao, etiquetasDoPassivo } from '../itens/estrutura.ts';
import {
  Async,
  Button,
  Checkbox,
  cx,
  EmptyState,
  Icon,
  Meter,
  Select,
  Skeleton,
  Tag,
  useCarga,
  useToast,
} from '../ui/index.ts';
import { ModalAtaque } from './Ataque.tsx';
import { AcoesDaMaldicao } from './CartaoMaldicoes.tsx';
import { EntregarDoEscudo } from './EntregarDoEscudo.tsx';
import { resumoDoUso, tituloDoUso } from './usosDeItens.ts';
import '../itens/itens.css';

type Enviar = (comando: ComandoDaMesa) => Promise<RespostaDoComando>;

export interface MiraDeItemPedido {
  personagemId: string;
  atacanteId: string | null;
  origemTokenId: string | null;
  item: ItemDaFicha;
  acaoIndex: number;
  acao: Extract<AcaoDoItem, { tipo: 'efeito' }>;
}

export interface MiraDeArmaPedido {
  atacanteId: string;
  indiceArma: number;
}

/** O que a aba precisa da mesa para os botões funcionarem. Sem ela, só a lista. */
export interface MesaDosItens {
  visao: VisaoDaMesa;
  meuId: string;
  personagens: readonly PersonagemNaMesa[];
  /** Quem está conectado na mesa agora, para destacar aliados online (issue 242). */
  online?: readonly PresencaNaMesa[];
  /** A versão de cada ficha: muda quando o servidor avisa `character.changed`. */
  versoes: Readonly<Record<string, number>>;
  enviar: Enviar;
  /** Entra em modo mira no palco para efeito tático em alvo único (issue 241). */
  aoMirarItem?: (pedido: MiraDeItemPedido) => void;
  /** Entra em modo mira no palco para arma/Taser (issue 241). */
  aoMirarArma?: (pedido: MiraDeArmaPedido) => void;
}

export function AbaItens({
  personagemId,
  versao,
  mesa,
}: {
  /** O personagem do jogador; para o mestre, nulo (ele escolhe a ficha). */
  personagemId: string | null;
  versao: number;
  mesa?: MesaDosItens;
}) {
  const mestre = mesa?.visao.papel === 'mestre';
  const [escolhido, setEscolhido] = useState<string | null>(null);
  const id = personagemId ?? (mestre ? (escolhido ?? mesa.personagens[0]?.id ?? null) : null);

  if (!id) {
    return (
      <div className="registro-vazio">
        <EmptyState icon={<Icon name="key" size="xl" />} title="Sem personagem em uso">
          {mestre
            ? 'Quando o grupo escolher os personagens deste caso, os itens deles aparecem aqui.'
            : 'Escolha um personagem neste caso para ver os itens dele aqui.'}
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="mesa-aba-lista col item-aba" style={{ gap: 'var(--s3)' }}>
      {mestre && !personagemId && (
        <Select
          aria-label="Itens de qual personagem"
          value={id}
          onChange={(e) => {
            setEscolhido(e.target.value);
          }}
        >
          {mesa.personagens.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </Select>
      )}
      <ItensDoPersonagem
        key={id}
        personagemId={id}
        versao={mesa ? (mesa.versoes[id] ?? 0) : versao}
        {...(mesa && { mesa })}
      />
      {mestre && !personagemId && (
        <EntregarDoEscudo key={`escudo-${id}`} personagemId={id} versao={mesa.versoes[id] ?? 0} />
      )}
    </div>
  );
}

function ItensDoPersonagem({
  personagemId,
  versao,
  mesa,
}: {
  personagemId: string;
  versao: number;
  mesa?: MesaDosItens;
}) {
  const url = `/api/personagens/${encodeURIComponent(personagemId)}`;
  const uso = useCarga(`${url}#${String(versao)}`, (signal) =>
    pedir<{ personagem: Personagem }>(url, { signal }).then((r) => r.personagem),
  );

  return (
    <Async
      uso={uso}
      falha="Os itens não carregaram."
      esqueleto={
        <div className="col">
          <Skeleton />
          <Skeleton width="70%" />
        </div>
      }
    >
      {(p) => <ListaDeItens personagemId={personagemId} personagem={p} {...(mesa && { mesa })} />}
    </Async>
  );
}

/** O índice, em `participante.armas`, da arma (ou Taser) que a ação do item dá. */
function indiceDaArma(itens: readonly ItemDaFicha[], indiceDoItem: number, acao: AcaoDoItem) {
  const antes = armasDosItens(itens.slice(0, indiceDoItem)).length;
  const ataques = (itens[indiceDoItem]?.acoes ?? []).filter(
    (a) => a.tipo === 'atacar' || ehAcaoTaser(a),
  );
  return antes + ataques.findIndex((a) => a === acao);
}

/** Quem pode receber a cura: o próprio personagem e o grupo. */
interface Preparo {
  itemId: string;
  acaoIndex: number;
}

function ListaDeItens({
  personagemId,
  personagem,
  mesa,
}: {
  personagemId: string;
  personagem: Personagem;
  mesa?: MesaDosItens;
}) {
  const avisos = useToast();
  const [preparo, setPreparo] = useState<Preparo | null>(null);
  const [transferindoItemId, setTransferindoItemId] = useState<string | null>(null);
  const [destinoTransferenciaId, setDestinoTransferenciaId] = useState('');
  const [alvoId, setAlvoId] = useState(personagemId);
  const [alvoParticipanteId, setAlvoParticipanteId] = useState('');
  const [comMelhoria, setComMelhoria] = useState(false);
  const [atacandoCom, setAtacandoCom] = useState<number | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [abertos, setAbertos] = useState<ReadonlySet<string>>(new Set());

  const { ficha } = personagem;
  const espacos = espacosDeItens(ficha.atributos);
  const ocupados = espacosOcupados(ficha.itens);
  // Sobrecarga (Cap. 3) e o limite de 4 vestidos.
  const avisoDaCarga = textoDaCarga(estadoDaCarga(ficha));
  const vestidosCheios = vestidosEquipados(ficha.itens) >= MAX_VESTIDOS;
  const passivos = textoDosPassivos(passivosAtivos(ficha.itens));
  // Duas seções: equipados e na mochila. O índice original vale para achar a arma de cada ação.
  const comIndice = ficha.itens.map((item, indice) => ({ item, indice }));
  const equipados = comIndice.filter(({ item }) => itemEquipado(item));
  const naMochila = comIndice.filter(({ item }) => !itemEquipado(item));
  const aliados = (mesa ? mesa.personagens.filter((p) => p.id !== personagemId) : [])
    .map((p) => {
      const naCena = mesa?.visao.tokens.some((t) => t.personagemId === p.id) ?? false;
      const estaOnline =
        mesa?.online?.some((o) => o.id === p.donoId || o.personagemId === p.id) ?? false;
      const prioridade = (estaOnline ? 2 : 0) + (naCena ? 1 : 0);
      const status =
        estaOnline && naCena ? 'online · na cena' : naCena ? 'na cena' : estaOnline ? 'online' : '';
      return {
        personagem: p,
        prioridade,
        rotulo: status ? `${p.nome} (${status})` : p.nome,
      };
    })
    .sort(
      (a, b) => b.prioridade - a.prioridade || a.personagem.nome.localeCompare(b.personagem.nome),
    );

  function alternarAberto(itemId: string) {
    setAbertos((atual) => {
      const novo = new Set(atual);
      if (novo.has(itemId)) novo.delete(itemId);
      else novo.add(itemId);
      return novo;
    });
  }

  const mestre = mesa?.visao.papel === 'mestre';
  const combate = mesa?.visao.combate?.ativo ? mesa.visao.combate : null;
  const participante = combate?.participantes.find((p) => p.personagemId === personagemId) ?? null;
  const daVez =
    combate && participante && combate.participantes[combate.turnoIndex]?.id === participante.id;
  const podeAtacar =
    combate !== null &&
    participante !== null &&
    (combate.modoAutomacao ?? 'assistido') !== 'manual' &&
    !combate.ataque &&
    !participante.incapacitado &&
    (mestre || daVez === true);

  async function mandar(comando: ComandoDaMesa, falha: string): Promise<boolean> {
    if (!mesa) return false;
    setEnviando(true);
    const r = await mesa.enviar(comando);
    setEnviando(false);
    if (!r.ok) avisos.show({ type: 'err', title: falha, text: r.motivo });
    return r.ok;
  }

  const comPersonagem = mestre ? { personagemId } : {};

  async function usar(item: ItemDaFicha, acaoIndex: number, extra: Partial<ComandoDoUso> = {}) {
    const deu = await mandar(
      { type: 'item.use', ...comPersonagem, itemId: item.id, acaoIndex, ...extra },
      `Não deu para usar ${item.nome}`,
    );
    if (deu) setPreparo(null);
  }

  async function transferir(item: ItemDaFicha, destinoPersonagemId: string) {
    const deu = await mandar(
      { type: 'item.transfer', ...comPersonagem, itemId: item.id, destinoPersonagemId },
      `Não deu para passar ${item.nome}`,
    );
    if (deu) setTransferindoItemId(null);
  }

  function botaoDaAcao(item: ItemDaFicha, indice: number, acao: AcaoDoItem, acaoIndex: number) {
    const semCarga = !temCargaPara(item, acao);
    const { rotulo, detalhe } = textoDoBotao(acao);
    const chave = `${String(acaoIndex)}:${acao.nome}`;
    const comum = {
      size: 'sm' as const,
      className: 'item-acao',
      disabled: enviando || semCarga,
      'aria-label': detalhe ? `${rotulo} (${detalhe})` : rotulo,
      ...(semCarga && { title: 'Sem carga' }),
    };
    const conteudo = (
      <span className="item-acao-texto">
        <span>{rotulo}</span>
        {detalhe && <span className="item-acao-detalhe">{detalhe}</span>}
      </span>
    );
    switch (acao.tipo) {
      case 'atacar':
        return (
          <Button
            key={chave}
            {...comum}
            icon={<Icon name="sword" size="sm" />}
            disabled={comum.disabled || !podeAtacar}
            title={podeAtacar ? `Atacar com ${item.nome}` : 'Ataque no combate, na sua vez'}
            onClick={() => {
              setAtacandoCom(indiceDaArma(ficha.itens, indice, acao));
            }}
          >
            {conteudo}
          </Button>
        );
      case 'curar': {
        const escolhe = acao.alvo === 'aliado' || acao.melhoria !== undefined;
        return (
          <Button
            key={chave}
            {...comum}
            icon={<Icon name="heart" size="sm" />}
            onClick={() => {
              if (!escolhe) {
                void usar(item, acaoIndex);
                return;
              }
              setAlvoId(personagemId);
              setComMelhoria(false);
              setPreparo({ itemId: item.id, acaoIndex });
            }}
          >
            {conteudo}
          </Button>
        );
      }
      case 'efeito': {
        const emCombate =
          combate !== null &&
          participante !== null &&
          (combate.modoAutomacao ?? 'assistido') !== 'manual' &&
          (mestre || daVez === true);
        if (ehAcaoTaser(acao) && emCombate) {
          return (
            <Button
              key={chave}
              {...comum}
              icon={<Icon name="target" size="sm" />}
              disabled={comum.disabled || !podeAtacar}
              title={podeAtacar ? `Atacar com ${item.nome}` : 'Ataque no combate, na sua vez'}
              onClick={() => {
                const indiceArma = indiceDaArma(ficha.itens, indice, acao);
                const temTokenNoMapa =
                  mesa?.visao.mapa !== null &&
                  mesa?.visao.tokens.some((t) => t.id === participante.tokenId);
                if (mesa?.aoMirarArma && temTokenNoMapa) {
                  mesa.aoMirarArma({ atacanteId: participante.id, indiceArma });
                  return;
                }
                setAtacandoCom(indiceArma);
              }}
            >
              {conteudo}
            </Button>
          );
        }
        const podeNoTurno = combate === null || mestre || daVez === true;
        return (
          <Button
            key={chave}
            {...comum}
            icon={<Icon name="wand" size="sm" />}
            disabled={comum.disabled || (acao.alvo === 'area' && !podeNoTurno)}
            onClick={() => {
              const origemTokenId =
                participante?.tokenId ??
                mesa?.visao.tokens.find((t) => t.personagemId === personagemId)?.id ??
                null;
              if (acao.alvo === 'area' && mesa?.aoMirarItem && mesa.visao.mapa !== null) {
                mesa.aoMirarItem({
                  personagemId,
                  atacanteId: participante?.id ?? null,
                  origemTokenId,
                  item,
                  acaoIndex,
                  acao,
                });
                return;
              }
              if (acao.alvo === 'unico' && emCombate && acao.resistencia) {
                const temTokenNoMapa =
                  mesa?.visao.mapa !== null &&
                  mesa?.visao.tokens.some((t) => t.id === participante.tokenId);
                if (mesa?.aoMirarItem && temTokenNoMapa) {
                  mesa.aoMirarItem({
                    personagemId,
                    atacanteId: participante.id,
                    origemTokenId: participante.tokenId,
                    item,
                    acaoIndex,
                    acao,
                  });
                  return;
                }
                const outros = combate.participantes.filter((p) => p.id !== participante.id);
                if (outros.length > 0) {
                  setAlvoParticipanteId(outros[0]?.id ?? '');
                  setPreparo({ itemId: item.id, acaoIndex });
                  return;
                }
              }
              void usar(item, acaoIndex);
            }}
          >
            {conteudo}
          </Button>
        );
      }
      case 'rolar':
        return (
          <Button
            key={chave}
            {...comum}
            icon={<Icon name="dice" size="sm" />}
            onClick={() => void usar(item, acaoIndex)}
          >
            {conteudo}
          </Button>
        );
      case 'alternar':
        return (
          <Button
            key={chave}
            {...comum}
            aria-pressed={acao.ligado === true}
            onClick={() => void usar(item, acaoIndex)}
          >
            {conteudo}
          </Button>
        );
    }
  }

  function cartao({ item, indice }: { item: ItemDaFicha; indice: number }) {
    const acoes = acoesUsaveis(item);
    const cargas = item.cargas;
    const recarrega =
      cargas !== undefined &&
      cargas.atual < cargas.maxima &&
      (cargas.recarga !== 'consumivel' || mestre);
    const preparando = preparo?.itemId === item.id ? preparo : null;
    const acaoPreparada = preparando ? acoes[preparando.acaoIndex] : undefined;
    const passivo = etiquetasDoPassivo(item.passivo);
    const dados = item.dados?.length ? textoDosDadosDoItem(item.dados) : '';
    const temDetalhes = Boolean(item.descricao || dados || item.maldicao);
    const aberto = temDetalhes && abertos.has(item.id);
    const idDetalhes = `item-detalhes-${item.id}`;
    const meta = (
      <>
        <span className="item-cartao-nome">{item.nome}</span>
        {cargas && (
          <span className={cx('item-cartao-meta', cargas.atual === 0 && 'vazio')}>
            {cargas.atual}/{cargas.maxima} {cargas.maxima === 1 ? 'carga' : 'cargas'}
          </span>
        )}
        <span className="item-cartao-meta">{item.espacos} esp.</span>
      </>
    );

    return (
      <li key={item.id} className={cx('item-cartao', itemEquipado(item) && 'equipado')}>
        {temDetalhes ? (
          <button
            type="button"
            className="item-cartao-topo"
            aria-expanded={aberto}
            aria-controls={idDetalhes}
            onClick={() => {
              alternarAberto(item.id);
            }}
          >
            {meta}
            <span className={cx('item-cartao-seta', aberto && 'aberta')} aria-hidden="true">
              <Icon name="down" size="sm" />
            </span>
          </button>
        ) : (
          <div className="item-cartao-topo">{meta}</div>
        )}

        {aberto && (
          <div id={idDetalhes} className="col item-cartao-detalhes">
            {item.descricao && <p className="small muted">{item.descricao}</p>}
            {dados && <p className="small muted">{dados}</p>}
            {item.maldicao && <p className="small muted">Maldição: {item.maldicao.descricao}</p>}
          </div>
        )}

        {(passivo.length > 0 || item.maldicao) && (
          <span className="row wrapx item-etiquetas">
            {passivo.map((t) => (
              <Tag key={t} tone="blue">
                {t}
              </Tag>
            ))}
            {item.maldicao && <Tag tone="red">Amaldiçoado</Tag>}
          </span>
        )}

        {mesa && (
          <div className="item-barra" role="group" aria-label={`Ações de ${item.nome}`}>
            {acoes.length > 0 && (
              <div className="row wrapx item-barra-uso">
                {acoes.map((acao, i) => botaoDaAcao(item, indice, acao, i))}
              </div>
            )}
            <div className="row wrapx item-barra-gestao">
              <Button
                size="sm"
                variant="ghost"
                icon={<Icon name="chat" size="sm" />}
                disabled={enviando}
                onClick={() =>
                  void mandar(
                    { type: 'item.share', ...comPersonagem, itemId: item.id },
                    `Não deu para mostrar ${item.nome}`,
                  )
                }
              >
                Mostrar no chat
              </Button>
              {aliados.length > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Icon name="send" size="sm" />}
                  disabled={enviando}
                  onClick={() => {
                    setPreparo(null);
                    setDestinoTransferenciaId(aliados[0]?.personagem.id ?? '');
                    setTransferindoItemId((atual) => (atual === item.id ? null : item.id));
                  }}
                >
                  Passar para aliado
                </Button>
              )}
              {mesa.visao.mapa !== null && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Icon name="pin" size="sm" />}
                  disabled={enviando}
                  onClick={() =>
                    void mandar(
                      { type: 'item.drop', ...comPersonagem, itemId: item.id },
                      `Não deu para largar ${item.nome}`,
                    )
                  }
                >
                  Largar no mapa
                </Button>
              )}
              {recarrega && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={<Icon name="refresh" size="sm" />}
                  disabled={enviando}
                  onClick={() =>
                    void mandar(
                      { type: 'item.recharge', ...comPersonagem, itemId: item.id },
                      `Não deu para recarregar ${item.nome}`,
                    )
                  }
                >
                  Recarregar
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                disabled={enviando || (!itemEquipado(item) && itemVestido(item) && vestidosCheios)}
                {...(!itemEquipado(item) &&
                  itemVestido(item) &&
                  vestidosCheios && {
                    title: `Você já veste ${String(MAX_VESTIDOS)} itens: tire um antes.`,
                  })}
                onClick={() =>
                  void mandar(
                    { type: 'item.toggleEquip', ...comPersonagem, itemId: item.id },
                    `Não deu para mudar ${item.nome}`,
                  )
                }
              >
                {itemEquipado(item) ? 'Guardar' : 'Equipar'}
              </Button>
            </div>
          </div>
        )}

        {mesa && transferindoItemId === item.id && aliados.length > 0 && (
          <div className="col item-preparo" style={{ gap: 'var(--s2)' }}>
            <Select
              aria-label={`Passar ${item.nome} para`}
              value={destinoTransferenciaId}
              onChange={(e) => {
                setDestinoTransferenciaId(e.target.value);
              }}
            >
              {aliados.map((a) => (
                <option key={a.personagem.id} value={a.personagem.id}>
                  {a.rotulo}
                </option>
              ))}
            </Select>
            {combate && !mestre && mesa.visao.mapa !== null && (
              <p className="small muted">
                Em combate, é preciso estar ao lado no mapa (ou pedir ao mestre).
              </p>
            )}
            <div className="row" style={{ gap: 'var(--s2)' }}>
              <Button
                size="sm"
                variant="primary"
                loading={enviando}
                disabled={!destinoTransferenciaId}
                onClick={() => void transferir(item, destinoTransferenciaId)}
              >
                Passar
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setTransferindoItemId(null);
                }}
              >
                Cancelar
              </Button>
            </div>
          </div>
        )}

        {mesa && preparando && acaoPreparada?.tipo === 'curar' && (
          <div className="col item-preparo" style={{ gap: 'var(--s2)' }}>
            {acaoPreparada.alvo === 'aliado' && (
              <Select
                aria-label={`Em quem usar ${item.nome}`}
                value={alvoId}
                onChange={(e) => {
                  setAlvoId(e.target.value);
                }}
              >
                {mesa.personagens.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id === personagemId ? `${p.nome} (quem usa)` : p.nome}
                  </option>
                ))}
              </Select>
            )}
            {acaoPreparada.melhoria && (
              <Checkbox
                label={`Testar ${nomeDaPericia(acaoPreparada.melhoria.periciaId)} DT ${String(acaoPreparada.melhoria.dt)} (cura ${acaoPreparada.melhoria.formula})`}
                checked={comMelhoria}
                onChange={(e) => {
                  setComMelhoria(e.target.checked);
                }}
              />
            )}
            <div className="row" style={{ gap: 'var(--s2)' }}>
              <Button
                size="sm"
                variant="primary"
                loading={enviando}
                onClick={() =>
                  void usar(item, preparando.acaoIndex, {
                    ...(alvoId !== personagemId && { alvoId }),
                    ...(comMelhoria && { comMelhoria: true }),
                  })
                }
              >
                Usar
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setPreparo(null);
                }}
              >
                Cancelar
              </Button>
            </div>
          </div>
        )}

        {mesa && combate && participante && preparando && acaoPreparada?.tipo === 'efeito' && (
          <div className="col item-preparo" style={{ gap: 'var(--s2)' }}>
            <Select
              aria-label={`Alvo de ${item.nome}`}
              value={alvoParticipanteId}
              onChange={(e) => {
                setAlvoParticipanteId(e.target.value);
              }}
            >
              {combate.participantes
                .filter((p) => p.id !== participante.id)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
            </Select>
            <div className="row" style={{ gap: 'var(--s2)' }}>
              <Button
                size="sm"
                variant="primary"
                loading={enviando}
                disabled={!alvoParticipanteId}
                onClick={() =>
                  void usar(item, preparando.acaoIndex, {
                    alvoParticipanteId,
                  })
                }
              >
                Usar
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setPreparo(null);
                }}
              >
                Cancelar
              </Button>
            </div>
          </div>
        )}
      </li>
    );
  }

  function secao(titulo: string, lista: { item: ItemDaFicha; indice: number }[]) {
    if (lista.length === 0) return null;
    return (
      <section className="col item-secao" aria-label={titulo}>
        <h3 className="item-secao-titulo">
          {titulo} <span className="item-secao-conta">{lista.length}</span>
        </h3>
        <ul className="item-cartoes">{lista.map(cartao)}</ul>
      </section>
    );
  }

  const usos = (mesa?.visao.usosDeItens ?? [])
    .filter((u) => u.personagemId === personagemId || u.alvoPersonagemId === personagemId)
    .slice(-5)
    .reverse();
  const podeDesfazer = (u: UsoDeItem) =>
    u.estado !== 'desfeito' &&
    u.maldicao?.gatilho !== 'fim-da-cena' &&
    (mestre || mesa?.personagens.find((p) => p.id === u.personagemId)?.donoId === mesa?.meuId);

  return (
    <div className="col" style={{ gap: 'var(--s3)' }}>
      <div className="col" style={{ gap: 'var(--s2)' }}>
        <div className="row between" style={{ gap: 'var(--s2)' }}>
          <span className="lab">Espaços ocupados</span>
          <span className="small muted item-contador">
            {ocupados} / {espacos} espaços
          </span>
        </div>
        <Meter value={ocupados} max={espacos} label="Espaços de itens ocupados" />
        {avisoDaCarga && (
          <p className="small muted" role="status">
            {avisoDaCarga} ({ocupados} de {espacos} espaços.)
          </p>
        )}
      </div>

      {passivos.length > 0 && (
        <div className="col item-passivos" style={{ gap: 4 }}>
          <span className="lab">Ativos dos itens equipados</span>
          <span className="row wrapx item-etiquetas">
            {passivos.map((t) => (
              <Tag key={t} tone="blue">
                {t}
              </Tag>
            ))}
          </span>
        </div>
      )}

      {ficha.itens.length === 0 ? (
        <EmptyState icon={<Icon name="key" size="xl" />} title="Nenhum item ainda">
          Os itens adicionados na ficha aparecem aqui.
        </EmptyState>
      ) : (
        <>
          {secao('Equipados', equipados)}
          {secao('Na mochila', naMochila)}
        </>
      )}

      {usos.length > 0 && (
        <div className="col" style={{ gap: 'var(--s2)' }}>
          <span className="lab">Usos recentes</span>
          <ul className="item-cartoes">
            {usos.map((u) => (
              <li key={u.id} className="item-cartao">
                <div className="col" style={{ gap: 2 }}>
                  <span className="small">{tituloDoUso(u)}</span>
                  {resumoDoUso(u) && <span className="small muted">{resumoDoUso(u)}</span>}
                  {u.detalhes.map((d) => (
                    <span key={d} className="small muted">
                      {d}
                    </span>
                  ))}
                  {u.maldicao?.estado === 'pendente' && (
                    <>
                      <Tag tone="red">Maldição pendente</Tag>
                      <AcoesDaMaldicao
                        uso={u}
                        mestre={mestre}
                        ocupado={enviando}
                        enviar={(cmd, falha) => void mandar(cmd, falha)}
                      />
                    </>
                  )}
                  <div className="row" style={{ gap: 'var(--s2)' }}>
                    {mestre && u.estado === 'pendente' && (
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={enviando}
                        onClick={() =>
                          void mandar(
                            { type: 'item.applyUse', usoId: u.id },
                            'Não deu para aplicar',
                          )
                        }
                      >
                        Aplicar
                      </Button>
                    )}
                    {podeDesfazer(u) && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={enviando}
                        onClick={() =>
                          void mandar(
                            { type: 'item.undoUse', usoId: u.id },
                            'Não deu para desfazer',
                          )
                        }
                      >
                        Desfazer
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {mesa && combate && participante && atacandoCom !== null && (
        <ModalAtaque
          open
          onClose={() => {
            setAtacandoCom(null);
          }}
          combate={combate}
          atacanteId={participante.id}
          mestre={mestre}
          tokens={mesa.visao.tokens}
          celula={mesa.visao.mapa?.grade.celula ?? 0}
          enviar={mesa.enviar}
          armaInicial={atacandoCom}
          ficha={ficha}
        />
      )}
    </div>
  );
}

type ComandoDoUso = Extract<ComandoDaMesa, { type: 'item.use' }>;
