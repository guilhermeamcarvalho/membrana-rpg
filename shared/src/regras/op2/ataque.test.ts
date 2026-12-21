import { describe, expect, it } from 'vitest';
import { ITENS_PRONTOS } from '../itens-prontos.ts';
import { esquemaAcaoDoItem, textoDosDadosDoItem } from '../../schemas/itens.ts';
import {
  acertoAutomatico,
  alcanceDoAtaque,
  aneisDoAlcance,
  alvoIndefeso,
  armaDaAcao,
  armaDoAlcanceDoItem,
  armaDoItem,
  armasDosItens as armasDosItensDaFicha,
  bonusDoGolpe,
  dadosDeDanoDoAtaque,
  dadosDeDanoPedidos,
  DESARMADO,
  DT_DO_SONIFERO,
  DT_DO_TASER,
  dtDoAtaque,
  empunhaArmaPesada,
  extrasDaArma,
  NOMES_DAS_REACOES,
  PASSO_DA_MIRA,
  PENALIDADE_DA_ARMA_PESADA,
  penalidadesDaArmaNaReacao,
  periciaDaReacao,
  podeMirar,
  protecaoDosItens,
  penalidadeDoNaoLetal,
  reacoesPossiveis,
  resolverAtaque,
  temDisparoLetal,
  temMiraDeElite,
  type ArmaOp2,
  type RolagemDoAtaque,
} from './ataque.ts';
import { ehAcaoTaser } from './maos.ts';
import { textoDaPenalidade } from './condicoes-no-combate.ts';

/** As armas dos itens já nas mãos: estes testes leem a arma, não as mãos (essas, em maos.test.ts). */
const armasDosItens = (itens: Parameters<typeof armasDosItensDaFicha>[0]) =>
  armasDosItensDaFicha(itens.map((i) => ({ ...i, equipado: true })));

/** Como o item chegava à ficha antes da estrutura: a descrição com os dados escritos no fim. */
function naFicha(nome: string) {
  const item = ITENS_PRONTOS.find((i) => i.nome === nome);
  if (!item) throw new Error(`sem ${nome}`);
  const dados = textoDosDadosDoItem(item.dados);
  return { nome: item.nome, descricao: dados ? `${item.descricao} · ${dados}` : item.descricao };
}

/** Como o item chega à ficha agora: com dados, ações e passivo (issue 239). */
function pronto(nome: string) {
  const item = ITENS_PRONTOS.find((i) => i.nome === nome);
  if (!item) throw new Error(`sem ${nome}`);
  return item;
}

const rolagem = (total: number, ra: number, rb: number, veredito = 'sucesso'): RolagemDoAtaque => ({
  total,
  ra,
  rb,
  veredito: veredito as RolagemDoAtaque['veredito'],
});

const FACA: ArmaOp2 = { ...DESARMADO, nome: 'Faca', base: 'RA', bonus: 1 };
const PISTOLA: ArmaOp2 = { ...FACA, nome: 'Pistola', bonus: 3, alcance: 'curto' };

describe('armas e proteção a partir dos itens da ficha', () => {
  it('lê o dano, o alcance e a Dispersa dos itens do catálogo', () => {
    // O Disparador de dardos não tem dano (Sonífero): só pelo texto, não vira arma.
    const nomes = ITENS_PRONTOS.filter(
      (i) => i.categoria === 'Armas' && i.nome !== 'Disparador de dardos',
    ).map((i) => i.nome);
    const armas = nomes.map((n) => armaDoItem(naFicha(n)));
    expect(armas.every((a) => a !== null)).toBe(true);

    expect(armaDoItem(naFicha('Lança / Bordão (Longa)'))).toMatchObject({
      alcance: 'corpo',
      quadrados: 2,
      bonus: 2,
    });
    const arco = armas.find((a) => a?.nome.startsWith('Arco'));
    expect(arco).toMatchObject({ alcance: 'medio', bonus: 2 });
    const rifle = armas.find((a) => a?.nome.startsWith('Rifle'));
    expect(rifle).toMatchObject({ alcance: 'longo', bonus: 4 });
    const dispersa = armas.find((a) => a?.dispersa);
    expect(dispersa).toMatchObject({ alcance: 'curto', bonus: 4 });
  });

  it('sem "Dano:", não é arma; RB e bônus negativo também valem', () => {
    expect(armaDoItem({ nome: 'Lanterna', descricao: 'Ilumina.' })).toBeNull();
    expect(armaDoItem({ nome: 'Soco-inglês', descricao: 'Dano: RB' })).toMatchObject({
      base: 'RB',
      bonus: 0,
    });
    expect(armaDoItem({ nome: 'Galho', descricao: 'Dano: RA−1' })).toMatchObject({ bonus: -1 });
    const armas = armasDosItens([
      { nome: 'Lanterna', descricao: '' },
      { nome: 'Faca', descricao: 'Dano: RA+1' },
    ]);
    expect(armas.map((a) => a.nome)).toEqual(['Desarmado', 'Faca']);
  });

  it('proteção: a maior redução entre as proteções, com o escudo à parte', () => {
    expect(
      protecaoDosItens([
        naFicha('Escudo'),
        naFicha('Colete leve'),
        { nome: 'Faca', descricao: '' },
      ]),
    ).toEqual({ protecao: 2, escudo: true });
    expect(protecaoDosItens([])).toEqual({ protecao: 0, escudo: false });
  });
});

