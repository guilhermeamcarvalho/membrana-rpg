import { describe, expect, it } from 'vitest';
import { ErroDeRegra } from '../dados.ts';
import { fichaDoDavi } from './exemplos.ts';
import { montarTeste } from './ficha.ts';
import {
  custoEspecialDaBarra,
  gastarBarraEspecial,
  gastarImpetoNoAtributo,
  gastarImpetoNoTeste,
  maximoDaBarraDePerfil,
  registrarResultadoNoImpeto,
  temImpeto,
} from './impeto.ts';
import { aplicarModificador, GAMBIARRA } from './modificadores.ts';
import { dadoEfetivo, fimDaCena } from './passos.ts';
import { resolverTesteInformado } from './teste.ts';

const analista = () => ({ ...fichaDoDavi(), perfil: 'analista' as const });

function erroDe(fn: () => unknown): ErroDeRegra {
  try {
    fn();
  } catch (e) {
    if (e instanceof ErroDeRegra) return e;
    throw e;
  }
  throw new Error('não lançou');
}

describe('Ímpeto enche com as falhas', () => {
  it('falha e falha crítica enchem um espaço; sucesso não', () => {
    const davi = { ...fichaDoDavi(), impeto: 0 };
    expect(registrarResultadoNoImpeto(davi, 'falha').impeto).toBe(1);
    expect(registrarResultadoNoImpeto(davi, 'falhaCritica').impeto).toBe(1);
    expect(registrarResultadoNoImpeto(davi, 'sucesso').impeto).toBe(0);
    expect(registrarResultadoNoImpeto(davi, 'critico').impeto).toBe(0);
  });

  it('com o Ímpeto em 3, uma falha não passa de 3', () => {
    expect(registrarResultadoNoImpeto({ ...fichaDoDavi(), impeto: 3 }, 'falha').impeto).toBe(3);
  });

  it('Executor enche Ímpeto ao falhar em Físico; Analista enche Plano em Mente; Vigilante não enche sozinho', () => {
    const exec = { ...fichaDoDavi(), impeto: 0 };
    const ana = { ...analista(), impeto: 0 };
    const vig = { ...fichaDoDavi(), perfil: 'vigilante' as const, impeto: 0 };

    expect(temImpeto(exec)).toBe(true);
    expect(temImpeto(ana)).toBe(true);
    expect(temImpeto(vig)).toBe(true);

    expect(registrarResultadoNoImpeto(exec, 'falha', 'fisico').impeto).toBe(1);
    expect(registrarResultadoNoImpeto(exec, 'falha', 'mente').impeto).toBe(0);
    expect(registrarResultadoNoImpeto(ana, 'falha', 'mente').impeto).toBe(1);
    expect(registrarResultadoNoImpeto(ana, 'falha', 'fisico').impeto).toBe(0);
    expect(registrarResultadoNoImpeto(vig, 'falha', 'fisico').impeto).toBe(0);
    expect(registrarResultadoNoImpeto(vig, 'falha', 'mente').impeto).toBe(0);
  });
});

describe('gastar Ímpeto', () => {
  it('gastar 1: um d4 dourado no teste', () => {
    const { ficha, extra } = gastarImpetoNoTeste({ ...fichaDoDavi(), impeto: 2 });
    expect(ficha.impeto).toBe(1);
    expect(extra).toEqual({ tipo: 'd4', origem: 'Ímpeto' });
  });

  it('gastar sem saldo é recusado', () => {
    const e = erroDe(() => gastarImpetoNoTeste({ ...fichaDoDavi(), impeto: 0 }));
    expect([e.campo, e.message]).toEqual(['impeto', 'Ímpeto insuficiente: precisa de 1, tem 0.']);
    expect(
      erroDe(() => gastarImpetoNoAtributo({ ...fichaDoDavi(), impeto: 2 }, 'fisico')).message,
    ).toBe('Ímpeto insuficiente: precisa de 3, tem 2.');
  });

  it('gastar 3: o atributo sobe um passo até o fim da cena', () => {
    const ficha = gastarImpetoNoAtributo({ ...fichaDoDavi(), impeto: 3 }, 'mente');
    expect(ficha.impeto).toBe(0);
    expect(ficha.impetoAtributo).toBe('mente');
    expect(dadoEfetivo(ficha, 'mente')).toBe('d8');
    expect(dadoEfetivo(fimDaCena(ficha), 'mente')).toBe('d6');
  });

  it('só o Executor sobe atributo; Analista e Vigilante gastam barra especial', () => {
    const a = gastarImpetoNoTeste({ ...analista(), impeto: 2 });
    expect(a.extra).toEqual({ tipo: 'd4', origem: 'Plano' });
    expect(erroDe(() => gastarImpetoNoAtributo({ ...analista(), impeto: 3 }, 'mente')).campo).toBe(
      'impeto',
    );
    expect(gastarBarraEspecial({ ...analista(), impeto: 3 }).impeto).toBe(0);
    expect(erroDe(() => gastarBarraEspecial({ ...fichaDoDavi(), impeto: 3 })).campo).toBe('impeto');

    const vigilante = { ...fichaDoDavi(), perfil: 'vigilante' as const, impeto: 3 };
    expect(erroDe(() => gastarImpetoNoAtributo(vigilante, 'fisico')).campo).toBe('impeto');
    expect(gastarBarraEspecial(vigilante).impeto).toBe(0);

    expect(maximoDaBarraDePerfil({ perfil: 'executor', nivel: 6 })).toBe(3);
    expect(maximoDaBarraDePerfil({ perfil: 'executor', nivel: 7 })).toBe(4);
    expect(maximoDaBarraDePerfil({ perfil: 'analista', nivel: 10 })).toBe(3);
    expect(maximoDaBarraDePerfil({ perfil: 'vigilante', nivel: 9 })).toBe(3);
    expect(maximoDaBarraDePerfil({ perfil: 'vigilante', nivel: 10 })).toBe(4);
    expect(custoEspecialDaBarra({ perfil: 'vigilante', nivel: 9 })).toBe(3);
    expect(custoEspecialDaBarra({ perfil: 'vigilante', nivel: 10 })).toBe(2);
    expect(gastarBarraEspecial({ ...vigilante, nivel: 10, impeto: 2 }).impeto).toBe(0);
  });
});

describe('Ímpeto e Gambiarra no mesmo teste', () => {
  it('quatro dados: Mente, Máquinas, Ímpeto e Gambiarra; só os três maiores contam', () => {
    const inicio = { ...fichaDoDavi(), impeto: 1 };
    const impeto = gastarImpetoNoTeste(inicio);
    const base = montarTeste(impeto.ficha, 'maquinas');
    const comImpeto = { ...base, extras: [impeto.extra] };
    const { ficha, teste } = aplicarModificador(impeto.ficha, comImpeto, GAMBIARRA);

    expect(teste.extras.map((e) => e.origem)).toEqual(['Ímpeto', 'Gambiarra']);
    expect([ficha.impeto, ficha.pv, ficha.usadasNaCena]).toEqual([0, inicio.pv, []]);

    const r = resolverTesteInformado(teste, [5, 9, 2, 4]);
    expect(r.total).toBe(18);
    expect(r.dados.find((d) => d.descartado)?.origem).toBe('Ímpeto');
  });
});
