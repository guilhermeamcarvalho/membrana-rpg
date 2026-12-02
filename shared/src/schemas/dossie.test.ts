import { describe, expect, it } from 'vitest';
import {
  aplicarNoQuadro,
  esquemaEdicaoDeObjetivo,
  esquemaOperacaoDoQuadro,
  ligadasA,
  quadroVazio,
  RecusaNoQuadro,
  type OperacaoDoQuadro,
  type QuadroDePistas,
} from './dossie.ts';

const NOTAS = new Set(['pst_a', 'pst_b', 'pst_c']);
let contador = 0;
const aplicar = (q: QuadroDePistas, op: OperacaoDoQuadro, autor = 'usr_1') =>
  aplicarNoQuadro(
    q,
    op,
    autor,
    (id) => NOTAS.has(id) || q.anotacoes.some((a) => a.id === id),
    () => `anot_${String(++contador)}`,
  );

describe('quadro de pistas', () => {
  it('move a nota e guarda a posição de 0 a 1', () => {
    const q = aplicar(quadroVazio(), { tipo: 'mover', id: 'pst_a', x: 0.2, y: 0.75 });
    expect(q.posicoes.pst_a).toEqual({ x: 0.2, y: 0.75 });
  });

  it('ligar duas vezes desfaz o barbante, e a ordem não importa', () => {
    const ligado = aplicar(quadroVazio(), { tipo: 'ligar', de: 'pst_b', para: 'pst_a' });
    expect(ligado.ligacoes).toEqual([['pst_a', 'pst_b']]);
    expect(ligadasA(ligado, 'pst_a')).toEqual(['pst_b']);
    const desfeito = aplicar(ligado, { tipo: 'ligar', de: 'pst_a', para: 'pst_b' });
    expect(desfeito.ligacoes).toEqual([]);
  });

  it('recusa ligar uma nota a ela mesma ou a uma que não está no quadro', () => {
    expect(() => aplicar(quadroVazio(), { tipo: 'ligar', de: 'pst_a', para: 'pst_a' })).toThrow(
      RecusaNoQuadro,
    );
    expect(() => aplicar(quadroVazio(), { tipo: 'ligar', de: 'pst_a', para: 'pst_x' })).toThrow(
      'não está mais no quadro',
    );
    expect(() => aplicar(quadroVazio(), { tipo: 'mover', id: 'pst_x', x: 0, y: 0 })).toThrow(
      RecusaNoQuadro,
    );
  });

  it('limpa todos os barbantes de uma vez', () => {
    let q = aplicar(quadroVazio(), { tipo: 'ligar', de: 'pst_a', para: 'pst_b' });
    q = aplicar(q, { tipo: 'ligar', de: 'pst_b', para: 'pst_c' });
    expect(aplicar(q, { tipo: 'limparLigacoes' }).ligacoes).toEqual([]);
  });

  it('anotação: o autor escreve, edita e apaga (com os barbantes dela); outro não', () => {
    let q = aplicar(quadroVazio(), {
      tipo: 'anotar',
      texto: 'Quem troca as fitas?',
      x: 0.5,
      y: 0.5,
    });
    const [anotacao] = q.anotacoes;
    if (!anotacao) throw new Error('sem anotação');
    expect(anotacao).toMatchObject({ autorId: 'usr_1', texto: 'Quem troca as fitas?' });
    expect(q.posicoes[anotacao.id]).toEqual({ x: 0.5, y: 0.5 });

    q = aplicar(q, { tipo: 'ligar', de: anotacao.id, para: 'pst_a' });
    q = aplicar(q, { tipo: 'editarAnotacao', id: anotacao.id, texto: 'Anselmo?' });
    expect(q.anotacoes[0]?.texto).toBe('Anselmo?');

    expect(() => aplicar(q, { tipo: 'apagarAnotacao', id: anotacao.id }, 'usr_2')).toThrow(
      'Só quem escreveu',
    );

    q = aplicar(q, { tipo: 'apagarAnotacao', id: anotacao.id });
    expect(q.anotacoes).toEqual([]);
    expect(q.ligacoes).toEqual([]);
    expect(q.posicoes[anotacao.id]).toBeUndefined();
    expect(() => aplicar(q, { tipo: 'apagarAnotacao', id: anotacao.id })).toThrow('não existe');
  });

  it('valida a operação: posição fora do quadro e anotação vazia são recusadas', () => {
    expect(
      esquemaOperacaoDoQuadro.safeParse({ tipo: 'mover', id: 'pst_a', x: 1.2, y: 0 }).success,
    ).toBe(false);
    expect(
      esquemaOperacaoDoQuadro.safeParse({ tipo: 'anotar', texto: '   ', x: 0, y: 0 }).success,
    ).toBe(false);
    expect(esquemaOperacaoDoQuadro.safeParse({ tipo: 'apagarTudo' }).success).toBe(false);
  });
});

describe('objetivos', () => {
  it('a edição precisa mudar alguma coisa', () => {
    expect(esquemaEdicaoDeObjetivo.safeParse({}).success).toBe(false);
    expect(esquemaEdicaoDeObjetivo.safeParse({ feito: true }).success).toBe(true);
  });
});
