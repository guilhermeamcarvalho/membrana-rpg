// O cartão de uma passagem clicada no mapa (issue 230). O mestre vê para onde leva e atravessa; o
// jogador atravessa a passagem livre, pede ao mestre na de pedir e, na do mestre, fica sabendo
// que depende dele. Trancada, ninguém atravessa: o jogador destranca ou arromba (a fechadura do
// ponto de interesse) e o mestre tem a chave.
import { useState } from 'react';
import type {
  ComandoDaMesa,
  FichaOp2,
  PassagemNaMesa,
  PassagemParaJogador,
  Personagem,
  RespostaDoComando,
} from '@membrana/shared';
import { pedir as pedirApi } from '../auth/api.ts';
import { Button, Icon, useCarga } from '../ui/index.ts';
import { FechaduraDoJogador, FechaduraDoMestre } from './Fechadura.tsx';
import { DesenhoDaPassagem } from './painel/Passagens.tsx';
import { ehPassagemDoMestre, NOMES_DOS_ACESSOS, passagemTrancada } from './passagens.ts';

export interface CartaoPassagemProps {
  passagem: PassagemNaMesa | PassagemParaJogador;
  /** O nome da cena de destino (só o mestre sabe). */
  nomeDoDestino: string | null;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  aoFechar: () => void;
  /** O jogador já pediu para atravessar esta e espera o mestre. */
  jaPediu?: boolean;
  /** Quem destranca ou arromba (o personagem do jogador, ou o que o mestre está vendo como). */
  meuPersonagemId?: string | null;
  /** Muda quando a ficha muda (o PV gasto no arrombar): recarrega a ficha. */
  versaoPersonagem?: number;
  /** Opcional: quando omitida, carrega a ficha do personagem pela API. */
  ficha?: FichaOp2 | null;
}

export function CartaoPassagem({
  passagem,
  nomeDoDestino,
  enviar,
  aoFechar,
  jaPediu = false,
  meuPersonagemId = null,
  versaoPersonagem = 0,
  ficha: fichaExterna,
}: CartaoPassagemProps) {
  const [erro, setErro] = useState<string | null>(null);
  const [indo, setIndo] = useState(false);
  const mestre = ehPassagemDoMestre(passagem);
  const trancada = passagemTrancada(passagem);
  const podeAtravessar = !trancada && (mestre || passagem.acesso === 'livre');

  // A ficha diz ao jogador se ele pode destrancar (Crime) e arrombar (PV, Força bruta).
  const urlFicha =
    !mestre && passagem.tranca && fichaExterna === undefined && meuPersonagemId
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

  /** Manda um comando da tranca; o motivo da recusa aparece no cartão. */
  async function naTranca(comando: ComandoDaMesa) {
    if (indo) return false;
    setErro(null);
    setIndo(true);
    const r = await enviar(comando);
    setIndo(false);
    if (!r.ok) setErro(r.motivo);
    return r.ok;
  }
  const quem = meuPersonagemId ? { personagemId: meuPersonagemId } : {};

  async function atravessar() {
    if (indo) return;
    setErro(null);
    setIndo(true);
    const r = await enviar({ type: 'portal.enter', passagemId: passagem.id });
    setIndo(false);
    if (r.ok) aoFechar();
    else setErro(r.motivo);
  }

  async function pedir() {
    if (indo) return;
    setErro(null);
    setIndo(true);
    const r = await enviar({ type: 'portal.request', passagemId: passagem.id });
    setIndo(false);
    if (!r.ok) setErro(r.motivo);
  }

  return (
    <div className="card cartao-poi" role="dialog" aria-label={`Passagem: ${passagem.rotulo}`}>
      <header className="cartao-poi-topo">
        <span className="cartao-passagem-selo">
          <DesenhoDaPassagem icone={passagem.icone} />
        </span>
        <div className="grow col cartao-poi-cabeca">
          <span className="cartao-poi-sobre">Passagem</span>
          <h2 className="cartao-poi-titulo">{passagem.rotulo}</h2>
        </div>
        <Button
          size="sm"
          variant="ghost"
          icon={<Icon name="close" size="sm" />}
          aria-label="Fechar passagem"
          onClick={aoFechar}
        />
      </header>

      <div className="col cartao-poi-corpo">
        {mestre && (
          <p className="small">
            Leva a <b>{nomeDoDestino ?? 'uma cena apagada'}</b>.{' '}
            <span className="muted">
              {NOMES_DOS_ACESSOS[passagem.acesso]}
              {passagem.oculto ? ' · escondida dos jogadores' : ''}
              {passagem.trazerGrupo ? ' · leva o grupo junto' : ''}
            </span>
          </p>
        )}
        {mestre && passagem.tranca && (
          <FechaduraDoMestre
            config={passagem.tranca}
            estado={passagem.estadoTranca}
            enviando={indo}
            aoMexer={(acao) =>
              void naTranca({ type: 'portal.lock', passagemId: passagem.id, acao })
            }
          />
        )}
        {!mestre && passagem.tranca && (
          <FechaduraDoJogador
            dados={passagem.tranca.dados}
            tentativasMaximas={passagem.tranca.tentativasMaximas}
            estado={passagem.estadoTranca}
            ficha={ficha}
            enviando={indo}
            aoTentar={(palpite) =>
              naTranca({ type: 'portal.unlock', passagemId: passagem.id, palpite, ...quem })
            }
            aoArrombar={() =>
              void naTranca({ type: 'portal.force', passagemId: passagem.id, ...quem })
            }
          />
        )}
        {trancada && (
          <p className="small muted">
            {mestre
              ? 'Trancada: abra com a chave para atravessar.'
              : 'Trancada: destranque ou arrombe para passar.'}
          </p>
        )}
        {!mestre && passagem.acesso === 'mestre' && (
          <p className="small muted">Só o mestre abre esta passagem.</p>
        )}
        {!trancada &&
          !mestre &&
          passagem.acesso === 'pedir' &&
          (jaPediu ? (
            <p className="small muted" role="status">
              Pedido enviado. Espere o mestre.
            </p>
          ) : (
            <Button
              variant="primary"
              icon={<Icon name="send" size="sm" />}
              loading={indo}
              onClick={() => void pedir()}
            >
              Pedir para atravessar
            </Button>
          ))}
        {podeAtravessar && (
          <Button
            variant="primary"
            icon={<Icon name="next" size="sm" />}
            loading={indo}
            disabled={mestre && !nomeDoDestino}
            onClick={() => void atravessar()}
          >
            Atravessar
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
