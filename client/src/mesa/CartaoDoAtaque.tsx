// O ataque contado na tela, para todos os que veem os dois envolvidos (a mesma regra do Registro):
//   - Durante: quem ataca quem, com o quê, e por quem a mesa espera. Quem joga com o alvo reage
//     daqui; o mestre reage no lugar do jogador ou descarta.
//   - Depois: os dados de cada lado, quem venceu e por quê, o dano e se ele já entrou. Fica até o
//     próximo ataque; o × fecha só nesta tela.
import { useState } from 'react';
import type {
  ComandoDaMesa,
  EstadoDoCombate,
  RespostaDoComando,
  UltimoAtaque,
} from '@membrana/shared';
import { Button, cx, Icon, useToast } from '../ui/index.ts';
import { ehMeu, formatarQuadrados } from './Ataque.tsx';
import {
  desfechoDoAtaque,
  estadoDoDano,
  ladosDoAtaque,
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
    return <ResultadoDoAtaque key={combate.ultimoAtaque.ataqueId} ultimo={combate.ultimoAtaque} />;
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

function ResultadoDoAtaque({ ultimo }: { ultimo: UltimoAtaque }) {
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
      </div>
    </section>
  );
}
