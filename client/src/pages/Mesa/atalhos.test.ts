import { describe, expect, it } from 'vitest';
import { atalhosDaMesa, colunasDoGuia } from './atalhos.ts';
import { FERRAMENTAS } from './ferramentas.ts';

const teclas = (mestre: boolean) =>
  atalhosDaMesa(mestre).flatMap((s) =>
    s.atalhos.flatMap((a) => a.combinacoes.map((c) => c.join('+'))),
  );
const titulos = (colunas: ReturnType<typeof colunasDoGuia>) =>
  colunas.map((coluna) => coluna.map((s) => s.titulo));

describe('guia de atalhos (issue 245)', () => {
  it('o jogador vê Navegação, Ferramentas e Geral, sem as teclas do mestre', () => {
    // O C do jogador é a própria ficha (issue 246); as outras teclas do mestre não aparecem.
    for (const f of FERRAMENTAS.filter((x) => x.soMestre && x.tecla !== 'c')) {
      expect(teclas(false)).not.toContain(f.tecla.toUpperCase());
    }
    expect(teclas(false)).not.toContain('E');
    const ferramentas = atalhosDaMesa(false).find((s) => s.titulo === 'Ferramentas');
    expect(ferramentas?.atalhos).toContainEqual({ descricao: 'Minha ficha', combinacoes: [['C']] });
    expect(teclas(false)).toEqual(expect.arrayContaining(['V', 'M', 'P', 'D', 'F', 'Ctrl+K', '?']));
    // Duas colunas: a do Mestre some.
    expect(titulos(colunasDoGuia(atalhosDaMesa(false)))).toEqual([
      ['Navegação'],
      ['Ferramentas', 'Geral'],
    ]);
  });

  it('o mestre vê as três colunas, com a tecla de cada ferramenta da barra', () => {
    expect(titulos(colunasDoGuia(atalhosDaMesa(true)))).toEqual([
      ['Navegação', 'Combate'],
      ['Ferramentas', 'Geral'],
      ['Mestre'],
    ]);
    for (const f of FERRAMENTAS) expect(teclas(true)).toContain(f.tecla.toUpperCase());
    expect(teclas(true)).toContain(']');
    const mestre = atalhosDaMesa(true).find((s) => s.titulo === 'Mestre');
    expect(mestre?.atalhos[0]).toEqual({
      descricao: 'Escudo, numa nova guia',
      combinacoes: [['E']],
    });
    // O mestre não tem ficha própria: o C dele é Pistas.
    expect(teclas(true).filter((t) => t === 'C')).toHaveLength(1);
  });

  it('os atalhos de interface ficam em Geral, e mover o mapa é uma linha só com as duas formas', () => {
    const secoes = atalhosDaMesa(true);
    const geral = secoes.find((s) => s.titulo === 'Geral');
    expect(geral?.atalhos.map((a) => a.combinacoes[0]?.join('+'))).toEqual([
      'Ctrl+Z',
      '/',
      'Ctrl+K',
      '?',
      'H',
      'Esc',
    ]);
    const navegacao = secoes.find((s) => s.titulo === 'Navegação');
    const mover = navegacao?.atalhos.filter((a) => a.descricao === 'Mover o mapa');
    expect(mover).toHaveLength(1);
    expect(mover?.[0]?.combinacoes).toEqual([
      ['Espaço', 'arrastar'],
      ['Botão direito', 'arrastar'],
    ]);
  });

  it('as descrições cabem numa linha (curtas) e não se repetem na mesma seção', () => {
    for (const s of atalhosDaMesa(true)) {
      const descricoes = s.atalhos.map((a) => a.descricao);
      expect(new Set(descricoes).size, s.titulo).toBe(descricoes.length);
      for (const d of descricoes) expect(d.length, d).toBeLessThanOrEqual(28);
    }
  });
});
