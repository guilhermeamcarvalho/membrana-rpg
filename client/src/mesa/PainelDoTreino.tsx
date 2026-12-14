// O treino de mestre na mesa (tutorial), como o tutorial de um jogo: na primeira vez, uma
// apresentação acende um holofote em cada área da tela; depois, uma missão de cada vez, com um anel
// em volta de onde clicar e um balão dizendo o que fazer. A missão se marca sozinha quando a mesa
// mostra que foi feita, e nunca se desmarca (fica guardada no navegador). Em cima, uma faixa
// fina no topo do mapa, como o rastreador de missão de um jogo: a missão da vez, o progresso, a
// lista e um menu com as dicas, a apresentação, Recomeçar e Sair do treino.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import type { EventoDaMesa, VisaoDaMesa } from '@membrana/shared';
import { ErroDaApi, pedir } from '../auth/api.ts';
import { linkDoArquivo } from '../conteudo/link.ts';
import type { PontoNaTela } from '../tutorial/alvo.ts';
import { Apontador } from '../tutorial/Apontador.tsx';
import { Apresentacao } from '../tutorial/Apresentacao.tsx';
import { Button, Icon, useConfirmacao, useToast } from '../ui/index.ts';
import { MenuSuspenso } from './MenuSuspenso.tsx';
import {
  APRESENTACAO_DA_MESA,
  TAREFAS_DO_MESTRE,
  tarefasCumpridas,
  type IdDaTarefa,
} from './treino.ts';
import './painel-do-treino.css';

/** A apresentação já vista (uma vez por navegador, não por caso). */
export const CHAVE_DA_APRESENTACAO = 'membrana:treino:apresentacao-vista';

const chaveDoTreino = (campanhaId: string) => `membrana:treino:${campanhaId}`;

interface Progresso {
  feitas: IdDaTarefa[];
  puladas: IdDaTarefa[];
}

const SEM_PROGRESSO: Progresso = { feitas: [], puladas: [] };
const IDS = new Set<string>(TAREFAS_DO_MESTRE.map((t) => t.id));
const soTarefas = (lista: unknown): IdDaTarefa[] =>
  Array.isArray(lista)
    ? lista.filter((v): v is IdDaTarefa => typeof v === 'string' && IDS.has(v))
    : [];

function lerProgresso(campanhaId: string): Progresso {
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

function apresentacaoVista(): boolean {
  try {
    return localStorage.getItem(CHAVE_DA_APRESENTACAO) !== null;
  } catch {
    return true;
  }
}

interface PainelDoTreinoProps {
  campanhaId: string;
  visao: VisaoDaMesa;
  eventos: readonly EventoDaMesa[];
  meuId: string;
  escudoAberto: boolean;
  /** Onde um ponto do mapa está na tela, para o anel cair em cima do token. */
  pontoNaTela?: PontoNaTela;
}

export function PainelDoTreino({
  campanhaId,
  visao,
  eventos,
  meuId,
  escudoAberto,
  pontoNaTela,
}: PainelDoTreinoProps) {
  const navigate = useNavigate();
  const avisos = useToast();
  const { confirmar, janela } = useConfirmacao();
  const [listaAberta, setListaAberta] = useState(false);
  const [dicas, setDicas] = useState(true);
  const [apresentando, setApresentando] = useState(() => !apresentacaoVista());
  const [ocupado, setOcupado] = useState(false);
  const [progresso, setProgresso] = useState(() => lerProgresso(campanhaId));

  const agora = useMemo(
    () => tarefasCumpridas({ visao, eventos, meuId, escudoAberto }),
    [visao, eventos, meuId, escudoAberto],
  );
  // O que a mesa mostrou uma vez fica feito: guarda já, durante a renderização.
  const novas = [...agora].filter((id) => !progresso.feitas.includes(id));
  if (novas.length > 0) {
    const proximo = { ...progresso, feitas: [...progresso.feitas, ...novas] };
    guardar(chaveDoTreino(campanhaId), JSON.stringify(proximo));
    setProgresso(proximo);
  }

  // Cada missão cumprida nesta visita ganha o seu "Feito!" (as que já vieram guardadas, não).
  const avisadas = useRef(new Set(progresso.feitas));
  useEffect(() => {
    for (const id of progresso.feitas) {
      if (avisadas.current.has(id)) continue;
      avisadas.current.add(id);
      const tarefa = TAREFAS_DO_MESTRE.find((t) => t.id === id);
      if (tarefa) avisos.show({ type: 'ok', title: `Feito: ${tarefa.titulo}` });
    }
  }, [progresso.feitas, avisos]);

  const feitas = new Set(progresso.feitas);
  const puladas = new Set(progresso.puladas.filter((id) => !feitas.has(id)));
  const resolvidas = feitas.size + puladas.size;
  const total = TAREFAS_DO_MESTRE.length;
  const indiceDaVez = TAREFAS_DO_MESTRE.findIndex((t) => !feitas.has(t.id) && !puladas.has(t.id));
  const daVez = TAREFAS_DO_MESTRE[indiceDaVez];

  function pular(id: IdDaTarefa) {
    const proximo = { ...progresso, puladas: [...progresso.puladas, id] };
    guardar(chaveDoTreino(campanhaId), JSON.stringify(proximo));
    setProgresso(proximo);
  }

  function terminarApresentacao() {
    guardar(CHAVE_DA_APRESENTACAO, '1');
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
          body: JSON.stringify({ papel: 'mestre' }),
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
        <Apresentacao paradas={APRESENTACAO_DA_MESA} aoTerminar={terminarApresentacao} />
      )}
      {!apresentando && dicas && daVez && (
        <Apontador
          key={daVez.id}
          passos={daVez.passos(visao)}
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
                href={linkDoArquivo('como-mestrar', daVez.porQue)}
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

      <section className="treino" aria-labelledby="treino-titulo">
        <div className="treino-h">
          <Icon name="target" size="sm" />
          <div className="treino-missao">
            <h2 id="treino-titulo" className="sr-only">
              Treino de mestre
            </h2>
            <span className="treino-conta">
              {daVez ? `Missão ${String(indiceDaVez + 1)}` : 'Treino concluído'}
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
            titulo="Treino de mestre"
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
                    mensagem: 'O caso de treino e os dois investigadores são apagados.',
                    rotulo: 'Sair e apagar',
                    aoConfirmar: () => trocarDeTreino('sair'),
                  });
                },
              },
            ]}
          />
        </div>
        {!daVez && (
          <p className="small treino-fim">
            Pronto: você passou por uma sessão inteira. Recomece (no menu) quando quiser praticar de
            novo.
          </p>
        )}

        {listaAberta && (
          <ol className="treino-lista">
            {TAREFAS_DO_MESTRE.map((t) => {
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
                      href={linkDoArquivo('como-mestrar', t.porQue)}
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
