// O ataque na mesa (issue 235): a janela de atacar (alvo, arma, modificadores), a de reagir (para quem
// foi atacado) e a de resolução do mestre no modo assistido ("Aplicar −X PV"). O servidor rola e
// calcula tudo; aqui só se escolhe e se mostra. Com dados físicos, quem rola na mão informa os
// valores antes de mandar: o jogador segue o modo da ficha; o mestre escolhe a cada rolagem.
import { useState } from 'react';
import {
  alcanceDoAtaque,
  armaDoGolpe,
  DESARMADO,
  ehADistancia,
  NOMES_DAS_REACOES,
  periciaDaReacao,
  type ArmaOp2,
  type AtaqueNoCombate,
  type ComandoDaMesa,
  type DadosInformados,
  type EstadoDoCombate,
  type FichaOp2,
  type ModoDeAutomacao,
  type ParticipanteDoCombate,
  type PericiaOp2,
  type ReacaoOp2,
  type RespostaDoComando,
  type TokenNaMesa,
} from '@membrana/shared';
import {
  Button,
  Checkbox,
  Field,
  Input,
  Modal,
  ModalDadosFisicos,
  Select,
  useToast,
} from '../ui/index.ts';
import { NADA_ARMADO, type Armados } from '../pages/Ficha/extras.ts';
import { ModalDadosDaAmeaca } from './DadosDaAmeaca.tsx';
import { ChipsDeGastos, gastosDaRolagem } from './GastosDaRolagem.tsx';
import { textoDasRolagens, textoDoCalculo, textoDoDesfecho } from './textosDoAtaque.ts';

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
 * Pede os dados físicos de uma rolagem: pela ficha do personagem (com o Ímpeto, as habilidades e a
 * falha crítica) ou pelos dados do Escudo da ameaça. Sem DT: o teste oposto se decide no servidor.
 */
function PedirDados({
  participante,
  ficha,
  periciaId,
  gastos,
  enviando,
  aoEnviar,
  aoCancelar,
}: {
  participante: ParticipanteDoCombate;
  ficha: FichaOp2 | null;
  periciaId: PericiaOp2;
  gastos: ReturnType<typeof gastosDaRolagem>;
  enviando: boolean;
  aoEnviar: (dados: DadosInformados) => void;
  aoCancelar: () => void;
}) {
  if (ficha) {
    return (
      <ModalDadosFisicos
        ficha={ficha}
        pedido={{ periciaId, dt: null, ...gastos }}
        enviando={enviando}
        ocultarVeredito
        aoEnviar={(relato) => {
          if (relato.resultado.modo !== 'dados') return;
          aoEnviar({
            valores: relato.resultado.valores,
            ...(relato.falhaCritica && { falhaCritica: relato.falhaCritica }),
          });
        }}
        aoCancelar={aoCancelar}
      />
    );
  }
  if (!participante.ficha) return null;
  return (
    <ModalDadosDaAmeaca
      nome={participante.nome}
      ficha={participante.ficha}
      periciaId={periciaId}
      enviando={enviando}
      aoEnviar={(valores) => {
        aoEnviar({ valores });
      }}
      aoCancelar={aoCancelar}
    />
  );
}

/** O mestre pode rolar na mão por quem tem com que rolar aqui: a ficha aberta ou a do Escudo. */
const mestreRolaNaMao = (ficha: FichaOp2 | null, p: ParticipanteDoCombate | undefined) =>
  !!ficha || !!p?.ficha;

