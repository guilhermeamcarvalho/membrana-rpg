import { describe, expect, it } from 'vitest';
import type { RegistroDeTeste } from '@membrana/shared';
import { dados3dDaRolagemLivre, dados3dDoTeste, decidirRolagemAlheia3d } from './adaptador.ts';

function testeDeExemplo(
  autorId: string,
  origem: 'virtual' | 'fisico' = 'virtual',
): RegistroDeTeste {
  return {
    id: 'tst_1',
    personagemId: 'chr_1',
    personagemNome: 'Davi',
    campanhaId: 'cmp_1',
    autor: { id: autorId, nome: 'Bia' },
    periciaId: 'luta',
    atributo: 'fisico',
    origem,
    resultado: {
      dados: [
        { tipo: 'd8', valor: 7, papel: 'atributo', descartado: false },
        { tipo: 'd6', valor: 2, papel: 'pericia', descartado: true },
      ],
      total: 7,
      dt: 5,
      ra: 7,
      rb: 0,
      veredito: 'sucesso',
      informado: origem === 'fisico',
    },
    falhaCritica: null,
    efeitos: [],
    em: '2026-12-17T10:00:00.000Z',
  };
}

describe('adaptador de dados 3D', () => {
  it('converte dados do teste preservando papel e descartado', () => {
    expect(dados3dDoTeste(testeDeExemplo('usr_2'))).toEqual([
      { tipo: 'd8', valor: 7, papel: 'atributo', descartado: false },
      { tipo: 'd6', valor: 2, papel: 'pericia', descartado: true },
    ]);
  });

  it('converte rolagens livres suportadas (d4..d20) e ignora d100', () => {
    expect(dados3dDaRolagemLivre('2d6+1', [3, 5])).toEqual([
      { tipo: 'd6', valor: 3, papel: 'atributo' },
      { tipo: 'd6', valor: 5, papel: 'atributo' },
    ]);
    expect(dados3dDaRolagemLivre('1d100', [42])).toEqual([]);
  });

  it('decide rolagens alheias respeitando preferências, modo físico, secreta e vendoComo', () => {
    const base = {
      ultimoTeste: null,
      ultimaRolagem: null,
      meuId: 'usr_1',
      ultimoSeqVisto: 10,
      verOutros: 'todos' as const,
      vendoComo: false,
      nomes: { usr_1: 'Clara', usr_2: 'Bia' },
    };

    // Teste público de outro jogador no modo 'todos': anima com nome + perícia.
    expect(
      decidirRolagemAlheia3d({
        ...base,
        ultimoTeste: { seq: 11, registro: testeDeExemplo('usr_2') },
      }),
    ).toEqual({
      seq: 11,
      chave: 'alheia-11',
      dados: [
        { tipo: 'd8', valor: 7, papel: 'atributo', descartado: false },
        { tipo: 'd6', valor: 2, papel: 'pericia', descartado: true },
      ],
      rotulo: 'Bia · Luta',
      secreta: false,
    });

    // Modo 'meus': não anima rolagens dos outros.
    expect(
      decidirRolagemAlheia3d({
        ...base,
        verOutros: 'meus',
        ultimoTeste: { seq: 11, registro: testeDeExemplo('usr_2') },
      }),
    ).toBeNull();

    // Própria rolagem ou teste físico: ignorados aqui.
    expect(
      decidirRolagemAlheia3d({
        ...base,
        ultimoTeste: { seq: 11, registro: testeDeExemplo('usr_1') },
      }),
    ).toBeNull();
    expect(
      decidirRolagemAlheia3d({
        ...base,
        ultimoTeste: { seq: 11, registro: testeDeExemplo('usr_2', 'fisico') },
      }),
    ).toBeNull();

    // Rolagem secreta de outro jogador que chegou ao mestre: mostra selo de secreta.
    const rolagemSecreta = {
      seq: 12,
      autorId: 'usr_2',
      expressao: '2d6',
      dados: [4, 6],
      total: 10,
      secreta: true,
    };
    expect(
      decidirRolagemAlheia3d({
        ...base,
        ultimaRolagem: rolagemSecreta,
      }),
    ).toEqual({
      seq: 12,
      chave: 'alheia-12',
      dados: [
        { tipo: 'd6', valor: 4, papel: 'atributo' },
        { tipo: 'd6', valor: 6, papel: 'atributo' },
      ],
      rotulo: 'Rolagem secreta · Bia',
      secreta: true,
    });

    // Com "Ver como jogador" ativo, o mestre não anima rolagens secretas alheias.
    expect(
      decidirRolagemAlheia3d({
        ...base,
        vendoComo: true,
        ultimaRolagem: rolagemSecreta,
      }),
    ).toBeNull();
  });
});
