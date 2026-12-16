import { describe, expect, it } from 'vitest';
import type { RolagemDoAtaque, UltimoAtaque } from '@membrana/shared';
import {
  desfechoDoAtaque,
  estadoDoDano,
  ladosDoAtaque,
  textoDosDados,
} from './resultadoDoAtaque.ts';

const rolagem = (valores: number[], extra: Partial<RolagemDoAtaque> = {}): RolagemDoAtaque => {
  const ordenados = [...valores].sort((a, b) => b - a);
  const contam = ordenados.slice(0, 3);
  return {
    total: contam.reduce((a, b) => a + b, 0),
    ra: contam[0] ?? 0,
    rb: contam.at(-1) ?? 0,
    veredito: 'pendente',
    dados: valores.map((valor) => ({ tipo: 'd8', valor, descartado: false })),
    ...extra,
  };
};

const BASE: UltimoAtaque = {
  ataqueId: 'atq_1',
  atacanteId: 'p_clara',
  atacanteNome: 'Clara',
  alvoId: 'p_bia',
  alvoNome: 'Bia',
  arma: 'Canivete',
  periciaDoAtaque: 'luta',
  reacao: 'esquivar',
  ataque: rolagem([4, 2]),
  defesa: rolagem([5, 4]),
  acertou: false,
  sofreId: null,
  sofreNome: null,
  dt: null,
  calculo: null,
  dano: 0,
  estado: 'sem-dano',
};

describe('cartão do resultado do ataque', () => {
  it('os dois lados com perícia, total e dados; sem reação, a DT', () => {
    expect(ladosDoAtaque(BASE)).toEqual({
      ataque: { nome: 'Clara', pericia: 'Luta', total: 6, dados: '4 + 2', destaque: null },
      defesa: { nome: 'Bia', pericia: 'Esquiva', total: 9, dados: '5 + 4', destaque: null },
      dt: null,
    });
    const tiro = ladosDoAtaque({
      ...BASE,
      periciaDoAtaque: 'pontaria',
      reacao: 'nenhuma',
      defesa: null,
      dt: 10,
      ataque: rolagem([6, 6], { veredito: 'critico' }),
    });
    expect(tiro.ataque).toMatchObject({ pericia: 'Pontaria', destaque: 'crítico' });
    expect(tiro).toMatchObject({ defesa: null, dt: 10 });
  });

  it('o dado descartado aparece à parte', () => {
    expect(
      textoDosDados([
        { tipo: 'd8', valor: 6, descartado: false },
        { tipo: 'd8', valor: 5, descartado: false },
        { tipo: 'd4', valor: 1, descartado: true },
        { tipo: 'd6', valor: 4, descartado: false },
      ]),
    ).toBe('6 + 5 + 4 (1 fora)');
    expect(textoDosDados(undefined)).toBe('');
  });

  it('errou: diz por quê', () => {
    expect(desfechoDoAtaque(BASE)).toEqual({
      tom: 'erro',
      titulo: 'Errou',
      texto: 'A esquiva de Bia venceu (9 contra 6).',
    });
    expect(desfechoDoAtaque({ ...BASE, defesa: rolagem([4, 2]) }).texto).toBe(
      'Empate: vence a defesa.',
    );
    expect(
      desfechoDoAtaque({
        ...BASE,
        ataque: rolagem([6, 6], { veredito: 'critico' }),
        defesa: rolagem([7, 7], { veredito: 'critico' }),
      }).texto,
    ).toBe('Os dois tiraram crítico: vence a defesa.');
    expect(
      desfechoDoAtaque({
        ...BASE,
        ataque: rolagem([7, 7], { veredito: 'critico' }),
        defesa: rolagem([6, 6], { veredito: 'critico' }),
      }).texto,
    ).toBe('Os dois tiraram crítico: vence a defesa.');
    expect(
      desfechoDoAtaque({ ...BASE, defesa: rolagem([2, 2], { veredito: 'critico' }) }).texto,
    ).toBe('Bia tirou crítico na esquiva.');
    expect(
      desfechoDoAtaque({ ...BASE, ataque: rolagem([1, 1], { veredito: 'falhaCritica' }) }).texto,
    ).toBe('Falha crítica no ataque.');
    expect(desfechoDoAtaque({ ...BASE, reacao: 'nenhuma', defesa: null, dt: 7 }).texto).toBe(
      'Não passou da DT 7 (tirou 6).',
    );
  });

  it('acertou: o dano em quem sofre; crítico no título', () => {
    const acerto: UltimoAtaque = {
      ...BASE,
      ataque: rolagem([6, 6], { veredito: 'critico' }),
      acertou: true,
      sofreId: 'p_bia',
      sofreNome: 'Bia',
      dano: 5,
      estado: 'esperando',
    };
    expect(desfechoDoAtaque(acerto)).toEqual({
      tom: 'acerto',
      titulo: 'Acertou · crítico',
      texto: '5 de dano em Bia.',
    });
    expect(desfechoDoAtaque({ ...acerto, dano: 0, sofreId: null }).texto).toBe(
      'A proteção de Bia segurou o dano.',
    );
  });

  it('revide: quem atacou é quem sofre', () => {
    expect(
      desfechoDoAtaque({
        ...BASE,
        reacao: 'revidar',
        sofreId: 'p_clara',
        sofreNome: 'Clara',
        dano: 3,
      }),
    ).toEqual({ tom: 'revide', titulo: 'Revide', texto: 'Bia revidou: 3 de dano em Clara.' });
  });

  it('o que houve com o dano', () => {
    const acerto: UltimoAtaque = { ...BASE, acertou: true, sofreId: 'p_bia', dano: 5 };
    expect(estadoDoDano({ ...acerto, estado: 'esperando' })).toBe(
      'Esperando o mestre aplicar o dano.',
    );
    expect(estadoDoDano({ ...acerto, estado: 'aplicado', valorAplicado: 5 })).toBe(
      'Dano aplicado.',
    );
    expect(estadoDoDano({ ...acerto, estado: 'aplicado', valorAplicado: 3 })).toBe(
      'Aplicado: 3 de dano (ajustado pelo mestre).',
    );
    expect(estadoDoDano({ ...acerto, estado: 'nao-aplicado' })).toBe(
      'O dano não entrou: sem PV no combate.',
    );
    expect(estadoDoDano({ ...acerto, estado: 'descartado' })).toBe('Descartado pelo mestre.');
    expect(estadoDoDano(BASE)).toBeNull();
  });
});
