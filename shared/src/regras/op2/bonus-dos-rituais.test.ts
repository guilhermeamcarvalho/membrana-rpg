import { describe, expect, it } from 'vitest';
import { DESARMADO, type ArmaOp2 } from './ataque.ts';
import {
  armaDoRevide,
  armaServeAoRitual,
  bonusDeDanoDosRituais,
  bonusDoRitual,
  passosDosRituais,
  penalidadesNoCombate,
  protecaoDosRituais,
  type AtivoComBonus,
} from './bonus-dos-rituais.ts';
import { efeitoDoRitual } from './efeitos-dos-rituais.ts';

const FACA = { nome: 'Faca', alcance: 'corpo' } as const;
const PISTOLA = { nome: 'Pistola', alcance: 'curto' } as const;

const ativo = (ritualId: string, campos: Partial<AtivoComBonus> = {}): AtivoComBonus => ({
  ritualId,
  ritualNome: ritualId,
  participanteId: 'p_ana',
  ...campos,
});

describe('os rituais de bônus (Cap. 6)', () => {
  it('cada um diz onde vai', () => {
    expect(bonusDoRitual('arma-atroz')).toMatchObject({ alvo: 'arma', arma: 'corpo' });
    expect(bonusDoRitual('amaldicoar-arma')).toMatchObject({ arma: 'qualquer', elemento: true });
    expect(bonusDoRitual('amaldicoar-tecnologia')).toMatchObject({
      arma: 'distancia',
      semArma: true,
    });
    expect(bonusDoRitual('odio-incontrolavel')).toMatchObject({ alvo: 'aliado' });
    expect(bonusDoRitual('desacelerar-impacto')).toMatchObject({ alvo: 'aliado' });
    expect(bonusDoRitual('armadura-de-sangue')).toMatchObject({ alvo: 'pessoal' });
    expect(efeitoDoRitual('armadura-de-sangue', true)).toMatchObject({ tipo: 'bonus' });
    expect(bonusDoRitual('eletrocussao')).toBeNull();
  });

  it('a arma que serve: corpo a corpo, qualquer uma ou de tiro; desarmado nunca', () => {
    expect(armaServeAoRitual({ arma: 'corpo' }, FACA)).toBe(true);
    expect(armaServeAoRitual({ arma: 'corpo' }, PISTOLA)).toBe(false);
    expect(armaServeAoRitual({ arma: 'distancia' }, PISTOLA)).toBe(true);
    expect(armaServeAoRitual({ arma: 'distancia' }, FACA)).toBe(false);
    expect(armaServeAoRitual({ arma: 'qualquer' }, FACA)).toBe(true);
    expect(armaServeAoRitual({ arma: 'qualquer' }, DESARMADO)).toBe(false);
  });
});

describe('o dano no golpe', () => {
  it('Arma atroz: +2 na arma dela, +d6 ampliada; o crítico faz sangrar', () => {
    const lista = [ativo('arma-atroz', { arma: 'Faca' })];
    expect(bonusDeDanoDosRituais(lista, 'p_ana', FACA)).toMatchObject({
      dados: [],
      fixos: [{ origem: 'arma-atroz', valor: 2 }],
      sangraNoCritico: true,
    });
    expect(bonusDeDanoDosRituais(lista, 'p_ana', { nome: 'Machado', alcance: 'corpo' })).toEqual({
      dados: [],
      fixos: [],
      elemento: null,
      sangraNoCritico: false,
      semCarga: false,
    });
    expect(bonusDeDanoDosRituais(lista, 'p_bia', FACA).fixos).toEqual([]);
    expect(
      bonusDeDanoDosRituais([ativo('arma-atroz', { arma: 'Faca', ampliado: true })], 'p_ana', FACA),
    ).toMatchObject({ dados: [{ tipo: 'd6', origem: 'arma-atroz' }], fixos: [] });
  });

  it('na arma de um aliado, vale para o aliado (o alvo), não para quem conjurou', () => {
    const lista = [ativo('arma-atroz', { alvoId: 'p_bia', arma: 'Faca' })];
    expect(bonusDeDanoDosRituais(lista, 'p_bia', FACA).fixos).toHaveLength(1);
    expect(bonusDeDanoDosRituais(lista, 'p_ana', FACA).fixos).toEqual([]);
  });

  it('Amaldiçoar arma: +d6 e o elemento; tecnologia: +1 e sem gastar carga', () => {
    expect(
      bonusDeDanoDosRituais(
        [ativo('amaldicoar-arma', { arma: 'Pistola', elemento: 'morte' })],
        'p_ana',
        PISTOLA,
      ),
    ).toMatchObject({ dados: [{ tipo: 'd6' }], elemento: 'morte' });
    // Em outra arma, nada; sem elemento escolhido, o dano não muda de elemento.
    expect(
      bonusDeDanoDosRituais([ativo('amaldicoar-arma', { arma: 'Faca' })], 'p_ana', PISTOLA).dados,
    ).toEqual([]);
    expect(
      bonusDeDanoDosRituais([ativo('amaldicoar-arma', { arma: 'Pistola' })], 'p_ana', PISTOLA),
    ).toMatchObject({ dados: [{ tipo: 'd6' }], elemento: null });
    expect(
      bonusDeDanoDosRituais(
        [ativo('amaldicoar-tecnologia', { arma: 'Pistola' })],
        'p_ana',
        PISTOLA,
      ),
    ).toMatchObject({ fixos: [{ valor: 1 }], semCarga: true });
    // No aparelho (sem arma), nada no golpe.
    expect(bonusDeDanoDosRituais([ativo('amaldicoar-tecnologia')], 'p_ana', PISTOLA).fixos).toEqual(
      [],
    );
  });

  it('Ódio incontrolável: +2 em todo golpe corpo a corpo, nada no tiro', () => {
    const lista = [ativo('odio-incontrolavel')];
    expect(bonusDeDanoDosRituais(lista, 'p_ana', DESARMADO).fixos).toEqual([
      { origem: 'odio-incontrolavel', valor: 2 },
    ]);
    expect(bonusDeDanoDosRituais(lista, 'p_ana', PISTOLA).fixos).toEqual([]);
  });

  it('o mesmo ritual duas vezes na mesma arma não se soma', () => {
    const lista = [ativo('arma-atroz', { arma: 'Faca' }), ativo('arma-atroz', { arma: 'Faca' })];
    expect(bonusDeDanoDosRituais(lista, 'p_ana', FACA).fixos).toHaveLength(1);
  });
});

