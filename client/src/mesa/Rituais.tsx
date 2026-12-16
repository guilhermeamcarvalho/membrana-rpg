// Conjurar pela mesa (issue 236, Cap. 6 "Conjurar"): os rituais que o personagem conhece, com o custo
// em PD (+1 sem o kit de componentes) e a forma ampliada quando o NEX alcança. Conjurar manda
// `ritual.cast`: o servidor confere de novo, cobra o PD e, no combate, gasta a ação importante.
// O ritual que o alvo resiste pede o teste (Emoção + Ocultismo, Cap. 6) e, no combate, os alvos
// que quem conjura escolhe, marcando quem é fraco ao elemento; a cura e a transfusão vão para quem
// quem conjura escolhe, sem teste. Os outros rituais só pagam o custo: o mestre narra o efeito.
// O ritual de Medo não pede kit e, depois, pede a Disciplina DT 10 (falhou: d6 de dano mental).
import { useState } from 'react';
import {
  ALVOS_DA_AREA,
  ATRIBUTO_DO_RITUAL,
  DT_DA_DISCIPLINA_DO_MEDO,
  efeitoDoRitual,
  ELEMENTOS_OP2,
  ErroDeRegra,
  formaAmpliada,
  nomeDaPericia,
  nomeDoElementoDoRitual,
  PERICIA_DO_RITUAL,
  pedidoDoRitual,
  penalidadesDasCondicoes,
  prepararConjuracao,
  prepararTeste,
  ritualPorId,
  type ComandoDaMesa,
  type ConjuracaoDoRitual,
  type ContextoDaRolagem,
  type DadosInformados,
  type EfeitoDoRitual,
  type EstadoDoCombate,
  type FichaOp2,
  type ParticipanteDoCombate,
  type RespostaDoComando,
  type RitualOp2,
} from '@membrana/shared';
import { Button, Checkbox, Input, Modal, ModalDaRolagem, Select, useToast } from '../ui/index.ts';

type Conferida =
  | { custo: number; recusa: null; conjuracao: ConjuracaoDoRitual }
  | { custo: null; recusa: string; conjuracao: null };

/** O custo de conjurar agora, ou o motivo de não dar (sem PD, sem NEX). */
function conferir(ficha: FichaOp2, ritualId: string, ampliado: boolean): Conferida {
  try {
    const conjuracao = prepararConjuracao(ficha, ritualId, { ampliado });
    return { custo: conjuracao.custo, recusa: null, conjuracao };
  } catch (erro) {
    if (erro instanceof ErroDeRegra) return { custo: null, recusa: erro.message, conjuracao: null };
    throw erro;
  }
}

/** O que mexe no custo e no depois: o kit do elemento, a Sobrecarga e o Medo. */
function notasDaConjuracao(c: ConjuracaoDoRitual): string[] {
  const notas: string[] = [];
  if (c.medo) {
    notas.push(
      `Medo: sem componentes. Depois, Disciplina DT ${String(DT_DA_DISCIPLINA_DO_MEDO)}; falhou, d6 de dano mental.`,
    );
  }
  if (c.semKit) notas.push(`+1 PD: sem o kit de ${nomeDoElementoDoRitual(c.ritual)}.`);
  if (c.kitSemElemento) {
    notas.push(
      'Seu kit de componentes não diz o elemento: escolha na ficha (por ora, vale para todos).',
    );
  }
  if (c.afinidade === 'mesma') {
    notas.push(`−1 PD e sem kit: afinidade com ${nomeDoElementoDoRitual(c.ritual)}.`);
  }
  if (c.afinidade === 'vencida') {
    notas.push(`+1 PD: ${nomeDoElementoDoRitual(c.ritual)} vence a sua afinidade.`);
  }
  if (c.sobrecarga) notas.push('+1 PD: Sobrecarga (esgotamento mental).');
  return notas;
}

/** O ritual escolhido, esperando os alvos (e o teste). */
interface Escolha {
  ritual: RitualOp2;
  ampliado: boolean;
  custo: number;
  /** Nulo: só o Medo pede rolagem (a Disciplina). */
  efeito: EfeitoDoRitual | null;
  medo: boolean;
}

type Rolagem = 'ritual' | 'disciplina';

const nomeDoElemento = (id: string) => ELEMENTOS_OP2.find((e) => e.id === id)?.nome ?? id;

