// As condições vivas no card do combate (issue 237): a etiqueta diz quanto falta e explica a condição;
// o mestre aplica e tira pelo "Condições…" do ⋯, escolhendo a duração de cada uma; no modo
// assistido, o dano de Sangrando e Em chamas do fim da rodada espera o "Aplicar" do mestre.
import { useState } from 'react';
import {
  CONDICOES_OP2,
  nomeDaCondicao,
  rodadasRestantes,
  type ComandoDaMesa,
  type DanoDeFimDeRodada,
  type DuracaoDaCondicao,
  type DuracoesDasCondicoes,
  type ParticipanteDoCombate,
} from '@membrana/shared';
import { Button, Checkbox, Modal, Select } from '../../ui/index.ts';

/** Perturbado vem dos PD (as regras põem e tiram): não aparece para marcar à mão. */
const EDITAVEIS = CONDICOES_OP2.filter((c) => c.id !== 'perturbado');

/** O sufixo curto da etiqueta: "2 rod.", "1º ataque", "próx. vez". */
function prazoCurto(d: DuracaoDaCondicao | undefined, rodada: number): string | null {
  if (!d) return null;
  if (d.tipo === 'rodadas') return `${String(rodadasRestantes(d, rodada) ?? 0)} rod.`;
  if (d.tipo === 'proximo-ataque') return '1º ataque';
  if (d.tipo === 'proxima-acao') return 'próx. vez';
  return null;
}

/** A frase da dica: quanto falta. */
function prazoLongo(d: DuracaoDaCondicao | undefined, rodada: number): string {
  if (!d || d.tipo === 'manual') return 'Fica até o mestre tirar.';
  if (d.tipo === 'proxima-acao') return 'Leva a próxima ação importante e sai.';
  if (d.tipo === 'proximo-ataque')
    return 'Sai depois do primeiro ataque sofrido, ou no fim da rodada.';
  const n = rodadasRestantes(d, rodada) ?? 0;
  return n === 1 ? 'Falta 1 rodada (esta).' : `Faltam ${String(n)} rodadas, contando esta.`;
}

/** Uma etiqueta de condição no card: o nome, o prazo e a explicação na dica. */
export function EtiquetaDaCondicao({
  id,
  duracao,
  rodada,
}: {
  id: string;
  duracao: DuracaoDaCondicao | undefined;
  rodada: number;
}) {
  const c = CONDICOES_OP2.find((x) => x.id === id);
  const prazo = prazoCurto(duracao, rodada);
  const dica = c ? `${c.resumo} Como sai: ${c.comoSai} ${prazoLongo(duracao, rodada)}` : undefined;
  return (
    <span className="combate-tag" title={dica}>
      {nomeDaCondicao(id)}
      {prazo ? ` · ${prazo}` : ''}
    </span>
  );
}

/** "Como o livro" de cada condição, para o seletor de duração. */
function textoDoPadrao(id: string): string {
  if (id === 'exposto') return 'Como o livro (fim da próxima rodada)';
  if (id === 'surpreendido') return 'Como o livro (1º ataque ou fim da rodada)';
  if (id === 'paralisado') return 'Como o livro (perde a próxima ação)';
  return 'Até o mestre tirar';
}

/**
 * A escolha de duração no seletor: `atual` (a que já tem), `padrao` (a do livro, condição nova),
 * `manual` (até o mestre tirar) ou um número de rodadas, contando a atual.
 */
type Escolha = 'atual' | 'padrao' | 'manual' | '1' | '2' | '3';

const NUMEROS: readonly Escolha[] = ['1', '2', '3'];

