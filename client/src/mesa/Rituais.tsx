// Conjurar pela mesa (issue 236, Cap. 6 "Conjurar"): os rituais que o personagem conhece, com o custo
// em PD (+1 sem o kit de componentes) e a forma ampliada quando o NEX alcança. Conjurar manda
// `ritual.cast`: o servidor confere de novo, cobra o PD e, no combate, gasta a ação importante.
import { useState } from 'react';
import {
  ErroDeRegra,
  formaAmpliada,
  prepararConjuracao,
  ritualPorId,
  type ComandoDaMesa,
  type FichaOp2,
  type RespostaDoComando,
  type RitualOp2,
} from '@membrana/shared';
import { Button, Modal, useToast } from '../ui/index.ts';

type Conferida = { custo: number; recusa: null } | { custo: null; recusa: string };

/** O custo de conjurar agora, ou o motivo de não dar (sem PD, sem NEX). */
function conferir(ficha: FichaOp2, ritualId: string, ampliado: boolean): Conferida {
  try {
    return { custo: prepararConjuracao(ficha, ritualId, { ampliado }).custo, recusa: null };
  } catch (erro) {
    if (erro instanceof ErroDeRegra) return { custo: null, recusa: erro.message };
    throw erro;
  }
}

export function JanelaDeRituais({
  open,
  onClose,
  ficha,
  personagemId,
  enviar,
}: {
  open: boolean;
  onClose: () => void;
  ficha: FichaOp2;
  personagemId: string;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}) {
  const avisos = useToast();
  const [enviando, setEnviando] = useState<string | null>(null);
  const rituais = ficha.rituais.flatMap((id) => {
    const r = ritualPorId(id);
    return r ? [r] : [];
  });

  async function conjurar(ritual: RitualOp2, ampliado: boolean) {
    setEnviando(ritual.id);
    const r = await enviar({
      type: 'ritual.cast',
      ritualId: ritual.id,
      personagemId,
      ...(ampliado && { ampliado: true }),
    });
    setEnviando(null);
    if (!r.ok) {
      avisos.show({ type: 'err', title: 'Ritual recusado', text: r.motivo });
      return;
    }
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title="Rituais">
      {rituais.length === 0 ? (
        <p className="small muted">{ficha.nome} não conhece rituais. Eles entram pela ficha.</p>
      ) : (
        <div className="col" style={{ gap: 10 }}>
          {rituais.map((ritual) => {
            const normal = conferir(ficha, ritual.id, false);
            const forma = formaAmpliada(ritual);
            const ampliada = ficha.nex >= forma.nex ? conferir(ficha, ritual.id, true) : null;
            return (
              <div key={ritual.id} className="col hud-ritual" style={{ gap: 4 }}>
                <div className="row between" style={{ gap: 8 }}>
                  <span className="small">
                    <b>{ritual.nome}</b>
                    <span className="muted">
                      {' '}
                      · {ritual.circulo}º círculo
                      {normal.custo !== null && ` · ${String(normal.custo)} PD`}
                    </span>
                  </span>
                  <div className="row" style={{ gap: 6 }}>
                    {ampliada && (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Conjurar ${ritual.nome} ampliado`}
                        title={ampliada.recusa ?? `${String(ampliada.custo)} PD`}
                        disabled={ampliada.recusa !== null || enviando !== null}
                        onClick={() => void conjurar(ritual, true)}
                      >
                        Ampliado
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="primary"
                      aria-label={`Conjurar ${ritual.nome}`}
                      loading={enviando === ritual.id}
                      disabled={normal.recusa !== null || enviando !== null}
                      onClick={() => void conjurar(ritual, false)}
                    >
                      Conjurar
                    </Button>
                  </div>
                </div>
                <span className="small muted">{ritual.efeito}</span>
                {normal.recusa && <span className="small red">{normal.recusa}</span>}
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
