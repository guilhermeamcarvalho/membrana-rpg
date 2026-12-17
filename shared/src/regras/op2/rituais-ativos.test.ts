import { describe, expect, it } from 'vitest';
import { RITUAIS_OP2 } from './paranormal.ts';
import {
  dissipa,
  dtDaSustentacao,
  duracaoDoRitual,
  ficaAtivo,
  fimNaRodada,
  textoDaDuracao,
} from './rituais-ativos.ts';
import { ritualPorId } from './rituais.ts';

const uso = (id: string) => ({ uso: ritualPorId(id)?.uso ?? '' });

describe('duração dos rituais (Cap. 6)', () => {
  it('lê a duração do uso', () => {
    expect(duracaoDoRitual(uso('eletrocussao'))).toEqual({ tipo: 'instantanea' });
    expect(duracaoDoRitual(uso('terceiro-olho'))).toEqual({ tipo: 'cena' });
    expect(duracaoDoRitual(uso('cineraria'))).toEqual({ tipo: 'cena' });
    expect(duracaoDoRitual(uso('localizacao'))).toEqual({ tipo: 'sustentada' });
    expect(duracaoDoRitual(uso('velocidade-mortal'))).toEqual({
      tipo: 'sustentada',
      maxRodadas: 3,
    });
    expect(duracaoDoRitual(uso('perturbacao'))).toEqual({ tipo: 'outra' });
    expect(duracaoDoRitual(uso('coincidencia-forcada'))).toEqual({ tipo: 'outra' });
    expect(ficaAtivo(uso('dissipar-ritual'))).toBe(false);
  });

  it('todo ritual do livro tem uma duração conhecida', () => {
    const outras = RITUAIS_OP2.filter((r) => duracaoDoRitual(r).tipo === 'outra').map((r) => r.id);
    expect(outras).toEqual(['perturbacao', 'coincidencia-forcada', 'chamas-do-caos']);
  });

  it('sustentação: DT 7 + metade do dano', () => {
    expect(dtDaSustentacao(1)).toBe(7);
    expect(dtDaSustentacao(7)).toBe(10);
    expect(dtDaSustentacao(12)).toBe(13);
  });

  it('fim da rodada: sem sustentar acaba; máx. 3 rodadas acaba na 3ª; cena não acaba', () => {
    const base = { desdeRodada: 2, sustentadoNaRodada: 2 };
    expect(fimNaRodada({ ...base, duracao: 'cena' }, 5)).toBeNull();
    expect(fimNaRodada({ ...base, duracao: 'sustentada' }, 2)).toBeNull();
    expect(fimNaRodada({ ...base, duracao: 'sustentada' }, 3)).toBe('sem-sustentar');
    const max = { duracao: 'sustentada' as const, maxRodadas: 3, desdeRodada: 2 };
    expect(fimNaRodada({ ...max, sustentadoNaRodada: 3 }, 3)).toBeNull();
    expect(fimNaRodada({ ...max, sustentadoNaRodada: 4 }, 4)).toBe('duracao');
    expect(textoDaDuracao({ ...max, sustentadoNaRodada: 2 })).toBe('sustentada, até a rodada 4');
  });

  it('Dissipar: teste oposto, empate e crítico de quem defende; sem total, DT 10', () => {
    expect(dissipa({ total: 9 }, { total: null })).toBe(false);
    expect(dissipa({ total: 10 }, { total: null })).toBe(true);
    expect(dissipa({ total: 4, critico: true }, { total: null })).toBe(true);
    expect(dissipa({ total: 8 }, { total: 8 })).toBe(false);
    expect(dissipa({ total: 9 }, { total: 8 })).toBe(true);
    expect(dissipa({ total: 3, critico: true }, { total: 8 })).toBe(true);
    expect(dissipa({ total: 15 }, { total: 8, critico: true })).toBe(false);
    expect(dissipa({ total: 15, critico: true }, { total: 8, critico: true })).toBe(false);
  });
});
