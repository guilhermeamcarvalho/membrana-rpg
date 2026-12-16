import { describe, expect, it } from 'vitest';
import { textoDasRolagens, textoDoCalculo, textoDoDesfecho } from './textosDoAtaque.ts';

const rol = (total: number, veredito: 'sucesso' | 'critico' = 'sucesso') => ({
  total,
  ra: 6,
  rb: 3,
  veredito,
});

describe('textos do ataque', () => {
  it('rolagens contra a reação ou a DT', () => {
    expect(
      textoDasRolagens({ ataque: rol(14), defesa: rol(9), dt: null, reacao: 'esquivar' }),
    ).toBe('Ataque 14 contra esquiva 9');
    expect(textoDasRolagens({ ataque: rol(8), defesa: rol(9), dt: null, reacao: 'revidar' })).toBe(
      'Ataque 8 contra revide 9',
    );
    expect(
      textoDasRolagens({ ataque: rol(12, 'critico'), defesa: null, dt: 7, reacao: 'nenhuma' }),
    ).toBe('Ataque 12 (crítico) contra DT 7');
    expect(textoDasRolagens({ ataque: rol(5), defesa: null, dt: null, reacao: 'nenhuma' })).toBe(
      'Ataque 5',
    );
  });

  it('as condições que pesaram, de cada lado (issue 237)', () => {
    expect(
      textoDasRolagens({
        ataque: { ...rol(9), penalidades: ['Cego: −2 passos.'] },
        defesa: { ...rol(6), penalidades: ['Caído: −1 passo.'] },
        dt: null,
        reacao: 'esquivar',
      }),
    ).toBe('Ataque 9 (Cego: −2 passos.) contra esquiva 6 (Caído: −1 passo.)');
  });

  it('desfecho: errou, sem dano, revide e esperando o mestre', () => {
    const base = { atacanteId: 'a', sofreId: 'z', sofreNome: 'Zumbi', aplicado: false };
    expect(textoDoDesfecho({ ...base, acertou: false, sofreNome: null, dano: 0 })).toBe(
      'Errou: ninguém sofre dano.',
    );
    expect(textoDoDesfecho({ ...base, acertou: true, dano: 0 })).toBe('Acertou, sem dano.');
    expect(textoDoDesfecho({ ...base, acertou: true, dano: 8 })).toBe(
      'Zumbi sofre 8 de dano · esperando o mestre.',
    );
    expect(
      textoDoDesfecho({
        ...base,
        acertou: false,
        sofreId: 'a',
        sofreNome: 'Davi',
        dano: 3,
        aplicado: true,
      }),
    ).toBe('Davi (revide) sofre 3 de dano · aplicado.');
  });

  it('cálculo na ordem oficial, com a proteção escondida quando é segredo', () => {
    const c = {
      base: 5,
      baseDe: 'RA' as const,
      bonusArma: 3,
      bonusDano: 2,
      metade: true,
      protecao: 1,
      fracoAoElemento: true,
      total: 8,
    };
    expect(textoDoCalculo(c)).toBe(
      '(RA 5 + arma 3 + bônus 2) → metade → − proteção 1 → ×2 (fraqueza) = 8',
    );
    expect(
      textoDoCalculo({ ...c, bonusDano: 0, metade: false, protecao: null, fracoAoElemento: false }),
    ).toBe('(RA 5 + arma 3) → − proteção = 8');
    expect(
      textoDoCalculo({
        ...c,
        bonusDano: 0,
        metade: false,
        fracoAoElemento: false,
        doGolpe: [
          { origem: 'Arma Precisa', valor: 4 },
          { origem: 'Mira de elite', valor: 1 },
        ],
        total: 12,
      }),
    ).toBe('(RA 5 + arma 3 + Arma Precisa 4 + Mira de elite 1) → − proteção 1 = 12');
  });
});
