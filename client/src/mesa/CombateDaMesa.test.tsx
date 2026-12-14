import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { fichaDoDavi, type EstadoDoCombate } from '@membrana/shared';
import { ModalDadosFisicos } from '../ui/index.ts';
import { penalidadesDoTesteNaMesa } from './CombateDaMesa.tsx';

afterEach(cleanup);

const COMBATE: EstadoDoCombate = {
  ativo: true,
  rodada: 1,
  turnoIndex: 0,
  participantes: [
    {
      id: 'p_davi',
      tipo: 'jogador',
      nome: 'Davi',
      tokenId: null,
      donoId: 'usr_bia',
      personagemId: 'chr_davi',
      iniciativa: 12,
      oculto: false,
      incapacitado: false,
      condicoes: ['exposto'],
    },
  ],
};

describe('penalidades do teste na mesa (issue 237)', () => {
  it('no combate, as condições do personagem pesam; fora dele, no manual ou de outro, não', () => {
    expect(penalidadesDoTesteNaMesa(COMBATE, 'chr_davi', 'vigor').map((p) => p.condicaoId)).toEqual(
      ['exposto'],
    );
    expect(penalidadesDoTesteNaMesa(null, 'chr_davi', 'vigor')).toEqual([]);
    expect(
      penalidadesDoTesteNaMesa({ ...COMBATE, modoAutomacao: 'manual' }, 'chr_davi', 'vigor'),
    ).toEqual([]);
    expect(penalidadesDoTesteNaMesa(COMBATE, 'chr_outro', 'vigor')).toEqual([]);
  });

  it('os dados físicos pedem o dado já descido e explicam por quê', () => {
    render(
      <ModalDadosFisicos
        ficha={fichaDoDavi()}
        pedido={{
          periciaId: 'vigor',
          dt: 7,
          penalidades: penalidadesDoTesteNaMesa(COMBATE, 'chr_davi', 'vigor'),
        }}
        aoEnviar={() => undefined}
        aoCancelar={() => undefined}
      />,
    );
    // Vigor d6 − 1 passo = d4.
    expect(screen.getByLabelText('Valor do d4 de Vigor')).toBeTruthy();
    expect(screen.getByText('Condições: Exposto: −1 passo.')).toBeTruthy();
  });
});
