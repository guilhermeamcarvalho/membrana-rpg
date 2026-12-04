// Recapitular e Compartilhar na mesa (RF-34, livro v1.2 p. 25). O jogador pede; o servidor rola.
//   - Jogador: Recapitular (o mestre julga se é coerente antes do teste) e Compartilhar (escolhe o
//     aliado, que rola a melhor entre Pesquisa e Intuição sem gastar ação).
//   - Mestre: as recapitulações esperando, o que já deu certo na cena (entregar a pista nova) e o
//     "Nova cena", que reabre as duas ações.
// Depois que alguém acerta, a ação fica desligada para todos até a próxima cena.
import { useEffect, useRef, useState } from 'react';
import {
  ACOES_DA_CENA,
  type AcaoDaCena,
  type ComandoDaMesa,
  type EstadoDaCena,
  type PersonagemNaMesa,
  type RespostaDoComando,
} from '@membrana/shared';
import { Button, Field, Icon, Modal, Select, Textarea, useToast } from '../../ui/index.ts';

const NOME = { recapitular: 'Recapitular', compartilhar: 'Compartilhar' } as const;

const ACERTOU = {
  recapitular: 'recapitulou e ganha uma pista nova',
  compartilhar: 'deduziu uma pista nova',
} as const satisfies Record<AcaoDaCena, string>;

interface Props {
  cena: EstadoDaCena | null | undefined;
  personagens: readonly PersonagemNaMesa[];
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}

const nomeDe = (personagens: readonly PersonagemNaMesa[], id: string) =>
  personagens.find((p) => p.id === id)?.nome ?? 'Um personagem';

/** Manda o comando e mostra a recusa num aviso. Devolve se deu certo. */
function useComando(enviar: Props['enviar']) {
  const avisos = useToast();
  const [enviando, setEnviando] = useState(false);
  async function mandar(comando: ComandoDaMesa, erro: string): Promise<boolean> {
    setEnviando(true);
    const r = await enviar(comando);
    setEnviando(false);
    if (!r.ok) avisos.show({ type: 'err', title: erro, text: r.motivo });
    return r.ok;
  }
  return { enviando, mandar };
}

/* ---------- Jogador ---------- */

export function AcoesDaCenaDoJogador({
  cena,
  personagens,
  meuPersonagemId,
  enviar,
}: Props & { meuPersonagemId: string }) {
  const [aberta, setAberta] = useState<AcaoDaCena | null>(null);
  const [texto, setTexto] = useState('');
  const [aliadoId, setAliadoId] = useState('');
  const { enviando, mandar } = useComando(enviar);
  const aliados = personagens.filter((p) => p.id !== meuPersonagemId);
  const esperando = cena?.pedidos.some((p) => p.personagemId === meuPersonagemId) ?? false;

  function situacao(acao: AcaoDaCena): string | null {
    if (cena?.acertos[acao]) return 'Já deu certo nesta cena.';
    if (acao === 'recapitular' && esperando) return 'Esperando o mestre.';
    if (acao === 'compartilhar' && aliados.length === 0) return 'Ninguém mais no grupo.';
    return null;
  }

  function abrir(acao: AcaoDaCena) {
    setTexto('');
    setAliadoId(aliados[0]?.id ?? '');
    setAberta(acao);
  }

  async function confirmar() {
    if (!aberta) return;
    const ok =
      aberta === 'recapitular'
        ? await mandar(
            { type: 'scene.recap', personagemId: meuPersonagemId, texto },
            'Não deu para recapitular',
          )
        : await mandar(
            { type: 'scene.share', personagemId: meuPersonagemId, aliadoId, texto },
            'Não deu para compartilhar',
          );
    if (ok) setAberta(null);
  }

  return (
    <section className="col mesa-bloco acoes-da-cena" aria-label="Ações da cena" style={{ gap: 6 }}>
      <span className="lab">Ações da cena</span>
      <div className="g2" style={{ gap: 6 }}>
        {ACOES_DA_CENA.map((acao) => {
          const motivo = situacao(acao);
          return (
            <Button
              key={acao}
              size="sm"
              disabled={motivo !== null}
              title={motivo ?? undefined}
              onClick={() => {
                abrir(acao);
              }}
            >
              {NOME[acao]}
            </Button>
          );
        })}
      </div>
      {ACOES_DA_CENA.map((acao) => {
        const motivo = situacao(acao);
        return (
          motivo && (
            <span key={acao} className="small muted">
              {NOME[acao]}: {motivo}
            </span>
          )
        );
      })}

      <Modal
        open={aberta !== null}
        onClose={() => {
          setAberta(null);
        }}
        title={aberta ? NOME[aberta] : ''}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setAberta(null);
              }}
            >
              Cancelar
            </Button>
            <Button
              variant="primary"
              loading={enviando}
              disabled={!texto.trim() || (aberta === 'compartilhar' && !aliadoId)}
              onClick={() => void confirmar()}
            >
              {aberta === 'recapitular' ? 'Enviar ao mestre' : 'Compartilhar'}
            </Button>
          </>
        }
      >
        {aberta === 'recapitular' && (
          <div className="col" style={{ gap: 12 }}>
            <p className="small">
              Como o seu personagem, resuma tudo o que o grupo já sabe. Se o mestre achar a
              recapitulação coerente, você faz um teste de <b>Intuição</b>; se passar, ganha uma
              pista nova.
            </p>
            <Field label="Recapitulação">
              <Textarea
                value={texto}
                maxLength={2000}
                onChange={(e) => {
                  setTexto(e.target.value);
                }}
              />
            </Field>
          </div>
        )}
        {aberta === 'compartilhar' && (
          <div className="col" style={{ gap: 12 }}>
            <p className="small">
              Explique, como o seu personagem, uma pista desta cena a um aliado. Ele faz, sem gastar
              a ação dele, o melhor entre <b>Pesquisa</b> e <b>Intuição</b>; se passar, deduz uma
              pista nova.
            </p>
            <Field label="Aliado">
              <Select
                value={aliadoId}
                onChange={(e) => {
                  setAliadoId(e.target.value);
                }}
              >
                {aliados.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="O que você explica">
              <Textarea
                value={texto}
                maxLength={2000}
                onChange={(e) => {
                  setTexto(e.target.value);
                }}
              />
            </Field>
          </div>
        )}
      </Modal>
    </section>
  );
}

