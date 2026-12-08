import { describe, expect, it } from 'vitest';
import {
  ajustarVida,
  estadoDeSaude,
  estaPerturbado,
  NOMES_DO_ESTADO_DE_SAUDE,
  rolarEsgotamentoMental,
  type VidaNoCombate,
} from './vida.ts';

const npc = (extra: Partial<VidaNoCombate> = {}): VidaNoCombate => ({
  tipo: 'npc',
  pv: 10,
  pvMax: 10,
  pd: 6,
  pdMax: 6,
  incapacitado: false,
  condicoes: [],
  ...extra,
});
const jogador = (extra: Partial<VidaNoCombate> = {}): VidaNoCombate =>
  npc({ tipo: 'jogador', ...extra });

describe('vida no combate (OP2 v1.2, Cap. 4)', () => {
  it('dano em PV desconta e nunca passa de 0; cura nunca passa do máximo', () => {
    const ferido = ajustarVida(npc(), 'pv', -3);
    expect(ferido.vida.pv).toBe(7);
    expect(ferido.aplicado).toBe(-3);
    expect(ferido.efeitos).toEqual([]);

    const morto = ajustarVida(npc({ pv: 2 }), 'pv', -10);
    expect(morto.vida.pv).toBe(0);
    expect(morto.aplicado).toBe(-2);

    const curado = ajustarVida(npc({ pv: 8 }), 'pv', 5);
    expect(curado.vida.pv).toBe(10);
    expect(curado.aplicado).toBe(2);
  });

  it('chegar a 0 PV deixa incapacitado e inconsciente (sem duplicar a condição)', () => {
    const r = ajustarVida(npc({ pv: 3, condicoes: ['sangrando'] }), 'pv', -3);
    expect(r.vida).toMatchObject({ pv: 0, incapacitado: true });
    expect(r.vida.condicoes).toEqual(['sangrando', 'inconsciente']);
    expect(r.efeitos).toEqual(['caiu']);

    const deNovo = ajustarVida(npc({ pv: 1, condicoes: ['inconsciente'] }), 'pv', -1);
    expect(deNovo.vida.condicoes).toEqual(['inconsciente']);

    // Já caído: mais dano não repete o efeito.
    const caido = ajustarVida(r.vida, 'pv', -2);
    expect(caido.efeitos).toEqual([]);
  });

  it('cura de 1 PV acorda o personagem de jogador, mas não o NPC', () => {
    const caido = jogador({ pv: 0, incapacitado: true, condicoes: ['inconsciente', 'caido'] });
    const acordou = ajustarVida(caido, 'pv', 1);
    expect(acordou.vida).toMatchObject({ pv: 1, incapacitado: false, condicoes: ['caido'] });
    expect(acordou.efeitos).toEqual(['acordou']);

    const npcCaido = npc({ pv: 0, incapacitado: true, condicoes: ['inconsciente'] });
    const continua = ajustarVida(npcCaido, 'pv', 4);
    expect(continua.vida).toMatchObject({ pv: 4, incapacitado: true });
    expect(continua.vida.condicoes).toEqual(['inconsciente']);
    expect(continua.efeitos).toEqual([]);
  });

  it('PD abaixo da metade deixa Perturbado e pede o Esgotamento só na 1ª vez da cena', () => {
    expect(estaPerturbado(3, 6)).toBe(false);
    expect(estaPerturbado(2, 6)).toBe(true);
    expect(estaPerturbado(3, 7)).toBe(true);
    expect(estaPerturbado(4, 7)).toBe(false);

    const r = ajustarVida(jogador(), 'pd', -4);
    expect(r.vida.pd).toBe(2);
    expect(r.vida.condicoes).toEqual(['perturbado']);
    expect(r.vida.esgotamentoNaCena).toBe(true);
    expect(r.efeitos).toEqual(['perturbado']);
    expect(r.pedeEsgotamento).toBe(true);

    // Recupera acima da metade: sai de Perturbado.
    const recomposto = ajustarVida(r.vida, 'pd', 2);
    expect(recomposto.vida.condicoes).toEqual([]);
    expect(recomposto.efeitos).toEqual(['recomposto']);

    // Cai de novo na mesma cena: Perturbado, sem nova rolagem.
    const outraVez = ajustarVida(recomposto.vida, 'pd', -2);
    expect(outraVez.efeitos).toEqual(['perturbado']);
    expect(outraVez.pedeEsgotamento).toBe(false);

    // Já Perturbado: mais dano mental não repete nada.
    const mais = ajustarVida(outraVez.vida, 'pd', -1);
    expect(mais.efeitos).toEqual([]);
    expect(mais.pedeEsgotamento).toBe(false);
  });

  it('ajuste de zero não muda nada', () => {
    const r = ajustarVida(npc(), 'pd', 0);
    expect(r.aplicado).toBe(0);
    expect(r.vida).toEqual(npc());
  });

  it('estado qualitativo da saúde, sem números', () => {
    expect(estadoDeSaude(10, 10)).toBe('ileso');
    expect(estadoDeSaude(6, 10)).toBe('ferido');
    expect(estadoDeSaude(5, 10)).toBe('machucado');
    expect(estadoDeSaude(3, 10)).toBe('machucado');
    expect(estadoDeSaude(2, 10)).toBe('critico');
    expect(estadoDeSaude(0, 10)).toBe('caido');
    expect(estadoDeSaude(5, 0)).toBe('ileso');
    expect(NOMES_DO_ESTADO_DE_SAUDE.critico).toBe('Crítico');
  });

  it('rola o Esgotamento mental no d12 da tabela', () => {
    expect(rolarEsgotamentoMental(() => 0)).toMatchObject({ d12: 1, nome: 'Mãos trêmulas' });
    expect(rolarEsgotamentoMental(() => 0.999)).toMatchObject({ d12: 12 });
  });
});
