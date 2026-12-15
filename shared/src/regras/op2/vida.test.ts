import { describe, expect, it } from 'vitest';
import {
  ajustarVida,
  anotarMarcaDeMorte,
  estabilizar,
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

  it('o NPC a 0 PV morre na hora (0 PV de NPCs, dano letal)', () => {
    const r = ajustarVida(npc({ pv: 3, condicoes: ['sangrando'] }), 'pv', -3);
    expect(r.vida).toMatchObject({ pv: 0, incapacitado: true, morto: true });
    expect(r.vida.morrendo).toBeUndefined();
    expect(r.efeitos).toEqual(['morreu']);
    // Morto, nada mais muda.
    expect(ajustarVida(r.vida, 'pv', 4)).toMatchObject({ aplicado: 0, efeitos: [] });
  });

  it('o personagem a 0 PV fica incapacitado e inconsciente (sem duplicar a condição)', () => {
    const r = ajustarVida(jogador({ pv: 3, condicoes: ['sangrando'] }), 'pv', -3);
    expect(r.vida).toMatchObject({ pv: 0, incapacitado: true });
    expect(r.vida.condicoes).toEqual(['sangrando', 'inconsciente']);
    expect(r.efeitos).toEqual(['caiu']);

    const deNovo = ajustarVida(jogador({ pv: 1, condicoes: ['inconsciente'] }), 'pv', -1);
    expect(deNovo.vida.condicoes).toEqual(['inconsciente']);

    // Já caído: mais dano não derruba de novo, anota 1 falha (morrendo).
    const caido = ajustarVida(r.vida, 'pv', -2);
    expect(caido.efeitos).toEqual(['falhaDeMorte']);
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

  it('com a automação, qualquer cura estanca o Sangrando, mesmo com o PV cheio', () => {
    const ferido = ajustarVida(npc({ pv: 6, condicoes: ['sangrando', 'caido'] }), 'pv', 2, {
      estancaSangramento: true,
    });
    expect(ferido.vida.condicoes).toEqual(['caido']);
    expect(ferido.efeitos).toContain('estancou');

    const cheio = ajustarVida(npc({ condicoes: ['sangrando'] }), 'pv', 1, {
      estancaSangramento: true,
    });
    expect(cheio.aplicado).toBe(0);
    expect(cheio.efeitos).toEqual(['estancou']);

    // Sem automação (modo manual), a etiqueta fica; recuperar PD também não estanca.
    expect(ajustarVida(npc({ pv: 6, condicoes: ['sangrando'] }), 'pv', 2).vida.condicoes).toEqual([
      'sangrando',
    ]);
    expect(
      ajustarVida(npc({ pd: 2, condicoes: ['sangrando'] }), 'pd', 2, { estancaSangramento: true })
        .vida.condicoes,
    ).toContain('sangrando');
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

describe('dano não letal: só derrubar (v1.2, Cap. 4)', () => {
  it('o personagem a 0 PV fica Inconsciente, sem morrer nem testes de Vigor', () => {
    const r = ajustarVida(jogador({ pv: 3 }), 'pv', -8, { naoLetal: true });
    expect(r.vida).toMatchObject({ pv: 0, incapacitado: true, condicoes: ['inconsciente'] });
    expect(r.vida.morrendo).toBeUndefined();
    expect(r.efeitos).toEqual(['desmaiou']);
    // A cura acorda o personagem.
    expect(ajustarVida(r.vida, 'pv', 2).efeitos).toEqual(['acordou']);
    // Dano letal em quem desmaiou: começa a morrer, com 1 falha.
    expect(ajustarVida(r.vida, 'pv', -2).vida.morrendo).toEqual({ sucessos: 0, falhas: 1 });
  });

  it('o NPC a 0 PV desmaia em vez de morrer; cura não o acorda; dano letal o mata', () => {
    const r = ajustarVida(npc({ pv: 3 }), 'pv', -5, { naoLetal: true });
    expect(r.vida).toMatchObject({ pv: 0, incapacitado: true, condicoes: ['inconsciente'] });
    expect(r.vida.morto).toBeUndefined();
    expect(r.efeitos).toEqual(['desmaiou']);

    const curado = ajustarVida(r.vida, 'pv', 4);
    expect(curado.vida).toMatchObject({ pv: 4, incapacitado: true });

    const letal = ajustarVida(r.vida, 'pv', -1);
    expect(letal.vida).toMatchObject({ morto: true, incapacitado: true });
    expect(letal.efeitos).toEqual(['morreu']);
  });

  it('nunca deixa os PV abaixo de 0: em quem já está a 0, não faz nada', () => {
    const caido = jogador({ pv: 0, incapacitado: true, condicoes: ['inconsciente'] });
    const r = ajustarVida(caido, 'pv', -3, { naoLetal: true });
    expect(r).toMatchObject({ vida: caido, aplicado: 0, efeitos: [] });
    // Acima de 0, desconta como sempre.
    expect(ajustarVida(npc(), 'pv', -3, { naoLetal: true }).vida.pv).toBe(7);
  });
});

describe('0 PV dos personagens: lutando pela vida (v1.2, Cap. 4)', () => {
  const caindo = () => ajustarVida(jogador({ pv: 3 }), 'pv', -5).vida;

  it('o personagem cai morrendo, sem marcas; o NPC só cai', () => {
    expect(caindo()).toMatchObject({
      pv: 0,
      incapacitado: true,
      morrendo: { sucessos: 0, falhas: 0 },
    });
    expect(ajustarVida(npc({ pv: 3 }), 'pv', -5).vida.morrendo).toBeUndefined();
  });

  it('3 sucessos estabilizam; 3 falhas matam', () => {
    let vida = caindo();
    vida = anotarMarcaDeMorte(vida, true).vida;
    vida = anotarMarcaDeMorte(vida, true).vida;
    const estavel = anotarMarcaDeMorte(vida, true);
    expect(estavel.efeitos).toEqual(['sucessoDeMorte', 'estabilizou']);
    expect(estavel.vida.morrendo).toBeUndefined();
    expect(estavel.vida.incapacitado).toBe(true);

    vida = caindo();
    vida = anotarMarcaDeMorte(vida, false).vida;
    vida = anotarMarcaDeMorte(vida, true).vida;
    vida = anotarMarcaDeMorte(vida, false).vida;
    const morto = anotarMarcaDeMorte(vida, false);
    expect(morto.efeitos).toEqual(['falhaDeMorte', 'morreu']);
    expect(morto.vida).toMatchObject({ morto: true, incapacitado: true });
  });

  it('dano em quem morre é 1 falha; a execução mata; o estabilizado volta a morrer', () => {
    const ferido = ajustarVida(caindo(), 'pv', -4);
    expect(ferido).toMatchObject({ aplicado: 0, efeitos: ['falhaDeMorte'] });
    expect(ferido.vida.morrendo).toEqual({ sucessos: 0, falhas: 1 });

    const executado = ajustarVida(caindo(), 'pv', -1, { execucao: true });
    expect(executado.efeitos).toEqual(['morreu']);
    expect(executado.vida.morto).toBe(true);

    // Quem não está morrendo não tem o que estabilizar.
    const dePe = jogador();
    expect(estabilizar(dePe)).toEqual({ vida: dePe, efeitos: [] });

    const estavel = estabilizar(caindo()).vida;
    expect(estavel.morrendo).toBeUndefined();
    expect(ajustarVida(estavel, 'pv', -2).vida.morrendo).toEqual({ sucessos: 0, falhas: 1 });
  });

  it('a cura acorda e apaga as marcas; o morto não muda mais', () => {
    const comMarca = anotarMarcaDeMorte(caindo(), false).vida;
    const acordou = ajustarVida(comMarca, 'pv', 2);
    expect(acordou.efeitos).toEqual(['acordou']);
    expect(acordou.vida.morrendo).toBeUndefined();

    const morto = ajustarVida(caindo(), 'pv', -1, { execucao: true }).vida;
    expect(ajustarVida(morto, 'pv', 5)).toMatchObject({ aplicado: 0, efeitos: [] });
  });
});
