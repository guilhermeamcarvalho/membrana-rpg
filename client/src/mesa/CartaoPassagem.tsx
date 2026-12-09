// O cartão de uma passagem clicada no mapa (issue 230). O mestre vê para onde leva e atravessa; o
// jogador atravessa a passagem livre e, nas outras, fica sabendo que depende do mestre.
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
}

export function CartaoPassagem({ passagem, nomeDoDestino, enviar, aoFechar }: CartaoPassagemProps) {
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
        {!mestre && passagem.acesso === 'pedir' && (
          <p className="small muted">Peça ao mestre para atravessar esta passagem.</p>
        )}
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
