// Modal rápido para o mestre iniciar o combate: escolhe quem entra e o modo de automação.
// Inclui apenas personagens de jogadores com ficha e ameaças/NPCs do mestre que tenham ficha montada
// no Escudo. A iniciativa não sai daqui: cada um rola a sua, Físico + Percepção da própria ficha
// (Ordem 2 v1.2, p. 27), online ou com os dados físicos, e o combate começa quando todos rolarem.
import { useEffect, useRef, useState } from 'react';
import {
  dadoEfetivo,
  MODOS_DE_AUTOMACAO,
  type BlocoDoEscudo,
  type ComandoDaMesa,
  type Dado,
  type Membro,
  type ModoDeAutomacao,
  type ParticipanteDoCombate,
  type Personagem,
  type PersonagemNaMesa,
  type RespostaDoComando,
  type TokenNaMesa,
} from '@membrana/shared';
import { pedir } from '../../auth/api.ts';
import { Button, Checkbox, Field, Icon, Modal, Select, cx } from '../../ui/index.ts';
import { NOMES_DOS_MODOS } from '../Ataque.tsx';

const AJUDA_DO_MODO: Record<ModoDeAutomacao, string> = {
  manual: 'Só iniciativa e turnos: rolagens, reações e dano ficam à mão.',
  assistido: 'O app rola o ataque e a reação e calcula o dano; você aplica em 1 clique.',
  automatico: 'O dano calculado entra direto depois da reação (dá para desfazer).',
};
import { temFicha } from '../ameacas.ts';

type SemIniciativa = Omit<ParticipanteDoCombate, 'iniciativa'>;

interface LinhaInicial extends SemIniciativa {
  incluido: boolean;
  /** Só para mostrar: o servidor lê da ficha de novo ao preparar a iniciativa. */
  dadoA: Dado;
  dadoB: Dado;
}

function montarLinhasIniciais(
  tokens: readonly TokenNaMesa[],
  _membros: readonly Membro[],
  _personagens: readonly PersonagemNaMesa[],
  ameacas: readonly BlocoDoEscudo[],
  meuId: string,
): LinhaInicial[] {
  const linhas: LinhaInicial[] = [];
  const personagensJaIncluidos = new Set<string>();

  // 1. Personagens com ficha que estão na cena (jogadores ou personagens do mestre)
  for (const t of tokens) {
    if (!t.personagemId) continue;
    personagensJaIncluidos.add(t.personagemId);
    const ehDoMestre = t.donoId === meuId || t.donoId === null;
    linhas.push({
      id: `tok:${t.id}`,
      tipo: ehDoMestre ? 'npc' : 'jogador',
      nome: t.nome,
      tokenId: t.id,
      donoId: t.donoId,
      personagemId: t.personagemId,
      oculto: t.oculto,
      incapacitado: false,
      condicoes: [],
      incluido: true,
      dadoA: 'd6',
      dadoB: 'd6',
    });
  }

  // 2. Ameaças/NPCs do mestre com ficha montada no Escudo que estão na cena (token no mapa atual)
  for (const a of ameacas.filter(temFicha)) {
    const tokenCorrespondente = tokens.find(
      (t) => !t.personagemId && t.nome.trim().toLowerCase() === a.titulo.trim().toLowerCase(),
    );
    if (!tokenCorrespondente) continue;
    linhas.push({
      id: `esc:${a.id}`,
      tipo: 'npc',
      nome: a.titulo,
      tokenId: tokenCorrespondente.id,
      donoId: null,
      personagemId: null,
      oculto: tokenCorrespondente.oculto,
      incapacitado: false,
      condicoes: [],
      // PV cheio no começo da luta: daqui em diante, a fonte é o combate (issue 234). NPCs não
      // têm PD (Cap. 8): quando um efeito pede PD, rolam Disciplina.
      ameacaId: a.id,
      pv: a.ficha.pvMax,
      pvMax: a.ficha.pvMax,
      ...(a.ficha.rd !== undefined && { protecao: a.ficha.rd }),
      // Os dados da ficha: o servidor rola os ataques e as reações dela (issue 235).
      ficha: a.ficha,
      incluido: true,
      dadoA: a.ficha.fisico,
      dadoB: a.ficha.percepcao ?? 'd4',
    });
  }

  return linhas;
}

