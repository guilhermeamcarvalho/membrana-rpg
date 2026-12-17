// Conjurar (Cap. 6): NEX por círculo, forma ampliada, kit de componentes e PD.
import { describe, expect, it } from 'vitest';
import { esquemaFichaOp2 } from '../../schemas/ficha-op2.ts';
import { fichaDoDavi } from './exemplos.ts';
import { RITUAIS_OP2 } from './paranormal.ts';
import {
  formaAmpliada,
  kitDoRitual,
  limiteDeRituais,
  nexMinimoDoRitual,
  nomeDoElementoDoRitual,
  prepararConjuracao,
  ritualPorId,
} from './rituais.ts';

const ritual = (id: string) => {
  const r = ritualPorId(id);
  if (!r) throw new Error(`sem ritual ${id}`);
  return r;
};

const KIT = { id: 'kit', nome: 'Kit de componentes ritualísticos', descricao: '', espacos: 1 };

describe('rituais', () => {
  it('NEX mínimo: o do círculo, o do uso "(NEX 5)" e o do Medo', () => {
    expect(nexMinimoDoRitual(ritual('compreensao-paranormal'))).toBe(1);
    expect(nexMinimoDoRitual(ritual('localizacao'))).toBe(2);
    expect(nexMinimoDoRitual(ritual('controle-mental'))).toBe(6);
    expect(nexMinimoDoRitual(ritual('cineraria'))).toBe(5);
  });

  it('todo ritual tem forma ampliada legível; sem NEX no texto, vale o do ritual', () => {
    for (const r of RITUAIS_OP2) expect(() => formaAmpliada(r), r.id).not.toThrow();
    expect(() => formaAmpliada({ ...ritual('luz'), ampliado: 'Sem custo extra.' })).toThrow(
      'Forma ampliada ilegível em luz.',
    );
    expect(formaAmpliada(ritual('compreensao-paranormal'))).toEqual({ pd: 1, nex: 3 });
    expect(formaAmpliada(ritual('luz'))).toEqual({ pd: 1, nex: 1 });
  });

  it('o limite é a face do dado de Mente', () => {
    expect(limiteDeRituais(fichaDoDavi())).toBe(6);
  });

  it('custo: o do círculo, +1 sem o kit, + o da forma ampliada', () => {
    const ficha = { ...fichaDoDavi(), nex: 3, rituais: ['compreensao-paranormal'] };
    expect(prepararConjuracao(ficha, 'compreensao-paranormal')).toMatchObject({
      custo: 2,
      semKit: true,
      ampliado: false,
    });
    const comKit = { ...ficha, itens: [KIT] };
    expect(prepararConjuracao(comKit, 'compreensao-paranormal').custo).toBe(1);
    expect(prepararConjuracao(comKit, 'compreensao-paranormal', { ampliado: true })).toMatchObject({
      custo: 2,
      ampliado: true,
    });
  });

  it('recusa: não conhece, NEX baixo, ampliada sem NEX, sem PD', () => {
    const ficha = { ...fichaDoDavi(), nex: 1, rituais: ['compreensao-paranormal', 'localizacao'] };
    expect(() => prepararConjuracao(ficha, 'luz')).toThrow('Davi Rocha não conhece esse ritual.');
    expect(() => prepararConjuracao(ficha, 'localizacao')).toThrow('Localização exige NEX 2.');
    expect(() => prepararConjuracao(ficha, 'compreensao-paranormal', { ampliado: true })).toThrow(
      'A forma ampliada exige NEX 3.',
    );
    expect(() => prepararConjuracao({ ...ficha, pd: 1 }, 'compreensao-paranormal')).toThrow(
      'Sem PD suficiente: Compreensão paranormal custa 2 PD (sem o kit de Conhecimento).',
    );
    expect(() =>
      prepararConjuracao({ ...ficha, pd: 0, itens: [KIT] }, 'compreensao-paranormal'),
    ).toThrow(/^Sem PD suficiente: Compreensão paranormal custa 1 PD\.$/);
  });

  it('o kit é do elemento: o de outro não vale; o de qualquer ritual aceita qualquer kit', () => {
    const sangue = { ...KIT, nome: 'Kit de componentes (Sangue)', componentes: 'sangue' as const };
    const comSangue = { itens: [sangue] };
    expect(kitDoRitual(comSangue, ritual('descarnar'))).toEqual({
      semKit: false,
      kitSemElemento: false,
    });
    expect(kitDoRitual(comSangue, ritual('luz'))).toEqual({ semKit: true, kitSemElemento: false });
    expect(kitDoRitual(comSangue, ritual('amaldicoar-arma')).semKit).toBe(false);
    expect(kitDoRitual({ itens: [] }, ritual('amaldicoar-arma')).semKit).toBe(true);
    // O kit antigo, sem elemento, vale para todos, avisando.
    expect(kitDoRitual({ itens: [KIT] }, ritual('luz'))).toEqual({
      semKit: false,
      kitSemElemento: true,
    });
    // O do elemento ganha do antigo.
    expect(kitDoRitual({ itens: [KIT, sangue] }, ritual('descarnar')).kitSemElemento).toBe(false);
    expect(nomeDoElementoDoRitual(ritual('luz'))).toBe('Energia');
    expect(nomeDoElementoDoRitual(ritual('amaldicoar-arma'))).toBe('qualquer elemento');
  });

  it('Medo: sem componentes, nunca paga o +1, e pede a Disciplina depois', () => {
    const ficha = { ...fichaDoDavi(), nex: 5, pd: 10, rituais: ['cineraria'] };
    expect(kitDoRitual(ficha, ritual('cineraria'))).toEqual({
      semKit: false,
      kitSemElemento: false,
    });
    expect(prepararConjuracao(ficha, 'cineraria')).toMatchObject({
      custo: 1,
      semKit: false,
      medo: true,
    });
  });

  it('Sobrecarga (esgotamento 10, Perturbado): o ritual custa +1 PD', () => {
    const ficha = {
      ...fichaDoDavi(),
      nex: 1,
      pd: 3,
      pdMax: 10,
      esgotamento: 10,
      itens: [KIT],
      rituais: ['compreensao-paranormal'],
    };
    expect(prepararConjuracao(ficha, 'compreensao-paranormal')).toMatchObject({
      custo: 2,
      sobrecarga: true,
    });
    expect(() => prepararConjuracao({ ...ficha, pd: 1 }, 'compreensao-paranormal')).toThrow(
      'Sem PD suficiente: Compreensão paranormal custa 2 PD (com a Sobrecarga).',
    );
    // Acima da metade, o esgotamento não vale mais.
    expect(prepararConjuracao({ ...ficha, pd: 5 }, 'compreensao-paranormal').sobrecarga).toBe(
      false,
    );
  });

  it('a ficha guarda só rituais do livro, sem repetir; ficha antiga vem sem nenhum', () => {
    const base = fichaDoDavi();
    expect(esquemaFichaOp2.safeParse({ ...base, rituais: ['luz'] }).success).toBe(true);
    expect(esquemaFichaOp2.safeParse({ ...base, rituais: ['bola-de-fogo'] }).success).toBe(false);
    expect(esquemaFichaOp2.safeParse({ ...base, rituais: ['luz', 'luz'] }).success).toBe(false);
    const antiga: Partial<typeof base> = { ...base };
    delete antiga.rituais;
    expect(esquemaFichaOp2.parse(antiga).rituais).toEqual([]);
  });
});
