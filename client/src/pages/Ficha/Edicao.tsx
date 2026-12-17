// Edição da ficha de Ordem Paranormal II, com todos os campos numa página (RF-08) e os avisos
// RF-09. Usada pela ficha em branco (#44) e pelo modo de edição da tela Ficha (#47). Erros (como PV acima do máximo) bloqueiam salvar, aparecem no campo e levam o
// foco até ele; avisos da regra de criação não bloqueiam. O rascunho é separado do estado salvo:
// Cancelar descarta.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  ATRIBUTOS_OP2,
  CAMINHOS_PARANORMAIS_OP2,
  DADOS,
  ELEMENTOS_DOS_COMPONENTES,
  ELEMENTOS_OP2,
  MARCAS_OP2,
  NEX_DA_AFINIDADE,
  NEX_DO_PASSO,
  NEX_DO_PODER_III,
  PODERES_PARANORMAIS_OP2,
  faltaParaOPoder,
  poderPorId,
  type ElementoDosComponentes,
  OCUPACOES_OP2,
  PERFIS_OP2,
  PERICIAS_OP2,
  RITUAIS_OP2,
  avisosDaCriacao,
  caminhosDoPerfil,
  esquemaFichaOp2,
  habilidadesDoCaminho,
  limiteDeRituais,
  maximosDeRecursos,
  nexMinimoDoRitual,
  ocupacaoConhecida,
  passosDoCaminhoParanormal,
  type CaminhoDePerfilId,
  type CaminhoParanormalId,
  type Dado,
  type FichaOp2,
  type PerfilOp2,
} from '@membrana/shared';
import { NOME_DO_PERFIL } from '../../personagens/formatos.ts';
import {
  Banner,
  Button,
  Card,
  Checkbox,
  cx,
  Field,
  Icon,
  Input,
  ModoDados,
  Select,
  Textarea,
} from '../../ui/index.ts';
import './ficha.css';

/**
 * Os rituais que o personagem conhece (issue 236, Cap. 6 "Aprender"): só os que o NEX alcança, até a
 * face do dado de Mente. Os que já estão na ficha aparecem sempre, para dar para tirar.
 */
function CampoDosRituais({
  ficha,
  erro,
  mudar,
  children,
}: {
  ficha: Pick<FichaOp2, 'nex' | 'atributos' | 'rituais'>;
  erro: string | undefined;
  mudar: (rituais: string[]) => void;
  /** O campo do NEX, no topo do cartão. */
  children: ReactNode;
}) {
  const limite = limiteDeRituais(ficha);
  const cheio = ficha.rituais.length >= limite;
  const visiveis = RITUAIS_OP2.filter(
    (r) => ficha.rituais.includes(r.id) || nexMinimoDoRitual(r) <= ficha.nex,
  );
  return (
    <Card pad className="col">
      <div className="row between">
        <h2 className="h3">Rituais</h2>
        <span className="small muted">
          {ficha.rituais.length} de {limite}
        </span>
      </div>
      {children}
      {visiveis.length === 0 ? (
        <span className="help">Sem NEX, o personagem ainda não conhece rituais.</span>
      ) : (
        <fieldset className="col ficha-marcas">
          <legend className="flabel">
            Rituais conhecidos (até a face do dado de Mente; o círculo depende do NEX)
          </legend>
          {visiveis.map((r) => {
            const conhece = ficha.rituais.includes(r.id);
            return (
              <Checkbox
                key={r.id}
                checked={conhece}
                disabled={!conhece && cheio}
                onChange={(e) => {
                  mudar(
                    e.target.checked
                      ? [...ficha.rituais, r.id]
                      : ficha.rituais.filter((x) => x !== r.id),
                  );
                }}
                label={
                  <span>
                    <b>{r.nome}</b> · {r.uso}
                  </span>
                }
              />
            );
          })}
        </fieldset>
      )}
      {erro && <span className="ferr">{erro}</span>}
    </Card>
  );
}

/**
 * Os poderes paranormais (Cap. 6): os 12, por elemento. O II pede o I; o III pede o II e NEX 3.
 * Tirar um poder tira também os que dependem dele.
 */
