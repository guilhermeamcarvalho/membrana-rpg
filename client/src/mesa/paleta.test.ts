import { describe, expect, it } from 'vitest';
import { filtrarPaleta, normalizar, type ItemDaPaleta } from './paleta.ts';

const item = (titulo: string, secao = 'Na cena', palavras?: string): ItemDaPaleta => ({
  id: titulo,
  titulo,
  secao,
  ...(palavras && { palavras }),
  executar: () => {},
});

describe('busca da paleta (issue 245)', () => {
  const itens = [
    item('Breu', 'Ferramentas'),
    item('Névoa', 'Ferramentas'),
    item('Sala de espera'),
    item('Recepção', 'Na cena', 'sala'),
    item('Davi', 'Na cena', 'token personagem'),
  ];

  it('ignora acento e caixa', () => {
    expect(normalizar('  NÉVOA ')).toBe('nevoa');
    expect(filtrarPaleta(itens, 'nevoa').map((i) => i.titulo)).toEqual(['Névoa']);
  });

  it('cada palavra precisa aparecer; quem começa com a busca sobe', () => {
    expect(filtrarPaleta(itens, 'sala').map((i) => i.titulo)).toEqual([
      'Sala de espera',
      'Recepção',
    ]);
    expect(filtrarPaleta(itens, 'sala espera').map((i) => i.titulo)).toEqual(['Sala de espera']);
    expect(filtrarPaleta(itens, 'token davi').map((i) => i.titulo)).toEqual(['Davi']);
  });

  it('busca vazia devolve tudo, até o limite', () => {
    expect(filtrarPaleta(itens, '')).toHaveLength(5);
    expect(filtrarPaleta(itens, ' ', 2)).toHaveLength(2);
  });
});
