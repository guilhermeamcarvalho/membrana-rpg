// Conjurar pela mesa (issue 236, Cap. 6 "Conjurar"): os rituais que o personagem conhece, com o custo
// em PD (+1 sem o kit de componentes) e a forma ampliada quando o NEX alcança. Conjurar manda
// `ritual.cast`: o servidor confere de novo, cobra o PD e, no combate, gasta a ação importante.
// O ritual que o alvo resiste pede o teste (Emoção + Ocultismo, Cap. 6) e, no combate, os alvos
// que quem conjura escolhe, marcando quem é fraco ao elemento; a cura e a transfusão vão para quem
// quem conjura escolhe, sem teste. Os outros rituais só pagam o custo: o mestre narra o efeito.
// O ritual de Medo não pede kit e, depois, pede a Disciplina DT 10 (falhou: d6 de dano mental).
// O caminho paranormal (Cap. 5) traz opções: Ampliar e Acelerar ritual (Conduíte) e pagar com PV
// (Flagelador); o que o app não aplica aparece como lembrete no topo.
// Dissipar ritual, no combate com rituais ativos, escolhe qual encerrar (ampliado, vários) e rola o
// teste contra o total de quem conjurou (Cap. 6).
// Os rituais de bônus (Arma atroz, Amaldiçoar arma e tecnologia, Ódio incontrolável, Desacelerar
// impacto), no combate, pedem em quem vão, a arma dele e o elemento da maldição; a Armadura de
// sangue vai em quem conjura.
import { useState, type ReactNode } from 'react';
import {
  ALVOS_DA_AREA,
  armaServeAoRitual,
  ATRIBUTO_DO_RITUAL,
  CUSTO_DO_ACELERAR_RITUAL,
  CUSTO_DO_AMPLIAR_RITUAL,
  ehLembrete,
  passosDoCaminhoParanormal,
  PV_POR_PD_DO_FLAGELO,
  RITUAL_DISSIPAR,
  textoDaDuracao,
  temPassoContraDanoMental,
  temPassoParanormal,
  DT_DA_DISCIPLINA_DO_MEDO,
  efeitoDoRitual,
  ELEMENTOS_OP2,
  ErroDeRegra,
  formaAmpliada,
  nomeDaPericia,
  nomeDoElementoDoRitual,
  PERICIA_DO_RITUAL,
  pedidoDoRitual,
  penalidadesNoCombate,
  prepararConjuracao,
  prepararTeste,
  ritualPorId,
  type ComandoDaMesa,
  type ConjuracaoDoRitual,
  type ContextoDaRolagem,
  type ElementoOp2,
  type DadosInformados,
  type EfeitoDoRitual,
  type EstadoDoCombate,
  type FichaOp2,
  type OpcoesDaConjuracao,
  type ParticipanteDoCombate,
  type RespostaDoComando,
  type RitualDeBonus,
  type RitualOp2,
} from '@membrana/shared';
import { Button, Checkbox, Input, Modal, ModalDaRolagem, Select, useToast } from '../ui/index.ts';

type Conferida =
  | { custo: number; recusa: null; conjuracao: ConjuracaoDoRitual }
  | { custo: null; recusa: string; conjuracao: null };

/** As opções do caminho paranormal, marcadas no topo da janela. */
type OpcoesDoCaminho = Omit<OpcoesDaConjuracao, 'ampliado'>;

