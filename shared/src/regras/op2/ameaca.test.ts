import { describe, expect, it } from 'vitest';
import type { FichaDeAmeaca } from '../../schemas/escudo.ts';
import { dadoDePericiaDaAmeaca, testeDeAmeaca } from './ameaca.ts';

const ZUMBI: FichaDeAmeaca = {
  fisico: 'd8',
  mente: 'd4',
  emocao: 'd4',
  acrobacia: 'd4',
  luta: 'd10',
  pontaria: 'd4',
  pvMax: 12,
  pdMax: 0,
};

describe('teste de ameaça', () => {
  it('usa o dado do atributo e o da perícia; perícia fora da ficha é d4', () => {
    expect(testeDeAmeaca(ZUMBI, 'luta', 7)).toEqual({
      atributo: 'd8',
      pericia: 'd10',
      extras: [],
      dt: 7,
      periciaId: 'luta',
    });
    expect(dadoDePericiaDaAmeaca(ZUMBI, 'percepcao')).toBe('d4');
    expect(dadoDePericiaDaAmeaca(ZUMBI, 'medicina')).toBe('d4');
    expect(dadoDePericiaDaAmeaca({ ...ZUMBI, percepcao: 'd6' }, 'percepcao')).toBe('d6');
  });
});