export function ModalCombate({
  open,
  onClose,
  tokens,
  membros,
  personagens,
  ameacas = [],
  meuId = '',
  enviar,
  aoFalhar,
}: {
  open: boolean;
  onClose: () => void;
  tokens: readonly TokenNaMesa[];
  membros: readonly Membro[];
  personagens: readonly PersonagemNaMesa[];
  /** As ameaças e NPCs do Escudo (useAmeacasDoEscudo): entram as que têm ficha e token no mapa. */
  ameacas?: readonly BlocoDoEscudo[];
  meuId?: string;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  aoFalhar: (motivo: string) => void;
}) {
  const [linhas, setLinhas] = useState<LinhaInicial[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [modo, setModo] = useState<ModoDeAutomacao>('assistido');
  const dadosRef = useRef({ tokens, membros, personagens, ameacas, meuId });
  useEffect(() => {
    dadosRef.current = { tokens, membros, personagens, ameacas, meuId };
  }, [tokens, membros, personagens, ameacas, meuId]);

  useEffect(() => {
    if (!open) return;
    const { tokens: t, membros: m, personagens: p, ameacas: a, meuId: mId } = dadosRef.current;
    const iniciais = montarLinhasIniciais(t, m, p, a, mId);
    setLinhas(iniciais);

    const idsPersonagens = [
      ...new Set(iniciais.map((l) => l.personagemId).filter((id): id is string => id !== null)),
    ];
    if (idsPersonagens.length === 0) return;

    let ativo = true;
    const controller = new AbortController();
    void Promise.allSettled(
      idsPersonagens.map((id) =>
        pedir<{ personagem: Personagem }>(`/api/personagens/${encodeURIComponent(id)}`, {
          signal: controller.signal,
        }).then((r) => r.personagem),
      ),
    ).then((resultados) => {
      if (!ativo) return;
      const porId = new Map<string, Personagem>();
      for (const res of resultados) {
        if (res.status === 'fulfilled') porId.set(res.value.id, res.value);
      }
      if (porId.size === 0) return;
      setLinhas((prev) =>
        prev.map((l) => {
          const pers = l.personagemId ? porId.get(l.personagemId) : undefined;
          if (!pers) return l;
          return {
            ...l,
            dadoA: dadoEfetivo(pers.ficha, 'fisico'),
            dadoB: dadoEfetivo(pers.ficha, 'percepcao'),
          };
        }),
      );
    });

    return () => {
      ativo = false;
      controller.abort();
    };
  }, [open]);

  async function confirmar() {
    const selecionados: SemIniciativa[] = linhas
      .filter((l) => l.incluido)
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      .map(({ incluido, dadoA, dadoB, ...p }) => p);
    if (selecionados.length === 0) return;
    setEnviando(true);
    const r = await enviar({ type: 'combat.prepare', participantes: selecionados, modo });
    setEnviando(false);
    if (!r.ok) {
      aoFalhar(r.motivo);
      return;
    }
    onClose();
  }

  const selecionadosCount = linhas.filter((l) => l.incluido).length;

  return (
    <Modal open={open} onClose={onClose} title="Iniciar combate">
      <div className="col" style={{ gap: 14 }}>
        <p className="small muted">
          Entram apenas personagens e ameaças com ficha montada. Cada um rola a própria iniciativa (
          <b>Físico + Percepção</b>), online ou com os dados físicos; o combate começa quando todos
          rolarem.
        </p>

        <Field label="Automação do combate" help={AJUDA_DO_MODO[modo]}>
          <Select
            value={modo}
            onChange={(e) => {
              setModo(e.target.value as ModoDeAutomacao);
            }}
          >
            {MODOS_DE_AUTOMACAO.map((m) => (
              <option key={m} value={m}>
                {NOMES_DOS_MODOS[m]}
              </option>
            ))}
          </Select>
        </Field>

        <div className="col" style={{ gap: 6, maxHeight: 300, overflowY: 'auto' }}>
          {linhas.length === 0 ? (
            <p className="small muted">
              Nenhum personagem ou ameaça com ficha está na cena (mapa atual). Coloque os tokens no
              mapa e monte as fichas das ameaças no Escudo do mestre.
            </p>
          ) : (
            <div className="row between" style={{ padding: '0 8px' }}>
              <span className="lab">Participante e dados</span>
            </div>
          )}
          {linhas.map((l) => (
            <div
              key={l.id}
              className={cx('row between combate-modal-linha', !l.incluido && 'inativo')}
            >
              <div className="col" style={{ gap: 2, minWidth: 0 }}>
                <Checkbox
                  label={`${l.nome}${l.tipo === 'npc' ? ' (Escudo)' : ''}`}
                  checked={l.incluido}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setLinhas((prev) =>
                      prev.map((item) =>
                        item.id === l.id ? { ...item, incluido: checked } : item,
                      ),
                    );
                  }}
                />
                <span className="small muted" style={{ paddingLeft: 24 }}>
                  Físico {l.dadoA} + Percepção {l.dadoB}
                </span>
              </div>

              <div className="row" style={{ gap: 6 }}>
                {l.tipo === 'npc' && (
                  <button
                    type="button"
                    className="btn ghost sm"
                    aria-label={l.oculto ? 'Mostrar aos jogadores' : 'Ocultar dos jogadores'}
                    aria-pressed={l.oculto}
                    title={l.oculto ? 'Oculto dos jogadores' : 'Visível para todos'}
                    onClick={() => {
                      setLinhas((prev) =>
                        prev.map((item) =>
                          item.id === l.id ? { ...item, oculto: !item.oculto } : item,
                        ),
                      );
                    }}
                  >
                    <Icon name={l.oculto ? 'eyeoff' : 'eye'} size="sm" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="row end" style={{ gap: 8 }}>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            loading={enviando}
            disabled={selecionadosCount === 0}
            onClick={() => void confirmar()}
          >
            {`Pedir iniciativa (${String(selecionadosCount)})`}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
