// Ferramenta "Passagens" do mestre (issue 230): as passagens da cena na mesa para outras cenas do
// caso. Criar abre o modal (para onde leva, nome, desenho, quem atravessa, ponto ou área) e depois
// pede o ponto ou o desenho no mapa. Cada passagem da lista se edita (inclusive onde o grupo chega,
// numa prévia da outra cena), se esconde dos jogadores, se apaga ou se atravessa.
import { useState } from 'react';
import {
  ACESSOS_DE_PASSAGEM,
  ICONES_DE_PASSAGEM,
  OBSTACULOS_OP2,
  type AcessoDaPassagem,
  type ComandoDaMesa,
  type ConfigDaTranca,
  type IconeDaPassagem,
  type MapaDoCaso,
  type MapaNaMesa,
  type PassagemNaMesa,
  type RespostaDoComando,
} from '@membrana/shared';
import type { Ponto } from '../camera.ts';
import {
  Button,
  Checkbox,
  EmptyState,
  Field,
  Icon,
  Input,
  Modal,
  Segmented,
  Select,
  Tag,
  useConfirmacao,
  useToast,
} from '../../ui/index.ts';
import {
  AJUDA_DOS_ACESSOS,
  DESENHOS_DOS_ICONES,
  NOMES_DOS_ACESSOS,
  NOMES_DOS_ICONES,
  passagemTrancada,
} from '../passagens.ts';
import {
  CamposDaTranca,
  configDoObstaculo,
  indiceDoObstaculo,
} from '../../mestre/CamposDaTranca.tsx';
import { urlDaImagem } from '../prontos.ts';
import type { TracoDaSala } from '../Salas.tsx';

type Enviar = (comando: ComandoDaMesa) => Promise<RespostaDoComando>;

/** Uma cena do caso, com o que a prévia da chegada precisa. */
export type CenaDoCaso = Pick<MapaDoCaso, 'id' | 'nome' | 'imagem' | 'largura' | 'altura'>;

/** Como a passagem nova é marcada no mapa: um ponto ou uma área desenhada. */
export type FormaDaPassagem = 'ponto' | TracoDaSala;
const OPCOES_DE_FORMA: { value: FormaDaPassagem; label: string }[] = [
  { value: 'ponto', label: 'Ponto' },
  { value: 'retangulo', label: 'Retângulo' },
  { value: 'poligono', label: 'Polígono' },
];

/** Escolher no mapa: o ponto da passagem, ou desenhar a área dela. */
export type AoEscolherPonto = (aoClicar: (ponto: Ponto) => void) => void;
export type AoDesenharArea = (traco: TracoDaSala, aoDesenhar: (area: Ponto[]) => void) => void;

/** O desenho da passagem, no padrão dos ícones do app. */
export function DesenhoDaPassagem({ icone }: { icone: IconeDaPassagem }) {
  return (
    <svg
      className="ic sm"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={DESENHOS_DOS_ICONES[icone]} />
    </svg>
  );
}

const OPCOES_DE_ACESSO = ACESSOS_DE_PASSAGEM.map((acesso) => ({
  value: acesso,
  label: NOMES_DOS_ACESSOS[acesso],
}));

/** O que o modal devolve: a configuração da passagem (o ponto vem depois, no mapa). */
export interface DadosDaPassagem {
  destinoMapaId: string;
  rotulo: string;
  icone: IconeDaPassagem;
  acesso: AcessoDaPassagem;
  oculto: boolean;
  trazerGrupo: boolean;
  criarVolta: boolean;
  /** Só na nova. */
  forma: FormaDaPassagem;
  /** Só na edição: onde o grupo chega (nulo: o padrão). */
  chegada: Ponto | null;
  /** A tranca; nula: sem tranca. */
  tranca: ConfigDaTranca | null;
}

const SEM_TRANCA = 'nenhuma';

