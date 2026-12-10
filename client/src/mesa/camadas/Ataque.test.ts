import { describe, expect, it } from 'vitest';
import type { UltimoAtaque } from '@membrana/shared';
import { numeroDoAtaque, pontasDaSeta } from './Ataque.tsx';

const ULTIMO: UltimoAtaque = {
  ataqueId: 'atq_1',
  atacanteId: 'p_clara',
  atacanteNome: 'Clara',
  alvoId: 'p_bia',
  alvoNome: 'Bia',
  arma: 'Canivete',
  periciaDoAtaque: 'luta',
  reacao: 'esquivar',
  ataque: { total: 6, ra: 4, rb: 2, veredito: 'pendente' },
  defesa: { total: 9, ra: 5, rb: 4, veredito: 'sucesso' },
  acertou: false,
  sofreId: null,
  sofreNome: null,
  dt: null,
  calculo: null,
  dano: 0,
  estado: 'sem-dano',
};

describe('o ataque no mapa', () => {
  it('a seta vai de borda a borda dos tokens; colados, não há seta', () => {
    expect(pontasDaSeta({ x: 0, y: 0 }, { x: 100, y: 0 }, 25)).toEqual([25, 0, 75, 0]);
    expect(pontasDaSeta({ x: 0, y: 0 }, { x: 40, y: 0 }, 25)).toBeNull();
  });

  it('o número: o dano sobre quem sofre, "errou" sobre o alvo, nada no acerto sem dano', () => {
    expect(numeroDoAtaque(ULTIMO)).toEqual({ participanteId: 'p_bia', texto: 'errou' });
    expect(
      numeroDoAtaque({ ...ULTIMO, acertou: true, sofreId: 'p_bia', dano: 5, estado: 'esperando' }),
    ).toEqual({ participanteId: 'p_bia', texto: '−5' });
    expect(numeroDoAtaque({ ...ULTIMO, reacao: 'revidar', sofreId: 'p_clara', dano: 3 })).toEqual({
      participanteId: 'p_clara',
      texto: '−3',
    });
    expect(numeroDoAtaque({ ...ULTIMO, acertou: true })).toBeNull();
  });
});
