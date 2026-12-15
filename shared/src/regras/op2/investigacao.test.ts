import { describe, expect, it } from 'vitest';
import { fichaDoDavi } from './exemplos.ts';
import { examinarGratis, faroRestante, ID_FARO, podeExaminar } from './investigacao.ts';

describe('Examinar e Faro (v1.2, Cap. 4)', () => {
  it('recusa perícia em d4, mesmo para Investigador com PD disponível', () => {
    const davi = fichaDoDavi();
    const inv = {
      ...davi,
      ocupacao: 'Investigador',
      pericias: { ...davi.pericias, pesquisa: 'd4' as const },
    };
    expect(podeExaminar(inv, 'pesquisa')).toEqual({
      pode: false,
      motivo: 'Examinar exige a perícia em d6 ou mais.',
      dado: 'd4',
    });
  });

  it('exige d6+ efetivo (considerando modificadores de cena) e cobra 1 PD fora de Investigador', () => {
    const davi = fichaDoDavi();
    expect(podeExaminar(davi, 'percepcao')).toEqual({
      pode: true,
      gratis: false,
      usaFaro: false,
      custoPd: 1,
      limiteDt: 6,
      dado: 'd6',
    });

    const comBonus = {
      ...davi,
      modificadores: [
        { alvo: 'percepcao' as const, passos: 1, origem: 'Ajuda', duracao: 'cena' as const },
      ],
    };
    expect(podeExaminar(comBonus, 'percepcao')).toEqual({
      pode: true,
      gratis: false,
      usaFaro: false,
      custoPd: 1,
      limiteDt: 8,
      dado: 'd8',
    });

    expect(podeExaminar({ ...davi, pd: 0 }, 'percepcao')).toEqual({
      pode: false,
      motivo: 'Examinar custa 1 PD, e o personagem está sem PD.',
      dado: 'd6',
    });
  });

  it('Investigador usa Faro 1×/cena sem gastar PD (2×/cena com Fonte segura)', () => {
    const davi = fichaDoDavi();
    const inv = { ...davi, ocupacao: 'Investigador', pd: 0 };
    expect(faroRestante(davi)).toBe(0);
    expect(faroRestante(inv)).toBe(1);
    expect(podeExaminar(inv, 'percepcao')).toEqual({
      pode: true,
      gratis: false,
      usaFaro: true,
      custoPd: 0,
      limiteDt: 6,
      dado: 'd6',
    });

    const depoisDeUm = { ...inv, usadasNaCena: [ID_FARO] };
    expect(faroRestante(depoisDeUm)).toBe(0);
    expect(podeExaminar(depoisDeUm, 'percepcao').pode).toBe(false);
    expect(podeExaminar({ ...depoisDeUm, pd: 2 }, 'percepcao')).toEqual({
      pode: true,
      gratis: false,
      usaFaro: false,
      custoPd: 1,
      limiteDt: 6,
      dado: 'd6',
    });

    const especializado = { ...depoisDeUm, especializado: true };
    expect(faroRestante(especializado)).toBe(1);
    expect(podeExaminar(especializado, 'percepcao')).toEqual({
      pode: true,
      gratis: false,
      usaFaro: true,
      custoPd: 0,
      limiteDt: 6,
      dado: 'd6',
    });

    const depoisDeDois = { ...especializado, usadasNaCena: [ID_FARO, ID_FARO] };
    expect(faroRestante(depoisDeDois)).toBe(0);
    expect(podeExaminar(depoisDeDois, 'percepcao').pode).toBe(false);
  });
});

describe('investigação generosa (Cap. 7, regra opcional)', () => {
  it('o primeiro examinar do ponto sai de graça, sem PD e sem gastar o Faro', () => {
    const inv = { ...fichaDoDavi(), ocupacao: 'Investigador', pd: 0 };
    expect(podeExaminar(inv, 'percepcao', { gratis: true })).toEqual({
      pode: true,
      gratis: true,
      usaFaro: false,
      custoPd: 0,
      limiteDt: 6,
      dado: 'd6',
    });
    // De graça ainda exige a perícia em d6+.
    expect(
      podeExaminar({ ...inv, pericias: { ...inv.pericias, percepcao: 'd4' } }, 'percepcao', {
        gratis: true,
      }).pode,
    ).toBe(false);
  });

  it('vale uma vez por ponto, contando os já examinados no caso', () => {
    expect(examinarGratis({}, 'poi_1')).toBe(true);
    expect(examinarGratis({ poisExaminados: ['poi_2'] }, 'poi_1')).toBe(true);
    expect(examinarGratis({ poisExaminados: ['poi_1'] }, 'poi_1')).toBe(false);
  });
});
