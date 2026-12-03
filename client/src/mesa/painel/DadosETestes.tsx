// Painel de dados avulsos e testes da ficha na mesa (#69 e #70): rola dados simples ou secretos
// (`dice.roll`) e executa testes de perícia pela mesa (`test.resolve` no modo virtual e
// `test.report` com `ModalDadosFisicos` no modo físico), recarregando a ficha a cada
// `character.changed`. O jogador usa o modo gravado na ficha; o mestre, os próprios dados
// (dadosDoMestre.ts), em qualquer ficha que testar.
//
// O seletor "Dados virtuais / físicos" mora só aqui, no topo do painel. Os dados avulsos recolhem para dar espaço às perícias, que têm busca.
// Os avulsos são sempre rolados pelo app; no modo físico, o painel diz isso.
import { useState, type ReactNode, type SyntheticEvent } from 'react';
import {
  ehHabilidadePassiva,
  habilidadesDaFicha,
  maximoDaBarraDePerfil,
  PERICIAS_OP2,
  recursoDoPerfil,
  temImpeto,
  type ComandoDaMesa,
  type Papel,
  type PedidoDeTeste,
  type PericiaOp2,
  type Personagem,
  type PersonagemNaMesa,
  type RelatoDeTesteOp2,
  type RespostaDoComando,
} from '@membrana/shared';
import { pedir } from '../../auth/api.ts';
import {
  depoisDoTeste,
  habilidadeDisponivel,
  NADA_ARMADO,
  previaDoTeste,
  type Armados,
} from '../../pages/Ficha/extras.ts';
import {
  Async,
  Button,
  Checkbox,
  cx,
  Die,
  Field,
  Icon,
  Input,
  ModalDadosFisicos,
  ModoDados,
  Select,
  Skeleton,
  Switch,
  useCarga,
  useToast,
  type ModoDeDados,
} from '../../ui/index.ts';
import { useDadosDoMestre } from '../dadosDoMestre.ts';

const DADOS_RAPIDOS = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100'] as const;

const CHAVE_AVULSOS = 'membrana:dados-avulsos-abertos';

function lerAvulsosAbertos(): boolean {
  try {
    return localStorage.getItem(CHAVE_AVULSOS) !== 'nao';
  } catch {
    return true;
  }
}

/** Para a busca: sem acento e sem diferença de maiúscula ("acrobacia" acha "Acrobacia"). */
const semAcento = (texto: string) =>
  texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

const LEGENDA_DO_MESTRE = 'Seus dados de mestre, em qualquer ficha. O modo do jogador não muda.';
const LEGENDA_DO_JOGADOR = 'Vale nos testes da sua ficha, aqui e no painel ao lado.';

/** O seletor do modo, no topo do painel: o único lugar onde ele aparece na mesa. */
function CabecalhoDoModo({
  modo,
  aoTrocar,
  permitirFisico,
  legenda,
}: {
  modo: ModoDeDados;
  aoTrocar: (modo: ModoDeDados) => void;
  permitirFisico: boolean;
  legenda: string;
}) {
  if (!permitirFisico && modo === 'virtual') return null;
  return (
    <div className="col dados-modo">
      <ModoDados value={modo} onChange={aoTrocar} permitirFisico={permitirFisico} />
      <span className="small muted">{legenda}</span>
    </div>
  );
}

interface SecaoDaFichaProps {
  personagemId: string;
  versao: number;
  permitirFisico: boolean;
  /** Só para o mestre: os dados dele, que valem no lugar do modo gravado na ficha. */
  dadosDoMestre?: { modo: ModoDeDados; trocar: (modo: ModoDeDados) => void } | undefined;
  /** O que vem entre o cabeçalho do modo e as perícias: os dados avulsos (omitido no painel só de testes). */
  avulsos?: ((modo: ModoDeDados) => ReactNode) | undefined;
  /** O seletor de personagem do mestre, no topo dos testes. */
  seletor?: ReactNode;
  /** Celular (4.16): a perícia num seletor e um botão, no lugar da lista com busca. */
  compacto?: boolean;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}

