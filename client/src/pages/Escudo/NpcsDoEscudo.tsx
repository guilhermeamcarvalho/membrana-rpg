// O card "Ameaças e NPCs" do Escudo: a lista, com a rolagem em segredo de quem tem ficha, e o
// formulário único do NPC (o mesmo da aba NPCs da mesa) para criar e editar. Tudo fica em
// `notas.ameacas`.
import { useState } from 'react';
import type { BlocoDoEscudo } from '@membrana/shared';
import { FormularioDoNpc, RostoDoNpc } from '../../mestre/FormularioDoNpc.tsx';
import { Button, Icon, Modal, useConfirmacao } from '../../ui/index.ts';
import { RoladorDeAmeaca } from './Ameacas.tsx';

export function NpcsDoEscudo({
  campanhaId,
  npcs,
  aoMudar,
}: {
  campanhaId: string;
  npcs: readonly BlocoDoEscudo[];
  /** Grava a lista nova; devolve o motivo quando não deu. */
  aoMudar: (proximos: BlocoDoEscudo[]) => Promise<string | null>;
}) {
  // null: fechado; 'novo': criando; um NPC: editando.
  const [editando, setEditando] = useState<BlocoDoEscudo | 'novo' | null>(null);
  const { confirmar, janela } = useConfirmacao();

  function salvar(npc: BlocoDoEscudo) {
    const existe = npcs.some((n) => n.id === npc.id);
    return aoMudar(existe ? npcs.map((n) => (n.id === npc.id ? npc : n)) : [...npcs, npc]);
  }

  return (
    <div className="col" style={{ gap: 10 }}>
      {janela}
      <div>
        <Button
          size="sm"
          variant="primary"
          icon={<Icon name="plus" size="sm" />}
          aria-haspopup="dialog"
          onClick={() => {
            setEditando('novo');
          }}
        >
          Adicionar ameaça ou NPC
        </Button>
      </div>

      {npcs.length === 0 ? (
        <p className="small muted">Nenhuma ameaça ou NPC anotado ainda.</p>
      ) : (
        <div className="col" style={{ gap: 8 }}>
          {npcs.map((npc) => (
            <div key={npc.id} className="mesa-bloco card" style={{ padding: '10px 12px' }}>
              <div className="row between" style={{ gap: 8 }}>
                <div className="row" style={{ gap: 10, minWidth: 0, alignItems: 'center' }}>
                  <RostoDoNpc npc={npc} />
                  <div className="col" style={{ gap: 2, minWidth: 0 }}>
                    <b className="small">{npc.titulo}</b>
                    {npc.investigacao && (
                      <span className="small muted">
                        Investigável · {npc.investigacao.informacoes.length}{' '}
                        {npc.investigacao.informacoes.length === 1 ? 'informação' : 'informações'}
                      </span>
                    )}
                    {npc.ficha && (
                      <span className="small gold">
                        Ficha: FÍS {npc.ficha.fisico} · PER {npc.ficha.percepcao ?? 'd4'} · PV{' '}
                        {npc.ficha.pvMax}
                      </span>
                    )}
                  </div>
                </div>
                <div className="row" style={{ gap: 4 }}>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Editar ${npc.titulo}`}
                    aria-haspopup="dialog"
                    onClick={() => {
                      setEditando(npc);
                    }}
                  >
                    Editar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="btn-excluir"
                    icon={<Icon name="trash" size="sm" />}
                    aria-label={`Remover ${npc.titulo}`}
                    onClick={() => {
                      confirmar({
                        titulo: `Remover ${npc.titulo}?`,
                        mensagem: 'O NPC sai do escudo. Os tokens dele no mapa continuam.',
                        rotulo: 'Remover',
                        aoConfirmar: () => aoMudar(npcs.filter((n) => n.id !== npc.id)),
                      });
                    }}
                  />
                </div>
              </div>
              {npc.texto && (
                <p className="small muted" style={{ marginTop: 4 }}>
                  {npc.texto}
                </p>
              )}
              {npc.ficha && <RoladorDeAmeaca nome={npc.titulo} ficha={npc.ficha} />}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={editando !== null}
        title={editando && editando !== 'novo' ? `Editar ${editando.titulo}` : 'Nova ameaça ou NPC'}
        onClose={() => {
          setEditando(null);
        }}
      >
        {editando !== null && (
          <FormularioDoNpc
            key={editando === 'novo' ? 'novo' : editando.id}
            campanhaId={campanhaId}
            inicial={editando === 'novo' ? null : editando}
            aoSalvar={salvar}
            fichaAoCriar
            aoConcluir={() => {
              setEditando(null);
            }}
          />
        )}
      </Modal>
    </div>
  );
}
