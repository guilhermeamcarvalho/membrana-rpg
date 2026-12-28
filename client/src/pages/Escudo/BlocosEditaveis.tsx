// Blocos editáveis do Escudo (issue 92) e as peças da ficha de ameaça (patamares, golpes, campos),
// que o formulário único do NPC usa (FormularioDoNpc).
import { useState } from 'react';
import {
  DADOS,
  ELEMENTOS_OP2,
  type BlocoDoEscudo,
  type Dado,
  type FichaDeAmeaca,
  type GolpeDaAmeaca,
} from '@membrana/shared';
import {
  Button,
  Field,
  Icon,
  Input,
  Modal,
  Select,
  Textarea,
  useConfirmacao,
} from '../../ui/index.ts';

// Patamares de ameaça conforme Ordem 2 · Livro de Regras da Mesa v1.2 (Cap. 8, p. 53).
// NPCs e criaturas não usam PD nem barra de perfil (usam Disciplina).
export const PRESETS_PATAMAR: Record<'capanga' | 'tenente' | 'chefe', FichaDeAmeaca> = {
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
    rd: 2,
    ataques: 'Luta d10 · dano RA+2 (alcance) · Presença DT 10 (d4 mental)',
  },
};

const GOLPE_NOVO: GolpeDaAmeaca = {
  nome: '',
  base: 'RA',
  bonus: 1,
  alcance: 'corpo',
  quadrados: 1,
};

const NOMES_DO_ALCANCE: Record<GolpeDaAmeaca['alcance'], string> = {
  corpo: 'Corpo a corpo',
  curto: 'Curto',
  medio: 'Médio',
  longo: 'Longo',
};

/**
 * Os golpes que a mesa rola (issue 236, Cap. 8 "Ataques"): nome, dano RA/RB + bônus e alcance. Corpo a
 * corpo é Físico + Luta; à distância, Pontaria.
 */
function CamposDosGolpes({
  golpes,
  aoMudar,
}: {
  golpes: readonly GolpeDaAmeaca[];
  aoMudar: (proximos: GolpeDaAmeaca[]) => void;
}) {
  const mudar = (i: number, parte: Partial<GolpeDaAmeaca>) => {
    aoMudar(golpes.map((g, j) => (j === i ? { ...g, ...parte } : g)));
  };
  return (
    <div className="col" style={{ gap: 8 }}>
      <span className="lab">Golpes</span>
      {golpes.map((golpe, i) => {
        const n = String(i + 1);
        return (
          <div key={n} className="row wrapx" style={{ gap: 6, alignItems: 'end' }}>
            <Input
              className="grow"
              aria-label={`Nome do golpe ${n}`}
              placeholder="Garras"
              maxLength={60}
              value={golpe.nome}
              onChange={(e) => {
                mudar(i, { nome: e.target.value });
              }}
            />
            <Select
              aria-label={`Dano do golpe ${n}`}
              value={golpe.base}
              onChange={(e) => {
                mudar(i, { base: e.target.value === 'RB' ? 'RB' : 'RA' });
              }}
            >
              <option value="RA">RA</option>
              <option value="RB">RB</option>
            </Select>
            <Input
              type="number"
              aria-label={`Bônus do golpe ${n}`}
              min={-20}
              max={40}
              style={{ width: 64 }}
              value={String(golpe.bonus)}
              onChange={(e) => {
                const bonus = Math.trunc(Number(e.target.value)) || 0;
                mudar(i, { bonus: Math.min(40, Math.max(-20, bonus)) });
              }}
            />
            <Select
              aria-label={`Alcance do golpe ${n}`}
              value={golpe.alcance}
              onChange={(e) => {
                mudar(i, { alcance: e.target.value as GolpeDaAmeaca['alcance'] });
              }}
            >
              {(Object.keys(NOMES_DO_ALCANCE) as GolpeDaAmeaca['alcance'][]).map((a) => (
                <option key={a} value={a}>
                  {NOMES_DO_ALCANCE[a]}
                </option>
              ))}
            </Select>
            {golpe.alcance === 'corpo' && (
              <Input
                type="number"
                aria-label={`Quadrados do golpe ${n}`}
                title="Até quantos quadrados o golpe alcança"
                min={1}
                max={5}
                style={{ width: 56 }}
                value={String(golpe.quadrados)}
                onChange={(e) => {
                  const q = Math.trunc(Number(e.target.value)) || 1;
                  mudar(i, { quadrados: Math.min(5, Math.max(1, q)) });
                }}
              />
            )}
            <Button
              size="sm"
              variant="ghost"
              icon={<Icon name="trash" size="sm" />}
              aria-label={`Remover golpe ${golpe.nome.trim() || n}`}
              onClick={() => {
                aoMudar(golpes.filter((_, j) => j !== i));
              }}
            />
          </div>
        );
      })}
      {golpes.length < 6 && (
        <div>
          <Button
            size="sm"
            variant="secondary"
            icon={<Icon name="plus" size="sm" />}
            onClick={() => {
              aoMudar([...golpes, GOLPE_NOVO]);
            }}
          >
            Adicionar golpe
          </Button>
        </div>
      )}
    </div>
  );
}

