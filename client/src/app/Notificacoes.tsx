// O sino do cabeçalho (4.20): convites que esperam resposta, mesas abertas agora e pistas novas
// (entregues pelo mestre a um personagem seu ou apresentadas ao grupo por outra pessoa). "Nova" é o
// que chegou depois da última vez que a pessoa abriu o sino, guardado neste navegador.
import { useEffect, useEffectEvent, useState } from 'react';
import { Link } from 'react-router';
import type { CampanhaNaLista, PistaNova, RespostaDasNotificacoes } from '@membrana/shared';
import { pedir } from '../auth/api.ts';
import { linkDaCampanha, linkDoDossie, mesaAbertaHa, quandoCurto } from '../casos/formatos.ts';
import { useConvitesPendentes } from '../convites/pendentes.ts';
import { Button, Icon, Modal, useCarga } from '../ui/index.ts';

/** De quanto em quanto tempo o sino pergunta de novo ao servidor. */
export const INTERVALO_DO_SINO_MS = 60_000;

const chaveDoVisto = (userId: string) => `membrana.notificacoes.vistas.v1:${userId}`;

function lerVisto(userId: string): string {
  try {
    return localStorage.getItem(chaveDoVisto(userId)) ?? '';
  } catch {
    return '';
  }
}

function gravarVisto(userId: string, quando: string) {
  try {
    localStorage.setItem(chaveDoVisto(userId), quando);
  } catch {
    // Sem armazenamento: o sino só não lembra o que já foi visto.
  }
}

export interface DadosDoSino {
  convites: number;
  /** Casos em curso em que a pessoa joga e o mestre está na mesa agora. */
  mesas: CampanhaNaLista[];
  pistas: PistaNova[];
  /** ISO da última vez que a pessoa abriu o sino ('' se nunca). */
  vistoEm: string;
  novas: number;
  marcarVisto: () => void;
  recarregar: () => void;
}

/** Carrega o que o sino mostra; os dois cabeçalhos (computador e celular) usam os mesmos dados. */
export function useNotificacoes(userId: string): DadosDoSino {
  const convites = useConvitesPendentes().length;
  const resposta = useCarga('/api/campanhas/notificacoes', (signal) =>
    pedir<RespostaDasNotificacoes>('/api/campanhas/notificacoes', { signal }),
  );
  const [vistoEm, setVistoEm] = useState(() => lerVisto(userId));

  const aoPassarOTempo = useEffectEvent(resposta.recarregar);
  useEffect(() => {
    const t = window.setInterval(aoPassarOTempo, INTERVALO_DO_SINO_MS);
    return () => {
      window.clearInterval(t);
    };
  }, []);

  const pronta = resposta.carga.estado === 'pronto' ? resposta.carga.dados : null;
  const mesas = pronta?.mesas ?? [];
  const listaDePistas = pronta?.pistas ?? [];
  const novas =
    convites +
    mesas.filter((c) => (c.mesaAbertaDesde ?? '') > vistoEm).length +
    listaDePistas.filter((p) => p.em > vistoEm).length;

  return {
    convites,
    mesas,
    pistas: listaDePistas,
    vistoEm,
    novas,
    marcarVisto: () => {
      const agora = new Date().toISOString();
      gravarVisto(userId, agora);
      setVistoEm(agora);
    },
    recarregar: resposta.recarregar,
  };
}

function TextoDaPista({ pista }: { pista: PistaNova }) {
  return pista.tipo === 'recebida' ? (
    <>
      Você recebeu “<b>{pista.titulo}</b>”
    </>
  ) : (
    <>
      {pista.por ? <b>{pista.por}</b> : 'Alguém'} apresentou “<b>{pista.titulo}</b>”
    </>
  );
}

export function Notificacoes({ dados }: { dados: DadosDoSino }) {
  const [aberta, setAberta] = useState(false);
  // O que era novo quando a janela abriu continua marcado enquanto ela estiver aberta.
  const [vistoAoAbrir, setVistoAoAbrir] = useState('');
  const { novas, convites, mesas, pistas } = dados;
  const fechar = () => {
    setAberta(false);
  };
  const nada = convites === 0 && mesas.length === 0 && pistas.length === 0;

  return (
    <span className="com-badge">
      <Button
        variant="ghost"
        icon={<Icon name="bell" />}
        aria-label={
          novas > 0
            ? `Notificações, ${String(novas)} ${novas === 1 ? 'nova' : 'novas'}`
            : 'Notificações'
        }
        aria-haspopup="dialog"
        onClick={() => {
          setVistoAoAbrir(dados.vistoEm);
          dados.marcarVisto();
          dados.recarregar();
          setAberta(true);
        }}
      />
      {novas > 0 && <span className="badge" aria-hidden="true" />}
      <Modal open={aberta} onClose={fechar} title="Notificações">
        {nada ? (
          <p className="muted">Nada novo por aqui.</p>
        ) : (
          <div className="col sino">
            {convites > 0 && (
              <section className="col sino-grupo" aria-label="Convites">
                <span className="lab">Convites</span>
                <div className="row between wrapx sino-item">
                  <span>
                    {convites === 1
                      ? 'Um convite espera a sua resposta.'
                      : `${String(convites)} convites esperam a sua resposta.`}
                  </span>
                  <Link className="btn red sm" to="/#convites" onClick={fechar}>
                    Ver convites
                  </Link>
                </div>
              </section>
            )}

            {mesas.length > 0 && (
              <section className="col sino-grupo" aria-label="Mesa aberta">
                <span className="lab">Mesa aberta</span>
                {mesas.map((caso) => (
                  <div key={caso.id} className="row between wrapx sino-item">
                    <div className="col" style={{ gap: 2 }}>
                      <b>{caso.nome}</b>
                      <span className="small muted">
                        {mesaAbertaHa(caso.mesaAbertaDesde ?? '')}
                        {caso.mestre ? ` · ${caso.mestre.nome}` : ''}
                      </span>
                    </div>
                    <Link className="btn sm" to={linkDaCampanha(caso.id, 'mesa')} onClick={fechar}>
                      <Icon name="map" size="sm" />
                      Entrar na mesa
                    </Link>
                  </div>
                ))}
              </section>
            )}

            {pistas.length > 0 && (
              <section className="col sino-grupo" aria-label="Pistas novas">
                <span className="lab">Pistas</span>
                <ul className="col sino-lista">
                  {pistas.map((pista) => {
                    const nova = pista.em > vistoAoAbrir;
                    return (
                      <li key={pista.id}>
                        <Link
                          className="row sino-item sino-pista"
                          to={{
                            pathname: linkDoDossie(pista.campanha.id),
                            search: '?aba=quadro',
                          }}
                          onClick={fechar}
                        >
                          <span className={nova ? 'sino-ponto nova' : 'sino-ponto'}>
                            {nova && <span className="sr-only">Nova: </span>}
                          </span>
                          <span className="col grow" style={{ gap: 2 }}>
                            <span>
                              <TextoDaPista pista={pista} />
                            </span>
                            <span className="small muted">
                              {pista.campanha.nome} · {quandoCurto(pista.em)}
                            </span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </div>
        )}
      </Modal>
    </span>
  );
}
