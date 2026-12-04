import { describe, expect, it } from 'vitest';
import { rotuloDoPoi } from './MarcadorDePoi.tsx';

describe('etiqueta do marcador de ponto de interesse', () => {
  it('mostra número, nome e estado', () => {
    expect(rotuloDoPoi(2, 'Cofre da diretoria', false)).toBe(
      'Ponto 2 · Cofre da diretoria\nNão investigado',
    );
    expect(rotuloDoPoi(1, 'Gaveta', true)).toBe('Ponto 1 · Gaveta\nDescoberto');
  });
});
