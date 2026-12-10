import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { fichaDoDavi, formaAmpliada, RITUAIS_OP2, type FichaOp2 } from '@membrana/shared';
import { ToastProvider } from '../ui/index.ts';
import { JanelaDeRituais } from './Rituais.tsx';

afterEach(cleanup);

const RITUAL = (() => {
  const r = RITUAIS_OP2.find((x) => x.circulo === 1 && x.elemento !== 'medo');
  if (!r) throw new Error('Sem ritual de 1º círculo nos dados.');
  return r;
})();

function abrir(ficha: FichaOp2) {
  const enviar = vi.fn().mockResolvedValue({ ok: true });
  const fechar = vi.fn();
  render(
    <ToastProvider>
      <JanelaDeRituais
        open
        onClose={fechar}
        ficha={ficha}
        personagemId="chr_davi"
        enviar={enviar}
      />
    </ToastProvider>,
  );
  return { enviar, fechar };
}

describe('conjurar pela HUD (issue 236)', () => {
  it('mostra o custo (+1 PD sem o kit) e conjura o ritual conhecido', async () => {
    const { enviar, fechar } = abrir({ ...fichaDoDavi(), nex: 1, pd: 10, rituais: [RITUAL.id] });
    const custo = RITUAL.custoPd + 1;
    expect(screen.getByText(new RegExp(`${String(custo)} PD`))).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: `Conjurar ${RITUAL.nome}` }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'ritual.cast',
        ritualId: RITUAL.id,
        personagemId: 'chr_davi',
      });
    });
    expect(fechar).toHaveBeenCalled();
  });

  it('sem PD, o botão trava e diz por quê', () => {
    abrir({ ...fichaDoDavi(), nex: 1, pd: 0, rituais: [RITUAL.id] });
    expect(screen.getByRole('button', { name: `Conjurar ${RITUAL.nome}` })).toHaveProperty(
      'disabled',
      true,
    );
    expect(screen.getByText(/Sem PD suficiente/)).toBeTruthy();
  });

  it('sem rituais na ficha, avisa', () => {
    abrir({ ...fichaDoDavi(), rituais: [] });
    expect(screen.getByText(/não conhece rituais/)).toBeTruthy();
  });
});

describe('forma ampliada', () => {
  it('com NEX para a forma ampliada, conjura ampliado; sem NEX, nem mostra', async () => {
    const forma = formaAmpliada(RITUAL);
    const { enviar } = abrir({ ...fichaDoDavi(), nex: forma.nex, pd: 20, rituais: [RITUAL.id] });
    fireEvent.click(screen.getByRole('button', { name: `Conjurar ${RITUAL.nome} ampliado` }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'ritual.cast',
        ritualId: RITUAL.id,
        personagemId: 'chr_davi',
        ampliado: true,
      });
    });
    cleanup();
    if (forma.nex > 1) {
      abrir({ ...fichaDoDavi(), nex: forma.nex - 1, pd: 20, rituais: [RITUAL.id] });
      expect(screen.queryByRole('button', { name: `Conjurar ${RITUAL.nome} ampliado` })).toBeNull();
    }
  });
});
