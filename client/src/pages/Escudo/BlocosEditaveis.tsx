// Lista de blocos editáveis com cadastro em modal para painéis do Escudo (#92).
import { useState } from 'react';
import { DADOS, type BlocoDoEscudo, type Dado, type FichaDeAmeaca } from '@membrana/shared';
import {
  Button,
  Checkbox,
  Field,
  Icon,
  Input,
  Modal,
  Select,
  Textarea,
  useConfirmacao,
} from '../../ui/index.ts';
import { RoladorDeAmeaca } from './Ameacas.tsx';

// Patamares de ameaça conforme Ordem 2 · Livro de Regras da Mesa v1.1 (Cap. 8, p. 53).
// NPCs e criaturas não usam PD nem barra de perfil (usam Disciplina).
const PRESETS_PATAMAR: Record<'capanga' | 'tenente' | 'chefe', FichaDeAmeaca> = {
  capanga: {
    patamar: 'capanga',
    fisico: 'd8',
    mente: 'd4',
    emocao: 'd6',
    acrobacia: 'd6',
    luta: 'd6',
    pontaria: 'd6',
    percepcao: 'd6',
    furtividade: 'd6',
    vigor: 'd6',
    disciplina: 'd4',
    pvMax: 8,
    pdMax: 0,
    rd: 0,
    ataques: 'Luta d6 · dano RA+1 ou RA+2 · Presença DT 5 (1 mental)',
  },
  tenente: {
    patamar: 'tenente',
    fisico: 'd10',
    mente: 'd6',
    emocao: 'd6',
    acrobacia: 'd8',
    luta: 'd8',
    pontaria: 'd8',
    percepcao: 'd8',
    furtividade: 'd8',
    vigor: 'd8',
    disciplina: 'd6',
    pvMax: 14,
    pdMax: 0,
    rd: 1,
    ataques: 'Luta d8 · dano RA+2 · Presença DT 7 (2 mental)',
  },
  chefe: {
    patamar: 'chefe',
    fisico: 'd10',
    mente: 'd8',
    emocao: 'd10',
    acrobacia: 'd8',
    luta: 'd10',
    pontaria: 'd10',
    percepcao: 'd10',
    furtividade: 'd8',
    vigor: 'd10',
    disciplina: 'd10',
    pvMax: 22,
    pdMax: 0,
    rd: 2,
    ataques: 'Luta d10 · dano RA+2 (alcance) · Presença DT 10 (d4 mental)',
  },
};

