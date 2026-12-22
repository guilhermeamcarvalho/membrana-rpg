import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapaNaMesa, PropNaMesa, TokenNaMesa } from '@membrana/shared';
import {
  alvoNoPonto,
  cliqueParado,
  comandoDoItem,
  criarToqueLongo,
  itensDoMenu,
} from './menuDoPalco.ts';

const npc = {
  id: 'tok_z',
  nome: 'Zumbi',
  oculto: false,
  personagemId: null,
  donoId: null,
} as unknown as TokenNaMesa;
const daBia = { ...npc, id: 'tok_b', nome: 'Davi', personagemId: 'chr_d', donoId: 'usr_bia' };
const prop = { id: 'prp_1', travado: false } as PropNaMesa;

const acoes = (...args: Parameters<typeof itensDoMenu>) => itensDoMenu(...args).map((i) => i.acao);

describe('itens do menu de contexto (issue 244)', () => {
  it('token, para o mestre: centralizar, ocultar, duplicar o NPC, investigar e apagar', () => {
    expect(acoes({ tipo: 'token', token: npc }, { mestre: true, podeAtacar: false })).toEqual([
      'centralizar',
      'ocultar',
      'duplicar-npc',
      'investigar-npc',
      'apagar-token',
    ]);
    // NPC que já é ponto de interesse: abre a investigação ou deixa de ser investigável.
    expect(
      acoes({ tipo: 'token', token: npc }, { mestre: true, podeAtacar: false, investigavel: true }),
    ).toEqual([
      'centralizar',
      'ocultar',
      'duplicar-npc',
      'editar-investigacao',
      'tirar-investigacao',
      'apagar-token',
    ]);
    // Token de personagem não se duplica; oculto mostra.
    expect(
      acoes(
        { tipo: 'token', token: { ...daBia, oculto: true } },
        { mestre: true, podeAtacar: false },
      ),
    ).toEqual(['centralizar', 'mostrar', 'apagar-token']);
  });

  it('token, para o jogador: só centralizar, e atacar quando a HUD pode', () => {
    expect(acoes({ tipo: 'token', token: npc }, { mestre: false, podeAtacar: false })).toEqual([
      'centralizar',
    ]);
    expect(acoes({ tipo: 'token', token: npc }, { mestre: false, podeAtacar: true })).toEqual([
      'centralizar',
      'atacar',
    ]);
  });

  it('prop: só o mestre; o jogador vê o menu do mapa', () => {
    expect(acoes({ tipo: 'prop', prop }, { mestre: true, podeAtacar: false })).toEqual([
      'travar',
      'girar',
      'frente',
      'tras',
      'duplicar-prop',
      'apagar-prop',
    ]);
    expect(
      acoes(
        { tipo: 'prop', prop: { ...prop, travado: true } },
        { mestre: true, podeAtacar: false },
      ),
    ).toContain('destravar');
    expect(acoes({ tipo: 'prop', prop }, { mestre: false, podeAtacar: false })).toEqual(['marcar']);
  });

  it('mapa vazio: marcar para todos; puxar a câmera e trazer o grupo só o mestre', () => {
    expect(acoes({ tipo: 'mapa' }, { mestre: false, podeAtacar: false })).toEqual(['marcar']);
    expect(acoes({ tipo: 'mapa' }, { mestre: true, podeAtacar: false })).toEqual([
      'marcar',
      'puxar-camera',
      'trazer-grupo',
    ]);
  });
});

describe('clique parado e toque longo', () => {
  it('menos de 5 px entre apertar e soltar é clique; mais é arrasto', () => {
    expect(cliqueParado({ x: 10, y: 10 }, { x: 13, y: 13 })).toBe(true);
    expect(cliqueParado({ x: 10, y: 10 }, { x: 16, y: 10 })).toBe(false);
  });

  describe('toque longo', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('segurar 500 ms parado dispara, com o ponto onde começou', () => {
      const aoDisparar = vi.fn();
      const toque = criarToqueLongo(aoDisparar);
      toque.comecar({ x: 40, y: 50 });
      toque.mover({ x: 42, y: 51 });
      vi.advanceTimersByTime(499);
      expect(aoDisparar).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(aoDisparar).toHaveBeenCalledWith({ x: 40, y: 50 });
      expect(toque.disparou()).toBe(true);
    });

    it('mexer o dedo ou soltar antes cancela', () => {
      const aoDisparar = vi.fn();
      const toque = criarToqueLongo(aoDisparar);
      toque.comecar({ x: 40, y: 50 });
      toque.mover({ x: 60, y: 50 });
      vi.advanceTimersByTime(600);
      toque.comecar({ x: 40, y: 50 });
      toque.cancelar();
      vi.advanceTimersByTime(600);
      expect(aoDisparar).not.toHaveBeenCalled();
      expect(toque.disparou()).toBe(false);
    });
  });
});

