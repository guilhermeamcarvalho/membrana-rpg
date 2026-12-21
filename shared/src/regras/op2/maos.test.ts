// Mãos e itens vestidos (Cap. 3): o jeito de carregar de cada item do catálogo, as duas mãos, os 4
// vestidos e o que só se usa nas mãos.
import { describe, expect, it } from 'vitest';
import type { ItemDaFicha } from '../../schemas/ficha-op2.ts';
import { ITENS_PRONTOS } from '../itens-prontos.ts';
import { armasDosItens, empunhaArmaPesada } from './ataque.ts';
import { passivosAtivos } from './itens.ts';
import {
  itemNasMaos,
  itemNoCorpo,
  jeitoDeCarregar,
  maosDoItem,
  maosOcupadas,
  passivoValendo,
  prontoParaUsar,
  recusaParaEquipar,
  verboDeEquipar,
} from './maos.ts';

function pronto(nome: string, extra: Partial<ItemDaFicha> = {}): ItemDaFicha {
  const item = ITENS_PRONTOS.find((i) => i.nome === nome);
  if (!item) throw new Error(`sem ${nome}`);
  return { id: nome, ...item, ...extra };
}

describe('o jeito de carregar (Cap. 3)', () => {
  it('armas, escudo, luz e utensílio se empunham; proteções e óculos se vestem; o resto vai na mochila', () => {
    const jeitos = (nomes: string[]) => nomes.map((n) => jeitoDeCarregar(pronto(n)));
    expect(
      jeitos([
        'Pistola / Revólver',
        'Fuzil de assalto',
        'Taser',
        'Escudo',
        'Lanterna',
        'Isqueiro',
        'Celular',
        'Utensílio',
        'Lente da verdade (Amaldiçoado · Conhecimento)',
      ]),
    ).toEqual(Array(9).fill('empunhar'));
    expect(
      jeitos(['Jaqueta de couro', 'Colete leve', 'Óculos de visão térmica', 'Vestimenta']),
    ).toEqual(Array(4).fill('vestir'));
    expect(
      jeitos([
        'Kit de primeiros socorros',
        'Granada de fragmentação',
        'Spray de pimenta',
        'Kit de perícia',
        'Bandoleira',
      ]),
    ).toEqual(Array(5).fill('carregar'));
  });

  it('itens de antes: o dano escrito faz arma; "não é vestido" marcado à mão faz empunhar', () => {
    expect(jeitoDeCarregar({ nome: 'Revólver velho', descricao: 'Dano: RA+3' })).toBe('empunhar');
    expect(jeitoDeCarregar({ nome: 'Bilhete', descricao: 'Um bilhete.' })).toBe('carregar');
    expect(jeitoDeCarregar({ nome: 'Escudo de madeira' })).toBe('empunhar');
    expect(jeitoDeCarregar({ nome: 'Jaqueta', passivo: { protecao: 1 }, vestido: false })).toBe(
      'empunhar',
    );
  });

  it('o verbo do botão segue o jeito e onde o item está', () => {
    expect(verboDeEquipar(pronto('Pistola / Revólver'))).toBe('Sacar');
    expect(verboDeEquipar(pronto('Pistola / Revólver', { equipado: true }))).toBe('Guardar');
    expect(verboDeEquipar(pronto('Colete leve'))).toBe('Vestir');
    expect(verboDeEquipar(pronto('Colete leve', { equipado: true }))).toBe('Tirar');
    expect(verboDeEquipar(pronto('Kit de primeiros socorros'))).toBeNull();
  });
});