function CampoDosPoderes({
  ficha,
  erro,
  mudar,
}: {
  ficha: Pick<FichaOp2, 'nex' | 'poderes'>;
  erro: string | undefined;
  mudar: (poderes: string[]) => void;
}) {
  return (
    <Card pad className="col">
      <h2 className="h3">Poderes paranormais</h2>
      <span className="help">
        Aprendidos ao Transcender (o Ocultista pode começar com um poder I). O II de um elemento
        exige o I; o III exige o II e NEX {NEX_DO_PODER_III}.
      </span>
      <fieldset className="col ficha-marcas">
        <legend className="flabel">Poderes</legend>
        {PODERES_PARANORMAIS_OP2.map((p) => {
          const tem = ficha.poderes.includes(p.id);
          const falta = faltaParaOPoder(ficha, p);
          return (
            <Checkbox
              key={p.id}
              checked={tem}
              disabled={!tem && falta !== null}
              title={falta ?? undefined}
              onChange={(e) => {
                if (e.target.checked) {
                  mudar([...ficha.poderes, p.id]);
                  return;
                }
                // Sem o grau anterior, os de cima do mesmo elemento saem junto.
                mudar(
                  ficha.poderes.filter((id) => {
                    const outro = poderPorId(id);
                    return (
                      id !== p.id &&
                      !(outro && outro.elemento === p.elemento && outro.grau > p.grau)
                    );
                  }),
                );
              }}
              label={
                <span>
                  <b>
                    {'I'.repeat(p.grau)} · {p.nome}
                  </b>{' '}
                  ({ELEMENTOS_OP2.find((e) => e.id === p.elemento)?.nome}) · {p.custo}
                </span>
              }
            />
          );
        })}
      </fieldset>
      {erro && <span className="ferr">{erro}</span>}
    </Card>
  );
}

