import { afterEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
  ARRUMACAO_PADRAO,
  igualAoPadrao,
  mover,
  moverPasso,
  normalizar,
  posicaoDe,
  useArrumacaoDoEscudo,
} from './arrumacao.ts';

afterEach(() => {
  window.localStorage.clear();
});

const TRES = ARRUMACAO_PADRAO[3];

describe('arrumação dos cards do Escudo', () => {
  it('sem nada salvo (ou salvo errado), vale a arrumação padrão', () => {
    expect(normalizar(undefined, 3)).toEqual(TRES);
    expect(normalizar('lixo', 2)).toEqual(ARRUMACAO_PADRAO[2]);
    // Salva para outra largura: o número de colunas não bate.
    expect(normalizar([['escudo-grupo']], 3)).toEqual(TRES);
  });

  it('tira cards desconhecidos e repetidos e põe os que faltam no lugar padrão', () => {
    const salva = [['escudo-regras', 'escudo-velho', 'escudo-regras'], ['escudo-grupo', 7], 'nada'];
    expect(normalizar(salva, 3)).toEqual([
      ['escudo-regras', 'escudo-salas', 'escudo-segredos'],
      ['escudo-grupo', 'escudo-pistas', 'escudo-pois'],
      ['escudo-ameacas', 'escudo-itens'],
    ]);
  });

  it('move para outra coluna e dentro da mesma, contando com o card no lugar antigo', () => {
    // Grupo para a 2ª coluna, antes de Pois.
    expect(mover(TRES, 'escudo-grupo', 1, 1)).toEqual([
      ['escudo-salas', 'escudo-segredos'],
      ['escudo-pistas', 'escudo-grupo', 'escudo-pois'],
      ['escudo-ameacas', 'escudo-itens', 'escudo-regras'],
    ]);
    // Grupo para o fim da própria coluna (o índice 3 é "depois do último").
    expect(mover(TRES, 'escudo-grupo', 0, 3)[0]).toEqual([
      'escudo-salas',
      'escudo-segredos',
      'escudo-grupo',
    ]);
    // Coluna que não existe, ou card que não existe: nada muda.
    expect(mover(TRES, 'escudo-grupo', 5, 0)).toBe(TRES);
    expect(mover(TRES, 'escudo-nada', 0, 0)).toBe(TRES);
  });

  it('pelas setas: sobe, desce e passa para a coluna ao lado na mesma altura', () => {
    expect(posicaoDe(moverPasso(TRES, 'escudo-salas', 'cima'), 'escudo-salas')).toEqual({
      trilha: 0,
      indice: 0,
    });
    expect(posicaoDe(moverPasso(TRES, 'escudo-salas', 'baixo'), 'escudo-salas')).toEqual({
      trilha: 0,
      indice: 2,
    });
    expect(posicaoDe(moverPasso(TRES, 'escudo-segredos', 'direita'), 'escudo-segredos')).toEqual({
      trilha: 1,
      indice: 2,
    });
    expect(posicaoDe(moverPasso(TRES, 'escudo-itens', 'esquerda'), 'escudo-itens')).toEqual({
      trilha: 1,
      indice: 1,
    });
    // Nos limites, fica onde está.
    expect(moverPasso(TRES, 'escudo-grupo', 'cima')).toBe(TRES);
    expect(moverPasso(TRES, 'escudo-segredos', 'baixo')).toBe(TRES);
    expect(moverPasso(TRES, 'escudo-grupo', 'esquerda')).toBe(TRES);
    expect(moverPasso(TRES, 'escudo-regras', 'direita')).toBe(TRES);
    expect(moverPasso(TRES, 'escudo-nada', 'cima')).toBe(TRES);
  });

  it('guarda no aparelho, por caso e por largura, e restaura', () => {
    const { result, rerender } = renderHook(
      ({ colunas }) => useArrumacaoDoEscudo('cmp_1', colunas),
      {
        initialProps: { colunas: 3 as 1 | 2 | 3 },
      },
    );
    expect(result.current.personalizada).toBe(false);
    act(() => {
      result.current.definir(mover(TRES, 'escudo-regras', 0, 0));
    });
    expect(result.current.trilhas[0]?.[0]).toBe('escudo-regras');
    expect(result.current.personalizada).toBe(true);
    expect(window.localStorage.getItem('membrana:escudo-arrumacao:cmp_1')).toContain(
      'escudo-regras',
    );

    // Outra largura tem a sua (padrão), e a de 3 colunas continua guardada.
    rerender({ colunas: 2 });
    expect(igualAoPadrao(result.current.trilhas, 2)).toBe(true);
    rerender({ colunas: 3 });
    expect(result.current.trilhas[0]?.[0]).toBe('escudo-regras');

    act(() => {
      result.current.restaurar();
    });
    expect(result.current.trilhas).toEqual(TRES);
    expect(window.localStorage.getItem('membrana:escudo-arrumacao:cmp_1')).toBe('{}');
  });

  it('sem armazenamento, a arrumação vale só na tela', () => {
    window.localStorage.setItem('membrana:escudo-arrumacao:cmp_2', '{quebrado');
    const { result } = renderHook(() => useArrumacaoDoEscudo('cmp_2', 1));
    expect(result.current.trilhas).toEqual(ARRUMACAO_PADRAO[1]);
  });
});