describe('as duas mãos e os 4 vestidos', () => {
  const pistola = pronto('Pistola / Revólver', { id: 'pistola', equipado: true });
  const lanterna = pronto('Lanterna', { id: 'lanterna', equipado: true });
  const fuzil = pronto('Fuzil de assalto', { id: 'fuzil' });

  it('a arma de "Duas mãos" ocupa as duas; o resto, uma', () => {
    expect(maosDoItem(fuzil)).toBe(2);
    expect(maosDoItem(pistola)).toBe(1);
    expect(maosDoItem({ descricao: 'Dano: RA+4 · Duas mãos, Barulho' })).toBe(2);
    expect(maosDoItem({})).toBe(1);
    expect(maosOcupadas([pistola, lanterna, fuzil])).toBe(2);
    expect(itemNasMaos(pistola)).toBe(true);
    expect(itemNasMaos(fuzil)).toBe(false);
    // O "equipado" antigo de um item da mochila não o põe nas mãos nem no corpo.
    const kit = pronto('Kit de primeiros socorros', { equipado: true });
    expect(itemNasMaos(kit) || itemNoCorpo(kit)).toBe(false);
  });

  it('sacar com as mãos cheias é recusado, dizendo o que guardar; guardar sempre dá', () => {
    expect(recusaParaEquipar([pistola, fuzil], fuzil)).toBe(
      'Mãos ocupadas: guarde Pistola / Revólver antes.',
    );
    const faca = pronto('Faca / Canivete (Leve)', { id: 'faca' });
    expect(recusaParaEquipar([pistola, faca], faca)).toBeNull();
    expect(recusaParaEquipar([pistola, lanterna, faca], faca)).toBe(
      'Mãos ocupadas: guarde Pistola / Revólver ou Lanterna antes.',
    );
    expect(recusaParaEquipar([pistola, lanterna], pistola)).toBeNull();
  });

  it('o 5º vestido é recusado; o que vai na mochila não se equipa', () => {
    const roupas = Array.from({ length: 4 }, (_, i) =>
      pronto('Jaqueta de couro', { id: `j${String(i)}`, equipado: true }),
    );
    const colete = pronto('Colete leve', { id: 'colete' });
    expect(recusaParaEquipar([...roupas, colete], colete)).toBe(
      'Você já veste 4 itens: tire um antes.',
    );
    expect(recusaParaEquipar([...roupas.slice(1), colete], colete)).toBeNull();
    const kit = pronto('Kit de primeiros socorros', { id: 'kit' });
    expect(recusaParaEquipar([kit], kit)).toBe(
      'Kit de primeiros socorros não se empunha nem se veste: fica na mochila.',
    );
  });
});

describe('o que só se usa nas mãos', () => {
  it('a arma na mochila não está pronta nem entra no combate; nas mãos, entra', () => {
    const fuzil = pronto('Fuzil de assalto');
    expect(prontoParaUsar(fuzil)).toBe(false);
    expect(armasDosItens([fuzil]).map((a) => a.nome)).toEqual(['Desarmado']);
    expect(armasDosItens([{ ...fuzil, equipado: true }]).length).toBe(3);
    // A cura e o explosivo se usam direto da mochila.
    expect(prontoParaUsar(pronto('Kit de primeiros socorros'))).toBe(true);
    expect(prontoParaUsar(pronto('Granada de fragmentação'))).toBe(true);
  });

  it('a arma Pesada só pesa na esquiva nas mãos', () => {
    const marreta = pronto('Marreta / Montante (Pesada)');
    expect(empunhaArmaPesada([marreta])).toBe(false);
    expect(empunhaArmaPesada([{ ...marreta, equipado: true }])).toBe(true);
  });

  it('o passivo vale nas mãos e no corpo; o do que vai na mochila, sempre', () => {
    const colete = pronto('Colete leve');
    expect(passivoValendo(colete)).toBe(false);
    expect(passivosAtivos([colete]).protecao).toBe(0);
    expect(passivosAtivos([{ ...colete, equipado: true }]).protecao).toBe(2);
    const peso: ItemDaFicha = {
      id: 'idolo',
      nome: 'Ídolo pesado',
      descricao: '',
      espacos: 1,
      passivo: { penalidades: [{ periciaId: 'furtividade', passos: 1 }] },
    };
    expect(passivoValendo(peso)).toBe(true);
    expect(passivosAtivos([peso]).penalidades).toEqual({ furtividade: 1 });
  });
});
