import { describe, expect, it } from 'vitest';
import {
  CAMINHOS_DE_PERFIL_OP2,
  IDS_DOS_CAMINHOS_DE_PERFIL,
  caminhosDoPerfil,
  habilidadesDoCaminho,
} from './evolucao.ts';

describe('caminhos de perfil (Cap. 5)', () => {
  it('os ids que a ficha guarda são os 9 caminhos do livro, na ordem', () => {
    expect(CAMINHOS_DE_PERFIL_OP2.map((c) => c.id)).toEqual([...IDS_DOS_CAMINHOS_DE_PERFIL]);
  });

  it('cada perfil tem três caminhos', () => {
    expect(caminhosDoPerfil('executor').map((c) => c.nome)).toEqual([
      'Insistente',
      'Aniquilador',
      'Tropa de choque',
    ]);
    expect(caminhosDoPerfil('vigilante').map((c) => c.id)).toEqual([
      'sentinela',
      'atirador-de-elite',
      'infiltrador',
    ]);
  });

  it('o caminho dá a habilidade de cada nível 4, 7 e 10 já alcançado', () => {
    const nomes = (nivel: number) => habilidadesDoCaminho('sentinela', nivel).map((h) => h.nome);
    expect(nomes(3)).toEqual([]);
    expect(nomes(4)).toEqual(['Sexto sentido']);
    expect(nomes(9)).toEqual(['Sexto sentido', 'Contra-ataque']);
    expect(nomes(10)).toEqual(['Sexto sentido', 'Contra-ataque', 'Sempre um passo à frente']);
  });
});
