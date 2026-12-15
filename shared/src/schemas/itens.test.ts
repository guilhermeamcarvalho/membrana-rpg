import { describe, expect, it } from 'vitest';
import { ITENS_PRONTOS } from '../regras/itens-prontos.ts';
import {
  esquemaItemDoMestre,
  estruturaDoItem,
  lerDadoDoItem,
  textoDosDadosDoItem,
} from './itens.ts';

describe('dados vinculados ao item', () => {
  it('aceita expressão de dados e RA/RB com bônus, já na forma limpa', () => {
    expect(lerDadoDoItem(' d8 ')).toBe('d8');
    expect(lerDadoDoItem('2D6 + 1')).toBe('2d6+1');
    expect(lerDadoDoItem('ra + 2')).toBe('RA+2');
    expect(lerDadoDoItem('RB')).toBe('RB');
    expect(lerDadoDoItem('RA+0')).toBe('RA');
    expect(() => lerDadoDoItem('espada')).toThrow(/Use um dado/);
  });

  it('o item guarda até 4 dados, cada um com para que serve', () => {
    const lido = esquemaItemDoMestre.safeParse({
      nome: 'Facão',
      dados: [
        { rotulo: 'Teste', expressao: 'd8' },
        { rotulo: 'Dano', expressao: 'ra+2' },
      ],
    });
    expect(lido.success && lido.data.dados).toEqual([
      { rotulo: 'Teste', expressao: 'd8' },
      { rotulo: 'Dano', expressao: 'RA+2' },
    ]);
    expect(lido.success && textoDosDadosDoItem(lido.data.dados)).toBe('Teste: d8 · Dano: RA+2');

    const ruim = esquemaItemDoMestre.safeParse({
      nome: 'Facão',
      dados: [{ rotulo: '', expressao: 'xyz' }],
    });
    expect(ruim.success).toBe(false);
    expect(ruim.error?.issues.map((i) => i.message)).toEqual([
      'Diga para que serve o dado (Teste, Dano...).',
      'Use um dado (d8, 2d6+1) ou a rolagem alta ou baixa com bônus (RA+2, RB).',
    ]);

    const demais = esquemaItemDoMestre.safeParse({
      nome: 'Facão',
      dados: Array.from({ length: 5 }, () => ({ rotulo: 'Dano', expressao: 'd6' })),
    });
    expect(demais.error?.issues[0]?.message).toBe('No máximo 4 dados por item.');
  });
});

describe('estrutura do item: ações, cargas, passivo e maldição (issue 239)', () => {
  const mensagens = (valor: unknown) => {
    const r = esquemaItemDoMestre.safeParse(valor);
    return r.success
      ? []
      : r.error.issues.map((i) => ({ campo: i.path.join('.'), msg: i.message }));
  };

  it('todo o catálogo pronto é válido, sem perder nada ao ler', () => {
    for (const item of ITENS_PRONTOS) {
      const lido = esquemaItemDoMestre.parse(item);
      expect(lido).toEqual(item);
    }
  });

  it('os itens de efeito do livro têm a estrutura que a mesa usa', () => {
    const porNome = (nome: string) => ITENS_PRONTOS.find((i) => i.nome.startsWith(nome));
    const armas = ITENS_PRONTOS.filter((i) => i.categoria === 'Armas');
    expect(armas.every((a) => a.acoes?.some((acao) => acao.tipo === 'atacar'))).toBe(true);
    const cura = ITENS_PRONTOS.filter((i) => i.categoria === 'Cura');
    expect(cura.every((c) => c.acoes?.[0]?.tipo === 'curar' && c.cargas)).toBe(true);
    const protecoes = ITENS_PRONTOS.filter((i) => i.categoria === 'Proteções');
    expect(protecoes.every((p) => p.passivo)).toBe(true);
    expect(porNome('Lanterna')?.passivo?.luzQuadrados).toBe(6);
    expect(porNome('Fuzil de assalto')?.acoes?.map((a) => a.nome)).toEqual(['Tiro', 'Rajada']);
    expect(porNome('Granada de fragmentação')?.acoes?.[0]).toMatchObject({
      tipo: 'efeito',
      dano: '3d6',
      resistencia: { periciaId: 'acrobacia', dt: 10, metade: true },
    });
    expect(porNome('Faca sedenta')?.maldicao?.gatilho).toBe('fim-da-cena');
    expect(porNome('Lente da verdade')?.maldicao).toMatchObject({ periciaId: 'disciplina', dt: 7 });
  });

  it('o dano de ataque é RA/RB e a cura diz quanto recupera (menos acordar)', () => {
    const atacar = { tipo: 'atacar', nome: 'Golpe', pericia: 'luta', alcance: 'corpo-a-corpo' };
    expect(mensagens({ nome: 'Clava', acoes: [{ ...atacar, dano: 'ra + 2' }] })).toEqual([]);
    expect(mensagens({ nome: 'Clava', acoes: [{ ...atacar, dano: '2d6' }] })).toEqual([
      { campo: 'acoes.0.dano', msg: 'O dano de um ataque é RA ou RB, com bônus (RA+2).' },
    ]);
    expect(
      mensagens({
        nome: 'Pomada',
        acoes: [{ tipo: 'curar', nome: 'Aplicar', recurso: 'pv', alvo: 'si' }],
      }),
    ).toEqual([{ campo: 'acoes.0.formula', msg: 'Diga quanto a cura recupera (d6+2).' }]);
    expect(
      mensagens({
        nome: 'Adrenalina',
        acoes: [{ tipo: 'curar', nome: 'Injetar', recurso: 'acordar', alvo: 'aliado' }],
      }),
    ).toEqual([]);
    expect(mensagens({ nome: 'X', acoes: [{ tipo: 'voar', nome: 'Voo' }] })[0]?.msg).toBe(
      'Escolha o tipo da ação.',
    );
  });

  it('limites: até 4 ações e cargas sem passar do máximo', () => {
    const rolar = { tipo: 'rolar', nome: 'Bônus', expressao: 'd4' };
    expect(mensagens({ nome: 'X', acoes: Array.from({ length: 5 }, () => rolar) })).toEqual([
      { campo: 'acoes', msg: 'No máximo 4 ações por item.' },
    ]);
    expect(mensagens({ nome: 'X', cargas: { atual: 3, maxima: 2 } })).toEqual([
      { campo: 'cargas.atual', msg: 'As cargas não passam do máximo.' },
    ]);
  });

  it('estruturaDoItem copia só o que o item tem', () => {
    expect(estruturaDoItem({ acoes: [], passivo: { protecao: 1 } })).toEqual({
      passivo: { protecao: 1 },
    });
    expect(estruturaDoItem({})).toEqual({});
  });
});
