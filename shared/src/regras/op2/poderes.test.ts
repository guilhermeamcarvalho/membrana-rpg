// Poderes paranormais (Cap. 6): os requisitos, o custo e o que muda no ataque.
import { describe, expect, it } from 'vitest';
import { esquemaFichaOp2, type FichaOp2 } from '../../schemas/ficha-op2.ts';
import {
  DESARMADO,
  dadosDeDanoDoAtaque,
  reacoesPossiveis,
  resolverAtaque,
  TOQUE_DO_TEMPO,
  type RolagemDoAtaque,
} from './ataque.ts';
import { fichaDoDavi } from './exemplos.ts';
import {
  adiarAMorte,
  conhecePoder,
  faltaParaOPoder,
  pdDoPoder,
  poderPorId,
  prepararPoder,
  textoDoCustoDoPoder,
  USO_DOS_PODERES,
} from './poderes.ts';
import { PODERES_PARANORMAIS_OP2 } from './paranormal.ts';

const davi = (mudar: Partial<FichaOp2> = {}): FichaOp2 => ({ ...fichaDoDavi(), ...mudar });
const poder = (id: string) => {
  const p = poderPorId(id);
  if (!p) throw new Error(id);
  return p;
};

describe('os poderes na ficha', () => {
  it('todo poder do livro tem o uso na tabela', () => {
    expect(PODERES_PARANORMAIS_OP2.every((p) => p.id in USO_DOS_PODERES)).toBe(true);
  });

  it('o II exige o I do mesmo elemento; o III exige o II e NEX 3', () => {
    expect(faltaParaOPoder(davi(), poder('pele-de-cicatriz'))).toBeNull();
    expect(faltaParaOPoder(davi(), poder('furia-rubra'))).toBe(
      'Fúria rubra exige Pele de cicatriz.',
    );
    const comDois = davi({ poderes: ['pele-de-cicatriz', 'furia-rubra'] });
    expect(faltaParaOPoder(comDois, poder('banquete'))).toBe('Banquete exige NEX 3.');
    expect(faltaParaOPoder({ ...comDois, nex: 3 }, poder('banquete'))).toBeNull();
    expect(
      esquemaFichaOp2.safeParse(davi({ poderes: ['furia-rubra'] })).error?.issues[0]?.message,
    ).toBe('Fúria rubra exige Pele de cicatriz.');
    expect(esquemaFichaOp2.safeParse(comDois).success).toBe(true);
  });

  it('o mesmo poder duas vezes é recusado; ficha sem a lista não conhece nenhum', () => {
    const repetido = esquemaFichaOp2.safeParse(
      davi({ poderes: ['pele-de-cicatriz', 'pele-de-cicatriz'] }),
    );
    expect(repetido.error?.issues.map((i) => i.message)).toContain('Esse poder já está na ficha.');
    expect(conhecePoder({}, 'pele-de-cicatriz')).toBe(false);
  });

  it('as fichas de antes ficam sem poderes', () => {
    const antiga: Record<string, unknown> = { ...davi() };
    delete antiga.poderes;
    delete antiga.adiouAMorteNaSessao;
    expect(esquemaFichaOp2.parse(antiga)).toMatchObject({ poderes: [], adiouAMorteNaSessao: null });
  });
});

