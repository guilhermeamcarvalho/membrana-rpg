// O combate no topo da mesa: só uma pílula de status ("Combate · Rodada 3 · Clara"), que abre a aba
// Ordem, onde ficam os controles do combate. Daqui saem as janelas que a aba Ordem pede: iniciar,
// encerrar (com a confirmação) e o fluxo de ataque (issue 235): "Atacar" na vez, a janela de reação de
// quem foi atacado e a de resolução do mestre. E o "Desfazer" do último dano ou cura, num aviso.
import { useEffect, useRef, useState } from 'react';
import type {
  BlocoDoEscudo,
  ComandoDaMesa,
  EstadoDoCombate,
  FichaOp2,
  Membro,
  PersonagemNaMesa,
  RespostaDoComando,
  VisaoDaMesa,
} from '@membrana/shared';
import {
  ehMeu,
  JanelaDeReacao,
  JanelaDeResolucao,
  ModalAtaque,
  podeAtacarNaVez,
} from '../../mesa/Ataque.tsx';
import { JanelaDeIniciativa, vagasQueRolo } from '../../mesa/Iniciativa.tsx';
import { ModalCombate } from '../../mesa/painel/ModalCombate.tsx';
import type { ReacaoAoAtaque } from '../../mesa/useReacaoAoAtaque.ts';
import { Button, Icon, Modal, useToast } from '../../ui/index.ts';
import {
  RevelacaoDoDado,
  revelacaoDaIniciativa,
  type Revelacao,
} from '../../ui/RevelacaoDoDado.tsx';

export interface CombateNoTopoProps {
  visao: VisaoDaMesa;
  combate: EstadoDoCombate | null;
  mestre: boolean;
  meuId: string;
  /** O personagem de quem está vendo: diz quando é a vez dele e quando ele é o alvo. */
  meuPersonagemId?: string | null;
  membros: readonly Membro[];
  personagens: readonly PersonagemNaMesa[];
  /** As ameaças do Escudo, para o modal de iniciar combate. */
  ameacas: readonly BlocoDoEscudo[];
  /** A ficha do jogador: gasta Ímpeto e habilidades no ataque e na reação (issue 236). */
  ficha?: FichaOp2 | null;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  /** Quando a janela de reação abre: dividido com o cartão do ataque. */
  reacao: ReacaoAoAtaque;
  /**
   * Um pedido de fora (a paleta Ctrl+K, issue 245): abre o modal de iniciar ou a confirmação de
   * encerrar, como os botões daqui. O `seq` sobe a cada pedido.
   */
  pedido?: PedidoDeCombate | null;
  /** Clicar na pílula do combate: abre (e põe em foco) a aba Ordem. */
  aoAbrirOrdem?: () => void;
}

/**
 * Um pedido de fora para as janelas do combate: da paleta Ctrl+K (issue 245) ou dos botões da aba
 * Ordem. O `seq` sobe a cada pedido, para o mesmo pedido duas vezes valer duas vezes.
 */
export interface PedidoDeCombate {
  acao: 'iniciar' | 'encerrar' | 'atacar';
  seq: number;
}

/** O texto curto de um ajuste de vida no aviso: "Zumbi: −3 PV". */
function textoDoAjuste(nome: string, campo: 'pv' | 'pd', aplicado: number) {
  const sinal = aplicado < 0 ? '−' : '+';
  return `${nome}: ${sinal}${String(Math.abs(aplicado))} ${campo.toUpperCase()}`;
}