describe('armas e proteção pela estrutura do item (issue 239)', () => {
  it('cada ação de atacar vira uma arma; com uma só, a arma leva o nome do item', () => {
    const armas = armasDosItens([
      pronto('Fuzil de assalto'),
      pronto('Lança / Bordão (Longa)'),
      pronto('Escopeta'),
      pronto('Lanterna'),
    ]);
    expect(armas.map((a) => a.nome)).toEqual([
      'Desarmado',
      'Fuzil de assalto (Tiro)',
      'Fuzil de assalto (Rajada)',
      'Lança / Bordão (Longa)',
      'Escopeta',
    ]);
    expect(armas[1]).toMatchObject({ base: 'RA', bonus: 3, alcance: 'medio', dispersa: false });
    expect(armas[3]).toMatchObject({ alcance: 'corpo', quadrados: 2, bonus: 2 });
    expect(armas[4]).toMatchObject({ alcance: 'curto', dispersa: true, bonus: 4 });
  });

  it('a arma da ação lê RB e bônus negativo', () => {
    expect(
      armaDaAcao('Soco-inglês', {
        tipo: 'atacar',
        nome: 'Soco',
        pericia: 'luta',
        alcance: 'corpo-a-corpo',
        dano: 'RB',
      }),
    ).toEqual({
      nome: 'Soco-inglês',
      base: 'RB',
      bonus: 0,
      alcance: 'corpo',
      quadrados: 1,
      dispersa: false,
    });
    expect(
      armaDaAcao('Galho', {
        tipo: 'atacar',
        nome: 'Golpe',
        pericia: 'luta',
        alcance: 'corpo-a-corpo',
        dano: 'RA-1',
      }),
    ).toMatchObject({ base: 'RA', bonus: -1 });
  });

  it('item sem ações, mas com dados, ainda é arma pelo texto e pelos dados', () => {
    expect(
      armasDosItens([
        {
          nome: 'Revólver do vigia',
          descricao: 'Alcance curto',
          dados: [{ rotulo: 'Dano', expressao: 'RA+3' }],
        },
      ])[1],
    ).toMatchObject({ nome: 'Revólver do vigia', alcance: 'curto', bonus: 3 });
  });

  it('o passivo vale sobre o texto: proteção e escudo, só com o item equipado', () => {
    const vestido = (nome: string) => ({ ...pronto(nome), equipado: true });
    expect(
      protecaoDosItens([vestido('Escudo'), vestido('Colete tático (Proteção pesada)')]),
    ).toEqual({ protecao: 3, escudo: true });
    // Guardado na mochila, não protege.
    expect(protecaoDosItens([pronto('Escudo'), pronto('Colete leve')])).toEqual({
      protecao: 0,
      escudo: false,
    });
    // O passivo manda: um "Escudo" de nome, mas com passivo sem escudo, não é escudo.
    expect(
      protecaoDosItens([
        { nome: 'Escudo de papelão', descricao: '', passivo: { protecao: 1 }, equipado: true },
      ]),
    ).toEqual({ protecao: 1, escudo: false });
    expect(protecaoDosItens([vestido('Lanterna')])).toEqual({ protecao: 0, escudo: false });
  });

  it('a arma que gasta carga lembra o item de onde veio', () => {
    const fuzil = { ...pronto('Fuzil de assalto'), id: 'fz' };
    const armas = armasDosItens([fuzil]);
    expect(armas[1]).not.toHaveProperty('itemId');
    expect(armas[2]).toMatchObject({ itemId: 'fz', consomeCarga: true });
    // Sem id (item de antes), não dá para gastar a carga: a arma vale como sempre.
    expect(armasDosItens([pronto('Fuzil de assalto')])[2]).not.toHaveProperty('itemId');
  });
});

