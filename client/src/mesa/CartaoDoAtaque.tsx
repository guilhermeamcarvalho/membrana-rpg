// O ataque contado na tela, para todos os que veem os dois envolvidos (a mesma regra do Registro):
//   - Durante: quem ataca quem, com o quê, e por quem a mesa espera. Quem joga com o alvo reage
//     daqui; o mestre reage no lugar do jogador ou descarta.
//   - Depois: os dados de cada lado, quem venceu e por quê, o dano e se ele já entrou. Fica até o
//     próximo ataque; o × fecha só nesta tela.
import { useState } from 'react';
import {
  DT_DO_SONIFERO,
  DT_DO_TASER,
  type ComandoDaMesa,
  type DadosInformados,
  type EstadoDoCombate,
  type ParticipanteDoCombate,
  type RespostaDoComando,
  type UltimoAtaque,
} from '@membrana/shared';
import { Button, cx, Icon, Modal, useToast } from '../ui/index.ts';
import { ehMeu, formatarQuadrados, PedirDados, useFonteDosDados } from './Ataque.tsx';
import {
  desfechoDoAtaque,
  estadoDoDano,
  ladosDoAtaque,
  textoDoSonifero,
  textoDoTaser,
  type LadoDoCartao,
} from './resultadoDoAtaque.ts';
import { textoDoCalculo } from './textosDoAtaque.ts';
import type { ReacaoAoAtaque } from './useReacaoAoAtaque.ts';

export interface CartaoDoAtaqueProps {
  combate: EstadoDoCombate;
  mestre: boolean;
  meuId: string;
  meuPersonagemId: string | null;
  reacao: ReacaoAoAtaque;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}

export function CartaoDoAtaque(props: CartaoDoAtaqueProps) {
  const { combate } = props;
  const ataque = combate.ataque;
  if (ataque?.fase === 'reacao') return <AtaqueEmAndamento {...props} />;
  if (combate.ultimoAtaque) {
    return (
      <ResultadoDoAtaque
        key={combate.ultimoAtaque.ataqueId}
        {...props}
        ultimo={combate.ultimoAtaque}
      />
    );
  }
  return null;
}

