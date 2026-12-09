import { describe, expect, it } from 'vitest';
import { linhasDaGrade, opacidadeDaGradeNoPalco } from './Mapa.tsx';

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

describe('opacidadeDaGradeNoPalco', () => {
  const grade = { celula: 50, deslocamentoX: 0, deslocamentoY: 0, opacidade: 40 };

  it('cena tática (ou de antes da issue 229, sem tipo) usa a opacidade da grade', () => {
    expect(opacidadeDaGradeNoPalco({ grade, tipo: 'tatico' })).toBe(40);
    expect(opacidadeDaGradeNoPalco({ grade })).toBe(40);
  });

  it('cena de exploração não desenha grade', () => {
    expect(opacidadeDaGradeNoPalco({ grade, tipo: 'exploracao' })).toBe(0);
  });
});
