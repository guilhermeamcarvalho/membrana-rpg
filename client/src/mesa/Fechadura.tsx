// A tranca do ponto de interesse no cartão (issue 196): o minijogo do Destrancar. O jogador coloca um
// número por dado (sem rolar), e a fechadura responde, número a número, "tic" (baixo), "toc" (alto)
// ou "click" (exato). O histórico de palpites é de todos na mesa, e o mestre vê o mesmo.
// Arrombar (issue 197): teste de Atletismo que custa 1 PV e soma o RA; funciona também com a tranca emperrada.
// A passagem entre cenas (issue 230) usa a mesma fechadura.
import { useState } from 'react';
import {
  FORCA_BRUTA,
  temHabilidade,
  tentativasPorRodada,
  type ConfigDaTranca,
  type DicaDaTranca,
  type EstadoDaTranca,
  type FichaOp2,
  type TentativaDeTranca,
} from '@membrana/shared';
import { Button, cx, Meter, Select, Tag } from '../ui/index.ts';

const SOM: Record<DicaDaTranca, string> = { baixo: 'tic', alto: 'toc', exato: 'click' };

export interface EstadoDaFechadura {
  tentativasUsadas: number;
  emperrada: boolean;
  aberta: boolean;
  progressoArrombar: number;
  historico: TentativaDeTranca[];
}

export function rotuloDaTranca(estado: EstadoDaFechadura | null) {
  return estado?.aberta ? 'Aberta' : estado?.emperrada ? 'Emperrada' : 'Trancada';
}

export function tomDaTranca(estado: EstadoDaFechadura | null) {
  return estado?.aberta ? ('green' as const) : estado?.emperrada ? ('red' as const) : null;
}

/** O histórico de palpites, do mais novo para o mais antigo. */
export function HistoricoDaTranca({ historico }: { historico: readonly TentativaDeTranca[] }) {
  if (historico.length === 0) return null;
  return (
    <ol className="col fechadura-historico" aria-label="Palpites na tranca">
      {historico
        .map((t, i) => ({ t, n: i + 1 }))
        .reverse()
        .map(({ t, n }) => (
          <li key={n} className="row fechadura-palpite">
            <span className="small muted">{n}.</span>
            {t.palpite.map((valor, j) => {
              const dica = t.dicas[j] ?? 'baixo';
              return (
                <span
                  key={j}
                  className={cx('fechadura-dica', dica)}
                  aria-label={`${String(valor)}: ${dica}`}
                >
                  <b>{valor}</b> {SOM[dica]}
                </span>
              );
            })}
          </li>
        ))}
    </ol>
  );
}