function AtaqueEmAndamento({
  combate,
  mestre,
  meuId,
  meuPersonagemId,
  reacao,
  enviar,
}: CartaoDoAtaqueProps) {
  const avisos = useToast();
  const [descartando, setDescartando] = useState(false);
  const ataque = combate.ataque;
  if (!ataque) return null;
  const nome = (id: string) => combate.participantes.find((p) => p.id === id)?.nome;
  const atacante = nome(ataque.atacanteId) ?? 'Alguém';
  const alvo = combate.participantes.find((p) => p.id === ataque.alvoId);
  const alvoNome = alvo?.nome ?? 'o alvo';
  const souOAlvo = alvo !== undefined && ehMeu(alvo, meuId, meuPersonagemId);
  const alvoDeJogador = alvo?.tipo === 'jogador';

  async function descartar() {
    if (!ataque) return;
    setDescartando(true);
    const r = await enviar({ type: 'combat.attackCancel', ataqueId: ataque.id });
    setDescartando(false);
    if (!r.ok) avisos.show({ type: 'err', title: 'Não deu para descartar', text: r.motivo });
  }

  return (
    <section className="result cartao-ataque" aria-label="Ataque em andamento" aria-live="polite">
      <div className="result-h">
        <span className="row cartao-ataque-titulo">
          <Icon name="sword" size="sm" />
          <span>
            <b>{atacante}</b> ataca <b>{alvoNome}</b>
          </span>
        </span>
      </div>
      <div className="col cartao-ataque-corpo">
        <span className="small">
          {ataque.arma.nome}
          {ataque.distancia !== null && ` · ${formatarQuadrados(ataque.distancia)}`}
        </span>
        <span className="small muted">
          {souOAlvo ? 'Escolha a sua reação.' : `Esperando a reação de ${alvoNome}…`}
        </span>
        {(souOAlvo || mestre) && (
          <div className="row cartao-ataque-acoes">
            {(souOAlvo || (mestre && !alvoDeJogador)) && (
              <Button
                size="sm"
                variant="primary"
                icon={<Icon name="shield" size="sm" />}
                onClick={() => {
                  reacao.abrir(ataque.id);
                }}
              >
                Reagir
              </Button>
            )}
            {mestre && alvoDeJogador && !souOAlvo && (
              <Button
                size="sm"
                variant="secondary"
                icon={<Icon name="shield" size="sm" />}
                onClick={() => {
                  reacao.abrir(ataque.id);
                }}
              >
                Reagir no lugar
              </Button>
            )}
            {mestre && (
              <Button
                size="sm"
                variant="ghost"
                loading={descartando}
                onClick={() => void descartar()}
              >
                Descartar
              </Button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

const TOM_DO_CARTAO = { acerto: 'ok', erro: 'ko', revide: 'crit' } as const;

function Lado({ lado }: { lado: LadoDoCartao }) {
  return (
    <div className="row cartao-ataque-lado">
      <span className="grow">
        <b>{lado.nome}</b> · {lado.pericia}
        {lado.destaque && <span className="cartao-ataque-destaque"> · {lado.destaque}</span>}
      </span>
      <span className="muted">{lado.dados}</span>
      <b className="num cartao-ataque-total">{lado.total}</b>
    </div>
  );
}

/**
 * O dardo Sonífero acertou (Cap. 3): quem joga com o alvo rola o Vigor DT 10 (o mestre pelas
 * ameaças); o mestre também marca o que foi rolado na mão.
 */
function VigorDoSonifero({
  ultimo,
  combate,
  mestre,
  meuId,
  meuPersonagemId,
  enviar,
}: CartaoDoAtaqueProps & { ultimo: UltimoAtaque }) {
  const avisos = useToast();
  const [rolando, setRolando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const alvo = combate.participantes.find((p) => p.id === ultimo.alvoId);
  if (!alvo || !ultimo.sonifero || ultimo.sonifero.resistencia) return null;
  const meu = ehMeu(alvo, meuId, meuPersonagemId);
  const podeRolar = meu || (mestre && alvo.tipo !== 'jogador');

  async function mandar(extra: { dados: DadosInformados } | { passou: boolean }) {
    setEnviando(true);
    const r = await enviar({ type: 'combat.soniferoResist', ataqueId: ultimo.ataqueId, ...extra });
    setEnviando(false);
    if (!r.ok) {
      avisos.show({ type: 'err', title: 'Não deu para mandar o Vigor', text: r.motivo });
      return;
    }
    setRolando(false);
  }

  return (
    <div className="row cartao-ataque-acoes">
      {podeRolar && (
        <Button
          size="sm"
          variant={meu ? 'primary' : 'secondary'}
          onClick={() => {
            setRolando(true);
          }}
        >
          Rolar Vigor
        </Button>
      )}
      {mestre && (
        <>
          <Button
            size="sm"
            variant="ghost"
            disabled={enviando}
            title="Rolado na mão: passou"
            onClick={() => void mandar({ passou: true })}
          >
            Passou
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={enviando}
            title="Rolado na mão: falhou"
            onClick={() => void mandar({ passou: false })}
          >
            Falhou
          </Button>
        </>
      )}
      {!podeRolar && !mestre && (
        <span className="small muted">Esperando o Vigor de {alvo.nome}…</span>
      )}
      {rolando && (
        <ModalDoVigor
          participante={alvo}
          enviando={enviando}
          aoEnviar={(dados) => void mandar({ dados })}
          aoCancelar={() => {
            setRolando(false);
          }}
        />
      )}
    </div>
  );
}

/** O modal de rolagem do Vigor, pela ficha ou pelo Escudo. */
function ModalDoVigor({
  participante,
  dt = DT_DO_SONIFERO,
  explicacao,
  enviando,
  aoEnviar,
  aoCancelar,
}: {
  participante: ParticipanteDoCombate;
  dt?: number;
  explicacao?: string;
  enviando: boolean;
  aoEnviar: (dados: DadosInformados) => void;
  aoCancelar: () => void;
}) {
  const fonte = useFonteDosDados(participante, null);
  if (fonte.tipo === 'carregando') return null;
  if (fonte.tipo === 'nenhuma') {
    return (
      <Modal
        open
        title={`${participante.nome} · Vigor DT ${String(dt)}`}
        onClose={aoCancelar}
        footer={
          <Button variant="primary" onClick={aoCancelar}>
            Fechar
          </Button>
        }
      >
        <p className="small">
          {participante.nome} não tem ficha para rolar: role na mão e marque Passou ou Falhou.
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
      explicacao={explicacao ?? textoDoSonifero(participante.nome, undefined)}
      enviando={enviando}
      aoEnviar={(dados) => {
        aoEnviar(dados);
      }}
      aoCancelar={aoCancelar}
    />
  );
}

/** O choque do Taser acertou (Cap. 3, issue 241): Vigor DT 10. */
function VigorDoTaser({
  ultimo,
  combate,
  mestre,
  meuId,
  meuPersonagemId,
  enviar,
}: CartaoDoAtaqueProps & { ultimo: UltimoAtaque }) {
  const avisos = useToast();
  const [rolando, setRolando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const alvo = combate.participantes.find((p) => p.id === ultimo.alvoId);
  if (!alvo || !ultimo.taser || ultimo.taser.resistencia) return null;
  const meu = ehMeu(alvo, meuId, meuPersonagemId);
  const podeRolar = meu || (mestre && alvo.tipo !== 'jogador');

  async function mandar(
    extra: { dados: DadosInformados } | { passou: boolean; falhaCritica?: boolean },
  ) {
    setEnviando(true);
    const r = await enviar({ type: 'combat.taserResist', ataqueId: ultimo.ataqueId, ...extra });
    setEnviando(false);
    if (!r.ok) {
      avisos.show({ type: 'err', title: 'Não deu para mandar o Vigor', text: r.motivo });
      return;
    }
    setRolando(false);
  }

  return (
    <div className="row cartao-ataque-acoes">
      {podeRolar && (
        <Button
          size="sm"
          variant={meu ? 'primary' : 'secondary'}
          onClick={() => {
            setRolando(true);
          }}
        >
          Rolar Vigor
        </Button>
      )}
      {mestre && (
        <>
          <Button
            size="sm"
            variant="ghost"
            disabled={enviando}
            title="Rolado na mão: passou"
            onClick={() => void mandar({ passou: true })}
          >
            Passou
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={enviando}
            title="Rolado na mão: falhou"
            onClick={() => void mandar({ passou: false })}
          >
            Falhou
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={enviando}
            title="Rolado na mão: falha crítica (inconsciente)"
            onClick={() => void mandar({ passou: false, falhaCritica: true })}
          >
            Falha crítica
          </Button>
        </>
      )}
      {!podeRolar && !mestre && (
        <span className="small muted">Esperando o Vigor de {alvo.nome}…</span>
      )}
      {rolando && (
        <ModalDoVigor
          participante={alvo}
          dt={DT_DO_TASER}
          explicacao={textoDoTaser(alvo.nome, undefined)}
          enviando={enviando}
          aoEnviar={(dados) => void mandar({ dados })}
          aoCancelar={() => {
            setRolando(false);
          }}
        />
      )}
    </div>
  );
}

function ResultadoDoAtaque(props: CartaoDoAtaqueProps & { ultimo: UltimoAtaque }) {
  const { ultimo } = props;
  const [fechado, setFechado] = useState(false);
  if (fechado) return null;
  const lados = ladosDoAtaque(ultimo);
  const desfecho = desfechoDoAtaque(ultimo);
  const dano = estadoDoDano(ultimo);

  return (
    <section
      className={cx('result cartao-ataque', TOM_DO_CARTAO[desfecho.tom])}
      aria-label="Resultado do ataque"
      aria-live="polite"
    >
      <div className="result-h">
        <span className="row cartao-ataque-titulo">
          <Icon name="sword" size="sm" />
          <span>
            <b>{ultimo.atacanteNome}</b> → <b>{ultimo.alvoNome}</b> · {ultimo.arma}
          </span>
        </span>
        <Button
          variant="ghost"
          size="sm"
          icon={<Icon name="close" size="sm" />}
          aria-label="Fechar o resultado do ataque"
          onClick={() => {
            setFechado(true);
          }}
        />
      </div>
      <div className="col cartao-ataque-corpo">
        <Lado lado={lados.ataque} />
        {lados.defesa ? (
          <Lado lado={lados.defesa} />
        ) : (
          lados.dt !== null && (
            <div className="row cartao-ataque-lado muted">
              <span className="grow">contra a DT</span>
              <b className="num cartao-ataque-total">{lados.dt}</b>
            </div>
          )
        )}
        <div className={cx('cartao-ataque-desfecho', desfecho.tom)} role="status">
          <b className="verdict">{desfecho.titulo}</b>
          <span>{desfecho.texto}</span>
        </div>
        {ultimo.calculo && ultimo.dano > 0 && (
          <span className="small muted">{textoDoCalculo(ultimo.calculo)}</span>
        )}
        {dano && <span className="small">{dano}</span>}
        {ultimo.sonifero && <VigorDoSonifero {...props} />}
        {ultimo.taser && <VigorDoTaser {...props} />}
      </div>
    </section>
  );
}
