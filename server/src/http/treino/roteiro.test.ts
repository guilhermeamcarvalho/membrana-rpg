// O roteiro do Mestre do treino, peça por peça: o que ele faz em cada situação da mesa.
import { describe, expect, it } from 'vitest';
import {
  estadoVazioDaMesa,
  ID_DA_RITA_NO_COMBATE,
  ID_DO_VULTO_NO_COMBATE,
  rngComSemente,
  type EstadoDaMesa,
  type EventoDaMesa,
  type ParticipanteDoCombate,
  type TokenNaMesa,
} from '@membrana/shared';
import { FICHA_DO_VULTO, ID_DO_VULTO, NOME_DO_VULTO } from './caso.ts';
import {
  memoriaNova,
  proximoPasso,
  registrarSinais,
  type ContextoDoRoteiro,
  type MemoriaDoTreino,
} from './roteiro.ts';

const MESTRE = 'usr_mestre';
const ctx = (vida = { pv: 16, pvMax: 16 }): ContextoDoRoteiro => ({
  mestreId: MESTRE,
  fichaDoVulto: FICHA_DO_VULTO,
  nomeDoVulto: NOME_DO_VULTO,
  ameacaId: ID_DO_VULTO,
  vida: () => vida,
  sorteio: rngComSemente(3),
});

const token = (campos: Partial<TokenNaMesa>): TokenNaMesa => ({
  id: 'tok',
  nome: 'x',
  imagem: null,
  x: 0,
  y: 0,
  tamanho: 1,
  oculto: false,
  personagemId: null,
  donoId: null,
  ...campos,
});
const RITA = token({
  id: 'tok_rita',
  nome: 'Rita Paiva',
  x: 360,
  y: 440,
  personagemId: 'chr_rita',
  donoId: 'usr_ana',
});
const VULTO = token({ id: 'tok_vulto', nome: NOME_DO_VULTO, x: 440, y: 440 });

const participante = (
  id: string,
  campos: Partial<ParticipanteDoCombate> = {},
): ParticipanteDoCombate => ({
  id,
  tipo: id === ID_DA_RITA_NO_COMBATE ? 'jogador' : 'npc',
  nome: id,
  tokenId: null,
  donoId: null,
  personagemId: id === ID_DA_RITA_NO_COMBATE ? 'chr_rita' : null,
  iniciativa: 5,
  oculto: false,
  incapacitado: false,
  condicoes: [],
  ...(id === ID_DO_VULTO_NO_COMBATE && { pv: 7, pvMax: 7, ficha: FICHA_DO_VULTO }),
  ...campos,
});

/** A mesa no meio do combate, na vez de `daVez`. */
function emCombate(
  daVez: 0 | 1,
  extra: Partial<NonNullable<EstadoDaMesa['combate']>> = {},
): EstadoDaMesa {
  return {
    ...estadoVazioDaMesa(),
    tokens: [RITA, VULTO],
    combate: {
      ativo: true,
      rodada: 1,
      turnoIndex: daVez,
      participantes: [participante(ID_DO_VULTO_NO_COMBATE), participante(ID_DA_RITA_NO_COMBATE)],
      ...extra,
    },
  };
}

const PASSOS_ATE_O_COMBATE = [
  'abertura',
  'sala',
  'perto',
  'pedir-teste',
  'resultado',
  'bilhete',
  'dica-pista',
  'barulho',
  'luz',
  'vulto-aparece',
  'vulto-chega',
  'preparar',
  'convite-combate',
  'iniciativa-vulto',
];
const noCombate = (campos: Partial<MemoriaDoTreino> = {}): MemoriaDoTreino => ({
  ...memoriaNova(),
  entrou: true,
  falou: true,
  teste: 'sucesso',
  apresentou: true,
  feitos: PASSOS_ATE_O_COMBATE,
  ...campos,
});

