import { describe, expect, it } from 'vitest';
import { linhasDaGrade } from './Mapa.tsx';

describe('linhasDaGrade', () => {
  it('gera linhas do início até o fim pelo tamanho da célula', () => {
    expect(linhasDaGrade(0, 50, 200)).toEqual([0, 50, 100, 150, 200]);
  });

  it('aplica deslocamento normal e maior que o passo', () => {
    expect(linhasDaGrade(12, 50, 150)).toEqual([12, 62, 112]);
    expect(linhasDaGrade(70, 50, 150)).toEqual([20, 70, 120]);
  });

  it('retorna lista vazia quando o passo não é positivo', () => {
    expect(linhasDaGrade(0, 0, 100)).toEqual([]);
    expect(linhasDaGrade(0, -10, 100)).toEqual([]);
  });
});
