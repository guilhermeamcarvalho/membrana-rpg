import { describe, expect, it } from 'vitest';
import { periciaDoCompartilhar, PERICIA_DO_RECAPITULAR } from './acoes-da-cena.ts';
import { fichaDoDavi } from './exemplos.ts';

describe('Recapitular e Compartilhar (livro v1.1, p. 25)', () => {
  it('Recapitular é com Intuição', () => {
    expect(PERICIA_DO_RECAPITULAR).toBe('intuicao');
  });

  it('Compartilhar usa a melhor do aliado entre Pesquisa e Intuição; no empate, Pesquisa', () => {
    const davi = fichaDoDavi();
    // Mente d6 + Pesquisa d6 contra Emoção d6 + Intuição d6.
    expect(periciaDoCompartilhar(davi)).toBe('pesquisa');
    expect(
      periciaDoCompartilhar({ ...davi, pericias: { ...davi.pericias, intuicao: 'd10' } }),
    ).toBe('intuicao');
    expect(periciaDoCompartilhar({ ...davi, atributos: { ...davi.atributos, mente: 'd4' } })).toBe(
      'intuicao',
    );
  });

  it('conta os passos da cena no dado da perícia', () => {
    const davi = fichaDoDavi();
    const comPasso = {
      ...davi,
      modificadores: [{ alvo: 'intuicao', passos: 1, origem: 'Cena', duracao: 'cena' } as const],
    };
    expect(periciaDoCompartilhar(comPasso)).toBe('intuicao');
  });
});
