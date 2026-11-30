// Cartão de resultado de um teste na mesa (artboard 10, #70): aparece sempre no canto inferior
// esquerdo do mapa, nunca no centro, para não cobrir a cena. Todos veem o resultado; o mestre (e
// todo teste físico) vê também a origem dos dados. Some sozinho após alguns segundos (pausando ao
// passar o mouse).
import { useEffect, useRef, useState } from 'react';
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
              {textoDoVeredito(veredito)} · {textoDaDt(dt ?? null)}
            </span>
          )}
        </div>
      </div>
      {registro.efeitos.length > 0 && (
        <Note className="result-nota">{registro.efeitos.join(' ')}</Note>
      )}
      {esperandoDt && (
        <div className="result-nota">
          <DefinirDt aoDefinir={(dt) => enviar({ type: 'test.judge', testeId: registro.id, dt })} />
        </div>
      )}
    </section>
  );
}