export function ModalDaPassagem({
  passagem,
  cenas,
  aoFechar,
  aoSalvar,
  aoRedesenhar,
}: {
  /** Sem ela, é uma passagem nova. */
  passagem?: PassagemNaMesa;
  /** As cenas para onde a passagem pode levar (sem a que está na mesa). */
  cenas: readonly CenaDoCaso[];
  aoFechar: () => void;
  /** Devolve o motivo, se não deu. */
  aoSalvar: (dados: DadosDaPassagem) => Promise<string | null>;
  /** Na passagem de área: fecha o modal e redesenha a área no mapa. */
  aoRedesenhar?: (traco: TracoDaSala) => void;
}) {
  const nova = !passagem;
  const [destinoMapaId, setDestinoMapaId] = useState(passagem?.destinoMapaId ?? '');
  const [rotulo, setRotulo] = useState(passagem?.rotulo ?? '');
  const [icone, setIcone] = useState<IconeDaPassagem>(passagem?.icone ?? 'porta');
  const [acesso, setAcesso] = useState<AcessoDaPassagem>(passagem?.acesso ?? 'mestre');
  const [oculto, setOculto] = useState(passagem?.oculto ?? false);
  const [trazerGrupo, setTrazerGrupo] = useState(passagem?.trazerGrupo ?? true);
  const [criarVolta, setCriarVolta] = useState(true);
  const [forma, setForma] = useState<FormaDaPassagem>('ponto');
  const [chegada, setChegada] = useState<Ponto | null>(passagem?.chegada ?? null);
  const [tranca, setTranca] = useState<ConfigDaTranca | null>(passagem?.tranca ?? null);
  const trancaMudou =
    passagem?.tranca != null && JSON.stringify(passagem.tranca) !== JSON.stringify(tranca);
  const [escolhendoChegada, setEscolhendoChegada] = useState(false);
  const cenaDeDestino = cenas.find((c) => c.id === destinoMapaId);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function salvar() {
    if (salvando) return;
    const limpo = rotulo.trim();
    const faltou = {
      ...(!destinoMapaId && { destinoMapaId: 'Escolha a cena para onde a passagem leva.' }),
      ...(!limpo && { rotulo: 'Dê um nome à passagem.' }),
    };
    if (Object.keys(faltou).length > 0) {
      setErros(faltou);
      return;
    }
    setErro(null);
    setSalvando(true);
    const motivo = await aoSalvar({
      destinoMapaId,
      rotulo: limpo,
      icone,
      acesso,
      oculto,
      trazerGrupo,
      criarVolta,
      forma,
      chegada,
      tranca,
    });
    setSalvando(false);
    if (motivo) setErro(motivo);
  }

  return (
    <Modal
      open
      title={nova ? 'Nova passagem' : `Editar passagem · ${passagem.rotulo}`}
      onClose={aoFechar}
      footer={
        <div className="row nova-cena-acoes">
          <Button variant="ghost" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button variant="primary" loading={salvando} onClick={() => void salvar()}>
            {!nova
              ? 'Salvar passagem'
              : forma === 'ponto'
                ? 'Escolher o lugar no mapa'
                : 'Desenhar no mapa'}
          </Button>
        </div>
      }
    >
      <form
        className="col"
        style={{ gap: 'var(--s4)' }}
        onSubmit={(e) => {
          e.preventDefault();
          void salvar();
        }}
      >
        <Field label="Leva a qual cena?" error={erros.destinoMapaId}>
          <Select
            value={destinoMapaId}
            onChange={(e) => {
              const id = e.target.value;
              setDestinoMapaId(id);
              setErros({});
              // A chegada marcada era da outra cena.
              if (id !== passagem?.destinoMapaId) setChegada(null);
              // Nome sugerido: o da cena, enquanto o mestre não escreveu outro.
              const nomeDaCena = cenas.find((c) => c.id === id)?.nome;
              if (nomeDaCena && (!rotulo.trim() || cenas.some((c) => c.nome === rotulo))) {
                setRotulo(nomeDaCena);
              }
            }}
          >
            <option value="">Escolha a cena</option>
            {cenas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </Select>
        </Field>

        <Field
          label="Nome da passagem"
          help="Os jogadores veem este nome, como “Escada para o porão”."
          error={erros.rotulo}
        >
          <Input
            value={rotulo}
            maxLength={60}
            onChange={(e) => {
              setRotulo(e.target.value);
              setErros({});
            }}
          />
        </Field>

        {nova ? (
          <div className="col" style={{ gap: 6 }}>
            <span className="lab">Como marcar no mapa</span>
            <Segmented
              label="Como marcar no mapa"
              options={OPCOES_DE_FORMA}
              value={forma}
              onChange={setForma}
            />
            <p className="small muted">
              {forma === 'ponto'
                ? 'Um ícone num ponto, como uma porta ou uma escada.'
                : 'Uma área clicável, como a fachada de um prédio ou uma casa inteira.'}
            </p>
          </div>
        ) : (
          passagem.area &&
          aoRedesenhar && (
            <div className="row wrapx" style={{ gap: 6 }}>
              <span className="small muted grow">Passagem de área.</span>
              <Button
                size="sm"
                onClick={() => {
                  aoRedesenhar('retangulo');
                }}
              >
                Redesenhar como retângulo
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  aoRedesenhar('poligono');
                }}
              >
                Redesenhar como polígono
              </Button>
            </div>
          )
        )}

        <Field label="Desenho no mapa">
          <Select
            value={icone}
            onChange={(e) => {
              setIcone(e.target.value as IconeDaPassagem);
            }}
          >
            {ICONES_DE_PASSAGEM.map((i) => (
              <option key={i} value={i}>
                {NOMES_DOS_ICONES[i]}
              </option>
            ))}
          </Select>
        </Field>

        <div className="col" style={{ gap: 6 }}>
          <span className="lab">Quem atravessa</span>
          <Segmented
            label="Quem atravessa"
            options={OPCOES_DE_ACESSO}
            value={acesso}
            onChange={setAcesso}
          />
          <p className="small muted">{AJUDA_DOS_ACESSOS[acesso]}</p>
        </div>

        <Checkbox
          label="Levar o grupo junto (os tokens aparecem na chegada)"
          checked={trazerGrupo}
          onChange={() => {
            setTrazerGrupo(!trazerGrupo);
          }}
        />
        <Checkbox
          label="Escondida dos jogadores"
          checked={oculto}
          onChange={() => {
            setOculto(!oculto);
          }}
        />

        <div className="col" style={{ gap: 6 }}>
          <Field label="Tranca">
            <Select
              aria-label="Tranca da passagem"
              value={tranca ? indiceDoObstaculo(tranca) : SEM_TRANCA}
              onChange={(e) => {
                if (e.target.value === SEM_TRANCA) {
                  setTranca(null);
                  return;
                }
                const obs = OBSTACULOS_OP2[Number(e.target.value)];
                if (obs) setTranca(configDoObstaculo(obs));
              }}
            >
              <option value={SEM_TRANCA}>Sem tranca</option>
              {OBSTACULOS_OP2.map((o, idx) => (
                <option key={o.nome} value={String(idx)}>
                  {o.nome} ({o.destrancar} · {o.tentativasMaximas} tent. · DT {o.arrombarDt} · PA{' '}
                  {o.pa})
                </option>
              ))}
              {tranca && indiceDoObstaculo(tranca) === 'personalizada' && (
                <option value="personalizada">Personalizada</option>
              )}
            </Select>
          </Field>
          {tranca && (
            <>
              <CamposDaTranca key={JSON.stringify(tranca)} config={tranca} aoSalvar={setTranca} />
              <p className="small muted">
                {trancaMudou
                  ? 'Mudar a tranca sorteia uma senha nova e zera as tentativas.'
                  : 'A senha é sorteada. Até destrancar, arrombar ou você abrir com a chave, ninguém atravessa.'}
              </p>
            </>
          )}
        </div>
        {!nova && (
          <div className="col" style={{ gap: 6 }}>
            <span className="lab">Onde o grupo chega</span>
            <p className="small muted">
              {chegada
                ? 'No ponto marcado da outra cena.'
                : 'Na passagem de volta ou, sem ela, no meio do mapa.'}
            </p>
            <div className="row wrapx" style={{ gap: 6 }}>
              <Button
                size="sm"
                aria-haspopup="dialog"
                disabled={!cenaDeDestino}
                onClick={() => {
                  setEscolhendoChegada(true);
                }}
              >
                Marcar a chegada na outra cena
              </Button>
              {chegada && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setChegada(null);
                  }}
                >
                  Voltar ao padrão
                </Button>
              )}
            </div>
          </div>
        )}
        {nova && (
          <Checkbox
            label="Criar a passagem de volta na outra cena"
            checked={criarVolta}
            onChange={() => {
              setCriarVolta(!criarVolta);
            }}
          />
        )}

        {erro && (
          <p className="err" role="alert">
            <Icon name="alert" size="sm" />
            <span>{erro}</span>
          </p>
        )}
      </form>
      {escolhendoChegada && cenaDeDestino && (
        <ModalDaChegada
          cena={cenaDeDestino}
          inicial={chegada}
          aoFechar={() => {
            setEscolhendoChegada(false);
          }}
          aoEscolher={(ponto) => {
            setChegada(ponto);
            setEscolhendoChegada(false);
          }}
        />
      )}
    </Modal>
  );
}

