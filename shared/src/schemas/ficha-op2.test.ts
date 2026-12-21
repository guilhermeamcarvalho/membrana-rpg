import { describe, expect, it } from 'vitest';
import { fichaDoDavi } from '../regras/op2/exemplos.ts';
import { PERICIAS_OP2 } from '../regras/op2/pericias.ts';
import { ITENS_PRONTOS } from '../regras/itens-prontos.ts';
import {
  esquemaFichaOp2,
  migrarFicha,
  VERSAO_DA_FICHA_OP2,
  type ItemDaFicha,
} from './ficha-op2.ts';

const erros = (valor: unknown) => {
  const r = esquemaFichaOp2.safeParse(valor);
  return r.success ? [] : r.error.issues.map((i) => ({ campo: i.path.join('.'), msg: i.message }));
};

describe('schema da ficha de Ordem Paranormal', () => {
  it('a ficha do Davi (protótipo) é válida', () => {
    expect(esquemaFichaOp2.parse(fichaDoDavi())).toEqual(fichaDoDavi());
  });

  it('tem as 20 perícias, nem mais nem menos', () => {
    expect(Object.keys(fichaDoDavi().pericias).sort()).toEqual(
      PERICIAS_OP2.map((p) => p.id).sort(),
    );
    const semMaquinas = Object.fromEntries(
      Object.entries(fichaDoDavi().pericias).filter(([id]) => id !== 'maquinas'),
    );
    expect(erros({ ...fichaDoDavi(), pericias: semMaquinas })[0]?.campo).toBe('pericias.maquinas');
  });

  it('recusa campo a mais, em qualquer nível (o "res" repetido do protótipo)', () => {
    expect(erros({ ...fichaDoDavi(), res: 3 })[0]?.msg).toMatch(/res/);
    expect(
      erros({ ...fichaDoDavi(), atributos: { ...fichaDoDavi().atributos, res: 'd6' } }),
    ).not.toEqual([]);
    expect(
      erros({ ...fichaDoDavi(), pericias: { ...fichaDoDavi().pericias, culinaria: 'd6' } }),
    ).not.toEqual([]);
    const item = { id: 'x', nome: 'Faca', descricao: '', peso: 1 };
    expect(erros({ ...fichaDoDavi(), itens: [item] })).not.toEqual([]);
  });

  it('itens antigos continuam válidos; os novos guardam dados, cargas, ações e passivo', () => {
    const antigo = { id: 'faca', nome: 'Faca', descricao: 'Dano: RA+1', espacos: 1 };
    expect(erros({ ...fichaDoDavi(), itens: [antigo] })).toEqual([]);
    const novo = {
      id: 'kit',
      nome: 'Kit de primeiros socorros',
      descricao: '',
      espacos: 1,
      categoria: 'Cura',
      dados: [{ rotulo: 'Cura', expressao: 'd6+2' }],
      equipado: false,
      cargas: { atual: 1, maxima: 1, recarga: 'consumivel' },
      acoes: [{ tipo: 'curar', nome: 'Socorrer', recurso: 'pv', formula: 'd6+2', alvo: 'aliado' }],
    };
    const lida = esquemaFichaOp2.parse({ ...fichaDoDavi(), itens: [novo] });
    expect(lida.itens[0]).toEqual(novo);
    expect(
      erros({ ...fichaDoDavi(), itens: [{ ...novo, cargas: { atual: 2, maxima: 1 } }] }),
    ).toEqual([{ campo: 'itens.0.cargas.atual', msg: 'As cargas não passam do máximo.' }]);
  });

  it('PV acima do máximo e PD negativo são recusados, no campo certo', () => {
    const davi = fichaDoDavi();
    expect(erros({ ...davi, pv: davi.pvMax + 1 })).toEqual([
      { campo: 'pv', msg: 'O PV não pode passar do máximo.' },
    ]);
    expect(erros({ ...davi, pd: davi.pdMax + 1 })).toEqual([
      { campo: 'pd', msg: 'O PD não pode passar do máximo.' },
    ]);
    expect(erros({ ...davi, pd: -1 })).toEqual([
      { campo: 'pd', msg: 'O PD não pode ser menor que 0.' },
    ]);
  });

  it('os níveis com +2 em PV não passam dos níveis acima do 1; ficha antiga fica com 0', () => {
    const davi = fichaDoDavi(); // nível 2: um nível acima do 1.
    expect(erros({ ...davi, ganhosEmPv: 1 })).toEqual([]);
    expect(erros({ ...davi, ganhosEmPv: 2 })).toEqual([
      {
        campo: 'ganhosEmPv',
        msg: 'Os níveis com +2 em PV não podem passar dos níveis acima do 1.',
      },
    ]);
    const antiga: Record<string, unknown> = { ...davi };
    delete antiga['ganhosEmPv'];
    expect(esquemaFichaOp2.parse(antiga).ganhosEmPv).toBe(0);
  });

  it('dados só de d4 a d12; Ímpeto de 0 a 4; perfil conhecido', () => {
    expect(
      erros({ ...fichaDoDavi(), atributos: { fisico: 'd20', mente: 'd6', emocao: 'd6' } }),
    ).not.toEqual([]);
    expect(erros({ ...fichaDoDavi(), impeto: 5 })[0]?.campo).toBe('impeto');
    expect(erros({ ...fichaDoDavi(), perfil: 'mago' })[0]?.msg).toBe(
      'Escolha Executor, Analista ou Vigilante.',
    );
    expect(erros({ ...fichaDoDavi(), nivel: 1.5 })[0]?.msg).toBe(
      'O nível precisa ser um número inteiro.',
    );
  });

  it('só o Executor sobe atributo com a barra; itens não repetem o id', () => {
    expect(erros({ ...fichaDoDavi(), perfil: 'executor', impetoAtributo: 'forca' })[0]?.campo).toBe(
      'impetoAtributo',
    );
    expect(erros({ ...fichaDoDavi(), perfil: 'analista', impetoAtributo: 'mente' })[0]?.campo).toBe(
      'impetoAtributo',
    );
    expect(
      erros({ ...fichaDoDavi(), perfil: 'vigilante', impetoAtributo: 'fisico' })[0]?.campo,
    ).toBe('impetoAtributo');
    const item = { id: 'a', nome: 'Faca', descricao: '' };
    expect(erros({ ...fichaDoDavi(), itens: [item, item] })[0]?.campo).toBe('itens');
  });

  it('o caminho de perfil é um dos três do perfil, ou nenhum (Cap. 5)', () => {
    expect(erros({ ...fichaDoDavi(), caminho: 'insistente' })).toEqual([]);
    expect(erros({ ...fichaDoDavi(), caminho: 'sentinela' })).toEqual([
      { campo: 'caminho', msg: 'Esse caminho é de outro perfil.' },
    ]);
    expect(erros({ ...fichaDoDavi(), caminho: 'corpo-de-ferro' })[0]?.campo).toBe('caminho');
    // A ficha de antes, sem o campo, fica sem caminho; a barra já cheia em 4 continua válida.
    const antiga: Record<string, unknown> = { ...fichaDoDavi(), nivel: 7, impeto: 4 };
    delete antiga.caminho;
    expect(esquemaFichaOp2.parse(antiga).caminho).toBeNull();
  });

  it('modificador temporário precisa de origem e de pelo menos um passo', () => {
    const mod = { alvo: 'fisico', passos: -1, origem: 'Machucado', duracao: 'cena' };
    expect(erros({ ...fichaDoDavi(), modificadores: [mod] })).toEqual([]);
    expect(erros({ ...fichaDoDavi(), modificadores: [{ ...mod, passos: 0 }] })[0]?.msg).toBe(
      'Um modificador muda pelo menos um passo.',
    );
    expect(erros({ ...fichaDoDavi(), modificadores: [{ ...mod, origem: ' ' }] })).not.toEqual([]);
  });
});

