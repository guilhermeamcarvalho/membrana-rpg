// Os pedidos dos jogadores para atravessar uma passagem (issue 230), na tela do mestre: uma faixa
// por pedido, embaixo do mapa, com "Atravessar com o grupo" e "Recusar". Aceitar troca a cena
// para todos (com o grupo dividido, leva só quem pediu); recusar avisa só quem pediu.
import { useState } from 'react';
import type { ComandoDaMesa, PedidoDePassagem, RespostaDoComando } from '@membrana/shared';
import { Button, useToast } from '../ui/index.ts';

export interface PedidosDePassagemProps {
  pedidos: readonly PedidoDePassagem[];
  /** O nome de cada pessoa do caso, pelo id. */
  nomes: Readonly<Record<string, string>>;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  /** Com o grupo dividido (issue 233), aceitar leva só quem pediu. */
  dividido?: boolean;
}

export function PedidosDePassagem({
  pedidos,
  nomes,
  enviar,
  dividido = false,
}: PedidosDePassagemProps) {
  const avisos = useToast();
  const [respondendo, setRespondendo] = useState<string | null>(null);
  if (pedidos.length === 0) return null;

  async function responder(pedidoId: string, aceitar: boolean) {
    setRespondendo(pedidoId);
    const r = await enviar({ type: 'portal.resolveRequest', pedidoId, aceitar });
    setRespondendo(null);
    if (!r.ok) avisos.show({ type: 'err', title: 'Não deu para responder', text: r.motivo });
  }

  return (
    <div className="mesa-pedidos-passagem" role="region" aria-label="Pedidos para atravessar">
      {pedidos.map((pedido) => {
        const quem = nomes[pedido.autorId] ?? 'Um jogador';
        return (
          <div key={pedido.id} className="mesa-pedido-passagem" role="status">
            <span className="small">
              <b>{quem}</b> quer atravessar: {pedido.rotulo}
            </span>
            <Button
              size="sm"
              variant="primary"
              loading={respondendo === pedido.id}
              onClick={() => void responder(pedido.id, true)}
            >
              {dividido ? `Deixar ${quem} atravessar` : 'Atravessar com o grupo'}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={respondendo === pedido.id}
              onClick={() => void responder(pedido.id, false)}
            >
              Recusar
            </Button>
          </div>
        );
      })}
    </div>
  );
}