describe('a proteção', () => {
  it('Armadura de sangue sempre; Desacelerar impacto só contra golpes e tiros', () => {
    const lista = [
      ativo('armadura-de-sangue'),
      ativo('desacelerar-impacto', { participanteId: 'p_bia', alvoId: 'p_ana' }),
    ];
    expect(protecaoDosRituais(lista, 'p_ana', { golpe: true })).toBe(3);
    expect(protecaoDosRituais(lista, 'p_ana', { golpe: false })).toBe(1);
    expect(protecaoDosRituais(lista, 'p_bia', { golpe: true })).toBe(0);
    expect(
      protecaoDosRituais(
        [ativo('armadura-de-sangue'), ativo('armadura-de-sangue', { ampliado: true })],
        'p_ana',
        { golpe: true },
      ),
    ).toBe(2);
  });
});

describe('os passos do Ódio incontrolável', () => {
  const odio = [ativo('odio-incontrolavel', { ritualNome: 'Ódio incontrolável' })];

  it('+1 passo em Luta e Atletismo; −1 passo no atributo dos testes de Mente', () => {
    expect(passosDosRituais(odio, 'p_ana', { periciaId: 'luta' })).toEqual([
      { condicaoId: 'odio-incontrolavel', nome: 'Ódio incontrolável', passos: 1, dado: 'pericia' },
    ]);
    expect(passosDosRituais(odio, 'p_ana', { periciaId: 'atletismo' })).toHaveLength(1);
    expect(passosDosRituais(odio, 'p_ana', { periciaId: 'vigor' })).toEqual([]);
    expect(passosDosRituais(odio, 'p_ana', { periciaId: 'pesquisa' })).toEqual([
      {
        condicaoId: 'odio-incontrolavel',
        nome: 'Ódio incontrolável',
        passos: -1,
        dado: 'atributo',
      },
    ]);
    // O mestre pode deixar de fora.
    expect(passosDosRituais(odio, 'p_ana', { periciaId: 'luta' }, ['odio-incontrolavel'])).toEqual(
      [],
    );
  });

  it('ampliado, também +1 passo em Vigor', () => {
    const ampliado = [ativo('odio-incontrolavel', { ampliado: true })];
    expect(passosDosRituais(ampliado, 'p_ana', { periciaId: 'vigor' })).toMatchObject([
      { passos: 1, dado: 'pericia' },
    ]);
  });

  it('no combate, junto com as condições; no modo manual, nada', () => {
    const p = { id: 'p_ana', condicoes: ['exposto'] };
    const combate = { ativo: true, rituaisAtivos: odio };
    expect(penalidadesNoCombate(combate, p, { periciaId: 'luta' }).map((x) => x.passos)).toEqual([
      -1, 1,
    ]);
    expect(
      penalidadesNoCombate({ ...combate, modoAutomacao: 'manual' }, p, { periciaId: 'luta' }),
    ).toEqual([]);
    expect(penalidadesNoCombate(null, p, { periciaId: 'luta' })).toEqual([]);
  });
});

describe('a arma do revide', () => {
  it('a primeira de corpo a corpo, ou desarmado', () => {
    const faca = { ...DESARMADO, nome: 'Faca', base: 'RA' } satisfies ArmaOp2;
    const pistola = { ...DESARMADO, nome: 'Pistola', alcance: 'curto' } satisfies ArmaOp2;
    expect(armaDoRevide({ armas: [DESARMADO, pistola, faca] }).nome).toBe('Faca');
    expect(armaDoRevide({ armas: [DESARMADO, pistola] })).toBe(DESARMADO);
    expect(armaDoRevide({})).toBe(DESARMADO);
  });
});
