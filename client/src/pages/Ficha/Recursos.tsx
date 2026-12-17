// Coluna esquerda da ficha (artboard Ficha): atributos com o dado grande, PV e PD em caixas
// clicáveis, o Ímpeto do Executor e as habilidades da ocupação (Gambiarra). Cada mudança vai
// direto para o servidor pela fila de gravação da página.
import { useState } from 'react';
import {
  ATRIBUTOS_OP2,
  caminhoParanormalDa,
  CUSTO_DA_ACAO_EXTRA,
  ehLembrete,
  NEX_DO_PASSO,
  passosDoCaminhoParanormal,
  poderPorId,
  textoDoCustoDoPoder,
  temMenteSa,
  DT_DA_TRANSCENDENCIA,
  NEX_DA_DISCIPLINA_AO_TRANSCENDER,
  NEX_DO_LEMBRETE_DA_PERSUASAO,
  NEX_DO_PASSO_CONTRA_DANO_MENTAL,
  passosContraDanoMental,
  ELEMENTOS_OP2,
  elementoQueVence,
  IMPETO_MAXIMO,
  PERICIAS_OP2,
  custoEspecialDaBarra,
  dadoEfetivo,
  ehHabilidadePassiva,
  faces,
  habilidadesDaFicha,
  maximoDaBarraDePerfil,
  nomeDaPericia,
  nomeDoAtributo,
  recursoDoPerfil,
  ritualPorId,
  temAcaoExtraDoImpeto,
  temImpeto,
  type AtributoOp2,
  type FichaOp2,
  type Habilidade,
  type RitualOp2,
} from '@membrana/shared';
import { Button, Card, Chip, cx, Icon, MAX_CAIXAS, Meter, Modal } from '../../ui/index.ts';
import { habilidadeDisponivel, type Armados } from './extras.ts';

