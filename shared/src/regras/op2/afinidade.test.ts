// Afinidade (Cap. 6): o ciclo, a fraqueza, a hesitação e o custo dos rituais.
import { describe, expect, it } from 'vitest';
import { esquemaFichaDeAmeaca } from '../../schemas/escudo.ts';
import { esquemaFichaOp2 } from '../../schemas/ficha-op2.ts';
import {
  afinidadeNoRitual,
  elementoQueVence,
  fracoPelaAfinidade,
  hesitaPelaAfinidade,
} from './afinidade.ts';
import { armaDaAcao } from './ataque.ts';
import { fichaDoDavi } from './exemplos.ts';
import { prepararConjuracao } from './rituais.ts';
import { prepararTeste } from './teste-da-ficha.ts';

const KIT = {
  id: 'kit',
  nome: 'Kit de componentes (Conhecimento)',
  descricao: '',
  espacos: 1,
  componentes: 'conhecimento' as const,
};

describe('afinidade', () => {
  it('o ciclo: Sangue → Conhecimento → Energia → Morte → Sangue; o Medo fica fora', () => {
    expect(elementoQueVence('conhecimento')).toBe('sangue');
    expect(elementoQueVence('energia')).toBe('conhecimento');
    expect(elementoQueVence('morte')).toBe('energia');
    expect(elementoQueVence('sangue')).toBe('morte');
    expect(elementoQueVence('medo')).toBeNull();
  });

  it('dano dobrado só do elemento que vence o da afinidade', () => {
    expect(fracoPelaAfinidade('energia', 'conhecimento')).toBe(true);
    expect(fracoPelaAfinidade('energia', 'morte')).toBe(false);
    expect(fracoPelaAfinidade(null, 'conhecimento')).toBe(false);
    expect(fracoPelaAfinidade('energia', undefined)).toBe(false);
  });

  it('a criatura do mesmo elemento hesita só na 1ª rodada', () => {
    expect(hesitaPelaAfinidade('sangue', 'sangue', 1)).toBe(true);
    expect(hesitaPelaAfinidade('sangue', 'sangue', 2)).toBe(false);
    expect(hesitaPelaAfinidade('sangue', 'morte', 1)).toBe(false);
    expect(hesitaPelaAfinidade(null, null, 1)).toBe(false);
  });

  it('no ritual: o mesmo elemento, o que vence o seu, ou nada', () => {
    expect(afinidadeNoRitual('energia', 'energia')).toBe('mesma');
    expect(afinidadeNoRitual('energia', 'conhecimento')).toBe('vencida');
    expect(afinidadeNoRitual('energia', 'morte')).toBeNull();
    expect(afinidadeNoRitual('energia', 'qualquer')).toBeNull();
    expect(afinidadeNoRitual(undefined, 'energia')).toBeNull();
  });

  it('ritual do elemento: −1 PD (mínimo 1) e sem kit', () => {
    const ficha = {
      ...fichaDoDavi(),
      nex: 3,
      afinidade: 'conhecimento' as const,
      rituais: ['compreensao-paranormal', 'localizacao'],
    };
    expect(prepararConjuracao(ficha, 'localizacao')).toMatchObject({
      custo: 1,
      semKit: false,
      afinidade: 'mesma',
    });
    expect(prepararConjuracao(ficha, 'compreensao-paranormal').custo).toBe(1);
  });

  it('ritual do elemento que vence o seu: +1 PD, e mais 1 sem o kit', () => {
    const ficha = {
      ...fichaDoDavi(),
      nex: 3,
      afinidade: 'energia' as const,
      rituais: ['compreensao-paranormal'],
    };
    expect(prepararConjuracao(ficha, 'compreensao-paranormal')).toMatchObject({
      custo: 3,
      semKit: true,
      afinidade: 'vencida',
    });
    expect(prepararConjuracao({ ...ficha, itens: [KIT] }, 'compreensao-paranormal').custo).toBe(2);
  });

  it('+1 passo em Ocultismo; recusa sem afinidade e fora do Ocultismo', () => {
    const davi = { ...fichaDoDavi(), nex: 3, afinidade: 'sangue' as const };
    const sem = prepararTeste(davi, { periciaId: 'ocultismo' });
    const com = prepararTeste(davi, { periciaId: 'ocultismo', afinidade: true });
    expect(sem.teste.pericia).toBe('d4');
    expect(com.teste.pericia).toBe('d6');
    expect(com.efeitos).toContain('Afinidade: +1 passo em Ocultismo.');
    expect(() => prepararTeste(fichaDoDavi(), { periciaId: 'ocultismo', afinidade: true })).toThrow(
      'Davi Rocha não tem afinidade com um elemento.',
    );
    expect(() => prepararTeste(davi, { periciaId: 'luta', afinidade: true })).toThrow(
      'O passo da afinidade vale só em Ocultismo.',
    );
  });

  it('na ficha: nula por padrão e só com NEX 3', () => {
    const antiga: Partial<ReturnType<typeof fichaDoDavi>> = fichaDoDavi();
    delete antiga.afinidade;
    expect(esquemaFichaOp2.parse(antiga).afinidade).toBeNull();
    const cedo = esquemaFichaOp2.safeParse({ ...fichaDoDavi(), nex: 2, afinidade: 'sangue' });
    expect(cedo.error?.issues).toMatchObject([
      { path: ['afinidade'], message: 'A afinidade vem com NEX 3.' },
    ]);
    expect(
      esquemaFichaOp2.safeParse({ ...fichaDoDavi(), nex: 3, afinidade: 'sangue' }).success,
    ).toBe(true);
  });

  it('o elemento do dano: o da ação da arma e o da ameaça', () => {
    expect(
      armaDaAcao('Lâmina', {
        tipo: 'atacar',
        nome: 'Corte',
        pericia: 'luta',
        alcance: 'corpo-a-corpo',
        elemento: 'sangue',
      }).elemento,
    ).toBe('sangue');
    const ameaca = esquemaFichaDeAmeaca.parse({
      fisico: 'd6',
      mente: 'd4',
      emocao: 'd4',
      acrobacia: 'd4',
      luta: 'd6',
      pontaria: 'd4',
      pvMax: 10,
      elemento: 'morte',
    });
    expect(ameaca.elemento).toBe('morte');
  });
});
