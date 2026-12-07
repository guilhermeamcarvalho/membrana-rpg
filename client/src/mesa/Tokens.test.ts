import { describe, expect, it } from 'vitest';
import type { TokenNaMesa } from '@membrana/shared';
import { paletaDoToken, raioDoToken } from './Tokens.tsx';

const token = (campos: Partial<TokenNaMesa> = {}): TokenNaMesa => ({
  id: 'tok_1',
  nome: 'Davi',
  imagem: null,
  x: 100,
  y: 100,
  tamanho: 1,
  oculto: false,
  personagemId: 'chr_1',
  donoId: 'usr_1',
  ...campos,
});

describe('Tokens no mapa', () => {
  it('raioDoToken acompanha o tamanho em células e respeita o mínimo de 4 px', () => {
    expect(raioDoToken(token({ tamanho: 1 }), 50)).toBe(22);
    expect(raioDoToken(token({ tamanho: 1.5 }), 80)).toBe(57);
    expect(raioDoToken(token({ tamanho: 0.25 }), 10)).toBe(4);
  });

  it('paletaDoToken destaca o próprio token em rubi e mantém cores determinísticas', () => {
    expect(paletaDoToken(token(), true)).toBe('rubi');
    expect(paletaDoToken(token({ personagemId: 'chr_99' }), true)).toBe('rubi');

    const aliadoA = paletaDoToken(token({ personagemId: 'chr_alice' }), false);
    const aliadoB = paletaDoToken(token({ personagemId: 'chr_alice' }), false);
    expect(aliadoA).toBe(aliadoB);
    expect(['cobalto', 'esmeralda', 'ambar', 'rubi']).toContain(aliadoA);

    const npc1 = paletaDoToken(token({ id: 'tok_a', nome: 'Cultista', personagemId: null }), false);
    const npc2 = paletaDoToken(
      token({ id: 'tok_b', nome: ' cultista ', personagemId: null }),
      false,
    );
    expect(npc1).toBe(npc2);
    expect(['cobre', 'petroleo', 'ametista', 'bronze']).toContain(npc1);

    const variasNpcs = new Set(
      ['Cultista', 'Vulto', 'Delegado', 'Cão', 'Médica', 'Abominação', 'Lobo', 'Padre'].map(
        (nome, i) =>
          paletaDoToken(token({ id: `tok_${String(i)}`, nome, personagemId: null }), false),
      ),
    );
    expect(variasNpcs.size).toBeGreaterThan(1);
  });
});