describe('reações e alcance', () => {
  const livre = { aDistancia: false, escudo: false, incapacitado: false, condicoes: [] };

  it('corpo a corpo: esquivar, revidar e não reagir; com escudo, bloquear', () => {
    expect(reacoesPossiveis(livre)).toEqual(['esquivar', 'revidar', 'nenhuma']);
    expect(reacoesPossiveis({ ...livre, escudo: true })).toEqual([
      'esquivar',
      'revidar',
      'bloquear',
      'nenhuma',
    ]);
  });

  it('tiro não se esquiva nem se revida; condições tiram reações', () => {
    expect(reacoesPossiveis({ ...livre, aDistancia: true, escudo: true })).toEqual([
      'bloquear',
      'nenhuma',
    ]);
    expect(reacoesPossiveis({ ...livre, condicoes: ['cego'] })).toEqual(['revidar', 'nenhuma']);
    expect(reacoesPossiveis({ ...livre, condicoes: ['surpreendido'] })).toEqual(['nenhuma']);
    expect(reacoesPossiveis({ ...livre, condicoes: ['inconsciente'] })).toEqual(['nenhuma']);
    expect(reacoesPossiveis({ ...livre, incapacitado: true, escudo: true })).toEqual(['nenhuma']);
  });

  it('uma reação por rodada: quem já reagiu fica sem reação, até com escudo', () => {
    expect(reacoesPossiveis({ ...livre, escudo: true, jaReagiu: true })).toEqual(['nenhuma']);
    expect(reacoesPossiveis({ ...livre, jaReagiu: false })).toEqual([
      'esquivar',
      'revidar',
      'nenhuma',
    ]);
  });

  it('perícia e nome de cada reação', () => {
    expect(periciaDaReacao('esquivar')).toBe('acrobacia');
    expect(periciaDaReacao('revidar')).toBe('luta');
    expect(periciaDaReacao('bloquear')).toBeNull();
    expect(NOMES_DAS_REACOES.nenhuma).toBe('Não reagir');
  });

  it('corpo a corpo alcança o vizinho, inclusive na diagonal; tiro vai até a faixa', () => {
    expect(alcanceDoAtaque(FACA, Math.SQRT2)).toEqual({ dentro: true, metade: false });
    expect(alcanceDoAtaque(FACA, 2)).toEqual({ dentro: false, metade: false });
    expect(alcanceDoAtaque({ ...FACA, quadrados: 2 }, 2)).toMatchObject({ dentro: true });
    expect(alcanceDoAtaque(PISTOLA, 6)).toEqual({ dentro: true, metade: false });
    expect(alcanceDoAtaque(PISTOLA, 7)).toEqual({ dentro: false, metade: false });
    const espingarda = { ...PISTOLA, dispersa: true };
    expect(alcanceDoAtaque(espingarda, 5)).toEqual({ dentro: true, metade: false });
    expect(alcanceDoAtaque(espingarda, 12)).toEqual({ dentro: true, metade: true });
    expect(alcanceDoAtaque(espingarda, 21)).toEqual({ dentro: false, metade: true });
  });

  it('aneisDoAlcance desenha os limites que alcanceDoAtaque usa', () => {
    expect(aneisDoAlcance(FACA)).toEqual([{ quadrados: 1.5, metade: false }]);
    expect(aneisDoAlcance({ ...FACA, quadrados: 2 })).toEqual([{ quadrados: 2.5, metade: false }]);
    expect(aneisDoAlcance(PISTOLA)).toEqual([{ quadrados: 6, metade: false }]);
    expect(aneisDoAlcance({ ...PISTOLA, alcance: 'longo' })).toEqual([
      { quadrados: 60, metade: false },
    ]);
    // Dispersa: dano cheio até o curto, metade até o médio.
    expect(aneisDoAlcance({ ...PISTOLA, dispersa: true })).toEqual([
      { quadrados: 6, metade: false },
      { quadrados: 20, metade: true },
    ]);
    // Cada anel é exatamente a borda: dentro dele, alcanceDoAtaque diz que alcança.
    for (const arma of [FACA, PISTOLA, { ...PISTOLA, dispersa: true }]) {
      for (const anel of aneisDoAlcance(arma)) {
        expect(alcanceDoAtaque(arma, anel.quadrados)).toEqual({
          dentro: true,
          metade: anel.metade,
        });
        expect(alcanceDoAtaque(arma, anel.quadrados + 0.01).metade || !anel.metade).toBe(true);
      }
    }
  });
});

