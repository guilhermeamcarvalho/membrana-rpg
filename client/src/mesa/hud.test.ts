import { describe, expect, it } from 'vitest';
import {
  DESARMADO,
  MOVIMENTO_POR_TURNO,
  TURNO_NOVO,
  type ArmaOp2,
  type EstadoDoCombate,
  type FichaOp2,
  type ParticipanteDoCombate,
  type TokenNaMesa,
} from '@membrana/shared';
import {
  alcanceDoMovimento,
  armaDaMira,
  ataquePeloToken,
  cargaDaArma,
  dicaDaArma,
  iconeDaArma,
  motivoNaMira,
  movimentoRestante,
  nomesCurtos,
  participanteNoPonto,
  quemAHudConduz,
  rotuloDoMovimento,
  textoDaMira,
} from './hud.ts';
import { quadradosDoTurno, resumoDoTurno } from './turno.ts';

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

describe('atacar pelo menu do token (issue 244)', () => {
  const jogador = { mestre: false, meuId: 'usr_bia', meuPersonagemId: 'chr_davi' };
  const zumbi = token('tok_z', 125);

  it('na minha vez, o token de outro participante vira alvo', () => {
    expect(ataquePeloToken(combate(0), zumbi, jogador)).toEqual({
      atacanteId: 'p_davi',
      alvoId: 'p_zumbi',
      motivo: null,
    });
  });

  it('quando não dá para atacar, o menu ainda oferece, com o motivo para avisar', () => {
    const motivo = (c: EstadoDoCombate) => ataquePeloToken(c, zumbi, jogador)?.motivo;
    expect(motivo(combate(1))).toBe('Só dá para atacar na sua vez.');
    expect(motivo({ ...combate(0), ataque: { id: 'a' } as never })).toBe(
      'Há um ataque esperando resolução: termine-o antes.',
    );
    expect(motivo({ ...combate(0), modoAutomacao: 'manual' })).toBe(
      'O combate está no modo manual: role e aplique o dano à mão.',
    );
    expect(motivo({ ...combate(0), turno: { acaoImportante: true, inicio: null } })).toBe(
      'Você já usou a ação importante deste turno. Mova-se ou encerre o turno.',
    );
  });

  it('sem HUD, no próprio token ou num token fora do combate: o menu não oferece', () => {
    expect(ataquePeloToken(combate(0), token('tok_davi', 25), jogador)).toBeNull();
    expect(ataquePeloToken(combate(0), token('tok_solto', 300), jogador)).toBeNull();
    const estranho = { mestre: false, meuId: 'usr_x', meuPersonagemId: null };
    expect(ataquePeloToken(combate(0), zumbi, estranho)).toBeNull();
  });

  it('o mestre ataca pela ameaça da vez', () => {
    const mestre = { mestre: true, meuId: 'usr_m', meuPersonagemId: null };
    expect(ataquePeloToken(combate(1), token('tok_davi', 25), mestre)).toEqual({
      atacanteId: 'p_zumbi',
      alvoId: 'p_davi',
      motivo: null,
    });
  });
});

describe('o motivo ao escolher o alvo na mira', () => {
  const fuzil: ArmaOp2 = {
    nome: 'Fuzil (Rajada)',
    base: 'RA',
    bonus: 3,
    alcance: 'medio',
    quadrados: 1,
    dispersa: false,
    itemId: 'itm_fuzil',
    consomeCarga: true,
  };
  const armado: ParticipanteDoCombate = { ...P, armas: [DESARMADO, fuzil] };
  const ficha = (atual: number) =>
    ({
      itens: [{ id: 'itm_fuzil', nome: 'Fuzil de assalto', cargas: { atual, maxima: 1 } }],
    }) as unknown as FichaOp2;
  const c = { ...combate(0), participantes: [armado, ZUMBI] };
  const tokens = [token('tok_davi', 25), token('tok_z', 225)];
  const quem = { mestre: false, ficha: ficha(1) };

  it('cargaDaArma lê a carga do item na ficha; arma que não gasta carga não tem', () => {
    expect(cargaDaArma(fuzil, ficha(0))).toEqual({ nome: 'Fuzil de assalto', atual: 0 });
    expect(cargaDaArma(DESARMADO, ficha(0))).toBeNull();
    expect(cargaDaArma(fuzil, null)).toBeNull();
    expect(cargaDaArma({ ...fuzil, itemId: 'itm_outro' }, ficha(0))).toBeNull();
  });

  it('dá para atacar: nulo; o desarmado longe e o fuzil sem carga dizem o porquê', () => {
    const mira = (indice: number) =>
      ({ atacanteId: 'p_davi', arma: { tipo: 'arma', indice } }) as const;
    expect(motivoNaMira(c, tokens, 50, mira(1), ZUMBI, quem)).toBeNull();
    expect(motivoNaMira(c, tokens, 50, mira(0), ZUMBI, quem)).toBe(
      'Zumbi está fora do alcance de Desarmado (4 quadrados).',
    );
    expect(motivoNaMira(c, tokens, 50, mira(1), ZUMBI, { ...quem, ficha: ficha(0) })).toBe(
      'Fuzil de assalto está sem carga: recarregue antes.',
    );
  });

  it('sem o mapa ou sem os tokens, o alcance não é conferido; sem atacante, nada a dizer', () => {
    const mira = { atacanteId: 'p_davi', arma: { tipo: 'arma', indice: 0 } } as const;
    expect(motivoNaMira(c, [], 50, mira, ZUMBI, quem)).toBeNull();
    expect(motivoNaMira(c, tokens, 0, mira, ZUMBI, quem)).toBeNull();
    expect(motivoNaMira(c, tokens, 50, { ...mira, atacanteId: 'p_x' }, ZUMBI, quem)).toBeNull();
  });
});

