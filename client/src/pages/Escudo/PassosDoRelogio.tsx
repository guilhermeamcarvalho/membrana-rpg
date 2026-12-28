// Os passos do relógio no Escudo (Cap. 7: "divida isso em 3 a 5 passos"; "o relógio anda: a ameaça
// faz algo novo, e isso deixa uma pista nova"): o editor, um passo por segmento, com texto e pista;
// a lista no card, com o passo de agora e o próximo; e o aviso que aparece quando o relógio chega
// num passo com pista, com os atalhos para mostrar ou entregar. Nada vai sozinho para os jogadores.
import { useId, useState } from 'react';
import type {
  PassoDoRelogio,
  PistaDoPasso,
  PistasDosPassos,
  RelogioDoEscudo,
  RespostaDoComando,
} from '@membrana/shared';
import { Button, Icon, Input, Select, Tag, useToast } from '../../ui/index.ts';
import type { GrupoDePistas } from './passos.ts';

/** O que o aviso do passo precisa da mesa: quem joga, quem tem cada pista e os comandos. */
export interface AtalhosDoPasso {
  personagens: readonly { id: string; nome: string }[];
  /** Quem está com cada pista (todas as do caso). */
  comAlguem: readonly { pistaId: string; personagemId: string }[];
  /** Há uma cena na mesa: a pista do caso pode ir para ela. */
  temCenaNaMesa: boolean;
  mostrar: (pistaId: string, onde: PistaDoPasso) => Promise<RespostaDoComando>;
  entregar: (
    pistaId: string,
    personagemId: string,
    onde: PistaDoPasso,
  ) => Promise<RespostaDoComando>;
}

const SEM_PISTA = '';

/** O editor dos passos, dentro do modal do relógio: um por segmento. */
export function EditorDosPassos({
  rascunho,
  segmentos,
  grupos,
  aviso,
  aoMudar,
}: {
  rascunho: readonly PassoDoRelogio[];
  segmentos: number;
  /** As pistas para escolher; nulo enquanto as cenas são lidas. */
  grupos: readonly GrupoDePistas[] | null;
  aviso?: string | undefined;
  aoMudar: (proximo: PassoDoRelogio[]) => void;
}) {
  const conhecidas = new Set((grupos ?? []).flatMap((g) => g.pistas.map((p) => p.pistaId)));

  function mudar(indice: number, passo: PassoDoRelogio) {
    aoMudar(rascunho.map((p, i) => (i === indice ? passo : p)));
  }

  return (
    <fieldset className="escudo-passos-editor col">
      <legend className="lab">Passos</legend>
      <p className="small muted">
        O que acontece quando cada segmento enche, e a pista que esse passo deixa. Ao chegar num
        passo com pista, o Escudo avisa; nada vai sozinho para os jogadores.
      </p>
      {aviso && (
        <p className="small" role="alert">
          {aviso}
        </p>
      )}
      {rascunho.slice(0, segmentos).map((passo, i) => {
        const numero = String(i + 1);
        const valor = passo.pista?.pistaId ?? SEM_PISTA;
        const perdida = passo.pista && grupos !== null && !conhecidas.has(passo.pista.pistaId);
        return (
          <div key={i} className="escudo-passo-editor">
            <span className="escudo-passo-numero" aria-hidden="true">
              {numero}
            </span>
            <Input
              aria-label={`Passo ${numero}: o que acontece`}
              placeholder="Ex.: As luzes do bairro piscam"
              maxLength={500}
              value={passo.texto}
              onChange={(e) => {
                mudar(i, { ...passo, texto: e.target.value });
              }}
            />
            <Select
              aria-label={`Pista do passo ${numero}`}
              value={valor}
              disabled={grupos === null && !passo.pista}
              onChange={(e) => {
                const pistaId = e.target.value;
                if (pistaId === SEM_PISTA) {
                  mudar(i, { texto: passo.texto });
                  return;
                }
                const titulo =
                  grupos?.flatMap((g) => g.pistas).find((p) => p.pistaId === pistaId)?.titulo ??
                  pistaId;
                mudar(i, { texto: passo.texto, pista: { pistaId, rotulo: titulo.slice(0, 300) } });
              }}
            >
              <option value={SEM_PISTA}>
                {grupos === null ? 'Lendo as pistas…' : 'Sem pista'}
              </option>
              {passo.pista && (grupos === null || perdida) && (
                <option value={passo.pista.pistaId}>
                  {passo.pista.rotulo}
                  {perdida ? ' (não existe mais)' : ''}
                </option>
              )}
              {(grupos ?? []).map((g) => (
                <optgroup key={g.titulo} label={g.titulo}>
                  {g.pistas.map((p) => (
                    <option key={p.pistaId} value={p.pistaId}>
                      {p.titulo}
                    </option>
                  ))}
                </optgroup>
              ))}
            </Select>
          </div>
        );
      })}
    </fieldset>
  );
}

