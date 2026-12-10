import { describe, expect, it } from 'vitest';
import type { PropNaMesa, TokenNaMesa } from '@membrana/shared';
import {
  cliqueNoPoligono,
  criarLimitador,
  dentroDoMapa,
  destinoDaSeta,
  formaDaSala,
  girar,
  mapaInteiro,
  meioDaSala,
  podeArrastar,
  poligonoDe,
  pontoLivre,
  ordemDeTras,
  proximaOrdem,
  retanguloEntre,
  rotacaoNormal,
  rotuloDoToken,
  tamanhoDoProp,
  tamanhoDoToken,
} from './interacao.ts';

const token = (campos: Partial<TokenNaMesa> = {}): TokenNaMesa => ({
  id: 'tok_1',
  nome: 'Davi Rocha',
  imagem: null,
  x: 100,
  y: 100,
  tamanho: 1,
  oculto: false,
  personagemId: 'chr_1',
  donoId: 'usr_bia',
  ...campos,
});

describe('interações do palco', () => {
  it('o arrasto manda no máximo 20 vezes por segundo', () => {
    const pode = criarLimitador();
    const enviados = Array.from({ length: 100 }, (_, i) => i * 10).filter((t) => pode(t));
    // 1 s de movimento, um evento a cada 10 ms: só 20 passam.
    expect(enviados).toHaveLength(20);
    expect(enviados.slice(0, 3)).toEqual([0, 50, 100]);
  });

  it('a posição não sai do mapa', () => {
    const mapa = { largura: 1000, altura: 800 };
    expect(dentroDoMapa({ x: -5, y: 900 }, mapa)).toEqual({ x: 0, y: 800 });
    expect(dentroDoMapa({ x: 10, y: 20 }, mapa)).toEqual({ x: 10, y: 20 });
  });

  it('as setas movem uma célula; outra tecla não move', () => {
    expect(destinoDaSeta('ArrowRight', { x: 100, y: 100 }, 50)).toEqual({ x: 150, y: 100 });
    expect(destinoDaSeta('ArrowUp', { x: 100, y: 100 }, 50)).toEqual({ x: 100, y: 50 });
    expect(destinoDaSeta('a', { x: 100, y: 100 }, 50)).toBeNull();
  });

  it('girar soma 45 graus e dá a volta; a rotação fica entre 0 e 359,9', () => {
    expect(girar(0)).toBe(45);
    expect(girar(315)).toBe(0);
    expect(rotacaoNormal(-90)).toBe(270);
    expect(rotacaoNormal(359.99)).toBe(0);
    expect(rotacaoNormal(721.26)).toBe(1.3);
  });

  it('redimensionar multiplica o tamanho, entre 0,1 e 20 células', () => {
    expect(tamanhoDoProp(2, 1.5)).toBe(3);
    expect(tamanhoDoProp(2, -0.5)).toBe(1);
    expect(tamanhoDoProp(10, 5)).toBe(20);
    expect(tamanhoDoProp(1, 0.01)).toBe(0.1);
  });

  it('trazer à frente fica acima de todos', () => {
    const prop = (ordem: number): PropNaMesa => ({
      id: `p${String(ordem)}`,
      imagem: 'pronto:caixote',
      x: 0,
      y: 0,
      tamanho: 1,
      rotacao: 0,
      travado: false,
      ordem,
    });
    expect(proximaOrdem([prop(0), prop(4), prop(2)])).toBe(5);
    expect(proximaOrdem([])).toBe(0);
    // "Enviar para trás" (issue 244): uma camada abaixo de todos, mesmo abaixo de zero.
    expect(ordemDeTras([prop(0), prop(4), prop(2)])).toBe(-1);
    expect(ordemDeTras([prop(3)])).toBe(2);
    expect(ordemDeTras([])).toBe(0);
  });

  it('o rótulo mostra de quem é o token', () => {
    const nomes = { usr_bia: 'Bia' };
    expect(rotuloDoToken(token(), nomes, 'usr_caio')).toBe('Davi Rocha · de Bia');
    expect(rotuloDoToken(token(), nomes, 'usr_bia')).toBe('Davi Rocha · seu');
    expect(rotuloDoToken(token({ donoId: null, nome: 'Vulto' }), nomes, 'usr_bia')).toBe('Vulto');
  });

  it('jogador arrasta só o próprio token; o mestre, qualquer um', () => {
    expect(podeArrastar(token(), 'usr_bia', false)).toBe(true);
    expect(podeArrastar(token(), 'usr_caio', false)).toBe(false);
    expect(podeArrastar(token({ donoId: null }), 'usr_caio', false)).toBe(false);
    expect(podeArrastar(token({ donoId: null }), 'usr_ana', true)).toBe(true);
  });
});

