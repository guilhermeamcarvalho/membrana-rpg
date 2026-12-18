// O ataque na mesa (issue 235): a janela de atacar (alvo, arma, modificadores), a de reagir (para quem
// foi atacado) e a de resolução do mestre no modo assistido ("Aplicar −X PV"). Nada rola sozinho:
// quem ataca rola no modal de rolagem ao clicar em "Atacar", quem reage ao escolher a reação (no
// app ou na mão). O servidor confere os dados e calcula; aqui só se escolhe e se mostra.
import { useState, type ReactNode } from 'react';
import {
  alcanceDoAtaque,
  aplicarPenalidades,
  armaDoGolpe,
  armaDoRevide,
  bonusDeDanoDosRituais,
  custoDoDisparoLetal,
  dadosDeDanoDoAtaque,
  DESARMADO,
  dtDoAtaque,
  DT_TESTE_DE_MORTE,
  DT_DO_SONIFERO,
  DT_DO_TASER,
  extrasDaArma,
  type ExtraDeTeste,
  ehADistancia,
  ErroDeRegra,
  nomeDaPericia,
  NOMES_DAS_REACOES,
  conhecePoder,
  pdDoPoder,
  PROTECAO_DA_PELE_DE_CICATRIZ,
  penalidadeDoNaoLetal,
  penalidadesContraOAlvo,
  PASSO_DA_MIRA,
  penalidadesDaArmaNaReacao,
  penalidadesNoCombate,
  periciaDaReacao,
  podeMirar,
  prepararTeste,
  temDisparoLetal,
  temMiraDeElite,
  testeDeAmeaca,
  TURNO_NOVO,
  textoDaPenalidade,
  type ArmaOp2,
  type AtaqueNoCombate,
  type ComandoDaMesa,
  type DadosInformados,
  type EstadoDoCombate,
  type FichaOp2,
  type ModoDeAutomacao,
  type ParticipanteDoCombate,
  type PenalidadeDeCondicao,
  type PericiaOp2,
  type ReacaoOp2,
  type RespostaDoComando,
  type TesteOp2,
  type TokenNaMesa,
  ELEMENTOS_OP2,
  fracoPelaAfinidade,
  hesitaPelaAfinidade,
  visaoTermicaAtiva,
} from '@membrana/shared';

const nomeDoElementoOp2 = (id: string) => ELEMENTOS_OP2.find((e) => e.id === id)?.nome ?? id;
import {
  Button,
  Checkbox,
  Field,
  Input,
  Modal,
  Note,
  ModalDaRolagem,
  Select,
  useToast,
  type DadoDeDanoDaRolagem,
} from '../ui/index.ts';
import { NADA_ARMADO, type Armados } from '../pages/Ficha/extras.ts';
import { ChipsDeGastos, gastosDaRolagem } from './GastosDaRolagem.tsx';
import { textoDasRolagens, textoDoCalculo, textoDoDesfecho } from './textosDoAtaque.ts';
import { useFichaDoPersonagem } from './useFichaDoPersonagem.ts';

type Enviar = (comando: ComandoDaMesa) => Promise<RespostaDoComando>;

export const NOMES_DOS_MODOS: Record<ModoDeAutomacao, string> = {
  manual: 'Manual',
  assistido: 'Assistido',
  automatico: 'Automático',
};

const AJUDA_DA_REACAO: Record<ReacaoOp2, string> = {
  esquivar: 'Acrobacia contra o ataque. Vencendo, ninguém sofre dano.',
  revidar: 'Luta contra Luta: quem vencer fere o outro.',
  bloquear: 'O ataque vai contra DT 7; acertando, o escudo reduz 3.',
  nenhuma: 'O ataque vai contra DT 7.',
};

const NOMES_DO_ALCANCE = {
  corpo: 'corpo a corpo',
  curto: 'curto',
  medio: 'médio',
  longo: 'longo',
} as const;

/**
 * Com que o participante rola: a ficha do personagem (a do jogador, ou carregada para o mestre) ou
 * os dados do Escudo da ameaça. `carregando`: personagem cuja ficha ainda não chegou.
 */
export type FonteDosDados =
  | { tipo: 'ficha'; ficha: FichaOp2 }
  | { tipo: 'escudo' }
  | { tipo: 'carregando' }
  | { tipo: 'nenhuma' };

export function useFonteDosDados(
  participante: ParticipanteDoCombate | undefined,
  ficha: FichaOp2 | null,
): FonteDosDados {
  const personagemId = participante?.personagemId ?? null;
  const carregada = useFichaDoPersonagem(ficha ? null : personagemId, 0);
  if (ficha) return { tipo: 'ficha', ficha };
  if (personagemId) return carregada ? { tipo: 'ficha', ficha: carregada } : { tipo: 'carregando' };
  return participante?.ficha ? { tipo: 'escudo' } : { tipo: 'nenhuma' };
}

