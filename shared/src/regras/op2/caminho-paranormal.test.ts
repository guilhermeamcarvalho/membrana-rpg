// Caminhos paranormais (Cap. 5): os passos na ficha e o que eles mudam em conjurar e nos testes.
import { describe, expect, it } from 'vitest';
import { esquemaFichaOp2, type FichaOp2 } from '../../schemas/ficha-op2.ts';
import {
  bonusDoCaminhoNoRitual,
  caminhoParanormalDa,
  temPassoParanormal,
  danoDoInabalavel,
  ehLembrete,
  passosDoCaminhoParanormal,
  passosPeloNex,
  temInabalavel,
  temMenteSa,
} from './caminho-paranormal.ts';
import { fichaDoDavi } from './exemplos.ts';
import { prepararConjuracao } from './rituais.ts';
import { pedidoDoRitual, prepararTeste } from './teste-da-ficha.ts';

const davi = (mudar: Partial<FichaOp2> = {}): FichaOp2 => ({ ...fichaDoDavi(), ...mudar });

describe('o caminho paranormal na ficha', () => {
  it('cada passo pede o NEX: 1º com 2, 2º com 4, 3º com 6', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 10].map(passosPeloNex)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    expect(
      esquemaFichaOp2.safeParse(
        davi({ nex: 4, caminhoParanormal: 'graduado', passosParanormais: 2 }),
      ).success,
    ).toBe(true);
    const cedo = esquemaFichaOp2.safeParse(
      davi({ nex: 3, caminhoParanormal: 'graduado', passosParanormais: 2 }),
    );
    expect(cedo.error?.issues[0]?.message).toBe('O 2º passo do caminho paranormal exige NEX 4.');
  });

  it('caminho e passos andam juntos', () => {
    const semCaminho = esquemaFichaOp2.safeParse(davi({ nex: 2, passosParanormais: 1 }));
    expect(semCaminho.error?.issues[0]?.message).toBe('Escolha o caminho paranormal dos passos.');
    const semPasso = esquemaFichaOp2.safeParse(davi({ nex: 2, caminhoParanormal: 'conduite' }));
    expect(semPasso.error?.issues[0]?.message).toBe('O caminho paranormal começa no 1º passo.');
  });

  it('as fichas de antes ficam sem caminho', () => {
    const antiga: Record<string, unknown> = { ...davi() };
    delete antiga.caminhoParanormal;
    delete antiga.passosParanormais;
    expect(esquemaFichaOp2.parse(antiga)).toMatchObject({
      caminhoParanormal: null,
      passosParanormais: 0,
    });
  });

  it('os passos tomados, em ordem, e quais ficam de lembrete', () => {
    const ficha = davi({ nex: 4, caminhoParanormal: 'flagelador', passosParanormais: 2 });
    expect(passosDoCaminhoParanormal(ficha).map((p) => p.nome)).toEqual([
      'Poder do flagelo',
      'Abraçar a dor',
    ]);
    expect(ehLembrete('flagelador', 1)).toBe(false);
    expect(ehLembrete('flagelador', 2)).toBe(true);
  });
});