/** A escolha do mestre de rolar na mão. */
function ChaveDaMao({ ligada, aoMudar }: { ligada: boolean; aoMudar: (v: boolean) => void }) {
  return (
    <Checkbox
      label="Rolar na mão (dados físicos)"
      checked={ligada}
      onChange={(e) => {
        aoMudar(e.target.checked);
      }}
    />
  );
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
  const [alvoId, setAlvoId] = useState(
    alvos.some((p) => p.id === alvoInicial) ? (alvoInicial ?? '') : (alvos[0]?.id ?? ''),
  );
  const [armados, setArmados] = useState<Armados>(armadosIniciais);
  const [outra, setOutra] = useState<ArmaOp2>(ARMA_DO_MESTRE);
  const [bonusDano, setBonusDano] = useState('0');
  const [fraco, setFraco] = useState(false);
  const [cobertura, setCobertura] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [escolheuAMao, setEscolheuAMao] = useState(false);
  const [pedindoDados, setPedindoDados] = useState(false);

  if (!atacante) return null;
  const chaveDaMao = mestre && mestreRolaNaMao(ficha, atacante);
  const naMao = mestre ? chaveDaMao && escolheuAMao : ficha?.modoDados === 'fisico';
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
  const bonus = Number(bonusDano);
  const bonusValido = Number.isInteger(bonus) && bonus >= -20 && bonus <= 40;

  async function atacar(dadosFisicos?: DadosInformados) {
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
      ...gastosDaRolagem(ficha, periciaDoAtaque, armados),
      ...(dadosFisicos && { dadosFisicos }),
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
        ficha={ficha}
        periciaId={periciaDoAtaque}
        gastos={gastosDaRolagem(ficha, periciaDoAtaque, armados)}
        enviando={enviando}
        aoEnviar={(dados) => void atacar(dados)}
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
            disabled={!alvo || !bonusValido || alcance?.dentro === false}
            onClick={() => {
              if (naMao) setPedindoDados(true);
              else void atacar();
            }}
          >
            Atacar
          </Button>
        </div>
      }
    >
      <div className="col" style={{ gap: 12 }}>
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

        <Field label="Arma">
          <Select
            value={escolha}
            onChange={(e) => {
              setEscolha(e.target.value);
            }}
          >
            {armas.map((a, i) => (
              <option key={`${a.nome}-${String(i)}`} value={String(i)}>
                {a.nome} · {a.base}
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
            label="Alvo fraco ao elemento (dobra)"
            checked={fraco}
            onChange={(e) => {
              setFraco(e.target.checked);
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
        </div>
        {ficha && (
          <ChipsDeGastos
            ficha={ficha}
            pericias={[periciaDoAtaque]}
            armados={armados}
            aoMudar={setArmados}
          />
        )}
        {chaveDaMao && <ChaveDaMao ligada={escolheuAMao} aoMudar={setEscolheuAMao} />}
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
  /** A ficha de quem reage, para gastar Ímpeto e habilidades na rolagem (issue 236). */
  ficha?: FichaOp2 | null;
  /** O mestre escolhe se rola na mão; o jogador segue o modo da ficha. */
  mestre?: boolean;
}) {
  const avisos = useToast();
  const [enviando, setEnviando] = useState<ReacaoOp2 | null>(null);
  const [armados, setArmados] = useState<Armados>(NADA_ARMADO);
  const [escolheuAMao, setEscolheuAMao] = useState(false);
  const [pedindoDados, setPedindoDados] = useState<ReacaoOp2 | null>(null);
  const quemReage = combate.participantes.find((p) => p.id === ataque.alvoId);
  const chaveDaMao = mestre && mestreRolaNaMao(ficha, quemReage);
  const naMao = mestre ? chaveDaMao && escolheuAMao : ficha?.modoDados === 'fisico';
  const pericias = ataque.reacoes.flatMap((r) => {
    const p = periciaDaReacao(r);
    return p ? [p] : [];
  });
  const nome = (id: string) => combate.participantes.find((p) => p.id === id)?.nome;
  const atacante = nome(ataque.atacanteId) ?? 'Alguém';
  const alvo = nome(ataque.alvoId) ?? 'o alvo';

  async function reagir(reacao: ReacaoOp2, dadosFisicos?: DadosInformados) {
    setEnviando(reacao);
    const r = await enviar({
      type: 'combat.attackReact',
      ataqueId: ataque.id,
      reacao,
      ...gastosDaRolagem(ficha, periciaDaReacao(reacao), armados),
      ...(dadosFisicos && { dadosFisicos }),
    });
    setEnviando(null);
    if (!r.ok) {
      avisos.show({ type: 'err', title: 'Reação recusada', text: r.motivo });
      return;
    }
    setPedindoDados(null);
  }

  const periciaPedida = pedindoDados && periciaDaReacao(pedindoDados);
  if (open && pedindoDados && periciaPedida && quemReage) {
    return (
      <PedirDados
        participante={quemReage}
        ficha={ficha}
        periciaId={periciaPedida}
        gastos={gastosDaRolagem(ficha, periciaPedida, armados)}
        enviando={enviando !== null}
        aoEnviar={(dados) => void reagir(pedindoDados, dados)}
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
              disabled={enviando !== null}
              onClick={() => {
                if (naMao && periciaDaReacao(r)) setPedindoDados(r);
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
        {ficha && pericias.length > 0 && (
          <ChipsDeGastos ficha={ficha} pericias={pericias} armados={armados} aoMudar={setArmados} />
        )}
        {chaveDaMao && pericias.length > 0 && (
          <ChaveDaMao ligada={escolheuAMao} aoMudar={setEscolheuAMao} />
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
            Aplicar −{valido ? String(quanto) : '?'} PV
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
