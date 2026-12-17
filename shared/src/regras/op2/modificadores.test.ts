import { describe, expect, it } from 'vitest';
import { ErroDeRegra } from '../dados.ts';
import { fichaDoDavi } from './exemplos.ts';
import { maximosDeRecursos, montarTeste, passosDaAjuda, pvDaCascaGrossa } from './ficha.ts';
import {
  aplicarModificador,
  ehHabilidadePassiva,
  EM_POSICAO,
  FOCO_MENTAL,
  FOLEGO,
  GAMBIARRA,
  habilidadesDaFicha,
  LINGUA_DE_PRATA,
  MAO_LEVE,
  type Habilidade,
} from './modificadores.ts';
import { adicionarModificador, fimDaCena } from './passos.ts';

function erroDe(fn: () => unknown): ErroDeRegra {
  try {
    fn();
  } catch (e) {
    if (e instanceof ErroDeRegra) return e;
    throw e;
  }
  throw new Error('não lançou');
}

const maquinas = () => montarTeste(fichaDoDavi(), 'maquinas');

describe('Gambiarra (Técnico)', () => {
  it('é a habilidade do Davi, pela ocupação (Técnico ou alias Mecânico)', () => {
    expect(habilidadesDaFicha(fichaDoDavi()).map((h) => h.id)).toEqual(['gambiarra']);
    expect(habilidadesDaFicha({ ...fichaDoDavi(), ocupacao: ' tecnico ' })).toHaveLength(1);
    expect(habilidadesDaFicha({ ...fichaDoDavi(), ocupacao: ' mecanico ' })).toHaveLength(1);
    expect(habilidadesDaFicha({ ...fichaDoDavi(), ocupacao: 'Jornalista' })).toEqual([]);
  });

  it('soma um d4 dourado sem gastar PV nem limite por cena', () => {
    const davi = fichaDoDavi();
    const { ficha, teste } = aplicarModificador(davi, maquinas(), GAMBIARRA);
    expect(ficha.pv).toBe(davi.pv);
    expect(ficha.usadasNaCena).toEqual([]);
    expect(teste.extras).toEqual([{ tipo: 'd4', origem: 'Gambiarra' }]);
  });

  it('vale em Tecnologia também, mas Gambiarra em Luta é recusada', () => {
    expect(() =>
      aplicarModificador(fichaDoDavi(), montarTeste(fichaDoDavi(), 'tecnologia'), GAMBIARRA),
    ).not.toThrow();
    const e = erroDe(() =>
      aplicarModificador(fichaDoDavi(), montarTeste(fichaDoDavi(), 'luta'), GAMBIARRA),
    );
    expect([e.campo, e.message]).toEqual([
      'periciaId',
      'Gambiarra só vale em Máquinas ou Tecnologia.',
    ]);
  });

  it('teste sem perícia (como uma rolagem solta) também é recusado', () => {
    const { atributo, pericia, extras, dt } = maquinas();
    const semPericia = { atributo, pericia, extras, dt };
    expect(erroDe(() => aplicarModificador(fichaDoDavi(), semPericia, GAMBIARRA)).campo).toBe(
      'periciaId',
    );
  });

  it('habilidade 1 por cena (Em posição do Soldado) recusa segunda vez até o fim da cena', () => {
    const soldado = { ...fichaDoDavi(), ocupacao: 'Soldado' };
    const luta = montarTeste(soldado, 'luta');
    const primeira = aplicarModificador(soldado, luta, EM_POSICAO);
    expect(primeira.ficha.usadasNaCena).toEqual(['em-posicao']);
    const e = erroDe(() => aplicarModificador(primeira.ficha, luta, EM_POSICAO));
    expect(e.message).toBe('Em posição já foi usada nesta cena.');
    expect(() => aplicarModificador(fimDaCena(primeira.ficha), luta, EM_POSICAO)).not.toThrow();
  });

  it('custo em PD (Foco mental do Acadêmico) recusa sem saldo suficiente', () => {
    const academico = { ...fichaDoDavi(), ocupacao: 'Acadêmico', pd: 1 };
    const e = erroDe(() =>
      aplicarModificador(academico, montarTeste(academico, 'pesquisa'), FOCO_MENTAL),
    );
    expect([e.campo, e.message]).toEqual(['pd', 'Foco mental custa 2 PD, e só há 1.']);
  });

  it('quem não é Técnico não usa Gambiarra', () => {
    const jornalista = { ...fichaDoDavi(), ocupacao: 'Jornalista' };
    expect(erroDe(() => aplicarModificador(jornalista, maquinas(), GAMBIARRA)).message).toBe(
      'Gambiarra é uma habilidade de Técnico.',
    );
  });

  it('teste já com dois bônus não recebe um terceiro', () => {
    const cheio = {
      ...maquinas(),
      extras: [
        { tipo: 'd4' as const, origem: 'a' },
        { tipo: 'd4' as const, origem: 'b' },
      ],
    };
    expect(erroDe(() => aplicarModificador(fichaDoDavi(), cheio, GAMBIARRA)).campo).toBe('extras');
  });
});