describe('o custo', () => {
  it('confere o poder, o PD e o PV; a Sobrecarga põe +1 PD', () => {
    const ficha = davi({ nex: 3, poderes: ['faisca', 'desvio', 'descarga'] });
    expect(prepararPoder(ficha, 'descarga')).toMatchObject({ pd: 4, pv: 1, sobrecarga: false });
    expect(() => prepararPoder(ficha, 'banquete')).toThrow('Davi Rocha não tem esse poder.');
    expect(() => prepararPoder({ ...ficha, pd: 3 }, 'descarga')).toThrow(
      'Sem PD suficiente: Descarga custa 4 PD.',
    );
    expect(() => prepararPoder({ ...ficha, pv: 1 }, 'descarga')).toThrow(
      'Sem PV suficiente: Descarga custa 1 PV.',
    );
    // Esgotamento mental 10 (Sobrecarga) com o PD abaixo da metade.
    const sobrecarregada = { ...ficha, esgotamento: 10, pd: 5 };
    expect(pdDoPoder(sobrecarregada, 'faisca')).toBe(2);
    expect(textoDoCustoDoPoder(sobrecarregada, poder('faisca'))).toBe(
      'Ação + 1 PD (+1 PD da Sobrecarga)',
    );
  });

  it('uma vez por cena e uma vez por sessão', () => {
    const ficha = davi({
      nex: 3,
      poderes: [
        'ler-intencoes',
        'compreensao-subita',
        'passo-lento',
        'toque-do-tempo',
        'adiar-a-morte',
      ],
      usadasNaCena: ['poder:compreensao-subita'],
      adiouAMorteNaSessao: 2,
    });
    expect(() => prepararPoder(ficha, 'compreensao-subita')).toThrow('já foi usado nesta cena');
    expect(() => prepararPoder(ficha, 'adiar-a-morte', 2)).toThrow('já foi usado nesta sessão');
    expect(prepararPoder(ficha, 'adiar-a-morte', 3).pd).toBe(0);
  });

  it('Adiar a morte: 1 PV, sem XP, +1 de NEX, marcado na sessão', () => {
    expect(adiarAMorte(davi({ morto: true, pv: 0, xp: 25, nex: 3 }), 4)).toMatchObject({
      morto: false,
      pv: 1,
      xp: 0,
      nex: 4,
      adiouAMorteNaSessao: 4,
    });
    expect(() => adiarAMorte(davi(), 1)).toThrow('Davi Rocha não morreu.');
  });
});

describe('os poderes no ataque', () => {
  const rolagem = (ra: number, rb: number): RolagemDoAtaque =>
    ({
      dados: [ra, rb],
      ra,
      rb,
      total: ra + rb,
      veredito: 'sucesso',
    }) as unknown as RolagemDoAtaque;

  it('Toque do tempo: só os 2d6, sem a RA e sem a proteção', () => {
    expect(dadosDeDanoDoAtaque(TOQUE_DO_TEMPO)).toEqual([
      { tipo: 'd6', origem: 'Toque do tempo' },
      { tipo: 'd6', origem: 'Toque do tempo' },
    ]);
    const r = resolverAtaque({
      reacao: 'nenhuma',
      arma: TOQUE_DO_TEMPO,
      ataque: rolagem(8, 6),
      defesa: null,
      protecaoDoDefensor: 3,
      bonusDoGolpe: [
        { origem: 'Toque do tempo', valor: 4 },
        { origem: 'Toque do tempo', valor: 5 },
      ],
    });
    expect(r.dano).toBe(9);
  });

  it('Fúria rubra: +d6 no dano e sem esquiva', () => {
    expect(dadosDeDanoDoAtaque(DESARMADO, { furiaRubra: true })).toEqual([
      { tipo: 'd6', origem: 'Fúria rubra' },
    ]);
    expect(
      reacoesPossiveis({
        aDistancia: false,
        escudo: false,
        incapacitado: false,
        condicoes: [],
        furiaRubra: true,
      }),
    ).toEqual(['revidar', 'nenhuma']);
  });

  it('Pele de cicatriz: +2 na proteção contra o golpe', () => {
    const golpe = {
      reacao: 'nenhuma' as const,
      arma: DESARMADO,
      ataque: rolagem(8, 6),
      defesa: null,
      protecaoDoDefensor: 1,
    };
    expect(resolverAtaque(golpe).dano).toBe(5);
    expect(resolverAtaque({ ...golpe, protecaoDoPoder: 2 }).dano).toBe(3);
  });
});
