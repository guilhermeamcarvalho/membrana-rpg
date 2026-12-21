// Aba Itens da mesa (issue 240), pensada para o combate: em duas seções (Equipados e Na mochila),
// cartões com o mesmo esqueleto (CartaoDeItem.tsx). Os usos ficam em botões com texto e, quando não
// dão agora, o motivo vem escrito ("Espere a sua vez", "Sem carga"); o que não é de combate (chat,
// passar, largar) vai para o "⋯". Pendências (maldição a resolver, uso esperando o mestre) sobem
// para o topo; o histórico de usos fica recolhido embaixo. Cada item espera o próprio comando.
import { useEffect, useRef, useState } from 'react';
import {
  acoesUsaveis,
  armasDosItens,
  ehAcaoTaser,
  espacosDeItens,
  espacosOcupados,
  estadoDaCarga,
  itemNasMaos,
  itemNoCorpo,
  MAX_MAOS,
  MAX_VESTIDOS,
  maosOcupadas,
  prontoParaUsar,
  recusaParaEquipar,
  verboDeEquipar,
  textoDaCarga,
  nomeDaPericia,
  passivosAtivos,
  temCargaPara,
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
import { botaoDaAcao as textoDoBotao } from '../itens/estrutura.ts';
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
import {
  CartaoDeItem,
  type BotaoDoUso,
  type GestaoDoItem,
  type InterruptorDoItem,
} from './CartaoDeItem.tsx';
import { EntregarDoEscudo } from './EntregarDoEscudo.tsx';
import type { ItemDoMenuSuspenso } from './MenuSuspenso.tsx';
import { ativosClicaveis, passivosUteisDoItem } from './passivosDoInventario.ts';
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

/** O uso que espera escolha antes de ir (o aliado da cura, o alvo do efeito). */
interface Preparo {
  itemId: string;
  acaoIndex: number;
}

/** A chave dos comandos que não são de um item (aplicar e desfazer um uso). */
const chaveDoUso = (usoId: string) => `uso:${usoId}`;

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
  // Cada item espera o próprio comando: mandar a lanterna não trava a arma.
  const [aCaminho, setACaminho] = useState<ReadonlySet<string>>(new Set());
  const [abertos, setAbertos] = useState<ReadonlySet<string>>(new Set());
  const [focadoId, setFocadoId] = useState<string | null>(null);
  const cartoesRef = useRef<Record<string, HTMLLIElement | null>>({});

  useEffect(() => {
    if (!focadoId) return;
    const el = cartoesRef.current[focadoId];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    const timer = window.setTimeout(() => {
      setFocadoId((atual) => (atual === focadoId ? null : atual));
    }, 1600);
    return () => {
      window.clearTimeout(timer);
    };
  }, [focadoId]);

  const { ficha } = personagem;
  const espacos = espacosDeItens(ficha.atributos);
  const ocupados = espacosOcupados(ficha.itens);
  const sobrecarregado = ocupados > espacos;
  const quaseCheio = !sobrecarregado && espacos > 0 && ocupados / espacos >= 0.85;
  // Sobrecarga (Cap. 3).
  const avisoDaCarga = textoDaCarga(estadoDaCarga(ficha));
  const passivos = textoDosPassivos(passivosAtivos(ficha.itens));
  const ativos = ativosClicaveis(ficha.itens, passivos);
  // Três seções (Cap. 3): nas mãos (no máximo 2), vestidos (no máximo 4) e na mochila. O índice
  // original vale para achar a arma de cada ação.
  const comIndice = ficha.itens.map((item, indice) => ({ item, indice }));
  const nasMaos = comIndice.filter(({ item }) => itemNasMaos(item));
  const noCorpo = comIndice.filter(({ item }) => itemNoCorpo(item));
  const naMochila = comIndice.filter(({ item }) => !itemNasMaos(item) && !itemNoCorpo(item));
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
  const automatico = combate !== null && (combate.modoAutomacao ?? 'assistido') !== 'manual';
  const naVez = mestre || daVez === true;
  // Por que o ataque não dá agora, escrito no cartão; nulo quando dá.
  const motivoDoAtaque: string | null =
    combate === null || participante === null
      ? 'Ataque só em combate'
      : !automatico
        ? 'Combate manual: o mestre resolve'
        : combate.ataque
          ? 'Espere o ataque em andamento'
          : participante.incapacitado
            ? 'Incapacitado'
            : !naVez
              ? 'Espere a sua vez'
              : null;
  const emCombate = combate !== null && participante !== null && automatico && naVez;
  const podeNoTurno = combate === null || naVez;

  async function mandar(comando: ComandoDaMesa, falha: string, chave: string): Promise<boolean> {
    if (!mesa) return false;
    setACaminho((atual) => new Set(atual).add(chave));
    const r = await mesa.enviar(comando);
    setACaminho((atual) => {
      const novo = new Set(atual);
      novo.delete(chave);
      return novo;
    });
    if (!r.ok) avisos.show({ type: 'err', title: falha, text: r.motivo });
    return r.ok;
  }

  const comPersonagem = mestre ? { personagemId } : {};

  async function usar(item: ItemDaFicha, acaoIndex: number, extra: Partial<ComandoDoUso> = {}) {
    const deu = await mandar(
      { type: 'item.use', ...comPersonagem, itemId: item.id, acaoIndex, ...extra },
      `Não deu para usar ${item.nome}`,
      item.id,
    );
    if (deu) setPreparo(null);
  }

  async function transferir(item: ItemDaFicha, destinoPersonagemId: string) {
    const deu = await mandar(
      { type: 'item.transfer', ...comPersonagem, itemId: item.id, destinoPersonagemId },
      `Não deu para passar ${item.nome}`,
      item.id,
    );
    if (deu) setTransferindoItemId(null);
  }

  /** O Taser: a mira no palco, quando o atacante tem token no mapa; senão, a janela do ataque. */
  function atacarCom(indiceArma: number) {
    const temTokenNoMapa =
      participante !== null &&
      mesa?.visao.mapa !== null &&
      mesa?.visao.tokens.some((t) => t.id === participante.tokenId) === true;
    if (participante && mesa?.aoMirarArma && temTokenNoMapa) {
      mesa.aoMirarArma({ atacanteId: participante.id, indiceArma });
      return;
    }
    setAtacandoCom(indiceArma);
  }

  function usarEfeito(
    item: ItemDaFicha,
    acaoIndex: number,
    acao: Extract<AcaoDoItem, { tipo: 'efeito' }>,
  ) {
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
        mesa?.visao.tokens.some((t) => t.id === participante.tokenId) === true;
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
  }

  /** O botão de um uso: o que mostra, se dá agora (e por quê não) e o que faz. */
  function botaoDoUso(
    item: ItemDaFicha,
    indice: number,
    acao: Exclude<AcaoDoItem, { tipo: 'alternar' }>,
    acaoIndex: number,
  ): BotaoDoUso {
    const { rotulo, detalhe } = textoDoBotao(acao);
    let bloqueio: string | null = null;
    let aoClicar: () => void;
    switch (acao.tipo) {
      case 'atacar':
        bloqueio = motivoDoAtaque;
        aoClicar = () => {
          setAtacandoCom(indiceDaArma(ficha.itens, indice, acao));
        };
        break;
      case 'curar': {
        const escolhe = acao.alvo === 'aliado' || acao.melhoria !== undefined;
        aoClicar = () => {
          if (!escolhe) {
            void usar(item, acaoIndex);
            return;
          }
          setTransferindoItemId(null);
          setAlvoId(personagemId);
          setComMelhoria(false);
          setPreparo({ itemId: item.id, acaoIndex });
        };
        break;
      }
      case 'efeito':
        if (ehAcaoTaser(acao) && emCombate) {
          bloqueio = motivoDoAtaque;
          aoClicar = () => {
            atacarCom(indiceDaArma(ficha.itens, indice, acao));
          };
        } else {
          bloqueio = acao.alvo === 'area' && !podeNoTurno ? 'Espere a sua vez' : null;
          aoClicar = () => {
            usarEfeito(item, acaoIndex, acao);
          };
        }
        break;
      case 'rolar':
        aoClicar = () => void usar(item, acaoIndex);
        break;
    }
    // "Armas e ferramentas precisam estar empunhadas para serem usadas" (Cap. 3).
    const motivo = !prontoParaUsar(item)
      ? 'Saque para usar'
      : temCargaPara(item, acao)
        ? bloqueio
        : 'Sem carga';
    const resumo = detalhe ? `${rotulo} · ${detalhe}` : rotulo;
    return {
      chave: `${String(acaoIndex)}:${acao.nome}`,
      rotulo,
      detalhe,
      ariaLabel: detalhe ? `${rotulo} (${detalhe})` : rotulo,
      title: motivo ? `${resumo} — ${motivo}` : resumo,
      desligado: aCaminho.has(item.id) || motivo !== null,
      motivo,
      aoClicar,
    };
  }

  function cartao({ item, indice }: { item: ItemDaFicha; indice: number }) {
    const ocupado = aCaminho.has(item.id);
    const pronto = prontoParaUsar(item);
    const acoes = acoesUsaveis(item);
    const usos: BotaoDoUso[] = [];
    const interruptores: InterruptorDoItem[] = [];
    let estado: { texto: string; ligado: boolean } | null = null;
    acoes.forEach((acao, acaoIndex) => {
      if (acao.tipo !== 'alternar') {
        usos.push(botaoDoUso(item, indice, acao, acaoIndex));
        return;
      }
      const ligado = acao.ligado === true;
      const ehLuz = /acender|apagar/i.test(acao.nome);
      const estadoTexto = ehLuz ? (ligado ? 'Acesa' : 'Apagada') : ligado ? 'Ligado' : 'Desligado';
      interruptores.push({
        chave: `${String(acaoIndex)}:${acao.nome}`,
        ligado,
        ariaLabel: `${acao.nome}: ${estadoTexto}`,
        title: pronto ? `${acao.nome} (${estadoTexto})` : `${acao.nome}: saque para usar`,
        desligado: ocupado || !pronto || !temCargaPara(item, acao),
        aoClicar: () => void usar(item, acaoIndex),
      });
      if (!estado) {
        const luz = item.passivo?.luzQuadrados ? `Luz ${String(item.passivo.luzQuadrados)}q` : '';
        estado = { texto: luz ? `${luz} · ${estadoTexto}` : estadoTexto, ligado };
      }
    });
    if (!mesa) {
      usos.length = 0;
      interruptores.length = 0;
      estado = null;
    }
    // Com o estado da luz no rodapé ("Luz 6q · Acesa"), a etiqueta "Luz 6 quadrados" sobra.
    const etiquetas = passivosUteisDoItem(item).filter((e) => !(estado && /^Luz \d/.test(e)));
    const cargas = item.cargas;
    const recarrega =
      cargas !== undefined &&
      cargas.atual < cargas.maxima &&
      (cargas.recarga !== 'consumivel' || mestre);
    // Sacar ou guardar, vestir ou tirar; o que só vai na mochila não tem botão.
    const verbo = verboDeEquipar(item);
    const recusa = recusaParaEquipar(ficha.itens, item);
    const gestao: GestaoDoItem | null =
      mesa && verbo
        ? {
            rotulo: verbo,
            desligado: ocupado || recusa !== null,
            motivo: recusa,
            aoClicar: () =>
              void mandar(
                { type: 'item.toggleEquip', ...comPersonagem, itemId: item.id },
                `Não deu para mudar ${item.nome}`,
                item.id,
              ),
          }
        : null;
    const menu: ItemDoMenuSuspenso[] = mesa
      ? [
          {
            rotulo: 'Mostrar no chat',
            icone: 'chat',
            desligado: ocupado,
            aoEscolher: () =>
              void mandar(
                { type: 'item.share', ...comPersonagem, itemId: item.id },
                `Não deu para mostrar ${item.nome}`,
                item.id,
              ),
          },
          ...(aliados.length > 0
            ? [
                {
                  rotulo: 'Passar para aliado',
                  icone: 'send' as const,
                  desligado: ocupado,
                  aoEscolher: () => {
                    setPreparo(null);
                    setDestinoTransferenciaId(aliados[0]?.personagem.id ?? '');
                    setTransferindoItemId(item.id);
                  },
                },
              ]
            : []),
          ...(mesa.visao.mapa !== null
            ? [
                {
                  rotulo: 'Largar no mapa',
                  icone: 'drop' as const,
                  desligado: ocupado,
                  aoEscolher: () =>
                    void mandar(
                      { type: 'item.drop', ...comPersonagem, itemId: item.id },
                      `Não deu para largar ${item.nome}`,
                      item.id,
                    ),
                },
              ]
            : []),
        ]
      : [];
    const preparando = preparo?.itemId === item.id ? preparo : null;
    const acaoPreparada = preparando ? acoes[preparando.acaoIndex] : undefined;
    const temDetalhes = Boolean(item.descricao || item.dados?.length || item.maldicao);

    return (
      <CartaoDeItem
        key={item.id}
        item={item}
        refDoCartao={(el) => {
          cartoesRef.current[item.id] = el;
        }}
        naMesa={mesa !== undefined}
        equipado={itemNasMaos(item) || itemNoCorpo(item)}
        focado={focadoId === item.id}
        ocupado={ocupado}
        aberto={temDetalhes && abertos.has(item.id)}
        aoAlternarAberto={() => {
          alternarAberto(item.id);
        }}
        usos={usos}
        interruptores={interruptores}
        recarregar={
          mesa && recarrega
            ? () =>
                void mandar(
                  { type: 'item.recharge', ...comPersonagem, itemId: item.id },
                  `Não deu para recarregar ${item.nome}`,
                  item.id,
                )
            : null
        }
        gestao={gestao}
        menu={menu}
        etiquetas={etiquetas}
        estado={estado}
      >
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
                loading={ocupado}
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
                loading={ocupado}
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
                loading={ocupado}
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
      </CartaoDeItem>
    );
  }

  function secao(
    titulo: string,
    lista: { item: ItemDaFicha; indice: number }[],
    conta: string = String(lista.length),
  ) {
    if (lista.length === 0) return null;
    return (
      <section className="col item-secao" aria-label={titulo}>
        <h3 className="item-secao-titulo">
          {titulo} <span className="item-secao-conta">{conta}</span>
        </h3>
        <ul className="item-cartoes">{lista.map(cartao)}</ul>
      </section>
    );
  }

  // Pendências (maldição a resolver, uso esperando o mestre aplicar) sobem para o topo; o resto
  // vira o histórico, recolhido embaixo.
  const usosDoPersonagem = (mesa?.visao.usosDeItens ?? []).filter(
    (u) => u.personagemId === personagemId || u.alvoPersonagemId === personagemId,
  );
  const ehPendencia = (u: UsoDeItem) =>
    u.maldicao?.estado === 'pendente' || (mestre && u.estado === 'pendente');
  const pendencias = usosDoPersonagem.filter(ehPendencia).reverse();
  const recentes = usosDoPersonagem
    .filter((u) => !ehPendencia(u))
    .slice(-5)
    .reverse();
  const podeDesfazer = (u: UsoDeItem) =>
    u.estado !== 'desfeito' &&
    u.maldicao?.gatilho !== 'fim-da-cena' &&
    (mestre || mesa?.personagens.find((p) => p.id === u.personagemId)?.donoId === mesa?.meuId);

  function cartaoDoUso(u: UsoDeItem) {
    const ocupado = aCaminho.has(chaveDoUso(u.id));
    return (
      <li key={u.id} className={cx('item-cartao', 'item-uso', ehPendencia(u) && 'pendente')}>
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
                ocupado={ocupado}
                enviar={(cmd, falha) => void mandar(cmd, falha, chaveDoUso(u.id))}
              />
            </>
          )}
          <div className="row" style={{ gap: 'var(--s2)' }}>
            {mestre && u.estado === 'pendente' && (
              <Button
                size="sm"
                variant="primary"
                disabled={ocupado}
                onClick={() =>
                  void mandar(
                    { type: 'item.applyUse', usoId: u.id },
                    'Não deu para aplicar',
                    chaveDoUso(u.id),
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
                disabled={ocupado}
                onClick={() =>
                  void mandar(
                    { type: 'item.undoUse', usoId: u.id },
                    'Não deu para desfazer',
                    chaveDoUso(u.id),
                  )
                }
              >
                Desfazer
              </Button>
            )}
          </div>
        </div>
      </li>
    );
  }

  return (
    <div className="col item-painel">
      <div className="col item-carga">
        <div className="row between" style={{ gap: 'var(--s2)' }}>
          <span className="lab">Espaços ocupados</span>
          <span className={cx('small item-contador', sobrecarregado ? 'err' : 'muted')}>
            {ocupados} / {espacos} espaços
          </span>
        </div>
        <Meter
          value={ocupados}
          max={espacos}
          label="Espaços de itens ocupados"
          {...(!sobrecarregado && { kind: quaseCheio ? 'impeto' : 'carga' })}
        />
        {avisoDaCarga && (
          <p className={cx('small', sobrecarregado ? 'err' : 'muted')} role="status">
            {avisoDaCarga} ({ocupados} de {espacos} espaços.)
          </p>
        )}
      </div>

      {pendencias.length > 0 && (
        <section className="col item-pendencias" aria-label="Pendências">
          <h3 className="item-secao-titulo">
            <Icon name="alert" size="sm" /> Pendências{' '}
            <span className="item-secao-conta">{pendencias.length}</span>
          </h3>
          <ul className="item-cartoes">{pendencias.map(cartaoDoUso)}</ul>
        </section>
      )}

      {ativos.length > 0 && (
        <div className="col item-passivos">
          <span className="lab">Ativos dos itens equipados</span>
          <span className="row wrapx item-etiquetas">
            {ativos.map((ativo) => (
              <button
                key={ativo.texto}
                type="button"
                className={cx('item-ativo-chip', ativo.ligado && 'ligado')}
                title={ativo.dica}
                disabled={!ativo.itemId}
                onClick={() => {
                  if (ativo.itemId) setFocadoId(ativo.itemId);
                }}
              >
                {ativo.texto}
              </button>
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
          {secao(
            'Nas mãos',
            nasMaos,
            `${String(maosOcupadas(ficha.itens))}/${String(MAX_MAOS)} mãos`,
          )}
          {secao('Vestidos', noCorpo, `${String(noCorpo.length)}/${String(MAX_VESTIDOS)}`)}
          {secao('Na mochila', naMochila)}
        </>
      )}

      {recentes.length > 0 && (
        <details className="item-recentes">
          <summary className="item-secao-titulo">
            Usos recentes <span className="item-secao-conta">{recentes.length}</span>
          </summary>
          <ul className="item-cartoes">{recentes.map(cartaoDoUso)}</ul>
        </details>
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
