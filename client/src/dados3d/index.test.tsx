import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { LimiteDados3d } from './BandejaDados3d.tsx';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function Bomba({ explodir }: { explodir: boolean }) {
  if (explodir) throw new Error('falha WebGL simulada');
  return <span>ok</span>;
}

describe('LimiteDados3d (ErrorBoundary)', () => {
  it('captura falha de renderização sem quebrar a árvore e avisa via aoFalhar', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const aoFalhar = vi.fn();

    const { rerender } = render(
      <div>
        <span>interface intacta</span>
        <LimiteDados3d chave="r1" aoFalhar={aoFalhar}>
          <Bomba explodir />
        </LimiteDados3d>
      </div>,
    );

    expect(screen.getByText('interface intacta')).toBeDefined();
    expect(aoFalhar).toHaveBeenCalledTimes(1);

    // Ao trocar a chave, o boundary reseta automaticamente para a próxima rolagem.
    rerender(
      <div>
        <span>interface intacta</span>
        <LimiteDados3d chave="r2" aoFalhar={aoFalhar}>
          <Bomba explodir={false} />
        </LimiteDados3d>
      </div>,
    );
    expect(screen.getByText('ok')).toBeDefined();
  });
});
