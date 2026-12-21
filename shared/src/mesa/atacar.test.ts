import { describe, expect, it } from 'vitest';
import {
  armaDoAlcanceDoItem,
  armasDosItens,
  DESARMADO,
  resolverAtaque,
  type ArmaOp2,
} from '../regras/op2/ataque.ts';
import { ITENS_PRONTOS } from '../regras/itens-prontos.ts';
import type { EstadoDoCombate, ParticipanteDoCombate } from '../schemas/mesa.ts';
import { motivoParaNaoAtacar, motivoParaNaoConjurar } from './atacar.ts';

const DAVI: ParticipanteDoCombate = {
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
  ...DAVI,
  id: 'p_zumbi',
  tipo: 'npc',
  nome: 'Zumbi',
  tokenId: 'tok_z',
  donoId: null,
  personagemId: null,
};
const PISTOLA: ArmaOp2 = { ...DESARMADO, nome: 'Pistola', base: 'RA', bonus: 3, alcance: 'curto' };

const combate = (extra: Partial<EstadoDoCombate> = {}): EstadoDoCombate => ({
  ativo: true,
  rodada: 1,
  turnoIndex: 0,
  participantes: [DAVI, ZUMBI],
  turno: { acaoImportante: false, inicio: null },
  ...extra,
});

const jogador = (extra: Partial<Parameters<typeof motivoParaNaoAtacar>[0]> = {}) =>
  motivoParaNaoAtacar({ combate: combate(), atacante: DAVI, mestre: false, ...extra });

describe('motivoParaNaoAtacar: o porquê antes de abrir o ataque', () => {
  it('na vez, com a ação livre e o alvo ao alcance: dá para atacar', () => {
    expect(jogador()).toBeNull();
    expect(jogador({ alvo: ZUMBI, arma: PISTOLA, distancia: 4 })).toBeNull();
    // Sem mapa (distância nula), o alcance não é conferido.
    expect(jogador({ alvo: ZUMBI, arma: PISTOLA, distancia: null })).toBeNull();
    expect(jogador({ carga: { nome: 'Fuzil', atual: 1 } })).toBeNull();
  });

  it('o combate trava: modo manual, ataque em andamento, atacante incapacitado', () => {
    expect(jogador({ combate: combate({ modoAutomacao: 'manual' }) })).toBe(
      'O combate está no modo manual: role e aplique o dano à mão.',
    );
    expect(
      jogador({
        combate: combate({ ataque: { id: 'atq' } as NonNullable<EstadoDoCombate['ataque']> }),
      }),
    ).toBe('Há um ataque esperando resolução: termine-o antes.');
    expect(jogador({ atacante: { ...DAVI, incapacitado: true } })).toBe('Davi está incapacitado.');
  });

  it('o turno trava o jogador: fora da vez, ação já usada, Inconsciente, Lento que andou', () => {
    expect(jogador({ combate: combate({ turnoIndex: 1 }) })).toBe('Só dá para atacar na sua vez.');
    expect(jogador({ combate: combate({ turno: { acaoImportante: true, inicio: null } }) })).toBe(
      'Você já usou a ação importante deste turno. Mova-se ou encerre o turno.',
    );
    expect(jogador({ atacante: { ...DAVI, condicoes: ['inconsciente'] } })).toBe(
      'Davi está Inconsciente: não age.',
    );
    const andou = combate({ turno: { acaoImportante: false, inicio: { x: 0, y: 0 } } });
    expect(jogador({ combate: andou, atacante: { ...DAVI, condicoes: ['lento'] } })).toBe(
      'Lento: quem andou neste turno não usa a ação importante.',
    );
    // Lento que ainda não andou ataca.
    expect(jogador({ atacante: { ...DAVI, condicoes: ['lento'] } })).toBeNull();
  });

  it('o mestre ataca pela ameaça sem esperar vez nem gastar a ação', () => {
    const daVez = combate({ turnoIndex: 1, turno: { acaoImportante: true, inicio: null } });
    expect(motivoParaNaoAtacar({ combate: daVez, atacante: ZUMBI, mestre: true })).toBeNull();
  });

  it('um participante sem personagem não gasta a ação importante', () => {
    const semPersonagem = { ...DAVI, personagemId: null };
    const usada = combate({
      participantes: [semPersonagem, ZUMBI],
      turno: { acaoImportante: true, inicio: null },
    });
    expect(jogador({ combate: usada, atacante: semPersonagem })).toBeNull();
  });

  it('o alvo trava: o próprio atacante ou já morto', () => {
    expect(jogador({ alvo: DAVI })).toBe('Escolha outro alvo.');
    expect(jogador({ alvo: { ...ZUMBI, morto: true } })).toBe('Zumbi já morreu.');
  });

  it('fora do alcance da arma, com a distância arredondada como o servidor', () => {
    expect(jogador({ alvo: ZUMBI, arma: PISTOLA, distancia: 8.04 })).toBe(
      'Zumbi está fora do alcance de Pistola (8 quadrados).',
    );
    expect(jogador({ alvo: ZUMBI, arma: DESARMADO, distancia: 3.25 })).toBe(
      'Zumbi está fora do alcance de Desarmado (3,3 quadrados).',
    );
  });

  it('a arma que gasta carga, sem carga', () => {
    expect(jogador({ carga: { nome: 'Fuzil de assalto', atual: 0 } })).toBe(
      'Fuzil de assalto está sem carga: recarregue antes.',
    );
  });
});

