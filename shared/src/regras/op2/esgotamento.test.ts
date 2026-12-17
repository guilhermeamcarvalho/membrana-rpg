// O Esgotamento mental guardado na ficha (Cap. 4): vale enquanto o PD estiver abaixo da metade; a
// Sobrecarga (10) encarece em +1 PD o que custa PD.
import { describe, expect, it } from 'vitest';
import { esquemaFichaOp2 } from '../../schemas/ficha-op2.ts';
import { custoDoDisparoLetal, CUSTO_DO_DISPARO_LETAL } from './ataque.ts';
import { fichaDoDavi } from './exemplos.ts';
import { montarTeste } from './ficha.ts';
import { aplicarModificador, FOCO_MENTAL } from './modificadores.ts';
import { comSobrecarga, ESGOTAMENTO_DA_SOBRECARGA, esgotamentoAtivo } from './vida.ts';

const perturbado = (esgotamento: number | null) => ({ esgotamento, pd: 4, pdMax: 10 });

describe('esgotamento mental na ficha', () => {
  it('vale só com o d12 guardado e o PD abaixo da metade', () => {
    expect(esgotamentoAtivo(perturbado(null))).toBeNull();
    expect(esgotamentoAtivo({ esgotamento: 3, pd: 5, pdMax: 10 })).toBeNull();
    expect(esgotamentoAtivo(perturbado(3))).toMatchObject({ d12: 3, nome: 'Gatilho' });
    // Um número fora da tabela não vale.
    expect(esgotamentoAtivo(perturbado(13))).toBeNull();
  });

  it('Sobrecarga: +1 PD no que custa PD; nada no que não custa', () => {
    expect(comSobrecarga(perturbado(ESGOTAMENTO_DA_SOBRECARGA), 2)).toBe(3);
    expect(comSobrecarga(perturbado(ESGOTAMENTO_DA_SOBRECARGA), 0)).toBe(0);
    expect(comSobrecarga(perturbado(9), 2)).toBe(2);
  });

  it('a habilidade com PD (Foco mental) e o Disparo letal também custam +1', () => {
    const academico = {
      ...fichaDoDavi(),
      ocupacao: 'Acadêmico',
      pd: 4,
      pdMax: 10,
      esgotamento: ESGOTAMENTO_DA_SOBRECARGA,
    };
    const r = aplicarModificador(academico, montarTeste(academico, 'pesquisa'), FOCO_MENTAL);
    expect(r.ficha.pd).toBe(1);
    expect(custoDoDisparoLetal(academico)).toBe(CUSTO_DO_DISPARO_LETAL + 1);
    expect(custoDoDisparoLetal(null)).toBe(CUSTO_DO_DISPARO_LETAL);
  });

  it('a ficha antiga vem sem esgotamento; o d12 vai de 1 a 12', () => {
    const base = fichaDoDavi();
    const antiga: Partial<typeof base> = { ...base };
    delete antiga.esgotamento;
    expect(esquemaFichaOp2.parse(antiga).esgotamento).toBeNull();
    expect(esquemaFichaOp2.safeParse({ ...base, esgotamento: 13 }).success).toBe(false);
  });
});
