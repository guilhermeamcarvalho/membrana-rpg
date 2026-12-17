// O que cada ritual faz na mesa (Cap. 6): resistência, cura e transfusão, e o teste do ritual.
import { describe, expect, it } from 'vitest';
import {
  DT_A_MAIS_NO_CRITICO,
  dtDoRitual,
  efeitoDoRitual,
  RITUAIS_COM_EFEITO,
} from './efeitos-dos-rituais.ts';
import { fichaDoDavi } from './exemplos.ts';
import { RITUAIS_OP2 } from './paranormal.ts';
import { dadosDoTeste } from './teste.ts';
import { pedidoDoRitual, prepararTeste, registrarTesteDoRitual } from './teste-da-ficha.ts';
import { penalidadesDasCondicoes } from './condicoes-no-combate.ts';

describe('efeitos dos rituais', () => {
  it('só rituais que existem no livro', () => {
    const ids = new Set(RITUAIS_OP2.map((r) => r.id));
    for (const id of RITUAIS_COM_EFEITO) expect(ids.has(id)).toBe(true);
  });

  it('Eletrocussão: Vigor reduz à metade os 2d6 de Energia; ampliada, vira área', () => {
    expect(efeitoDoRitual('eletrocussao', false)).toMatchObject({
      tipo: 'resistencia',
      pericia: 'vigor',
      sucesso: 'metade',
      alvos: 1,
      dano: '2d6',
      elemento: 'energia',
      condicao: 'exposto',
    });
    expect(efeitoDoRitual('eletrocussao', true)).toMatchObject({ alvos: null, dano: '2d6' });
  });

  it('a forma ampliada muda só o que o livro diz', () => {
    expect(efeitoDoRitual('descarnar', true)).toMatchObject({ dano: '4d6', condicao: 'sangrando' });
    expect(efeitoDoRitual('chamas-do-caos', true)).toMatchObject({
      dano: '3d6',
      condicao: 'em-chamas',
    });
    expect(efeitoDoRitual('ancora-temporal', false)).not.toHaveProperty('condicao');
    expect(efeitoDoRitual('ancora-temporal', true)).toMatchObject({ condicao: 'lento' });
    expect(efeitoDoRitual('decadencia', false)).toHaveProperty('aviso');
    expect(efeitoDoRitual('decadencia', true)).not.toHaveProperty('aviso');
  });

  it('cura, transfusão e Luz (só ampliada)', () => {
    expect(efeitoDoRitual('cicatrizacao', false)).toEqual({ tipo: 'cura', cura: '2d6' });
    expect(efeitoDoRitual('cicatrizacao', true)).toEqual({ tipo: 'cura', cura: '3d6' });
    expect(efeitoDoRitual('transfusao-vital', true)).toEqual({ tipo: 'transfusao', maximo: 15 });
    expect(efeitoDoRitual('luz', false)).toBeNull();
    expect(efeitoDoRitual('luz', true)).toMatchObject({ condicao: 'cego', alvos: null });
  });

  it('o ritual que o mestre narra não tem efeito na mesa', () => {
    expect(efeitoDoRitual('compreensao-paranormal', false)).toBeNull();
  });

  it('a DT é o total, +3 no sucesso crítico', () => {
    expect(dtDoRitual(9, false)).toBe(9);
    expect(dtDoRitual(9, true)).toBe(9 + DT_A_MAIS_NO_CRITICO);
  });
});

describe('o teste do ritual', () => {
  it('é Emoção + Ocultismo, sem DT, e a falha crítica não rola a tabela do d8', () => {
    const ficha = fichaDoDavi();
    const { teste } = prepararTeste(ficha, pedidoDoRitual(ficha, {}));
    expect(teste.atributo).toBe(ficha.atributos.emocao);
    expect(teste.pericia).toBe(ficha.pericias.ocultismo);
    expect(teste.dt).toBeNull();
    const uns = dadosDoTeste(teste).map(() => 1);
    const r = registrarTesteDoRitual(ficha, pedidoDoRitual(ficha, {}), uns);
    expect(r.resultado.veredito).toBe('falhaCritica');
    expect(r.efeitos).toContain('Falha crítica: o ritual sai errado, e o mestre escolhe como.');
    expect(r.falhaCritica).toBeNull();
  });

  it('sem falha crítica, não há efeito do ritual errado', () => {
    const ficha = fichaDoDavi();
    const { teste } = prepararTeste(ficha, pedidoDoRitual(ficha, {}));
    const r = registrarTesteDoRitual(
      ficha,
      pedidoDoRitual(ficha, {}),
      dadosDoTeste(teste).map(() => 2),
    );
    expect(r.efeitos).not.toContain('Falha crítica: o ritual sai errado, e o mestre escolhe como.');
  });

  it('Abalado tira o passo do teste do ritual: é de Emoção', () => {
    expect(
      penalidadesDasCondicoes(['abalado'], { periciaId: 'ocultismo', atributo: 'emocao' }),
    ).not.toEqual([]);
    expect(penalidadesDasCondicoes(['abalado'], { periciaId: 'ocultismo' })).toEqual([]);
  });
});