describe('a mesma estrutura serve para outras habilidades', () => {
  // Foco mental (Cientista), provisória: num teste mental, gaste 2 PD para receber +d4. Sem limite.
  const focoMental: Habilidade = {
    id: 'foco-mental',
    nome: 'Foco mental',
    dado: 'd4',
    pericias: ['pesquisa'],
    custo: { pd: 2 },
    limite: null,
    de: { perfil: 'analista' },
  };
  const analista = () => ({ ...fichaDoDavi(), perfil: 'analista' as const });
  const pesquisa = () => montarTeste(analista(), 'pesquisa');

  it('habilidade de perfil, paga em PD e sem limite por cena', () => {
    const base = analista();
    const uma = aplicarModificador(base, pesquisa(), focoMental);
    const duas = aplicarModificador(uma.ficha, pesquisa(), focoMental);
    expect([uma.ficha.pd, duas.ficha.pd]).toEqual([base.pd - 2, base.pd - 4]);
    expect(duas.ficha.usadasNaCena).toEqual([]);
  });

  it('mensagens: perfil errado, perícia única e PD insuficiente', () => {
    expect(erroDe(() => aplicarModificador(fichaDoDavi(), pesquisa(), focoMental)).message).toBe(
      'Foco mental é uma habilidade do perfil analista.',
    );
    expect(
      erroDe(() => aplicarModificador(analista(), montarTeste(analista(), 'luta'), focoMental))
        .message,
    ).toBe('Foco mental só vale em Pesquisa.');
    expect(
      erroDe(() => aplicarModificador({ ...analista(), pd: 1 }, pesquisa(), focoMental)).campo,
    ).toBe('pd');

    const esforco: Habilidade = { ...focoMental, nome: 'Esforço', custo: { pv: 2 } };
    expect(
      erroDe(() => aplicarModificador({ ...analista(), pv: 1 }, pesquisa(), esforco)).message,
    ).toBe('Esforço custa 2 PV, e só há 1.');
  });
});