/** O teste que o modal mostra, montado como o servidor vai montar. Nulo se a regra recusar. */
function testeDaRolagem(
  participante: ParticipanteDoCombate,
  fonte: FonteDosDados,
  periciaId: PericiaOp2,
  gastos: ReturnType<typeof gastosDaRolagem>,
  penalidades: readonly PenalidadeDeCondicao[] = [],
  extras: readonly ExtraDeTeste[] = [],
): TesteOp2 | null {
  if (fonte.tipo === 'escudo' && participante.ficha) {
    const teste = aplicarPenalidades(
      testeDeAmeaca(participante.ficha, periciaId, null),
      penalidades,
    );
    return { ...teste, extras: [...teste.extras, ...extras] };
  }
  if (fonte.tipo !== 'ficha') return null;
  try {
    return prepararTeste(fonte.ficha, {
      periciaId,
      dt: null,
      ...gastos,
      penalidades,
      ...(extras.length > 0 && { extras }),
    }).teste;
  } catch (erro) {
    if (erro instanceof ErroDeRegra) return null;
    throw erro;
  }
}

/**
 * Os passos que as condições tiram desta rolagem (issue 237), na explicação do modal. O mestre pode
 * desmarcar um para deixar a condição de fora desta vez; o jogador só vê.
 */
function PenalidadesDaRolagem({
  penalidades,
  ignoradas,
  mestre,
  aoMudar,
}: {
  penalidades: readonly PenalidadeDeCondicao[];
  ignoradas: readonly string[];
  mestre: boolean;
  aoMudar: (ignoradas: string[]) => void;
}) {
  if (penalidades.length === 0) return null;
  return (
    <span className="rolagem-penalidades">
      {penalidades.map((p) =>
        mestre ? (
          <Checkbox
            key={p.nome}
            label={textoDaPenalidade(p)}
            checked={!ignoradas.includes(p.condicaoId)}
            onChange={(e) => {
              const fica = e.target.checked;
              aoMudar(
                fica ? ignoradas.filter((id) => id !== p.condicaoId) : [...ignoradas, p.condicaoId],
              );
            }}
          />
        ) : (
          <span key={p.nome} className="rolagem-penalidade">
            {textoDaPenalidade(p)}
          </span>
        ),
      )}
    </span>
  );
}

/** O modal de rolagem de quem ataca ou reage: pela ficha (com a falha crítica) ou pelo Escudo. */
export function PedirDados({
  participante,
  fonte,
  periciaId,
  gastos,
  explicacao,
  penalidades = [],
  extras = [],
  dadosDeDano = [],
  mestre = false,
  enviando,
  aoEnviar,
  aoCancelar,
}: {
  participante: ParticipanteDoCombate;
  fonte: FonteDosDados;
  periciaId: PericiaOp2;
  gastos: ReturnType<typeof gastosDaRolagem>;
  explicacao: ReactNode;
  /** O que as condições tiram desta rolagem (issue 237). */
  penalidades?: readonly PenalidadeDeCondicao[];
  /** Dados a mais da regra, como o +d6 da rajada. */
  extras?: readonly ExtraDeTeste[];
  /** Dados de dano rolados junto, fora do teste (Precisa, Disparo letal). */
  dadosDeDano?: readonly DadoDeDanoDaRolagem[];
  mestre?: boolean;
  enviando: boolean;
  /** Com as condições que o mestre deixou de fora. */
  aoEnviar: (dados: DadosInformados, ignorar: string[]) => void;
  aoCancelar: () => void;
}) {
  const [ignoradas, setIgnoradas] = useState<string[]>([]);
  const valendo = penalidades.filter((p) => !ignoradas.includes(p.condicaoId));
  const teste = testeDaRolagem(participante, fonte, periciaId, gastos, valendo, extras);
  if (!teste) return null;
  const ignorar = [...new Set(ignoradas)].filter((id) =>
    penalidades.some((p) => p.condicaoId === id),
  );
  return (
    <ModalDaRolagem
      titulo={`${participante.nome} · ${nomeDaPericia(periciaId)}`}
      explicacao={
        <>
          {explicacao}
          <PenalidadesDaRolagem
            penalidades={penalidades}
            ignoradas={ignoradas}
            mestre={mestre}
            aoMudar={setIgnoradas}
          />
        </>
      }
      teste={teste}
      pedeFalhaCritica={fonte.tipo === 'ficha'}
      dadosDeDano={dadosDeDano}
      enviando={enviando}
      aoEnviar={(dados) => {
        aoEnviar(dados, ignorar);
      }}
      aoCancelar={aoCancelar}
    />
  );
}

/** "o dano é a RA + 1"; dardo Sonífero e Taser não ferem, pedem o Vigor do alvo. */
const textoDoDano = (arma: ArmaOp2) =>
  arma.sonifero
    ? `não há dano: o alvo faz Vigor DT ${String(DT_DO_SONIFERO)} (falhou, dorme até o fim da cena; passou, fica Exposto por 1 rodada)`
    : arma.taser
      ? `não há dano: o alvo faz Vigor DT ${String(DT_DO_TASER)} (falhou, fica Paralisado por 1 rodada e Caído; falha crítica, desmaia até o fim da cena)`
      : arma.d6DoPoder
        ? `o dano é ${String(arma.d6DoPoder)}d6, que ignora a proteção (o poder custa PD ao declarar)`
        : `o dano é a ${arma.base}${arma.bonus ? ` ${arma.bonus > 0 ? '+' : '−'} ${String(Math.abs(arma.bonus))}` : ''}${arma.rajada ? '. A rajada soma +d6 ao ataque e esvazia a arma' : ''}`;

