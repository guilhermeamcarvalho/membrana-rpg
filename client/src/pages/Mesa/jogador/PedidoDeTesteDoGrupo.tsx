// Só o jogador: o "pedir teste ao grupo" do mestre (#96) abre este aviso para rolar a perícia. A DT
// não vem (é do mestre): o servidor usa a do pedido.
import { useState } from 'react';
import { nomeDaPericia, type ComandoDaMesa, type RespostaDoComando } from '@membrana/shared';
import type { MesaNoCliente } from '../../../mesa/estado.ts';
import { Button, Icon, Modal, useToast } from '../../../ui/index.ts';

export interface PedidoDeTesteDoGrupoProps {
  pedido: MesaNoCliente['ultimoPedidoDeTeste'];
  /** O personagem com que a pessoa joga; sem ele, não há o que rolar. */
  meuPersonagemId: string | null;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}

export function PedidoDeTesteDoGrupo({
  pedido: ultimo,
  meuPersonagemId,
  enviar,
}: PedidoDeTesteDoGrupoProps) {
  const avisos = useToast();
  const [seqFechado, setSeqFechado] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const pedido = meuPersonagemId && ultimo && ultimo.seq > seqFechado ? ultimo : null;

  return (
    <Modal
      open={Boolean(pedido)}
      onClose={() => {
        if (pedido) setSeqFechado(pedido.seq);
      }}
      title="Teste pedido pelo mestre"
    >
      {pedido && meuPersonagemId && (
        <div className="col" style={{ gap: 14 }}>
          <p className="small">
            O mestre pediu um teste de <b>{nomeDaPericia(pedido.periciaId)}</b> para o grupo.
          </p>
          <div className="row end" style={{ gap: 8 }}>
            <Button
              variant="ghost"
              onClick={() => {
                setSeqFechado(pedido.seq);
              }}
            >
              Dispensar
            </Button>
            <Button
              variant="primary"
              loading={enviando}
              icon={<Icon name="dice" size="sm" />}
              onClick={() => {
                setEnviando(true);
                void enviar({
                  type: 'test.resolve',
                  personagemId: meuPersonagemId,
                  // Sem DT: o servidor usa a do pedido do mestre, que o jogador não recebe.
                  periciaId: pedido.periciaId,
                }).then((r) => {
                  setEnviando(false);
                  setSeqFechado(pedido.seq);
                  if (!r.ok) {
                    avisos.show({
                      type: 'err',
                      title: 'Não deu para rolar o teste',
                      text: r.motivo,
                    });
                  }
                });
              }}
            >
              Rolar {nomeDaPericia(pedido.periciaId)}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
