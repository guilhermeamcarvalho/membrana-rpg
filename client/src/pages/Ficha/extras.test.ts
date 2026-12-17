import { describe, expect, it } from 'vitest';
import { fichaDoDavi } from '@membrana/shared';
import { bonusDaPericia, depoisDoTeste, NADA_ARMADO, previaDoTeste } from './extras.ts';

const comGambiarra = { impeto: false, habilidades: ['gambiarra'] };

describe('bônus da perícia', () => {
  it('passivas incondicionais (Gambiarra, Língua de prata) já entram ativas; habilidades com limite ou custo exigem armar e respeitam disponibilidade', () => {
    const davi = fichaDoDavi();
    expect(bonusDaPericia(davi, 'maquinas', NADA_ARMADO)).toEqual([
      { tipo: 'd4', origem: 'Gambiarra', armado: true, habilidade: 'gambiarra' },
    ]);
    expect(bonusDaPericia({ ...davi, ocupacao: 'Artista' }, 'enganacao', NADA_ARMADO)).toEqual([
      { tipo: 'd4', origem: 'Língua de prata', armado: true, habilidade: 'lingua-de-prata' },
    ]);
    expect(bonusDaPericia(davi, 'tecnologia', comGambiarra)).toEqual([
      { tipo: 'd4', origem: 'Gambiarra', armado: true, habilidade: 'gambiarra' },
    ]);
    expect(bonusDaPericia(davi, 'luta', comGambiarra)).toEqual([]);
    expect(bonusDaPericia({ ...davi, ocupacao: 'Acadêmico' }, 'pesquisa', NADA_ARMADO)).toEqual([
      { tipo: 'd4', origem: 'Foco mental', armado: false, habilidade: 'foco-mental' },
    ]);
    expect(
      bonusDaPericia({ ...davi, ocupacao: 'Soldado', usadasNaCena: ['em-posicao'] }, 'luta', {
        impeto: false,
        habilidades: ['em-posicao'],
      }),
    ).toEqual([]);
    expect(
      bonusDaPericia({ ...davi, ocupacao: 'Acadêmico', pd: 1 }, 'pesquisa', {
        impeto: false,
        habilidades: ['foco-mental'],
      }),
    ).toEqual([]);
  });

  it('barra de perfil ligada vale em qualquer perícia, com o nome do recurso do perfil', () => {
    const davi = fichaDoDavi();
    const ligado = { impeto: true, habilidades: [] };
    expect(bonusDaPericia(davi, 'luta', ligado)).toEqual([
      { tipo: 'd4', origem: 'Ímpeto', armado: true },
    ]);
    expect(bonusDaPericia({ ...davi, impeto: 0 }, 'luta', ligado)).toEqual([]);
    expect(bonusDaPericia({ ...davi, perfil: 'analista' }, 'luta', ligado)).toEqual([
      { tipo: 'd4', origem: 'Plano', armado: true },
    ]);
  });
});

describe('prévia do teste', () => {
  it('monta a descrição e o pedido com a Ajuda e os bônus ligados', () => {
    const p = previaDoTeste(fichaDoDavi(), 'maquinas', {
      dt: 12,
      ajuda: 1,
      armados: { impeto: true, habilidades: ['gambiarra'] },
    });
    expect(p.descricao).toBe(
      'Testar Máquinas: d6 de atributo, d12 de perícia, d4 de Ímpeto e d4 de Gambiarra',
    );
    expect(p.pedido).toEqual({
      periciaId: 'maquinas',
      dt: 12,
      ajuda: 1,
      impeto: true,
      habilidades: ['gambiarra'],
    });
  });

  it('sem nada ligado, inclui só passivas da perícia (e nenhuma em perícias sem passiva)', () => {
    const pMaquinas = previaDoTeste(fichaDoDavi(), 'maquinas', {
      dt: 7,
      ajuda: null,
      armados: NADA_ARMADO,
    });
    expect(pMaquinas.descricao).toBe(
      'Testar Máquinas: d6 de atributo, d10 de perícia e d4 de Gambiarra',
    );
    expect(pMaquinas.pedido).toEqual({
      periciaId: 'maquinas',
      dt: 7,
      habilidades: ['gambiarra'],
    });

    const pLuta = previaDoTeste(fichaDoDavi(), 'luta', {
      dt: 7,
      ajuda: null,
      armados: NADA_ARMADO,
    });
    expect(pLuta.descricao).toBe('Testar Luta: d8 de atributo e d8 de perícia');
    expect(pLuta.pedido).toEqual({ periciaId: 'luta', dt: 7 });
  });
});

describe('depois do teste', () => {
  it('desliga o Ímpeto e a habilidade usada; a que não valia continua ligada', () => {
    const armados = { impeto: true, habilidades: ['gambiarra'] };
    expect(depoisDoTeste(armados, { periciaId: 'luta', impeto: true })).toEqual({
      impeto: false,
      habilidades: ['gambiarra'],
    });
    expect(depoisDoTeste(armados, { periciaId: 'crime', habilidades: ['gambiarra'] })).toEqual(
      NADA_ARMADO,
    );
  });
});

describe('afinidade no teste (Cap. 6)', () => {
  const davi = { ...fichaDoDavi(), nex: 3, afinidade: 'sangue' as const };
  const armados = { ...NADA_ARMADO, afinidade: true };

  it('armada, vale só em Ocultismo: +1 passo, a descrição e o pedido', () => {
    const p = previaDoTeste(davi, 'ocultismo', { ajuda: null, armados });
    expect(p.teste.pericia).toBe('d6');
    expect(p.descricao).toContain('(+1 passo da afinidade)');
    expect(p.pedido).toMatchObject({ periciaId: 'ocultismo', afinidade: true });
    expect(previaDoTeste(davi, 'luta', { ajuda: null, armados }).pedido).not.toHaveProperty(
      'afinidade',
    );
    expect(
      previaDoTeste(fichaDoDavi(), 'ocultismo', { ajuda: null, armados }).pedido,
    ).not.toHaveProperty('afinidade');
  });

  it('depois do Ocultismo, desarma; num teste sem ela, continua armada', () => {
    expect(depoisDoTeste(armados, { periciaId: 'ocultismo', afinidade: true }).afinidade).toBe(
      false,
    );
    expect(depoisDoTeste(armados, { periciaId: 'luta' }).afinidade).toBe(true);
  });
});