describe('resolver o ataque', () => {
  it('sem reação: Luta contra DT 7, dano RA + arma − proteção', () => {
    const r = resolverAtaque({
      reacao: 'nenhuma',
      arma: FACA,
      ataque: rolagem(9, 6, 3),
      defesa: null,
      protecaoDoDefensor: 2,
    });
    expect(r).toMatchObject({ acertou: true, sofre: 'alvo', dt: 7, dano: 5 });
    expect(r.calculo).toMatchObject({ base: 6, baseDe: 'RA', bonusArma: 1, protecao: 2 });

    const errou = resolverAtaque({
      reacao: 'nenhuma',
      arma: FACA,
      ataque: rolagem(6, 4, 2),
      defesa: null,
    });
    expect(errou).toEqual({ acertou: false, sofre: null, dt: 7, calculo: null, dano: 0 });
  });

  it('crítico acerta mesmo abaixo da DT; falha crítica nunca acerta', () => {
    expect(
      resolverAtaque({
        reacao: 'nenhuma',
        arma: FACA,
        ataque: rolagem(6, 6, 6, 'critico'),
        defesa: null,
        cobertura: true,
      }).acertou,
    ).toBe(true);
    expect(
      resolverAtaque({
        reacao: 'nenhuma',
        arma: FACA,
        ataque: rolagem(12, 1, 1, 'falhaCritica'),
        defesa: null,
      }).acertou,
    ).toBe(false);
  });

  it('Bloquear: DT 7 e o escudo reduz 3 somado à proteção; sem bloquear, reduz 1', () => {
    const bloqueado = resolverAtaque({
      reacao: 'bloquear',
      arma: FACA,
      ataque: rolagem(10, 6, 4),
      defesa: null,
      protecaoDoDefensor: 1,
      escudoDoDefensor: true,
    });
    expect(bloqueado).toMatchObject({ dt: 7, dano: 3 });
    expect(bloqueado.calculo?.protecao).toBe(4);

    const passivo = resolverAtaque({
      reacao: 'nenhuma',
      arma: FACA,
      ataque: rolagem(10, 6, 4),
      defesa: null,
      escudoDoDefensor: true,
    });
    expect(passivo.dano).toBe(6);
  });

  it('tiro: DT 10 com cobertura; metade, bônus e fraqueza na ordem oficial', () => {
    const coberto = resolverAtaque({
      reacao: 'nenhuma',
      arma: PISTOLA,
      ataque: rolagem(9, 5, 4),
      defesa: null,
      cobertura: true,
    });
    expect(coberto).toMatchObject({ acertou: false, dt: 10 });

    // (RA 5 + 3 + 2) = 10 → metade 5 → −1 = 4 → fraco: 8.
    const r = resolverAtaque({
      reacao: 'nenhuma',
      arma: PISTOLA,
      ataque: rolagem(9, 5, 4),
      defesa: null,
      metade: true,
      bonusDano: 2,
      protecaoDoDefensor: 1,
      fracoAoElemento: true,
    });
    expect(r.dano).toBe(8);
    expect(r.calculo).toMatchObject({ metade: true, fracoAoElemento: true, total: 8 });
  });

  it('Patrulha (Policial, Cap. 1): tiros contra ele precisam de DT 8; o corpo a corpo segue 7', () => {
    expect(dtDoAtaque(PISTOLA)).toBe(7);
    expect(dtDoAtaque(PISTOLA, { patrulha: true })).toBe(8);
    expect(dtDoAtaque(PISTOLA, { cobertura: true, patrulha: true })).toBe(10);
    expect(dtDoAtaque(FACA, { patrulha: true })).toBe(7);

    const tiro = { reacao: 'nenhuma' as const, arma: PISTOLA, defesa: null, patrulhaDoAlvo: true };
    expect(resolverAtaque({ ...tiro, ataque: rolagem(7, 4, 3) })).toMatchObject({
      acertou: false,
      dt: 8,
    });
    expect(resolverAtaque({ ...tiro, ataque: rolagem(8, 5, 3) })).toMatchObject({
      acertou: true,
      dt: 8,
    });
    // Bloquear um tiro com escudo: o tiro ainda vai contra a DT 8.
    expect(resolverAtaque({ ...tiro, reacao: 'bloquear', ataque: rolagem(7, 4, 3) }).acertou).toBe(
      false,
    );
    expect(
      resolverAtaque({
        reacao: 'nenhuma',
        arma: FACA,
        defesa: null,
        patrulhaDoAlvo: true,
        ataque: rolagem(7, 4, 3),
      }),
    ).toMatchObject({ acertou: true, dt: 7 });
  });

  it('Esquivar: o maior total vence; o empate é da defesa; crítico vence o comum', () => {
    const base = { reacao: 'esquivar' as const, arma: FACA };
    expect(
      resolverAtaque({ ...base, ataque: rolagem(10, 6, 4), defesa: rolagem(8, 5, 3) }),
    ).toMatchObject({ acertou: true, sofre: 'alvo', dt: null, dano: 7 });
    expect(
      resolverAtaque({ ...base, ataque: rolagem(8, 5, 3), defesa: rolagem(8, 4, 4) }),
    ).toMatchObject({ acertou: false, sofre: null });
    expect(
      resolverAtaque({ ...base, ataque: rolagem(12, 6, 6, 'critico'), defesa: rolagem(14, 8, 6) })
        .acertou,
    ).toBe(true);
    expect(
      resolverAtaque({ ...base, ataque: rolagem(14, 8, 6), defesa: rolagem(12, 6, 6, 'critico') })
        .acertou,
    ).toBe(false);
  });

  it('os dois tiram crítico: vence quem defende, qualquer que seja o total (Cap. 4)', () => {
    const esquiva = resolverAtaque({
      reacao: 'esquivar',
      arma: FACA,
      ataque: rolagem(16, 8, 8, 'critico'),
      defesa: rolagem(12, 6, 6, 'critico'),
    });
    expect(esquiva).toMatchObject({ acertou: false, sofre: null, dano: 0 });

    const revide = resolverAtaque({
      reacao: 'revidar',
      arma: FACA,
      ataque: rolagem(16, 8, 8, 'critico'),
      defesa: rolagem(12, 6, 6, 'critico'),
    });
    expect(revide).toMatchObject({ acertou: false, sofre: 'atacante', dano: 6 });
  });

  it('Revidar: quem vence fere; o empate é da defesa; o alvo devolve com a arma dele (ou desarmado)', () => {
    const base = { reacao: 'revidar' as const, arma: FACA, protecaoDoAtacante: 1 };
    const devolveu = resolverAtaque({
      ...base,
      ataque: rolagem(6, 4, 2),
      defesa: rolagem(11, 7, 4),
      armaDoDefensor: { ...FACA, bonus: 2 },
    });
    expect(devolveu).toMatchObject({ acertou: false, sofre: 'atacante', dano: 8 });

    const desarmado = resolverAtaque({
      ...base,
      ataque: rolagem(6, 4, 2),
      defesa: rolagem(11, 7, 4),
    });
    expect(desarmado).toMatchObject({ sofre: 'atacante', dano: 3 });
    expect(desarmado.calculo?.baseDe).toBe('RB');

    // Empate: vence quem defende, e no revide o defensor fere (RB 4 − proteção 1).
    const empate = resolverAtaque({ ...base, ataque: rolagem(8, 5, 3), defesa: rolagem(8, 4, 4) });
    expect(empate).toMatchObject({ acertou: false, sofre: 'atacante', dano: 3 });

    const falhou = resolverAtaque({
      ...base,
      ataque: rolagem(2, 1, 1, 'falhaCritica'),
      defesa: rolagem(3, 2, 1),
    });
    expect(falhou.sofre).toBe('atacante');

    // Atacante sem proteção conhecida: o revide entra inteiro.
    const semProtecao = resolverAtaque({
      reacao: 'revidar',
      arma: FACA,
      ataque: rolagem(6, 4, 2),
      defesa: rolagem(11, 7, 4),
    });
    expect(semProtecao.dano).toBe(4);
  });
});

