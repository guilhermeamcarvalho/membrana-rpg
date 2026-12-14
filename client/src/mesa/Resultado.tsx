// Cartão de resultado de um teste na mesa (artboard 10, #70): aparece sempre no canto inferior
// esquerdo do mapa, nunca no centro, para não cobrir a cena. Todos veem o resultado; o mestre (e
// todo teste físico) vê também a origem dos dados. Some sozinho após alguns segundos (pausando ao
// passar o mouse).
import { useEffect, useRef, useState } from 'react';
import { ESCALA_DT_OP2 } from '@membrana/shared';
import { DefinirDt } from './DefinirDt.tsx';
import {
  nomeDaPericia,
  type ComandoDaMesa,
  type RespostaDoComando,
  nomeDoAtributo,
  type Papel,
  type RegistroDeTeste,
  type Veredito,
} from '@membrana/shared';
import {
  Button,
  cx,
  Die,
  Icon,
  Note,
  textoDaDt,
  textoDoTotal,
  textoDoVeredito,
} from '../ui/index.ts';

const TEMPO_LIMITE_MS = 8000;

const ESTILO_DO_VEREDITO = {
  sucesso: { tom: 'ok', cor: 'green' },
  critico: { tom: 'crit', cor: 'gold' },
  falha: { tom: 'ko', cor: 'red' },
  falhaCritica: { tom: 'ko', cor: 'red' },
  pendente: { tom: '', cor: 'muted' },
} as const satisfies Record<Veredito, { tom: string; cor: string }>;

export interface ResultadoNaMesaProps {
  registro: RegistroDeTeste;
  papel: Papel;
  nomesDePersonagens: Readonly<Record<string, string>>;
  aoFechar: () => void;
  tempoLimiteMs?: number;
  /** Para o mestre definir a DT de um teste rolado sem ela (`test.judge`). */
  enviar?: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}

export function Resultado({
  registro,
  papel,
  nomesDePersonagens,
  aoFechar,
  tempoLimiteMs = TEMPO_LIMITE_MS,
  enviar,
}: ResultadoNaMesaProps) {
  // Teste sem DT: o cartão espera o mestre definir a DT, em vez de sumir sozinho.
  const esperandoDt =
    papel === 'mestre' && enviar !== undefined && registro.resultado.veredito === 'pendente';
  const [pausado, setPausado] = useState(false);
  const fecharRef = useRef(aoFechar);
  useEffect(() => {
    fecharRef.current = aoFechar;
  }, [aoFechar]);

  useEffect(() => {
    if (pausado || tempoLimiteMs <= 0 || esperandoDt) return;
    const t = window.setTimeout(() => {
      fecharRef.current();
    }, tempoLimiteMs);
    return () => {
      window.clearTimeout(t);
    };
  }, [pausado, tempoLimiteMs, registro, esperandoDt]);

  const mestre = papel === 'mestre';
  // O jogador recebe o registro sem DT e veredito (só o mestre vê).
  const { veredito, dt } = registro.resultado;
  const estilo = veredito ? ESTILO_DO_VEREDITO[veredito] : null;
  const quem =
    registro.personagemNome ??
    nomesDePersonagens[registro.personagemId] ??
    registro.autor?.nome ??
    'Personagem';
  const mostrarOrigem = mestre || registro.origem === 'fisico';
  const textoOrigem = registro.origem === 'fisico' ? 'Dados físicos' : 'Dados virtuais';

  return (
    <section
      className={cx('result mesa-resultado', mestre && estilo?.tom)}
      aria-label="Resultado do teste na mesa"
      onMouseEnter={() => {
        setPausado(true);
      }}
      onMouseLeave={() => {
        setPausado(false);
      }}
    >
      <div className="result-h">
        <span>
          {nomeDaPericia(registro.periciaId)} · {nomeDoAtributo(registro.atributo)}
        </span>
        <span className="mesa-resultado-quem">
          <span>{mostrarOrigem ? `${quem} · ${textoOrigem}` : quem}</span>
          <Button
            variant="ghost"
            size="sm"
            icon={<Icon name="close" size="sm" />}
            aria-label="Fechar resultado"
            onClick={aoFechar}
          />
        </span>
      </div>
      <div className="result-b">
        <div className="row wrapx result-dados">
          {registro.resultado.dados.map((d, i) => {
            const rotulo =
              d.papel === 'atributo'
                ? nomeDoAtributo(registro.atributo)
                : d.papel === 'pericia'
                  ? nomeDaPericia(registro.periciaId)
                  : (d.origem ?? 'Bônus');
            return (
              <span key={i} className="die">
                <Die type={d.tipo} value={d.valor} role={d.papel} discarded={d.descartado} />
                {rotulo}
              </span>
            );
          })}
        </div>
        <div className="result-total">
          <span className={cx('num', mestre && estilo?.cor)}>
            {textoDoTotal(registro.resultado.total)}
          </span>
          {mestre && veredito && (
            <span className={cx('verdict', estilo?.cor)}>
              {veredito === 'pendente'
                ? textoDoVeredito(veredito)
                : `${textoDoVeredito(veredito)} · ${textoDaDt(dt ?? null)}`}
            </span>
          )}
        </div>
      </div>
      {registro.efeitos.length > 0 && (
        <Note className="result-nota">{registro.efeitos.join(' ')}</Note>
      )}
      {esperandoDt && (
        <EscolherADt
          total={registro.resultado.total}
          julgar={(dt) => enviar({ type: 'test.judge', testeId: registro.id, dt })}
        />
      )}
    </section>
  );
}

/**
 * O teste saiu sem DT: o mestre escolhe uma da escala do livro (p. 4) num clique, já vendo se o
 * total passa em cada uma, ou digita outra. O veredito sai do total contra a DT.
 */
function EscolherADt({
  total,
  julgar,
}: {
  total: number | undefined;
  julgar: (dt: number) => Promise<RespostaDoComando>;
}) {
  const [enviando, setEnviando] = useState<number | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  async function escolher(dt: number) {
    if (enviando !== null) return;
    setEnviando(dt);
    setErro(null);
    const r = await julgar(dt);
    setEnviando(null);
    if (!r.ok) setErro(r.motivo);
  }

  return (
    <div className="result-nota col escolher-dt">
      <span className="small">Escolha a DT: o veredito sai do total contra ela.</span>
      <div className="row wrapx escala-dt" role="group" aria-label="DT do teste">
        {ESCALA_DT_OP2.map((item) => {
          const passa = total === undefined ? null : total >= item.dt;
          const nome = `DT ${String(item.dt)} · ${item.nome}`;
          return (
            <button
              key={item.dt}
              type="button"
              className={cx(
                'escala-dt-item',
                passa === true && 'passa',
                passa === false && 'falha',
              )}
              aria-label={passa === null ? nome : `${nome}: ${passa ? 'passa' : 'falha'}`}
              title={nome}
              disabled={enviando !== null}
              onClick={() => void escolher(item.dt)}
            >
              <strong>{item.dt}</strong>
              <span>{item.nome}</span>
            </button>
          );
        })}
      </div>
      {erro && (
        <span className="small red" role="alert">
          {erro}
        </span>
      )}
      <DefinirDt rotulo="Outra DT" aoDefinir={julgar} />
    </div>
  );
}