function CampoOcupacao({
  valor,
  erro,
  aoMudar,
}: {
  valor: string;
  erro: string | undefined;
  aoMudar: (novo: string) => void;
}) {
  const [aberto, setAberto] = useState(false);
  const [focoIdx, setFocoIdx] = useState(-1);
  const raizRef = useRef<HTMLDivElement>(null);
  const listaId = useId();

  const termo = valor.trim().toLowerCase();
  const opcoes = termo
    ? OCUPACOES_OP2.filter(
        (o) => o.nome.toLowerCase().includes(termo) || o.habilidade.toLowerCase().includes(termo),
      )
    : OCUPACOES_OP2;
  const mostrar = aberto && opcoes.length > 0;

  useEffect(() => {
    if (!aberto) return;
    function aoClicarFora(e: MouseEvent) {
      if (raizRef.current && !raizRef.current.contains(e.target as Node)) {
        setAberto(false);
      }
    }
    document.addEventListener('mousedown', aoClicarFora);
    return () => {
      document.removeEventListener('mousedown', aoClicarFora);
    };
  }, [aberto]);

  function escolher(nome: string) {
    aoMudar(nome);
    setAberto(false);
    setFocoIdx(-1);
  }

  return (
    <div ref={raizRef} className="ocupacao-combo">
      <Field label="Ocupação" error={erro} help="Conhecidas trazem habilidade.">
        <div className="ocupacao-input-wrap">
          <Input
            value={valor}
            maxLength={40}
            role="combobox"
            aria-expanded={mostrar}
            aria-controls={listaId}
            aria-autocomplete="list"
            placeholder="Escolha ou digite…"
            onFocus={() => {
              setAberto(true);
              setFocoIdx(-1);
            }}
            onChange={(e) => {
              aoMudar(e.target.value);
              setAberto(true);
              setFocoIdx(-1);
            }}
            onKeyDown={(e) => {
              if (!mostrar) {
                if (e.key === 'ArrowDown') {
                  setAberto(true);
                  setFocoIdx(0);
                  e.preventDefault();
                }
                return;
              }
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setFocoIdx((i) => (i + 1) % opcoes.length);
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setFocoIdx((i) => (i <= 0 ? opcoes.length - 1 : i - 1));
              } else if (e.key === 'Enter' && focoIdx >= 0 && opcoes[focoIdx]) {
                e.preventDefault();
                escolher(opcoes[focoIdx].nome);
              } else if (e.key === 'Escape') {
                setAberto(false);
              }
            }}
          />
          <button
            type="button"
            className="ocupacao-toggle"
            aria-label={aberto ? 'Fechar lista de ocupações' : 'Abrir lista de ocupações'}
            tabIndex={-1}
            onClick={() => {
              setAberto((v) => !v);
            }}
          >
            <span
              style={{
                display: 'inline-flex',
                transform: aberto ? 'rotate(180deg)' : undefined,
              }}
            >
              <Icon name="down" size="sm" />
            </span>
          </button>
        </div>
      </Field>

      {mostrar && (
        <ul id={listaId} className="ocupacao-menu" role="listbox" aria-label="Ocupações">
          {opcoes.map((o, i) => {
            const selecionada = o.nome.toLowerCase() === termo;
            return (
              <li
                key={o.id}
                role="option"
                aria-selected={selecionada}
                className={cx(
                  'ocupacao-opcao',
                  selecionada && 'selecionada',
                  i === focoIdx && 'foco',
                )}
                onMouseDown={(e) => {
                  e.preventDefault();
                  escolher(o.nome);
                }}
              >
                <span className="ocupacao-opcao-nome">{o.nome}</span>
                <span className="ocupacao-opcao-hab">{o.habilidade}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Os campos como a tela os edita: números ainda como texto, do jeito que a pessoa digitou. */
type CampoNumerico = 'nivel' | 'idade' | 'pv' | 'pvMax' | 'pd' | 'pdMax' | 'nex' | 'ganhosEmPv';
export type FormDaFicha = Omit<FichaOp2, CampoNumerico> & Record<CampoNumerico, string>;

export function paraForm(ficha: FichaOp2): FormDaFicha {
  return {
    ...ficha,
    nivel: String(ficha.nivel),
    idade: ficha.idade === null ? '' : String(ficha.idade),
    pv: String(ficha.pv),
    pvMax: String(ficha.pvMax),
    pd: String(ficha.pd),
    pdMax: String(ficha.pdMax),
    nex: String(ficha.nex),
    ganhosEmPv: String(ficha.ganhosEmPv),
  };
}

const numero = (texto: string) => (texto.trim() === '' ? Number.NaN : Number(texto));

/** O objeto que vai para o schema (e para o servidor). */
export function daForm(f: FormDaFicha): FichaOp2 {
  return {
    ...f,
    nivel: numero(f.nivel),
    idade: f.idade.trim() === '' ? null : numero(f.idade),
    pv: numero(f.pv),
    pvMax: numero(f.pvMax),
    pd: numero(f.pd),
    pdMax: numero(f.pdMax),
    nex: numero(f.nex),
    ganhosEmPv: numero(f.ganhosEmPv),
  };
}

/** Erros por campo ("pericias.luta" → mensagem), com as mesmas regras do servidor. */
export function errosDaFicha(f: FormDaFicha): Record<string, string> {
  const resultado = esquemaFichaOp2.safeParse(daForm(f));
  if (resultado.success) return {};
  const erros: Record<string, string> = {};
  for (const p of resultado.error.issues) erros[p.path.join('.') || '_'] ??= p.message;
  return erros;
}

/** Quantos campos mudaram desde o estado salvo (cada atributo e perícia conta um). */
export function contarMudancas(atual: FormDaFicha, salvo: FormDaFicha): number {
  let n = 0;
  for (const chave of Object.keys(salvo) as (keyof FormDaFicha)[]) {
    if (chave === 'atributos' || chave === 'pericias') {
      const a = atual[chave] as Record<string, Dado>;
      const s = salvo[chave] as Record<string, Dado>;
      n += Object.keys(s).filter((k) => a[k] !== s[k]).length;
    } else if (JSON.stringify(atual[chave]) !== JSON.stringify(salvo[chave])) n += 1;
  }
  return n;
}

/**
 * Escolher o dado de um atributo ou perícia: as cinco opções à vista, um clique só (em vez de abrir
 * uma lista). São rádios de verdade: setas do teclado trocam o dado.
 */
function SeletorDeDado({
  rotulo,
  valor,
  aviso,
  mudar,
}: {
  rotulo: string;
  valor: Dado;
  aviso: string | undefined;
  mudar: (d: Dado) => void;
}) {
  const id = useId();
  return (
    <div className="field ficha-dado">
      <span className="flabel" id={`${id}-r`}>
        {rotulo}
      </span>
      <div className="dado-escolha" role="radiogroup" aria-labelledby={`${id}-r`}>
        {DADOS.map((d) => (
          <label key={d} className={cx('dado-opcao', d === valor && 'on')}>
            <input
              type="radio"
              name={id}
              value={d}
              checked={d === valor}
              onChange={() => {
                mudar(d);
              }}
            />
            {d}
          </label>
        ))}
      </div>
      {aviso && (
        <span className="fwarn">
          <Icon name="alert" size="sm" />
          {aviso}
        </span>
      )}
    </div>
  );
}

export interface EdicaoProps {
  /** A ficha salva (ou a de partida, na ficha em branco). */
  inicial: FichaOp2;
  /** "Editando a ficha de Davi", "Ficha em branco". */
  titulo: ReactNode;
  /** Etiquetas acima do nome: caso, sistema. */
  contexto?: ReactNode;
  rotuloDeSalvar: string;
  salvando: boolean;
  /** Erros que o servidor devolveu, por campo da ficha ("pv", "pericias.luta"). */
  errosDoServidor?: Record<string, string>;
  falha?: string | null;
  aoCancelar: () => void;
  aoSalvar: (ficha: FichaOp2) => void;
  /** Terceira coluna, ao lado das perícias: o aviso de testes pausados na tela Ficha. */
  lateral?: ReactNode;
  /** A regra do caso: sem ela, os dados físicos ficam de fora (RF-83). */
  permitirFisico?: boolean;
  /** O mestre do caso: troca a afinidade já escolhida (a do jogador é permanente). */
  mestre?: boolean;
}

const SEM_ERROS: Record<string, string> = {};

/** Leva o foco ao primeiro campo com erro, depois de a tela mostrar os erros. */
function focarPrimeiroErro() {
  requestAnimationFrame(() => {
    document.querySelector<HTMLElement>('.ficha-edicao [aria-invalid="true"]')?.focus();
  });
}

export function EdicaoDaFicha({
  inicial,
  titulo,
  contexto,
  rotuloDeSalvar,
  salvando,
  errosDoServidor = SEM_ERROS,
  falha,
  aoCancelar,
  aoSalvar,
  lateral,
  permitirFisico = true,
  mestre = false,
}: EdicaoProps) {
  const [salvo] = useState(() => paraForm(inicial));
  const [f, setF] = useState<FormDaFicha>(salvo);
  const [tentou, setTentou] = useState(false);
  const [mexidos, setMexidos] = useState<ReadonlySet<string>>(() => new Set());
  // Erros do servidor valem até a pessoa mexer no campo; uma resposta nova recomeça a conta.
  const [doServidor, setDoServidor] = useState(errosDoServidor);
  const [mexidosDepois, setMexidosDepois] = useState<ReadonlySet<string>>(() => new Set());
  if (doServidor !== errosDoServidor) {
    setDoServidor(errosDoServidor);
    setMexidosDepois(new Set());
  }
  // Erro novo do servidor: o foco vai para o campo, como nos erros da própria tela.
  useEffect(() => {
    if (Object.keys(errosDoServidor).length > 0) focarPrimeiroErro();
  }, [errosDoServidor]);
  const servidorAinda = Object.fromEntries(
    Object.entries(errosDoServidor).filter(([c]) => !mexidosDepois.has(c.split('.')[0] ?? c)),
  );

  const erros = { ...errosDaFicha(f), ...servidorAinda };
  const avisos = avisosDaCriacao(daForm(f));
  const avisoDe = (campo: string) => avisos.find((a) => a.campo === campo)?.mensagem;
  const avisosGerais = avisos.filter((a) => a.campo === 'atributos' || a.campo === 'pericias');
  const mudancas = contarMudancas(f, salvo);
  const erro = (campo: string) =>
    tentou || mexidos.has(campo.split('.')[0] ?? campo) || campo in servidorAinda
      ? erros[campo]
      : undefined;

  function mudar(m: Partial<FormDaFicha>) {
    setF((atual) => ({ ...atual, ...m }));
    setMexidos((s) => new Set([...s, ...Object.keys(m)]));
    setMexidosDepois((s) => new Set([...s, ...Object.keys(m)]));
  }

  function recalcular() {
    const { pvMax, pdMax } = maximosDeRecursos(f.atributos, {
      nivel: Number(f.nivel) || 1,
      ocupacao: f.ocupacao,
      ajustePvPd: f.ajustePvPd,
      ganhosEmPv: Number(f.ganhosEmPv) || 0,
      nex: Number(f.nex) || 0,
      // O preço do NEX: os PD máximos perdidos ao transcender não voltam no recálculo.
      pdPerdidoNoNex: f.pdPerdidoNoNex,
      // Casca grossa (Tropa de choque, nível 4): +4 PV máximos e +1 por nível acima.
      caminho: f.caminho,
    });
    mudar({ pv: String(pvMax), pvMax: String(pvMax), pd: String(pdMax), pdMax: String(pdMax) });
  }

  function salvar() {
    setTentou(true);
    if (Object.keys(erros).length > 0) {
      focarPrimeiroErro();
      return;
    }
    aoSalvar(daForm(f));
  }

  const texto = (campo: 'nome' | 'origem' | CampoNumerico, rotulo: string, extra: object = {}) => (
    <Field label={rotulo} error={erro(campo)}>
      <Input
        value={f[campo]}
        onChange={(e) => {
          mudar({ [campo]: e.target.value });
        }}
        {...extra}
      />
    </Field>
  );
  const inteiro = (campo: CampoNumerico, rotulo: string, min = 0) =>
    texto(campo, rotulo, { type: 'number', inputMode: 'numeric', min });

  const totalDeErros = tentou ? Object.keys(erros).length : 0;
  const especializacao = ocupacaoConhecida(f.ocupacao)?.especializacao;

  return (
    <form
      className="col ficha-edicao"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        salvar();
      }}
    >
      <div className="ficha-barra" role="region" aria-label="Edição da ficha">
        <div className="wrap row between wrapx">
          <span className="row" style={{ gap: 10 }}>
            <Icon name="edit" size="sm" />
            <b>{titulo}</b>
            <span className="small muted" aria-live="polite">
              {mudancas === 1 ? '1 mudança' : `${String(mudancas)} mudanças`}
              {avisos.length > 0 &&
                ` · ${avisos.length === 1 ? '1 aviso' : `${String(avisos.length)} avisos`}`}
              {totalDeErros > 0 &&
                ` · ${totalDeErros === 1 ? '1 erro' : `${String(totalDeErros)} erros`}`}
            </span>
          </span>
          <span className="row">
            <Button variant="ghost" onClick={aoCancelar}>
              Cancelar
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={salvando}
              icon={<Icon name="check" size="sm" />}
            >
              {rotuloDeSalvar}
            </Button>
          </span>
        </div>
      </div>

      <div className="wrap col ficha-corpo">
        {falha && <Banner tone="err">{falha}</Banner>}
        {totalDeErros > 0 && (
          <Banner tone="err">
            {totalDeErros === 1
              ? 'Corrija 1 campo para salvar.'
              : `Corrija ${String(totalDeErros)} campos para salvar.`}
          </Banner>
        )}

        <Card pad className="col">
          {contexto}
          <div className="g3">
            {texto('nome', 'Nome', { maxLength: 60, className: 'ficha-nome' })}
            <CampoOcupacao
              valor={f.ocupacao}
              erro={erro('ocupacao')}
              aoMudar={(ocupacao) => {
                mudar({ ocupacao });
              }}
            />
            <Field label="Perfil" error={erro('perfil')}>
              <Select
                value={f.perfil}
                onChange={(e) => {
                  // O caminho é do perfil: trocar de perfil deixa o personagem sem caminho.
                  mudar({ perfil: e.target.value as PerfilOp2, caminho: null });
                }}
              >
                {PERFIS_OP2.map((p) => (
                  <option key={p} value={p}>
                    {NOME_DO_PERFIL[p]}
                  </option>
                ))}
              </Select>
            </Field>
            {inteiro('nivel', 'Nível', 1)}
            {inteiro('idade', 'Idade (opcional)')}
            {texto('origem', 'Origem', { maxLength: 60 })}
          </div>
        </Card>

        <div className={cx('ficha-grade', lateral !== undefined && 'com-lateral')}>
          <div className="col ficha-coluna">
            <Card pad className="col">
              <h2 className="h3">Atributos</h2>
              <div className="col">
                {ATRIBUTOS_OP2.map((a) => (
                  <SeletorDeDado
                    key={a.id}
                    rotulo={a.nome}
                    valor={f.atributos[a.id]}
                    aviso={avisoDe(`atributos.${a.id}`)}
                    mudar={(d) => {
                      mudar({ atributos: { ...f.atributos, [a.id]: d } });
                    }}
                  />
                ))}
              </div>
            </Card>

            <Card pad className="col">
              <div className="row between">
                <h2 className="h3">Vida e sanidade</h2>
                <Button size="sm" variant="ghost" onClick={recalcular}>
                  Recalcular pelos atributos
                </Button>
              </div>
              <div className="g2">
                {inteiro('pv', 'PV atual')}
                {inteiro('pvMax', 'PV máximo', 1)}
                {inteiro('pd', 'PD atual')}
                {inteiro('pdMax', 'PD máximo', 1)}
              </div>
              {/* Com escolha feita, o campo fica à vista mesmo no nível 1, para o erro aparecer. */}
              {((Number(f.nivel) || 1) > 1 || Number(f.ganhosEmPv) > 0) && (
                <div className="col" style={{ gap: 4 }}>
                  {inteiro('ganhosEmPv', 'Níveis com +2 em PV')}
                  <span className="help">
                    Cada nível acima do 1 dá +2 em PV ou em PD, à escolha; os outros níveis vão para
                    o PD. Nos níveis em que transcendeu (o NEX subiu), não há os +2.
                  </span>
                </div>
              )}
            </Card>

            <Card pad className="col">
              <h2 className="h3">Especialização, caminho e marcas</h2>
              <Checkbox
                checked={f.especializado}
                onChange={(e) => {
                  mudar({ especializado: e.target.checked });
                }}
                label={
                  especializacao
                    ? `Especializado: ${especializacao.nome}`
                    : 'Especializado (opção Especializar, a partir do nível 3)'
                }
              />
              {especializacao && f.especializado && (
                <span className="help">{especializacao.regra}</span>
              )}
              <Field
                label="Caminho de perfil"
                error={erro('caminho')}
                help={
                  f.caminho === null
                    ? 'A opção Caminho, no nível 4; nos níveis 7 e 10, a habilidade seguinte.'
                    : undefined
                }
              >
                <Select
                  value={f.caminho ?? ''}
                  // Antes do nível 4 não há caminho a escolher; um já marcado ainda pode sair.
                  disabled={f.caminho === null && !(numero(f.nivel) >= 4)}
                  onChange={(e) => {
                    const id = e.target.value;
                    mudar({ caminho: id === '' ? null : (id as CaminhoDePerfilId) });
                  }}
                >
                  <option value="">Nenhum</option>
                  {caminhosDoPerfil(f.perfil).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}: {c.resumo.charAt(0).toLowerCase() + c.resumo.slice(1)}
                    </option>
                  ))}
                </Select>
              </Field>
              {f.caminho !== null && (
                <ul className="help col">
                  {habilidadesDoCaminho(f.caminho, numero(f.nivel)).map((h) => (
                    <li key={h.nome}>
                      <b>
                        {String(h.nivel)} · {h.nome}.
                      </b>{' '}
                      {h.regra}
                    </li>
                  ))}
                </ul>
              )}
              <Field
                label="Caminho paranormal"
                error={erro('caminhoParanormal')}
                help={
                  f.caminhoParanormal === null
                    ? `Escolhido ao Transcender, com NEX ${String(NEX_DO_PASSO[1])}+. Um só, junto com o de perfil.`
                    : undefined
                }
              >
                <Select
                  value={f.caminhoParanormal ?? ''}
                  disabled={f.caminhoParanormal === null && !(numero(f.nex) >= NEX_DO_PASSO[1])}
                  onChange={(e) => {
                    const id = e.target.value;
                    mudar(
                      id === ''
                        ? { caminhoParanormal: null, passosParanormais: 0 }
                        : {
                            caminhoParanormal: id as CaminhoParanormalId,
                            passosParanormais: Math.max(1, f.passosParanormais),
                          },
                    );
                  }}
                >
                  <option value="">Nenhum</option>
                  {CAMINHOS_PARANORMAIS_OP2.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}: {c.resumo.charAt(0).toLowerCase() + c.resumo.slice(1)}
                    </option>
                  ))}
                </Select>
              </Field>
              {f.caminhoParanormal !== null && (
                <>
                  <Field
                    label="Passos do caminho paranormal"
                    error={erro('passosParanormais')}
                    help="Cada passo custa uma escolha de Transcender."
                  >
                    <Select
                      value={String(f.passosParanormais)}
                      onChange={(e) => {
                        mudar({ passosParanormais: Number(e.target.value) });
                      }}
                    >
                      {([1, 2, 3] as const).map((p) => (
                        <option key={p} value={p}>
                          {p}º passo (NEX {NEX_DO_PASSO[p]})
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <ul className="help col">
                    {passosDoCaminhoParanormal(f).map((p) => (
                      <li key={p.passo}>
                        <b>
                          {String(p.passo)}º · {p.nome}.
                        </b>{' '}
                        {p.regra}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <Field
                label="Afinidade"
                error={erro('afinidade')}
                help={
                  salvo.afinidade !== null && !mestre
                    ? 'Permanente (Cap. 6): só o mestre do caso troca.'
                    : `Com NEX ${String(NEX_DA_AFINIDADE)}+, num interlúdio. Rituais do elemento: −1 PD e sem kit; os do elemento que vence o seu, +1 PD, e o dano dele dobra.`
                }
              >
                <Select
                  value={f.afinidade ?? ''}
                  disabled={
                    (salvo.afinidade !== null && !mestre) ||
                    (f.afinidade === null && !(numero(f.nex) >= NEX_DA_AFINIDADE))
                  }
                  onChange={(e) => {
                    const id = e.target.value;
                    mudar({ afinidade: id === '' ? null : (id as ElementoDosComponentes) });
                  }}
                >
                  <option value="">Nenhuma</option>
                  {ELEMENTOS_DOS_COMPONENTES.map((id) => (
                    <option key={id} value={id}>
                      {ELEMENTOS_OP2.find((e) => e.id === id)?.nome ?? id}
                    </option>
                  ))}
                </Select>
              </Field>
              <fieldset className="col ficha-marcas">
                <legend className="flabel">Marcas permanentes</legend>
                {MARCAS_OP2.map((m) => (
                  <Checkbox
                    key={m.nome}
                    checked={f.marcas.includes(m.nome)}
                    onChange={(e) => {
                      mudar({
                        marcas: e.target.checked
                          ? [...f.marcas, m.nome]
                          : f.marcas.filter((x) => x !== m.nome),
                      });
                    }}
                    label={
                      <span>
                        <b>{m.nome}</b>: {m.efeito}
                      </span>
                    }
                  />
                ))}
              </fieldset>
            </Card>

            <CampoDosRituais
              ficha={{ ...f, nex: Number.isFinite(numero(f.nex)) ? numero(f.nex) : 0 }}
              erro={erro('rituais')}
              mudar={(rituais) => {
                mudar({ rituais });
              }}
            >
              {inteiro('nex', 'NEX')}
            </CampoDosRituais>

            <CampoDosPoderes
              ficha={{ ...f, nex: Number.isFinite(numero(f.nex)) ? numero(f.nex) : 0 }}
              erro={erro('poderes')}
              mudar={(poderes) => {
                mudar({ poderes });
              }}
            />

            <Card pad className="col">
              {(permitirFisico || f.modoDados === 'fisico') && (
                <div className="field">
                  <span className="flabel">Dados</span>
                  <ModoDados
                    value={f.modoDados}
                    onChange={(modoDados) => {
                      mudar({ modoDados });
                    }}
                    permitirFisico={permitirFisico}
                  />
                  <span className={erro('modoDados') ? 'ferr' : 'help'}>
                    {erro('modoDados') ?? 'Quem rola nos testes: o app ou você, na mão.'}
                  </span>
                </div>
              )}
              <Field label="Anotações" error={erro('anotacoes')}>
                <Textarea
                  value={f.anotacoes}
                  maxLength={20000}
                  onChange={(e) => {
                    mudar({ anotacoes: e.target.value });
                  }}
                />
              </Field>
            </Card>
          </div>

          <Card pad className="col">
            <h2 className="h3">Perícias</h2>
            <div className="ficha-pericias">
              {PERICIAS_OP2.map((p) => (
                <SeletorDeDado
                  key={p.id}
                  rotulo={p.nome}
                  valor={f.pericias[p.id]}
                  aviso={avisoDe(`pericias.${p.id}`)}
                  mudar={(d) => {
                    mudar({ pericias: { ...f.pericias, [p.id]: d } });
                  }}
                />
              ))}
            </div>
          </Card>

          {lateral !== undefined && <div className="col ficha-coluna">{lateral}</div>}
        </div>

        {avisosGerais.map((a) => (
          <Banner key={a.mensagem} tone="warn">
            {a.mensagem} Dá para salvar assim; o mestre verá o aviso na ficha.
          </Banner>
        ))}
      </div>
    </form>
  );
}
