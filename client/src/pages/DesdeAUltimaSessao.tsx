// "Desde a última sessão" na Central (4.08, artboard 01 · Central): para quem faltou saber o que
// houve. Um bloco por caso em curso, com a última sessão encerrada: pistas apresentadas, mudanças
// de cena, testes e o resumo do mestre, se ele publicou no diário.
import { Link } from 'react-router';
import { nomeDaPericia, type ResumoDaSessao, type RespostaDosResumos } from '@membrana/shared';
import { pedir } from '../auth/api.ts';
import { linkDoDossie, quandoCurto } from '../casos/formatos.ts';
import { Async, Skeleton, useCarga } from '../ui/index.ts';

/** As linhas do resumo, já em frases curtas, na ordem em que interessam a quem faltou. */
export function linhasDoResumo(resumo: ResumoDaSessao): string[] {
  const linhas: string[] = [];
  for (const pista of resumo.pistas) {
    linhas.push(
      pista.por
        ? `${pista.por} apresentou “${pista.titulo}”.`
        : `Pista apresentada: “${pista.titulo}”.`,
    );
  }
  if (resumo.cenas.length > 0) {
    linhas.push(`Cena: ${resumo.cenas.join(' → ')}.`);
  }
  if (resumo.testes.length > 0) {
    const descritos = resumo.testes
      .slice(0, 3)
      .map((t) => `${t.personagem} (${nomeDaPericia(t.periciaId)})`);
    const resto = resumo.testes.length - descritos.length;
    linhas.push(
      `${String(resumo.testes.length)} ${resumo.testes.length === 1 ? 'teste' : 'testes'}: ${descritos.join(', ')}${resto > 0 ? ` e mais ${String(resto)}` : ''}.`,
    );
  }
  if (resumo.revelacoes > 0) {
    linhas.push(
      resumo.revelacoes === 1
        ? '1 informação nova revelada.'
        : `${String(resumo.revelacoes)} informações novas reveladas.`,
    );
  }
  return linhas;
}

function BlocoDoCaso({ resumo }: { resumo: ResumoDaSessao }) {
  const linhas = linhasDoResumo(resumo);
  return (
    <li className="li col desde-caso">
      <div className="row between wrapx" style={{ gap: 6 }}>
        <b>
          {resumo.nomeDoCaso} · sessão {resumo.sessao.numero}
        </b>
        {resumo.sessao.encerradaEm && (
          <span className="small muted">{quandoCurto(resumo.sessao.encerradaEm)}</span>
        )}
      </div>
      {resumo.resumoPublicado && (
        <p className="type small desde-resumo">{resumo.resumoPublicado}</p>
      )}
      {linhas.length > 0 ? (
        <ul className="desde-linhas">
          {linhas.map((l) => (
            <li key={l} className="small">
              {l}
            </li>
          ))}
        </ul>
      ) : (
        !resumo.resumoPublicado && (
          <p className="small muted">Nenhuma pista nem cena nova nesta sessão.</p>
        )
      )}
      <Link
        className="small"
        to={{ pathname: linkDoDossie(resumo.campanhaId), search: '?aba=linha-do-tempo' }}
      >
        Ver a linha do tempo
      </Link>
    </li>
  );
}

export function DesdeAUltimaSessao() {
  const uso = useCarga('/api/campanhas/resumos', (signal) =>
    pedir<RespostaDosResumos>('/api/campanhas/resumos', { signal }).then((r) => r.resumos),
  );
  return (
    <section className="card" aria-labelledby="desde-titulo">
      <div className="card-h">
        <h2 id="desde-titulo" className="lab">
          Desde a última sessão
        </h2>
      </div>
      <div className="card-b">
        <Async
          uso={uso}
          falha="O resumo não carregou."
          esqueleto={
            <div className="col">
              <Skeleton />
              <Skeleton width="70%" />
            </div>
          }
          vazio={{
            se: (lista) => lista.length === 0,
            mostrar: (
              <p className="small muted">
                Quando o mestre encerrar uma sessão na mesa, o que aconteceu aparece aqui.
              </p>
            ),
          }}
        >
          {(resumos) => (
            <ul className="list lista-no-cartao">
              {resumos.map((r) => (
                <BlocoDoCaso key={r.campanhaId} resumo={r} />
              ))}
            </ul>
          )}
        </Async>
      </div>
    </section>
  );
}
