// Cartão de um item largado no chão do mapa clicado no palco (issue 242).
import { useState } from 'react';
import type {
  ComandoDaMesa,
  ItemNoChao,
  PersonagemNaMesa,
  RespostaDoComando,
} from '@membrana/shared';
import { Button, Icon, Select } from '../ui/index.ts';
import { CartaoItemCompartilhado } from './CartaoItemCompartilhado.tsx';

export interface CartaoItemNoChaoProps {
  itemNoChao: ItemNoChao;
  mestre: boolean;
  meuPersonagemId: string | null;
  personagens: readonly PersonagemNaMesa[];
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  aoFechar: () => void;
}

export function CartaoItemNoChao({
  itemNoChao,
  mestre,
  meuPersonagemId,
  personagens,
  enviar,
  aoFechar,
}: CartaoItemNoChaoProps) {
  const [escolhido, setEscolhido] = useState(meuPersonagemId ?? personagens[0]?.id ?? '');
  const [indo, setIndo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const destinoId = mestre ? escolhido : meuPersonagemId;
  const podePegar = Boolean(destinoId);

  async function pegar() {
    if (indo || !destinoId) return;
    setErro(null);
    setIndo(true);
    const r = await enviar({
      type: 'item.pickup',
      itemChaoId: itemNoChao.id,
      ...(mestre ? { personagemId: destinoId } : {}),
    });
    setIndo(false);
    if (!r.ok) {
      setErro(r.motivo);
      return;
    }
    aoFechar();
  }

  return (
    <div
      className="card cartao-poi"
      role="dialog"
      aria-label={`Item no chão: ${itemNoChao.item.nome}`}
    >
      <header className="cartao-poi-topo">
        <span className="cartao-passagem-selo">
          <Icon name="key" size="sm" />
        </span>
        <div className="grow col cartao-poi-cabeca">
          <span className="cartao-poi-sobre">Item no chão</span>
          <h2 className="cartao-poi-titulo">{itemNoChao.item.nome}</h2>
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
        {itemNoChao.largadoPorNome && (
          <p className="small muted">Largado por {itemNoChao.largadoPorNome}.</p>
        )}

        <CartaoItemCompartilhado item={itemNoChao.item} />

        {mestre && personagens.length > 0 && (
          <Select
            aria-label="Pegar para qual personagem"
            value={escolhido}
            onChange={(e) => {
              setEscolhido(e.target.value);
            }}
          >
            {personagens.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </Select>
        )}

        {!mestre && !meuPersonagemId && (
          <p className="small muted">Escolha um personagem neste caso para pegar este item.</p>
        )}

        {erro && (
          <p className="small err" role="alert">
            {erro}
          </p>
        )}

        <div className="row" style={{ gap: 'var(--s2)' }}>
          {podePegar && (
            <Button
              size="sm"
              variant="primary"
              loading={indo}
              icon={<Icon name="hand" size="sm" />}
              onClick={() => void pegar()}
            >
              Pegar
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={aoFechar}>
            Fechar
          </Button>
        </div>
      </div>
    </div>
  );
}
