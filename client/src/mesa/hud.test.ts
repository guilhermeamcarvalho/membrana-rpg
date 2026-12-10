import { describe, expect, it } from 'vitest';
import {
  MOVIMENTO_POR_TURNO,
  TURNO_NOVO,
  type EstadoDoCombate,
  type ParticipanteDoCombate,
  type TokenNaMesa,
} from '@membrana/shared';
import { movimentoRestante, participanteNoPonto, quemAHudConduz } from './hud.ts';

const P: ParticipanteDoCombate = {
  id: 'p_davi',
  tipo: 'jogador',
  nome: 'Davi',
  tokenId: 'tok_davi',
  donoId: 'usr_bia',
  personagemId: 'chr_davi',
  iniciativa: 12,
  oculto: false,
  incapacitado: false,
  condicoes: [],
};
const ZUMBI: ParticipanteDoCombate = {
  ...P,
  id: 'p_zumbi',
  tipo: 'npc',
  nome: 'Zumbi',
  tokenId: 'tok_z',
  donoId: null,
  personagemId: null,
};

const combate = (turnoIndex = 0): EstadoDoCombate => ({
  ativo: true,
  rodada: 1,
  turnoIndex,
  participantes: [P, ZUMBI],
});

const token = (id: string, x: number, y = 25): TokenNaMesa =>
  ({ id, x, y, nome: id, tamanho: 1, oculto: false, donoId: null, imagem: null }) as TokenNaMesa;

describe('mira da HUD (issue 236)', () => {
  const tokens = [token('tok_davi', 25), token('tok_z', 125), token('tok_solto', 225)];

  it('o clique perto de um token do combate escolhe o participante dele', () => {
    expect(participanteNoPonto(combate(), tokens, { x: 135, y: 30 }, 50)?.id).toBe('p_zumbi');
  });

  it('clique no vazio, num token fora do combate ou em quem ataca não escolhe ninguém', () => {
    expect(participanteNoPonto(combate(), tokens, { x: 75, y: 25 }, 50)).toBeNull();
    expect(participanteNoPonto(combate(), tokens, { x: 225, y: 25 }, 50)).toBeNull();
    expect(participanteNoPonto(combate(), tokens, { x: 25, y: 25 }, 50, 'p_davi')).toBeNull();
  });
});

describe('orçamento do turno na HUD', () => {
  it('sem andar, o movimento está inteiro; andando, desconta os quadrados', () => {
    expect(movimentoRestante(TURNO_NOVO, token('tok_davi', 25), 50)).toBe(MOVIMENTO_POR_TURNO);
    const andou = { ...TURNO_NOVO, inicio: { x: 25, y: 25 } };
    expect(movimentoRestante(andou, token('tok_davi', 125), 50)).toBe(MOVIMENTO_POR_TURNO - 2);
    expect(movimentoRestante(andou, token('tok_davi', 2025), 50)).toBe(0);
  });
});

describe('quem a HUD conduz', () => {
  it('o jogador: o próprio participante, na vez ou esperando', () => {
    const quem = { mestre: false, meuId: 'usr_bia', meuPersonagemId: 'chr_davi' };
    expect(quemAHudConduz(combate(0), quem)).toEqual({ participante: P, naVez: true });
    expect(quemAHudConduz(combate(1), quem)).toEqual({ participante: P, naVez: false });
    expect(quemAHudConduz(combate(0), { ...quem, meuId: 'usr_x', meuPersonagemId: null })).toBe(
      null,
    );
  });

  it('o mestre: só a ameaça ou NPC da vez', () => {
    const mestre = { mestre: true, meuId: 'usr_m', meuPersonagemId: null };
    expect(quemAHudConduz(combate(1), mestre)).toEqual({ participante: ZUMBI, naVez: true });
    expect(quemAHudConduz(combate(0), mestre)).toBeNull();
  });
});
