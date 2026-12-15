import { describe, expect, it } from 'vitest';
import type { TokenNaMesa } from '@membrana/shared';
import { PALETAS_DE_TOKEN, coresDosTokens, raioDoToken } from './Tokens.tsx';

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

  it('coresDosTokens não repete cor entre tokens e é igual para todo mundo', () => {
    const tokens = [
      token({ id: 'tok_a', personagemId: 'chr_a' }),
      token({ id: 'tok_b', personagemId: 'chr_b' }),
      token({ id: 'tok_c', personagemId: 'chr_c' }),
      ...['Cultista', 'Cultista', 'Vulto', 'Cão', 'Padre', 'Lobo', 'Médica'].map((nome, i) =>
        token({ id: `tok_npc_${String(i)}`, nome, personagemId: null }),
      ),
    ];
    const cores = coresDosTokens(tokens);
    expect(cores.size).toBe(tokens.length);
    const chaves = [...cores.values()].map((c) => `${c.fundo}/${c.anel}`);
    expect(new Set(chaves).size).toBe(tokens.length);
    // Enquanto houver cor livre, cada token usa uma cor pura (fundo e aro da mesma paleta).
    for (const c of cores.values()) expect(c.fundo).toBe(c.anel);
    expect(new Set([...cores.values()].map((c) => c.fundo)).size).toBe(tokens.length);
    // Determinístico: a mesma mesa dá as mesmas cores.
    expect(coresDosTokens(tokens)).toEqual(cores);
  });

  it('coresDosTokens mantém a cor dos personagens quando o mestre põe ou tira NPCs', () => {
    const personagens = [
      token({ id: 'tok_a', personagemId: 'chr_a' }),
      token({ id: 'tok_b', personagemId: 'chr_b' }),
    ];
    const npcs = ['x', 'y', 'z'].map((id) => token({ id: `tok_${id}`, personagemId: null }));
    const so = coresDosTokens(personagens);
    const com = coresDosTokens([...npcs, ...personagens]);
    expect(com.get('tok_a')).toEqual(so.get('tok_a'));
    expect(com.get('tok_b')).toEqual(so.get('tok_b'));
  });

  it('coresDosTokens combina fundo e aro quando há mais tokens que cores, sem repetir', () => {
    const muitos = Array.from({ length: PALETAS_DE_TOKEN.length * 3 }, (_, i) =>
      token({ id: `tok_${String(i)}`, personagemId: null }),
    );
    const cores = coresDosTokens(muitos);
    const chaves = [...cores.values()].map((c) => `${c.fundo}/${c.anel}`);
    expect(new Set(chaves).size).toBe(muitos.length);
  });
});
