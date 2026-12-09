// O cartão de uma passagem clicada no mapa (issue 230). O mestre vê para onde leva e atravessa; o
// jogador atravessa a passagem livre, pede ao mestre na de pedir e, na do mestre, fica sabendo
// que depende dele.
import { useState } from 'react';
import type {
  ComandoDaMesa,
  PassagemNaMesa,
  PassagemParaJogador,
  RespostaDoComando,
} from '@membrana/shared';
import { Button, Icon } from '../ui/index.ts';
import { DesenhoDaPassagem } from './painel/Passagens.tsx';
import { ehPassagemDoMestre, NOMES_DOS_ACESSOS } from './passagens.ts';

export interface CartaoPassagemProps {
  passagem: PassagemNaMesa | PassagemParaJogador;
  /** O nome da cena de destino (só o mestre sabe). */
  nomeDoDestino: string | null;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  aoFechar: () => void;
  /** O jogador já pediu para atravessar esta e espera o mestre. */
  jaPediu?: boolean;
}

export function CartaoPassagem({
  passagem,
  nomeDoDestino,
  enviar,
  aoFechar,
  jaPediu = false,
}: CartaoPassagemProps) {
  const [erro, setErro] = useState<string | null>(null);
  const [indo, setIndo] = useState(false);
  const mestre = ehPassagemDoMestre(passagem);
  const podeAtravessar = mestre || passagem.acesso === 'livre';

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
        {!mestre && passagem.acesso === 'mestre' && (
          <p className="small muted">Só o mestre abre esta passagem.</p>
        )}
        {!mestre &&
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
