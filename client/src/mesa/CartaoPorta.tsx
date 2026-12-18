// Cartão de uma porta interna clicada no palco (issue 231).
// Abrir a porta (mestre ou jogador quando destrancada e liberada) revela automaticamente o Breu
// da sala/área vinculada. Se tiver tranca, reaproveita FechaduraDoMestre / FechaduraDoJogador.
import { useState } from 'react';
import type {
  ComandoDaMesa,
  FichaOp2,
  Personagem,
  PortaNaMesa,
  PortaParaJogador,
  RespostaDoComando,
} from '@membrana/shared';
import { pedir as pedirApi } from '../auth/api.ts';
import { Button, Icon, Tag, useCarga } from '../ui/index.ts';
import { FechaduraDoJogador, FechaduraDoMestre } from './Fechadura.tsx';
import { ehPortaDoMestre, NOMES_ACESSOS_PORTA, portaTrancada } from './passagens.ts';

export interface CartaoPortaProps {
  porta: PortaNaMesa | PortaParaJogador;
  nomeDaSala: string | null;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  aoFechar: () => void;
  meuPersonagemId?: string | null;
  versaoPersonagem?: number;
  ficha?: FichaOp2 | null;
}

export function CartaoPorta({
  porta,
  nomeDaSala,
  enviar,
  aoFechar,
  meuPersonagemId = null,
  versaoPersonagem = 0,
  ficha: fichaExterna,
}: CartaoPortaProps) {
  const [erro, setErro] = useState<string | null>(null);
  const [indo, setIndo] = useState(false);
  const mestre = ehPortaDoMestre(porta);
  const trancada = portaTrancada(porta);
  const podeMexer = !trancada && (mestre || porta.acesso === 'livre');

  const urlFicha =
    !mestre && porta.tranca && fichaExterna === undefined && meuPersonagemId
      ? `/api/personagens/${encodeURIComponent(meuPersonagemId)}#${String(versaoPersonagem)}`
      : null;
  const cargaFicha = useCarga(urlFicha, (signal) =>
    pedirApi<{ personagem: Personagem }>(
      `/api/personagens/${encodeURIComponent(meuPersonagemId ?? '')}`,
      { signal },
    ).then((r) => r.personagem.ficha),
  );
  const ficha =
    fichaExterna !== undefined
      ? fichaExterna
      : cargaFicha.carga.estado === 'pronto'
        ? cargaFicha.carga.dados
        : null;

  async function mandar(comando: ComandoDaMesa) {
    if (indo) return false;
    setErro(null);
    setIndo(true);
    const r = await enviar(comando);
    setIndo(false);
    if (!r.ok) setErro(r.motivo);
    return r.ok;
  }

  const quem = meuPersonagemId ? { personagemId: meuPersonagemId } : {};

  return (
    <div className="card cartao-poi" role="dialog" aria-label={`Porta: ${porta.rotulo}`}>
      <header className="cartao-poi-topo">
        <span className="cartao-passagem-selo">
          <Icon name={porta.aberta ? 'door2' : 'door'} size="sm" />
        </span>
        <div className="grow col cartao-poi-cabeca">
          <span className="cartao-poi-sobre">Porta interna</span>
          <h2 className="cartao-poi-titulo">{porta.rotulo}</h2>
        </div>
        <Button
          size="sm"
          variant="ghost"
          icon={<Icon name="close" size="sm" />}
          aria-label="Fechar cartão"
          onClick={aoFechar}
        />
      </header>

      <div className="col cartao-poi-corpo">
        <div className="row wrapx" style={{ gap: 6, alignItems: 'center' }}>
          <Tag tone={porta.aberta ? 'green' : trancada ? 'gold' : 'ink'}>
            {porta.aberta ? 'Aberta' : trancada ? 'Trancada' : 'Fechada'}
          </Tag>
          {mestre && (
            <span className="small muted">
              {NOMES_ACESSOS_PORTA[porta.acesso]}
              {porta.oculto ? ' · escondida dos jogadores' : ''}
            </span>
          )}
        </div>

        {mestre && (nomeDaSala || porta.breuIds.length > 0) && (
          <p className="small muted">
            Ao abrir, revela:{' '}
            {[
              ...(nomeDaSala ? [`sala ${nomeDaSala}`] : []),
              ...(porta.breuIds.length > 0
                ? [
                    `${String(porta.breuIds.length)} ${porta.breuIds.length === 1 ? 'área' : 'áreas'} de Breu`,
                  ]
                : []),
            ].join(' + ')}
            .
          </p>
        )}

        {mestre && porta.tranca && (
          <FechaduraDoMestre
            config={porta.tranca}
            estado={porta.estadoTranca}
            enviando={indo}
            aoMexer={(acao) => void mandar({ type: 'door.lock', portaId: porta.id, acao })}
          />
        )}
        {!mestre && porta.tranca && (
          <FechaduraDoJogador
            dados={porta.tranca.dados}
            tentativasMaximas={porta.tranca.tentativasMaximas}
            estado={porta.estadoTranca}
            ficha={ficha}
            enviando={indo}
            aoTentar={(palpite) =>
              mandar({ type: 'door.unlock', portaId: porta.id, palpite, ...quem })
            }
            aoArrombar={() => void mandar({ type: 'door.force', portaId: porta.id, ...quem })}
          />
        )}

        {trancada && (
          <p className="small muted">
            {mestre
              ? 'Trancada: abra com a chave para abrir a porta.'
              : 'Trancada: destranque ou arrombe para abrir.'}
          </p>
        )}
        {!mestre && porta.acesso === 'mestre' && !trancada && (
          <p className="small muted">Só o mestre abre esta porta.</p>
        )}

        {podeMexer && (
          <Button
            variant={porta.aberta ? 'secondary' : 'primary'}
            icon={<Icon name={porta.aberta ? 'close' : 'door2'} size="sm" />}
            loading={indo}
            onClick={() => void mandar({ type: 'door.toggle', portaId: porta.id })}
          >
            {porta.aberta ? 'Fechar porta' : 'Abrir porta'}
          </Button>
        )}

        {erro && (
          <p className="err" role="alert">
            <Icon name="alert" size="sm" />
            <span>{erro}</span>
          </p>
        )}
      </div>
    </div>
  );
}