describe('montarTeste e recursos (exemplos das regras)', () => {
  it('Máquinas do Davi: Mente d6 + Máquinas d10, sem DT até o mestre definir', () => {
    expect(maquinas()).toEqual({
      atributo: 'd6',
      pericia: 'd10',
      extras: [],
      dt: null,
      periciaId: 'maquinas',
    });
  });

  it('a Ajuda sobe o dado da perícia; a DT pode vir do mestre', () => {
    expect(montarTeste(fichaDoDavi(), 'maquinas', { ajuda: 1, dt: 10 })).toMatchObject({
      pericia: 'd12',
      dt: 10,
    });
  });

  it('o teste usa o dado com os modificadores da cena (Machucado tira um passo de Físico)', () => {
    const machucado = adicionarModificador(fichaDoDavi(), {
      alvo: 'fisico',
      passos: -1,
      origem: 'Machucado',
      duracao: 'cena',
    });
    expect(montarTeste(machucado, 'luta').atributo).toBe('d6');
  });

  it('PV = 8 + máximo de Físico; PD = 28 - PV no nível 1', () => {
    expect(maximosDeRecursos(fichaDoDavi().atributos)).toEqual({ pvMax: 16, pdMax: 12 });
    expect(maximosDeRecursos({ fisico: 'd6', mente: 'd8', emocao: 'd8' })).toEqual({
      pvMax: 14,
      pdMax: 14,
    });
    expect(maximosDeRecursos({ fisico: 'd12', mente: 'd4', emocao: 'd4' })).toEqual({
      pvMax: 20,
      pdMax: 8,
    });
  });

  it('cada nível acima do 1 dá +2 em PV ou em PD, à escolha; quem transcende não ganha (Cap. 5)', () => {
    const d6 = { fisico: 'd6', mente: 'd8', emocao: 'd8' } as const; // PV 14 e PD 14 no nível 1.
    // Sem escolha, os +2 vão para o PD.
    expect(maximosDeRecursos(d6, { nivel: 3 })).toEqual({ pvMax: 14, pdMax: 18 });
    expect(maximosDeRecursos(d6, { nivel: 3, ganhosEmPv: 1 })).toEqual({ pvMax: 16, pdMax: 16 });
    expect(maximosDeRecursos(d6, { nivel: 3, ganhosEmPv: 2 })).toEqual({ pvMax: 18, pdMax: 14 });
    // Escolha a mais que os níveis não conta.
    expect(maximosDeRecursos(d6, { nivel: 3, ganhosEmPv: 5 })).toEqual({ pvMax: 18, pdMax: 14 });
    // NEX 1 no nível 3: transcendeu uma vez, então só um nível dá os +2.
    expect(maximosDeRecursos(d6, { nivel: 3, ganhosEmPv: 2, nex: 1 })).toEqual({
      pvMax: 16,
      pdMax: 14,
    });
    // NEX maior que os níveis: nenhum ganho, nunca negativo.
    expect(maximosDeRecursos(d6, { nivel: 2, nex: 4 })).toEqual({ pvMax: 14, pdMax: 14 });
    // O Ocultista começa com NEX 1: esse não é transcender. −2 PD de partida.
    expect(maximosDeRecursos(d6, { nivel: 2, ocupacao: 'Ocultista', nex: 1 })).toEqual({
      pvMax: 14,
      pdMax: 14,
    });
    expect(maximosDeRecursos(d6, { nivel: 2, ocupacao: 'Ocultista' })).toEqual({
      pvMax: 14,
      pdMax: 14,
    });
  });

  it('Casca grossa (Tropa de choque, Cap. 5): +4 PV no nível 4 e +1 por nível acima', () => {
    expect(pvDaCascaGrossa('tropa-de-choque', 3)).toBe(0);
    expect(pvDaCascaGrossa('tropa-de-choque', 4)).toBe(4);
    expect(pvDaCascaGrossa('tropa-de-choque', 10)).toBe(10);
    expect(pvDaCascaGrossa('insistente', 10)).toBe(0);
    expect(pvDaCascaGrossa(null, 10)).toBe(0);
    const d6 = { fisico: 'd6', mente: 'd8', emocao: 'd8' } as const; // PV 14 no nível 1.
    expect(maximosDeRecursos(d6, { nivel: 5, caminho: 'tropa-de-choque' })).toEqual({
      pvMax: 19,
      pdMax: 22,
    });
    expect(maximosDeRecursos(d6, { nivel: 5, caminho: 'insistente' }).pvMax).toBe(14);
  });

  it('a Ajuda vem da perícia de quem ajuda: d4 não ajuda; d6–d8, +1 passo; d10–d12, +2 (Cap. 4)', () => {
    expect(passosDaAjuda('d4')).toBeNull();
    expect(passosDaAjuda('d6')).toBe(1);
    expect(passosDaAjuda('d8')).toBe(1);
    expect(passosDaAjuda('d10')).toBe(2);
    expect(passosDaAjuda('d12')).toBe(2);
    // Luta d8 de quem recebe: os passos não dependem dela.
    expect(montarTeste(fichaDoDavi(), 'luta', { ajuda: 1 }).pericia).toBe('d10');
    expect(montarTeste(fichaDoDavi(), 'luta', { ajuda: 2 }).pericia).toBe('d12');
    expect(montarTeste(fichaDoDavi(), 'luta', { ajuda: null }).pericia).toBe('d8');
  });

  it('ehHabilidadePassiva identifica apenas habilidades sem custo, sem limite e sem condição', () => {
    expect(ehHabilidadePassiva(LINGUA_DE_PRATA)).toBe(true);
    expect(ehHabilidadePassiva(MAO_LEVE)).toBe(true);
    expect(ehHabilidadePassiva(GAMBIARRA)).toBe(true);
    expect(ehHabilidadePassiva(FOCO_MENTAL)).toBe(false);
    expect(ehHabilidadePassiva(EM_POSICAO)).toBe(false);
    expect(ehHabilidadePassiva(FOLEGO)).toBe(false);
    expect(ehHabilidadePassiva({ ...GAMBIARRA, custo: { pv: 1 } })).toBe(false);
  });
});
