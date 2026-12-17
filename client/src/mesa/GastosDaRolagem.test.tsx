import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { fichaDoDavi } from '@membrana/shared';
import { NADA_ARMADO } from '../pages/Ficha/extras.ts';
import { ChipsDeGastos } from './GastosDaRolagem.tsx';

afterEach(cleanup);

describe('chip da afinidade (Cap. 6)', () => {
  const davi = { ...fichaDoDavi(), nex: 3, afinidade: 'sangue' as const };

  it('arma +1 passo em Ocultismo; some onde o Ocultismo não entra', () => {
    const aoMudar = vi.fn();
    render(<ChipsDeGastos ficha={davi} armados={NADA_ARMADO} aoMudar={aoMudar} />);
    fireEvent.click(screen.getByRole('button', { name: 'Afinidade (Sangue) +1 passo' }));
    expect(aoMudar).toHaveBeenCalledWith({ ...NADA_ARMADO, afinidade: true });
    cleanup();
    render(
      <ChipsDeGastos ficha={davi} pericias={['luta']} armados={NADA_ARMADO} aoMudar={aoMudar} />,
    );
    expect(screen.queryByRole('button', { name: /Afinidade/ })).toBeNull();
  });
});

describe('chip da Mente sã (Cap. 5)', () => {
  const davi = {
    ...fichaDoDavi(),
    nex: 2,
    caminhoParanormal: 'intuitivo' as const,
    passosParanormais: 1,
  };

  it('arma +1 passo em Disciplina; some onde a Disciplina não entra', () => {
    const aoMudar = vi.fn();
    render(<ChipsDeGastos ficha={davi} armados={NADA_ARMADO} aoMudar={aoMudar} />);
    fireEvent.click(screen.getByRole('button', { name: 'Contra dano mental +1 passo' }));
    expect(aoMudar).toHaveBeenCalledWith({ ...NADA_ARMADO, menteSa: true });
    cleanup();
    render(
      <ChipsDeGastos ficha={davi} pericias={['luta']} armados={NADA_ARMADO} aoMudar={aoMudar} />,
    );
    expect(screen.queryByRole('button', { name: /Contra dano mental/ })).toBeNull();
  });
});
