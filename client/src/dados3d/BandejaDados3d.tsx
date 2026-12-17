// Entrada segura dos dados 3D: lazy-load (chunk separado) + ErrorBoundary que nunca derruba a página.
import { Component, lazy, Suspense, type ReactNode } from 'react';
import type { PropsBandejaDados3d } from './tipos.ts';

const CenaDados3dLazy = lazy(() => import('./CenaDados3d.tsx'));

interface EstadoLimite {
  falhou: boolean;
  chave: string | number;
}

export class LimiteDados3d extends Component<
  { chave: string | number; aoFalhar?: () => void; children: ReactNode },
  EstadoLimite
> {
  override state: EstadoLimite = { falhou: false, chave: this.props.chave };

  static getDerivedStateFromProps(
    props: { chave: string | number },
    state: EstadoLimite,
  ): EstadoLimite | null {
    if (props.chave !== state.chave) {
      return { falhou: false, chave: props.chave };
    }
    return null;
  }

  static getDerivedStateFromError(): Partial<EstadoLimite> {
    return { falhou: true };
  }

  override componentDidCatch() {
    this.props.aoFalhar?.();
  }

  override render() {
    if (this.state.falhou) return null;
    return this.props.children;
  }
}

export function BandejaDados3d(props: PropsBandejaDados3d) {
  return (
    <LimiteDados3d
      chave={props.chave}
      aoFalhar={() => {
        props.aoAssentar?.();
        props.aoTerminar?.();
      }}
    >
      <Suspense fallback={null}>
        <CenaDados3dLazy {...props} />
      </Suspense>
    </LimiteDados3d>
  );
}
