import { describe, expect, it } from 'vitest';
import { descobertasPorPericia, desafioOculto, periciaOculta, periciasDoPoi } from './pois.ts';

describe('periciasDoPoi', () => {
  it('junta as perícias do mestre com as das informações, sem repetir', () => {
    expect(
      periciasDoPoi(
        [{ periciaId: 'ocultismo' }],
        [{ periciaId: 'percepcao' }, { periciaId: 'pesquisa' }, { periciaId: 'percepcao' }],
      ),
    ).toEqual([{ periciaId: 'ocultismo' }, { periciaId: 'percepcao' }, { periciaId: 'pesquisa' }]);
  });

  it('mantém a perícia sem informação', () => {
    expect(periciasDoPoi([{ periciaId: 'crime' }], [])).toEqual([{ periciaId: 'crime' }]);
  });

  it('guarda a marca de oculta que o mestre pôs', () => {
    expect(
      periciasDoPoi([{ periciaId: 'ocultismo', oculta: true }], [{ periciaId: 'percepcao' }]),
    ).toEqual([{ periciaId: 'ocultismo', oculta: true }, { periciaId: 'percepcao' }]);
  });
});

describe('testes ocultos do ponto', () => {
  it('diz se a perícia está oculta', () => {
    const pericias = [{ periciaId: 'ocultismo', oculta: true }, { periciaId: 'percepcao' }];
    expect(periciaOculta(pericias, 'ocultismo')).toBe(true);
    expect(periciaOculta(pericias, 'percepcao')).toBe(false);
    expect(periciaOculta(pericias, 'crime')).toBe(false);
  });

  it('diz se o desafio está oculto', () => {
    expect(desafioOculto(undefined)).toBe(false);
    expect(desafioOculto(null)).toBe(false);
    expect(desafioOculto({ tipo: 'escalar', descricao: 'Muro', oculto: true })).toBe(true);
    expect(desafioOculto({ tipo: 'escalar', descricao: 'Muro' })).toBe(false);
  });
});

describe('descobertasPorPericia', () => {
  it('conta cada perícia em separado', () => {
    expect(
      descobertasPorPericia([
        { periciaId: 'percepcao', descoberta: true },
        { periciaId: 'percepcao' },
        { periciaId: 'pesquisa', descoberta: true },
      ]),
    ).toEqual([
      { periciaId: 'percepcao', descobertas: 1, total: 2 },
      { periciaId: 'pesquisa', descobertas: 1, total: 1 },
    ]);
  });
});