export function Atributos({ ficha }: { ficha: FichaOp2 }) {
  return (
    <Card pad className="col" style={{ gap: 14 }}>
      <span className="lab">Atributos</span>
      <div className="g3 ficha-atributos">
        {ATRIBUTOS_OP2.map((a) => {
          const base = ficha.atributos[a.id];
          const efetivo = dadoEfetivo(ficha, a.id);
          return (
            <div key={a.id} className="col ficha-atributo">
              <span className={cx('dz xl', efetivo)} aria-hidden="true">
                {faces(efetivo)}
              </span>
              <b className="disp">
                {a.nome}
                <span className="sr-only"> {efetivo}</span>
              </b>
              {efetivo !== base && (
                <span className="small gold">
                  {base} → {efetivo} na cena
                </span>
              )}
            </div>
          );
        })}
      </div>
      {ficha.modificadores.length > 0 && (
        <ul className="small muted ficha-modificadores">
          {ficha.modificadores.map((m, i) => (
            <li key={i}>
              {m.origem}: {nomeDoAlvo(m.alvo)} {m.passos > 0 ? '+' : '−'}
              {Math.abs(m.passos)} passo até o fim da cena.
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function nomeDoAlvo(alvo: FichaOp2['modificadores'][number]['alvo']): string {
  return ATRIBUTOS_OP2.some((a) => a.id === alvo)
    ? nomeDoAtributo(alvo as AtributoOp2)
    : nomeDaPericia(alvo as Exclude<typeof alvo, AtributoOp2>);
}

const RECURSO = {
  pv: { nome: 'PV', rotulo: 'lab red', caixas: 'boxes', perder: 'Perder', ganhar: 'Recuperar' },
  pd: { nome: 'PD', rotulo: 'lab pd', caixas: 'boxes pd', perder: 'Perder', ganhar: 'Recuperar' },
} as const;

/**
 * Uma linha de PV ou PD: clicar numa caixa marca até ela; clicar na última marcada desmarca só
 * ela. Cada caixa diz ao leitor de tela qual é e se está marcada.
 */
function LinhaDeRecurso({
  tipo,
  valor,
  max,
  podeMudar,
  aoMudar,
}: {
  tipo: keyof typeof RECURSO;
  valor: number;
  max: number;
  podeMudar: boolean;
  aoMudar: (novo: number) => void;
}) {
  const r = RECURSO[tipo];
  const atual = Math.min(Math.max(valor, 0), max);
  return (
    <div className="res-row">
      <span className={r.rotulo}>{r.nome}</span>
      {max <= MAX_CAIXAS ? (
        <div
          className={cx(r.caixas, 'ficha-caixas')}
          role="group"
          aria-label={`${r.nome}: ${String(atual)} de ${String(max)}`}
        >
          {Array.from({ length: max }, (_, i) => {
            const alvo = i + 1 === atual ? i : i + 1;
            return (
              <button
                key={i}
                type="button"
                className={cx(i >= atual && 'o')}
                aria-label={`${r.nome}, caixa ${String(i + 1)}`}
                aria-pressed={i < atual}
                disabled={!podeMudar}
                onClick={() => {
                  aoMudar(alvo);
                }}
              />
            );
          })}
        </div>
      ) : (
        <Meter value={atual} max={max} label={r.nome} kind={tipo} />
      )}
      <b aria-hidden="true">
        {atual}/{max}
      </b>
    </div>
  );
}

export function VidaESanidade({
  ficha,
  podeMudar,
  mudar,
}: {
  ficha: FichaOp2;
  podeMudar: boolean;
  mudar: (m: Partial<Pick<FichaOp2, 'pv' | 'pd'>>) => void;
}) {
  const botao = (tipo: 'pv' | 'pd', passo: 1 | -1) => {
    const r = RECURSO[tipo];
    const valor = ficha[tipo];
    const max = tipo === 'pv' ? ficha.pvMax : ficha.pdMax;
    const novo = valor + passo;
    return (
      <Button
        size="sm"
        className="grow"
        aria-label={`${passo < 0 ? r.perder : r.ganhar} 1 ${r.nome}`}
        disabled={!podeMudar || novo < 0 || novo > max}
        onClick={() => {
          mudar({ [tipo]: novo });
        }}
      >
        {passo < 0 ? '−1' : '+1'} {r.nome}
      </Button>
    );
  };
  return (
    <Card pad className="col" style={{ gap: 12 }}>
      <div className="row between">
        <span className="lab">Vida e sanidade</span>
        {podeMudar && (
          <span className="small muted ficha-dica-caixas">Clique numa caixa para marcar</span>
        )}
      </div>
      <LinhaDeRecurso
        tipo="pv"
        valor={ficha.pv}
        max={ficha.pvMax}
        podeMudar={podeMudar}
        aoMudar={(pv) => {
          mudar({ pv });
        }}
      />
      <LinhaDeRecurso
        tipo="pd"
        valor={ficha.pd}
        max={ficha.pdMax}
        podeMudar={podeMudar}
        aoMudar={(pd) => {
          mudar({ pd });
        }}
      />
      {podeMudar && (
        <div className="row wrapx" style={{ gap: 6 }}>
          {botao('pv', -1)}
          {botao('pv', 1)}
          {botao('pd', -1)}
          {botao('pd', 1)}
        </div>
      )}
    </Card>
  );
}

export function CartaoDoImpeto({
  ficha,
  armado,
  podeMudar,
  aoArmar,
  aoSubirAtributo,
  aoGastarEspecial,
  aoGastarAcaoExtra,
  aoMudarImpeto,
}: {
  ficha: FichaOp2;
  armado: boolean;
  podeMudar: boolean;
  aoArmar: (armado: boolean) => void;
  aoSubirAtributo: (atributo: AtributoOp2) => void;
  aoGastarEspecial?: () => void;
  /** Insistente nível 7 (Ímpeto transbordante): gastar 2 por uma ação importante extra. */
  aoGastarAcaoExtra?: () => void;
  aoMudarImpeto?: (novo: number) => void;
}) {
  const [escolhendo, setEscolhendo] = useState(false);
  if (!temImpeto(ficha)) return null;
  const info = recursoDoPerfil(ficha.perfil);
  const maxBarra = maximoDaBarraDePerfil(ficha);
  const custoEspecial = custoEspecialDaBarra(ficha);
  const subiu = ficha.impetoAtributo;
  const nomePerfil =
    ficha.perfil === 'executor'
      ? 'Executor'
      : ficha.perfil === 'analista'
        ? 'Analista'
        : 'Vigilante';
  const rotuloEspecial =
    ficha.perfil === 'analista'
      ? `Gastar ${String(custoEspecial)} · revelar pista`
      : `Gastar ${String(custoEspecial)} · agir fora do turno`;
  return (
    <Card pad className="col ficha-impeto" style={{ gap: 12 }}>
      <div className="row between">
        <span className="lab gold">
          {info.nome} · {nomePerfil}
        </span>
        <div className="row" style={{ gap: 6, alignItems: 'center' }}>
          <div
            className="boxes imp ficha-impeto-barra"
            role="meter"
            aria-label={info.nome}
            aria-valuemin={0}
            aria-valuemax={maxBarra}
            aria-valuenow={ficha.impeto}
          >
            {Array.from({ length: maxBarra }, (_, i) => (
              <i key={i} className={cx(i >= ficha.impeto && 'o')} />
            ))}
          </div>
          {podeMudar && aoMudarImpeto && (
            <div className="row" style={{ gap: 2 }}>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Diminuir ${info.nome}`}
                disabled={ficha.impeto <= 0}
                onClick={() => {
                  aoMudarImpeto(Math.max(0, ficha.impeto - 1));
                }}
              >
                −
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Aumentar ${info.nome}`}
                disabled={ficha.impeto >= maxBarra}
                onClick={() => {
                  aoMudarImpeto(Math.min(maxBarra, ficha.impeto + 1));
                }}
              >
                +
              </Button>
            </div>
          )}
        </div>
      </div>
      <p className="small muted">{info.descricao}</p>
      {subiu && (
        <p className="small gold">{nomeDoAtributo(subiu)} subiu um passo até o fim da cena.</p>
      )}
      {podeMudar && (
        <div className="row wrapx">
          <Button
            size="sm"
            className="grow"
            aria-pressed={armado}
            disabled={!armado && ficha.impeto < 1}
            icon={<Icon name={armado ? 'check' : 'plus'} size="sm" />}
            onClick={() => {
              aoArmar(!armado);
            }}
          >
            {armado ? 'No próximo teste · +d4' : `Gastar 1 · +d4 (${info.rotuloTeste})`}
          </Button>
          {info.podeSubirAtributo && (
            <Button
              size="sm"
              className="grow"
              disabled={ficha.impeto < IMPETO_MAXIMO || subiu !== null}
              onClick={() => {
                setEscolhendo(true);
              }}
            >
              Gastar 3 · +1 passo
            </Button>
          )}
          {aoGastarAcaoExtra && temAcaoExtraDoImpeto(ficha) && (
            <Button
              size="sm"
              className="grow"
              disabled={ficha.impeto < CUSTO_DA_ACAO_EXTRA}
              onClick={aoGastarAcaoExtra}
            >
              {`Gastar ${String(CUSTO_DA_ACAO_EXTRA)} · ação extra`}
            </Button>
          )}
          {!info.podeSubirAtributo && aoGastarEspecial && (
            <Button
              size="sm"
              className="grow"
              disabled={ficha.impeto < custoEspecial}
              onClick={aoGastarEspecial}
            >
              {rotuloEspecial}
            </Button>
          )}
        </div>
      )}
      <Modal
        open={escolhendo}
        onClose={() => {
          setEscolhendo(false);
        }}
        title="Subir um atributo"
      >
        <p className="small muted">
          Gasta 3 espaços de {info.nome}. O atributo sobe um passo até o fim da cena.
        </p>
        <div className="g3">
          {ATRIBUTOS_OP2.map((a) => (
            <Button
              key={a.id}
              onClick={() => {
                setEscolhendo(false);
                aoSubirAtributo(a.id);
              }}
            >
              {a.nome}
            </Button>
          ))}
        </div>
      </Modal>
    </Card>
  );
}

/** "+d4 em Máquinas ou Tecnologia." / "+d4 em testes de Mente. Custa 2 PD." */
export function textoDaHabilidade(hab: Habilidade): string {
  let onde: string;
  if (hab.pericias.length === PERICIAS_OP2.length) {
    onde = 'qualquer perícia';
  } else {
    const atributoTodo = ATRIBUTOS_OP2.find((a) => {
      const doAtributo = PERICIAS_OP2.filter((p) => p.atributo === a.id).map((p) => p.id);
      return (
        doAtributo.length === hab.pericias.length &&
        doAtributo.every((id) => hab.pericias.includes(id))
      );
    });
    if (atributoTodo) {
      onde = `testes de ${atributoTodo.nome}`;
    } else {
      const nomes = hab.pericias.map(nomeDaPericia);
      onde =
        nomes.length > 1
          ? `${nomes.slice(0, -1).join(', ')} ou ${String(nomes.at(-1))}`
          : String(nomes[0]);
    }
  }
  const custo = [
    hab.custo.pv ? `${String(hab.custo.pv)} PV` : '',
    hab.custo.pd ? `${String(hab.custo.pd)} PD` : '',
  ]
    .filter(Boolean)
    .join(' e ');
  return `+${hab.dado} em ${onde}.${custo ? ` Custa ${custo}.` : ''}${hab.condicao ? ` ${hab.condicao}` : ''}`;
}

export function CartoesDeHabilidade({
  ficha,
  armados,
  podeMudar,
  aoArmar,
}: {
  ficha: FichaOp2;
  armados: Armados;
  podeMudar: boolean;
  aoArmar: (habilidade: string, armada: boolean) => void;
}) {
  return habilidadesDaFicha(ficha).map((hab) => {
    const passiva = ehHabilidadePassiva(hab);
    const usada = hab.limite === 'cena' && ficha.usadasNaCena.includes(hab.id);
    const disponivel = habilidadeDisponivel(ficha, hab);
    const armada = passiva || (disponivel && armados.habilidades.includes(hab.id));
    const situacao = usada ? 'usada' : disponivel ? 'disponível' : 'sem PV ou PD';
    return (
      <Card key={hab.id} pad className="col" style={{ gap: 10 }}>
        <div className="row between">
          <span className="lab">{hab.nome}</span>
          {passiva ? (
            <Chip status="online">Sempre ativa</Chip>
          ) : (
            <Chip>{hab.limite === 'cena' ? `1 por cena · ${situacao}` : situacao}</Chip>
          )}
        </div>
        <p className="small muted">{textoDaHabilidade(hab)}</p>
        {podeMudar && !passiva && (
          <Button
            size="sm"
            aria-pressed={armada}
            disabled={!disponivel}
            icon={<Icon name={armada ? 'check' : 'plus'} size="sm" />}
            onClick={() => {
              aoArmar(hab.id, !armada);
            }}
          >
            {armada ? `${hab.nome} no próximo teste` : 'Usar no próximo teste'}
          </Button>
        )}
      </Card>
    );
  });
}

const nomeDoElemento = (id: string) => ELEMENTOS_OP2.find((e) => e.id === id)?.nome ?? id;

/** A afinidade com um elemento (Cap. 6): os benefícios, os custos e o +1 passo em Ocultismo. */
export function CartaoDaAfinidade({
  ficha,
  armada,
  podeMudar,
  aoArmar,
}: {
  ficha: FichaOp2;
  armada: boolean;
  podeMudar: boolean;
  aoArmar: (armada: boolean) => void;
}) {
  if (ficha.afinidade === null) return null;
  const nome = nomeDoElemento(ficha.afinidade);
  const vence = elementoQueVence(ficha.afinidade);
  return (
    <Card pad className="col" style={{ gap: 10 }} aria-label="Afinidade">
      <div className="row between">
        <span className="lab">Afinidade</span>
        <Chip>{nome}</Chip>
      </div>
      <p className="small muted">
        Rituais de {nome}: −1 PD (mínimo 1) e sem componentes. Criaturas de {nome} hesitam na 1ª
        rodada.
        {vence &&
          ` Rituais de ${nomeDoElemento(vence)}: +1 PD; o dano de ${nomeDoElemento(vence)} dobra.`}
      </p>
      {podeMudar && (
        <Button
          size="sm"
          aria-pressed={armada}
          icon={<Icon name={armada ? 'check' : 'plus'} size="sm" />}
          onClick={() => {
            aoArmar(!armada);
          }}
        >
          {armada ? 'Afinidade no próximo Ocultismo' : '+1 passo em Ocultismo sobre ' + nome}
        </Button>
      )}
    </Card>
  );
}

/**
 * O caminho paranormal (Cap. 5): os passos tomados, com o NEX de cada um, o que o app aplica e o
 * que fica de lembrete; com Mente sã, o botão do +1 passo na próxima Disciplina.
 */
export function CartaoDoCaminhoParanormal({
  ficha,
  armada,
  podeMudar,
  aoArmar,
}: {
  ficha: FichaOp2;
  armada: boolean;
  podeMudar: boolean;
  aoArmar: (armada: boolean) => void;
}) {
  const caminho = caminhoParanormalDa(ficha);
  if (!caminho || ficha.caminhoParanormal === null) return null;
  const id = ficha.caminhoParanormal;
  return (
    <Card pad className="col" style={{ gap: 10 }} aria-label="Caminho paranormal">
      <div className="row between">
        <span className="lab">Caminho paranormal</span>
        <Chip>{caminho.nome}</Chip>
      </div>
      <ul className="col small" style={{ gap: 6, margin: 0, paddingLeft: 18 }}>
        {passosDoCaminhoParanormal(ficha).map((p) => (
          <li key={p.passo}>
            <b>
              {p.passo}º passo (NEX {NEX_DO_PASSO[p.passo]}) · {p.nome}.
            </b>{' '}
            {p.regra}
            {ehLembrete(id, p.passo) && <span className="muted"> Lembrete: a mesa aplica.</span>}
          </li>
        ))}
      </ul>
      {podeMudar && temMenteSa(ficha) && (
        <Button
          size="sm"
          aria-pressed={armada}
          icon={<Icon name={armada ? 'check' : 'plus'} size="sm" />}
          onClick={() => {
            aoArmar(!armada);
          }}
        >
          {armada
            ? 'Contra dano mental na próxima Disciplina'
            : textoDoPassoContraDanoMental(ficha)}
        </Button>
      )}
    </Card>
  );
}

/** "+1 passo em Disciplina (Mente sã)", "+2 passos em Disciplina (Mente sã e NEX 7)". */
function textoDoPassoContraDanoMental(ficha: FichaOp2): string {
  const passos = passosContraDanoMental(ficha);
  const n = passos.length;
  return `+${String(n)} ${n > 1 ? 'passos' : 'passo'} em Disciplina (${passos.map((p) => p.origem).join(' e ')})`;
}

/**
 * O preço do NEX (Cap. 5): o lembrete da Persuasão (NEX 3), a Disciplina DT 10 de cada
 * transcendência (NEX 5, com o botão que rola as pendentes) e o passo contra dano mental (NEX 7).
 */
export function CartaoDoPrecoDoNex({
  ficha,
  armada,
  podeMudar,
  aoArmar,
  aoTranscender,
}: {
  ficha: FichaOp2;
  armada: boolean;
  podeMudar: boolean;
  aoArmar: (armada: boolean) => void;
  aoTranscender: () => void;
}) {
  const pendentes = ficha.disciplinasDoNex;
  if (ficha.nex < NEX_DO_LEMBRETE_DA_PERSUASAO && pendentes === 0 && ficha.pdPerdidoNoNex === 0) {
    return null;
  }
  const dt = String(DT_DA_TRANSCENDENCIA);
  const passoDoNex = ficha.nex >= NEX_DO_PASSO_CONTRA_DANO_MENTAL;
  return (
    <Card pad className="col" style={{ gap: 10 }} aria-label="Preço do NEX">
      <div className="row between">
        <span className="lab">Preço do NEX</span>
        <Chip>NEX {ficha.nex}</Chip>
      </div>
      <ul className="col small" style={{ gap: 6, margin: 0, paddingLeft: 18 }}>
        {ficha.nex >= NEX_DO_LEMBRETE_DA_PERSUASAO && (
          <li>
            −1 passo em Persuasão com quem não conhece o paranormal.{' '}
            <span className="muted">Lembrete: a mesa aplica.</span>
          </li>
        )}
        {(ficha.nex >= NEX_DA_DISCIPLINA_AO_TRANSCENDER || pendentes > 0) && (
          <li>Cada transcendência nova pede Disciplina DT {dt}; se falhar, perde d4 PD máximos.</li>
        )}
        {ficha.pdPerdidoNoNex > 0 && (
          <li>PD máximos perdidos ao transcender: {ficha.pdPerdidoNoNex}.</li>
        )}
        {passoDoNex && <li>+1 passo em Disciplina contra dano mental.</li>}
      </ul>
      {pendentes > 0 && (
        <div className="row between wrapx" style={{ gap: 8 }}>
          <span className="small">
            <b>{pendentes}</b> {pendentes > 1 ? 'Disciplinas pendentes' : 'Disciplina pendente'}
          </span>
          {podeMudar && (
            <Button
              size="sm"
              variant="primary"
              icon={<Icon name="dice" size="sm" />}
              onClick={aoTranscender}
            >
              Testar Disciplina DT {dt}
            </Button>
          )}
        </div>
      )}
      {podeMudar && passoDoNex && !temMenteSa(ficha) && (
        <Button
          size="sm"
          aria-pressed={armada}
          icon={<Icon name={armada ? 'check' : 'plus'} size="sm" />}
          onClick={() => {
            aoArmar(!armada);
          }}
        >
          {armada
            ? 'Contra dano mental na próxima Disciplina'
            : textoDoPassoContraDanoMental(ficha)}
        </Button>
      )}
    </Card>
  );
}

/** Os poderes paranormais do personagem (Cap. 6): o custo (com a Sobrecarga) e o efeito, do livro. */
export function CartaoDosPoderes({ ficha }: { ficha: FichaOp2 }) {
  const poderes = ficha.poderes.flatMap((id) => {
    const p = poderPorId(id);
    return p ? [p] : [];
  });
  if (poderes.length === 0) return null;
  return (
    <Card pad className="col" style={{ gap: 10 }} aria-label="Poderes paranormais">
      <span className="lab">Poderes paranormais</span>
      <ul className="col small" style={{ gap: 6, margin: 0, paddingLeft: 18 }}>
        {poderes.map((p) => (
          <li key={p.id}>
            <b>
              {p.nome} ({textoDoCustoDoPoder(ficha, p)}).
            </b>{' '}
            {p.efeito}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Os rituais que o personagem conhece (issue 236): o uso, o efeito e a forma ampliada, do livro. */
export function CartaoDosRituais({ ficha }: { ficha: FichaOp2 }) {
  const rituais = ficha.rituais.map(ritualPorId).filter((r): r is RitualOp2 => r !== undefined);
  if (rituais.length === 0) return null;
  return (
    <Card pad className="col" style={{ gap: 10 }} aria-label="Rituais">
      <span className="lab">Rituais</span>
      {rituais.map((r) => (
        <div key={r.id} className="col" style={{ gap: 2 }}>
          <b>{r.nome}</b>
          <span className="small muted">{r.uso}</span>
          <span className="small">{r.efeito}</span>
          <span className="small muted">Ampliado: {r.ampliado}</span>
        </div>
      ))}
    </Card>
  );
}