describe('halo de movimento no turno (issue 238)', () => {
  const tokens = [token('tok_davi', 25), token('tok_z', 125)];

  it('fica no token da vez, centrado onde ele começou a andar, com o movimento do turno', () => {
    expect(alcanceDoMovimento(combate(), tokens, 50)).toEqual({
      tokenId: 'tok_davi',
      inicio: { x: 25, y: 25 },
      raio: MOVIMENTO_POR_TURNO * 50,
      quadrados: MOVIMENTO_POR_TURNO,
    });
    const andou = { ...combate(), turno: { acaoImportante: false, inicio: { x: 0, y: 0 } } };
    expect(alcanceDoMovimento(andou, tokens, 50)?.inicio).toEqual({ x: 0, y: 0 });
    expect(alcanceDoMovimento(combate(1), tokens, 50)?.tokenId).toBe('tok_z');
  });

  it('a carga encolhe o halo (Cap. 3): sobrecarregado, 4 quadrados; acima do dobro, some', () => {
    const comCarga = (carga: 'sobrecarregado' | 'imobilizado', modo?: 'manual') => ({
      ...combate(),
      ...(modo && { modoAutomacao: modo }),
      participantes: [{ ...P, carga }, ZUMBI],
    });
    expect(alcanceDoMovimento(comCarga('sobrecarregado'), tokens, 50)).toMatchObject({
      raio: 200,
      quadrados: 4,
    });
    expect(alcanceDoMovimento(comCarga('imobilizado'), tokens, 50)).toBeNull();
    // No modo Manual, a mesa não confere: o movimento é o de sempre.
    expect(alcanceDoMovimento(comCarga('imobilizado', 'manual'), tokens, 50)?.quadrados).toBe(
      MOVIMENTO_POR_TURNO,
    );
    expect(rotuloDoMovimento({ x: 0, y: 0 }, { x: 250, y: 0 }, 50, 4)).toEqual({
      texto: '5 de 4 quadrados · longe demais',
      fora: true,
    });
    expect(movimentoRestante(TURNO_NOVO, token('tok_davi', 25), 50, 4)).toBe(4);
    expect(quadradosDoTurno(combate(), undefined)).toBe(MOVIMENTO_POR_TURNO);
    expect(resumoDoTurno(TURNO_NOVO, 4)).toBe('Ação importante livre · anda até 4 quadrados');
  });

  it('some sem mapa, sem token da vez ou quando as condições não deixam andar', () => {
    expect(alcanceDoMovimento(combate(), tokens, 0)).toBeNull();
    expect(alcanceDoMovimento(combate(), [token('tok_z', 125)], 50)).toBeNull();
    const agarrado = {
      ...combate(),
      participantes: [{ ...P, condicoes: ['agarrado'] }, ZUMBI],
    };
    expect(alcanceDoMovimento(agarrado, tokens, 50)).toBeNull();
    const lentoQueAgiu = {
      ...combate(),
      participantes: [{ ...P, condicoes: ['lento'] }, ZUMBI],
      turno: { acaoImportante: true, inicio: null },
    };
    expect(alcanceDoMovimento(lentoQueAgiu, tokens, 50)).toBeNull();
    // No modo manual a mesa não trava nada: o halo volta.
    expect(alcanceDoMovimento({ ...agarrado, modoAutomacao: 'manual' }, tokens, 50)).not.toBeNull();
  });

  it('o rótulo do arrasto conta os quadrados e avisa quando passa do limite', () => {
    const inicio = { x: 0, y: 0 };
    expect(rotuloDoMovimento(inicio, { x: 200, y: 0 }, 50)).toEqual({
      texto: '4 de 6 quadrados',
      fora: false,
    });
    // Meio quadrado de folga, como no servidor.
    expect(rotuloDoMovimento(inicio, { x: 320, y: 0 }, 50).fora).toBe(false);
    expect(rotuloDoMovimento(inicio, { x: 330, y: 0 }, 50)).toEqual({
      texto: '6,6 de 6 quadrados · longe demais',
      fora: true,
    });
  });
});