describe('o custo de conjurar com o caminho', () => {
  // Compreensão paranormal: 1º círculo, 1 PD; sem kit, +1.
  const ritual = 'compreensao-paranormal';
  const conduite = davi({
    nex: 4,
    rituais: [ritual],
    caminhoParanormal: 'conduite',
    passosParanormais: 2,
  });

  it('Conduíte: Ampliar +2 PD, Acelerar +3 PD, e os dois juntos', () => {
    expect(prepararConjuracao(conduite, ritual, { ampliarConduite: true })).toMatchObject({
      custo: 4,
      ampliarConduite: true,
    });
    expect(prepararConjuracao(conduite, ritual, { acelerar: true })).toMatchObject({
      custo: 5,
      acelerado: true,
    });
    expect(
      prepararConjuracao(conduite, ritual, { ampliarConduite: true, acelerar: true }).custo,
    ).toBe(7);
  });

  it('Ampliar pede o 1º passo do Conduíte', () => {
    const semCaminho = { ...conduite, caminhoParanormal: null, passosParanormais: 0 };
    expect(() => prepararConjuracao(semCaminho, ritual, { ampliarConduite: true })).toThrow(
      'Ampliar ritual é do 1º passo do Conduíte.',
    );
  });

  it('ficha parcial: caminho desconhecido é nenhum, e sem passos não há passo', () => {
    expect(caminhoParanormalDa({ caminhoParanormal: 'perdido' as never })).toBeNull();
    expect(passosDoCaminhoParanormal({ caminhoParanormal: 'conduite' })).toEqual([]);
    expect(temPassoParanormal({ caminhoParanormal: 'conduite' }, 'conduite', 1)).toBe(false);
  });

  it('Acelerar pede o 2º passo', () => {
    const umPasso = { ...conduite, passosParanormais: 1 };
    expect(() => prepararConjuracao(umPasso, ritual, { acelerar: true })).toThrow(
      'Acelerar ritual é do 2º passo do Conduíte.',
    );
  });

  it('Flagelador: o custo vira PV, 2 por PD, e falta de PV recusa', () => {
    const flagelador = davi({
      nex: 2,
      rituais: [ritual],
      caminhoParanormal: 'flagelador',
      passosParanormais: 1,
    });
    expect(prepararConjuracao(flagelador, ritual, { pagarComPv: true })).toMatchObject({
      custo: 0,
      custoPv: 4,
    });
    expect(() =>
      prepararConjuracao({ ...flagelador, pv: 3 }, ritual, { pagarComPv: true }),
    ).toThrow('Sem PV suficiente: Compreensão paranormal custa 4 PV (sem o kit de Conhecimento).');
    // Sem PD, ainda paga com PV.
    expect(prepararConjuracao({ ...flagelador, pd: 0 }, ritual, { pagarComPv: true }).custoPv).toBe(
      4,
    );
  });

  it('Lâmina maldita: Amaldiçoar arma custa 1 PD a menos, no mínimo 1', () => {
    const lamina = davi({
      nex: 3,
      rituais: ['amaldicoar-arma'],
      caminhoParanormal: 'lamina-paranormal',
      passosParanormais: 1,
      itens: [
        { id: 'kit', nome: 'Kit (Sangue)', descricao: '', espacos: 1, componentes: 'sangue' },
      ],
    });
    expect(prepararConjuracao(lamina, 'amaldicoar-arma')).toMatchObject({
      custo: 1,
      laminaMaldita: true,
    });
    // Ampliado: 1 + 2 = 3, menos 1.
    expect(prepararConjuracao(lamina, 'amaldicoar-arma', { ampliado: true }).custo).toBe(2);
  });
});

describe('o caminho nos testes', () => {
  it('Rituais eficientes (Graduado 3): +1 passo no teste do ritual', () => {
    const ficha = davi({ nex: 6, caminhoParanormal: 'graduado', passosParanormais: 3 });
    const { teste, efeitos } = prepararTeste(ficha, pedidoDoRitual(ficha));
    // Ocultismo d4 sobe para d6.
    expect(teste.pericia).toBe('d6');
    expect(efeitos).toContain('Rituais eficientes: +1 passo.');
  });

  it('Presença poderosa (Intuitivo 2): +d4 no teste do ritual', () => {
    const ficha = davi({ nex: 4, caminhoParanormal: 'intuitivo', passosParanormais: 2 });
    expect(bonusDoCaminhoNoRitual(ficha).extras).toEqual([
      { tipo: 'd4', origem: 'Presença poderosa' },
    ]);
    const { teste } = prepararTeste(ficha, pedidoDoRitual(ficha));
    expect(teste.extras).toEqual([{ tipo: 'd4', origem: 'Presença poderosa' }]);
  });

  it('Mente sã (Intuitivo 1): +1 passo em Disciplina, e só nela', () => {
    const ficha = davi({ nex: 2, caminhoParanormal: 'intuitivo', passosParanormais: 1 });
    expect(temMenteSa(ficha)).toBe(true);
    const { teste } = prepararTeste(ficha, { periciaId: 'disciplina', dt: 10, menteSa: true });
    expect(teste.pericia).toBe('d8');
    expect(() => prepararTeste(ficha, { periciaId: 'luta', menteSa: true })).toThrow(
      'O passo contra dano mental vale só em Disciplina.',
    );
    expect(() => prepararTeste(davi(), { periciaId: 'disciplina', menteSa: true })).toThrow(
      'Davi Rocha não tem passo contra dano mental (Mente sã ou NEX 7).',
    );
  });

  it('Inabalável (Intuitivo 3): o dano cai 2, sem ficar negativo', () => {
    const ficha = davi({ nex: 6, caminhoParanormal: 'intuitivo', passosParanormais: 3 });
    expect(temInabalavel(ficha)).toBe(true);
    expect(temInabalavel({ ...ficha, passosParanormais: 2 })).toBe(false);
    expect(danoDoInabalavel(6, true)).toBe(4);
    expect(danoDoInabalavel(1, true)).toBe(0);
    expect(danoDoInabalavel(6, false)).toBe(6);
  });
});
