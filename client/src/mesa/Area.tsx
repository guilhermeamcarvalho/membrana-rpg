// O efeito em área na mesa (issue 238):
//   - ModalDoMolde: a etiqueta de um molde no mapa abre isto. Quem pôs tira; o mestre também resolve.
//   - ModalResolverArea: só o mestre. O nome, o dano (rolado uma vez para todos), a resistência
//     (perícia e DT; explosivos: Acrobacia DT 10, metade no sucesso) e os alvos, que o molde sugere.
//   - CartaoDaArea: a área em andamento. Cada alvo resiste (o jogador o dele, o mestre as ameaças, ou
//     diz se passou); o mestre aplica um por um ou todos de uma vez, desfaz e encerra.
import { useState } from 'react';
import {
  CONDICOES_OP2,
  alvosNaArea,
  nomeDaPericia,
  PERICIAS_OP2,
  type AlvoDaArea,
  type ComandoDaMesa,
  type DadosInformados,
  type EfeitoEmArea,
  type EstadoDoCombate,
  type MoldeNaMesa,
  type ParticipanteDoCombate,
  type PericiaOp2,
  type RespostaDoComando,
  type SucessoDaArea,
  type TokenNaMesa,
} from '@membrana/shared';
import {
  Button,
  Checkbox,
  cx,
  Field,
  Icon,
  Input,
  Modal,
  Note,
  Select,
  useToast,
} from '../ui/index.ts';
import { ehMeu, PedirDados, useFonteDosDados } from './Ataque.tsx';
import { textoDoMolde } from './moldes.ts';

/** O nome da condição, minúsculo para a frase ("fica exposto"). */
const nomeDaCondicao = (id: string) =>
  (CONDICOES_OP2.find((c) => c.id === id)?.nome ?? id).toLowerCase();

type Enviar = (comando: ComandoDaMesa) => Promise<RespostaDoComando>;

/** Por que o mestre não pode resolver este molde agora; nulo quando pode. */
export function motivoSemResolver(combate: EstadoDoCombate | null): string | null {
  if (!combate?.ativo) return 'Resolver em área é no combate: comece um para usar o molde.';
  if ((combate.modoAutomacao ?? 'assistido') === 'manual') {
    return 'O combate está no modo manual: role e aplique o dano à mão.';
  }
  if (combate.area) return 'Já há uma área em andamento: encerre-a antes.';
  return null;
}

export function ModalDoMolde({
  molde,
  mestre,
  combate,
  enviar,
  aoResolver,
  aoFechar,
}: {
  molde: MoldeNaMesa;
  mestre: boolean;
  combate: EstadoDoCombate | null;
  enviar: Enviar;
  aoResolver: () => void;
  aoFechar: () => void;
}) {
  const avisos = useToast();
  const [tirando, setTirando] = useState(false);
  const semResolver = motivoSemResolver(combate);

  async function tirar() {
    setTirando(true);
    const r = await enviar({ type: 'template.remove', moldeId: molde.id });
    setTirando(false);
    if (!r.ok) {
      avisos.show({ type: 'err', title: 'Não deu para tirar o molde', text: r.motivo });
      return;
    }
    aoFechar();
  }

  return (
    <Modal
      open
      onClose={aoFechar}
      title={molde.nome ?? 'Molde de área'}
      footer={
        <div className="row end" style={{ gap: 8 }}>
          <Button variant="ghost" loading={tirando} onClick={() => void tirar()}>
            Tirar do mapa
          </Button>
          {mestre && (
            <Button
              variant="primary"
              disabled={semResolver !== null}
              icon={<Icon name="area" size="sm" />}
              onClick={aoResolver}
            >
              Resolver em área
            </Button>
          )}
        </div>
      }
    >
      <div className="col" style={{ gap: 8 }}>
        <span className="small">{textoDoMolde(molde.molde)}</span>
        {mestre && semResolver && <Note>{semResolver}</Note>}
      </div>
    </Modal>
  );
}

interface AlvoEscolhido {
  marcado: boolean;
  fraco: boolean;
}

