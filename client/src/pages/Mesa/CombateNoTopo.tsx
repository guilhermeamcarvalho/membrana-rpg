// O combate no topo da mesa: a pílula com a rodada e de quem é o turno (todos veem) e, para o
// mestre, "Iniciar combate", "Próximo turno" e "Encerrar combate", com a confirmação.
import { useState } from 'react';
import type {
  BlocoDoEscudo,
  ComandoDaMesa,
  EstadoDoCombate,
  Membro,
  PersonagemNaMesa,
  RespostaDoComando,
  VisaoDaMesa,
} from '@membrana/shared';
import { ModalCombate } from '../../mesa/painel/ModalCombate.tsx';
import { Button, Icon, Modal, useToast } from '../../ui/index.ts';

export interface CombateNoTopoProps {
  visao: VisaoDaMesa;
  combate: EstadoDoCombate | null;
  mestre: boolean;
  meuId: string;
  membros: readonly Membro[];
  personagens: readonly PersonagemNaMesa[];
  /** As ameaças do Escudo, para o modal de iniciar combate. */
  ameacas: readonly BlocoDoEscudo[];
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}

export function CombateNoTopo({
  visao,
  combate,
  mestre,
  meuId,
  membros,
  personagens,
  ameacas,
  enviar,
}: CombateNoTopoProps) {
  const avisos = useToast();
  const [modalCombate, setModalCombate] = useState(false);
  const [confirmarFim, setConfirmarFim] = useState(false);
  const participanteDaVez = combate ? (combate.participantes[combate.turnoIndex] ?? null) : null;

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

      {!combate && mestre && (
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
