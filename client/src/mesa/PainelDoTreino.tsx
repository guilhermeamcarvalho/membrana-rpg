// O treino na mesa (tutorial), de mestre ou de jogador, como o tutorial de um jogo: na primeira vez, uma
// apresentação acende um holofote em cada área da tela; depois, uma missão de cada vez, com um anel
// em volta de onde clicar e um balão dizendo o que fazer. A missão se marca sozinha quando a mesa
// mostra que foi feita, e nunca se desmarca (fica guardada no navegador). Em cima, uma faixa
// fina no topo do mapa, como o rastreador de missão de um jogo: a missão da vez, o progresso, a
// lista e um menu com as dicas, a apresentação, Recomeçar e Sair do treino.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import type { EventoDaMesa, PapelDoTreino, VisaoDaMesa } from '@membrana/shared';
import { ErroDaApi, pedir } from '../auth/api.ts';
import { linkDoArquivo } from '../conteudo/link.ts';
import type { PontoNaTela } from '../tutorial/alvo.ts';
import { Apontador } from '../tutorial/Apontador.tsx';
import { Apresentacao } from '../tutorial/Apresentacao.tsx';
import { Button, Icon, useConfirmacao, useToast } from '../ui/index.ts';
import { MenuSuspenso } from './MenuSuspenso.tsx';
import type { Gaveta } from './gaveta.ts';
import {
  APRESENTACAO_DA_MESA,
  APRESENTACAO_DO_JOGADOR,
  TAREFAS_DO_JOGADOR,
  TAREFAS_DO_MESTRE,
  passosDaTarefa,
  tarefasCumpridas,
  tarefasDoJogadorCumpridas,
  type IdDaTarefa,
  type TarefaDoTreino,
} from './treino.ts';
import type { ParadaDaApresentacao } from '../tutorial/Apresentacao.tsx';
import './painel-do-treino.css';

/** A apresentação já vista (uma vez por navegador e por papel, não por caso). */
export const CHAVE_DA_APRESENTACAO = 'membrana:treino:apresentacao-vista';

interface SinaisDoPainel {
  visao: VisaoDaMesa;
  eventos: readonly EventoDaMesa[];
  meuId: string;
  gaveta: Gaveta['tipo'] | null;
  escudoAberto: boolean;
  fichaAberta: boolean;
}

/** O que muda de um treino para o outro. */
interface Treino {
  nome: string;
  /** A seção do Arquivo com o porquê de cada missão. */
  guia: 'como-mestrar' | 'como-jogar';
  tarefas: readonly TarefaDoTreino[];
  apresentacao: readonly ParadaDaApresentacao[];
  chaveDaApresentacao: string;
  cumpridas: (sinais: SinaisDoPainel) => Set<IdDaTarefa>;
  fim: string;
  aoSair: string;
}

const TREINOS: Record<PapelDoTreino, Treino> = {
  mestre: {
    nome: 'Treino de mestre',
    guia: 'como-mestrar',
    tarefas: TAREFAS_DO_MESTRE,
    apresentacao: APRESENTACAO_DA_MESA,
    chaveDaApresentacao: CHAVE_DA_APRESENTACAO,
    cumpridas: ({ visao, eventos, meuId, escudoAberto }) =>
      tarefasCumpridas({ visao, eventos, meuId, escudoAberto }),
    fim: 'Pronto: você passou por uma sessão inteira. Recomece (no menu) quando quiser praticar de novo.',
    aoSair: 'O caso de treino e os dois investigadores são apagados.',
  },
  jogador: {
    nome: 'Treino de jogador',
    guia: 'como-jogar',
    tarefas: TAREFAS_DO_JOGADOR,
    apresentacao: APRESENTACAO_DO_JOGADOR,
    chaveDaApresentacao: `${CHAVE_DA_APRESENTACAO}:jogador`,
    cumpridas: ({ visao, eventos, meuId, fichaAberta }) =>
      tarefasDoJogadorCumpridas({ visao, eventos, meuId, fichaAberta }),
    fim: 'Pronto: você jogou um caso inteiro, da chegada ao combate. Recomece (no menu) quando quiser praticar de novo.',
    aoSair: 'O caso de treino e a Rita são apagados.',
  },
};