const ESTADO_DA_PISTA = {
  achado: 'Entregue',
  pendente: 'Não entregue',
  sumiu: 'Não existe mais',
} as const;

/** O título da pista do passo: o que o servidor resolveu, ou o rótulo guardado. */
const tituloDaPista = (passo: PassoDoRelogio, pistas: PistasDosPassos) =>
  passo.pista ? (pistas[passo.pista.pistaId]?.texto ?? passo.pista.rotulo) : '';

/** Os passos no card: o de agora e o próximo, e a lista inteira, que abre embaixo. */
export function PassosNoCard({
  relogio,
  pistas,
  aoEntregarDepois,
}: {
  relogio: RelogioDoEscudo;
  pistas: PistasDosPassos;
  /** Abre o aviso de um passo que já passou, para entregar a pista que ficou para depois. */
  aoEntregarDepois?: ((indice: number) => void) | undefined;
}) {
  const [aberto, setAberto] = useState(false);
  const idLista = useId();
  const passos = (relogio.passos ?? []).slice(0, relogio.segmentos);
  if (!passos.some((p) => p.texto || p.pista)) return null;

  const agora = relogio.preenchidos > 0 ? passos[relogio.preenchidos - 1] : undefined;
  const proximo = passos[relogio.preenchidos];

  return (
    <div className="escudo-passos col">
      {agora?.texto && (
        <span className="small">
          <span className="muted">Agora:</span> {agora.texto}
        </span>
      )}
      {proximo && (proximo.texto || proximo.pista) && (
        <span className="small">
          <span className="muted">Próximo:</span> {proximo.texto}
          {proximo.pista && (
            <span className="muted">
              {proximo.texto ? ' · ' : ''}pista “{tituloDaPista(proximo, pistas)}”
            </span>
          )}
        </span>
      )}
      <div>
        <Button
          size="sm"
          variant="ghost"
          aria-expanded={aberto}
          aria-controls={aberto ? idLista : undefined}
          icon={<Icon name={aberto ? 'down' : 'next'} size="sm" />}
          onClick={() => {
            setAberto((a) => !a);
          }}
        >
          Passos ({passos.length})
        </Button>
      </div>
      {aberto && (
        <ol
          id={idLista}
          className="escudo-caminhos-lista"
          aria-label={`Passos de ${relogio.titulo}`}
        >
          {passos.map((passo, i) => {
            const passou = i < relogio.preenchidos;
            const resolvida = passo.pista ? pistas[passo.pista.pistaId] : undefined;
            const estado = resolvida?.estado ?? 'pendente';
            const ficouParaDepois = passou && passo.pista && estado === 'pendente';
            return (
              <li key={i} className={`escudo-caminho${passou ? ' achado' : ''}`}>
                <span className="escudo-caminho-marca" aria-hidden="true">
                  {passou ? <Icon name="check" size="sm" /> : String(i + 1)}
                </span>
                <span className="grow small">
                  <span className="sr-only">
                    Passo {i + 1}
                    {passou ? ', já aconteceu' : ''}:{' '}
                  </span>
                  {passo.texto || <span className="muted">Sem texto</span>}
                  {passo.pista && (
                    <>
                      {' · '}
                      {estado === 'sumiu' ? (
                        <>
                          <s>pista “{tituloDaPista(passo, pistas)}”</s>{' '}
                          <span className="muted">(não existe mais)</span>
                        </>
                      ) : (
                        <span className="muted">pista “{tituloDaPista(passo, pistas)}”</span>
                      )}
                    </>
                  )}
                </span>
                {passo.pista && passou && estado !== 'sumiu' && (
                  <Tag tone={estado === 'achado' ? 'green' : 'gold'}>{ESTADO_DA_PISTA[estado]}</Tag>
                )}
                {ficouParaDepois && aoEntregarDepois && (
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Entregar a pista do passo ${String(i + 1)}`}
                    onClick={() => {
                      aoEntregarDepois(i);
                    }}
                  >
                    Entregar…
                  </Button>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

/**
 * O aviso de quando o relógio chega num passo com pista: Mostrar no mapa, Entregar a… e Depois.
 * Com a pista numa cena fechada, os atalhos ficam desligados, com o motivo.
 */
export function AvisoDoPasso({
  relogio,
  indice,
  pista,
  atalhos,
  aoFechar,
}: {
  relogio: RelogioDoEscudo;
  indice: number;
  pista: PistaDoPasso | undefined;
  atalhos: AtalhosDoPasso;
  aoFechar: () => void;
}) {
  const avisos = useToast();
  const [escolhendo, setEscolhendo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const passo = relogio.passos?.[indice];
  if (!passo?.pista) return null;
  const { pistaId, rotulo } = passo.pista;
  const titulo = pista?.texto ?? rotulo;

  const comQuem = atalhos.comAlguem.filter((c) => c.pistaId === pistaId).map((c) => c.personagemId);
  const nomes = atalhos.personagens.filter((p) => comQuem.includes(p.id)).map((p) => p.nome);
  const semAPista = atalhos.personagens.filter((p) => !comQuem.includes(p.id));

  const sumiu = !pista || pista.estado === 'sumiu';
  const fechada = !sumiu && !pista.aberta;
  const doCasoSemMesa = !sumiu && pista.mapaId === null && !atalhos.temCenaNaMesa;
  const motivo = sumiu
    ? 'Esta pista não existe mais.'
    : fechada
      ? `Esta pista está na cena ${pista.cena ?? ''}, que não está aberta na mesa.`
      : null;

  async function usar(acao: () => Promise<RespostaDoComando>, erro: string) {
    setEnviando(true);
    try {
      const r = await acao();
      if (!r.ok) avisos.show({ type: 'err', title: erro, text: r.motivo });
      return r.ok;
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div
      className="escudo-aviso-do-passo col"
      role="region"
      aria-label={`Passo ${String(indice + 1)} de ${relogio.titulo}`}
    >
      <b className="small">
        Passo {indice + 1}
        {passo.texto ? `: ${passo.texto}` : ''}
      </b>
      <span className="small">
        Pista “{titulo}”{pista?.origem && <span className="muted"> · {pista.origem}</span>}
      </span>
      {nomes.length > 0 && <span className="small muted">Está com {nomes.join(', ')}.</span>}
      {motivo && <span className="small muted">{motivo}</span>}
      <div className="row wrapx" style={{ gap: 6 }}>
        <Button
          size="sm"
          icon={<Icon name="eye" size="sm" />}
          disabled={Boolean(motivo) || doCasoSemMesa || enviando}
          title={doCasoSemMesa ? 'Não há cena aberta na mesa.' : undefined}
          onClick={() => {
            if (pista) void usar(() => atalhos.mostrar(pistaId, pista), 'Não deu para mostrar');
          }}
        >
          Mostrar no mapa
        </Button>
        <Button
          size="sm"
          icon={<Icon name="clue" size="sm" />}
          aria-expanded={escolhendo}
          disabled={Boolean(motivo) || semAPista.length === 0 || enviando}
          title={semAPista.length === 0 && !motivo ? 'Todos já estão com esta pista.' : undefined}
          onClick={() => {
            setEscolhendo((e) => !e);
          }}
        >
          Entregar a…
        </Button>
        <Button size="sm" variant="ghost" onClick={aoFechar}>
          {comQuem.length > 0 ? 'Fechar' : 'Depois'}
        </Button>
      </div>
      {escolhendo && !motivo && pista && (
        <div className="col" style={{ gap: 4 }}>
          <span className="lab">Entregar a</span>
          <div className="prontos-categorias pistas-chips">
            {semAPista.map((p) => (
              <button
                key={p.id}
                type="button"
                className="chip"
                disabled={enviando}
                aria-label={`Entregar a pista ${titulo} a ${p.nome}`}
                onClick={() => {
                  void usar(
                    () => atalhos.entregar(pistaId, p.id, pista),
                    'Não deu para entregar',
                  ).then((ok) => {
                    if (ok) setEscolhendo(false);
                  });
                }}
              >
                {p.nome}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