describe('registrarSinais', () => {
  const chat = (narracao: boolean): EventoDaMesa => ({
    type: 'chat.message',
    id: 'm',
    autorId: 'usr_ana',
    texto: 'oi',
    para: null,
    narracao,
    em: '',
    seq: 1,
  });

  it('a jogadora falou no chat; a narração não conta', () => {
    expect(registrarSinais(memoriaNova(), [chat(true)], 'usr_ana', MESTRE).falou).toBe(false);
    expect(registrarSinais(memoriaNova(), [chat(false)], 'usr_ana', MESTRE).falou).toBe(true);
  });

  it('o que o mestre manda não é sinal da jogadora', () => {
    expect(registrarSinais(memoriaNova(), [chat(false)], MESTRE, MESTRE)).toEqual(memoriaNova());
  });

  it('o ataque da Rita conta mesmo resolvido no comando do mestre (a reação do vulto)', () => {
    const resolvido = (atacanteId: string) =>
      ({ type: 'combat.attackResolved', atacanteId, seq: 1 }) as unknown as EventoDaMesa;
    const doVulto = registrarSinais(
      memoriaNova(),
      [resolvido(ID_DO_VULTO_NO_COMBATE)],
      MESTRE,
      MESTRE,
    );
    expect(doVulto.ritaAtacou).toBe(false);
    const daRita = registrarSinais(
      memoriaNova(),
      [resolvido(ID_DA_RITA_NO_COMBATE)],
      MESTRE,
      MESTRE,
    );
    expect(daRita.ritaAtacou).toBe(true);
  });

  it('o teste de Percepção só conta depois do pedido do mestre', () => {
    const teste = (veredito: string): EventoDaMesa =>
      ({
        type: 'test.resolved',
        registro: { periciaId: 'percepcao', resultado: { veredito } },
        seq: 1,
      }) as unknown as EventoDaMesa;
    expect(registrarSinais(memoriaNova(), [teste('sucesso')], 'usr_ana', MESTRE).teste).toBeNull();
    const pedido = { ...memoriaNova(), feitos: ['pedir-teste'] };
    expect(registrarSinais(pedido, [teste('critico')], 'usr_ana', MESTRE).teste).toBe('sucesso');
    expect(registrarSinais(pedido, [teste('falhaCritica')], 'usr_ana', MESTRE).teste).toBe('falha');
  });
});