/**
 * O alvo que o ataque sugere: o da mira, se houver; senão o primeiro do outro lado (o jogador ataca
 * o primeiro que não é jogador; a ameaça, o primeiro jogador). Sem ninguém do outro lado, nenhum:
 * a pessoa escolhe, em vez de atacar um aliado sem perceber.
 */
function alvoSugerido(
  atacante: ParticipanteDoCombate | undefined,
  alvos: readonly ParticipanteDoCombate[],
  alvoInicial: string | undefined,
): string {
  if (alvoInicial && alvos.some((p) => p.id === alvoInicial)) return alvoInicial;
  const doJogador = atacante?.tipo === 'jogador';
  return alvos.find((p) => (p.tipo === 'jogador') !== doJogador)?.id ?? '';
}

/** "3,2 quadrados" com uma casa. */
export const formatarQuadrados = (q: number) =>
  `${(Math.round(q * 10) / 10).toLocaleString('pt-BR')} ${q === 1 ? 'quadrado' : 'quadrados'}`;

/** Distância em quadrados entre os tokens dos participantes; nula sem tokens. */
export function distanciaEntre(
  a: ParticipanteDoCombate,
  b: ParticipanteDoCombate,
  tokens: readonly TokenNaMesa[],
  celula: number,
): number | null {
  const ta = tokens.find((t) => t.id === a.tokenId);
  const tb = tokens.find((t) => t.id === b.tokenId);
  if (!ta || !tb || celula <= 0) return null;
  return Math.hypot(tb.x - ta.x, tb.y - ta.y) / celula;
}

/** Quem age pelo participante: o dono do token ou do personagem. */
export const ehMeu = (
  p: Pick<ParticipanteDoCombate, 'donoId' | 'personagemId'>,
  meuId: string,
  meuPersonagemId: string | null,
) =>
  (p.donoId !== null && p.donoId === meuId) ||
  (p.personagemId !== null && p.personagemId === meuPersonagemId);

/**
 * Quem está vendo pode abrir "Atacar" agora: fora do modo Manual, sem ataque em curso, e a vez é de
 * alguém de pé que é dele (o mestre ataca na vez de qualquer um).
 */
export function podeAtacarNaVez(
  combate: EstadoDoCombate | null,
  mestre: boolean,
  meuId: string,
  meuPersonagemId: string | null,
): boolean {
  if (!combate?.ativo || (combate.modoAutomacao ?? 'assistido') === 'manual' || combate.ataque) {
    return false;
  }
  const daVez = combate.participantes[combate.turnoIndex];
  if (!daVez || daVez.incapacitado) return false;
  return mestre || ehMeu(daVez, meuId, meuPersonagemId);
}

const ARMA_DO_MESTRE: ArmaOp2 = { ...DESARMADO, nome: 'Ataque', base: 'RA' };