/* ---------- Mestre ---------- */

export function CenaDoMestre({ cena, personagens, enviar }: Props) {
  const avisos = useToast();
  const { enviando, mandar } = useComando(enviar);

  // Acerto novo: avisa o mestre para entregar a pista (pista, informação ou nota).
  const vistos = useRef<Record<AcaoDaCena, string | null> | null>(null);
  useEffect(() => {
    const agora = {
      recapitular: cena?.acertos.recapitular?.em ?? null,
      compartilhar: cena?.acertos.compartilhar?.em ?? null,
    };
    const antes = vistos.current;
    vistos.current = agora;
    if (!antes) return;
    for (const acao of ACOES_DA_CENA) {
      const acerto = cena?.acertos[acao];
      if (acerto && agora[acao] !== antes[acao]) {
        avisos.show({
          type: 'ok',
          title: `${NOME[acao]} deu certo`,
          text: `${nomeDe(personagens, acerto.personagemId)} ${ACERTOU[acao]}. Entregue a pista.`,
        });
      }
    }
  }, [cena, personagens, avisos]);

  const pedidos = cena?.pedidos ?? [];
  return (
    <section className="col mesa-bloco acoes-da-cena" aria-label="Ações da cena" style={{ gap: 8 }}>
      <div className="row between">
        <span className="lab">Ações da cena</span>
        <Button
          size="sm"
          variant="ghost"
          icon={<Icon name="refresh" size="sm" />}
          disabled={enviando}
          title="Recapitular e Compartilhar voltam a valer"
          onClick={() => void mandar({ type: 'scene.reset' }, 'Não deu para começar outra cena')}
        >
          Nova cena
        </Button>
      </div>

      {ACOES_DA_CENA.map((acao) => {
        const acerto = cena?.acertos[acao];
        return (
          <span key={acao} className="small">
            <b>{NOME[acao]}:</b>{' '}
            {acerto ? (
              <span className="gold">
                {nomeDe(personagens, acerto.personagemId)} {ACERTOU[acao]}. Entregue a pista.
              </span>
            ) : (
              <span className="muted">ainda não deu certo nesta cena.</span>
            )}
          </span>
        );
      })}

      {pedidos.map((pedido) => (
        <div key={pedido.id} className="card col acoes-da-cena-pedido" style={{ gap: 6 }}>
          <span className="small">
            <b>{nomeDe(personagens, pedido.personagemId)}</b> recapitula:
          </span>
          <p className="small doc acoes-da-cena-fala">{pedido.texto}</p>
          <div className="row" style={{ gap: 6 }}>
            <Button
              size="sm"
              variant="primary"
              icon={<Icon name="dice" size="sm" />}
              disabled={enviando}
              onClick={() =>
                void mandar(
                  { type: 'scene.judgeRecap', pedidoId: pedido.id, coerente: true },
                  'Não deu para julgar',
                )
              }
            >
              Coerente: rolar Intuição
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={enviando}
              onClick={() =>
                void mandar(
                  { type: 'scene.judgeRecap', pedidoId: pedido.id, coerente: false },
                  'Não deu para julgar',
                )
              }
            >
              Incoerente
            </Button>
          </div>
        </div>
      ))}
    </section>
  );
}
