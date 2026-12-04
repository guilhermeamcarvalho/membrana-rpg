// "Tem certeza?" antes de qualquer exclusão. Cada tela chama `useConfirmacao()`, põe a `janela` no
// JSX e troca a exclusão direta por `confirmar({ ... })`: a ação só roda depois do "Excluir".
// Cancelar, Esc, o X ou clicar fora fecham sem fazer nada.
import { useState, type ReactNode } from 'react';
import { Button } from './Button.tsx';
import { Modal } from './Overlay.tsx';

export interface PedidoDeConfirmacao {
  /** O título da janela, como "Excluir a pista?". */
  titulo: string;
  /** O que some, em uma ou duas frases. */
  mensagem: ReactNode;
  /** O texto do botão que confirma. */
  rotulo?: string;
  /** A exclusão em si: só roda se a pessoa confirmar. */
  aoConfirmar: () => unknown;
}

export function useConfirmacao(): {
  confirmar: (pedido: PedidoDeConfirmacao) => void;
  janela: ReactNode;
} {
  const [pedido, setPedido] = useState<PedidoDeConfirmacao | null>(null);
  const fechar = () => {
    setPedido(null);
  };

  const janela = (
    <Modal
      open={pedido !== null}
      onClose={fechar}
      title={pedido?.titulo ?? ''}
      closeLabel="Cancelar"
      footer={
        <>
          <Button variant="ghost" onClick={fechar}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              const acao = pedido?.aoConfirmar;
              fechar();
              void acao?.();
            }}
          >
            {pedido?.rotulo ?? 'Excluir'}
          </Button>
        </>
      }
    >
      <p style={{ margin: 0 }}>{pedido?.mensagem}</p>
      <p className="small muted" style={{ margin: '8px 0 0' }}>
        Tem certeza? Isso não dá para desfazer.
      </p>
    </Modal>
  );

  return { confirmar: setPedido, janela };
}