describe('alvo indefeso (v1.2, Cap. 4, "Situações comuns")', () => {
  it('indefeso é quem não age: incapacitado ou Inconsciente', () => {
    expect(alvoIndefeso({ incapacitado: true, condicoes: [] })).toBe(true);
    expect(alvoIndefeso({ incapacitado: false, condicoes: ['inconsciente'] })).toBe(true);
    expect(alvoIndefeso({ incapacitado: false, condicoes: ['caido'] })).toBe(false);
  });

  it('acerta sozinho no corpo a corpo e à queima-roupa; de longe ou sem mapa, não', () => {
    const tiro = { alcance: 'curto' as const };
    expect(acertoAutomatico(DESARMADO, null, true)).toBe(true);
    expect(acertoAutomatico(tiro, 1, true)).toBe(true);
    expect(acertoAutomatico(tiro, Math.SQRT2, true)).toBe(true);
    expect(acertoAutomatico(tiro, 3, true)).toBe(false);
    expect(acertoAutomatico(tiro, null, true)).toBe(false);
    expect(acertoAutomatico(DESARMADO, null, false)).toBe(false);
  });

  it('o dano parte da soma dos dois dados, mesmo que o teste não passasse', () => {
    const faca = { ...DESARMADO, nome: 'Faca', base: 'RA' as const, bonus: 1 };
    const r = resolverAtaque({
      reacao: 'nenhuma',
      arma: faca,
      ataque: rolagem(3, 2, 1, 'falha'),
      defesa: null,
      protecaoDoDefensor: 1,
      automatico: true,
    });
    expect(r).toMatchObject({ acertou: true, sofre: 'alvo', dt: null, dano: 3 });
    expect(r.calculo).toMatchObject({ baseDe: 'dados', base: 3 });
  });
});