function CamposDeFicha({
  ficha,
  aoMudar,
}: {
  ficha: FichaDeAmeaca;
  aoMudar: (proxima: FichaDeAmeaca) => void;
}) {
  return (
    <div className="col" style={{ gap: 10 }}>
      <div className="row wrapx" style={{ gap: 6 }}>
        {(['capanga', 'tenente', 'chefe'] as const).map((pat) => (
          <Button
            key={pat}
            size="sm"
            variant={ficha.patamar === pat ? 'primary' : 'secondary'}
            onClick={() => {
              aoMudar({ ...PRESETS_PATAMAR[pat], ataques: ficha.ataques ?? '' });
            }}
          >
            {pat === 'capanga' ? 'Capanga' : pat === 'tenente' ? 'Tenente' : 'Chefe'}
          </Button>
        ))}
      </div>

      <div className="g3">
        {(
          [
            ['fisico', 'Físico'],
            ['mente', 'Mente'],
            ['emocao', 'Emoção'],
            ['acrobacia', 'Acrobacia'],
            ['luta', 'Luta'],
            ['pontaria', 'Pontaria'],
            ['percepcao', 'Percepção (Inic.)'],
            ['furtividade', 'Furtividade'],
            ['vigor', 'Vigor'],
            ['disciplina', 'Disciplina'],
          ] as const
        ).map(([campo, rotulo]) => (
          <Field key={campo} label={rotulo}>
            <Select
              value={ficha[campo] ?? 'd4'}
              onChange={(e) => {
                aoMudar({ ...ficha, [campo]: e.target.value as Dado });
              }}
            >
              {DADOS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </Select>
          </Field>
        ))}
      </div>

      <div className="g3">
        <Field label="PV máximo">
          <Input
            type="number"
            min={1}
            max={999}
            value={ficha.pvMax}
            onChange={(e) => {
              aoMudar({ ...ficha, pvMax: Math.max(1, Number(e.target.value) || 1) });
            }}
          />
        </Field>
        <Field label="PD máximo">
          <Input
            type="number"
            min={0}
            max={999}
            value={ficha.pdMax}
            onChange={(e) => {
              aoMudar({ ...ficha, pdMax: Math.max(0, Number(e.target.value) || 0) });
            }}
          />
        </Field>
        <Field label="RD (Proteção)">
          <Input
            type="number"
            min={0}
            max={99}
            value={ficha.rd ?? 0}
            onChange={(e) => {
              aoMudar({ ...ficha, rd: Math.max(0, Number(e.target.value) || 0) });
            }}
          />
        </Field>
      </div>

      <Field label="Ataques e habilidades">
        <Textarea
          rows={2}
          placeholder="Ex.: Garras (Luta d8 · dano RA+2), Presença (Disciplina DT 7 · 2 mental)…"
          value={ficha.ataques ?? ''}
          onChange={(e) => {
            aoMudar({ ...ficha, ataques: e.target.value });
          }}
        />
      </Field>
    </div>
  );
}

export function BlocosEditaveis({
  blocos,
  rotuloAdicionar,
  tituloModal,
  placeholderTitulo,
  placeholderTexto,
  vazio,
  comFicha = false,
  aoMudar,
}: {
  blocos: readonly BlocoDoEscudo[];
  rotuloAdicionar: string;
  tituloModal: string;
  placeholderTitulo: string;
  placeholderTexto: string;
  vazio: string;
  comFicha?: boolean;
  aoMudar: (proximos: BlocoDoEscudo[]) => void;
}) {
  const [modalAberto, setModalAberto] = useState(false);
  const [abertoId, setAbertoId] = useState<string | null>(null);
  const [tituloNovo, setTituloNovo] = useState('');
  const [textoNovo, setTextoNovo] = useState('');
  const [incluirFichaNova, setIncluirFichaNova] = useState(true);
  const [fichaNova, setFichaNova] = useState<FichaDeAmeaca>({ ...PRESETS_PATAMAR.capanga });
  const [editandoFichaId, setEditandoFichaId] = useState<string | null>(null);
  const [fichaDraft, setFichaDraft] = useState<FichaDeAmeaca>(PRESETS_PATAMAR.capanga);
  const { confirmar, janela } = useConfirmacao();

  function abrirFicha(bloco: BlocoDoEscudo) {
    setFichaDraft(bloco.ficha ?? { ...PRESETS_PATAMAR.capanga });
    setEditandoFichaId(bloco.id);
  }

  function salvarFicha() {
    if (!editandoFichaId) return;
    aoMudar(blocos.map((b) => (b.id === editandoFichaId ? { ...b, ficha: fichaDraft } : b)));
    setEditandoFichaId(null);
  }

  function removerFicha() {
    if (!editandoFichaId) return;
    aoMudar(blocos.map((b) => (b.id === editandoFichaId ? { ...b, ficha: null } : b)));
    setEditandoFichaId(null);
  }

  function adicionar() {
    const titulo = tituloNovo.trim() || `Bloco ${String(blocos.length + 1)}`;
    aoMudar([
      ...blocos,
      {
        id: `blk_${Date.now().toString(36)}`,
        titulo,
        texto: textoNovo.trim(),
        ...(comFicha && incluirFichaNova && { ficha: fichaNova }),
      },
    ]);
    setTituloNovo('');
    setTextoNovo('');
    setFichaNova({ ...PRESETS_PATAMAR.capanga });
    setModalAberto(false);
  }

  return (
    <div className="col" style={{ gap: 10 }}>
      {janela}
      <div>
        <Button
          size="sm"
          variant="primary"
          icon={<Icon name="plus" size="sm" />}
          onClick={() => {
            setModalAberto(true);
          }}
        >
          {rotuloAdicionar}
        </Button>
      </div>

      {blocos.length === 0 ? (
        <p className="small muted">{vazio}</p>
      ) : (
        <div className="col" style={{ gap: 8 }}>
          {blocos.map((bloco) => {
            const aberto = abertoId === bloco.id;
            return (
              <div key={bloco.id} className="mesa-bloco card" style={{ padding: '10px 12px' }}>
                <div className="row between" style={{ gap: 8 }}>
                  <div className="col" style={{ gap: 2, minWidth: 0 }}>
                    <b className="small">{bloco.titulo}</b>
                    {comFicha && bloco.ficha && !aberto && (
                      <span className="small gold">
                        Ficha: FÍS {bloco.ficha.fisico} · PER {bloco.ficha.percepcao ?? 'd4'} · PV{' '}
                        {bloco.ficha.pvMax}
                      </span>
                    )}
                  </div>
                  <div className="row" style={{ gap: 4 }}>
                    {comFicha && (
                      <Button
                        size="sm"
                        variant={bloco.ficha ? 'ghost' : 'secondary'}
                        onClick={() => {
                          abrirFicha(bloco);
                        }}
                      >
                        {bloco.ficha ? 'Ficha' : 'Montar ficha'}
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Editar ${bloco.titulo}`}
                      aria-expanded={aberto}
                      onClick={() => {
                        setAbertoId(aberto ? null : bloco.id);
                      }}
                    >
                      {aberto ? 'Fechar' : 'Editar'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="btn-excluir"
                      icon={<Icon name="trash" size="sm" />}
                      aria-label={`Remover ${bloco.titulo}`}
                      onClick={() => {
                        confirmar({
                          titulo: `Remover ${bloco.titulo}?`,
                          mensagem: 'O bloco sai do escudo.',
                          rotulo: 'Remover',
                          aoConfirmar: () => {
                            aoMudar(blocos.filter((b) => b.id !== bloco.id));
                          },
                        });
                      }}
                    />
                  </div>
                </div>
                {!aberto && bloco.texto && (
                  <p className="small muted" style={{ marginTop: 4 }}>
                    {bloco.texto}
                  </p>
                )}
                {!aberto && comFicha && bloco.ficha && (
                  <RoladorDeAmeaca nome={bloco.titulo} ficha={bloco.ficha} />
                )}
                {aberto && (
                  <div className="col" style={{ gap: 8, marginTop: 8 }}>
                    <Field label="Título">
                      <Input
                        value={bloco.titulo}
                        onChange={(e) => {
                          const titulo = e.target.value;
                          aoMudar(blocos.map((b) => (b.id === bloco.id ? { ...b, titulo } : b)));
                        }}
                      />
                    </Field>
                    <Field label="Conteúdo">
                      <Textarea
                        rows={3}
                        value={bloco.texto}
                        onChange={(e) => {
                          const texto = e.target.value;
                          aoMudar(blocos.map((b) => (b.id === bloco.id ? { ...b, texto } : b)));
                        }}
                      />
                    </Field>
                    {comFicha && (
                      <div className="row between wrapx" style={{ gap: 8 }}>
                        <span className="small muted">
                          {bloco.ficha
                            ? `Ficha: FÍS ${bloco.ficha.fisico} · PER ${bloco.ficha.percepcao ?? 'd4'} · PV ${String(bloco.ficha.pvMax)}`
                            : 'Sem ficha montada (não entra no combate)'}
                        </span>
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={<Icon name="edit" size="sm" />}
                          onClick={() => {
                            abrirFicha(bloco);
                          }}
                        >
                          {bloco.ficha ? 'Editar ficha' : 'Montar ficha'}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {comFicha && (
        <Modal
          open={editandoFichaId !== null}
          title={`Ficha: ${blocos.find((b) => b.id === editandoFichaId)?.titulo ?? 'Ameaça'}`}
          onClose={() => {
            setEditandoFichaId(null);
          }}
        >
          <div className="col" style={{ gap: 12 }}>
            <CamposDeFicha ficha={fichaDraft} aoMudar={setFichaDraft} />

            <div className="row between wrapx" style={{ gap: 8 }}>
              {blocos.find((b) => b.id === editandoFichaId)?.ficha ? (
                <Button size="sm" variant="ghost" onClick={removerFicha}>
                  Remover ficha
                </Button>
              ) : (
                <span />
              )}
              <div className="row" style={{ gap: 8 }}>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setEditandoFichaId(null);
                  }}
                >
                  Cancelar
                </Button>
                <Button variant="primary" onClick={salvarFicha}>
                  Salvar ficha
                </Button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      <Modal
        open={modalAberto}
        title={tituloModal}
        onClose={() => {
          setModalAberto(false);
        }}
      >
        <div className="col" style={{ gap: 10 }}>
          <Field label="Título">
            <Input
              placeholder={placeholderTitulo}
              value={tituloNovo}
              onChange={(e) => {
                setTituloNovo(e.target.value);
              }}
            />
          </Field>
          <Field label="Conteúdo">
            <Textarea
              rows={2}
              placeholder={placeholderTexto}
              value={textoNovo}
              onChange={(e) => {
                setTextoNovo(e.target.value);
              }}
            />
          </Field>
          {comFicha && (
            <>
              <Checkbox
                label="Montar ficha de combate (entra na iniciativa)"
                checked={incluirFichaNova}
                onChange={(e) => {
                  setIncluirFichaNova(e.target.checked);
                }}
              />
              {incluirFichaNova && <CamposDeFicha ficha={fichaNova} aoMudar={setFichaNova} />}
            </>
          )}
          <div className="row">
            <Button size="sm" variant="primary" onClick={adicionar}>
              {rotuloAdicionar}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
