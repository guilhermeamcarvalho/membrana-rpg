// Ferramenta "Passagens" do mestre (issue 230): as passagens da cena na mesa para outras cenas do caso.
// Criar abre o modal (para onde leva, nome, desenho, quem atravessa) e depois pede o ponto no
// mapa. Cada passagem da lista se edita, se esconde dos jogadores, se apaga ou se atravessa.
import { useState } from 'react';
import {
  ACESSOS_DE_PASSAGEM,
  ICONES_DE_PASSAGEM,
  type AcessoDaPassagem,
  type ComandoDaMesa,
  type IconeDaPassagem,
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
} from '../passagens.ts';

type Enviar = (comando: ComandoDaMesa) => Promise<RespostaDoComando>;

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
}

export function ModalDaPassagem({
  passagem,
  cenas,
  aoFechar,
  aoSalvar,
}: {
  /** Sem ela, é uma passagem nova. */
  passagem?: PassagemNaMesa;
  /** As cenas para onde a passagem pode levar (sem a que está na mesa). */
  cenas: readonly { id: string; nome: string }[];
  aoFechar: () => void;
  /** Devolve o motivo, se não deu. */
  aoSalvar: (dados: DadosDaPassagem) => Promise<string | null>;
}) {
  const nova = !passagem;
  const [destinoMapaId, setDestinoMapaId] = useState(passagem?.destinoMapaId ?? '');
  const [rotulo, setRotulo] = useState(passagem?.rotulo ?? '');
  const [icone, setIcone] = useState<IconeDaPassagem>(passagem?.icone ?? 'porta');
  const [acesso, setAcesso] = useState<AcessoDaPassagem>(passagem?.acesso ?? 'mestre');
  const [oculto, setOculto] = useState(passagem?.oculto ?? false);
  const [trazerGrupo, setTrazerGrupo] = useState(passagem?.trazerGrupo ?? true);
  const [criarVolta, setCriarVolta] = useState(true);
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
            {nova ? 'Escolher o lugar no mapa' : 'Salvar passagem'}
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
}: {
  passagem: PassagemNaMesa;
  nomeDoDestino: string | null;
  cenas: readonly { id: string; nome: string }[];
  enviar: Enviar;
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
          aoSalvar={async ({ destinoMapaId, rotulo, icone, acesso, oculto, trazerGrupo }) => {
            const r = await enviar({
              type: 'portal.update',
              passagemId: passagem.id,
              destinoMapaId,
              rotulo,
              icone,
              acesso,
              oculto,
              trazerGrupo,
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
  cenas: readonly { id: string; nome: string }[];
  enviar: Enviar;
  /** O próximo clique no mapa escolhe onde a passagem nova fica. */
  aoEscolherNoMapa: (aoClicar: (ponto: Ponto) => void) => void;
}

export function FerramentaDePassagens({
  passagens,
  mapa,
  cenas,
  enviar,
  aoEscolherNoMapa,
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
            aoEscolherNoMapa((ponto) => {
              void enviar({ type: 'portal.create', ...dados, x: ponto.x, y: ponto.y }).then((r) => {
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
            });
            return Promise.resolve(null);
          }}
        />
      )}
    </div>
  );
}
