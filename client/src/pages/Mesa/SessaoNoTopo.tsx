// A sessão de jogo no topo da mesa (4.05): todos veem "Sessão 4"; o mestre começa e encerra. O
// diário, a linha do tempo e o "Desde a última sessão" da Central contam por estas sessões.
import { useState } from 'react';
import type { ComandoDaMesa, RespostaDoComando, SessaoDeJogo } from '@membrana/shared';
import { Button, Icon, Modal, useToast } from '../../ui/index.ts';

export function SessaoNoTopo({
  sessao,
  mestre,
  enviar,
}: {
  sessao: SessaoDeJogo | null;
  mestre: boolean;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}) {
  const avisos = useToast();
  const [confirmarFim, setConfirmarFim] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function mandar(comando: ComandoDaMesa, erro: string) {
    setEnviando(true);
    try {
      const r = await enviar(comando);
      if (!r.ok) {
        avisos.show({ type: 'err', title: erro, text: r.motivo });
        return false;
      }
      return true;
    } finally {
      setEnviando(false);
    }
  }

  if (!mestre) {
    return sessao ? <span className="tag mesa-sessao">Sessão {sessao.numero}</span> : null;
  }

  if (!sessao) {
    return (
      <Button
        size="sm"
        className="mesa-sessao"
        icon={<Icon name="play" size="sm" />}
        loading={enviando}
        title="Abre a sessão: o que acontecer agora conta no diário e na linha do tempo"
        onClick={() => void mandar({ type: 'session.start' }, 'Não deu para começar a sessão')}
      >
        Começar sessão
      </Button>
    );
  }

  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        className="mesa-sessao"
        icon={<Icon name="flag" size="sm" />}
        title="Encerrar a sessão"
        onClick={() => {
          setConfirmarFim(true);
        }}
      >
        Sessão {sessao.numero} · encerrar
      </Button>
      <Modal
        open={confirmarFim}
        onClose={() => {
          setConfirmarFim(false);
        }}
        title={`Encerrar a sessão ${String(sessao.numero)}`}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setConfirmarFim(false);
              }}
            >
              Continuar jogando
            </Button>
            <Button
              variant="primary"
              loading={enviando}
              onClick={() =>
                void mandar({ type: 'session.end' }, 'Não deu para encerrar a sessão').then(
                  (ok) => {
                    if (ok) setConfirmarFim(false);
                  },
                )
              }
            >
              Encerrar sessão
            </Button>
          </>
        }
      >
        <p>
          O que aconteceu desde que a sessão começou vira a sessão {sessao.numero} no diário e na
          linha do tempo do caso, e o resumo aparece na Central de todos. Depois, escreva e publique
          o resumo no Diário do dossiê.
        </p>
      </Modal>
    </>
  );
}