describe('pontoLivre', () => {
  const mapa = {
    largura: 1000,
    altura: 800,
    grade: { celula: 50, deslocamentoX: 0, deslocamentoY: 0 },
  };

  it('o ponto pedido, se livre; senão, a casa livre mais próxima', () => {
    expect(pontoLivre({ x: 500, y: 400 }, [], mapa)).toEqual({ x: 500, y: 400 });
    expect(pontoLivre({ x: 500, y: 400 }, [{ x: 500, y: 400 }], mapa)).toEqual({ x: 450, y: 350 });
    const ocupados = [
      { x: 500, y: 400 },
      { x: 450, y: 350 },
    ];
    expect(pontoLivre({ x: 500, y: 400 }, ocupados, mapa)).toEqual({ x: 500, y: 350 });
  });

  it('não sai do mapa', () => {
    const p = pontoLivre({ x: 0, y: 0 }, [{ x: 0, y: 0 }], mapa);
    expect(p.x).toBeGreaterThanOrEqual(0);
    expect(p.y).toBeGreaterThanOrEqual(0);
    expect(p).not.toEqual({ x: 0, y: 0 });
  });
});

describe('breu', () => {
  const mapa = { largura: 1000, altura: 800 };

  it('retângulo entre dois cantos quaisquer, sem sair do mapa; pequeno demais, nada', () => {
    expect(retanguloEntre({ x: 300, y: 200 }, { x: 100, y: 50 }, mapa)).toEqual({
      tipo: 'retangulo',
      x: 100,
      y: 50,
      largura: 200,
      altura: 150,
    });
    expect(retanguloEntre({ x: 900, y: 700 }, { x: 1200, y: 900 }, mapa)).toMatchObject({
      largura: 100,
      altura: 100,
    });
    expect(retanguloEntre({ x: 10, y: 10 }, { x: 12, y: 300 }, mapa)).toBeNull();
  });

  it('cobrir tudo é o mapa inteiro', () => {
    expect(mapaInteiro(mapa)).toEqual({
      tipo: 'retangulo',
      x: 0,
      y: 0,
      largura: 1000,
      altura: 800,
    });
  });

  it('polígono: fecha no primeiro ponto, ignora o clique repetido, acrescenta o resto', () => {
    const tres = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
    ];
    expect(cliqueNoPoligono(tres, { x: 3, y: 4 }, 10)).toBe('fechar');
    expect(cliqueNoPoligono(tres.slice(0, 2), { x: 3, y: 4 }, 10)).toBe('acrescentar');
    expect(cliqueNoPoligono(tres, { x: 101, y: 99 }, 10)).toBe('ignorar');
    expect(cliqueNoPoligono(tres, { x: 0, y: 100 }, 10)).toBe('acrescentar');
    expect(poligonoDe(tres.slice(0, 2))).toBeNull();
    expect(poligonoDe(tres)).toEqual({ tipo: 'poligono', pontos: tres });
  });

  it('a sala vira polígono; o meio dela é a média dos cantos', () => {
    const area = [
      { x: 0, y: 0 },
      { x: 200, y: 0 },
      { x: 200, y: 100 },
      { x: 0, y: 100 },
    ];
    expect(formaDaSala({ area })).toEqual({ tipo: 'poligono', pontos: area });
    expect(formaDaSala({ area: [] })).toBeNull();
    expect(meioDaSala({ area })).toEqual({ x: 100, y: 50 });
    expect(meioDaSala({ area: [] })).toBeNull();
  });

  it('tamanhoDoToken multiplica pela escala, arredonda em 2 casas e limita entre 0,25 e 10', () => {
    expect(tamanhoDoToken(1, 1.5)).toBe(1.5);
    expect(tamanhoDoToken(2, 1.234)).toBe(2.47);
    expect(tamanhoDoToken(1, 0.1)).toBe(0.25);
    expect(tamanhoDoToken(4, 3)).toBe(10);
  });
});
