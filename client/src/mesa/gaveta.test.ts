import { describe, expect, it } from 'vitest';
import type { BlocoDoEscudo, EstadoDoCombate, TokenNaMesa } from '@membrana/shared';
import { gavetaDoToken, mesmaGaveta, type QuemAbre } from './gaveta.ts';

const token = (campos: Partial<TokenNaMesa> = {}): TokenNaMesa => ({
  id: 'tok_1',
  nome: 'Davi',
  imagem: null,
  x: 0,
  y: 0,
  tamanho: 1,
  oculto: false,
  personagemId: 'chr_davi',
  donoId: 'usr_marta',
  ...campos,
});

const zumbi: BlocoDoEscudo = { id: 'amc_z', titulo: 'Zumbi', texto: '' };
const jogadora: QuemAbre = {
  mestre: false,
  meuId: 'usr_marta',
  meuPersonagemId: 'chr_davi',
  ameacas: [],
  combate: null,
};
const mestre: QuemAbre = { ...jogadora, mestre: true, meuId: 'usr_m', ameacas: [zumbi] };

describe('o duplo clique no token (issue 246)', () => {
  it('o jogador abre só a própria ficha', () => {
    expect(gavetaDoToken(token(), jogadora)).toEqual({ tipo: 'ficha', personagemId: 'chr_davi' });
    const outro = token({ personagemId: 'chr_bia', donoId: 'usr_bia' });
    expect(gavetaDoToken(outro, jogadora)).toBeNull();
    // NPC: nada para o jogador, nem se o nome bater com uma ameaça.
    expect(
      gavetaDoToken(token({ personagemId: null, donoId: null, nome: 'Zumbi' }), jogadora),
    ).toBeNull();
  });

  it('o mestre abre a ficha de qualquer personagem', () => {
    const outro = token({ personagemId: 'chr_bia', donoId: 'usr_bia' });
    expect(gavetaDoToken(outro, mestre)).toEqual({ tipo: 'ficha', personagemId: 'chr_bia' });
  });

  it('num NPC, o mestre abre a ameaça do Escudo com o mesmo nome (sem caixa nem espaços)', () => {
    const npc = token({ personagemId: null, donoId: null, nome: ' zumbi ' });
    expect(gavetaDoToken(npc, mestre)).toEqual({ tipo: 'ameaca', ameacaId: 'amc_z' });
    expect(gavetaDoToken({ ...npc, nome: 'Cão' }, mestre)).toBeNull();
  });

  it('no combate, vale a ameaça que entrou na luta por aquele token', () => {
    const cao: BlocoDoEscudo = { id: 'amc_c', titulo: 'Cão', texto: '' };
    const npc = token({ id: 'tok_9', personagemId: null, donoId: null, nome: 'Zumbi' });
    const combate = {
      participantes: [{ id: 'p1', tokenId: 'tok_9', ameacaId: 'amc_c' }],
    } as unknown as EstadoDoCombate;
    expect(gavetaDoToken(npc, { ...mestre, ameacas: [zumbi, cao], combate })).toEqual({
      tipo: 'ameaca',
      ameacaId: 'amc_c',
    });
  });

  it('mesmaGaveta compara o conteúdo', () => {
    expect(mesmaGaveta({ tipo: 'escudo' }, { tipo: 'escudo' })).toBe(true);
    expect(
      mesmaGaveta({ tipo: 'ficha', personagemId: 'a' }, { tipo: 'ficha', personagemId: 'b' }),
    ).toBe(false);
    expect(mesmaGaveta(null, { tipo: 'escudo' })).toBe(false);
  });
});