/**
 * A prévia da outra cena: clicar marca onde o grupo chega. O ponto é guardado em pixels do mapa
 * (a imagem é mostrada menor, então a conta passa pela proporção).
 */
export function ModalDaChegada({
  cena,
  inicial,
  aoFechar,
  aoEscolher,
}: {
  cena: CenaDoCaso;
  inicial: Ponto | null;
  aoFechar: () => void;
  aoEscolher: (ponto: Ponto) => void;
}) {
  const [ponto, setPonto] = useState<Ponto | null>(inicial);
  return (
    <Modal
      open
      title={`Chegada em ${cena.nome}`}
      onClose={aoFechar}
      footer={
        <div className="row nova-cena-acoes">
          <Button variant="ghost" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            disabled={!ponto}
            onClick={() => {
              if (ponto) aoEscolher(ponto);
            }}
          >
            Usar este ponto
          </Button>
        </div>
      }
    >
      <p className="small muted">Clique no mapa onde o grupo deve aparecer.</p>
      <button
        type="button"
        className="chegada-previa"
        aria-label={`Mapa de ${cena.nome}: clique onde o grupo chega`}
        onClick={(e) => {
          const caixa = e.currentTarget.getBoundingClientRect();
          if (caixa.width === 0 || caixa.height === 0) return;
          const fx = Math.min(1, Math.max(0, (e.clientX - caixa.left) / caixa.width));
          const fy = Math.min(1, Math.max(0, (e.clientY - caixa.top) / caixa.height));
          setPonto({ x: Math.round(fx * cena.largura), y: Math.round(fy * cena.altura) });
        }}
      >
        <img src={urlDaImagem(cena.imagem)} alt="" draggable={false} />
        {ponto && (
          <span
            className="chegada-marca"
            aria-hidden="true"
            style={{
              left: `${String((ponto.x / cena.largura) * 100)}%`,
              top: `${String((ponto.y / cena.altura) * 100)}%`,
            }}
          />
        )}
      </button>
    </Modal>
  );
}

