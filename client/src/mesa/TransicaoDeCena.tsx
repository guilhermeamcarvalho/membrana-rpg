// Cartão tipográfico breve exibido ao trocar de cena na mesa (issue 231).
// Fica por ~1,2 s sem capturar cliques e desliga sozinho quando "menos movimento" estiver ativo
// ou quando o jogador desativar a preferência "Transição entre cenas".
import { useEffect, useState } from 'react';
import type { MapaNaMesa } from '@membrana/shared';
import { transicaoDeCenaAtiva } from '../app/preferencias.ts';
import './transicao-de-cena.css';

const DURACAO_TRANSICAO_MS = 1200;

export interface TransicaoDeCenaProps {
  mapa: Pick<MapaNaMesa, 'id' | 'nome' | 'paiNome'> | null;
  /** Permite desligar nos testes ou pela preferência; omitido segue `transicaoDeCenaAtiva()`. */
  ativa?: boolean;
}

export function TransicaoDeCena({ mapa, ativa }: TransicaoDeCenaProps) {
  const habilitada = ativa ?? transicaoDeCenaAtiva();
  const [mapaAnteriorId, setMapaAnteriorId] = useState<string | null>(() => mapa?.id ?? null);
  const [exibicao, setExibicao] = useState<{
    chave: number;
    nome: string;
    paiNome: string | null;
  } | null>(null);

  const mapaIdAtual = mapa?.id ?? null;
  if (mapaIdAtual !== mapaAnteriorId) {
    setMapaAnteriorId(mapaIdAtual);
    if (mapa && mapaAnteriorId !== null && habilitada) {
      setExibicao((atual) => ({
        chave: (atual?.chave ?? 0) + 1,
        nome: mapa.nome,
        paiNome: mapa.paiNome ?? null,
      }));
    } else if (!mapa || !habilitada) {
      setExibicao(null);
    }
  }

  useEffect(() => {
    if (!exibicao) return;
    const timer = window.setTimeout(() => {
      setExibicao(null);
    }, DURACAO_TRANSICAO_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [exibicao]);

  if (!exibicao || !habilitada) return null;

  return (
    <div key={exibicao.chave} className="transicao-cena" role="status" aria-live="polite">
      <div className="transicao-cena-cartao">
        {exibicao.paiNome && (
          <span className="transicao-cena-pai">{exibicao.paiNome.toUpperCase()}</span>
        )}
        <h2 className="transicao-cena-nome">{exibicao.nome}</h2>
      </div>
    </div>
  );
}