export function CombateNoTopo({
  visao,
  combate,
  mestre,
  meuId,
  meuPersonagemId = null,
  membros,
  personagens,
  ameacas,
  ficha = null,
  enviar,
  reacao,
  pedido = null,
  aoAbrirOrdem,
}: CombateNoTopoProps) {
  const avisos = useToast();
  const [modalCombate, setModalCombate] = useState(false);
  const [confirmarFim, setConfirmarFim] = useState(false);
  const [atacando, setAtacando] = useState(false);
  const [pedidoVisto, setPedidoVisto] = useState(pedido?.seq ?? 0);
  if (pedido && pedido.seq !== pedidoVisto) {
    setPedidoVisto(pedido.seq);
    if (mestre && pedido.acao === 'iniciar' && !combate) setModalCombate(true);
    if (mestre && pedido.acao === 'encerrar' && combate) setConfirmarFim(true);
    if (pedido.acao === 'atacar' && podeAtacarNaVez(combate, mestre, meuId, meuPersonagemId)) {
      setAtacando(true);
    }
  }
  // O último dano ou cura do mestre vira um aviso que some sozinho, com "Desfazer" (issue 234): sem
  // um botão fixo ocupando a aba Ordem. Só os ajustes novos: o que já estava lá ao abrir a mesa, não.
  const ultimoAjuste = mestre ? (combate?.ajustes?.at(-1) ?? null) : null;
  const alvoDoAjuste = ultimoAjuste
    ? combate?.participantes.find((p) => p.id === ultimoAjuste.participanteId)
    : undefined;
  const registroId = ultimoAjuste?.id ?? null;
  const tituloDoAjuste =
    ultimoAjuste && alvoDoAjuste
      ? textoDoAjuste(alvoDoAjuste.nome, ultimoAjuste.campo, ultimoAjuste.aplicado)
      : null;
  // Todos os já vistos: depois de um "Desfazer", o ajuste de antes volta a ser o último e não avisa.
  const ajustesVistos = useRef(new Set(combate?.ajustes?.map((a) => a.id)));
  useEffect(() => {
    if (!registroId || !tituloDoAjuste || ajustesVistos.current.has(registroId)) return;
    ajustesVistos.current.add(registroId);
    avisos.show({
      type: 'info',
      title: tituloDoAjuste,
      action: {
        label: 'Desfazer',
        onClick: () => {
          void enviar({ type: 'combat.undoDamage', registroId }).then((r) => {
            if (!r.ok) avisos.show({ type: 'err', title: 'Não deu para desfazer', text: r.motivo });
          });
        },
      },
    });
  }, [registroId, tituloDoAjuste, avisos, enviar]);
  // A iniciativa sendo rolada: a janela abre sozinha a cada fase nova; "Depois" fecha até a próxima.
  const iniciativa = visao.iniciativa ?? null;
  const [iniciativaVista, setIniciativaVista] = useState(iniciativa);
  const [janelaDaIniciativa, setJanelaDaIniciativa] = useState(true);
  // A rolagem online pedida aqui: quando o valor chega, os dados giram como nas outras rolagens.
  // Guarda a rolagem de antes para "Rolar de novo" não mostrar o valor velho.
  const [rolagemPedida, setRolagemPedida] = useState<{ id: string; antes: string } | null>(null);
  const [revelacaoDaIni, setRevelacaoDaIni] = useState<Revelacao | null>(null);
  if (iniciativa !== iniciativaVista) {
    setIniciativaVista(iniciativa);
    if (iniciativa && !iniciativaVista) setJanelaDaIniciativa(true);
    const vaga = rolagemPedida
      ? iniciativa?.vagas.find((v) => v.participante.id === rolagemPedida.id)
      : undefined;
    const r = vaga?.rolagem;
    if (vaga && rolagemPedida && r?.origem === 'online' && r.dados) {
      if (JSON.stringify(r) !== rolagemPedida.antes) {
        setRolagemPedida(null);
        setRevelacaoDaIni(
          revelacaoDaIniciativa({
            chave: `${vaga.participante.id}:${JSON.stringify(r)}`,
            nome: vaga.participante.nome,
            tipos: vaga.dados,
            dados: r.dados,
            total: r.total,
          }),
        );
      }
    }
  }
  const minhasVagas = iniciativa ? vagasQueRolo(iniciativa, mestre, meuId, meuPersonagemId) : [];
  const prontos = iniciativa?.vagas.filter((v) => v.pronto).length ?? 0;
  const faltaEuRolar = minhasVagas.some((v) => !v.pronto);
  const participanteDaVez = combate ? (combate.participantes[combate.turnoIndex] ?? null) : null;

  const ataque = combate?.ataque ?? null;
  const alvoDoAtaque = ataque
    ? (combate?.participantes.find((p) => p.id === ataque.alvoId) ?? null)
    : null;
  const souOAlvo = alvoDoAtaque !== null && ehMeu(alvoDoAtaque, meuId, meuPersonagemId);
  // O alvo é de um jogador: ele reage; o mestre só reage no lugar dele quando pede (no cartão).
  const alvoDeJogador = alvoDoAtaque !== null && alvoDoAtaque.tipo === 'jogador';
  const reacaoAberta =
    ataque?.fase === 'reacao' &&
    reacao.adiada !== ataque.id &&
    ((!mestre && souOAlvo) || (mestre && (!alvoDeJogador || reacao.noLugar === ataque.id)));
  async function encerrar() {
    const r = await enviar({ type: 'combat.end' });
    if (!r.ok) {
      avisos.show({ type: 'err', title: 'Não deu para encerrar o combate', text: r.motivo });
      return;
    }
    setConfirmarFim(false);
  }

  return (
    <>
      {combate && (
        <button
          type="button"
          className="row mesa-rodada-pilula mesa-combate-pilula"
          title="Abrir a ordem de iniciativa"
          onClick={aoAbrirOrdem}
        >
          <span className="small">
            <b className="red">Combate · Rodada {combate.rodada}</b>
            {participanteDaVez && <span className="muted"> · {participanteDaVez.nome}</span>}
          </span>
        </button>
      )}

      {iniciativa && (
        <div className="row mesa-rodada-pilula mesa-combate-pilula">
          <span className="small" role="status">
            <b className="red">Rolando iniciativa</b>
            <span className="muted">
              {' '}
              · {prontos}/{iniciativa.vagas.length} prontos
            </span>
          </span>
          {minhasVagas.length > 0 && (
            <>
              <span className="mesa-rodada-divisor" aria-hidden="true" />
              <button
                type="button"
                className="mesa-rodada-btn"
                onClick={() => {
                  setJanelaDaIniciativa(true);
                }}
              >
                <Icon name="dice" size="sm" />
                {faltaEuRolar ? 'Rolar iniciativa' : 'Ver iniciativa'}
              </button>
            </>
          )}
        </div>
      )}

      {iniciativa && minhasVagas.length > 0 && (
        <JanelaDeIniciativa
          open={janelaDaIniciativa}
          onClose={() => {
            setJanelaDaIniciativa(false);
          }}
          iniciativa={iniciativa}
          mestre={mestre}
          meuId={meuId}
          meuPersonagemId={meuPersonagemId}
          enviar={enviar}
          aoRolarOnline={(vaga) => {
            setRolagemPedida({ id: vaga.participante.id, antes: JSON.stringify(vaga.rolagem) });
          }}
        />
      )}

      {revelacaoDaIni && (
        <RevelacaoDoDado
          key={revelacaoDaIni.chave}
          revelacao={revelacaoDaIni}
          aoFechar={() => {
            setRevelacaoDaIni(null);
          }}
        />
      )}

      {!combate && !iniciativa && mestre && (
        <Button
          size="sm"
          variant="secondary"
          className="mesa-botao-combate"
          icon={<Icon name="sword" size="sm" />}
          onClick={() => {
            setModalCombate(true);
          }}
        >
          Iniciar combate
        </Button>
      )}

      {mestre && (
        <ModalCombate
          open={modalCombate}
          onClose={() => {
            setModalCombate(false);
          }}
          tokens={visao.tokens}
          membros={membros}
          personagens={personagens}
          ameacas={ameacas}
          meuId={meuId}
          enviar={enviar}
          aoFalhar={(motivo) =>
            avisos.show({ type: 'err', title: 'Não deu para iniciar o combate', text: motivo })
          }
        />
      )}

      {combate && atacando && participanteDaVez && (
        <ModalAtaque
          key={participanteDaVez.id}
          open
          onClose={() => {
            setAtacando(false);
          }}
          combate={combate}
          atacanteId={participanteDaVez.id}
          mestre={mestre}
          tokens={visao.tokens}
          celula={visao.mapa?.grade.celula ?? 0}
          enviar={enviar}
          ficha={ehMeu(participanteDaVez, meuId, meuPersonagemId) ? ficha : null}
        />
      )}

      {combate && ataque?.fase === 'reacao' && reacaoAberta && (
        <JanelaDeReacao
          key={ataque.id}
          open
          onClose={() => {
            reacao.adiar(ataque.id);
          }}
          combate={combate}
          ataque={ataque}
          enviar={enviar}
          mestre={mestre}
          ficha={souOAlvo ? ficha : null}
        />
      )}

      {mestre && combate && ataque?.fase === 'resolvido' && (
        <JanelaDeResolucao key={ataque.id} combate={combate} ataque={ataque} enviar={enviar} />
      )}

      <Modal
        open={confirmarFim}
        onClose={() => {
          setConfirmarFim(false);
        }}
        title="Encerrar combate"
      >
        <div className="col" style={{ gap: 14 }}>
          <p className="small muted">
            Deseja encerrar o combate na Rodada {combate?.rodada ?? 1} e voltar ao modo exploração?
          </p>
          <div className="row end" style={{ gap: 8 }}>
            <Button
              variant="ghost"
              onClick={() => {
                setConfirmarFim(false);
              }}
            >
              Cancelar
            </Button>
            <Button variant="primary" onClick={() => void encerrar()}>
              Encerrar combate
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}
