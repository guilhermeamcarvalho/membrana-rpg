import { describe, expect, it } from 'vitest';
import type { EstadoDoCombate, ParticipanteDoCombate } from '@membrana/shared';
import { vidaPorToken } from './vidaNoToken.ts';

const base: ParticipanteDoCombate = {
  id: 'p',
  tipo: 'npc',
  nome: 'X',
  tokenId: 'tok_x',
  donoId: null,
  personagemId: null,
  iniciativa: 1,
  oculto: false,
  incapacitado: false,
  condicoes: [],
};

const combate = (participantes: ParticipanteDoCombate[], ativo = true): EstadoDoCombate => ({
  ativo,
  rodada: 1,
  turnoIndex: 0,
  participantes,
});

describe('vida no token', () => {
  it('com os números, barra proporcional; sem eles, só o estado', () => {
    const mapa = vidaPorToken(
      combate([
        { ...base, pv: 3, pvMax: 12 },
        { ...base, id: 'q', tokenId: 'tok_y', saude: 'ferido' },
        { ...base, id: 'r', tokenId: 'tok_z', incapacitado: true },
        { ...base, id: 's', tokenId: null, pv: 1, pvMax: 2 },
        { ...base, id: 't', tokenId: 'tok_w' },
      ]),
    );
    expect(mapa.get('tok_x')).toEqual({ fracao: 0.25, saude: 'critico', incapacitado: false });
    expect(mapa.get('tok_y')).toEqual({ fracao: null, saude: 'ferido', incapacitado: false });
    expect(mapa.get('tok_z')).toEqual({ fracao: null, saude: 'caido', incapacitado: true });
    expect(mapa.has('tok_w')).toBe(false);
    expect(mapa.size).toBe(3);
  });

  it('fora do combate, nada', () => {
    expect(vidaPorToken(null).size).toBe(0);
    expect(vidaPorToken(combate([{ ...base, pv: 1, pvMax: 2 }], false)).size).toBe(0);
  });
});
