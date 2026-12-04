// Quadro de pistas (4.06, artboards 03 · Casos e Celular · 03): as pistas apresentadas ao grupo
// como notas de papel num quadro de cortiça. Arrastar move; clicar numa e depois em outra liga com
// barbante, e clicar de novo no par desfaz. Cada um escreve as próprias anotações. O quadro é um só
// para o grupo, salvo no servidor por caso. No celular, vira lista com "Ligada a:".
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  ligadasA,
  type AnotacaoDoQuadro,
  type OperacaoDoQuadro,
  type PistaNoQuadro,
  type PosicaoNoQuadro,
  type RespostaDoQuadro,
} from '@membrana/shared';
import { ErroDaApi, pedir } from '../../auth/api.ts';
import { useCelular } from '../../mesa/celular/useCelular.ts';
import {
  Button,
  cx,
  EmptyState,
  Field,
  Icon,
  Input,
  Modal,
  useConfirmacao,
  useToast,
  type UsoDaCarga,
} from '../../ui/index.ts';

/** Uma nota no quadro: pista apresentada ou anotação de alguém. */
type Nota =
  | { tipo: 'pista'; id: string; pista: PistaNoQuadro }
  | { tipo: 'anotacao'; id: string; anotacao: AnotacaoDoQuadro };

const limitar = (v: number) => Math.min(0.94, Math.max(0.06, v));

/** Onde a nota fica se ninguém a moveu ainda: em linhas de três, de cima para baixo. */
export function posicaoInicial(indice: number): PosicaoNoQuadro {
  return {
    x: limitar(0.18 + (indice % 3) * 0.32),
    y: limitar(0.16 + Math.floor(indice / 3) * 0.3),
  };
}

function notasDo(dados: RespostaDoQuadro): Nota[] {
  return [
    ...dados.pistas.map((pista) => ({ tipo: 'pista' as const, id: pista.id, pista })),
    ...dados.quadro.anotacoes.map((anotacao) => ({
      tipo: 'anotacao' as const,
      id: anotacao.id,
      anotacao,
    })),
  ];
}

function tituloDaNota(nota: Nota): string {
  return nota.tipo === 'pista' ? nota.pista.titulo : nota.anotacao.texto;
}

export interface QuadroProps {
  campanhaId: string;
  uso: UsoDaCarga<RespostaDoQuadro>;
  dados: RespostaDoQuadro;
  meuId: string;
  /** Nome de cada membro, para "Anotação de Marta". */
  nomes: Readonly<Record<string, string>>;
}

export function Quadro(props: QuadroProps) {
  const celular = useCelular();
  return celular ? <QuadroEmLista {...props} /> : <QuadroDeCortica {...props} />;
}

/** Manda a operação e troca o quadro pelo que o servidor devolveu. */
function useOperar(campanhaId: string, uso: UsoDaCarga<RespostaDoQuadro>) {
  const avisos = useToast();
  return async (op: OperacaoDoQuadro) => {
    try {
      const r = await pedir<RespostaDoQuadro>(
        `/api/campanhas/${encodeURIComponent(campanhaId)}/quadro`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(op),
        },
      );
      uso.mudar(() => r);
      return true;
    } catch (erro) {
      avisos.show({
        type: 'err',
        title: 'Não deu para mexer no quadro',
        text: erro instanceof ErroDaApi ? erro.message : 'Sem conexão. Tente de novo.',
      });
      uso.recarregar();
      return false;
    }
  };
}

function rotuloDaAnotacao(anotacao: AnotacaoDoQuadro, meuId: string, nomes: QuadroProps['nomes']) {
  if (anotacao.autorId === meuId) return 'Sua anotação';
  const nome = nomes[anotacao.autorId];
  return nome ? `Anotação de ${nome}` : 'Anotação';
}

/* ---------- Computador: o quadro de cortiça ---------- */