/** Golpe sem nome fica de fora: o servidor recusaria a ficha inteira. */
export function fichaParaSalvar(ficha: FichaDeAmeaca): FichaDeAmeaca {
  if (!ficha.golpes) return ficha;
  const golpes = ficha.golpes
    .map((g) => ({ ...g, nome: g.nome.trim() }))
    .filter((g) => g.nome.length > 0);
  return { ...ficha, golpes };
}

export function CamposDeFicha({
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
              aoMudar({
                ...PRESETS_PATAMAR[pat],
                ataques: ficha.ataques ?? '',
                ...(ficha.golpes && { golpes: ficha.golpes }),
                ...(ficha.elemento && { elemento: ficha.elemento }),
              });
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

      <Field
        label="Elemento"
        help="O dano dos golpes é desse elemento: quem tem afinidade com o elemento que ele vence sofre o dobro; com a mesma afinidade, a criatura hesita na 1ª rodada (Cap. 6)."
      >
        <Select
          value={ficha.elemento ?? ''}
          onChange={(e) => {
            const resto = { ...ficha };
            delete resto.elemento;
            const id = e.target.value;
            aoMudar(
              id === ''
                ? resto
                : { ...resto, elemento: id as NonNullable<FichaDeAmeaca['elemento']> },
            );
          }}
        >
          <option value="">Nenhum (mundano)</option>
          {ELEMENTOS_OP2.map((el) => (
            <option key={el.id} value={el.id}>
              {el.nome}
            </option>
          ))}
        </Select>
      </Field>

      <div className="g2">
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

      <CamposDosGolpes
        golpes={ficha.golpes ?? []}
        aoMudar={(golpes) => {
          aoMudar({ ...ficha, golpes });
        }}
      />

      <Field
        label="Outros ataques e habilidades"
        help="O que não cabe num golpe: dano mental, dois alvos, efeitos. O mestre resolve na mão."
      >
        <Textarea
          rows={2}
          placeholder="Ex.: Sussurro (Emoção + Enganação contra Disciplina · d4+1 mental)…"
          value={ficha.ataques ?? ''}
          onChange={(e) => {
            aoMudar({ ...ficha, ataques: e.target.value });
          }}
        />
      </Field>
    </div>
  );
}

/** Blocos de texto do Escudo (Regras na mão): criar num modal, editar e remover. */
export function BlocosEditaveis({
  blocos,
  rotuloAdicionar,
  tituloModal,
  placeholderTitulo,
  placeholderTexto,
  vazio,
  aoMudar,
}: {
  blocos: readonly BlocoDoEscudo[];
  rotuloAdicionar: string;
  tituloModal: string;
  placeholderTitulo: string;
  placeholderTexto: string;
  vazio: string;
  aoMudar: (proximos: BlocoDoEscudo[]) => void;
}) {
  const [modalAberto, setModalAberto] = useState(false);
  /** O bloco em edição no modal, com o rascunho do título e do conteúdo. */
  const [edicao, setEdicao] = useState<{ id: string; titulo: string; texto: string } | null>(null);
  const [tituloNovo, setTituloNovo] = useState('');
  const [textoNovo, setTextoNovo] = useState('');
  const { confirmar, janela } = useConfirmacao();

  function salvarEdicao() {
    if (!edicao) return;
    const titulo = edicao.titulo.trim();
    if (!titulo) return;
    aoMudar(
      blocos.map((b) => (b.id === edicao.id ? { ...b, titulo, texto: edicao.texto.trim() } : b)),
    );
    setEdicao(null);
  }

  function adicionar() {
    const titulo = tituloNovo.trim() || `Bloco ${String(blocos.length + 1)}`;
    aoMudar([...blocos, { id: `blk_${Date.now().toString(36)}`, titulo, texto: textoNovo.trim() }]);
    setTituloNovo('');
    setTextoNovo('');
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
          {blocos.map((bloco) => (
            <div
              key={bloco.id}
              className="mesa-bloco card"
              style={{ padding: '10px 12px' }}
              data-busca={`regra:${bloco.id}`}
            >
              <div className="row between" style={{ gap: 8 }}>
                <b className="small">{bloco.titulo}</b>
                <div className="row" style={{ gap: 4 }}>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={`Editar ${bloco.titulo}`}
                    aria-haspopup="dialog"
                    onClick={() => {
                      setEdicao({ id: bloco.id, titulo: bloco.titulo, texto: bloco.texto });
                    }}
                  >
                    Editar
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
              {bloco.texto && (
                <p className="small muted" style={{ marginTop: 4 }}>
                  {bloco.texto}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={edicao !== null}
        title={`Editar ${blocos.find((b) => b.id === edicao?.id)?.titulo ?? ''}`}
        onClose={() => {
          setEdicao(null);
        }}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setEdicao(null);
              }}
            >
              Cancelar
            </Button>
            <Button variant="primary" disabled={!edicao?.titulo.trim()} onClick={salvarEdicao}>
              Salvar
            </Button>
          </>
        }
      >
        {edicao && (
          <div className="col" style={{ gap: 10 }}>
            <Field label="Título">
              <Input
                value={edicao.titulo}
                onChange={(e) => {
                  setEdicao({ ...edicao, titulo: e.target.value });
                }}
              />
            </Field>
            <Field label="Conteúdo">
              <Textarea
                rows={4}
                value={edicao.texto}
                onChange={(e) => {
                  setEdicao({ ...edicao, texto: e.target.value });
                }}
              />
            </Field>
          </div>
        )}
      </Modal>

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