/** O minijogo do jogador: um campo por dado, "Tentar", contador e histórico. */
export function FechaduraDoJogador({
  dados,
  tentativasMaximas,
  estado,
  ficha,
  enviando,
  aoTentar,
  aoArrombar,
}: {
  dados: { quantidade: number; faces: number };
  tentativasMaximas: number;
  estado: EstadoDaFechadura | null;
  ficha: FichaOp2 | null;
  enviando: boolean;
  aoTentar: (palpite: number[]) => Promise<boolean | undefined>;
  aoArrombar: () => void;
}) {
  const [palpite, setPalpite] = useState<number[]>(() =>
    Array.from({ length: dados.quantidade }, () => 1),
  );
  const valores = Array.from({ length: dados.faces }, (_, i) => i + 1);
  // Se o mestre trocar a quantidade de dados, o palpite acompanha.
  const atual =
    palpite.length === dados.quantidade
      ? palpite
      : Array.from({ length: dados.quantidade }, (_, i) => palpite[i] ?? 1);

  const usadas = estado?.tentativasUsadas ?? 0;
  const aberta = Boolean(estado?.aberta);
  const emperrada = Boolean(estado?.emperrada);
  const porRodada = ficha ? tentativasPorRodada(ficha) : null;
  const semCrime = porRodada !== null && !porRodada.pode;
  const proximaEmperra = !aberta && !emperrada && usadas >= tentativasMaximas;
  const tom = tomDaTranca(estado);

  return (
    <div className="col poi-info fechadura" style={{ gap: 8 }}>
      <div className="row between" style={{ gap: 6 }}>
        <b>Tranca</b>
        <Tag {...(tom && { tone: tom })}>{rotuloDaTranca(estado)}</Tag>
      </div>
      <span className="small muted">
        {dados.quantidade}d{dados.faces} · tentativas: {usadas} de {tentativasMaximas}
      </span>

      {!aberta && !emperrada && (
        <form
          className="col"
          style={{ gap: 8 }}
          onSubmit={(e) => {
            e.preventDefault();
            void aoTentar(atual);
          }}
        >
          <div className="row wrapx fechadura-campos" role="group" aria-label="Senha">
            {atual.map((valor, i) => (
              <Select
                key={i}
                aria-label={`Número ${String(i + 1)} da senha`}
                value={valor}
                disabled={semCrime}
                onChange={(e) => {
                  const novo = [...atual];
                  novo[i] = Number(e.target.value);
                  setPalpite(novo);
                }}
              >
                {valores.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </Select>
            ))}
            <Button type="submit" size="sm" variant="primary" disabled={enviando || semCrime}>
              Tentar
            </Button>
          </div>
          {porRodada &&
            (porRodada.pode ? (
              <span className="small muted">No combate: {porRodada.texto}.</span>
            ) : (
              <span className="small muted">{porRodada.motivo}</span>
            ))}
          {proximaEmperra && (
            <div className="cartao-poi-aviso small" role="status">
              A próxima tentativa emperra a tranca.
            </div>
          )}
        </form>
      )}
      {emperrada && (
        <span className="small muted">Emperrou: agora só arrombando ou com a chave.</span>
      )}

      {!aberta && (
        <ArrombarDoJogador
          progresso={estado?.progressoArrombar ?? 0}
          ficha={ficha}
          enviando={enviando}
          aoArrombar={aoArrombar}
        />
      )}

      <HistoricoDaTranca historico={estado?.historico ?? []} />
    </div>
  );
}

/**
 * O botão de Arrombar do jogador. Ele não sabe a PA (só o mestre), então vê a força que já somou.
 * Sem PV, o botão desliga; quem tem Força bruta não paga e arromba mesmo assim.
 */
function ArrombarDoJogador({
  progresso,
  ficha,
  enviando,
  aoArrombar,
}: {
  progresso: number;
  ficha: FichaOp2 | null;
  enviando: boolean;
  aoArrombar: () => void;
}) {
  const forcaBruta = ficha ? temHabilidade(ficha, FORCA_BRUTA) : false;
  const semPv = ficha !== null && !forcaBruta && ficha.pv <= 0;
  return (
    <div className="col fechadura-arrombar" style={{ gap: 4 }}>
      <Button size="sm" variant="secondary" disabled={enviando || semPv} onClick={aoArrombar}>
        {forcaBruta ? 'Arrombar (Atletismo + d4 · sem PV)' : 'Arrombar (Atletismo · −1 PV)'}
      </Button>
      {semPv ? (
        <span className="small muted">Sem PV para o esforço.</span>
      ) : (
        progresso > 0 && (
          <span className="small muted">Força acumulada: {progresso}. Cada sucesso soma o RA.</span>
        )
      )}
    </div>
  );
}

export type AcaoDoMestreNaTranca = 'sortear' | 'abrirChave' | 'reiniciar';

/** A tranca vista pelo mestre: a senha, as tentativas, o arrombar e o que ele pode fazer. */
export function FechaduraDoMestre({
  config,
  estado,
  enviando,
  aoMexer,
}: {
  config: ConfigDaTranca;
  estado: EstadoDaTranca | null;
  enviando: boolean;
  aoMexer: (acao: AcaoDoMestreNaTranca) => void;
}) {
  const tom = tomDaTranca(estado);
  return (
    <div className="col poi-info" style={{ gap: 6 }}>
      <div className="row between wrapx" style={{ gap: 6 }}>
        <span className="lab">Tranca</span>
        {estado && <Tag {...(tom && { tone: tom })}>{rotuloDaTranca(estado)}</Tag>}
      </div>
      <span className="small">
        {config.dados.quantidade}d{config.dados.faces} · {estado?.tentativasUsadas ?? 0}/
        {config.tentativasMaximas} tentativas · Arrombar DT {config.arrombar.dt}
      </span>
      <ProgressoDoArrombar progresso={estado?.progressoArrombar ?? 0} pa={config.arrombar.pa} />
      {estado && (
        <span className="small">
          Senha: <b>{estado.senha.join(' · ')}</b>
        </span>
      )}
      <HistoricoDaTranca historico={estado?.historico ?? []} />
      <div className="row wrapx" style={{ gap: 6 }}>
        <Button
          size="sm"
          variant="secondary"
          disabled={enviando}
          onClick={() => {
            aoMexer('sortear');
          }}
        >
          Sortear de novo
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={enviando || Boolean(estado?.aberta)}
          onClick={() => {
            aoMexer('abrirChave');
          }}
        >
          Abrir com a chave
        </Button>
        <Button
          size="sm"
          variant="secondary"
          disabled={enviando}
          onClick={() => {
            aoMexer('reiniciar');
          }}
        >
          Reiniciar tranca
        </Button>
      </div>
    </div>
  );
}

/** O progresso do arrombar até a PA, na versão do mestre. */
export function ProgressoDoArrombar({ progresso, pa }: { progresso: number; pa: number }) {
  return (
    <div className="col" style={{ gap: 4 }}>
      <span className="small">
        Arrombar: {progresso}/{pa} PA
      </span>
      <Meter value={progresso} max={pa} label="Progresso do arrombar" />
    </div>
  );
}