describe('munição e propriedades do Cap. 3', () => {
  const acao = {
    tipo: 'atacar' as const,
    nome: 'Rajada',
    pericia: 'pontaria' as const,
    alcance: 'medio' as const,
    dano: 'RA+3',
    propriedades: ['automatica' as const],
    consomeCarga: true,
  };

  it('a rajada da Automática soma +d6 ao ataque; o tiro comum, não', () => {
    expect(extrasDaArma(armaDaAcao('Fuzil (Rajada)', { ...acao, rajada: true }))).toEqual([
      { tipo: 'd6', origem: 'Rajada' },
    ]);
    expect(
      extrasDaArma(armaDaAcao('Fuzil (Tiro)', { ...acao, nome: 'Tiro', consomeCarga: false })),
    ).toEqual([]);
    // A "Rajada" das fichas de antes da marca continua valendo.
    expect(armaDaAcao('Fuzil (Rajada)', acao).rajada).toBe(true);
    expect(armaDaAcao('Fuzil (Rajada)', { ...acao, rajada: false }).rajada).toBeUndefined();
    // Sem a Automática, a ação chamada Rajada é um tiro comum.
    expect(
      armaDaAcao('Arma (Rajada)', { ...acao, propriedades: undefined }).rajada,
    ).toBeUndefined();
  });

  it('o esquema confere a rajada e o dano do Sonífero', () => {
    const ok = (a: unknown) => esquemaAcaoDoItem.safeParse(a).success;
    expect(ok({ ...acao, rajada: true })).toBe(true);
    expect(ok({ ...acao, rajada: true, propriedades: [] })).toBe(false);
    expect(ok({ ...acao, rajada: true, consomeCarga: false })).toBe(false);
    const dardo = { ...acao, nome: 'Dardo', propriedades: ['sonifero'], dano: undefined };
    expect(ok(dardo)).toBe(true);
    expect(ok({ ...dardo, dano: 'RA' })).toBe(false);
    expect(ok({ ...acao, dano: undefined })).toBe(false);
  });

  it('o dardo Sonífero acerta sem dano; quem erra, erra igual', () => {
    const dardo = armaDaAcao('Disparador de dardos', {
      tipo: 'atacar',
      nome: 'Dardo',
      pericia: 'pontaria',
      alcance: 'curto',
      propriedades: ['sonifero'],
    });
    expect(dardo.sonifero).toBe(true);
    const rolagem = (total: number): RolagemDoAtaque => ({
      total,
      ra: total,
      rb: 1,
      veredito: 'pendente',
      dados: [],
    });
    const acerto = resolverAtaque({
      reacao: 'nenhuma',
      arma: dardo,
      ataque: rolagem(9),
      defesa: null,
    });
    expect(acerto).toMatchObject({ acertou: true, sofre: 'alvo', dano: 0, calculo: null });
    const erro = resolverAtaque({
      reacao: 'nenhuma',
      arma: dardo,
      ataque: rolagem(3),
      defesa: null,
    });
    expect(erro).toMatchObject({ acertou: false, dano: 0 });
    expect(DT_DO_SONIFERO).toBe(10);
  });

  it('o catálogo traz as armas da tabela do Cap. 3, com os números do livro', () => {
    const arma = (nome: string) => {
      const item = ITENS_PRONTOS.find((i) => i.nome === nome);
      if (!item) throw new Error(`sem ${nome}`);
      return { item, armas: armasDosItens([{ id: 'x', ...item }]).slice(1) };
    };
    const besta = arma('Besta de caça / Balestra');
    expect(besta.item).toMatchObject({ espacos: 2, cargas: { atual: 1, maxima: 1 } });
    expect(besta.armas[0]).toMatchObject({
      base: 'RA',
      bonus: 3,
      alcance: 'medio',
      consomeCarga: true,
    });
    expect(arma('Fuzil de caça / Espingarda').armas[0]).toMatchObject({
      bonus: 3,
      alcance: 'medio',
    });
    const sub = arma('Submetralhadora');
    expect(sub.item.espacos).toBe(1);
    expect(sub.armas.map((a) => [a.nome, a.alcance, a.bonus, a.rajada ?? false])).toEqual([
      ['Submetralhadora (Tiro)', 'curto', 3, false],
      ['Submetralhadora (Rajada)', 'curto', 3, true],
    ]);
    const dardos = arma('Disparador de dardos');
    expect(dardos.item).toMatchObject({
      espacos: 1,
      cargas: { atual: 5, maxima: 5, recarga: 'municao' },
    });
    expect(dardos.armas[0]).toMatchObject({ alcance: 'curto', sonifero: true, consomeCarga: true });
  });
});

describe('dano não letal (Cap. 4)', () => {
  it('com arma, −1 passo na perícia; desarmado (RB), nada; o mestre pode deixar de fora', () => {
    expect(penalidadeDoNaoLetal({ base: 'RA' })).toEqual([
      { condicaoId: 'nao-letal', nome: 'Só derrubar', passos: -1, dado: 'pericia' },
    ]);
    expect(penalidadeDoNaoLetal({ base: 'RB' })).toEqual([]);
    expect(penalidadeDoNaoLetal({ base: 'RA' }, ['nao-letal'])).toEqual([]);
  });
});