/** Os passos que as condições de quem conjura tiram do teste, como o servidor vai tirar. */
function penalidadesNoTeste(
  combate: EstadoDoCombate | null,
  eu: ParticipanteDoCombate | null,
  contexto: ContextoDaRolagem,
) {
  if (!combate || !eu || (combate.modoAutomacao ?? 'assistido') === 'manual') return [];
  return penalidadesDasCondicoes(eu.condicoes, contexto);
}

type ExtraDoRitual = Partial<Extract<ComandoDaMesa, { type: 'ritual.cast' }>>;

export function JanelaDeRituais({
  open,
  onClose,
  ficha,
  personagemId,
  combate = null,
  enviar,
}: {
  open: boolean;
  onClose: () => void;
  ficha: FichaOp2;
  personagemId: string;
  /** No combate, os alvos vêm dos participantes. */
  combate?: EstadoDoCombate | null;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}) {
  const avisos = useToast();
  const [enviando, setEnviando] = useState<string | null>(null);
  const [escolha, setEscolha] = useState<Escolha | null>(null);
  const [rolando, setRolando] = useState<Rolagem | null>(null);
  // O teste do ritual já rolado, esperando a Disciplina do Medo.
  const [jaRolado, setJaRolado] = useState<ExtraDoRitual>({});
  const [erro, setErro] = useState<string | null>(null);
  const [alvos, setAlvos] = useState<Record<string, { fraco: boolean }>>({});
  const [curado, setCurado] = useState<string>('');
  const [transfusao, setTransfusao] = useState<Record<string, string>>({});
  const rituais = ficha.rituais.flatMap((id) => {
    const r = ritualPorId(id);
    return r ? [r] : [];
  });
  const ativo = combate?.ativo ? combate : null;
  const eu = ativo?.participantes.find((p) => p.personagemId === personagemId) ?? null;
  const outros = ativo?.participantes.filter((p) => p.id !== eu?.id) ?? [];

  async function mandar(
    ritual: RitualOp2,
    ampliado: boolean,
    custo: number,
    extra: ExtraDoRitual = {},
  ) {
    setEnviando(ritual.id);
    const r = await enviar({
      type: 'ritual.cast',
      ritualId: ritual.id,
      personagemId,
      ...(ampliado && { ampliado: true }),
      ...extra,
    });
    setEnviando(null);
    if (!r.ok) {
      if (rolando) setErro(r.motivo);
      else avisos.show({ type: 'err', title: 'Ritual recusado', text: r.motivo });
      return;
    }
    avisos.show({
      type: 'ok',
      title: `${ritual.nome} conjurado`,
      text: `−${String(custo)} PD`,
    });
    onClose();
  }

  function conjurar(ritual: RitualOp2, ampliado: boolean, conjuracao: ConjuracaoDoRitual) {
    const { custo, medo } = conjuracao;
    const efeito = efeitoDoRitual(ritual.id, ampliado);
    setErro(null);
    setJaRolado({});
    // Sem efeito na mesa, ou cura fora do combate: só paga (a cura sai rolada no registro); o Medo
    // ainda pede a Disciplina.
    if (!efeito || (!ativo && efeito.tipo !== 'resistencia')) {
      if (medo) {
        setEscolha({ ritual, ampliado, custo, efeito: null, medo });
        setRolando('disciplina');
      } else void mandar(ritual, ampliado, custo);
      return;
    }
    setAlvos({});
    setCurado(eu?.id ?? '');
    setTransfusao({});
    setEscolha({ ritual, ampliado, custo, efeito, medo });
  }

  function cancelarRolagem() {
    setRolando(null);
    // Sem alvos a escolher, volta para a lista.
    if (!escolha?.efeito) setEscolha(null);
  }

  if (escolha && rolando === 'ritual') {
    const { ritual, ampliado, custo, medo } = escolha;
    const penalidades = penalidadesNoTeste(ativo, eu, {
      periciaId: PERICIA_DO_RITUAL,
      atributo: ATRIBUTO_DO_RITUAL,
    });
    const { teste } = prepararTeste(ficha, pedidoDoRitual({ penalidades }));
    const escolhidos = Object.entries(alvos).map(([participanteId, a]) => ({
      participanteId,
      ...(a.fraco && { fraco: true }),
    }));
    return (
      <ModalDaRolagem
        titulo={`${ficha.nome} · ${ritual.nome}`}
        explicacao="Emoção + Ocultismo: o total é a DT de resistência de todos os alvos (+3 no sucesso crítico). Na falha crítica, o PD já foi e o mestre escolhe o que sai errado."
        teste={teste}
        pedeFalhaCritica={false}
        enviando={enviando !== null}
        erro={erro}
        aoEnviar={(dados: DadosInformados) => {
          const extra = { dados, ...(escolhidos.length > 0 && { alvos: escolhidos }) };
          if (medo) {
            setJaRolado(extra);
            setRolando('disciplina');
          } else void mandar(ritual, ampliado, custo, extra);
        }}
        aoCancelar={cancelarRolagem}
      />
    );
  }

  if (escolha && rolando === 'disciplina') {
    const { ritual, ampliado, custo } = escolha;
    const penalidades = penalidadesNoTeste(ativo, eu, { periciaId: 'disciplina' });
    const { teste } = prepararTeste(ficha, {
      periciaId: 'disciplina',
      dt: DT_DA_DISCIPLINA_DO_MEDO,
      penalidades,
    });
    return (
      <ModalDaRolagem
        titulo={`${ficha.nome} · Disciplina (${ritual.nome})`}
        explicacao={`Ritual de Medo: o conjurador é o componente. Disciplina DT ${String(DT_DA_DISCIPLINA_DO_MEDO)}; se falhar, sofre d6 de dano mental.`}
        teste={teste}
        pedeFalhaCritica
        enviando={enviando !== null}
        erro={erro}
        aoEnviar={(disciplina: DadosInformados) => {
          void mandar(ritual, ampliado, custo, { ...jaRolado, disciplina });
        }}
        aoCancelar={cancelarRolagem}
      />
    );
  }

  return (
    <Modal open={open} onClose={onClose} title={escolha?.efeito ? escolha.ritual.nome : 'Rituais'}>
      {escolha?.efeito ? (
        <AlvosDoRitual
          escolha={{ ...escolha, efeito: escolha.efeito }}
          noCombate={ativo !== null}
          outros={outros}
          eu={eu}
          alvos={alvos}
          aoMudarAlvos={setAlvos}
          curado={curado}
          aoMudarCurado={setCurado}
          transfusao={transfusao}
          aoMudarTransfusao={setTransfusao}
          enviando={enviando !== null}
          aoVoltar={() => {
            setEscolha(null);
          }}
          aoRolar={() => {
            setErro(null);
            setRolando('ritual');
          }}
          aoConjurar={(extra) => {
            void mandar(escolha.ritual, escolha.ampliado, escolha.custo, extra);
          }}
        />
      ) : rituais.length === 0 ? (
        <p className="small muted">{ficha.nome} não conhece rituais. Eles entram pela ficha.</p>
      ) : (
        <div className="col" style={{ gap: 10 }}>
          {rituais.map((ritual) => {
            const normal = conferir(ficha, ritual.id, false);
            const forma = formaAmpliada(ritual);
            const ampliada = ficha.nex >= forma.nex ? conferir(ficha, ritual.id, true) : null;
            return (
              <div key={ritual.id} className="col hud-ritual" style={{ gap: 4 }}>
                <div className="row between" style={{ gap: 8 }}>
                  <span className="small">
                    <b>{ritual.nome}</b>
                    <span className="muted">
                      {' '}
                      · {ritual.circulo}º círculo
                      {normal.custo !== null && ` · ${String(normal.custo)} PD`}
                    </span>
                  </span>
                  <div className="row" style={{ gap: 6 }}>
                    {ampliada && (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Conjurar ${ritual.nome} ampliado`}
                        title={ampliada.recusa ?? `${String(ampliada.custo)} PD`}
                        disabled={ampliada.recusa !== null || enviando !== null}
                        onClick={() => {
                          if (ampliada.conjuracao) conjurar(ritual, true, ampliada.conjuracao);
                        }}
                      >
                        Ampliado
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="primary"
                      aria-label={`Conjurar ${ritual.nome}`}
                      loading={enviando === ritual.id}
                      disabled={normal.recusa !== null || enviando !== null}
                      onClick={() => {
                        if (normal.conjuracao) conjurar(ritual, false, normal.conjuracao);
                      }}
                    >
                      Conjurar
                    </Button>
                  </div>
                </div>
                <span className="small muted">{ritual.efeito}</span>
                {normal.conjuracao &&
                  notasDaConjuracao(normal.conjuracao).map((nota) => (
                    <span key={nota} className="small">
                      {nota}
                    </span>
                  ))}
                {normal.recusa && <span className="small red">{normal.recusa}</span>}
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}

type Extra = Partial<Extract<ComandoDaMesa, { type: 'ritual.cast' }>>;

/** O passo dos alvos: quem resiste (e quem é fraco), quem é curado, ou quanto vai para cada aliado. */
function AlvosDoRitual({
  escolha,
  noCombate,
  outros,
  eu,
  alvos,
  aoMudarAlvos,
  curado,
  aoMudarCurado,
  transfusao,
  aoMudarTransfusao,
  enviando,
  aoVoltar,
  aoRolar,
  aoConjurar,
}: {
  escolha: Escolha & { efeito: EfeitoDoRitual };
  noCombate: boolean;
  outros: readonly ParticipanteDoCombate[];
  eu: ParticipanteDoCombate | null;
  alvos: Record<string, { fraco: boolean }>;
  aoMudarAlvos: (alvos: Record<string, { fraco: boolean }>) => void;
  curado: string;
  aoMudarCurado: (id: string) => void;
  transfusao: Record<string, string>;
  aoMudarTransfusao: (t: Record<string, string>) => void;
  enviando: boolean;
  aoVoltar: () => void;
  aoRolar: () => void;
  aoConjurar: (extra: Extra) => void;
}) {
  const { ritual, ampliado, custo, efeito } = escolha;
  const voltar = (
    <Button size="sm" variant="ghost" onClick={aoVoltar} disabled={enviando}>
      Voltar
    </Button>
  );
  const cabecalho = (
    <span className="small muted">
      {ampliado ? `${ritual.efeito} Ampliado: ${ritual.ampliado}` : ritual.efeito} · {String(custo)}{' '}
      PD
    </span>
  );

  if (efeito.tipo === 'resistencia') {
    const limite = efeito.alvos ?? ALVOS_DA_AREA;
    const marcados = Object.keys(alvos).length;
    return (
      <div className="col" style={{ gap: 10 }}>
        {cabecalho}
        <span className="small">
          Os alvos resistem com <b>{nomeDaPericia(efeito.pericia)}</b> contra o seu teste:{' '}
          {efeito.sucesso === 'metade' ? 'quem passa sofre metade' : 'quem passa evita o efeito'}.
        </span>
        {efeito.aviso && <span className="small muted">{efeito.aviso}</span>}
        {noCombate ? (
          <div className="col" style={{ gap: 4 }} role="group" aria-label="Alvos do ritual">
            <span className="small">
              {efeito.alvos === null
                ? 'Quem está na área:'
                : `Até ${String(limite)} ${limite === 1 ? 'alvo' : 'alvos'}:`}
            </span>
            {outros.map((p) => {
              const marcado = p.id in alvos;
              return (
                <div key={p.id} className="row" style={{ gap: 12 }}>
                  <Checkbox
                    label={p.nome}
                    checked={marcado}
                    disabled={!marcado && marcados >= limite}
                    onChange={(e) => {
                      aoMudarAlvos(
                        e.target.checked
                          ? { ...alvos, [p.id]: { fraco: false } }
                          : Object.fromEntries(Object.entries(alvos).filter(([id]) => id !== p.id)),
                      );
                    }}
                  />
                  {marcado && efeito.dano && efeito.elemento && (
                    <Checkbox
                      label={`fraco a ${nomeDoElemento(efeito.elemento)}`}
                      aria-label={`${p.nome} é fraco a ${nomeDoElemento(efeito.elemento)}`}
                      checked={alvos[p.id]?.fraco ?? false}
                      onChange={(e) => {
                        aoMudarAlvos({ ...alvos, [p.id]: { fraco: e.target.checked } });
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <span className="small muted">
            Fora do combate, o teste e a DT vão ao registro, e o mestre narra o efeito.
          </span>
        )}
        <div className="row between">
          {voltar}
          <Button size="sm" variant="primary" onClick={aoRolar} disabled={enviando}>
            Rolar o teste
          </Button>
        </div>
      </div>
    );
  }

  if (efeito.tipo === 'cura') {
    const todos = [...(eu ? [eu] : []), ...outros];
    return (
      <div className="col" style={{ gap: 10 }}>
        {cabecalho}
        <label className="col small" style={{ gap: 4 }}>
          Quem recupera {efeito.cura} PV
          <Select
            value={curado}
            onChange={(e) => {
              aoMudarCurado(e.target.value);
            }}
          >
            {todos.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </Select>
        </label>
        <div className="row between">
          {voltar}
          <Button
            size="sm"
            variant="primary"
            loading={enviando}
            disabled={!curado}
            onClick={() => {
              aoConjurar({ alvos: [{ participanteId: curado }] });
            }}
          >
            Conjurar
          </Button>
        </div>
      </div>
    );
  }

  const partes = outros.flatMap((p) => {
    const pv = Number(transfusao[p.id] ?? '');
    return Number.isInteger(pv) && pv > 0 ? [{ participanteId: p.id, pv }] : [];
  });
  const soma = partes.reduce((t, a) => t + a.pv, 0);
  return (
    <div className="col" style={{ gap: 10 }}>
      {cabecalho}
      <span className="small">
        Você perde até {efeito.maximo} PV; cada aliado recupera o que você der a ele.
      </span>
      {outros.map((p) => (
        <label key={p.id} className="row small" style={{ gap: 8 }}>
          <span style={{ flex: 1 }}>{p.nome}</span>
          <Input
            type="number"
            min={0}
            max={efeito.maximo}
            aria-label={`PV para ${p.nome}`}
            value={transfusao[p.id] ?? ''}
            style={{ width: 70 }}
            onChange={(e) => {
              aoMudarTransfusao({ ...transfusao, [p.id]: e.target.value });
            }}
          />
        </label>
      ))}
      <span className={soma > efeito.maximo ? 'small red' : 'small muted'}>
        Você perde {soma} de {efeito.maximo} PV.
      </span>
      <div className="row between">
        {voltar}
        <Button
          size="sm"
          variant="primary"
          loading={enviando}
          disabled={soma === 0 || soma > efeito.maximo}
          onClick={() => {
            aoConjurar({ transfusao: partes });
          }}
        >
          Conjurar
        </Button>
      </div>
    </div>
  );
}

/**
 * Falha crítica no teste do ritual (Cap. 6): o PD já foi e o ritual sai errado. Só o mestre vê; ele
 * escolhe: atinge um aliado (que resiste contra o total do teste), quem conjurou sofre d6 de dano
 * mental, ou o ritual chama a atenção de algo do Outro Lado.
 */
export function CartaoDoRitualErrado({
  combate,
  enviar,
}: {
  combate: EstadoDoCombate;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}) {
  const avisos = useToast();
  const [ocupado, setOcupado] = useState(false);
  const errado = combate.ritualErrado;
  const outros = combate.participantes.filter((p) => p.id !== errado?.participanteId);
  const [aliadoId, setAliadoId] = useState('');
  if (!errado) return null;
  const conjurador = combate.participantes.find((p) => p.id === errado.participanteId);
  const efeito = efeitoDoRitual(errado.ritualId, errado.ampliado);
  const atinge = efeito?.tipo === 'resistencia';
  const aliado = aliadoId || outros[0]?.id || '';

  async function escolher(comando: Extract<ComandoDaMesa, { type: 'ritual.mishap' }>) {
    setOcupado(true);
    const r = await enviar(comando);
    setOcupado(false);
    if (!r.ok) avisos.show({ type: 'err', title: 'Não deu para escolher', text: r.motivo });
  }

  return (
    <section className="result cartao-ataque" aria-label="O ritual saiu errado" aria-live="polite">
      <div className="result-h">
        <b>
          {errado.ritualNome}: o ritual sai errado
          {conjurador && <span className="muted"> · {conjurador.nome}</span>}
        </b>
      </div>
      <div className="col cartao-ataque-corpo" style={{ gap: 8 }}>
        <span className="small muted">
          Falha crítica no teste do ritual: o PD já foi gasto. Escolha o que acontece.
        </span>
        {atinge && outros.length > 0 && (
          <div className="row" style={{ gap: 6 }}>
            <Select
              aria-label="Aliado que o ritual atinge"
              value={aliado}
              onChange={(e) => {
                setAliadoId(e.target.value);
              }}
            >
              {outros.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </Select>
            <Button
              size="sm"
              variant="secondary"
              disabled={ocupado}
              onClick={() =>
                void escolher({ type: 'ritual.mishap', escolha: 'aliado', aliadoId: aliado })
              }
            >
              Atinge um aliado
            </Button>
          </div>
        )}
        <div className="row" style={{ gap: 6 }}>
          <Button
            size="sm"
            variant="secondary"
            disabled={ocupado || !conjurador}
            onClick={() => void escolher({ type: 'ritual.mishap', escolha: 'mental' })}
          >
            d6 de dano mental
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={ocupado}
            onClick={() => void escolher({ type: 'ritual.mishap', escolha: 'outro-lado' })}
          >
            Chama o Outro Lado
          </Button>
        </div>
      </div>
    </section>
  );
}
