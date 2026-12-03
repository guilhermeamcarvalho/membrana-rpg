import { describe, expect, it } from 'vitest';
import { descobertasPorPericia, periciasDoPoi } from './pois.ts';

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