describe('Precisa, Pesada e Mira (Cap. 3) e o Atirador de elite (Cap. 5)', () => {
  const atirador = (nivel: number) => ({ caminho: 'atirador-de-elite', nivel }) as const;

  it('lê as propriedades das ações do catálogo e do texto dos itens antigos', () => {
    const [, espada, marreta, rifle] = armasDosItens([
      pronto('Espada / Katana (De guerra)'),
      pronto('Marreta / Montante (Pesada)'),
      pronto('Rifle de precisão'),
    ]);
    expect(espada).toMatchObject({ precisa: true });
    expect(marreta).toMatchObject({ pesada: true });
    expect(rifle).toMatchObject({ mira: true });
    expect(
      armaDoItem({
        nome: 'Lâmina velha',
        descricao: 'Dano: RA+1 · Corpo a corpo · Precisa, Pesada',
      }),
    ).toMatchObject({ precisa: true, pesada: true });
    expect(armaDoItem({ nome: 'Luneta', descricao: 'Dano: RA+4 · Longo · Mira' })).toMatchObject({
      mira: true,
    });
    expect(
      armaDoItem({ nome: 'Faca', descricao: 'Dano: RA+1 · Corpo a corpo' }),
    ).not.toHaveProperty('precisa');
  });

  it('mira quem tem arma com Mira; com Mira de elite (nível 4), qualquer tiro', () => {
    expect(podeMirar({ alcance: 'longo', mira: true }, null)).toBe(true);
    expect(podeMirar(PISTOLA, null)).toBe(false);
    expect(podeMirar(PISTOLA, atirador(3))).toBe(false);
    expect(podeMirar(PISTOLA, atirador(4))).toBe(true);
    expect(podeMirar(FACA, atirador(10))).toBe(false);
    expect(temMiraDeElite({ caminho: 'sentinela', nivel: 10 })).toBe(false);
    expect(temDisparoLetal(atirador(6))).toBe(false);
    expect(temDisparoLetal(atirador(7))).toBe(true);
    expect(temDisparoLetal(null)).toBe(false);
    expect(textoDaPenalidade(PASSO_DA_MIRA)).toBe('Mirou: +1 passo.');
  });

  it('os dados de dano: o d6 da Arma Precisa só é pedido no crítico; o do Disparo letal, sempre', () => {
    expect(dadosDeDanoDoAtaque(FACA)).toEqual([]);
    // Poder sem nome (o dano dele): os d6 levam a origem "Poder".
    expect(dadosDeDanoDoAtaque({ d6DoPoder: 1 })).toEqual([{ tipo: 'd6', origem: 'Poder' }]);
    const dados = dadosDeDanoDoAtaque({ precisa: true }, { disparoLetal: true });
    expect(dados).toEqual([
      { tipo: 'd6', origem: 'Arma Precisa', soNoCritico: true },
      { tipo: 'd6', origem: 'Disparo letal' },
    ]);
    expect(dadosDeDanoPedidos(dados, true)).toEqual(dados);
    expect(dadosDeDanoPedidos(dados, false)).toEqual([{ tipo: 'd6', origem: 'Disparo letal' }]);
    expect(bonusDoGolpe(dados, [5, 2], { miraDeElite: true })).toEqual([
      { origem: 'Arma Precisa', valor: 5 },
      { origem: 'Disparo letal', valor: 2 },
      { origem: 'Mira de elite', valor: 1 },
    ]);
    expect(bonusDoGolpe(dados, [])).toEqual([
      { origem: 'Arma Precisa', valor: 0 },
      { origem: 'Disparo letal', valor: 0 },
    ]);
  });

  it('os bônus do golpe somam no dano: o d6 da Arma Precisa (vindo do crítico), a Mira, o Disparo', () => {
    const ESPADA: ArmaOp2 = { ...FACA, nome: 'Espada', precisa: true };
    const golpe = bonusDoGolpe(dadosDeDanoPedidos(dadosDeDanoDoAtaque(ESPADA), true), [4]);
    const critico = resolverAtaque({
      reacao: 'nenhuma',
      arma: ESPADA,
      ataque: rolagem(18, 6, 6, 'critico'),
      defesa: null,
      bonusDoGolpe: golpe,
    });
    expect(critico.dano).toBe(6 + 1 + 4);
    expect(critico.calculo?.doGolpe).toEqual([{ origem: 'Arma Precisa', valor: 4 }]);

    // Sem crítico, o d6 nem é pedido: nada de bônus do golpe.
    const comum = resolverAtaque({
      reacao: 'nenhuma',
      arma: ESPADA,
      ataque: rolagem(9, 6, 3),
      defesa: null,
      bonusDoGolpe: bonusDoGolpe(dadosDeDanoPedidos(dadosDeDanoDoAtaque(ESPADA), false), []),
    });
    expect(comum.dano).toBe(6 + 1);
    expect(comum.calculo).not.toHaveProperty('doGolpe');

    const mirado = resolverAtaque({
      reacao: 'esquivar',
      arma: PISTOLA,
      ataque: rolagem(12, 6, 3),
      defesa: rolagem(8, 4, 2),
      bonusDoGolpe: [{ origem: 'Mira de elite', valor: 1 }],
    });
    expect(mirado.dano).toBe(6 + 3 + 1);

    const automatico = resolverAtaque({
      reacao: 'nenhuma',
      arma: FACA,
      ataque: rolagem(5, 3, 2),
      defesa: null,
      automatico: true,
      bonusDoGolpe: [{ origem: 'Disparo letal', valor: 3 }],
    });
    expect(automatico.dano).toBe(3 + 2 + 1 + 3);
  });

  it('a arma Pesada empunhada tira 1 passo da esquiva, e só dela', () => {
    const marreta = pronto('Marreta / Montante (Pesada)');
    expect(empunhaArmaPesada([{ ...marreta, equipado: true }])).toBe(true);
    expect(empunhaArmaPesada([marreta])).toBe(false);
    expect(empunhaArmaPesada([{ ...pronto('Rifle de precisão'), equipado: true }])).toBe(false);

    expect(penalidadesDaArmaNaReacao({ armaPesada: true }, 'esquivar')).toEqual([
      PENALIDADE_DA_ARMA_PESADA,
    ]);
    expect(penalidadesDaArmaNaReacao({ armaPesada: true }, 'revidar')).toEqual([]);
    expect(penalidadesDaArmaNaReacao({}, 'esquivar')).toEqual([]);
    expect(penalidadesDaArmaNaReacao({ armaPesada: true }, 'esquivar', ['arma-pesada'])).toEqual(
      [],
    );
  });
});

