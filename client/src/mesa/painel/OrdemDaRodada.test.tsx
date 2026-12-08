import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { EstadoDoCombate, ParticipanteDoCombate } from '@membrana/shared';
import { ToastProvider } from '../../ui/index.ts';
import { OrdemDaRodada } from './OrdemDaRodada.tsx';

afterEach(cleanup);

const BASE: ParticipanteDoCombate = {
  id: 'p_zumbi',
  tipo: 'npc',
  nome: 'Zumbi',
  tokenId: null,
  donoId: null,
  personagemId: null,
  iniciativa: 12,
  oculto: false,
  incapacitado: false,
  condicoes: [],
};

function montar(
  papel: 'mestre' | 'jogador',
  participantes: ParticipanteDoCombate[],
  extra: Partial<EstadoDoCombate> = {},
) {
  const enviar = vi.fn().mockResolvedValue({ ok: true });
  render(
    <ToastProvider>
      <OrdemDaRodada
        papel={papel}
        membros={[]}
        personagens={[]}
        online={[]}
        combate={{ ativo: true, rodada: 1, turnoIndex: 0, participantes, ...extra }}
        meuId="usr_bia"
        enviar={enviar}
      />
    </ToastProvider>,
  );
  return enviar;
}

describe('PV e PD na ordem de iniciativa (issue 234)', () => {
  it('o mestre vê as barras e aplica dano, cura e dano mental', () => {
    const enviar = montar('mestre', [{ ...BASE, pv: 7, pvMax: 12, pd: 4, pdMax: 4 }]);
    expect(screen.getByRole('meter', { name: 'PV' }).getAttribute('aria-valuetext')).toBe(
      '7 de 12 PV',
    );
    fireEvent.change(screen.getByLabelText('Quanto ajustar em Zumbi'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Dano em PV de Zumbi' }));
    expect(enviar).toHaveBeenCalledWith({
      type: 'combat.applyDamage',
      participanteId: 'p_zumbi',
      valor: 3,
      tipo: 'pv',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Curar PV de Zumbi' }));
    expect(enviar).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'combat.applyHeal', tipo: 'pv' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Dano em PD de Zumbi' }));
    expect(enviar).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'combat.applyDamage', tipo: 'pd' }),
    );

    // Valor inválido trava os atalhos.
    fireEvent.change(screen.getByLabelText('Quanto ajustar em Zumbi'), { target: { value: '0' } });
    expect(screen.getByRole('button', { name: 'Dano em PV de Zumbi' })).toHaveProperty(
      'disabled',
      true,
    );
  });

  it('o mestre desfaz o último ajuste', () => {
    const enviar = montar('mestre', [{ ...BASE, pv: 7, pvMax: 12 }], {
      ajustes: [
        {
          id: 'aju_1',
          participanteId: 'p_zumbi',
          campo: 'pv',
          aplicado: -5,
          antes: { pv: 12, pd: 0, incapacitado: false, condicoes: [] },
        },
      ],
    });
    fireEvent.click(screen.getByRole('button', { name: /Desfazer ajuste de Zumbi/ }));
    expect(enviar).toHaveBeenCalledWith({ type: 'combat.undoDamage', registroId: 'aju_1' });
  });

  it('o jogador vê só o estado da ameaça, sem números nem atalhos', () => {
    montar('jogador', [{ ...BASE, saude: 'machucado' }]);
    expect(screen.getByText('Machucado')).toBeTruthy();
    expect(screen.queryByRole('meter')).toBeNull();
    expect(screen.queryByRole('button', { name: /Dano em PV/ })).toBeNull();
  });
});
