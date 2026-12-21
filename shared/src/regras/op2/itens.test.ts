import { describe, expect, it } from 'vitest';
import type { ItemDaFicha } from '../../schemas/ficha-op2.ts';
import { ITENS_PRONTOS } from '../itens-prontos.ts';
import { ErroDeRegra } from '../dados.ts';
import { fichaDoDavi } from './exemplos.ts';
import {
  acaoGastaCarga,
  acoesUsaveis,
  alternarLigado,
  bonusDosItens,
  devolverCarga,
  gastarCarga,
  itemEquipado,
  luzAcesaDosItens,
  passivosAtivos,
  penalidadeDosItens,
  recarregar,
  recarregarItensDaCena,
  temCargaPara,
  textoDosPassivos,
  visaoTermicaAtiva,
} from './itens.ts';
import { dadoEfetivo } from './passos.ts';
import { prepararTeste } from './teste-da-ficha.ts';

/** Um item pronto como chega à ficha. */
function item(nome: string, extra: Partial<ItemDaFicha> = {}): ItemDaFicha {
  const pronto = ITENS_PRONTOS.find((i) => i.nome === nome);
  if (!pronto) throw new Error(`sem ${nome}`);
  return { id: nome, ...pronto, ...extra };
}

const KIT: ItemDaFicha = {
  id: 'kit',
  nome: 'Kit médico',
  descricao: '',
  espacos: 1,
  equipado: true,
  passivo: { bonusPericia: { periciaId: 'medicina', dado: 'd4' } },
};

describe('passivos dos itens equipados', () => {
  it('só valem equipados; proteção pela maior, penalidades somadas', () => {
    const itens = [
      item('Colete leve', { equipado: true }),
      item('Colete tático (Proteção pesada)', { equipado: true }),
      item('Escudo'),
      item('Lanterna', { equipado: true }),
      KIT,
      item('Faca / Canivete (Leve)', { equipado: true }),
    ];
    const ativos = passivosAtivos(itens);
    expect(ativos.protecao).toBe(3);
    expect(ativos.escudo).toBe(false);
    expect(ativos.luzQuadrados).toBe(6);
    expect(ativos.bonus).toEqual([{ periciaId: 'medicina', dado: 'd4', origem: 'Kit médico' }]);
    expect(ativos.penalidades.furtividade).toBeGreaterThanOrEqual(2);
    expect(ativos.itens).toEqual([
      'Colete leve',
      'Colete tático (Proteção pesada)',
      'Lanterna',
      'Kit médico',
    ]);
    expect(itemEquipado({})).toBe(false);
    expect(penalidadeDosItens(itens, 'furtividade')).toBe(ativos.penalidades.furtividade);
    expect(penalidadeDosItens(itens, 'luta')).toBe(0);
    expect(bonusDosItens(itens, 'medicina')).toEqual([{ tipo: 'd4', origem: 'Kit médico' }]);
    expect(bonusDosItens(itens, 'luta')).toEqual([]);
  });

  it('o resumo em texto mostra o que está ativo', () => {
    const ativos = passivosAtivos([
      item('Colete leve', { equipado: true }),
      item('Escudo', { equipado: true }),
      item('Lanterna', { equipado: true }),
      KIT,
    ]);
    expect(textoDosPassivos(ativos)).toEqual([
      'Proteção 2',
      'Escudo',
      'Luz 6 quadrados',
      'Medicina +d4',
      'Furtividade −1',
    ]);
    expect(textoDosPassivos(passivosAtivos([]))).toEqual([]);
  });

  it('a penalidade desce o dado da perícia; o bônus entra no teste se couber', () => {
    const davi = fichaDoDavi();
    const vestido = { ...davi, itens: [item('Colete leve', { equipado: true }), KIT] };
    expect(dadoEfetivo(vestido, 'furtividade')).toBe('d4');
    expect(dadoEfetivo(vestido, 'fisico')).toBe(dadoEfetivo(davi, 'fisico'));

    const teste = prepararTeste(vestido, { periciaId: 'medicina', dt: 7 });
    expect(teste.teste.extras).toEqual([{ tipo: 'd4', origem: 'Kit médico' }]);
    expect(teste.efeitos).toContain('Kit médico: +d4.');

    // Com dois extras já no teste, o do item não cabe.
    const cheio = prepararTeste(vestido, {
      periciaId: 'medicina',
      extras: [
        { tipo: 'd4', origem: 'A' },
        { tipo: 'd4', origem: 'B' },
      ],
    });
    expect(cheio.teste.extras.map((e) => e.origem)).toEqual(['A', 'B']);
  });

  it('bônus de itens não se somam: só o maior dado entra; no empate, o primeiro item', () => {
    const maleta: ItemDaFicha = {
      ...KIT,
      id: 'maleta',
      nome: 'Maleta de cirurgião',
      passivo: { bonusPericia: { periciaId: 'medicina', dado: 'd6' } },
    };
    const outroKit: ItemDaFicha = { ...KIT, id: 'kit2', nome: 'Kit de campanha' };
    expect(bonusDosItens([KIT, maleta], 'medicina')).toEqual([
      { tipo: 'd6', origem: 'Maleta de cirurgião' },
    ]);
    expect(bonusDosItens([KIT, outroKit], 'medicina')).toEqual([
      { tipo: 'd4', origem: 'Kit médico' },
    ]);

    const teste = prepararTeste(
      { ...fichaDoDavi(), itens: [KIT, maleta, outroKit] },
      { periciaId: 'medicina', dt: 7 },
    );
    expect(teste.teste.extras).toEqual([{ tipo: 'd6', origem: 'Maleta de cirurgião' }]);
  });
});