describe('mira no mapa (issue 238)', () => {
  const pistola: ArmaOp2 = {
    nome: 'Pistola',
    base: 'RA',
    bonus: 3,
    alcance: 'curto',
    quadrados: 1,
    dispersa: false,
  };
  const comArmas: ParticipanteDoCombate = { ...P, armas: [pistola] };

  it('armaDaMira acha a arma da ficha ou o golpe da ameaça; a descrita na hora não tem alcance', () => {
    expect(armaDaMira({ tipo: 'arma', indice: 0 }, comArmas)).toEqual(pistola);
    expect(armaDaMira({ tipo: 'arma', indice: 3 }, comArmas)).toBeNull();
    const garras = {
      nome: 'Garras',
      base: 'RA',
      bonus: 2,
      alcance: 'corpo',
      quadrados: 1,
    } as const;
    const zumbi = { ...ZUMBI, ficha: { golpes: [garras] } } as unknown as ParticipanteDoCombate;
    expect(armaDaMira({ tipo: 'golpe', indice: 0 }, zumbi)).toMatchObject({
      nome: 'Garras',
      dispersa: false,
    });
    expect(armaDaMira({ tipo: 'outra' }, comArmas)).toBeNull();
    expect(armaDaMira({ tipo: 'escolher' }, comArmas)).toBeNull();
  });

  it('textoDaMira diz a distância e avisa da metade da Dispersa e de fora de alcance', () => {
    expect(textoDaMira(pistola, 4)).toEqual({
      texto: '4 quadrados · 6 m',
      aviso: null,
      fora: false,
    });
    expect(textoDaMira(pistola, 8)).toEqual({
      texto: '8 quadrados · 12 m',
      aviso: 'Fora de alcance',
      fora: true,
    });
    const espingarda = { ...pistola, nome: 'Espingarda', dispersa: true };
    expect(textoDaMira(espingarda, 10).aviso).toBe('Alcance médio: Dispersa causa metade do dano');
    expect(textoDaMira(espingarda, 10).fora).toBe(false);
    // Sem arma conhecida (a descrita na hora), só a distância.
    expect(textoDaMira(null, 1)).toEqual({ texto: '1 quadrado · 1,5 m', aviso: null, fora: false });
  });
});

describe('os botões de ataque da HUD', () => {
  const arma = (nome: string, extra: Partial<ArmaOp2> = {}): ArmaOp2 => ({
    ...DESARMADO,
    nome,
    base: 'RA',
    bonus: 1,
    ...extra,
  });

  it('o ícone sai do alcance e do nome: punho, lâmina, impacto, fogo e disparo', () => {
    expect(iconeDaArma(DESARMADO)).toBe('punho');
    expect(iconeDaArma(arma('Faca / Canivete (Leve)'))).toBe('lamina');
    expect(iconeDaArma(arma('Espada / Katana (De guerra)'))).toBe('lamina');
    expect(iconeDaArma(arma('Marreta / Montante (Pesada)'))).toBe('martelo');
    expect(iconeDaArma(arma('Facão / Porrete (Média)'))).toBe('martelo');
    expect(iconeDaArma(arma('Pistola / Revólver', { alcance: 'curto' }))).toBe('pistola');
    expect(iconeDaArma(arma('Besta de caça / Balestra', { alcance: 'medio' }))).toBe('target');
    expect(iconeDaArma(arma('Disparador de dardos', { alcance: 'curto' }))).toBe('target');
  });

  it('os nomes curtos tiram o grupo e os outros nomes; duas ações da mesma arma levam a ação', () => {
    expect(
      nomesCurtos([
        'Faca / Canivete (Leve)',
        'Pistola / Revólver',
        'Fuzil de assalto (Tiro)',
        'Fuzil de assalto (Rajada)',
        'Escopeta',
      ]),
    ).toEqual(['Faca', 'Pistola', 'Fuzil · Tiro', 'Fuzil · Rajada', 'Escopeta']);
  });

  it('a dica traz o nome inteiro, o alcance e o dano', () => {
    expect(dicaDaArma(DESARMADO)).toBe('Desarmado · Corpo a corpo · RB');
    expect(dicaDaArma(arma('Rifle de precisão', { bonus: 4, alcance: 'longo' }))).toBe(
      'Rifle de precisão · Alcance longo · RA+4',
    );
    expect(dicaDaArma(arma('Disparador de dardos', { alcance: 'curto', sonifero: true }))).toBe(
      'Disparador de dardos · Alcance curto · Sonífero, sem dano',
    );
  });
});