function QuadroDeCortica({ campanhaId, uso, dados, meuId, nomes }: QuadroProps) {
  const operar = useOperar(campanhaId, uso);
  const quadroRef = useRef<HTMLDivElement>(null);
  const arraste = useRef<{
    id: string;
    inicio: { x: number; y: number };
    de: PosicaoNoQuadro;
    moveu: boolean;
  } | null>(null);
  const [emArraste, setEmArraste] = useState<{ id: string; pos: PosicaoNoQuadro } | null>(null);
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [anotando, setAnotando] = useState(false);
  const [editando, setEditando] = useState<AnotacaoDoQuadro | null>(null);
  const { confirmar, janela } = useConfirmacao();

  const notas = notasDo(dados);
  const posicaoDe = (id: string, indice: number): PosicaoNoQuadro =>
    emArraste?.id === id ? emArraste.pos : (dados.quadro.posicoes[id] ?? posicaoInicial(indice));
  const posicoes = new Map(notas.map((n, i) => [n.id, posicaoDe(n.id, i)]));
  const ligacoes = dados.quadro.ligacoes.filter(([a, b]) => posicoes.has(a) && posicoes.has(b));

  function aoPressionar(e: PointerEvent<HTMLElement>, id: string, pos: PosicaoNoQuadro) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    arraste.current = { id, inicio: { x: e.clientX, y: e.clientY }, de: pos, moveu: false };
  }

  function aoMover(e: PointerEvent<HTMLElement>) {
    const a = arraste.current;
    const caixa = quadroRef.current?.getBoundingClientRect();
    if (!a || !caixa || caixa.width === 0) return;
    const dx = e.clientX - a.inicio.x;
    const dy = e.clientY - a.inicio.y;
    if (!a.moveu && Math.hypot(dx, dy) < 5) return;
    a.moveu = true;
    setEmArraste({
      id: a.id,
      pos: { x: limitar(a.de.x + dx / caixa.width), y: limitar(a.de.y + dy / caixa.height) },
    });
  }

  function aoSoltar() {
    const a = arraste.current;
    if (a?.moveu && emArraste) {
      const { pos } = emArraste;
      void operar({ tipo: 'mover', id: a.id, x: pos.x, y: pos.y }).finally(() => {
        setEmArraste(null);
      });
    }
  }

  /** Clicar escolhe; clicar em outra liga (ou desfaz); clicar na mesma solta. */
  function aoClicar(id: string) {
    if (arraste.current?.moveu) {
      arraste.current = null;
      return;
    }
    arraste.current = null;
    if (escolhida === null) {
      setEscolhida(id);
      return;
    }
    if (escolhida === id) {
      setEscolhida(null);
      return;
    }
    void operar({ tipo: 'ligar', de: escolhida, para: id });
    setEscolhida(null);
  }

  /** Pelo teclado: as setas movem a nota um pouco e salvam. */
  function aoTeclar(e: KeyboardEvent<HTMLElement>, id: string, pos: PosicaoNoQuadro) {
    const passo = 0.03;
    const delta = {
      ArrowLeft: [-passo, 0],
      ArrowRight: [passo, 0],
      ArrowUp: [0, -passo],
      ArrowDown: [0, passo],
    }[e.key];
    if (!delta) {
      if (e.key === 'Escape') setEscolhida(null);
      return;
    }
    e.preventDefault();
    void operar({
      tipo: 'mover',
      id,
      x: limitar(pos.x + (delta[0] ?? 0)),
      y: limitar(pos.y + (delta[1] ?? 0)),
    });
  }

  const n = ligacoes.length;
  const notaEscolhida = escolhida ? notas.find((x) => x.id === escolhida) : undefined;
  return (
    <div className="col quadro-aba">
      {janela}
      <div className="row between wrapx" style={{ gap: 10 }}>
        <p className="type small" role="status">
          {notaEscolhida
            ? `Agora clique em outra nota para ligar com “${tituloDaNota(notaEscolhida)}”. Clique nela de novo para soltar.`
            : 'Clique numa pista e depois em outra para ligar com barbante.'}{' '}
          <b>
            {n} {n === 1 ? 'ligação' : 'ligações'}.
          </b>
        </p>
        <Button
          size="sm"
          disabled={n === 0}
          onClick={() => void operar({ tipo: 'limparLigacoes' })}
        >
          Limpar barbantes
        </Button>
      </div>

      <div ref={quadroRef} className="quadro" role="group" aria-label="Quadro de pistas">
        <svg
          className="quadro-barbantes"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {ligacoes.map(([a, b]) => {
            const pa = posicoes.get(a);
            const pb = posicoes.get(b);
            if (!pa || !pb) return null;
            return (
              <line
                key={`${a}-${b}`}
                x1={pa.x * 100}
                y1={pa.y * 100}
                x2={pb.x * 100}
                y2={pb.y * 100}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </svg>

        {notas.length === 0 && (
          <div className="quadro-vazio">
            <EmptyState icon={<Icon name="clue" size="xl" />} title="Nenhuma pista no quadro">
              As pistas apresentadas ao grupo na mesa aparecem aqui. Enquanto isso, dá para escrever
              anotações.
            </EmptyState>
          </div>
        )}

        {notas.map((nota, i) => {
          const pos = posicaoDe(nota.id, i);
          const ligadas = ligadasA(dados.quadro, nota.id).length;
          const minha = nota.tipo === 'anotacao' && nota.anotacao.autorId === meuId;
          return (
            <div
              key={nota.id}
              className={cx(
                'quadro-nota',
                nota.tipo === 'anotacao' && 'anotacao',
                escolhida === nota.id && 'escolhida',
                emArraste?.id === nota.id && 'arrastando',
              )}
              style={{ left: `${String(pos.x * 100)}%`, top: `${String(pos.y * 100)}%` }}
            >
              <button
                type="button"
                className="quadro-nota-corpo"
                aria-pressed={escolhida === nota.id}
                aria-label={`${tituloDaNota(nota)}${ligadas > 0 ? `, ${String(ligadas)} ${ligadas === 1 ? 'ligação' : 'ligações'}` : ''}`}
                onPointerDown={(e) => {
                  aoPressionar(e, nota.id, pos);
                }}
                onPointerMove={aoMover}
                onPointerUp={aoSoltar}
                onClick={() => {
                  aoClicar(nota.id);
                }}
                onKeyDown={(e) => {
                  aoTeclar(e, nota.id, pos);
                }}
              >
                {nota.tipo === 'pista' ? (
                  <>
                    <span className="lab quadro-nota-titulo">{nota.pista.titulo}</span>
                    {nota.pista.texto && <span className="type">{nota.pista.texto}</span>}
                    {nota.pista.apresentadaPor && (
                      <span className="small quadro-nota-por">
                        Apresentada por {nota.pista.apresentadaPor}
                      </span>
                    )}
                  </>
                ) : (
                  <>
                    <span className="lab quadro-nota-titulo">
                      {rotuloDaAnotacao(nota.anotacao, meuId, nomes)}
                    </span>
                    <span className="type">{nota.anotacao.texto}</span>
                  </>
                )}
              </button>
              {minha && (
                <span className="row quadro-nota-acoes">
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Icon name="edit" size="sm" />}
                    aria-label="Editar anotação"
                    onClick={() => {
                      setEditando(nota.anotacao);
                    }}
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Icon name="trash" size="sm" />}
                    aria-label="Apagar anotação"
                    onClick={() => {
                      confirmar({
                        titulo: 'Apagar a anotação?',
                        mensagem: 'A anotação sai do quadro do caso.',
                        rotulo: 'Apagar',
                        aoConfirmar: () => operar({ tipo: 'apagarAnotacao', id: nota.id }),
                      });
                    }}
                  />
                </span>
              )}
            </div>
          );
        })}

        <Button
          size="sm"
          className="quadro-anotar"
          icon={<Icon name="plus" size="sm" />}
          onClick={() => {
            setAnotando(true);
          }}
        >
          Anotação
        </Button>
      </div>

      <TextoDaAnotacao
        aberto={anotando}
        titulo="Nova anotação"
        inicial=""
        aoFechar={() => {
          setAnotando(false);
        }}
        aoSalvar={(texto) => operar({ tipo: 'anotar', texto, ...posicaoInicial(notas.length) })}
      />
      <TextoDaAnotacao
        aberto={editando !== null}
        titulo="Editar anotação"
        inicial={editando?.texto ?? ''}
        aoFechar={() => {
          setEditando(null);
        }}
        aoSalvar={(texto) =>
          editando
            ? operar({ tipo: 'editarAnotacao', id: editando.id, texto })
            : Promise.resolve(false)
        }
      />
    </div>
  );
}

function TextoDaAnotacao({
  aberto,
  titulo,
  inicial,
  aoFechar,
  aoSalvar,
}: {
  aberto: boolean;
  titulo: string;
  inicial: string;
  aoFechar: () => void;
  aoSalvar: (texto: string) => Promise<boolean>;
}) {
  return (
    <Modal open={aberto} onClose={aoFechar} title={titulo}>
      {aberto && <FormDaAnotacao inicial={inicial} aoFechar={aoFechar} aoSalvar={aoSalvar} />}
    </Modal>
  );
}

function FormDaAnotacao({
  inicial,
  aoFechar,
  aoSalvar,
}: {
  inicial: string;
  aoFechar: () => void;
  aoSalvar: (texto: string) => Promise<boolean>;
}) {
  const [texto, setTexto] = useState(inicial);
  const [salvando, setSalvando] = useState(false);
  return (
    <form
      className="col"
      style={{ gap: 14 }}
      onSubmit={(e) => {
        e.preventDefault();
        if (!texto.trim()) return;
        setSalvando(true);
        void aoSalvar(texto.trim()).then((ok) => {
          setSalvando(false);
          if (ok) aoFechar();
        });
      }}
    >
      <Field label="O que você quer lembrar">
        <Input
          autoFocus
          maxLength={280}
          value={texto}
          placeholder="Quem troca as fitas de madrugada?"
          onChange={(e) => {
            setTexto(e.target.value);
          }}
        />
      </Field>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <Button variant="ghost" onClick={aoFechar}>
          Cancelar
        </Button>
        <Button type="submit" variant="primary" loading={salvando} disabled={!texto.trim()}>
          Salvar
        </Button>
      </div>
    </form>
  );
}

/* ---------- Celular: a lista com "Ligada a:" ---------- */

function QuadroEmLista({ dados, meuId, nomes }: QuadroProps) {
  const notas = notasDo(dados);
  const titulos = new Map(notas.map((n) => [n.id, tituloDaNota(n)]));
  return (
    <div className="col quadro-aba">
      <p className="small muted">
        No celular, as pistas viram lista. O quadro com barbantes fica no computador.
      </p>
      {notas.length === 0 ? (
        <p className="small muted">
          Nenhuma pista no quadro ainda. As pistas apresentadas ao grupo na mesa aparecem aqui.
        </p>
      ) : (
        <ul className="col quadro-lista">
          {notas.map((nota) => {
            const ligadas = ligadasA(dados.quadro, nota.id)
              .map((id) => titulos.get(id))
              .filter((t): t is string => t !== undefined);
            return (
              <li
                key={nota.id}
                className={cx(
                  'quadro-item',
                  nota.tipo === 'anotacao' && 'anotacao',
                  ligadas.length > 1 && 'central',
                )}
              >
                <span className="lab quadro-nota-titulo">
                  {nota.tipo === 'pista'
                    ? nota.pista.titulo
                    : rotuloDaAnotacao(nota.anotacao, meuId, nomes)}
                </span>
                <span className="type">
                  {nota.tipo === 'pista' ? nota.pista.texto : nota.anotacao.texto}
                </span>
                {ligadas.length > 0 && (
                  <span className="type small quadro-nota-por">Ligada a: {ligadas.join(', ')}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
