// Os caminhos até um segredo, no card "Segredos e relógios" (Cap. 7, "A regra das três pistas"):
// a linha "N de 3 caminhos · M achados", que abre a lista, e a janela "Ligar caminho", que escolhe a
// informação exata de um ponto ou de um NPC, ou uma pista. Os caminhos ficam no próprio segredo,
// nas notas do Escudo; se cada um foi achado, quem diz é o servidor.
import { useId, useState } from 'react';
import type {
  CaminhoDoSegredo,
  CaminhoResolvido,
  RelogioDoEscudo,
  SegredoDoEscudo,
} from '@membrana/shared';
import { mesmoCaminho, passoDaPista } from '@membrana/shared';
import { Button, Field, Icon, Input, Modal, Tag } from '../../ui/index.ts';
import {
  caminhosParaMostrar,
  filtrarGrupos,
  resumoDosCaminhos,
  rotuloPericia,
  type GrupoDeCaminhos,
} from './caminhos.ts';

/** O máximo de caminhos de um segredo (o esquema das notas recusa mais). */
export const MAXIMO_DE_CAMINHOS = 12;

/** As opções da janela, e um aviso quando parte delas não veio (as cenas não abriram). */
export interface OpcoesDeCaminho {
  grupos: GrupoDeCaminhos[];
  aviso?: string;
}

const ESTADO = {
  achado: 'Achado',
  pendente: 'Ainda não achado',
  sumiu: 'Não existe mais',
} as const;