/** Atacar: escolhe o alvo, a arma e os modificadores; o servidor confere a vez e o alcance. */
export function ModalAtaque({
  open,
  onClose,
  combate,
  atacanteId,
  mestre,
  tokens,
  celula,
  enviar,
  armaInicial,
  golpeInicial,
  alvoInicial,
  ficha = null,
  armadosIniciais = NADA_ARMADO,
}: {
  open: boolean;
  onClose: () => void;
  combate: EstadoDoCombate;
  atacanteId: string;
  mestre: boolean;
  tokens: readonly TokenNaMesa[];
  celula: number;
  enviar: Enviar;
  /** A arma já escolhida (o "Atacar" de um item na aba Itens): índice em `armas`. */
  armaInicial?: number;
  /** O golpe da ameaça já escolhido (a HUD do mestre, issue 236): índice em `ficha.golpes`. */
  golpeInicial?: number;
  /** O alvo já escolhido pela mira no mapa (issue 236). */
  alvoInicial?: string;
  /** A ficha de quem ataca, para gastar Ímpeto e habilidades na rolagem (issue 236). */
  ficha?: FichaOp2 | null;
  /** O que já vem ligado (o Ímpeto ligado na HUD). */
  armadosIniciais?: Armados;
}) {
  const avisos = useToast();
  const atacante = combate.participantes.find((p) => p.id === atacanteId);
  const alvos = combate.participantes.filter((p) => p.id !== atacanteId);
  const armas = atacante?.armas ?? [];
  // Os golpes da ameaça (issue 236) entram como armas; sem nenhum, o mestre descreve a do ataque.
  const golpes = atacante?.ficha?.golpes ?? [];
  const [escolha, setEscolha] = useState<string>(
    armaInicial !== undefined && armas[armaInicial]
      ? String(armaInicial)
      : golpeInicial !== undefined && golpes[golpeInicial]
        ? `g${String(golpeInicial)}`
        : armas.length > 1
          ? '1'
          : armas.length
            ? '0'
            : golpes.length
              ? 'g0'
              : 'outra',
  );
  const [alvoId, setAlvoId] = useState(() => alvoSugerido(atacante, alvos, alvoInicial));
  const [armados, setArmados] = useState<Armados>(armadosIniciais);
  const [outra, setOutra] = useState<ArmaOp2>(ARMA_DO_MESTRE);
  const [bonusDano, setBonusDano] = useState('0');
  const [fraco, setFraco] = useState(false);
  const [cobertura, setCobertura] = useState(false);
  const [naoLetal, setNaoLetal] = useState(false);
  const [mirar, setMirar] = useState(false);
  const [disparoLetal, setDisparoLetal] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [pedindoDados, setPedindoDados] = useState(false);
  const fonte = useFonteDosDados(atacante, ficha);
  const fichaDoAtacante = fonte.tipo === 'ficha' ? fonte.ficha : null;

  if (!atacante) return null;
  const golpe = escolha.startsWith('g') ? golpes[Number(escolha.slice(1))] : undefined;
  const arma =
    escolha === 'outra'
      ? outra
      : golpe
        ? armaDoGolpe(golpe)
        : (armas[Number(escolha)] ?? DESARMADO);
  const periciaDoAtaque = ehADistancia(arma) ? 'pontaria' : 'luta';
  const alvo = alvos.find((p) => p.id === alvoId);
  const distancia = alvo ? distanciaEntre(atacante, alvo, tokens, celula) : null;
  const alcance = distancia === null ? null : alcanceDoAtaque(arma, distancia);
  // A afinidade do alvo (Cap. 6; só o mestre a vê): o dano do elemento que a vence dobra, e as
  // criaturas do mesmo elemento hesitam na 1ª rodada.
  const elementoDoAtaque = arma.elemento ?? atacante.ficha?.elemento;
  // Os rituais ativos na arma e em quem ataca (Cap. 6): dados e bônus de dano, o elemento.
  const doRitual = bonusDeDanoDosRituais(combate.rituaisAtivos, atacante.id, arma);
  const fracoPelaAfinidadeDoAlvo =
    fracoPelaAfinidade(alvo?.afinidade, elementoDoAtaque) ||
    fracoPelaAfinidade(alvo?.afinidade, doRitual.elemento);
  const hesita = hesitaPelaAfinidade(alvo?.afinidade, atacante.ficha?.elemento, combate.rodada);
  const bonus = Number(bonusDano);
  const bonusValido = Number.isInteger(bonus) && bonus >= -20 && bonus <= 40;

  // Mira (Cap. 3): ação menor antes do tiro, só para quem ainda não andou no turno.
  const comMira = podeMirar(arma, fichaDoAtacante);
  const daVez = combate.participantes[combate.turnoIndex]?.id === atacante.id;
  const andou = daVez && (combate.turno ?? TURNO_NOVO).inicio !== null;
  const mirando = mirar && comMira && !andou;
  const comDisparoLetal = temDisparoLetal(fichaDoAtacante);
  const custoDoDisparo = custoDoDisparoLetal(fichaDoAtacante);
  const semPdParaODisparo = (fichaDoAtacante?.pd ?? 0) < custoDoDisparo;
  const letal = mirando && disparoLetal && comDisparoLetal && !semPdParaODisparo;
  // Fúria rubra (Cap. 6): +d6 de dano em todo ataque de quem está em fúria.
  const dadosDeDano = dadosDeDanoDoAtaque(arma, {
    disparoLetal: letal,
    furiaRubra: atacante.furiaRubra === true,
    extras: doRitual.dados,
  });
  const textoDosRituais = textoDoBonusDosRituais(doRitual);
  const textoDaMira = mirando
    ? `. Mirou: +1 passo em Pontaria e não anda mais neste turno${temMiraDeElite(fichaDoAtacante) ? '; Mira de elite: +1 de dano' : ''}${letal ? `; Disparo letal: ${String(custoDoDisparo)} PD, +d6 de dano` : ''}`
    : '';
  const textoDaPrecisa = arma.precisa
    ? '. Arma Precisa: se o ataque for crítico, soma +d6 ao dano (o d6 só é pedido nesse caso)'
    : '';

  // As condições de quem ataca e o alvo Caído sob tiro tiram passos (issue 237).
  const penalidades = [
    // As condições e os rituais ativos (Ódio incontrolável) de quem ataca.
    ...penalidadesNoCombate(combate, atacante, { periciaId: periciaDoAtaque, ataque: true }),
    ...(alvo ? penalidadesContraOAlvo(alvo.condicoes, { aDistancia: ehADistancia(arma) }) : []),
    // Só derrubar com arma: −1 passo (Cap. 4, "Dano não letal").
    ...(naoLetal ? penalidadeDoNaoLetal(arma) : []),
    ...(mirando ? [PASSO_DA_MIRA] : []),
  ];

  async function atacar(dados?: DadosInformados, ignorar: string[] = []) {
    if (!alvo || !bonusValido) return;
    setEnviando(true);
    const r = await enviar({
      type: 'combat.attackDeclare',
      atacanteId,
      alvoId: alvo.id,
      arma: escolha === 'outra' || golpe ? arma : Number(escolha),
      ...(bonus !== 0 && { bonusDano: bonus }),
      ...(fraco && { fracoAoElemento: true }),
      ...(cobertura && ehADistancia(arma) && { cobertura: true }),
      ...(naoLetal && { naoLetal: true }),
      ...(mirando && { mirar: true }),
      ...(letal && { disparoLetal: true }),
      ...gastosDaRolagem(ficha, periciaDoAtaque, armados),
      ...(ignorar.length > 0 && { ignorarCondicoes: ignorar }),
      ...(dados && { dados }),
    });
    setEnviando(false);
    if (!r.ok) {
      avisos.show({ type: 'err', title: 'Ataque recusado', text: r.motivo });
      return;
    }
    onClose();
  }

  if (open && pedindoDados) {
    return (
      <PedirDados
        participante={atacante}
        fonte={fonte}
        periciaId={periciaDoAtaque}
        gastos={gastosDaRolagem(ficha, periciaDoAtaque, armados)}
        extras={extrasDaArma(arma)}
        dadosDeDano={dadosDeDano}
        explicacao={
          alvo
            ? `Ataque com ${arma.nome} contra ${alvo.nome}: ${nomeDaPericia(periciaDoAtaque)} contra a reação de ${alvo.nome} ou, sem reação, contra DT ${String(dtDoAtaque(arma, { cobertura, patrulha: alvo.patrulha ?? false }))}${ehADistancia(arma) && alvo.patrulha && !cobertura ? ` (Patrulha de ${alvo.nome})` : ''}. Acertando, ${textoDoDano(arma)}${naoLetal ? ', não letal: a 0 PV, o alvo fica Inconsciente' : ''}${textoDaPrecisa}${textoDaMira}${textoDosRituais}.`
            : ''
        }
        penalidades={penalidades}
        mestre={mestre}
        enviando={enviando}
        aoEnviar={(dados, ignorar) => void atacar(dados, ignorar)}
        aoCancelar={() => {
          setPedindoDados(false);
        }}
      />
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`${atacante.nome} ataca`}
      footer={
        <div className="row end" style={{ gap: 8 }}>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            loading={enviando}
            disabled={
              !alvo || !bonusValido || alcance?.dentro === false || fonte.tipo === 'carregando'
            }
            onClick={() => {
              // Sem com que rolar (ameaça sem ficha), o servidor explica que é à mão.
              if (fonte.tipo === 'nenhuma') void atacar();
              else setPedindoDados(true);
            }}
          >
            {fonte.tipo === 'carregando' ? 'Carregando a ficha…' : 'Atacar'}
          </Button>
        </div>
      }
    >
      <div className="col" style={{ gap: 12 }}>
        {/* As armas não dizem se são leves: o app lembra, a mesa decide (issue 237). */}
        {atacante.condicoes.includes('agarrado') && (
          <Note>Agarrado: só ataca com armas leves.</Note>
        )}
        <Field
          label="Alvo"
          {...(alcance &&
            distancia !== null && {
              help: `${formatarQuadrados(distancia)}${alcance.metade ? ' · metade do dano (Dispersa)' : ''}`,
            })}
          {...(alcance?.dentro === false && { error: `Fora do alcance de ${arma.nome}.` })}
        >
          <Select
            value={alvoId}
            onChange={(e) => {
              setAlvoId(e.target.value);
            }}
          >
            {alvoId === '' && (
              <option value="" disabled>
                Escolha o alvo
              </option>
            )}
            {alvos.map((p) => {
              const d = distanciaEntre(atacante, p, tokens, celula);
              return (
                <option key={p.id} value={p.id}>
                  {p.nome}
                  {d === null ? '' : ` · ${formatarQuadrados(d)}`}
                </option>
              );
            })}
          </Select>
        </Field>
        {hesita && alvo?.afinidade && (
          <p className="small muted" role="note">
            {alvo.nome} tem afinidade com {nomeDoElementoOp2(alvo.afinidade)}: na 1ª rodada, as
            criaturas desse elemento não o atacam se houver outro alvo (Cap. 6).
          </p>
        )}

        <Field label="Arma">
          <Select
            value={escolha}
            onChange={(e) => {
              setEscolha(e.target.value);
            }}
          >
            {armas.map((a, i) => (
              <option key={`${a.nome}-${String(i)}`} value={String(i)}>
                {a.nome} · {a.d6DoPoder ? `${String(a.d6DoPoder)}d6` : a.base}
                {a.bonus ? `${a.bonus > 0 ? '+' : ''}${String(a.bonus)}` : ''} ·{' '}
                {NOMES_DO_ALCANCE[a.alcance]}
              </option>
            ))}
            {golpes.map((g, i) => (
              <option key={`g-${g.nome}-${String(i)}`} value={`g${String(i)}`}>
                {g.nome} · {g.base}
                {g.bonus ? `${g.bonus > 0 ? '+' : ''}${String(g.bonus)}` : ''} ·{' '}
                {NOMES_DO_ALCANCE[g.alcance]}
              </option>
            ))}
            {mestre && <option value="outra">Outra arma…</option>}
          </Select>
        </Field>

        {escolha === 'outra' && (
          <div className="col" style={{ gap: 8 }}>
            {atacante.ficha?.ataques && <p className="small muted">{atacante.ficha.ataques}</p>}
            <div className="row" style={{ gap: 8 }}>
              <Field label="Nome" className="grow">
                <Input
                  value={outra.nome}
                  maxLength={60}
                  onChange={(e) => {
                    setOutra({ ...outra, nome: e.target.value });
                  }}
                />
              </Field>
              <Field label="Dano">
                <Select
                  value={outra.base}
                  onChange={(e) => {
                    setOutra({ ...outra, base: e.target.value === 'RB' ? 'RB' : 'RA' });
                  }}
                >
                  <option value="RA">RA</option>
                  <option value="RB">RB</option>
                </Select>
              </Field>
              <Field label="Bônus">
                <Input
                  type="number"
                  value={String(outra.bonus)}
                  style={{ width: 64 }}
                  onChange={(e) => {
                    setOutra({ ...outra, bonus: Math.trunc(Number(e.target.value)) || 0 });
                  }}
                />
              </Field>
            </div>
            <Field label="Alcance">
              <Select
                value={outra.alcance}
                onChange={(e) => {
                  const valor = e.target.value as ArmaOp2['alcance'];
                  setOutra({ ...outra, alcance: valor });
                }}
              >
                {(Object.keys(NOMES_DO_ALCANCE) as ArmaOp2['alcance'][]).map((a) => (
                  <option key={a} value={a}>
                    {NOMES_DO_ALCANCE[a]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        )}

        <div className="row" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <Field label="Bônus de dano" {...(!bonusValido && { error: 'De −20 a 40.' })}>
            <Input
              type="number"
              value={bonusDano}
              style={{ width: 80 }}
              onChange={(e) => {
                setBonusDano(e.target.value);
              }}
            />
          </Field>
          <Checkbox
            label={
              fracoPelaAfinidadeDoAlvo
                ? 'Alvo fraco ao elemento (dobra · afinidade)'
                : 'Alvo fraco ao elemento (dobra)'
            }
            checked={fraco || fracoPelaAfinidadeDoAlvo}
            disabled={fracoPelaAfinidadeDoAlvo}
            onChange={(e) => {
              setFraco(e.target.checked);
            }}
          />
          <Checkbox
            label={
              arma.base === 'RB' ? 'Só derrubar (não letal)' : 'Só derrubar (não letal, −1 passo)'
            }
            checked={naoLetal}
            onChange={(e) => {
              setNaoLetal(e.target.checked);
            }}
          />
          {ehADistancia(arma) && (
            <Checkbox
              label="Cobertura parcial (DT 10)"
              checked={cobertura}
              onChange={(e) => {
                setCobertura(e.target.checked);
              }}
            />
          )}
          {comMira && (
            <Checkbox
              label="Mirar antes (ação menor · +1 passo em Pontaria)"
              checked={mirando}
              disabled={andou}
              onChange={(e) => {
                setMirar(e.target.checked);
              }}
            />
          )}
          {mirando && comDisparoLetal && (
            <Checkbox
              label={`Disparo letal (${String(custoDoDisparo)} PD · +d6 de dano)`}
              checked={letal}
              disabled={semPdParaODisparo}
              onChange={(e) => {
                setDisparoLetal(e.target.checked);
              }}
            />
          )}
        </div>
        {comMira && andou && (
          <p className="small muted">Já andou neste turno: quem mira fica parado na rodada.</p>
        )}
        {ficha && (
          <ChipsDeGastos
            ficha={ficha}
            pericias={[periciaDoAtaque]}
            armados={armados}
            aoMudar={setArmados}
          />
        )}
        {fonte.tipo === 'ficha' && visaoTermicaAtiva(fonte.ficha.itens) && (
          <Note>Visão térmica ativa: ignora penalidades por escuridão e fumaça.</Note>
        )}
      </div>
    </Modal>
  );
}

/** A reação de quem foi atacado: o jogador do alvo, ou o mestre pela ameaça (ou pelo ausente). */
export function JanelaDeReacao({
  open,
  onClose,
  combate,
  ataque,
  enviar,
  ficha = null,
  mestre = false,
}: {
  open: boolean;
  onClose: () => void;
  combate: EstadoDoCombate;
  ataque: AtaqueNoCombate;
  enviar: Enviar;
  /** O mestre pode deixar uma condição de fora da rolagem (issue 237). */
  mestre?: boolean;
  /** A ficha de quem reage, para gastar Ímpeto e habilidades na rolagem (issue 236). */
  ficha?: FichaOp2 | null;
}) {
  const avisos = useToast();
  const [enviando, setEnviando] = useState<ReacaoOp2 | null>(null);
  const [armados, setArmados] = useState<Armados>(NADA_ARMADO);
  const [pedindoDados, setPedindoDados] = useState<ReacaoOp2 | null>(null);
  const quemReage = combate.participantes.find((p) => p.id === ataque.alvoId);
  const fonte = useFonteDosDados(quemReage, ficha);
  const pericias = ataque.reacoes.flatMap((r) => {
    const p = periciaDaReacao(r);
    return p ? [p] : [];
  });
  const nome = (id: string) => combate.participantes.find((p) => p.id === id)?.nome;
  const atacante = nome(ataque.atacanteId) ?? 'Alguém';
  const alvo = nome(ataque.alvoId) ?? 'o alvo';
  // Pele de cicatriz (Sangue I, Cap. 6): a reação vira +2 de proteção. Pede a reação livre.
  const comPele =
    ficha !== null && conhecePoder(ficha, 'pele-de-cicatriz') && ataque.reacoes.length > 1;

  async function reagir(
    reacao: ReacaoOp2,
    dados?: DadosInformados,
    ignorar: string[] = [],
    pele = false,
  ) {
    setEnviando(reacao);
    const r = await enviar({
      type: 'combat.attackReact',
      ataqueId: ataque.id,
      reacao,
      ...(pele && { peleDeCicatriz: true }),
      ...gastosDaRolagem(ficha, periciaDaReacao(reacao), armados),
      ...(ignorar.length > 0 && { ignorarCondicoes: ignorar }),
      ...(dados && { dados }),
    });
    setEnviando(null);
    if (!r.ok) {
      avisos.show({ type: 'err', title: 'Reação recusada', text: r.motivo });
      return;
    }
    setPedindoDados(null);
  }

  const periciaPedida = pedindoDados && periciaDaReacao(pedindoDados);
  // O revide fere com a arma de corpo a corpo de quem reage: os dados de dano dela, como num
  // ataque (Fúria rubra, Arma Precisa no crítico, rituais ativos).
  const revide =
    pedindoDados === 'revidar' && quemReage
      ? (() => {
          const arma = armaDoRevide(quemReage);
          const doRitual = bonusDeDanoDosRituais(combate.rituaisAtivos, quemReage.id, arma);
          return {
            dados: dadosDeDanoDoAtaque(arma, {
              furiaRubra: quemReage.furiaRubra === true,
              extras: doRitual.dados,
            }),
            texto: ` (${arma.nome})${textoDoBonusDosRituais(doRitual)}`,
          };
        })()
      : null;
  if (open && pedindoDados && periciaPedida && quemReage) {
    return (
      <PedirDados
        participante={quemReage}
        fonte={fonte}
        periciaId={periciaPedida}
        gastos={gastosDaRolagem(ficha, periciaPedida, armados)}
        {...(revide && { dadosDeDano: revide.dados })}
        explicacao={
          pedindoDados === 'revidar'
            ? `Revide contra o ataque de ${atacante} (${ataque.arma.nome}): Luta contra Luta. Quem tiver o maior total fere o outro; o empate é seu${revide?.texto ?? ''}.`
            : `Esquiva contra o ataque de ${atacante} (${ataque.arma.nome}): o ataque precisa passar o seu total de Acrobacia; o empate é seu.`
        }
        penalidades={[
          // As condições e os rituais ativos (Ódio incontrolável) de quem reage.
          ...penalidadesNoCombate(combate, quemReage, {
            periciaId: periciaPedida,
            esquiva: pedindoDados === 'esquivar',
          }),
          // Arma pesada empunhada: −1 passo na esquiva (Cap. 3, "Pesada").
          ...penalidadesDaArmaNaReacao(quemReage, pedindoDados),
        ]}
        mestre={mestre}
        enviando={enviando !== null}
        aoEnviar={(dados, ignorar) => void reagir(pedindoDados, dados, ignorar)}
        aoCancelar={() => {
          setPedindoDados(null);
        }}
      />
    );
  }

  return (
    <Modal open={open} onClose={onClose} title={`Ataque contra ${alvo}`} closeLabel="Depois">
      <div className="col" style={{ gap: 12 }}>
        <p className="small">
          <b>{atacante}</b> ataca com <b>{ataque.arma.nome}</b>
          {ataque.distancia !== null && ` · ${formatarQuadrados(ataque.distancia)}`}
          {ehADistancia(ataque.arma) ? ' (à distância)' : ''}. Como {alvo} reage?
        </p>
        <div className="col" style={{ gap: 6 }} role="group" aria-label="Reações">
          {ataque.reacoes.map((r) => (
            <Button
              key={r}
              variant={r === 'nenhuma' ? 'ghost' : 'secondary'}
              className="ataque-reacao"
              loading={enviando === r}
              disabled={enviando !== null || (fonte.tipo === 'carregando' && !!periciaDaReacao(r))}
              onClick={() => {
                // A reação que rola abre o modal de rolagem; Bloquear e Não reagir vão direto.
                if (periciaDaReacao(r) && fonte.tipo !== 'nenhuma') setPedindoDados(r);
                else void reagir(r);
              }}
            >
              <span className="col" style={{ alignItems: 'flex-start', gap: 2 }}>
                <b>{NOMES_DAS_REACOES[r]}</b>
                <span className="small muted">{AJUDA_DA_REACAO[r]}</span>
              </span>
            </Button>
          ))}
        </div>
        {comPele && (
          <Button
            variant="secondary"
            className="ataque-reacao"
            disabled={enviando !== null || ficha.pd < pdDoPoder(ficha, 'pele-de-cicatriz')}
            onClick={() => void reagir('nenhuma', undefined, [], true)}
          >
            <span className="col" style={{ alignItems: 'flex-start', gap: 2 }}>
              <b>Pele de cicatriz</b>
              <span className="small muted">
                {pdDoPoder(ficha, 'pele-de-cicatriz')} PD: a sua proteção sobe +
                {PROTECAO_DA_PELE_DE_CICATRIZ} contra este golpe (gasta a reação; o ataque vai
                contra DT 7).
              </span>
            </span>
          </Button>
        )}
        {ficha && pericias.length > 0 && (
          <ChipsDeGastos ficha={ficha} pericias={pericias} armados={armados} aoMudar={setArmados} />
        )}
      </div>
    </Modal>
  );
}

/** Modo assistido: o mestre confere o cálculo, ajusta o valor e aplica em 1 clique. */
export function JanelaDeResolucao({
  combate,
  ataque,
  enviar,
}: {
  combate: EstadoDoCombate;
  ataque: AtaqueNoCombate;
  enviar: Enviar;
}) {
  const avisos = useToast();
  const r = ataque.resolucao;
  const [valor, setValor] = useState(String(r?.dano ?? 0));
  const [enviando, setEnviando] = useState(false);
  if (!r) return null;
  const nome = (id: string | null) =>
    id ? (combate.participantes.find((p) => p.id === id)?.nome ?? null) : null;
  const atacante = nome(ataque.atacanteId) ?? 'Atacante';
  const sofre = nome(r.sofreId);
  const quanto = Number(valor);
  const valido = Number.isInteger(quanto) && quanto >= 0 && quanto <= 999;

  async function mandar(comando: ComandoDaMesa, titulo: string) {
    setEnviando(true);
    const resposta = await enviar(comando);
    setEnviando(false);
    if (!resposta.ok) avisos.show({ type: 'err', title: titulo, text: resposta.motivo });
  }

  return (
    <Modal
      open
      onClose={() =>
        void mandar({ type: 'combat.attackCancel', ataqueId: ataque.id }, 'Não deu para descartar')
      }
      title={`${atacante} → ${nome(ataque.alvoId) ?? 'alvo'}`}
      closeLabel="Descartar"
      footer={
        <div className="row end" style={{ gap: 8 }}>
          <Button
            variant="ghost"
            disabled={enviando}
            onClick={() =>
              void mandar(
                { type: 'combat.attackCancel', ataqueId: ataque.id },
                'Não deu para descartar',
              )
            }
          >
            Descartar
          </Button>
          <Button
            variant="primary"
            loading={enviando}
            disabled={!valido}
            onClick={() =>
              void mandar(
                { type: 'combat.attackApply', ataqueId: ataque.id, valor: quanto },
                'Não deu para aplicar o dano',
              )
            }
          >
            {r.execucao ? 'Aplicar: morre na hora' : `Aplicar −${valido ? String(quanto) : '?'} PV`}
          </Button>
        </div>
      }
    >
      <div className="col" style={{ gap: 10 }}>
        <p className="small">
          {ataque.arma.nome} · {NOMES_DAS_REACOES[r.reacao]}
        </p>
        <p className="small muted">{textoDasRolagens(r)}</p>
        <p className="small">
          {textoDoDesfecho({
            ...r,
            atacanteId: ataque.atacanteId,
            sofreNome: sofre,
            aplicado: false,
          })}
        </p>
        {r.calculo && <p className="small muted">{textoDoCalculo(r.calculo)}</p>}
        <Field
          label={`Dano em ${sofre ?? 'quem sofre'}`}
          {...(!valido && { error: 'De 0 a 999.' })}
        >
          <Input
            type="number"
            min={0}
            max={999}
            value={valor}
            style={{ width: 96 }}
            onChange={(e) => {
              setValor(e.target.value);
            }}
          />
        </Field>
      </div>
    </Modal>
  );
}

/**
 * A luta pela vida (v1.2, Cap. 4, "0 PV"): no turno de quem está morrendo, o Vigor DT 7 no lugar de
 * agir. Os dados vêm do modal de rolagem, como no ataque; o servidor anota a marca e passa a vez.
 */
export function ModalLutaPelaVida({
  participante,
  enviar,
  aoFechar,
}: {
  participante: ParticipanteDoCombate;
  enviar: Enviar;
  aoFechar: () => void;
}) {
  const avisos = useToast();
  const [enviando, setEnviando] = useState(false);
  const fonte = useFonteDosDados(participante, null);
  const marcas = participante.morrendo ?? { sucessos: 0, falhas: 0 };

  async function mandar(dados: DadosInformados) {
    setEnviando(true);
    const r = await enviar({ type: 'combat.deathSave', participanteId: participante.id, dados });
    setEnviando(false);
    if (!r.ok) {
      avisos.show({ type: 'err', title: 'Não deu para rolar o Vigor', text: r.motivo });
      return;
    }
    aoFechar();
  }

  if (fonte.tipo === 'carregando') return null;
  if (fonte.tipo === 'nenhuma') {
    return (
      <Modal
        open
        title={`${participante.nome} · Vigor DT ${String(DT_TESTE_DE_MORTE)}`}
        onClose={aoFechar}
        footer={
          <Button variant="primary" onClick={aoFechar}>
            Fechar
          </Button>
        }
      >
        <p className="small">
          {participante.nome} não tem ficha para rolar: role o Vigor na mão e anote no menu ⋯.
        </p>
      </Modal>
    );
  }
  return (
    <PedirDados
      participante={participante}
      fonte={fonte}
      periciaId="vigor"
      gastos={{}}
      explicacao={
        <>
          Lutando pela vida: Vigor contra DT {DT_TESTE_DE_MORTE}, no lugar de agir. 3 sucessos
          estabilizam; 3 falhas, morre. Até agora: {marcas.sucessos} ✓ · {marcas.falhas} ✗.
        </>
      }
      enviando={enviando}
      aoEnviar={(dados) => void mandar(dados)}
      aoCancelar={aoFechar}
    />
  );
}

/** "; Arma atroz: +2 de dano; Amaldiçoar arma: +d6" — os rituais ativos no golpe. */
function textoDoBonusDosRituais(r: ReturnType<typeof bonusDeDanoDosRituais>): string {
  const partes = [
    ...r.fixos.map((b) => `${b.origem}: +${String(b.valor)} de dano`),
    ...r.dados.map((d) => `${d.origem}: +d6 de dano`),
    ...(r.sangraNoCritico ? ['no crítico, o alvo fica Sangrando'] : []),
    ...(r.semCarga ? ['não gasta carga'] : []),
  ];
  return partes.length > 0 ? `; ${partes.join('; ')}` : '';
}
