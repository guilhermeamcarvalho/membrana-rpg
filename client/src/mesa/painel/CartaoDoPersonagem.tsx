// Cartão do personagem do jogador no painel esquerdo da mesa (#75): PV, PD e Ímpeto do
// personagem em uso (atualizados quando `character.changed` chega) e os 3 testes rápidos.
import { useState } from 'react';
import {
  PERICIAS_OP2,
  dadoEfetivo,
  faces,
  maximoDaBarraDePerfil,
  nomeDoAtributo,
  recursoDoPerfil,
  temImpeto,
  visaoTermicaAtiva,
  type CampanhaDetalhe,
  type ComandoDaMesa,
  type FichaOp2,
  type PedidoDeTeste,
  type PericiaOp2,
  type Personagem,
  type RelatoDeTesteOp2,
  type RespostaDoComando,
} from '@membrana/shared';
import { pedir } from '../../auth/api.ts';
import { iniciais } from '../../casos/formatos.ts';
import {
  depoisDoTeste,
  NADA_ARMADO,
  previaDoTeste,
  type Armados,
} from '../../pages/Ficha/extras.ts';
import { NOME_DO_PERFIL, primeiroNome, TOM_DO_PERFIL } from '../../personagens/formatos.ts';
import { FichaCompleta } from '../../pages/Ficha/Ficha.tsx';
import {
  Async,
  Avatar,
  Button,
  cx,
  Die,
  Icon,
  MAX_CAIXAS,
  Meter,
  Modal,
  ModalDadosFisicos,
  Skeleton,
  Tag,
  useCarga,
  useToast,
  type ModoDeDados,
} from '../../ui/index.ts';
import { penalidadesDoTesteNaMesa, useCombateDaMesa } from '../CombateDaMesa.tsx';

/** Escolhe as 3 perícias de maior dado efetivo na ficha para os testes rápidos. */
export function periciasRapidas(ficha: FichaOp2): (typeof PERICIAS_OP2)[number][] {
  return [...PERICIAS_OP2]
    .sort((a, b) => faces(dadoEfetivo(ficha, b.id)) - faces(dadoEfetivo(ficha, a.id)))
    .slice(0, 3);
}

interface CartaoDoPersonagemProps {
  personagemId: string;
  versao: number;
  caso?: CampanhaDetalhe | null | undefined;
  /**
   * Sem DT: o teste sai pendente e o mestre a define depois (o jogador nem conhece a DT, e o
   * servidor ignora a que ele mandar). Fica aberto para o mestre escolher uma ao testar.
   */
  dt?: number | null;
  /**
   * Só quando é o mestre olhando a ficha (aba lateral dele): os dados dele valem no lugar do modo
   * gravado na ficha, e ele vê a DT e o veredito ao informar dados físicos.
   */
  dadosDoMestre?: { modo: ModoDeDados; trocar: (modo: ModoDeDados) => void } | undefined;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  aoAbrirDadosAvulsos: () => void;
  aoAbrirTestesDaFicha: () => void;
}

function RecursoInline({
  kind,
  nome,
  rotuloClasse,
  caixasClasse,
  valor,
  max,
  aoDefinir,
}: {
  kind: 'pv' | 'pd';
  nome: string;
  rotuloClasse: string;
  caixasClasse: string;
  valor: number;
  max: number;
  aoDefinir: (novo: number) => void;
}) {
  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState(String(valor));
  const atual = Math.min(Math.max(valor, 0), max);

  function confirmar() {
    setEditando(false);
    const n = Number(rascunho.trim());
    if (!Number.isFinite(n)) return;
    aoDefinir(Math.min(max, Math.max(0, Math.round(n))));
  }

  return (
    <div className="jogador-recurso">
      <div className="jogador-recurso-topo">
        <span className={rotuloClasse}>{nome}</span>
        <div className="jogador-recurso-ctrl">
          <button
            type="button"
            className="jogador-mini-btn"
            disabled={atual <= 0}
            aria-label={`Perder 1 ${nome}`}
            title={`Perder 1 ${nome}`}
            onClick={() => {
              aoDefinir(atual - 1);
            }}
          >
            −
          </button>
          {editando ? (
            <input
              type="number"
              className="jogador-recurso-input"
              min={0}
              max={max}
              autoFocus
              aria-label={`Valor de ${nome}`}
              value={rascunho}
              onChange={(e) => {
                setRascunho(e.target.value);
              }}
              onBlur={confirmar}
              onKeyDown={(e) => {
                if (e.key === 'Enter') confirmar();
                else if (e.key === 'Escape') setEditando(false);
              }}
            />
          ) : (
            <button
              type="button"
              className="jogador-recurso-valor"
              title={`Clique para editar ${nome}`}
              aria-label={`${nome}: ${String(atual)} de ${String(max)}`}
              onClick={() => {
                setRascunho(String(atual));
                setEditando(true);
              }}
            >
              {atual}/{max}
            </button>
          )}
          <button
            type="button"
            className="jogador-mini-btn"
            disabled={atual >= max}
            aria-label={`Recuperar 1 ${nome}`}
            title={`Recuperar 1 ${nome}`}
            onClick={() => {
              aoDefinir(atual + 1);
            }}
          >
            +
          </button>
        </div>
      </div>
      {max <= MAX_CAIXAS ? (
        <div
          className={caixasClasse}
          role="meter"
          aria-label={nome}
          aria-valuemin={0}
          aria-valuemax={max}
          aria-valuenow={atual}
        >
          {Array.from({ length: max }, (_, i) => (
            <i key={i} className={cx(i >= atual && 'o')} />
          ))}
        </div>
      ) : (
        <Meter value={atual} max={max} label={nome} kind={kind} />
      )}
    </div>
  );
}

