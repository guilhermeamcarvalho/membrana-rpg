// Os rituais ativos no combate (Cap. 6, "Duração e sustentação"), no painel da rodada, para todos:
// rituais são vistos. Quem conjurou sustenta (a ação menor da rodada, na sua vez) e encerra; o
// mestre também encerra. Quem sofreu dano sustentando rola a Disciplina (DT 7 + metade do dano)
// daqui; o mestre marca Passou ou Falhou quando foi rolado na mão.
import { useState } from 'react';
import {
  textoDaDuracao,
  type ComandoDaMesa,
  type DadosInformados,
  type EstadoDoCombate,
  type ParticipanteDoCombate,
  type PedidoDeSustentacao,
  type RespostaDoComando,
} from '@membrana/shared';
import { Button, Modal, useToast } from '../ui/index.ts';
import { ehMeu, PedirDados, useFonteDosDados } from './Ataque.tsx';

export interface RituaisAtivosProps {
  combate: EstadoDoCombate;
  mestre: boolean;
  meuId: string;
  meuPersonagemId: string | null;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}

export function RituaisAtivosNoCombate(props: RituaisAtivosProps) {
  const { combate, mestre, meuId, meuPersonagemId, enviar } = props;
  const avisos = useToast();
  const [enviando, setEnviando] = useState<string | null>(null);
  const ativos = combate.rituaisAtivos ?? [];
  const pedidos = combate.sustentacao ?? [];
  if (ativos.length === 0 && pedidos.length === 0) return null;
  const daVez = combate.participantes[combate.turnoIndex];

  async function mandar(id: string, comando: ComandoDaMesa, titulo: string) {
    setEnviando(id);
    const r = await enviar(comando);
    setEnviando(null);
    if (!r.ok) avisos.show({ type: 'err', title: titulo, text: r.motivo });
  }

  return (
    <section className="col" style={{ gap: 6 }} aria-label="Rituais ativos">
      <span className="lab">Rituais ativos</span>
      {pedidos.map((pedido) => (
        <DisciplinaDaSustentacao key={pedido.id} {...props} pedido={pedido} />
      ))}
      {ativos.map((ativo) => {
        const conjurador = combate.participantes.find((p) => p.id === ativo.participanteId);
        const meu = conjurador ? ehMeu(conjurador, meuId, meuPersonagemId) : false;
        const sustentado = ativo.sustentadoNaRodada >= combate.rodada;
        const naVez = mestre || daVez?.id === ativo.participanteId;
        return (
          <div key={ativo.id} className="col hud-ritual" style={{ gap: 4 }}>
            <span className="small">
              <b>{ativo.ritualNome}</b>
              <span className="muted">
                {' '}
                · {ativo.nome} · {textoDaDuracao(ativo)}
                {ativo.alvos && ` · em ${ativo.alvos.join(', ')}`}
              </span>
            </span>
            {ativo.duracao === 'sustentada' && (
              <span className="small muted">
                {sustentado
                  ? 'Sustentado nesta rodada.'
                  : 'Ainda não sustentado nesta rodada: acaba no fim dela.'}
              </span>
            )}
            {(meu || mestre) && (
              <div className="row" style={{ gap: 6 }}>
                {ativo.duracao === 'sustentada' && (
                  <Button
                    size="sm"
                    variant={meu && !sustentado && naVez ? 'primary' : 'secondary'}
                    aria-label={`Sustentar ${ativo.ritualNome}`}
                    title={naVez ? 'Gasta a ação menor da rodada' : 'Na vez de quem conjurou'}
                    disabled={sustentado || !naVez || enviando !== null}
                    onClick={() =>
                      void mandar(
                        ativo.id,
                        { type: 'ritual.sustain', ativoId: ativo.id },
                        'Não deu para sustentar',
                      )
                    }
                  >
                    Sustentar
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Encerrar ${ativo.ritualNome}`}
                  disabled={enviando !== null}
                  onClick={() =>
                    void mandar(
                      ativo.id,
                      { type: 'ritual.end', ativoId: ativo.id },
                      'Não deu para encerrar',
                    )
                  }
                >
                  Encerrar
                </Button>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}

/** Quem sofreu dano sustentando: a Disciplina, pelo modal; o mestre marca o que foi na mão. */
function DisciplinaDaSustentacao({
  combate,
  mestre,
  meuId,
  meuPersonagemId,
  enviar,
  pedido,
}: RituaisAtivosProps & { pedido: PedidoDeSustentacao }) {
  const avisos = useToast();
  const [rolando, setRolando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const p = combate.participantes.find((x) => x.id === pedido.participanteId);
  if (!p) return null;
  const meu = ehMeu(p, meuId, meuPersonagemId);
  const podeRolar = meu || (mestre && p.tipo !== 'jogador');

  async function mandar(extra: { dados: DadosInformados } | { passou: boolean }) {
    setEnviando(true);
    const r = await enviar({ type: 'ritual.concentrate', pedidoId: pedido.id, ...extra });
    setEnviando(false);
    if (!r.ok) {
      avisos.show({ type: 'err', title: 'Não deu para mandar a Disciplina', text: r.motivo });
      return;
    }
    setRolando(false);
  }

  return (
    <div className="col combate-aviso" style={{ gap: 4 }}>
      <span className="small">
        {pedido.nome} sofreu {pedido.dano} de dano sustentando um ritual: Disciplina DT {pedido.dt},
        ou o ritual acaba.
      </span>
      <div className="row" style={{ gap: 6 }}>
        {podeRolar && (
          <Button
            size="sm"
            variant={meu ? 'primary' : 'secondary'}
            onClick={() => {
              setRolando(true);
            }}
          >
            Rolar Disciplina
          </Button>
        )}
        {mestre && (
          <>
            <Button
              size="sm"
              variant="ghost"
              disabled={enviando}
              title="Rolado na mão: passou"
              onClick={() => void mandar({ passou: true })}
            >
              Passou
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={enviando}
              title="Rolado na mão: falhou"
              onClick={() => void mandar({ passou: false })}
            >
              Falhou
            </Button>
          </>
        )}
        {!podeRolar && !mestre && (
          <span className="small muted">Esperando a Disciplina de {pedido.nome}…</span>
        )}
      </div>
      {rolando && (
        <ModalDaDisciplina
          participante={p}
          pedido={pedido}
          enviando={enviando}
          aoEnviar={(dados) => void mandar({ dados })}
          aoCancelar={() => {
            setRolando(false);
          }}
        />
      )}
    </div>
  );
}

function ModalDaDisciplina({
  participante,
  pedido,
  enviando,
  aoEnviar,
  aoCancelar,
}: {
  participante: ParticipanteDoCombate;
  pedido: PedidoDeSustentacao;
  enviando: boolean;
  aoEnviar: (dados: DadosInformados) => void;
  aoCancelar: () => void;
}) {
  const fonte = useFonteDosDados(participante, null);
  if (fonte.tipo === 'carregando') return null;
  const titulo = `${participante.nome} · Disciplina DT ${String(pedido.dt)}`;
  if (fonte.tipo === 'nenhuma') {
    return (
      <Modal
        open
        title={titulo}
        onClose={aoCancelar}
        footer={
          <Button variant="primary" onClick={aoCancelar}>
            Fechar
          </Button>
        }
      >
        <p className="small">
          {participante.nome} não tem ficha para rolar: role na mão e marque Passou ou Falhou.
        </p>
      </Modal>
    );
  }
  return (
    <PedirDados
      participante={participante}
      fonte={fonte}
      periciaId="disciplina"
      gastos={{}}
      explicacao={`Dano enquanto sustenta um ritual: Disciplina DT ${String(pedido.dt)} (7 + metade do dano). Se falhar, os rituais que ${participante.nome} sustenta acabam.`}
      enviando={enviando}
      aoEnviar={aoEnviar}
      aoCancelar={aoCancelar}
    />
  );
}