describe('proximoPasso', () => {
  it('sem a jogadora na mesa, o mestre espera', () => {
    const estado = { ...estadoVazioDaMesa(), tokens: [RITA, VULTO] };
    expect(proximoPasso(estado, memoriaNova(), ctx())).toBeNull();
  });

  it('pede Percepção só quando a Rita chega perto da mancha', () => {
    const memoria = { ...memoriaNova(), entrou: true, falou: true, feitos: ['abertura', 'sala'] };
    const longe = { ...estadoVazioDaMesa(), tokens: [RITA, VULTO] };
    expect(proximoPasso(longe, memoria, ctx())).toBeNull();
    const perto = { ...longe, tokens: [{ ...RITA, x: 400, y: 600 }, VULTO] };
    expect(proximoPasso(perto, memoria, ctx())?.id).toBe('perto');
  });

  it('o vulto se esquiva do golpe de corpo a corpo, rolando a Acrobacia dele', () => {
    const estado = emCombate(1, {
      ataque: {
        id: 'atq_1',
        atacanteId: ID_DA_RITA_NO_COMBATE,
        alvoId: ID_DO_VULTO_NO_COMBATE,
        arma: {
          nome: 'Faca',
          base: 'RA',
          bonus: 1,
          alcance: 'corpo',
          quadrados: 1,
          dispersa: false,
        },
        distancia: 1,
        metade: false,
        bonusDano: 0,
        fracoAoElemento: false,
        cobertura: false,
        reacoes: ['esquivar', 'revidar', 'nenhuma'],
        fase: 'reacao',
      },
    });
    const passo = proximoPasso(estado, noCombate(), ctx());
    expect(passo?.comando).toMatchObject({ type: 'combat.attackReact', reacao: 'esquivar' });
    if (passo?.comando.type !== 'combat.attackReact') throw new Error('sem reação');
    expect(passo.comando.dados?.valores).toHaveLength(2);
  });

  it('no ataque contra a Rita, quem reage é a jogadora', () => {
    const estado = emCombate(0, {
      ataque: {
        id: 'atq_1',
        atacanteId: ID_DO_VULTO_NO_COMBATE,
        alvoId: ID_DA_RITA_NO_COMBATE,
        arma: {
          nome: 'Garras',
          base: 'RA',
          bonus: 1,
          alcance: 'corpo',
          quadrados: 1,
          dispersa: false,
        },
        distancia: 1,
        metade: false,
        bonusDano: 0,
        fracoAoElemento: false,
        cobertura: false,
        reacoes: ['esquivar', 'nenhuma'],
        fase: 'reacao',
      },
    });
    expect(proximoPasso(estado, noCombate(), ctx())).toBeNull();
  });

  it('na vez dele, longe da Rita, o vulto chega perto antes de atacar', () => {
    const estado = { ...emCombate(0), tokens: [RITA, { ...VULTO, x: 1700, y: 1300 }] };
    expect(proximoPasso(estado, noCombate(), ctx())?.comando).toMatchObject({
      type: 'token.move',
      tokenId: VULTO.id,
      y: RITA.y,
    });
  });

  it('colado na Rita, ataca com as garras e lembra que já agiu nesta vez', () => {
    const passo = proximoPasso(emCombate(0), noCombate(), ctx());
    expect(passo?.comando).toMatchObject({
      type: 'combat.attackDeclare',
      atacanteId: ID_DO_VULTO_NO_COMBATE,
      alvoId: ID_DA_RITA_NO_COMBATE,
      arma: { nome: 'Garras' },
    });
    expect(passo?.lembrar).toEqual({ agiuEm: '1:0' });
  });

  it('depois de atacar, passa a vez; na vez da Rita, espera', () => {
    expect(proximoPasso(emCombate(0), noCombate({ agiuEm: '1:0' }), ctx())?.comando).toEqual({
      type: 'combat.nextTurn',
    });
    expect(proximoPasso(emCombate(1), noCombate(), ctx())).toBeNull();
  });

  it('foge quando a Rita fica com metade do PV, se ela já atacou', () => {
    const atacou = noCombate({ ritaAtacou: true });
    expect(proximoPasso(emCombate(0), atacou, ctx({ pv: 8, pvMax: 16 }))?.id).toBe('fuga');
  });

  it('com a Rita ferida e sem ter atacado, o vulto hesita e deixa a vez para ela', () => {
    const ferida = ctx({ pv: 8, pvMax: 16 });
    expect(proximoPasso(emCombate(0), noCombate(), ferida)?.id).toBe('hesita');
    const hesitou = noCombate({ feitos: [...PASSOS_ATE_O_COMBATE, 'hesita'] });
    const passo = proximoPasso(emCombate(0), hesitou, ferida);
    expect(passo?.comando).toEqual({ type: 'combat.nextTurn' });
    expect(passo?.lembrar).toEqual({ agiuEm: '1:0' });
  });

  it('depois da fuga: encerra o combate, esconde o vulto e fecha a cena', () => {
    const fugiu = noCombate({ feitos: [...PASSOS_ATE_O_COMBATE, 'fuga'] });
    expect(proximoPasso(emCombate(0), fugiu, ctx())?.comando).toEqual({ type: 'combat.end' });
    const semCombate = { ...emCombate(0), combate: null };
    expect(proximoPasso(semCombate, fugiu, ctx())?.comando).toMatchObject({
      type: 'token.update',
      oculto: true,
    });
    const escondido = { ...fugiu, feitos: [...fugiu.feitos, 'vulto-some'] };
    expect(proximoPasso(semCombate, escondido, ctx())?.id).toBe('fim');
    const fim = { ...escondido, feitos: [...escondido.feitos, 'fim'] };
    expect(proximoPasso(semCombate, fim, ctx())).toBeNull();
  });

  it('caído, o vulto também some do mapa (a narração diz que ele vira fumaça)', () => {
    const caiu = noCombate({ feitos: [...PASSOS_ATE_O_COMBATE, 'queda'] });
    const semCombate = { ...emCombate(0), combate: null };
    expect(proximoPasso(semCombate, caiu, ctx())?.comando).toMatchObject({
      type: 'token.update',
      oculto: true,
    });
  });
});