/** O custo de conjurar agora, ou o motivo de não dar (sem PD, sem NEX). */
function conferir(
  ficha: FichaOp2,
  ritualId: string,
  ampliado: boolean,
  opcoes: OpcoesDoCaminho,
): Conferida {
  try {
    const conjuracao = prepararConjuracao(ficha, ritualId, { ampliado, ...opcoes });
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
  if (c.laminaMaldita) notas.push('−1 PD: Lâmina maldita.');
  return notas;
}

/** O custo para mostrar: "3 PD", ou "6 PV" pelo Poder do flagelo. */
const textoDoCusto = (c: Pick<ConjuracaoDoRitual, 'custo' | 'custoPv'>) =>
  c.custoPv > 0 ? `${String(c.custoPv)} PV` : `${String(c.custo)} PD`;

/** O ritual escolhido, esperando os alvos (e o teste). */
interface Escolha {
  ritual: RitualOp2;
  ampliado: boolean;
  /** "3 PD" ou "6 PV". */
  custo: string;
  /** Ampliar ritual (Conduíte): os alvos dobram. */
  ampliarConduite: boolean;
  /** Nulo: só o Medo pede rolagem (a Disciplina). */
  efeito: EfeitoDoRitual | null;
  medo: boolean;
  /** Dissipar ritual no combate: escolhe os rituais ativos. */
  dissipar?: true;
}

type Rolagem = 'ritual' | 'disciplina';

const nomeDoElemento = (id: string) => ELEMENTOS_OP2.find((e) => e.id === id)?.nome ?? id;

/** Os passos das condições e dos rituais ativos de quem conjura, como o servidor vai tirar. */
const penalidadesNoTeste = (
  combate: EstadoDoCombate | null,
  eu: ParticipanteDoCombate | null,
  contexto: ContextoDaRolagem,
) => penalidadesNoCombate(combate, eu, contexto);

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
  const [opcoes, setOpcoes] = useState<OpcoesDoCaminho>({});
  const [aDissipar, setADissipar] = useState<string[]>([]);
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
    custo: string,
    extra: ExtraDoRitual = {},
  ) {
    setEnviando(ritual.id);
    const r = await enviar({
      type: 'ritual.cast',
      ritualId: ritual.id,
      personagemId,
      ...(ampliado && { ampliado: true }),
      ...(opcoes.ampliarConduite && { ampliarConduite: true }),
      ...(opcoes.acelerar && { acelerar: true }),
      ...(opcoes.pagarComPv && { pagarComPv: true }),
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
      text: `−${custo}`,
    });
    onClose();
  }

  function conjurar(ritual: RitualOp2, ampliado: boolean, conjuracao: ConjuracaoDoRitual) {
    const { medo, ampliarConduite } = conjuracao;
    const custo = textoDoCusto(conjuracao);
    const efeito = efeitoDoRitual(ritual.id, ampliado);
    setErro(null);
    setJaRolado({});
    // Dissipar no combate com rituais ativos: escolhe qual encerrar, e o teste vai contra ele.
    if (ritual.id === RITUAL_DISSIPAR && (ativo?.rituaisAtivos?.length ?? 0) > 0) {
      setADissipar([]);
      setEscolha({ ritual, ampliado, custo, ampliarConduite, efeito: null, medo, dissipar: true });
      return;
    }
    // Sem efeito na mesa, cura ou bônus fora do combate, ou o bônus pessoal: só paga (a cura sai
    // rolada no registro); o Medo ainda pede a Disciplina.
    if (
      !efeito ||
      (!ativo && efeito.tipo !== 'resistencia') ||
      (efeito.tipo === 'bonus' && efeito.alvo === 'pessoal')
    ) {
      if (medo) {
        setEscolha({ ritual, ampliado, custo, ampliarConduite, efeito: null, medo });
        setRolando('disciplina');
      } else void mandar(ritual, ampliado, custo);
      return;
    }
    setAlvos({});
    setCurado(eu?.id ?? '');
    setTransfusao({});
    setEscolha({ ritual, ampliado, custo, ampliarConduite, efeito, medo });
  }

  function cancelarRolagem() {
    setRolando(null);
    // Sem alvos a escolher, volta para a lista.
    if (!escolha?.efeito && !escolha?.dissipar) setEscolha(null);
  }

  if (escolha && rolando === 'ritual') {
    const { ritual, ampliado, custo, medo } = escolha;
    const penalidades = penalidadesNoTeste(ativo, eu, {
      periciaId: PERICIA_DO_RITUAL,
      atributo: ATRIBUTO_DO_RITUAL,
    });
    const { teste } = prepararTeste(ficha, pedidoDoRitual(ficha, { penalidades }));
    const escolhidos = Object.entries(alvos).map(([participanteId, a]) => ({
      participanteId,
      ...(a.fraco && { fraco: true }),
    }));
    return (
      <ModalDaRolagem
        titulo={`${ficha.nome} · ${ritual.nome}`}
        explicacao={
          escolha.dissipar
            ? 'Emoção + Ocultismo contra o total de quem conjurou (DT 10 se não houve teste): o maior vence, e o empate fica com quem conjurou. Na falha crítica, o PD já foi e o mestre escolhe o que sai errado.'
            : 'Emoção + Ocultismo: o total é a DT de resistência de todos os alvos (+3 no sucesso crítico). Na falha crítica, o PD já foi e o mestre escolhe o que sai errado.'
        }
        teste={teste}
        pedeFalhaCritica={false}
        enviando={enviando !== null}
        erro={erro}
        aoEnviar={(dados: DadosInformados) => {
          const extra = {
            dados,
            ...(escolhidos.length > 0 && { alvos: escolhidos }),
            ...(escolha.dissipar && { dissipar: aDissipar }),
          };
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
      // Mente sã (Intuitivo 1) e NEX 7 (Cap. 5): +1 passo cada contra o dano mental do Medo.
      ...(temPassoContraDanoMental(ficha) && { menteSa: true }),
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
    <Modal
      open={open}
      onClose={onClose}
      title={escolha?.efeito || escolha?.dissipar ? escolha.ritual.nome : 'Rituais'}
    >
      {escolha?.dissipar && ativo ? (
        <AlvosDoDissipar
          escolha={escolha}
          combate={ativo}
          marcados={aDissipar}
          aoMudar={setADissipar}
          enviando={enviando !== null}
          aoVoltar={() => {
            setEscolha(null);
          }}
          aoRolar={() => {
            setErro(null);
            setRolando('ritual');
          }}
        />
      ) : escolha?.efeito ? (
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
          <OpcoesDoCaminhoParanormal
            ficha={ficha}
            noCombate={ativo !== null}
            opcoes={opcoes}
            aoMudar={setOpcoes}
          />
          {rituais.map((ritual) => {
            const normal = conferir(ficha, ritual.id, false, opcoes);
            const forma = formaAmpliada(ritual);
            const ampliada =
              ficha.nex >= forma.nex ? conferir(ficha, ritual.id, true, opcoes) : null;
            return (
              <div key={ritual.id} className="col hud-ritual" style={{ gap: 4 }}>
                <div className="row between" style={{ gap: 8 }}>
                  <span className="small">
                    <b>{ritual.nome}</b>
                    <span className="muted">
                      {' '}
                      · {ritual.circulo}º círculo
                      {normal.conjuracao && ` · ${textoDoCusto(normal.conjuracao)}`}
                    </span>
                  </span>
                  <div className="row" style={{ gap: 6 }}>
                    {ampliada && (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Conjurar ${ritual.nome} ampliado`}
                        title={
                          ampliada.conjuracao ? textoDoCusto(ampliada.conjuracao) : ampliada.recusa
                        }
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

/** Dissipar ritual: quais rituais ativos encerrar (um; ampliado, todos os da área). */
function AlvosDoDissipar({
  escolha,
  combate,
  marcados,
  aoMudar,
  enviando,
  aoVoltar,
  aoRolar,
}: {
  escolha: Escolha;
  combate: EstadoDoCombate;
  marcados: readonly string[];
  aoMudar: (ids: string[]) => void;
  enviando: boolean;
  aoVoltar: () => void;
  aoRolar: () => void;
}) {
  const limite = escolha.ampliado ? ALVOS_DA_AREA : 1;
  return (
    <div className="col" style={{ gap: 10 }}>
      <span className="small muted">
        {escolha.ampliado
          ? `${escolha.ritual.efeito} Ampliado: ${escolha.ritual.ampliado}`
          : escolha.ritual.efeito}{' '}
        · {escolha.custo}
      </span>
      <div className="col" style={{ gap: 4 }} role="group" aria-label="Rituais a dissipar">
        <span className="small">
          {escolha.ampliado ? 'Os rituais ativos na área:' : 'O ritual ativo a encerrar:'}
        </span>
        {(combate.rituaisAtivos ?? []).map((r) => {
          const marcado = marcados.includes(r.id);
          return (
            <Checkbox
              key={r.id}
              label={`${r.ritualNome} (${r.nome}, ${textoDaDuracao(r)})`}
              checked={marcado}
              disabled={!marcado && marcados.length >= limite}
              onChange={(e) => {
                aoMudar(
                  e.target.checked ? [...marcados, r.id] : marcados.filter((id) => id !== r.id),
                );
              }}
            />
          );
        })}
      </div>
      <div className="row between">
        <Button size="sm" variant="ghost" onClick={aoVoltar} disabled={enviando}>
          Voltar
        </Button>
        <Button
          size="sm"
          variant="primary"
          onClick={aoRolar}
          disabled={enviando || marcados.length === 0}
        >
          Rolar o teste
        </Button>
      </div>
    </div>
  );
}

/**
 * O caminho paranormal na hora de conjurar (Cap. 5): as opções que mexem no custo e na ação, e os
 * passos que a mesa lembra sozinha.
 */
function OpcoesDoCaminhoParanormal({
  ficha,
  noCombate,
  opcoes,
  aoMudar,
}: {
  ficha: FichaOp2;
  noCombate: boolean;
  opcoes: OpcoesDoCaminho;
  aoMudar: (opcoes: OpcoesDoCaminho) => void;
}) {
  const passos = passosDoCaminhoParanormal(ficha);
  if (passos.length === 0 || !ficha.caminhoParanormal) return null;
  const caminho = ficha.caminhoParanormal;
  const lembretes = passos.filter((p) => ehLembrete(caminho, p.passo));
  const ampliar = temPassoParanormal(ficha, 'conduite', 1);
  const acelerar = noCombate && temPassoParanormal(ficha, 'conduite', 2);
  const comPv = temPassoParanormal(ficha, 'flagelador', 1);
  return (
    <div className="col" style={{ gap: 4 }} role="group" aria-label="Caminho paranormal">
      {ampliar && (
        <Checkbox
          label={`Ampliar ritual (+${String(CUSTO_DO_AMPLIAR_RITUAL)} PD): alvos em dobro ou alcance maior`}
          checked={opcoes.ampliarConduite === true}
          onChange={(e) => {
            aoMudar({ ...opcoes, ampliarConduite: e.target.checked });
          }}
        />
      )}
      {acelerar && (
        <Checkbox
          label={`Acelerar ritual (+${String(CUSTO_DO_ACELERAR_RITUAL)} PD): como ação menor, 1× por rodada`}
          checked={opcoes.acelerar === true}
          onChange={(e) => {
            aoMudar({ ...opcoes, acelerar: e.target.checked });
          }}
        />
      )}
      {comPv && (
        <Checkbox
          label={`Poder do flagelo: pagar com PV (${String(PV_POR_PD_DO_FLAGELO)} PV por PD)`}
          checked={opcoes.pagarComPv === true}
          onChange={(e) => {
            aoMudar({ ...opcoes, pagarComPv: e.target.checked });
          }}
        />
      )}
      {lembretes.map((p) => (
        <span key={p.passo} className="small muted">
          <b>{p.nome}:</b> {p.regra}
        </span>
      ))}
    </div>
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
  const { ritual, ampliado, custo, efeito, ampliarConduite } = escolha;
  const voltar = (
    <Button size="sm" variant="ghost" onClick={aoVoltar} disabled={enviando}>
      Voltar
    </Button>
  );
  const cabecalho = (
    <span className="small muted">
      {ampliado ? `${ritual.efeito} Ampliado: ${ritual.ampliado}` : ritual.efeito} · {custo}
    </span>
  );

  if (efeito.tipo === 'resistencia') {
    // Ampliar ritual (Conduíte): o número de alvos dobra.
    const limite =
      efeito.alvos === null
        ? ALVOS_DA_AREA
        : Math.min(ALVOS_DA_AREA, efeito.alvos * (ampliarConduite ? 2 : 1));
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

  if (efeito.tipo === 'bonus') {
    return (
      <AlvoDoBonus
        efeito={efeito}
        todos={[...(eu ? [eu] : []), ...outros]}
        cabecalho={cabecalho}
        voltar={voltar}
        enviando={enviando}
        aoConjurar={aoConjurar}
      />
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

/** As armas de um participante: as da ficha (o dono e o mestre) ou só o nome e o alcance. */
const armasDe = (p: ParticipanteDoCombate) => p.armas ?? p.armasAVista ?? [];

/** Os elementos da maldição: o Medo não entra (o ritual é "de qualquer elemento"). */
const ELEMENTOS_DA_MALDICAO = ELEMENTOS_OP2.filter((e) => e.id !== 'medo');

/**
 * O passo do ritual de bônus (Cap. 6): em quem vai (você ou um aliado), a arma dele que serve e,
 * no Amaldiçoar arma, o elemento.
 */
function AlvoDoBonus({
  efeito,
  todos,
  cabecalho,
  voltar,
  enviando,
  aoConjurar,
}: {
  efeito: RitualDeBonus;
  todos: readonly ParticipanteDoCombate[];
  cabecalho: ReactNode;
  voltar: ReactNode;
  enviando: boolean;
  aoConjurar: (extra: Extra) => void;
}) {
  const [alvoId, setAlvoId] = useState(todos[0]?.id ?? '');
  const [arma, setArma] = useState('');
  const [elemento, setElemento] = useState<Exclude<ElementoOp2, 'medo'> | ''>('');
  const alvo = todos.find((p) => p.id === alvoId);
  const armas =
    efeito.alvo === 'arma' && alvo ? armasDe(alvo).filter((a) => armaServeAoRitual(efeito, a)) : [];
  const faltaArma = efeito.alvo === 'arma' && !arma && !efeito.semArma;
  const faltaElemento = efeito.elemento === true && !elemento;
  return (
    <div className="col" style={{ gap: 10 }}>
      {cabecalho}
      {efeito.aviso && <span className="small muted">{efeito.aviso}</span>}
      <label className="col small" style={{ gap: 4 }}>
        {efeito.alvo === 'arma' ? 'De quem é a arma' : 'Em quem'}
        <Select
          value={alvoId}
          onChange={(e) => {
            setAlvoId(e.target.value);
            setArma('');
          }}
        >
          {todos.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </Select>
      </label>
      {efeito.alvo === 'arma' && (
        <label className="col small" style={{ gap: 4 }}>
          A arma
          <Select
            value={arma}
            onChange={(e) => {
              setArma(e.target.value);
            }}
          >
            <option value="">{efeito.semArma ? 'Um aparelho (o mestre narra)' : 'Escolha…'}</option>
            {armas.map((a) => (
              <option key={a.nome} value={a.nome}>
                {a.nome}
              </option>
            ))}
          </Select>
          {armas.length === 0 && (
            <span className="muted">{alvo?.nome ?? 'O alvo'} não tem arma que sirva.</span>
          )}
        </label>
      )}
      {efeito.elemento && (
        <label className="col small" style={{ gap: 4 }}>
          O elemento
          <Select
            value={elemento}
            onChange={(e) => {
              setElemento(e.target.value as Exclude<ElementoOp2, 'medo'> | '');
            }}
          >
            <option value="">Escolha…</option>
            {ELEMENTOS_DA_MALDICAO.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nome}
              </option>
            ))}
          </Select>
        </label>
      )}
      <div className="row between">
        {voltar}
        <Button
          size="sm"
          variant="primary"
          loading={enviando}
          disabled={!alvo || faltaArma || faltaElemento}
          onClick={() => {
            aoConjurar({
              alvos: [{ participanteId: alvoId }],
              ...(arma && { arma }),
              ...(elemento && { elemento }),
            });
          }}
        >
          Conjurar
        </Button>
      </div>
    </div>
  );
}