function TestesDoPersonagem({
  personagemId,
  versao,
  permitirFisico,
  dadosDoMestre,
  avulsos,
  seletor,
  compacto = false,
  enviar,
}: SecaoDaFichaProps) {
  const avisos = useToast();
  const url = `/api/personagens/${encodeURIComponent(personagemId)}`;
  const uso = useCarga(`${url}#${String(versao)}`, (signal) =>
    pedir<{ personagem: Personagem }>(url, { signal }).then((r) => r.personagem),
  );

  // A DT nunca entra sozinha: o teste sai sem ela, e o mestre a define depois de ver o total
  // ("Definir DT" no resultado e no registro), seja o teste dele ou o do jogador.
  const dt = null;
  const [ajuda, setAjuda] = useState(false);
  const [armados, setArmados] = useState<Armados>(NADA_ARMADO);
  const [testando, setTestando] = useState(false);
  const [fisico, setFisico] = useState<PericiaOp2 | null>(null);
  const [erroFisico, setErroFisico] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [escolhida, setEscolhida] = useState<PericiaOp2>(PERICIAS_OP2[0].id);

  async function trocarModo(personagem: Personagem, modoDados: 'virtual' | 'fisico') {
    const nova = { ...personagem.ficha, modoDados };
    uso.mudar((p) => ({ ...p, ficha: nova }));
    try {
      const { personagem: salvo } = await pedir<{ personagem: Personagem }>(url, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ficha: nova }),
      });
      uso.mudar(() => salvo);
    } catch {
      uso.recarregar();
      avisos.show({
        type: 'err',
        title: 'Não deu para mudar o modo dos dados',
        text: 'Tente de novo em instantes.',
      });
    }
  }

  /** Quem rola: o modo do mestre, se é ele testando; senão, o da ficha. */
  const modoDe = (personagem: Personagem) => dadosDoMestre?.modo ?? personagem.ficha.modoDados;

  async function rolarPericia(personagem: Personagem, periciaId: PericiaOp2) {
    if (testando) return;
    if (modoDe(personagem) === 'fisico') {
      setErroFisico(null);
      setFisico(periciaId);
      return;
    }
    const { pedido } = previaDoTeste(personagem.ficha, periciaId, { dt, ajuda, armados });
    setTestando(true);
    try {
      const r = await enviar({ type: 'test.resolve', personagemId: personagem.id, ...pedido });
      if (!r.ok) {
        avisos.show({ type: 'err', title: 'Teste recusado', text: r.motivo });
        return;
      }
      setArmados((a) => depoisDoTeste(a, pedido));
    } finally {
      setTestando(false);
    }
  }

  async function informarPericia(
    personagem: Personagem,
    pedido: PedidoDeTeste,
    relato: RelatoDeTesteOp2,
  ) {
    if (testando) return;
    setErroFisico(null);
    setTestando(true);
    try {
      const r = await enviar({
        type: 'test.report',
        personagemId: personagem.id,
        ...pedido,
        ...relato,
      });
      if (!r.ok) {
        setErroFisico(r.motivo);
        return;
      }
      setArmados((a) => depoisDoTeste(a, pedido));
      setFisico(null);
    } finally {
      setTestando(false);
    }
  }

  return (
    <Async
      uso={uso}
      falha="A ficha não carregou."
      esqueleto={
        <div className="col">
          <Skeleton />
          <Skeleton width="75%" />
        </div>
      }
    >
      {(personagem) => {
        const { ficha } = personagem;
        const previaFisica =
          fisico === null ? null : previaDoTeste(ficha, fisico, { dt, ajuda, armados });
        const habilidades = habilidadesDaFicha(ficha);
        const termo = semAcento(busca);
        const pericias = termo
          ? PERICIAS_OP2.filter((p) => semAcento(p.nome).includes(termo))
          : PERICIAS_OP2;

        return (
          <div className="col dados-painel">
            {dadosDoMestre ? (
              <CabecalhoDoModo
                modo={dadosDoMestre.modo}
                aoTrocar={dadosDoMestre.trocar}
                permitirFisico
                legenda={LEGENDA_DO_MESTRE}
              />
            ) : (
              <CabecalhoDoModo
                modo={ficha.modoDados}
                aoTrocar={(novo) => void trocarModo(personagem, novo)}
                permitirFisico={permitirFisico}
                legenda={LEGENDA_DO_JOGADOR}
              />
            )}

            {avulsos && (
              <>
                {avulsos(modoDe(personagem))}
                <hr className="hr" />
              </>
            )}

            <section className="col dados-bloco" aria-label="Testes de perícia">
              <div className="row between">
                <span className="lab">Testes da ficha</span>
                {/* Só o nome: PV, PD e o recurso do perfil já estão na barra lateral. */}
                {!seletor && <span className="small muted">{ficha.nome}</span>}
              </div>
              {seletor}

              <div className="row wrapx dados-opcoes">
                <Checkbox
                  label="Ajuda (+1/+2 passos)"
                  checked={ajuda}
                  onChange={(e) => {
                    setAjuda(e.target.checked);
                  }}
                />
              </div>

              {(temImpeto(ficha) || habilidades.length > 0) && (
                <div className="row wrapx prontos-categorias">
                  {temImpeto(ficha) && (
                    <button
                      key="impeto"
                      type="button"
                      className={cx('chip', armados.impeto && 'on')}
                      aria-pressed={armados.impeto}
                      disabled={ficha.impeto < 1}
                      onClick={() => {
                        setArmados((a) => ({ ...a, impeto: !a.impeto }));
                      }}
                    >
                      {recursoDoPerfil(ficha.perfil).nome} +d4 ({ficha.impeto}/
                      {maximoDaBarraDePerfil(ficha)})
                    </button>
                  )}
                  {habilidades.map((hab) => {
                    if (ehHabilidadePassiva(hab)) {
                      return (
                        <span key={hab.id} className="chip on">
                          {hab.nome} +{hab.dado} · sempre ativa
                        </span>
                      );
                    }
                    const ligada = armados.habilidades.includes(hab.id);
                    const disponivel = habilidadeDisponivel(ficha, hab);
                    return (
                      <button
                        key={hab.id}
                        type="button"
                        className={cx('chip', ligada && 'on')}
                        aria-pressed={ligada}
                        disabled={!disponivel}
                        onClick={() => {
                          setArmados((a) => ({
                            ...a,
                            habilidades: ligada
                              ? a.habilidades.filter((h) => h !== hab.id)
                              : [...a.habilidades, hab.id],
                          }));
                        }}
                      >
                        {hab.nome} +{hab.dado}
                      </button>
                    );
                  })}
                </div>
              )}

              {compacto ? (
                <div className="col dados-compacto">
                  <Select
                    aria-label="Perícia para testar"
                    value={escolhida}
                    onChange={(e) => {
                      setEscolhida(e.target.value as PericiaOp2);
                    }}
                  >
                    {PERICIAS_OP2.map((p) => {
                      const { teste } = previaDoTeste(ficha, p.id, { dt, ajuda, armados });
                      return (
                        <option key={p.id} value={p.id}>
                          {`${p.nome} · ${teste.atributo} + ${teste.pericia}`}
                        </option>
                      );
                    })}
                  </Select>
                  <Button
                    variant="primary"
                    icon={<Icon name="dice" size="sm" />}
                    loading={testando}
                    aria-label={previaDoTeste(ficha, escolhida, { dt, ajuda, armados }).descricao}
                    onClick={() => void rolarPericia(personagem, escolhida)}
                  >
                    {modoDe(personagem) === 'fisico' ? 'Informar os dados' : 'Rolar o teste'}
                  </Button>
                </div>
              ) : (
                <>
                  <Input
                    className="sm"
                    type="search"
                    aria-label="Buscar perícia"
                    placeholder="Buscar perícia…"
                    value={busca}
                    onChange={(e) => {
                      setBusca(e.target.value);
                    }}
                  />

                  <div className="dados-pericias" role="group" aria-label="Perícias para testar">
                    {pericias.length === 0 && (
                      <p className="small muted">Nenhuma perícia com “{busca.trim()}”.</p>
                    )}
                    {pericias.map((p) => {
                      const previa = previaDoTeste(ficha, p.id, { dt, ajuda, armados });
                      return (
                        <button
                          key={p.id}
                          type="button"
                          className="dados-pericia"
                          aria-label={previa.descricao}
                          disabled={testando}
                          onClick={() => void rolarPericia(personagem, p.id)}
                        >
                          <span className="small">{p.nome}</span>
                          <span className="row dados-pericia-dados">
                            <Die
                              type={previa.teste.atributo}
                              value={Number(previa.teste.atributo.slice(1))}
                              role="atributo"
                            />
                            <Die
                              type={previa.teste.pericia}
                              value={Number(previa.teste.pericia.slice(1))}
                              role="pericia"
                            />
                            {previa.armados.map((b, i) => (
                              <Die
                                key={i}
                                type={b.tipo}
                                value={Number(b.tipo.slice(1))}
                                role="bonus"
                              />
                            ))}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </section>

            {previaFisica && fisico && (
              <ModalDadosFisicos
                key={fisico}
                ficha={ficha}
                pedido={{ ...previaFisica.pedido, dt }}
                enviando={testando}
                erro={erroFisico}
                ocultarVeredito={!dadosDoMestre}
                telaCheia={compacto}
                aoEnviar={(relato) => void informarPericia(personagem, previaFisica.pedido, relato)}
                aoCancelar={() => {
                  setFisico(null);
                }}
              />
            )}
          </div>
        );
      }}
    </Async>
  );
}

export interface DadosETestesProps {
  papel: Papel;
  meuPersonagemId: string | null;
  personagens: readonly PersonagemNaMesa[];
  versaoPersonagens: Readonly<Record<string, number>>;
  permitirFisico: boolean;
  /** Qual seção exibir: só dados avulsos, só testes da ficha, ou ambos (padrão, usado no celular). */
  secao?: 'ambos' | 'dados' | 'testes';
  /** Celular (4.16): perícia num seletor e o modal dos dados físicos em tela cheia. */
  compacto?: boolean;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}

export function DadosETestes({
  papel,
  meuPersonagemId,
  personagens,
  versaoPersonagens,
  permitirFisico,
  secao = 'ambos',
  compacto = false,
  enviar,
}: DadosETestesProps) {
  const [expressao, setExpressao] = useState('2d6');
  const [secreta, setSecreta] = useState(false);
  const [rolando, setRolando] = useState(false);
  const [erroLivre, setErroLivre] = useState<string | null>(null);
  const [escolhidoMestre, setEscolhidoMestre] = useState<string>(personagens[0]?.id ?? '');
  const [modoDoMestre, trocarModoDoMestre] = useDadosDoMestre();
  const [avulsosAbertos, setAvulsosAbertos] = useState(lerAvulsosAbertos);

  const personagemAtivo =
    papel === 'mestre'
      ? (personagens.find((p) => p.id === escolhidoMestre)?.id ?? personagens[0]?.id ?? null)
      : meuPersonagemId;

  async function rolarLivre(pedida: string) {
    if (rolando) return;
    setErroLivre(null);
    setRolando(true);
    try {
      const r = await enviar({
        type: 'dice.roll',
        expressao: pedida,
        ...(secreta && { secreta: true }),
      });
      if (!r.ok) setErroLivre(r.motivo);
    } finally {
      setRolando(false);
    }
  }

  function aoSubmeterLivre(e: SyntheticEvent) {
    e.preventDefault();
    void rolarLivre(expressao);
  }

  function alternarAvulsos() {
    const proximo = !avulsosAbertos;
    setAvulsosAbertos(proximo);
    try {
      localStorage.setItem(CHAVE_AVULSOS, proximo ? 'sim' : 'nao');
    } catch {
      // Sem armazenamento: vale até fechar a página.
    }
  }

  function conteudoAvulsos(noApp: boolean) {
    const dica = noApp ? 'O app rola: os avulsos não são informados na mão.' : undefined;
    return (
      <>
        {noApp && (
          <p className="small muted">
            No modo físico, só os testes da ficha são informados na mão. Os dados avulsos continuam
            rolando no app.
          </p>
        )}
        <div className="dados-rapidos">
          {DADOS_RAPIDOS.map((d) => (
            <Button
              key={d}
              size="sm"
              disabled={rolando}
              title={dica}
              onClick={() => void rolarLivre(d)}
            >
              {d}
            </Button>
          ))}
        </div>

        <form className="row dados-form" onSubmit={aoSubmeterLivre} noValidate>
          <Field label="Expressão" error={erroLivre ?? undefined} className="grow">
            <Input
              value={expressao}
              maxLength={40}
              placeholder="2d6+1 ou d20"
              onChange={(e) => {
                setExpressao(e.target.value);
                if (erroLivre) setErroLivre(null);
              }}
            />
          </Field>
          <Button
            type="submit"
            variant="primary"
            icon={<Icon name="dice" size="sm" />}
            disabled={rolando}
            title={dica}
          >
            {noApp ? 'Rolar no app' : 'Rolar'}
          </Button>
        </form>

        <Switch checked={secreta} onChange={setSecreta} label="Rolagem secreta" />
      </>
    );
  }

  /** Os dados avulsos: sempre rolados pelo app, mesmo no modo físico (e o painel diz isso). */
  function avulsos(modo: ModoDeDados) {
    return (
      <section className="col dados-bloco" aria-label="Dados avulsos">
        <button
          type="button"
          className="row between dados-cabeca"
          aria-expanded={avulsosAbertos}
          onClick={alternarAvulsos}
        >
          <span className="lab">Dados avulsos</span>
          <Icon name="down" size="sm" className={cx('dados-seta', avulsosAbertos && 'aberta')} />
        </button>
        {avulsosAbertos && conteudoAvulsos(modo === 'fisico')}
      </section>
    );
  }

  if (secao === 'dados') {
    return (
      <div className="col dados-painel">
        <section className="col dados-bloco" aria-label="Dados avulsos">
          {conteudoAvulsos(false)}
        </section>
      </div>
    );
  }

  const seletor =
    papel === 'mestre' && personagens.length > 1 && personagemAtivo ? (
      <Select
        aria-label="Personagem para testar"
        value={personagemAtivo}
        onChange={(e) => {
          setEscolhidoMestre(e.target.value);
        }}
      >
        {personagens.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nome}
          </option>
        ))}
      </Select>
    ) : undefined;

  if (personagemAtivo) {
    return (
      <TestesDoPersonagem
        key={personagemAtivo}
        personagemId={personagemAtivo}
        versao={versaoPersonagens[personagemAtivo] ?? 0}
        permitirFisico={permitirFisico && papel !== 'mestre'}
        dadosDoMestre={
          papel === 'mestre' ? { modo: modoDoMestre, trocar: trocarModoDoMestre } : undefined
        }
        avulsos={secao === 'ambos' ? avulsos : undefined}
        seletor={seletor}
        compacto={compacto}
        enviar={enviar}
      />
    );
  }

  // Sem personagem: o modo (só o do mestre, que não depende de ficha), os avulsos (se combinados) e o aviso.
  return (
    <div className="col dados-painel">
      {papel === 'mestre' && (
        <CabecalhoDoModo
          modo={modoDoMestre}
          aoTrocar={trocarModoDoMestre}
          permitirFisico
          legenda={LEGENDA_DO_MESTRE}
        />
      )}
      {secao === 'ambos' && (
        <>
          {avulsos(papel === 'mestre' ? modoDoMestre : 'virtual')}
          <hr className="hr" />
        </>
      )}
      <section className="col dados-bloco" aria-label="Testes de perícia">
        <span className="lab">Testes da ficha</span>
        <p className="small muted">
          {papel === 'mestre'
            ? 'Nenhum personagem escolhido neste caso ainda.'
            : 'Escolha um personagem para este caso em Personagens para rolar perícias aqui.'}
        </p>
      </section>
    </div>
  );
}
