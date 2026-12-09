// Entrega de item do Escudo a uma ficha (issue 243): o que decide se cabe e como o item entra.
import { describe, expect, it } from 'vitest';
import type { ItemDaFicha, ItemDoMestre } from '@membrana/shared';
import { personagem } from '../teste/apoio.tsx';
import { MAX_ITENS } from '../pages/Ficha/Abas.tsx';
import { combina, doMestre, itemEntregue, motivoParaNaoEntregar, semAcento } from './entrega.ts';

const FACAO = doMestre({
  id: 'itm_1',
  nome: 'Facão',
  categoria: 'Armas',
  espacos: 1,
  descricao: 'Corta mato e gente.',
  dados: [{ rotulo: 'Dano', expressao: 'RA+2' }],
  acoes: [
    { tipo: 'atacar', nome: 'Golpe', pericia: 'luta', alcance: 'corpo-a-corpo', dano: 'RA+2' },
  ],
  cargas: { atual: 2, maxima: 2, recarga: 'cena' },
  criadoEm: '2026-12-01T10:00:00.000Z',
} satisfies ItemDoMestre);

const item = (id: string, espacos = 0): ItemDaFicha => ({ id, nome: id, descricao: '', espacos });

describe('motivoParaNaoEntregar', () => {
  it('cabe quando há espaço livre', () => {
    expect(motivoParaNaoEntregar({ ...personagem().ficha, itens: [] }, FACAO)).toBeNull();
  });

  it('não cabe quando os espaços passariam do limite', () => {
    const ficha = {
      ...personagem().ficha,
      atributos: { fisico: 'd4', mente: 'd6', emocao: 'd6' } as const,
      itens: [item('mochila', 9)],
    };
    expect(motivoParaNaoEntregar(ficha, FACAO)).toMatch(/^Sem espaço no inventário de .+ \(9\//);
  });

  it('não cabe quando a ficha já tem o máximo de itens', () => {
    const ficha = {
      ...personagem().ficha,
      itens: Array.from({ length: MAX_ITENS }, (_, i) => item(`i${String(i)}`)),
    };
    expect(motivoParaNaoEntregar(ficha, { ...FACAO, espacos: 0 })).toMatch(/atingiu o máximo/);
  });
});

describe('itemEntregue', () => {
  it('leva nome, espaços, dados, ações e cargas, com id que não colide', () => {
    const existentes = [item('item-1')];
    const novo = itemEntregue(FACAO, existentes, 1);
    expect(novo).toMatchObject({
      nome: 'Facão',
      espacos: 1,
      categoria: 'Armas',
      dados: FACAO.dados,
      acoes: FACAO.acoes,
      cargas: FACAO.cargas,
    });
    expect(existentes.map((i) => i.id)).not.toContain(novo.id);
  });
});

describe('combina', () => {
  it('acha sem acento nem maiúscula, por nome ou categoria', () => {
    expect(combina(FACAO, semAcento('FACAO'))).toBe(true);
    expect(combina(FACAO, semAcento('armas'))).toBe(true);
    expect(combina(FACAO, semAcento('lanterna'))).toBe(false);
  });
});