export function CaminhosDoSegredo({
  segredo,
  resolvidos,
  aoMudar,
  carregarOpcoes,
  relogios = [],
}: {
  segredo: SegredoDoEscudo;
  /** Os relógios do Escudo: o caminho de pista que um passo deixa diz de qual passo vem. */
  relogios?: readonly RelogioDoEscudo[];
  resolvidos?: readonly CaminhoResolvido[] | undefined;
  aoMudar: (caminhos: CaminhoDoSegredo[]) => void;
  carregarOpcoes: () => Promise<OpcoesDeCaminho>;
}) {
  const [aberto, setAberto] = useState(false);
  const [opcoes, setOpcoes] = useState<OpcoesDeCaminho | 'carregando' | null>(null);
  const [busca, setBusca] = useState('');
  const idLista = useId();
  const caminhos = segredo.caminhos ?? [];
  const lista = caminhosParaMostrar(caminhos, resolvidos);
  const { validos, achados, faltam } = resumoDosCaminhos(lista);
  const cheio = caminhos.length >= MAXIMO_DE_CAMINHOS;

  async function abrirJanela() {
    setBusca('');
    setOpcoes('carregando');
    setOpcoes(await carregarOpcoes());
  }

  function alternar(caminho: CaminhoDoSegredo) {
    const ligado = caminhos.some((c) => mesmoCaminho(c, caminho));
    if (ligado) aoMudar(caminhos.filter((c) => !mesmoCaminho(c, caminho)));
    else if (!cheio) aoMudar([...caminhos, caminho]);
  }

  return (
    <div className="escudo-caminhos">
      <div className="row wrapx" style={{ gap: 6 }}>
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
          {validos} de 3 caminhos · {achados} {achados === 1 ? 'achado' : 'achados'}
        </Button>
        {faltam > 0 && (
          <Tag tone="gold">
            {faltam === 1 ? 'Falta 1 caminho' : `Faltam ${String(faltam)} caminhos`}
          </Tag>
        )}
      </div>

      {aberto && (
        <div id={idLista} className="col" style={{ gap: 6 }}>
          {lista.length > 0 && (
            <ul className="escudo-caminhos-lista" aria-label={`Caminhos até ${segredo.titulo}`}>
              {lista.map((c) => {
                const detalhe =
                  c.periciaId !== undefined && c.nivel !== undefined
                    ? `${rotuloPericia(c.periciaId)} · DT ${String(c.nivel)}`
                    : '';
                const doPasso =
                  c.caminho.tipo === 'pista' ? passoDaPista(relogios, c.caminho.pistaId) : null;
                const conteudo = (
                  <>
                    {c.origem && <b>{c.origem}</b>}
                    {detalhe && <span className="muted"> · {detalhe}</span>}
                    {(c.origem || detalhe) && ': '}
                    {c.texto}
                    {doPasso && (
                      <span className="muted">
                        {' '}
                        · vem no passo {doPasso.numero} de {doPasso.relogio.titulo}
                      </span>
                    )}
                  </>
                );
                return (
                  <li
                    key={`${c.caminho.tipo}:${JSON.stringify(c.caminho)}`}
                    className={`escudo-caminho ${c.estado}`}
                  >
                    <span className="escudo-caminho-marca" aria-hidden="true">
                      {c.estado === 'achado' ? (
                        <Icon name="check" size="sm" />
                      ) : c.estado === 'sumiu' ? (
                        <Icon name="alert" size="sm" />
                      ) : (
                        '·'
                      )}
                    </span>
                    <span className="grow small">
                      <span className="sr-only">{ESTADO[c.estado]}: </span>
                      {c.estado === 'sumiu' ? (
                        <>
                          <s>{conteudo}</s> <span className="muted">(não existe mais)</span>
                        </>
                      ) : (
                        conteudo
                      )}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Tirar o caminho ${c.texto}`}
                      onClick={() => {
                        aoMudar(caminhos.filter((x) => !mesmoCaminho(x, c.caminho)));
                      }}
                    >
                      Tirar
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
          <div>
            <Button
              size="sm"
              icon={<Icon name="link" size="sm" />}
              aria-haspopup="dialog"
              disabled={cheio}
              title={cheio ? `No máximo ${String(MAXIMO_DE_CAMINHOS)} caminhos.` : undefined}
              onClick={() => {
                void abrirJanela();
              }}
            >
              Ligar caminho
            </Button>
          </div>
        </div>
      )}

      <Modal
        open={opcoes !== null}
        title={`Ligar caminho · ${segredo.titulo}`}
        size="lg"
        onClose={() => {
          setOpcoes(null);
        }}
        footer={
          <Button
            variant="primary"
            onClick={() => {
              setOpcoes(null);
            }}
          >
            Pronto
          </Button>
        }
      >
        {opcoes === 'carregando' ? (
          <p className="small muted" role="status">
            Lendo as cenas do caso…
          </p>
        ) : (
          opcoes && (
            <div className="col" style={{ gap: 10 }}>
              <p className="small muted">
                Escolha a informação exata (de um ponto ou de um NPC) ou a pista que leva a este
                segredo. Clique de novo para desligar.
                {cheio && ` Já são ${String(MAXIMO_DE_CAMINHOS)} caminhos, o máximo.`}
              </p>
              {opcoes.aviso && (
                <p className="small" role="alert">
                  {opcoes.aviso}
                </p>
              )}
              <Field label="Buscar">
                <Input
                  value={busca}
                  placeholder="Ponto, NPC, pista, perícia…"
                  onChange={(e) => {
                    setBusca(e.target.value);
                  }}
                />
              </Field>
              <JanelaDeOpcoes
                grupos={filtrarGrupos(opcoes.grupos, busca)}
                semNada={opcoes.grupos.length === 0}
                ligados={caminhos}
                cheio={cheio}
                aoAlternar={alternar}
              />
            </div>
          )
        )}
      </Modal>
    </div>
  );
}

function JanelaDeOpcoes({
  grupos,
  semNada,
  ligados,
  cheio,
  aoAlternar,
}: {
  grupos: readonly GrupoDeCaminhos[];
  semNada: boolean;
  ligados: readonly CaminhoDoSegredo[];
  cheio: boolean;
  aoAlternar: (caminho: CaminhoDoSegredo) => void;
}) {
  if (semNada) {
    return (
      <p className="small muted">
        Nada para ligar ainda: crie informações nos pontos de interesse ou na investigação de um
        NPC, ou crie pistas.
      </p>
    );
  }
  if (grupos.length === 0) return <p className="small muted">Nada com esse nome.</p>;
  return (
    <div className="col escudo-caminhos-opcoes" style={{ gap: 12 }}>
      {grupos.map((g) => (
        <section key={g.titulo} aria-label={g.titulo} className="col" style={{ gap: 4 }}>
          <span className="lab">{g.titulo}</span>
          {g.opcoes.map((o) => {
            const ligado = ligados.some((c) => mesmoCaminho(c, o.caminho));
            return (
              <button
                key={JSON.stringify(o.caminho)}
                type="button"
                className="escudo-caminho-opcao"
                aria-pressed={ligado}
                disabled={!ligado && cheio}
                onClick={() => {
                  aoAlternar(o.caminho);
                }}
              >
                <span className="escudo-caminho-marca" aria-hidden="true">
                  {ligado && <Icon name="check" size="sm" />}
                </span>
                <span className="grow">{o.titulo}</span>
                {o.detalhe && <span className="small muted">{o.detalhe}</span>}
              </button>
            );
          })}
        </section>
      ))}
    </div>
  );
}