describe('migrarFicha', () => {
  it('versão atual: valida e devolve', () => {
    expect(migrarFicha(JSON.parse(JSON.stringify(fichaDoDavi())))).toEqual(fichaDoDavi());
  });

  it('da versão 1: as armas vão para as mãos, até as duas encherem (Cap. 3)', () => {
    const pronto = (nome: string, id: string, extra: Partial<ItemDaFicha> = {}): ItemDaFicha => {
      const item = ITENS_PRONTOS.find((i) => i.nome === nome);
      if (!item) throw new Error(`sem ${nome}`);
      return { id, ...item, ...extra };
    };
    const v1 = {
      ...fichaDoDavi(),
      versao: 1,
      itens: [
        pronto('Lanterna', 'lanterna', { equipado: true }),
        pronto('Kit de primeiros socorros', 'kit'),
        pronto('Faca sedenta (Amaldiçoado · Sangue)', 'sedenta'),
        pronto('Pistola / Revólver', 'pistola'),
        pronto('Fuzil de assalto', 'fuzil'),
        pronto('Colete leve', 'colete'),
      ],
    };
    const migrada = migrarFicha(JSON.parse(JSON.stringify(v1)));
    expect(migrada.versao).toBe(VERSAO_DA_FICHA_OP2);
    const nasMaos = migrada.itens.filter((i) => i.equipado === true).map((i) => i.id);
    // A lanterna já ocupava uma mão; a pistola fica com a outra; o fuzil (duas mãos) não cabe; a
    // faca amaldiçoada sem ligação e o que não é arma (kit, colete) não mudam.
    expect(nasMaos).toEqual(['lanterna', 'pistola']);
    // Uma vez na versão 2, a ficha não migra de novo: a arma guardada fica guardada.
    const guardou = {
      ...migrada,
      itens: migrada.itens.map((i) => (i.id === 'pistola' ? { ...i, equipado: false } : i)),
    };
    expect(migrarFicha(guardou).itens.find((i) => i.id === 'pistola')?.equipado).toBe(false);
  });

  it('versão desconhecida ou ausente é recusada', () => {
    expect(() => migrarFicha({ ...fichaDoDavi(), versao: 3 })).toThrow(
      'Versão de ficha desconhecida: 3',
    );
    expect(() => migrarFicha({ nome: 'x' })).toThrow('Versão de ficha desconhecida: nenhuma');
    expect(() => migrarFicha(null)).toThrow('nenhuma');
  });

  it('ficha da versão atual com erro continua sendo recusada', () => {
    expect(() => migrarFicha({ ...fichaDoDavi(), pv: 99 })).toThrow();
  });
});