export function CartaoDoPersonagem({
  personagemId,
  versao,
  caso = null,
  dt = null,
  dadosDoMestre,
  enviar,
  aoAbrirDadosAvulsos,
  aoAbrirTestesDaFicha,
}: CartaoDoPersonagemProps) {
  const avisos = useToast();
  const [carregado, setCarregado] = useState<Personagem | null>(null);
  const [ultimoVisto, setUltimoVisto] = useState<Personagem | null>(null);
  const [personagemModal, setPersonagemModal] = useState<Personagem | null>(null);
  const [versaoLocal, setVersaoLocal] = useState(0);
  const url = `/api/personagens/${encodeURIComponent(personagemId)}`;
  const uso = useCarga(`${url}#${String(versao)}-${String(versaoLocal)}`, (signal) =>
    pedir<{ personagem: Personagem }>(url, { signal }).then((r) => r.personagem),
  );
  if (uso.carga.estado === 'pronto' && uso.carga.dados !== ultimoVisto) {
    setUltimoVisto(uso.carga.dados);
    setCarregado(uso.carga.dados);
  }
  const [armados, setArmados] = useState<Armados>(NADA_ARMADO);
  const [testando, setTestando] = useState(false);
  const [fisico, setFisico] = useState<PericiaOp2 | null>(null);
  // No combate, as condições descem o dado que os dados físicos pedem (issue 237).
  const combate = useCombateDaMesa();
  const [erroFisico, setErroFisico] = useState<string | null>(null);

  async function definirRecurso(p: Personagem, campo: 'pv' | 'pd', valor: number) {
    const max = campo === 'pv' ? p.ficha.pvMax : p.ficha.pdMax;
    const proximo = Math.min(max, Math.max(0, valor));
    if (proximo === p.ficha[campo]) return;
    const fichaNova = { ...p.ficha, [campo]: proximo };
    setCarregado({ ...p, ficha: fichaNova });
    try {
      const { personagem: salvo } = await pedir<{ personagem: Personagem }>(url, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ficha: fichaNova }),
      });
      setCarregado(salvo);
    } catch (e) {
      setCarregado(p);
      avisos.show({
        type: 'err',
        title: `Não deu para alterar ${campo.toUpperCase()}`,
        text: e instanceof Error ? e.message : 'Tente novamente.',
      });
    }
  }

  async function testarRapido(personagem: Personagem, periciaId: PericiaOp2) {
    if (testando) return;
    if ((dadosDoMestre?.modo ?? personagem.ficha.modoDados) === 'fisico') {
      setErroFisico(null);
      setFisico(periciaId);
      return;
    }
    const { pedido } = previaDoTeste(personagem.ficha, periciaId, {
      dt,
      ajuda: null,
      armados,
    });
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

  async function informarRapido(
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

  function renderizarCartao(personagem: Personagem) {
    const { ficha } = personagem;
    const rapidas = periciasRapidas(ficha);
    const previaFisica =
      fisico === null ? null : previaDoTeste(ficha, fisico, { dt, ajuda: null, armados });

    return (
      <div className="col jogador-ficha">
        <div className="row jogador-cabeca">
          <Avatar
            initials={iniciais(ficha.nome) || '?'}
            name={ficha.nome}
            tone={TOM_DO_PERFIL[ficha.perfil]}
            size="lg"
            src={personagem.foto ? `/api/arquivos/${personagem.foto}` : undefined}
          />
          <div className="col jogador-nome">
            <b className="h3">{primeiroNome(ficha.nome) || ficha.nome}</b>
            <span className="small muted">
              {NOME_DO_PERFIL[ficha.perfil]} · nível {ficha.nivel}
            </span>
          </div>
        </div>

        <div className="col" style={{ gap: 10 }}>
          <RecursoInline
            kind="pv"
            nome="PV"
            rotuloClasse="lab red"
            caixasClasse="boxes"
            valor={ficha.pv}
            max={ficha.pvMax}
            aoDefinir={(novo) => void definirRecurso(personagem, 'pv', novo)}
          />
          <RecursoInline
            kind="pd"
            nome="PD"
            rotuloClasse="lab pd"
            caixasClasse="boxes pd"
            valor={ficha.pd}
            max={ficha.pdMax}
            aoDefinir={(novo) => void definirRecurso(personagem, 'pd', novo)}
          />
        </div>

        {temImpeto(ficha) &&
          (() => {
            const rec = recursoDoPerfil(ficha.perfil);
            const maxImpeto = maximoDaBarraDePerfil(ficha);
            return (
              <div className="row between" style={{ gap: 8 }}>
                <div className="row" style={{ gap: 8, alignItems: 'center' }}>
                  <span className="lab gold tabular">
                    {rec.nome} {ficha.impeto}/{maxImpeto}
                  </span>
                  <div className="jogador-impeto-pontos" aria-hidden="true">
                    {Array.from({ length: maxImpeto }, (_, i) => (
                      <span
                        key={i}
                        className={cx('jogador-impeto-ponto', i < ficha.impeto && 'on')}
                      />
                    ))}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant={armados.impeto ? 'primary' : 'secondary'}
                  disabled={ficha.impeto < 1}
                  aria-pressed={armados.impeto}
                  title={
                    ficha.impeto < 1
                      ? `Sem pontos de ${rec.nome} disponíveis`
                      : 'Armar +d4 no próximo teste'
                  }
                  onClick={() => {
                    setArmados((a) => ({ ...a, impeto: !a.impeto }));
                  }}
                >
                  {armados.impeto ? '+d4 armado' : 'Gastar 1 · +d4'}
                </Button>
              </div>
            );
          })()}

        <hr className="hr" />

        {visaoTermicaAtiva(ficha.itens) && (
          <Tag tone="blue">Visão térmica · ignora escuridão e fumaça</Tag>
        )}

        <span className="lab">Testes rápidos</span>
        <div className="col jogador-rapidos">
          {rapidas.map((p) => {
            const previa = previaDoTeste(ficha, p.id, {
              dt,
              ajuda: null,
              armados,
            });
            const composicao = `${nomeDoAtributo(p.atributo)} (${previa.teste.atributo}) + ${p.nome} (${previa.teste.pericia})${previa.armados.length > 0 ? ' + bônus' : ''}`;
            return (
              <button
                key={p.id}
                type="button"
                className="dados-pericia"
                aria-label={`Teste rápido de ${p.nome}`}
                title={composicao}
                disabled={testando}
                onClick={() => void testarRapido(personagem, p.id)}
              >
                <span className="small">{p.nome}</span>
                <span className="row dados-pericia-dados">
                  <Die
                    type={previa.teste.atributo}
                    value={faces(previa.teste.atributo)}
                    role="atributo"
                  />
                  <Die
                    type={previa.teste.pericia}
                    value={faces(previa.teste.pericia)}
                    role="pericia"
                  />
                  {previa.armados.map((b, i) => (
                    <Die key={i} type={b.tipo} value={faces(b.tipo)} role="bonus" />
                  ))}
                </span>
              </button>
            );
          })}
        </div>

        <div className="jogador-acoes-rodape">
          <Button
            size="sm"
            variant="secondary"
            icon={<Icon name="dice" size="sm" />}
            aria-label="Teste livre ou dados avulsos"
            title="Teste livre ou dados avulsos"
            onClick={aoAbrirDadosAvulsos}
          >
            Dados avulsos
          </Button>
          <Button
            size="sm"
            variant="secondary"
            icon={<Icon name="user" size="sm" />}
            aria-label="Abrir ficha completa"
            title="Abrir ficha completa"
            onClick={() => {
              setPersonagemModal(personagem);
            }}
          >
            Ficha completa
          </Button>
          <Button
            size="sm"
            variant="secondary"
            className="jogador-acao-larga"
            icon={<Icon name="log" size="sm" />}
            title="Abrir painel de testes da ficha"
            onClick={aoAbrirTestesDaFicha}
          >
            Testes da ficha
          </Button>
        </div>

        {previaFisica && fisico && (
          <ModalDadosFisicos
            key={fisico}
            ficha={ficha}
            pedido={{
              ...previaFisica.pedido,
              dt,
              penalidades: penalidadesDoTesteNaMesa(combate, personagemId, fisico),
            }}
            enviando={testando}
            erro={erroFisico}
            ocultarVeredito={!dadosDoMestre}
            aoEnviar={(relato) => void informarRapido(personagem, previaFisica.pedido, relato)}
            aoCancelar={() => {
              setFisico(null);
            }}
          />
        )}
      </div>
    );
  }

  return (
    <>
      {carregado ? (
        renderizarCartao(carregado)
      ) : (
        <Async
          uso={uso}
          falha={dadosDoMestre ? 'A ficha não carregou.' : 'Sua ficha não carregou.'}
          esqueleto={
            <div className="col">
              <Skeleton />
              <Skeleton width="75%" />
            </div>
          }
        >
          {(personagem) => renderizarCartao(personagem)}
        </Async>
      )}
      <Modal
        open={personagemModal !== null}
        size="lg"
        title={personagemModal ? `Ficha · ${personagemModal.ficha.nome}` : 'Ficha'}
        onClose={() => {
          setPersonagemModal(null);
          setVersaoLocal((v) => v + 1);
        }}
      >
        {personagemModal && <FichaCompleta inicial={personagemModal} caso={caso} noModal />}
      </Modal>
    </>
  );
}
