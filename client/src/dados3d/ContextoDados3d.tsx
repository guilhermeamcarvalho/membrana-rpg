// Contexto de palco para lançar dados 3D em sobreposição transparente sobre a Mesa.
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BandejaDados3d } from './BandejaDados3d.tsx';
import type { PedidoDado3d } from './tipos.ts';

export interface PedidoRolagemPalco {
  chave: string | number;
  dados: readonly PedidoDado3d[];
  rotulo?: string;
  secreta?: boolean;
  aoAssentar?: () => void;
  aoTerminar?: () => void;
}

export interface ValorContextoDados3d {
  rolarNoPalco: (pedido: PedidoRolagemPalco) => void;
  cancelarNoPalco: (chave: string | number) => void;
}

const ContextoDados3d = createContext<ValorContextoDados3d | null>(null);

export function ProvedorDados3d({ children }: { children: ReactNode }) {
  const [ativa, setAtiva] = useState<PedidoRolagemPalco | null>(null);

  const rolarNoPalco = useCallback((pedido: PedidoRolagemPalco) => {
    setAtiva(pedido);
  }, []);

  const cancelarNoPalco = useCallback((chave: string | number) => {
    setAtiva((atual) => (atual && atual.chave === chave ? null : atual));
  }, []);

  const valor = useMemo(() => ({ rolarNoPalco, cancelarNoPalco }), [rolarNoPalco, cancelarNoPalco]);

  return (
    <ContextoDados3d.Provider value={valor}>
      {children}
      {ativa &&
        createPortal(
          <BandejaDados3d
            key={String(ativa.chave)}
            chave={ativa.chave}
            dados={ativa.dados}
            modo="sobreposicao"
            {...(ativa.rotulo !== undefined && { rotulo: ativa.rotulo })}
            {...(ativa.secreta !== undefined && { secreta: ativa.secreta })}
            {...(ativa.aoAssentar !== undefined && { aoAssentar: ativa.aoAssentar })}
            aoTerminar={() => {
              ativa.aoTerminar?.();
              setAtiva((atual) => (atual?.chave === ativa.chave ? null : atual));
            }}
          />,
          document.body,
        )}
    </ContextoDados3d.Provider>
  );
}

export function useDados3d(): ValorContextoDados3d | null {
  return useContext(ContextoDados3d);
}