describe('ações e cargas', () => {
  it('as ações do item, ou um rolar por dado que não é dano de arma', () => {
    expect(acoesUsaveis(item('Lanterna'))).toEqual([
      { tipo: 'alternar', nome: 'Acender / Apagar' },
    ]);
    expect(
      acoesUsaveis({
        dados: [
          { rotulo: 'Dano', expressao: 'RA+2' },
          { rotulo: 'Sorte', expressao: '2d6' },
        ],
      }),
    ).toEqual([{ tipo: 'rolar', nome: 'Sorte', expressao: '2d6' }]);
    expect(acoesUsaveis({})).toEqual([]);
  });

  it('gasta, devolve e recarrega sem passar dos limites', () => {
    const taser = item('Taser');
    const acao = acoesUsaveis(taser)[0];
    if (!acao) throw new Error('sem ação');
    expect(acaoGastaCarga(acao)).toBe(true);
    expect(acaoGastaCarga({ tipo: 'rolar', nome: 'x', expressao: 'd4' })).toBe(false);
    expect(temCargaPara(taser, acao)).toBe(true);

    const usado = gastarCarga(taser);
    expect(usado.cargas?.atual).toBe(0);
    expect(temCargaPara(usado, acao)).toBe(false);
    expect(() => gastarCarga(usado)).toThrow(ErroDeRegra);
    expect(devolverCarga(usado).cargas?.atual).toBe(1);
    expect(devolverCarga(taser).cargas?.atual).toBe(1);
    expect(recarregar(usado).cargas?.atual).toBe(1);

    const lanterna = item('Lanterna');
    expect(gastarCarga(lanterna)).toBe(lanterna);
    expect(devolverCarga(lanterna)).toBe(lanterna);
    expect(temCargaPara(lanterna, acao)).toBe(true);
    expect(() => recarregar(lanterna)).toThrow('Lanterna não tem cargas.');

    const pente = { ...KIT, cargas: { atual: 1, maxima: 5, recarga: 'municao' as const } };
    expect(recarregar(pente, 2).cargas.atual).toBe(3);
    expect(recarregar(pente, 9).cargas.atual).toBe(5);
  });

  it('nova cena recarrega só o que volta a cada cena', () => {
    const itens = [
      gastarCarga(item('Taser')),
      item('Taser', { id: 'cheio' }),
      gastarCarga(item('Spray de pimenta')),
      item('Lanterna'),
    ];
    const { itens: depois, recarregados } = recarregarItensDaCena(itens);
    expect(recarregados).toEqual(['Taser']);
    expect(depois.map((i) => i.cargas?.atual)).toEqual([1, 1, 0, undefined]);
    expect(depois[1]).toBe(itens[1]);
  });

  it('liga e desliga a lanterna', () => {
    const acesa = alternarLigado(item('Lanterna'), 0);
    expect(acesa.acoes?.[0]).toMatchObject({ ligado: true });
    expect(alternarLigado(acesa, 0).acoes?.[0]).toMatchObject({ ligado: false });
    const celular = alternarLigado(
      {
        ...item('Celular'),
        acoes: [
          { tipo: 'rolar', nome: 'Ligar', expressao: 'd4' },
          { tipo: 'alternar', nome: 'Luz' },
        ],
      },
      1,
    );
    expect(celular.acoes[0]).toEqual({ tipo: 'rolar', nome: 'Ligar', expressao: 'd4' });
    expect(() => alternarLigado(item('Taser'), 0)).toThrow('não tem essa ação');
    expect(() => alternarLigado(item('Kit de perícia'), 0)).toThrow(ErroDeRegra);
  });

  it('luzAcesaDosItens e visaoTermicaAtiva refletem luz acesa e óculos de visão térmica', () => {
    // A luz só clareia nas mãos (Cap. 3): acesa na mochila, não conta.
    const naMao = (nome: string) => alternarLigado(item(nome, { equipado: true }), 0);
    expect(luzAcesaDosItens([item('Lanterna'), item('Isqueiro'), item('Celular')])).toBe(0);
    expect(luzAcesaDosItens([alternarLigado(item('Lanterna'), 0)])).toBe(0);
    expect(luzAcesaDosItens([naMao('Isqueiro')])).toBe(2);
    expect(luzAcesaDosItens([naMao('Celular')])).toBe(3);
    expect(luzAcesaDosItens([naMao('Isqueiro'), naMao('Lanterna')])).toBe(6);

    const oculos = item('Óculos de visão térmica', { equipado: true });
    expect(visaoTermicaAtiva([item('Óculos de visão térmica')])).toBe(false);
    expect(visaoTermicaAtiva([oculos])).toBe(true);
    expect(visaoTermicaAtiva([alternarLigado(alternarLigado(oculos, 0), 0)])).toBe(false);
    expect(textoDosPassivos(passivosAtivos([oculos]))).toContain(
      'Visão térmica (ignora escuridão e fumaça)',
    );

    // Branches extras de luzAcesaDosItens
    const amaldicoada = {
      ...naMao('Lanterna'),
      maldicao: { gatilho: 'ao-usar' as const, descricao: 'teste' },
      ligado: false,
    };
    expect(luzAcesaDosItens([amaldicoada])).toBe(0);
    expect(luzAcesaDosItens([{ nome: 'Corda' }])).toBe(0);
    expect(
      luzAcesaDosItens([
        {
          nome: 'Bastão',
          equipado: true,
          acoes: [{ tipo: 'alternar', nome: 'Acender', ligado: true }],
        },
      ]),
    ).toBe(3);
    // Os óculos ligados (e vestidos) não iluminam: o interruptor deles não é de luz.
    expect(
      luzAcesaDosItens([alternarLigado(item('Óculos de visão térmica', { equipado: true }), 0)]),
    ).toBe(0);
    expect(luzAcesaDosItens([{ nome: 'Orbe', passivo: { luzQuadrados: 4 } }])).toBe(0);
    expect(luzAcesaDosItens([{ nome: 'Orbe', equipado: true, passivo: { luzQuadrados: 4 } }])).toBe(
      4,
    );

    // Branches extras de visaoTermicaAtiva
    expect(visaoTermicaAtiva([{ nome: 'Corda', equipado: true }])).toBe(false);
    const vestidos = Array.from({ length: 4 }, (_, i) => ({
      nome: `Roupa ${String(i)}`,
      equipado: true,
      vestido: true,
    }));
    expect(visaoTermicaAtiva([...vestidos, oculos])).toBe(false);
    expect(
      visaoTermicaAtiva([
        {
          ...oculos,
          maldicao: { gatilho: 'ao-usar' as const, descricao: 'teste' },
          ligado: false,
        },
      ]),
    ).toBe(false);
    expect(
      visaoTermicaAtiva([
        {
          nome: 'Visor especial',
          descricao: 'Anula penalidades por escuridão.',
          equipado: true,
        },
      ]),
    ).toBe(true);
  });
});