export function ModalResolverArea({
  molde,
  combate,
  tokens,
  celula,
  enviar,
  aoFechar,
}: {
  molde: MoldeNaMesa;
  combate: EstadoDoCombate;
  tokens: readonly TokenNaMesa[];
  celula: number;
  enviar: Enviar;
  aoFechar: () => void;
}) {
  const avisos = useToast();
  const [nome, setNome] = useState(molde.nome ?? 'Explosão');
  const [dano, setDano] = useState('');
  const [pericia, setPericia] = useState<PericiaOp2 | ''>('acrobacia');
  const [dt, setDt] = useState('10');
  const [sucesso, setSucesso] = useState<SucessoDaArea>('metade');
  const [protecao, setProtecao] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [escolhidos, setEscolhidos] = useState<Record<string, AlvoEscolhido>>(() => {
    const atingidos = new Set(alvosNaArea(molde.molde, tokens, celula));
    return Object.fromEntries(
      combate.participantes.map((p) => [
        p.id,
        { marcado: p.tokenId !== null && atingidos.has(p.tokenId), fraco: false },
      ]),
    );
  });

  const alvos = combate.participantes.filter((p) => escolhidos[p.id]?.marcado);
  const dtNumero = Number(dt);
  const dtValida =
    pericia === '' || (Number.isInteger(dtNumero) && dtNumero >= 1 && dtNumero <= 40);
  const nomeValido = nome.trim().length > 0;

  function mudar(id: string, campo: keyof AlvoEscolhido, valor: boolean) {
    setEscolhidos((agora) => ({
      ...agora,
      [id]: { ...(agora[id] ?? { marcado: false, fraco: false }), [campo]: valor },
    }));
  }

  async function declarar() {
    setEnviando(true);
    const r = await enviar({
      type: 'combat.areaDeclare',
      nome: nome.trim(),
      moldeId: molde.id,
      alvos: alvos.map((p) => ({
        participanteId: p.id,
        ...(escolhidos[p.id]?.fraco && { fraco: true }),
      })),
      periciaId: pericia === '' ? null : pericia,
      dt: pericia === '' ? 10 : dtNumero,
      sucesso,
      protecao,
      ...(dano.trim() && { dano: dano.trim() }),
    });
    setEnviando(false);
    if (!r.ok) {
      avisos.show({ type: 'err', title: 'Não deu para resolver a área', text: r.motivo });
      return;
    }
    aoFechar();
  }

  return (
    <Modal
      open
      onClose={aoFechar}
      title="Resolver em área"
      footer={
        <div className="row end" style={{ gap: 8 }}>
          <Button variant="ghost" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            loading={enviando}
            disabled={alvos.length === 0 || !dtValida || !nomeValido}
            onClick={() => void declarar()}
          >
            {dano.trim() ? 'Rolar o dano e pedir os testes' : 'Pedir os testes'}
          </Button>
        </div>
      }
    >
      <div className="col" style={{ gap: 12 }}>
        <div className="row area-campos">
          <Field label="Nome" {...(!nomeValido && { error: 'Dê um nome à área.' })}>
            <Input
              value={nome}
              maxLength={60}
              onChange={(e) => {
                setNome(e.target.value);
              }}
            />
          </Field>
          <Field label="Dano" help="Rolado uma vez para todos. Vazio: sem dano.">
            <Input
              value={dano}
              placeholder="3d6"
              maxLength={40}
              onChange={(e) => {
                setDano(e.target.value);
              }}
            />
          </Field>
        </div>
        <div className="row area-campos">
          <Field label="Resistência">
            <Select
              value={pericia}
              onChange={(e) => {
                setPericia(e.target.value as PericiaOp2 | '');
              }}
            >
              <option value="">Sem teste: todos sofrem o dano cheio</option>
              {PERICIAS_OP2.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </Select>
          </Field>
          {pericia !== '' && (
            <>
              <Field label="DT" {...(!dtValida && { error: 'A DT vai de 1 a 40.' })}>
                <Input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={40}
                  value={dt}
                  onChange={(e) => {
                    setDt(e.target.value);
                  }}
                />
              </Field>
              <Field label="Passando">
                <Select
                  value={sucesso}
                  onChange={(e) => {
                    setSucesso(e.target.value as SucessoDaArea);
                  }}
                >
                  <option value="metade">Metade do dano</option>
                  <option value="nada">Nenhum dano</option>
                </Select>
              </Field>
            </>
          )}
        </div>
        <Checkbox
          label="A proteção reduz o dano (não vale contra rituais, fogo e explosões)"
          checked={protecao}
          onChange={(e) => {
            setProtecao(e.target.checked);
          }}
        />
        <fieldset className="col area-alvos">
          <legend className="small muted">
            Alvos · {alvos.length} de {combate.participantes.length} (o molde marcou quem pega)
          </legend>
          {combate.participantes.map((p) => {
            const escolha = escolhidos[p.id] ?? { marcado: false, fraco: false };
            return (
              <div key={p.id} className="row area-alvo">
                <Checkbox
                  label={p.nome}
                  checked={escolha.marcado}
                  onChange={(e) => {
                    mudar(p.id, 'marcado', e.target.checked);
                  }}
                />
                {escolha.marcado && (
                  <Checkbox
                    label="Fraco ao dano"
                    checked={escolha.fraco}
                    onChange={(e) => {
                      mudar(p.id, 'fraco', e.target.checked);
                    }}
                  />
                )}
              </div>
            );
          })}
        </fieldset>
      </div>
    </Modal>
  );
}

/** O teste de resistência de um alvo, pela ficha ou pelo Escudo, no modal de rolagem. */
function ModalResistir({
  participante,
  area,
  enviar,
  aoFechar,
}: {
  participante: ParticipanteDoCombate;
  area: EfeitoEmArea & { periciaId: PericiaOp2 };
  enviar: Enviar;
  aoFechar: () => void;
}) {
  const avisos = useToast();
  const [enviando, setEnviando] = useState(false);
  const fonte = useFonteDosDados(participante, null);

  async function mandar(dados: DadosInformados) {
    setEnviando(true);
    const r = await enviar({
      type: 'combat.areaResist',
      areaId: area.id,
      participanteId: participante.id,
      dados,
    });
    setEnviando(false);
    if (!r.ok) {
      avisos.show({ type: 'err', title: 'Não deu para resistir', text: r.motivo });
      return;
    }
    aoFechar();
  }

  if (fonte.tipo === 'carregando') return null;
  if (fonte.tipo === 'nenhuma') {
    return (
      <Modal
        open
        title={`${participante.nome} · ${nomeDaPericia(area.periciaId)}`}
        onClose={aoFechar}
        footer={
          <Button variant="primary" onClick={aoFechar}>
            Fechar
          </Button>
        }
      >
        <p className="small">
          {participante.nome} não tem ficha para rolar: role na mão e marque Passou ou Falhou no
          cartão da área.
        </p>
      </Modal>
    );
  }
  const consequencia = area.sucesso === 'metade' ? 'sofre metade do dano' : 'não sofre nada';
  return (
    <PedirDados
      participante={participante}
      fonte={fonte}
      periciaId={area.periciaId}
      gastos={{}}
      explicacao={`${area.nome}: ${nomeDaPericia(area.periciaId)} para resistir${area.dt === undefined ? '' : ` contra DT ${String(area.dt)}`}. Passando, ${consequencia}.`}
      enviando={enviando}
      aoEnviar={(dados) => void mandar(dados)}
      aoCancelar={aoFechar}
    />
  );
}

/** "Passou · 14", "Falhou", "Esperando o teste", "Sem teste". */
export function situacaoDoAlvo(area: EfeitoEmArea, alvo: AlvoDaArea): string {
  if (!area.periciaId) return 'Sem teste';
  const r = alvo.resistencia;
  if (!r) return 'Esperando o teste';
  const total = r.total === null ? '' : ` · ${String(r.total)}`;
  const condicao =
    !r.passou && area.condicaoNaFalha && alvo.rodadasCondicao
      ? ` · ${nomeDaCondicao(area.condicaoNaFalha)} (${String(alvo.rodadasCondicao)} ${alvo.rodadasCondicao === 1 ? 'rodada' : 'rodadas'})`
      : '';
  return `${r.passou ? 'Passou' : 'Falhou'}${total}${condicao}`;
}

/** "−6 PV", "aplicado", "sem dano". Nulo enquanto o dano dele não saiu. */
export function danoDoAlvo(alvo: AlvoDaArea): string | null {
  if (alvo.dano === undefined) return null;
  if (alvo.dano === 0) return 'sem dano';
  return `−${String(alvo.dano)} PV${alvo.aplicado ? ' · aplicado' : ''}`;
}

export function CartaoDaArea({
  combate,
  mestre,
  meuId,
  meuPersonagemId,
  enviar,
}: {
  combate: EstadoDoCombate;
  mestre: boolean;
  meuId: string;
  meuPersonagemId: string | null;
  enviar: Enviar;
}) {
  const avisos = useToast();
  const [resistindo, setResistindo] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [tirarMolde, setTirarMolde] = useState(true);
  const area = combate.area;
  if (!area) return null;

  async function mandar(comando: ComandoDaMesa, titulo: string) {
    setOcupado(true);
    const r = await enviar(comando);
    setOcupado(false);
    if (!r.ok) avisos.show({ type: 'err', title: titulo, text: r.motivo });
  }

  const participante = (id: string) => combate.participantes.find((p) => p.id === id);
  const esperandoAplicar = area.alvos.filter(
    (a) => a.dano !== undefined && a.dano > 0 && !a.aplicado,
  );
  const quemResiste = resistindo ? participante(resistindo) : undefined;
  const pericia = area.periciaId;

  return (
    <section
      className="result cartao-ataque cartao-area"
      aria-label="Efeito em área"
      aria-live="polite"
    >
      <div className="result-h">
        <span className="row cartao-ataque-titulo">
          <Icon name="area" size="sm" />
          <span>
            <b>{area.nome}</b>
            {pericia &&
              ` · ${nomeDaPericia(pericia)}${area.dt === undefined ? '' : ` DT ${String(area.dt)}`}`}
            {area.dano && ` · ${area.dano.expressao} = ${String(area.dano.total)}`}
          </span>
        </span>
      </div>
      <div className="col cartao-ataque-corpo">
        {area.condicaoNaFalha && (
          <span className="small muted">
            Quem falha fica {nomeDaCondicao(area.condicaoNaFalha)}
            {area.duracaoCondicao ? ` (${area.duracaoCondicao})` : ''}.
          </span>
        )}
        {area.aviso && <span className="small muted">{area.aviso}</span>}
        {area.alvos.map((alvo) => {
          const p = participante(alvo.participanteId);
          if (!p) return null;
          const meu = ehMeu(p, meuId, meuPersonagemId);
          const falta = pericia !== null && !alvo.resistencia;
          const podeRolar = falta && (meu || (mestre && p.tipo !== 'jogador'));
          const dano = danoDoAlvo(alvo);
          return (
            <div key={alvo.participanteId} className="row cartao-ataque-lado area-linha">
              <span className="grow">
                <b>{p.nome}</b>
                {alvo.fraco && <span className="muted"> · fraco</span>}
                <span className={cx('muted', alvo.resistencia?.passou && 'area-passou')}>
                  {' '}
                  · {situacaoDoAlvo(area, alvo)}
                </span>
              </span>
              {dano && <b className="num">{dano}</b>}
              {podeRolar && (
                <Button
                  size="sm"
                  variant={meu ? 'primary' : 'secondary'}
                  onClick={() => {
                    setResistindo(p.id);
                  }}
                >
                  Resistir
                </Button>
              )}
              {mestre && falta && (
                <>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={ocupado}
                    title="Rolado na mão: passou"
                    onClick={() =>
                      void mandar(
                        {
                          type: 'combat.areaResist',
                          areaId: area.id,
                          participanteId: p.id,
                          passou: true,
                        },
                        'Não deu para marcar',
                      )
                    }
                  >
                    Passou
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={ocupado}
                    title="Rolado na mão: falhou"
                    onClick={() =>
                      void mandar(
                        {
                          type: 'combat.areaResist',
                          areaId: area.id,
                          participanteId: p.id,
                          passou: false,
                        },
                        'Não deu para marcar',
                      )
                    }
                  >
                    Falhou
                  </Button>
                </>
              )}
              {mestre && alvo.dano !== undefined && alvo.dano > 0 && !alvo.aplicado && (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={ocupado}
                  onClick={() =>
                    void mandar(
                      { type: 'combat.areaApply', areaId: area.id, participanteId: p.id },
                      'Não deu para aplicar',
                    )
                  }
                >
                  Aplicar
                </Button>
              )}
              {mestre && alvo.aplicado?.ajusteId && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={ocupado}
                  onClick={() =>
                    void mandar(
                      { type: 'combat.areaUndo', areaId: area.id, participanteId: p.id },
                      'Não deu para desfazer',
                    )
                  }
                >
                  Desfazer
                </Button>
              )}
            </div>
          );
        })}
        {mestre && (
          <div className="row cartao-ataque-acoes area-acoes">
            {esperandoAplicar.length > 1 && (
              <Button
                size="sm"
                variant="primary"
                disabled={ocupado}
                onClick={() =>
                  void mandar({ type: 'combat.areaApply', areaId: area.id }, 'Não deu para aplicar')
                }
              >
                Aplicar em todos ({esperandoAplicar.length})
              </Button>
            )}
            <span className="grow" />
            {area.moldeId && (
              <Checkbox
                label="Tirar o molde"
                checked={tirarMolde}
                onChange={(e) => {
                  setTirarMolde(e.target.checked);
                }}
              />
            )}
            <Button
              size="sm"
              variant="ghost"
              disabled={ocupado}
              onClick={() =>
                void mandar(
                  {
                    type: 'combat.areaClose',
                    areaId: area.id,
                    ...(area.moldeId && { tirarMolde }),
                  },
                  'Não deu para encerrar',
                )
              }
            >
              Encerrar
            </Button>
          </div>
        )}
      </div>
      {quemResiste && pericia && (
        <ModalResistir
          participante={quemResiste}
          area={{ ...area, periciaId: pericia }}
          enviar={enviar}
          aoFechar={() => {
            setResistindo(null);
          }}
        />
      )}
    </section>
  );
}