describe('motivoParaNaoConjurar', () => {
  const conjurador: ParticipanteDoCombate = {
    id: 'p_davi',
    tipo: 'jogador',
    nome: 'Davi',
    tokenId: null,
    donoId: 'usr_bia',
    personagemId: 'chr_davi',
    iniciativa: 10,
    oculto: false,
    incapacitado: false,
    condicoes: [],
  };
  const outro = { ...conjurador, id: 'p_z', nome: 'Zumbi', personagemId: null };
  const na = (
    extra: Partial<EstadoDoCombate> = {},
    p: ParticipanteDoCombate = conjurador,
  ): EstadoDoCombate => ({
    ativo: true,
    rodada: 1,
    turnoIndex: 0,
    participantes: [p, outro],
    ...extra,
  });

  it('na vez, com a ação, conjura', () => {
    expect(motivoParaNaoConjurar(na(), conjurador)).toBeNull();
  });

  it('conjurar é a ação importante: as mesmas travas do ataque', () => {
    expect(motivoParaNaoConjurar(na({ turnoIndex: 1 }), conjurador)).toBe(
      'Só dá para conjurar na sua vez.',
    );
    expect(
      motivoParaNaoConjurar(na({ turno: { acaoImportante: true, inicio: null } }), conjurador),
    ).toBe('Você já usou a ação importante deste turno. Mova-se ou encerre o turno.');
    const caido = { ...conjurador, incapacitado: true };
    expect(motivoParaNaoConjurar(na({}, caido), caido)).toBe('Davi está incapacitado.');
    const lento = { ...conjurador, condicoes: ['lento'] };
    expect(
      motivoParaNaoConjurar(
        na({ turno: { acaoImportante: false, inicio: { x: 0, y: 0 } } }, lento),
        lento,
      ),
    ).toBe('Lento: quem andou neste turno não usa a ação importante.');
  });
});

describe('Taser e alcance de itens táticos', () => {
  it('armasDosItens inclui Taser sem dano e com carga; resolverAtaque não causa dano', () => {
    const taser = ITENS_PRONTOS.find((i) => i.nome === 'Taser');
    if (!taser) throw new Error('Taser ausente');
    const armas = armasDosItens([{ id: 'taser_1', ...taser, equipado: true }]);
    expect(armas).toHaveLength(2);
    const armaTaser = armas[1];
    expect(armaTaser).toMatchObject({
      nome: 'Taser',
      alcance: 'corpo',
      taser: true,
      itemId: 'taser_1',
      consomeCarga: true,
    });
    if (!armaTaser) throw new Error('armaTaser ausente');

    const res = resolverAtaque({
      reacao: 'nenhuma',
      arma: armaTaser,
      ataque: {
        total: 10,
        ra: 6,
        rb: 4,
        veredito: 'sucesso',
        dados: [
          { tipo: 'd6', valor: 6, descartado: false },
          { tipo: 'd6', valor: 4, descartado: false },
        ],
      },
      defesa: null,
    });
    expect(res.acertou).toBe(true);
    expect(res.dano).toBe(0);
    expect(res.calculo).toBeNull();
  });

  it('armaDoAlcanceDoItem traduz os alcances dos itens táticos para a mira', () => {
    expect(armaDoAlcanceDoItem('Spray de pimenta', 'corpo-a-corpo')).toMatchObject({
      alcance: 'corpo',
      quadrados: 1,
    });
    expect(armaDoAlcanceDoItem('Granada', 'curto')).toMatchObject({
      alcance: 'curto',
      quadrados: 1,
    });
  });
});