describe('itens táticos e maldições (issue 241)', () => {
  it('armaDoAlcanceDoItem converte alcance tático em arma sintética', () => {
    expect(armaDoAlcanceDoItem('Item')).toMatchObject({
      nome: 'Item',
      alcance: 'corpo',
      quadrados: 1,
    });
    expect(armaDoAlcanceDoItem('Toque', 'corpo-a-corpo')).toMatchObject({
      alcance: 'corpo',
      quadrados: 1,
    });
    expect(armaDoAlcanceDoItem('Spray', '2-quadrados')).toMatchObject({
      alcance: 'corpo',
      quadrados: 2,
    });
    expect(armaDoAlcanceDoItem('Granada', 'curto')).toMatchObject({
      alcance: 'curto',
      quadrados: 1,
    });
  });

  it('armasDosItens reconhece Taser, ações mistas e maldição fim-da-cena', () => {
    const taser = pronto('Taser');
    const acaoTaser = taser.acoes?.[0];
    if (!acaoTaser) throw new Error('sem ação de taser');
    expect(ehAcaoTaser(acaoTaser)).toBe(true);
    expect(ehAcaoTaser({ tipo: 'alternar', nome: 'Luz' })).toBe(false);
    expect(DT_DO_TASER).toBe(10);

    const comId = armasDosItens([{ id: 't1', ...taser }])[1];
    expect(comId).toMatchObject({
      nome: 'Taser',
      taser: true,
      itemId: 't1',
      consomeCarga: true,
    });

    const semId = armasDosItens([taser])[1];
    expect(semId).toMatchObject({ nome: 'Taser', taser: true });
    expect(semId).not.toHaveProperty('itemId');
    expect(semId).not.toHaveProperty('consomeCarga');

    const hibrido = armasDosItens([
      {
        id: 'h1',
        nome: 'Bastão elétrico',
        descricao: '',
        acoes: [
          {
            tipo: 'atacar',
            nome: 'Golpe',
            pericia: 'luta',
            alcance: 'corpo-a-corpo',
            dano: 'RA+1',
          },
          acaoTaser,
          { tipo: 'alternar', nome: 'Lanterna' },
        ],
      },
    ]);
    expect(hibrido.slice(1).map((a) => a.nome)).toEqual([
      'Bastão elétrico',
      'Bastão elétrico (Choque)',
    ]);

    const faca = pronto('Faca sedenta (Amaldiçoado · Sangue)');
    const armaFaca = armasDosItens([{ id: 'f1', ...faca, ligado: true }])[1];
    expect(armaFaca).toMatchObject({ itemId: 'f1' });
    expect(armaFaca).not.toHaveProperty('consomeCarga');
  });

  it('resolverAtaque com taser acerta sem dano', () => {
    const taser = armasDosItens([{ id: 't1', ...pronto('Taser') }])[1];
    if (!taser) throw new Error('sem taser');
    const r = resolverAtaque({
      reacao: 'nenhuma',
      arma: taser,
      ataque: rolagem(9, 5, 4),
      defesa: null,
    });
    expect(r).toMatchObject({ acertou: true, sofre: 'alvo', dano: 0, calculo: null });
  });
});