/** Quanto tempo o "Feito" fica na faixa antes de voltar à missão da vez. */
const DURACAO_DA_COMEMORACAO = 2600;

const chaveDoTreino = (campanhaId: string) => `membrana:treino:${campanhaId}`;

interface Progresso {
  feitas: IdDaTarefa[];
  puladas: IdDaTarefa[];
}

const SEM_PROGRESSO: Progresso = { feitas: [], puladas: [] };

function lerProgresso(campanhaId: string, tarefas: readonly TarefaDoTreino[]): Progresso {
  const ids = new Set<string>(tarefas.map((t) => t.id));
  const soTarefas = (lista: unknown): IdDaTarefa[] =>
    Array.isArray(lista)
      ? lista.filter((v): v is IdDaTarefa => typeof v === 'string' && ids.has(v))
      : [];
  try {
    const valor: unknown = JSON.parse(localStorage.getItem(chaveDoTreino(campanhaId)) ?? 'null');
    // Antes das tarefas puladas, guardava só a lista das feitas.
    if (Array.isArray(valor)) return { feitas: soTarefas(valor), puladas: [] };
    if (typeof valor !== 'object' || valor === null) return SEM_PROGRESSO;
    const { feitas, puladas } = valor as Partial<Record<keyof Progresso, unknown>>;
    return { feitas: soTarefas(feitas), puladas: soTarefas(puladas) };
  } catch {
    return SEM_PROGRESSO;
  }
}

/** Sem armazenamento (aba anônima), o treino só esquece ao recarregar. */
function guardar(chave: string, valor: string | null) {
  try {
    if (valor === null) localStorage.removeItem(chave);
    else localStorage.setItem(chave, valor);
  } catch {
    // Idem.
  }
}

function apresentacaoVista(chave: string): boolean {
  try {
    return localStorage.getItem(chave) !== null;
  } catch {
    return true;
  }
}

interface PainelDoTreinoProps {
  papel: PapelDoTreino;
  campanhaId: string;
  visao: VisaoDaMesa;
  eventos: readonly EventoDaMesa[];
  meuId: string;
  /** A gaveta aberta sobre a mesa (uma ficha, uma ameaça), que algumas missões pedem. */
  gaveta: Gaveta['tipo'] | null;
  /** O mestre já abriu o Escudo (numa nova guia) desta mesa: a 1ª missão do mestre. */
  escudoAberto: boolean;
  /** A ficha do personagem aberta (no modal do topo ou na gaveta): a 1ª missão de quem joga. */
  fichaAberta?: boolean;
  /** Onde um ponto do mapa está na tela, para o anel cair em cima do token. */
  pontoNaTela?: PontoNaTela;
}

