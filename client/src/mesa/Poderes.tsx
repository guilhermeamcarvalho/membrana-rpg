// Usar um poder paranormal pela mesa (Cap. 6): os poderes que o personagem tem, com o custo (PD, PV,
// ação ou reação) e o efeito do livro. Usar manda `power.use`: o servidor confere, cobra e aplica
// o que for regra. Faísca e Descarga, no combate, pedem os alvos; Toque do tempo é escolhido como
// ataque, e Pele de cicatriz aparece na reação a um golpe.
import { useState } from 'react';
import {
  ErroDeRegra,
  PODERES_DO_ATAQUE,
  poderPorId,
  prepararPoder,
  textoDoCustoDoPoder,
  type ComandoDaMesa,
  type EstadoDoCombate,
  type FichaOp2,
  type PoderParanormalOp2,
  type RespostaDoComando,
} from '@membrana/shared';
import { Button, Checkbox, Modal, useToast } from '../ui/index.ts';

/** Onde vai o poder que não se usa por aqui. */
const NO_ATAQUE: Record<string, string> = {
  'toque-do-tempo': 'Escolha Toque do tempo entre os ataques.',
  'pele-de-cicatriz': 'Aparece na janela da reação quando você for atacado.',
};

/** Por que não dá para usar agora (sem PD, já usado na cena); nulo se dá. */
function recusaDe(ficha: FichaOp2, id: string): string | null {
  try {
    // A sessão fica com o servidor: aqui não se confere o "uma vez por sessão".
    prepararPoder(ficha, id, Number.NaN);
    return null;
  } catch (erro) {
    if (erro instanceof ErroDeRegra) return erro.message;
    throw erro;
  }
}

export function JanelaDePoderes({
  open,
  onClose,
  ficha,
  personagemId,
  combate = null,
  enviar,
}: {
  open: boolean;
  onClose: () => void;
  ficha: FichaOp2;
  personagemId: string;
  combate?: EstadoDoCombate | null;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}) {
  const avisos = useToast();
  const [enviando, setEnviando] = useState<string | null>(null);
  const [escolhendo, setEscolhendo] = useState<PoderParanormalOp2 | null>(null);
  const [alvos, setAlvos] = useState<string[]>([]);
  const poderes = ficha.poderes.flatMap((id) => {
    const p = poderPorId(id);
    return p ? [p] : [];
  });
  const ativo = combate?.ativo ? combate : null;

  async function usar(poder: PoderParanormalOp2, comAlvos: string[] = []) {
    setEnviando(poder.id);
    const r = await enviar({
      type: 'power.use',
      poderId: poder.id,
      personagemId,
      ...(comAlvos.length > 0 && { alvos: comAlvos }),
    });
    setEnviando(null);
    if (!r.ok) {
      avisos.show({ type: 'err', title: 'Poder recusado', text: r.motivo });
      return;
    }
    avisos.show({ type: 'ok', title: `${poder.nome} usado`, text: poder.efeito });
    onClose();
  }

  if (escolhendo && ativo) {
    const umSo = escolhendo.id === 'faisca';
    return (
      <Modal open={open} onClose={onClose} title={escolhendo.nome}>
        <div className="col" style={{ gap: 10 }}>
          <span className="small muted">{escolhendo.efeito}</span>
          <div className="col" style={{ gap: 4 }} role="group" aria-label="Alvos do poder">
            <span className="small">
              {umSo ? 'Um alvo:' : 'Quem está na área (aliados inclusive):'}
            </span>
            {ativo.participantes.map((p) => {
              const marcado = alvos.includes(p.id);
              return (
                <Checkbox
                  key={p.id}
                  label={p.nome}
                  checked={marcado}
                  disabled={!marcado && umSo && alvos.length >= 1}
                  onChange={(e) => {
                    setAlvos(e.target.checked ? [...alvos, p.id] : alvos.filter((a) => a !== p.id));
                  }}
                />
              );
            })}
          </div>
          <div className="row between">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setEscolhendo(null);
              }}
            >
              Voltar
            </Button>
            <div className="row" style={{ gap: 6 }}>
              {umSo && (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={enviando !== null}
                  onClick={() => void usar(escolhendo)}
                >
                  Num aparelho
                </Button>
              )}
              <Button
                size="sm"
                variant="primary"
                loading={enviando !== null}
                disabled={alvos.length === 0}
                onClick={() => void usar(escolhendo, alvos)}
              >
                Usar
              </Button>
            </div>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open={open} onClose={onClose} title="Poderes">
      {poderes.length === 0 ? (
        <p className="small muted">{ficha.nome} não tem poderes. Eles entram pela ficha.</p>
      ) : (
        <div className="col" style={{ gap: 10 }}>
          {poderes.map((poder) => {
            const noAtaque = PODERES_DO_ATAQUE.has(poder.id);
            const recusa = noAtaque ? null : recusaDe(ficha, poder.id);
            return (
              <div key={poder.id} className="col hud-ritual" style={{ gap: 4 }}>
                <div className="row between" style={{ gap: 8 }}>
                  <span className="small">
                    <b>{poder.nome}</b>
                    <span className="muted"> · {textoDoCustoDoPoder(ficha, poder)}</span>
                  </span>
                  {!noAtaque && (
                    <Button
                      size="sm"
                      variant="primary"
                      aria-label={`Usar ${poder.nome}`}
                      loading={enviando === poder.id}
                      disabled={recusa !== null || enviando !== null}
                      onClick={() => {
                        if (ativo && (poder.id === 'faisca' || poder.id === 'descarga')) {
                          setAlvos([]);
                          setEscolhendo(poder);
                        } else void usar(poder);
                      }}
                    >
                      Usar
                    </Button>
                  )}
                </div>
                <span className="small muted">{poder.efeito}</span>
                {noAtaque && <span className="small">{NO_ATAQUE[poder.id]}</span>}
                {recusa && <span className="small red">{recusa}</span>}
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
