// Linha do tempo do caso (4.07): gerada do registro da mesa, por sessão. Mostra quando cada sessão
// começou e terminou, as pistas apresentadas ao grupo, as informações reveladas e as mudanças de
// cena, como cada pessoa pode ver. Da sessão mais recente para a mais antiga.
import { useState } from 'react';
import type { EventoDaMesa, RespostaDaLinhaDoTempo, TrechoDaLinhaDoTempo } from '@membrana/shared';
import { pedir } from '../../auth/api.ts';
import { hora, quandoCurto } from '../../casos/formatos.ts';
import {
  Async,
  EmptyState,
  Icon,
  Paginacao,
  Skeleton,
  useCarga,
  type NomeDoIcone,
} from '../../ui/index.ts';

function linha(
  evento: EventoDaMesa,
  nomes: ReadonlyMap<string, string>,
): { icone: NomeDoIcone; texto: string; quando: string | null } | null {
  switch (evento.type) {
    case 'session.started':
      return {
        icone: 'play',
        texto: `Sessão ${String(evento.sessao.numero)} começou`,
        quando: evento.sessao.iniciadaEm,
      };
    case 'session.ended':
      return {
        icone: 'flag',
        texto: `Sessão ${String(evento.numero)} encerrada`,
        quando: evento.em,
      };
    case 'clue.presented': {
      const quem = nomes.get(evento.item.personagemId);
      return {
        icone: 'clue',
        texto: quem
          ? `${quem} apresentou “${evento.item.titulo}”`
          : `Pista apresentada: “${evento.item.titulo}”`,
        quando: evento.item.em,
      };
    }
    case 'poi.infoRevealed':
      return { icone: 'eye', texto: `Revelado: ${evento.texto}`, quando: null };
    case 'map.activated':
      return evento.mapa
        ? { icone: 'map', texto: `Cena: ${evento.mapa.nome}`, quando: null }
        : null;
    default:
      return null;
  }
}

function tituloDoTrecho(trecho: TrechoDaLinhaDoTempo): { titulo: string; quando: string } {
  if (!trecho.sessao) return { titulo: 'Fora de uma sessão', quando: '' };
  const { numero, iniciadaEm, encerradaEm } = trecho.sessao;
  return {
    titulo: `Sessão ${String(numero)}`,
    quando: encerradaEm
      ? `${quandoCurto(iniciadaEm)} até ${hora(new Date(encerradaEm))}`
      : `${quandoCurto(iniciadaEm)} · em andamento`,
  };
}

export function LinhaDoTempo({ campanhaId }: { campanhaId: string }) {
  const url = `/api/campanhas/${encodeURIComponent(campanhaId)}/linha-do-tempo`;
  const [pagina, setPagina] = useState(1);
  // A página vai depois do "#": enquanto a próxima carrega, a atual continua na tela.
  const uso = useCarga(`${url}#${String(pagina)}`, (signal) =>
    pedir<RespostaDaLinhaDoTempo>(`${url}?pagina=${String(pagina)}`, { signal }),
  );
  return (
    <Async
      uso={uso}
      falha="A linha do tempo não carregou."
      esqueleto={
        <div className="col">
          <Skeleton variant="h" width="30%" />
          <Skeleton />
          <Skeleton width="60%" />
        </div>
      }
      vazio={{
        se: (d) => d.trechos.length === 0,
        mostrar: (
          <EmptyState icon={<Icon name="clock" size="xl" />} title="Nada na linha do tempo ainda">
            Sessões, pistas apresentadas e revelações da mesa aparecem aqui conforme o caso anda.
          </EmptyState>
        ),
      }}
    >
      {(d) => {
        const nomes = new Map(d.personagens.map((p) => [p.id, p.nome]));
        return (
          <div className="col">
            <ol className="col linha-do-tempo">
              {d.trechos.map((trecho) => {
                const { titulo, quando } = tituloDoTrecho(trecho);
                const linhas = trecho.eventos
                  .map((e) => ({ seq: e.seq, linha: linha(e, nomes) }))
                  .filter((l) => l.linha !== null);
                return (
                  <li
                    key={`${String(trecho.sessao?.numero ?? 'fora')}-${String(trecho.eventos[0]?.seq ?? 0)}`}
                    className="col linha-trecho"
                  >
                    <div className="row between wrapx">
                      <h3 className="h3">{titulo}</h3>
                      {quando && <span className="small muted">{quando}</span>}
                    </div>
                    <ul className="col linha-eventos">
                      {linhas.map(({ seq, linha: l }) =>
                        l ? (
                          <li key={seq} className="row linha-evento">
                            <Icon name={l.icone} size="sm" />
                            <span className="grow">{l.texto}</span>
                            {l.quando && (
                              <span className="small muted">{hora(new Date(l.quando))}</span>
                            )}
                          </li>
                        ) : null,
                      )}
                    </ul>
                  </li>
                );
              })}
            </ol>
            <Paginacao
              pagina={d.pagina}
              rotulo="Páginas da linha do tempo"
              carregando={d.pagina.pagina !== pagina}
              aoMudar={setPagina}
            />
          </div>
        );
      }}
    </Async>
  );
}