export function PainelDoTreino({
  papel,
  campanhaId,
  visao,
  eventos,
  meuId,
  gaveta,
  escudoAberto,
  fichaAberta = false,
  pontoNaTela,
}: PainelDoTreinoProps) {
  const treino = TREINOS[papel];
  const tarefas = treino.tarefas;
  const navigate = useNavigate();
  const avisos = useToast();
  const { confirmar, janela } = useConfirmacao();
  const [listaAberta, setListaAberta] = useState(false);
  const [dicas, setDicas] = useState(true);
  const [apresentando, setApresentando] = useState(
    () => !apresentacaoVista(treino.chaveDaApresentacao),
  );
  const [ocupado, setOcupado] = useState(false);
  const [progresso, setProgresso] = useState(() => lerProgresso(campanhaId, tarefas));

  const agora = useMemo(
    () => treino.cumpridas({ visao, eventos, meuId, gaveta, escudoAberto, fichaAberta }),
    [treino, visao, eventos, meuId, gaveta, escudoAberto, fichaAberta],
  );
  // O que a mesa mostrou uma vez fica feito: guarda já, durante a renderização.
  const novas = [...agora].filter((id) => !progresso.feitas.includes(id));
  if (novas.length > 0) {
    const proximo = { ...progresso, feitas: [...progresso.feitas, ...novas] };
    guardar(chaveDoTreino(campanhaId), JSON.stringify(proximo));
    setProgresso(proximo);
  }

  // Cada missão cumprida nesta visita ganha o seu "Feito!" na própria faixa, por um instante (as
  // que já vieram guardadas, não). Na faixa, e não num aviso: os avisos cobriam o chat.
  const avisadas = useRef(new Set(progresso.feitas));
  const [comemorada, setComemorada] = useState<string | null>(null);
  useEffect(() => {
    const nova = progresso.feitas.filter((id) => !avisadas.current.has(id)).at(-1);
    for (const id of progresso.feitas) avisadas.current.add(id);
    const tarefa = tarefas.find((t) => t.id === nova);
    if (!tarefa) return;
    setComemorada(tarefa.titulo);
    const fim = setTimeout(() => {
      setComemorada(null);
    }, DURACAO_DA_COMEMORACAO);
    return () => {
      clearTimeout(fim);
    };
  }, [progresso.feitas, tarefas]);

  const feitas = new Set(progresso.feitas);
  const puladas = new Set(progresso.puladas.filter((id) => !feitas.has(id)));
  const resolvidas = feitas.size + puladas.size;
  const total = tarefas.length;
  const indiceDaVez = tarefas.findIndex((t) => !feitas.has(t.id) && !puladas.has(t.id));
  const daVez = tarefas[indiceDaVez];

  function pular(id: IdDaTarefa) {
    const proximo = { ...progresso, puladas: [...progresso.puladas, id] };
    guardar(chaveDoTreino(campanhaId), JSON.stringify(proximo));
    setProgresso(proximo);
  }

  function terminarApresentacao() {
    guardar(treino.chaveDaApresentacao, '1');
    setApresentando(false);
  }

  async function trocarDeTreino(acao: 'recomecar' | 'sair') {
    if (ocupado) return;
    setOcupado(true);
    try {
      if (acao === 'recomecar') {
        const { campanhaId: novo } = await pedir<{ campanhaId: string }>('/api/treino', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ papel }),
        });
        guardar(chaveDoTreino(campanhaId), null);
        void navigate(`/campanhas/${novo}/mesa`);
      } else {
        await pedir(`/api/treino/${encodeURIComponent(campanhaId)}`, { method: 'DELETE' });
        guardar(chaveDoTreino(campanhaId), null);
        void navigate('/');
      }
    } catch (erro) {
      setOcupado(false);
      avisos.show({
        type: 'err',
        title: acao === 'recomecar' ? 'Não deu para recomeçar' : 'Não deu para sair do treino',
        text: erro instanceof ErroDaApi ? erro.message : 'Confira a conexão e tente de novo.',
      });
    }
  }

  return (
    <>
      {janela}
      {apresentando && (
        <Apresentacao paradas={treino.apresentacao} aoTerminar={terminarApresentacao} />
      )}
      {!apresentando && dicas && daVez && (
        <Apontador
          key={daVez.id}
          passos={passosDaTarefa(daVez, visao, gaveta)}
          semAlvo={daVez.dica}
          {...(pontoNaTela && { pontoNaTela })}
          cabecalho={
            <div className="col" style={{ gap: 2 }}>
              <span className="small muted">
                {indiceDaVez + 1} de {total}
              </span>
              <strong className="tut-titulo">{daVez.titulo}</strong>
            </div>
          }
          rodape={
            <div className="tut-botoes">
              <a
                className="small"
                href={linkDoArquivo(treino.guia, daVez.porQue)}
                target="_blank"
                rel="noreferrer"
              >
                Por que isso?
              </a>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  pular(daVez.id);
                }}
              >
                Pular tarefa
              </Button>
            </div>
          }
        />
      )}

      <section
        className={comemorada ? 'treino comemorando' : 'treino'}
        aria-labelledby="treino-titulo"
      >
        <div className="treino-h">
          <Icon name="target" size="sm" />
          <div className="treino-missao">
            <h2 id="treino-titulo" className="sr-only">
              {treino.nome}
            </h2>
            <span className="treino-conta" aria-live="polite">
              {comemorada ? (
                <>
                  <Icon name="check" size="sm" />
                  {`Feito: ${comemorada}`}
                </>
              ) : daVez ? (
                `Missão ${String(indiceDaVez + 1)}`
              ) : (
                'Treino concluído'
              )}
            </span>
            {daVez && <span className="treino-atual">{daVez.titulo}</span>}
          </div>
          <div
            className="treino-barra"
            role="progressbar"
            aria-label="Progresso do treino"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={resolvidas}
          >
            <span style={{ width: `${String((resolvidas / total) * 100)}%` }} />
          </div>
          <span className="small muted treino-placar">
            {resolvidas} de {total}
          </span>
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name="log" size="sm" />}
            aria-label="Tarefas"
            aria-expanded={listaAberta}
            title={listaAberta ? 'Esconder a lista de missões' : 'Ver todas as missões'}
            onClick={() => {
              setListaAberta((a) => !a);
            }}
          >
            <span className="treino-rotulo">Tarefas</span>
          </Button>
          <MenuSuspenso
            rotulo="Opções do treino"
            rotuloDoBotao="Opções do treino"
            className="ghost"
            conteudo={<Icon name="more" size="sm" />}
            titulo={treino.nome}
            itens={[
              {
                tipo: 'checkbox',
                rotulo: 'Dicas na tela',
                marcado: dicas,
                aoEscolher: () => {
                  setDicas((d) => !d);
                },
              },
              {
                rotulo: 'Rever a apresentação',
                icone: 'eye',
                aoEscolher: () => {
                  setApresentando(true);
                },
              },
              { tipo: 'separador' },
              {
                rotulo: 'Recomeçar',
                icone: 'refresh',
                desligado: ocupado,
                aoEscolher: () => {
                  confirmar({
                    titulo: 'Recomeçar o treino?',
                    mensagem: 'O caso de treino volta ao começo, e as missões, a zero.',
                    rotulo: 'Recomeçar o treino',
                    aoConfirmar: () => trocarDeTreino('recomecar'),
                  });
                },
              },
              {
                rotulo: 'Sair do treino',
                icone: 'logout',
                perigo: true,
                desligado: ocupado,
                aoEscolher: () => {
                  confirmar({
                    titulo: 'Sair do treino?',
                    mensagem: treino.aoSair,
                    rotulo: 'Sair e apagar',
                    aoConfirmar: () => trocarDeTreino('sair'),
                  });
                },
              },
            ]}
          />
        </div>
        {!daVez && <p className="small treino-fim">{treino.fim}</p>}

        {listaAberta && (
          <ol className="treino-lista">
            {tarefas.map((t) => {
              const feita = feitas.has(t.id);
              const pulada = puladas.has(t.id);
              return (
                <li
                  key={t.id}
                  className={
                    feita ? 'feita' : pulada ? 'pulada' : t === daVez ? 'proxima' : undefined
                  }
                >
                  <span className="treino-marca" aria-hidden="true">
                    {feita && <Icon name="check" size="sm" />}
                    {pulada && <Icon name="next" size="sm" />}
                  </span>
                  <div className="col" style={{ gap: 2, minWidth: 0 }}>
                    <span className="treino-titulo">
                      {feita && <span className="sr-only">Feita:</span>}
                      {pulada && <span className="sr-only">Pulada:</span>}
                      {t.titulo}
                    </span>
                    <a
                      className="small treino-porque"
                      href={linkDoArquivo(treino.guia, t.porQue)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Por que isso?
                    </a>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </>
  );
}