/** Onde o grupo aparece ao atravessar, dito para o mestre. */
function textoDaChegada(passagem: PassagemNaMesa): string {
  return passagem.chegada
    ? 'O grupo chega no ponto marcado da outra cena.'
    : 'O grupo chega na passagem de volta ou, sem ela, no meio do mapa.';
}

function CartaoDaPassagem({
  passagem,
  nomeDoDestino,
  cenas,
  enviar,
  aoDesenharNoMapa,
}: {
  passagem: PassagemNaMesa;
  nomeDoDestino: string | null;
  cenas: readonly CenaDoCaso[];
  enviar: Enviar;
  aoDesenharNoMapa: AoDesenharArea;
}) {
  const avisos = useToast();
  const { confirmar, janela } = useConfirmacao();
  const [editando, setEditando] = useState(false);

  async function mandar(comando: ComandoDaMesa, titulo: string) {
    const r = await enviar(comando);
    if (!r.ok) avisos.show({ type: 'err', title: titulo, text: r.motivo });
    return r;
  }

  return (
    <div className="mesa-bloco card col" style={{ gap: 8, padding: '10px 12px' }}>
      <div className="row between" style={{ gap: 8 }}>
        <div className="row" style={{ gap: 6, minWidth: 0 }}>
          <DesenhoDaPassagem icone={passagem.icone} />
          <b className="small" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {passagem.rotulo}
          </b>
        </div>
        <div className="row" style={{ gap: 4 }}>
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Editar passagem ${passagem.rotulo}`}
            aria-haspopup="dialog"
            onClick={() => {
              setEditando(true);
            }}
          >
            Editar
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name="trash" size="sm" />}
            aria-label={`Apagar passagem ${passagem.rotulo}`}
            onClick={() => {
              confirmar({
                titulo: `Apagar a passagem ${passagem.rotulo}?`,
                mensagem: 'Ela sai desta cena. A passagem de volta, se houver, continua na outra.',
                rotulo: 'Apagar',
                aoConfirmar: () =>
                  mandar(
                    { type: 'portal.delete', passagemId: passagem.id },
                    'Não deu para apagar',
                  ).then(() => undefined),
              });
            }}
          />
          {janela}
        </div>
      </div>

      <p className="small muted">
        Leva a <b>{nomeDoDestino ?? 'uma cena apagada'}</b>. {textoDaChegada(passagem)}
      </p>
      <div className="row wrapx" style={{ gap: 6 }}>
        <Tag {...(passagem.acesso !== 'mestre' && { tone: 'gold' as const })}>
          {NOMES_DOS_ACESSOS[passagem.acesso]}
        </Tag>
        {passagem.oculto && <Tag>Escondida</Tag>}
        {!passagem.trazerGrupo && <Tag>Sem o grupo</Tag>}
        {passagem.tranca && (
          <Tag
            {...(passagemTrancada(passagem)
              ? { tone: 'red' as const }
              : { tone: 'green' as const })}
          >
            {passagemTrancada(passagem) ? 'Trancada' : 'Tranca aberta'}
          </Tag>
        )}
      </div>

      <div className="row wrapx" style={{ gap: 6 }}>
        <Checkbox
          label="Visível para os jogadores"
          checked={!passagem.oculto}
          onChange={() => {
            void mandar(
              { type: 'portal.update', passagemId: passagem.id, oculto: !passagem.oculto },
              'Não deu para mudar',
            );
          }}
        />
        <Button
          size="sm"
          variant="primary"
          icon={<Icon name="next" size="sm" />}
          disabled={!nomeDoDestino}
          onClick={() => {
            void mandar(
              { type: 'portal.enter', passagemId: passagem.id },
              'Não deu para atravessar',
            );
          }}
        >
          Atravessar
        </Button>
      </div>

      {editando && (
        <ModalDaPassagem
          passagem={passagem}
          cenas={cenas}
          aoFechar={() => {
            setEditando(false);
          }}
          aoRedesenhar={(traco) => {
            setEditando(false);
            aoDesenharNoMapa(traco, (area) => {
              void mandar(
                { type: 'portal.update', passagemId: passagem.id, area },
                'Não deu para redesenhar',
              );
            });
          }}
          aoSalvar={async ({
            destinoMapaId,
            rotulo,
            icone,
            acesso,
            oculto,
            trazerGrupo,
            chegada,
            tranca,
          }) => {
            const r = await enviar({
              type: 'portal.update',
              passagemId: passagem.id,
              destinoMapaId,
              rotulo,
              icone,
              acesso,
              oculto,
              trazerGrupo,
              chegada,
              // A mesma tranca não vai: o servidor sortearia a senha só se mudasse, mas assim o
              // comando diz só o que o mestre mexeu.
              ...(JSON.stringify(tranca) !== JSON.stringify(passagem.tranca) && { tranca }),
            });
            if (!r.ok) return r.motivo;
            setEditando(false);
            return null;
          }}
        />
      )}
    </div>
  );
}

export interface FerramentaDePassagensProps {
  passagens: readonly PassagemNaMesa[];
  mapa: MapaNaMesa | null;
  /** Todas as cenas do caso. */
  cenas: readonly CenaDoCaso[];
  enviar: Enviar;
  /** O próximo clique no mapa escolhe onde a passagem nova fica. */
  aoEscolherNoMapa: AoEscolherPonto;
  /** Desenhar no mapa a área da passagem (como o desenho de uma sala). */
  aoDesenharNoMapa: AoDesenharArea;
}

export function FerramentaDePassagens({
  passagens,
  mapa,
  cenas,
  enviar,
  aoEscolherNoMapa,
  aoDesenharNoMapa,
}: FerramentaDePassagensProps) {
  const avisos = useToast();
  const [criando, setCriando] = useState(false);
  const outras = cenas.filter((c) => c.id !== mapa?.id);
  const nomes = new Map(cenas.map((c) => [c.id, c.nome]));

  if (!mapa) {
    return <p className="small muted">Ponha uma cena na mesa para criar passagens nela.</p>;
  }

  return (
    <div className="col" style={{ gap: 12 }}>
      <p className="small muted">
        Uma passagem leva desta cena a outra do caso, como a porta de um prédio ou a escada para o
        porão. Atravessar põe a outra cena na mesa para todos.
      </p>

      {outras.length === 0 ? (
        <EmptyState icon={<Icon name="door2" size="xl" />} title="Só há esta cena">
          Crie outra cena em Mapa e grade para ligar as duas por uma passagem.
        </EmptyState>
      ) : (
        <Button
          variant="primary"
          icon={<Icon name="plus" size="sm" />}
          aria-haspopup="dialog"
          onClick={() => {
            setCriando(true);
          }}
        >
          Nova passagem
        </Button>
      )}

      <div className="col" style={{ gap: 8 }}>
        <span className="lab">Passagens nesta cena ({passagens.length})</span>
        {passagens.length === 0 ? (
          <p className="small muted">Nenhuma passagem nesta cena ainda.</p>
        ) : (
          passagens.map((p) => (
            <CartaoDaPassagem
              key={p.id}
              passagem={p}
              nomeDoDestino={nomes.get(p.destinoMapaId) ?? null}
              cenas={outras}
              enviar={enviar}
              aoDesenharNoMapa={aoDesenharNoMapa}
            />
          ))
        )}
      </div>

      {criando && (
        <ModalDaPassagem
          cenas={outras}
          aoFechar={() => {
            setCriando(false);
          }}
          aoSalvar={(dados) => {
            setCriando(false);
            const {
              forma,
              destinoMapaId,
              rotulo,
              icone,
              acesso,
              oculto,
              trazerGrupo,
              criarVolta,
              tranca,
            } = dados;
            const configuracao = {
              destinoMapaId,
              rotulo,
              icone,
              acesso,
              oculto,
              trazerGrupo,
              criarVolta,
              ...(tranca && { tranca }),
            };
            const criar = (onde: { x: number; y: number } | { area: Ponto[] }) => {
              void enviar({ type: 'portal.create', ...configuracao, ...onde }).then((r) => {
                if (r.ok) {
                  avisos.show({ type: 'ok', title: `Passagem ${dados.rotulo} criada` });
                } else {
                  avisos.show({
                    type: 'err',
                    title: 'Não deu para criar a passagem',
                    text: r.motivo,
                  });
                }
              });
            };
            if (forma === 'ponto') {
              aoEscolherNoMapa((ponto) => {
                criar({ x: ponto.x, y: ponto.y });
              });
            } else {
              aoDesenharNoMapa(forma, (area) => {
                criar({ area });
              });
            }
            return Promise.resolve(null);
          }}
        />
      )}
    </div>
  );
}
