import { describe, expect, it } from 'vitest';
import type { FichaOp2, ItemDaFicha } from '../../schemas/ficha-op2.ts';
import { ITENS_PRONTOS } from '../itens-prontos.ts';
import { protecaoDosItens } from './ataque.ts';
import {
  espacosDeItens,
  estadoDaCarga,
  itemVestido,
  MAX_VESTIDOS,
  quadradosPelaCarga,
  textoDaCarga,
  vestidosEquipados,
} from './carga.ts';
import { fichaDoDavi } from './exemplos.ts';
import { passivosAtivos } from './itens.ts';
import { dadoEfetivo } from './passos.ts';

/** A Davi (Físico d8: 13 espaços) carregando `espacos` espaços num item só. */
const carregando = (espacos: number): FichaOp2 => ({
  ...fichaDoDavi(),
  itens: [{ id: 'saco', nome: 'Saco', descricao: '', espacos }],
});

const roupa = (id: string, protecao: number, equipado = true): ItemDaFicha => ({
  id,
  nome: id,
  descricao: '',
  espacos: 1,
  vestido: true,
  equipado,
  passivo: { protecao },
});

describe('carga (Cap. 3, "Carga e uso")', () => {
  it('até o limite, normal; acima, sobrecarregado; acima do dobro, não sai do lugar', () => {
    expect(espacosDeItens(fichaDoDavi().atributos)).toBe(13);
    expect(estadoDaCarga(carregando(13))).toBe('normal');
    expect(estadoDaCarga(carregando(14))).toBe('sobrecarregado');
    expect(estadoDaCarga(carregando(26))).toBe('sobrecarregado');
    expect(estadoDaCarga(carregando(27))).toBe('imobilizado');
  });

  it('o movimento e o aviso de cada estado', () => {
    expect(quadradosPelaCarga('normal')).toBeNull();
    expect(quadradosPelaCarga('sobrecarregado')).toBe(4);
    expect(quadradosPelaCarga('imobilizado')).toBe(0);
    expect(textoDaCarga('normal')).toBeNull();
    expect(textoDaCarga('sobrecarregado')).toBe(
      'Sobrecarregado: −1 passo em Físico; anda até 4 quadrados.',
    );
    expect(textoDaCarga('imobilizado')).toBe('Carga acima do dobro do limite: não sai do lugar.');
  });

  it('sobrecarregado, o Físico desce 1 passo; os outros dados, não', () => {
    expect(dadoEfetivo(carregando(13), 'fisico')).toBe('d8');
    expect(dadoEfetivo(carregando(14), 'fisico')).toBe('d6');
    expect(dadoEfetivo(carregando(14), 'mente')).toBe('d6');
    expect(dadoEfetivo(carregando(14), 'luta')).toBe('d8');
  });
});

describe('itens vestidos (Cap. 3, "Mãos e itens vestidos")', () => {
  it('a marca decide; sem ela, a proteção que não é escudo se veste', () => {
    expect(itemVestido({ vestido: true })).toBe(true);
    expect(itemVestido({ vestido: false, passivo: { protecao: 2 } })).toBe(false);
    expect(itemVestido({ passivo: { protecao: 2 } })).toBe(true);
    expect(itemVestido({ passivo: { protecao: 1, escudo: true } })).toBe(false);
    expect(itemVestido({ passivo: { luzQuadrados: 6 } })).toBe(false);
    expect(itemVestido({})).toBe(false);
  });

  it('o catálogo marca proteções, roupas e óculos; o escudo é empunhado', () => {
    const vestido = (nome: string) => itemVestido(ITENS_PRONTOS.find((i) => i.nome === nome) ?? {});
    expect(vestido('Colete leve')).toBe(true);
    expect(vestido('Vestimenta')).toBe(true);
    expect(vestido('Óculos de visão térmica')).toBe(true);
    expect(vestido('Escudo')).toBe(false);
    expect(vestido('Lanterna')).toBe(false);
  });

  it('só os 4 primeiros vestidos dão benefício', () => {
    const itens = [
      roupa('a', 1),
      roupa('b', 1),
      roupa('guardada', 3, false),
      roupa('c', 1),
      roupa('d', 1),
      roupa('quinta', 3),
    ];
    expect(vestidosEquipados(itens)).toBe(MAX_VESTIDOS + 1);
    expect(passivosAtivos(itens)).toMatchObject({ protecao: 1, itens: ['a', 'b', 'c', 'd'] });
    expect(protecaoDosItens(itens.map((i) => ({ ...i, descricao: '' })))).toEqual({
      protecao: 1,
      escudo: false,
    });
    // Com uma a menos, a quinta entra.
    const quatro = itens.filter((i) => i.id !== 'a');
    expect(passivosAtivos(quatro).protecao).toBe(3);
    expect(protecaoDosItens(quatro).protecao).toBe(3);
  });

  it('o que não se veste (arma, escudo) não conta no limite', () => {
    const escudo: ItemDaFicha = {
      id: 'escudo',
      nome: 'Escudo',
      descricao: '',
      espacos: 2,
      equipado: true,
      passivo: { escudo: true },
    };
    const itens = [roupa('a', 1), roupa('b', 1), roupa('c', 1), roupa('d', 2), escudo];
    expect(vestidosEquipados(itens)).toBe(4);
    expect(passivosAtivos(itens)).toMatchObject({ protecao: 2, escudo: true });
  });
});
