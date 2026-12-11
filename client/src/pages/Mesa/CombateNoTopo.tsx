// O combate no topo da mesa: a pílula com a rodada e de quem é o turno (todos veem) e, para o
// mestre, "Iniciar combate", "Próximo turno" e "Encerrar combate", com a confirmação. Também é daqui
// que sai o fluxo de ataque (issue 235): "Atacar" na vez, a janela de reação de quem foi atacado, a de
// resolução do mestre e o modo de automação (Manual, Assistido, Automático).
import { useState } from 'react';
import {
  MODOS_DE_AUTOMACAO,
  type BlocoDoEscudo,
  type ComandoDaMesa,
  type EstadoDoCombate,
  type FichaOp2,
  type Membro,
  type ModoDeAutomacao,
  type PersonagemNaMesa,
  type RespostaDoComando,
  type VisaoDaMesa,
} from '@membrana/shared';
import {
  ehMeu,
  JanelaDeReacao,
  JanelaDeResolucao,
  ModalAtaque,
  NOMES_DOS_MODOS,
} from '../../mesa/Ataque.tsx';
import { JanelaDeIniciativa, vagasQueRolo } from '../../mesa/Iniciativa.tsx';
import { ModalCombate } from '../../mesa/painel/ModalCombate.tsx';
import type { ReacaoAoAtaque } from '../../mesa/useReacaoAoAtaque.ts';
import { Button, Icon, Modal, Select, useToast } from '../../ui/index.ts';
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
  pedido?: { acao: 'iniciar' | 'encerrar'; seq: number } | null;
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
}: CombateNoTopoProps) {
  const avisos = useToast();
  const [modalCombate, setModalCombate] = useState(false);
  const [confirmarFim, setConfirmarFim] = useState(false);
  const [pedidoVisto, setPedidoVisto] = useState(pedido?.seq ?? 0);
  if (pedido && pedido.seq !== pedidoVisto) {
    setPedidoVisto(pedido.seq);
    if (mestre && pedido.acao === 'iniciar' && !combate) setModalCombate(true);
    if (mestre && pedido.acao === 'encerrar' && combate) setConfirmarFim(true);
  }
  const [atacando, setAtacando] = useState(false);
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

  const modo: ModoDeAutomacao = combate?.modoAutomacao ?? 'assistido';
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
  const podeAtacar =
    combate !== null &&
    modo !== 'manual' &&
    !ataque &&
    participanteDaVez !== null &&
    !participanteDaVez.incapacitado &&
    (mestre || ehMeu(participanteDaVez, meuId, meuPersonagemId));

  async function trocarModo(novo: ModoDeAutomacao) {
    const r = await enviar({ type: 'combat.setMode', modo: novo });
    if (!r.ok) avisos.show({ type: 'err', title: 'Não deu para trocar o modo', text: r.motivo });
  }

  async function proximoTurno() {
    const r = await enviar({ type: 'combat.nextTurn' });
    if (!r.ok) avisos.show({ type: 'err', title: 'Não deu para avançar o turno', text: r.motivo });
  }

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
        <div className="row mesa-rodada-pilula mesa-combate-pilula">
          <span className="small">
            <b className="red">Combate · Rodada {combate.rodada}</b>
            {participanteDaVez && <span className="muted"> · Turno: {participanteDaVez.nome}</span>}
          </span>
          {podeAtacar && (
            <>
              <span className="mesa-rodada-divisor" aria-hidden="true" />
              <button
                type="button"
                className="mesa-rodada-btn"
                onClick={() => {
                  setAtacando(true);
                }}
              >
                <Icon name="sword" size="sm" />
                Atacar
              </button>
            </>
          )}
          {mestre && (
            <>
              <span className="mesa-rodada-divisor" aria-hidden="true" />
              <Select
                className="xs mesa-rodada-modo"
                aria-label="Automação do combate"
                title="Manual: tudo à mão. Assistido: o app rola e calcula, você aplica. Automático: aplica direto."
                value={modo}
                onChange={(e) => {
                  void trocarModo(e.target.value as ModoDeAutomacao);
                }}
              >
                {MODOS_DE_AUTOMACAO.map((m) => (
                  <option key={m} value={m}>
                    {NOMES_DOS_MODOS[m]}
                  </option>
                ))}
              </Select>
            </>
          )}
          {mestre && (
            <>
              <span className="mesa-rodada-divisor" aria-hidden="true" />
              <button
                type="button"
                className="mesa-rodada-btn"
                title="Próximo turno (tecla ])"
                aria-keyshortcuts="]"
                onClick={() => void proximoTurno()}
              >
                <Icon name="next" size="sm" />
                Próximo turno
              </button>
              <span className="mesa-rodada-divisor" aria-hidden="true" />
              <button
                type="button"
                className="mesa-rodada-btn"
                onClick={() => {
                  setConfirmarFim(true);
                }}
              >
                <Icon name="flag" size="sm" />
                Encerrar combate
              </button>
            </>
          )}
        </div>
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