/** A janela "Condições de Fulano": marcar, desmarcar e escolher a duração. */
export function ModalCondicoes({
  participante,
  rodada,
  aoSalvar,
  aoFechar,
}: {
  participante: ParticipanteDoCombate;
  rodada: number;
  aoSalvar: (comando: ComandoDaMesa) => void;
  aoFechar: () => void;
}) {
  const tinha = new Set(participante.condicoes);
  const [escolhas, setEscolhas] = useState<Readonly<Record<string, Escolha>>>(() =>
    Object.fromEntries(participante.condicoes.map((id): [string, Escolha] => [id, 'atual'])),
  );

  function salvar() {
    const marcadas = EDITAVEIS.filter((c) => escolhas[c.id] !== undefined).map((c) => c.id);
    // O que não dá para marcar aqui (Perturbado, condição da mesa) fica como está.
    const fora = participante.condicoes.filter((id) => !EDITAVEIS.some((c) => c.id === id));
    const duracoes: DuracoesDasCondicoes = {};
    for (const id of marcadas) {
      const e = escolhas[id];
      if (e === 'manual') duracoes[id] = { tipo: 'manual' };
      else if (e && NUMEROS.includes(e)) {
        duracoes[id] = { tipo: 'rodadas', ateRodada: rodada + Number(e) - 1 };
      }
    }
    aoSalvar({
      type: 'combat.updateParticipant',
      id: participante.id,
      condicoes: [...marcadas, ...fora],
      ...(Object.keys(duracoes).length > 0 && { duracoes }),
    });
    aoFechar();
  }

  return (
    <Modal
      open
      onClose={aoFechar}
      title={`Condições de ${participante.nome}`}
      footer={
        <>
          <Button variant="ghost" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={salvar}>
            Salvar
          </Button>
        </>
      }
    >
      <div className="col condicoes-lista">
        {EDITAVEIS.map((c) => {
          const escolha = escolhas[c.id];
          return (
            <div key={c.id} className="condicoes-item">
              <Checkbox
                label={
                  <span className="col">
                    <b>{c.nome}</b>
                    <span className="small muted">{c.resumo}</span>
                  </span>
                }
                checked={escolha !== undefined}
                onChange={(e) => {
                  const marcada = e.target.checked;
                  setEscolhas((agora) =>
                    marcada
                      ? { ...agora, [c.id]: tinha.has(c.id) ? 'atual' : 'padrao' }
                      : Object.fromEntries(Object.entries(agora).filter(([id]) => id !== c.id)),
                  );
                }}
              />
              {escolha !== undefined && (
                <Select
                  className="xs"
                  aria-label={`Duração de ${c.nome}`}
                  value={escolha}
                  onChange={(e) => {
                    const valor = e.target.value as Escolha;
                    setEscolhas((agora) => ({ ...agora, [c.id]: valor }));
                  }}
                >
                  {tinha.has(c.id) ? (
                    <option value="atual">Como está</option>
                  ) : (
                    <option value="padrao">{textoDoPadrao(c.id)}</option>
                  )}
                  <option value="manual">Até o mestre tirar</option>
                  <option value="1">Até o fim desta rodada</option>
                  <option value="2">2 rodadas</option>
                  <option value="3">3 rodadas</option>
                </Select>
              )}
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

const NOME_DO_DANO: Record<DanoDeFimDeRodada['condicao'], string> = {
  sangrando: 'Sangrando',
  'em-chamas': 'Em chamas',
};

/** Modo assistido: o dano de fim de rodada esperando o mestre. */
export function DanoDeFimDeRodadaPendente({
  fila,
  enviar,
}: {
  fila: readonly DanoDeFimDeRodada[];
  enviar: (comando: ComandoDaMesa) => void;
}) {
  const primeiro = fila[0];
  if (!primeiro) return null;
  const titulo = `Fim da rodada ${String(primeiro.rodada)}`;
  return (
    <section className="combate-dano-continuo" aria-label={titulo}>
      <span className="lab">{titulo}</span>
      {fila.map((d) => (
        <div key={d.id} className="row between combate-dano-linha">
          <span className="small">
            {d.nome} · {NOME_DO_DANO[d.condicao]} · −{d.valor} PV
          </span>
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Aplicar ${NOME_DO_DANO[d.condicao]} em ${d.nome}`}
            onClick={() => {
              enviar({ type: 'combat.ongoingApply', id: d.id });
            }}
          >
            Aplicar
          </Button>
        </div>
      ))}
      <Button
        size="sm"
        variant="ghost"
        onClick={() => {
          enviar({ type: 'combat.ongoingDismiss' });
        }}
      >
        Dispensar
      </Button>
    </section>
  );
}