describe('o comando de cada item (issue 244)', () => {
  const mapa = { largura: 1000, altura: 800, grade: { celula: 50 } } as MapaNaMesa;
  const tokenNpc = { ...npc, imagem: 'z.png', x: 100, y: 100, tamanho: 1 } as TokenNaMesa;
  const p = {
    id: 'prp_1',
    imagem: 'mesa.png',
    x: 200,
    y: 200,
    tamanho: 2,
    rotacao: 315,
    travado: false,
    ordem: 4,
  } as PropNaMesa;
  const ctx = { mapa, tokens: [tokenNpc], props: [p, { ...p, id: 'prp_2', ordem: 1 }] };
  const ponto = { x: 30, y: 40 };

  it('token: ocultar, mostrar e duplicar o NPC na casa livre ao lado', () => {
    expect(comandoDoItem('ocultar', { tipo: 'token', token: tokenNpc }, ponto, ctx)).toEqual({
      type: 'token.update',
      tokenId: 'tok_z',
      oculto: true,
    });
    expect(comandoDoItem('duplicar-npc', { tipo: 'token', token: tokenNpc }, ponto, ctx)).toEqual({
      type: 'token.create',
      nome: 'Zumbi',
      imagem: 'z.png',
      x: 150,
      y: 100,
      tamanho: 1,
      oculto: false,
    });
  });

  it('token: tornar o NPC investigável cria o ponto preso a ele, com o nome dele', () => {
    expect(comandoDoItem('investigar-npc', { tipo: 'token', token: tokenNpc }, ponto, ctx)).toEqual(
      { type: 'poi.create', nome: 'Zumbi', x: 100, y: 100, tokenId: 'tok_z' },
    );
  });

  it('prop: travar, girar 45°, trazer para frente, enviar para trás e duplicar', () => {
    const alvo = { tipo: 'prop', prop: p } as const;
    expect(comandoDoItem('travar', alvo, ponto, ctx)).toEqual({
      type: 'prop.update',
      propId: 'prp_1',
      travado: true,
    });
    expect(comandoDoItem('girar', alvo, ponto, ctx)).toMatchObject({ rotacao: 0 });
    expect(comandoDoItem('frente', alvo, ponto, ctx)).toMatchObject({ ordem: 5 });
    expect(comandoDoItem('tras', alvo, ponto, ctx)).toMatchObject({ ordem: 0 });
    expect(comandoDoItem('duplicar-prop', alvo, ponto, ctx)).toEqual({
      type: 'prop.create',
      imagem: 'mesa.png',
      x: 250,
      y: 250,
      tamanho: 2,
      rotacao: 315,
    });
  });

  it('mapa: marcar e puxar a câmera no ponto do clique', () => {
    expect(comandoDoItem('marcar', { tipo: 'mapa' }, ponto, ctx)).toEqual({
      type: 'board.ping',
      x: 30,
      y: 40,
    });
    expect(comandoDoItem('puxar-camera', { tipo: 'mapa' }, ponto, ctx)).toEqual({
      type: 'board.ping',
      x: 30,
      y: 40,
      puxarCamera: true,
    });
  });

  it('o que a mesa faz sem comando direto devolve nulo', () => {
    for (const acao of [
      'centralizar',
      'atacar',
      'apagar-token',
      'trazer-grupo',
      'editar-investigacao',
      'tirar-investigacao',
    ] as const) {
      expect(comandoDoItem(acao, { tipo: 'token', token: tokenNpc }, ponto, ctx)).toBeNull();
    }
  });
});

describe('o que está sob o clique', () => {
  const tok = { id: 'tok_1', x: 100, y: 100, tamanho: 1 } as TokenNaMesa;
  const baixo = { id: 'prp_b', x: 110, y: 100, tamanho: 2, ordem: 1 } as PropNaMesa;
  const cima = { ...baixo, id: 'prp_c', ordem: 5 };
  const v = { tokens: [tok], props: [cima, baixo] };

  it('o token vem antes do prop; entre props, o de cima', () => {
    expect(alvoNoPonto({ x: 105, y: 100 }, v, 50)).toEqual({ tipo: 'token', token: tok });
    expect(alvoNoPonto({ x: 150, y: 100 }, v, 50)).toEqual({ tipo: 'prop', prop: cima });
    expect(alvoNoPonto({ x: 500, y: 500 }, v, 50)).toEqual({ tipo: 'mapa' });
  });
});
