// A ficha completa do próprio personagem num modal, por cima da mesa (o botão "Ficha de …" do topo
// e a tecla C): a mesa segue de pé atrás, com a mesma conexão. A ficha carrega a cada abertura,
// para não mostrar PV ou itens de antes.
import type { CampanhaDetalhe, Personagem } from '@membrana/shared';
import { pedir } from '../auth/api.ts';
import { FichaCompleta } from '../pages/Ficha/Ficha.tsx';
import { Async, Modal, Skeleton, useCarga } from '../ui/index.ts';

export interface ModalDaFichaProps {
  aberto: boolean;
  personagemId: string;
  /** O nome para o título enquanto a ficha não chega (depois, vale o nome da ficha). */
  nome: string;
  caso: CampanhaDetalhe | null;
  aoFechar: () => void;
}

export function ModalDaFicha({ aberto, personagemId, nome, caso, aoFechar }: ModalDaFichaProps) {
  const url = `/api/personagens/${encodeURIComponent(personagemId)}`;
  const uso = useCarga(aberto ? url : null, (signal) =>
    pedir<{ personagem: Personagem }>(url, { signal }).then((r) => r.personagem),
  );

  return (
    <Modal
      open={aberto}
      size="lg"
      title={`Ficha · ${uso.carga.estado === 'pronto' ? uso.carga.dados.ficha.nome : nome}`}
      closeLabel="Fechar a ficha"
      onClose={aoFechar}
    >
      {aberto && (
        <Async
          uso={uso}
          falha="A ficha não carregou."
          esqueleto={
            <div className="col">
              <Skeleton />
              <Skeleton width="75%" />
            </div>
          }
        >
          {(personagem) => <FichaCompleta inicial={personagem} caso={caso} noModal />}
        </Async>
      )}
    </Modal>
  );
}
