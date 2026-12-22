// Segredo só escondido na tela não é segredo. Cada campo secreto do estado leva uma marca única;
// o teste serializa tudo o que o jogador recebe e procura cada marca: tem que dar zero.
// Feature nova com campo secreto? Acrescente a marca em SEGREDOS e o dado no estado abaixo.
import { describe, expect, it } from 'vitest';
import {
  estadoVazioDaMesa,
  type EstadoDaMesa,
  type EventoDaMesa,
  type PoiNaMesa,
  type PropNaMesa,
  type RegistroDeTeste,
  type TokenNaMesa,
} from '@membrana/shared';
import { projetarEstado, projetarEventos, projetarRegistro, type Espectador } from './projecao.ts';

const SEGREDOS = {
  tokenOculto: 'SEGREDO-TOKEN-OCULTO',
  tokenNoBreu: 'SEGREDO-TOKEN-NO-BREU',
  propNoBreu: 'SEGREDO-PROP-NO-BREU',
  notaDaSala: 'SEGREDO-NOTA-DA-SALA',
  nomeDaSala: 'SEGREDO-NOME-DA-SALA',
  pistaNaoDescoberta: 'SEGREDO-PISTA-NAO-DESCOBERTA',
  textoNaoDescoberto: 'SEGREDO-TEXTO-NAO-DESCOBERTO',
  imagemDaPistaSecreta: 'SEGREDO-IMAGEM-PISTA',
  pistaOculta: 'SEGREDO-PISTA-OCULTA',
  notaDoMestre: 'SEGREDO-NOTA-DO-MESTRE',
  pistaDeOutro: 'SEGREDO-PISTA-DE-OUTRO',
  guia: 'SEGREDO-GUIA-DE-CENA',
  escudo: 'SEGREDO-ESCUDO',
  rolagemSecreta: 'SEGREDO-ROLAGEM',
  sussurro: 'SEGREDO-SUSSURRO',
  infoDeOutro: 'SEGREDO-INFO-DE-OUTRO',
  contextoPoi: 'SEGREDO-CONTEXTO-POI',
  infoPoi: 'SEGREDO-INFO-POI',
  desafioPoi: 'SEGREDO-DESAFIO-POI',
  poiNoBreu: 'SEGREDO-POI-NO-BREU',
} as const;

const ANA: Espectador = { id: 'usr_ana', papel: 'mestre', personagemId: null };
const BIA: Espectador = { id: 'usr_bia', papel: 'jogador', personagemId: 'chr_davi' };
const CAIO: Espectador = { id: 'usr_caio', papel: 'jogador', personagemId: 'chr_rita' };

const BREU = {
  id: 'nev_1',
  modo: 'cobrir' as const,
  forma: { tipo: 'retangulo' as const, x: 500, y: 500, largura: 200, altura: 200 },
};

const token = (campos: Partial<TokenNaMesa> & { id: string }): TokenNaMesa => ({
  nome: campos.id,
  imagem: null,
  x: 100,
  y: 100,
  tamanho: 1,
  oculto: false,
  personagemId: null,
  donoId: null,
  ...campos,
});

const prop = (campos: Partial<PropNaMesa> & { id: string }): PropNaMesa => ({
  imagem: 'caixao',
  x: 100,
  y: 100,
  tamanho: 1,
  rotacao: 0,
  travado: false,
  ordem: 0,
  ...campos,
});

/** Uma mesa com um segredo de cada tipo. */
function mesaCheiaDeSegredos(): EstadoDaMesa {
  return {
    ...estadoVazioDaMesa(),
    breu: [BREU],
    tokens: [
      token({ id: 'tok_davi', personagemId: 'chr_davi', donoId: BIA.id }),
      token({ id: SEGREDOS.tokenOculto, nome: SEGREDOS.tokenOculto, oculto: true }),
      token({ id: SEGREDOS.tokenNoBreu, nome: SEGREDOS.tokenNoBreu, x: 600, y: 600 }),
      // O token da própria Bia, mesmo sob o breu, ela vê.
      token({ id: 'tok_bia_no_breu', personagemId: 'chr_davi', donoId: BIA.id, x: 650, y: 650 }),
    ],
    props: [prop({ id: 'prp_mesa' }), prop({ id: SEGREDOS.propNoBreu, x: 600, y: 600 })],
    salas: [
      { id: 'sala_1', nome: SEGREDOS.nomeDaSala, area: [], notasMestre: SEGREDOS.notaDaSala },
    ],
    pois: [
      {
        id: 'poi_1',
        salaId: 'sala_1',
        numero: 1,
        nome: 'Balcão',
        descricao: 'Balcão de madeira',
        x: 50,
        y: 50,
        pericias: [{ periciaId: 'percepcao' }],
        informacoes: [
          {
            id: 'inf_1',
            periciaId: 'percepcao',
            nivel: 7,
            texto: SEGREDOS.infoPoi,
            descoberta: false,
          },
        ],
        desafio: {
          tipo: 'tranca',
          descricao: SEGREDOS.desafioPoi,
          tranca: {
            dados: { quantidade: 2, faces: 6 },
            tentativasMaximas: 6,
            arrombar: { dt: 10, pa: 10 },
          },
        },
        estadoDesafio: {
          tipo: 'tranca',
          senha: [3, 5],
          tentativasUsadas: 0,
          emperrada: false,
          progressoArrombar: 0,
          aberta: false,
          historico: [],
        },
        contextoMestre: SEGREDOS.contextoPoi,
      },
      {
        id: 'poi_no_breu',
        salaId: null,
        numero: 2,
        nome: SEGREDOS.poiNoBreu,
        descricao: SEGREDOS.poiNoBreu,
        x: 600,
        y: 600,
        pericias: [],
        informacoes: [],
        desafio: null,
        contextoMestre: '',
      },
    ],
    pistas: [
      {
        id: 'pst_aberta',
        titulo: 'Carta rasgada',
        texto: 'Faltam as últimas linhas.',
        imagem: 'pista:carta',
        notaMestre: SEGREDOS.notaDoMestre,
        x: 10,
        y: 10,
        visivel: true,
        descoberta: true,
      },
      {
        id: 'pst_tarja',
        titulo: SEGREDOS.pistaNaoDescoberta,
        texto: SEGREDOS.textoNaoDescoberto,
        imagem: SEGREDOS.imagemDaPistaSecreta,
        notaMestre: SEGREDOS.notaDoMestre,
        x: 20,
        y: 20,
        visivel: true,
        descoberta: false,
      },
      {
        id: SEGREDOS.pistaOculta,
        titulo: SEGREDOS.pistaOculta,
        texto: SEGREDOS.pistaOculta,
        imagem: SEGREDOS.imagemDaPistaSecreta,
        notaMestre: SEGREDOS.notaDoMestre,
        x: 30,
        y: 30,
        visivel: false,
        descoberta: false,
      },
      {
        id: 'pst_do_caio',
        titulo: SEGREDOS.pistaDeOutro,
        texto: SEGREDOS.pistaDeOutro,
        imagem: SEGREDOS.imagemDaPistaSecreta,
        notaMestre: SEGREDOS.notaDoMestre,
        x: 40,
        y: 40,
        visivel: false,
        descoberta: true,
      },
      {
        id: 'pst_da_bia',
        titulo: 'Chave pequena',
        texto: 'Tem um número gravado.',
        notaMestre: SEGREDOS.notaDoMestre,
        x: 50,
        y: 50,
        visivel: false,
        descoberta: true,
      },
    ],
    comAlguem: [
      { pistaId: 'pst_do_caio', personagemId: 'chr_rita', apresentada: false, em: 'x' },
      { pistaId: 'pst_da_bia', personagemId: 'chr_davi', apresentada: false, em: 'x' },
      { pistaId: 'pst_aberta', personagemId: 'chr_rita', apresentada: true, em: 'x' },
    ],
    guia: SEGREDOS.guia,
    escudo: SEGREDOS.escudo,
  };
}

/** Eventos de cada tipo que carregam segredo, como o servidor gera. */
function eventosComSegredos(estado: EstadoDaMesa): EventoDaMesa[] {
  return [
    { type: 'mesa.estado', estado: projetarEstado(ANA, estado), seq: 1 },
    { type: 'token.moved', tokenId: SEGREDOS.tokenOculto, x: 1, y: 1, seq: 2 },
    { type: 'token.dragging', tokenId: SEGREDOS.tokenNoBreu, x: 610, y: 610, seq: 3 },
    {
      type: 'token.changed',
      tokenId: SEGREDOS.tokenOculto,
      token: estado.tokens[1] ?? null,
      seq: 4,
    },
    {
      type: 'prop.changed',
      propId: SEGREDOS.propNoBreu,
      prop: estado.props[1] ?? null,
      seq: 4,
    },
    { type: 'prop.dragging', propId: SEGREDOS.propNoBreu, x: 620, y: 620, seq: 4 },
    {
      type: 'room.updated',
      salaId: 'sala_1',
      sala: estado.salas[0] ?? null,
      seq: 5,
    },
    {
      type: 'clue.changed',
      pistaId: 'pst_tarja',
      pista: estado.pistas[1] ?? null,
      seq: 6,
    },
    {
      type: 'clue.changed',
      pistaId: SEGREDOS.pistaOculta,
      pista: estado.pistas[2] ?? null,
      seq: 7,
    },
    {
      type: 'clue.received',
      item: {
        pistaId: 'pst_do_caio',
        personagemId: 'chr_rita',
        apresentada: false,
        em: 'x',
        titulo: SEGREDOS.pistaDeOutro,
        texto: SEGREDOS.pistaDeOutro,
      },
      seq: 8,
    },
    { type: 'clue.revoked', pistaId: SEGREDOS.pistaDeOutro, personagemId: 'chr_rita', seq: 9 },
    {
      type: 'dice.rolled',
      autorId: ANA.id,
      expressao: SEGREDOS.rolagemSecreta,
      dados: [6],
      total: 6,
      secreta: true,
      seq: 10,
    },
    {
      type: 'chat.message',
      id: 'msg_1',
      autorId: ANA.id,
      texto: SEGREDOS.sussurro,
      para: CAIO.id,
      narracao: false,
      em: 'x',
      seq: 11,
    },
    {
      type: 'poi.infoRevealed',
      poiId: 'poi_1',
      personagemIds: ['chr_rita'],
      texto: SEGREDOS.infoDeOutro,
      seq: 12,
    },
    { type: 'poi.changed', poiId: 'poi_1', poi: estado.pois[0] ?? null, seq: 13 },
    { type: 'poi.changed', poiId: 'poi_no_breu', poi: estado.pois[1] ?? null, seq: 14 },
  ];
}

function vazados(recebido: unknown): string[] {
  const json = JSON.stringify(recebido);
  return Object.values(SEGREDOS).filter((s) => json.includes(s));
}

describe('o que o jogador recebe', () => {
  it('nenhum campo secreto aparece no estado do jogador', () => {
    expect(vazados(projetarEstado(BIA, mesaCheiaDeSegredos()))).toEqual([]);
  });

  it('nenhum campo secreto aparece nos eventos do jogador', () => {
    const estado = mesaCheiaDeSegredos();
    expect(vazados(projetarEventos(BIA, eventosComSegredos(estado), estado, estado))).toEqual([]);
  });

  it('o mestre recebe tudo', () => {
    const estado = mesaCheiaDeSegredos();
    const todos = Object.values(SEGREDOS).sort();
    const doEstado = vazados(projetarEstado(ANA, estado));
    const dosEventos = vazados(projetarEventos(ANA, eventosComSegredos(estado), estado, estado));
    expect([...new Set([...doEstado, ...dosEventos])].sort()).toEqual(todos);
    expect(projetarEventos(ANA, eventosComSegredos(estado), estado, estado)).toEqual(
      eventosComSegredos(estado),
    );
  });

  it('o jogador vê o que é dele e o que é do grupo', () => {
    const visao = projetarEstado(BIA, mesaCheiaDeSegredos());
    expect(visao.papel).toBe('jogador');
    expect(visao.tokens.map((t) => t.id)).toEqual(['tok_davi', 'tok_bia_no_breu']);
    expect(visao.props.map((p) => p.id)).toEqual(['prp_mesa']);
    expect(visao.breu).toEqual([BREU]);
    expect(visao.pistas).toEqual([
      {
        id: 'pst_aberta',
        x: 10,
        y: 10,
        descoberta: true,
        titulo: 'Carta rasgada',
        texto: 'Faltam as últimas linhas.',
        imagem: 'pista:carta',
      },
      { id: 'pst_tarja', x: 20, y: 20, descoberta: false },
    ]);
    expect(visao.inventario.map((i) => i.pistaId)).toEqual(['pst_da_bia', 'pst_aberta']);
    expect(visao).not.toHaveProperty('salas');
    expect(visao).not.toHaveProperty('guia');
    expect(visao).not.toHaveProperty('escudo');
  });

  it('a rolagem secreta e o sussurro chegam a quem rolou, a quem mandou e ao destinatário', () => {
    const estado = mesaCheiaDeSegredos();
    const eventos = eventosComSegredos(estado);
    const tipos = (quem: Espectador) =>
      projetarEventos(quem, eventos, estado, estado).map((e) => e.type);
    expect(tipos(CAIO)).toEqual(
      expect.arrayContaining(['clue.received', 'clue.revoked', 'chat.message', 'poi.infoRevealed']),
    );
    expect(tipos(CAIO)).not.toContain('dice.rolled');
    expect(tipos({ ...CAIO, id: ANA.id, papel: 'jogador' })).toContain('dice.rolled');
  });
});

describe('névoa da Membrana', () => {
  const comNevoa: EstadoDaMesa = {
    ...estadoVazioDaMesa(),
    nevoa: 70,
    tokens: [token({ id: 'tok_npc', x: 100, y: 100 })],
  };

  it('todos recebem o mesmo nível, no estado e no evento', () => {
    expect(projetarEstado(BIA, comNevoa).nevoa).toBe(70);
    expect(projetarEstado(ANA, comNevoa).nevoa).toBe(70);
    const mudou: EventoDaMesa[] = [{ type: 'mist.changed', nivel: 70, seq: 4 }];
    expect(projetarEventos(BIA, mudou, estadoVazioDaMesa(), comNevoa)).toEqual(mudou);
  });

  it('não esconde nada: o token à vista continua chegando', () => {
    expect(projetarEstado(BIA, comNevoa).tokens.map((t) => t.id)).toEqual(['tok_npc']);
  });
});

describe('tokens que entram e saem da vista', () => {
  const comNpc = (x: number, y: number): EstadoDaMesa => ({
    ...estadoVazioDaMesa(),
    breu: [BREU],
    tokens: [token({ id: 'tok_npc', x, y })],
  });

  it('NPC que sai do breu chega inteiro; que entra, some', () => {
    const noBreu = comNpc(600, 600);
    const aVista = comNpc(100, 100);
    const moveu = (x: number, y: number): EventoDaMesa[] => [
      { type: 'token.moved', tokenId: 'tok_npc', x, y, seq: 7 },
    ];

    expect(projetarEventos(BIA, moveu(100, 100), noBreu, aVista)).toEqual([
      { type: 'token.changed', tokenId: 'tok_npc', token: aVista.tokens[0], seq: 7 },
    ]);
    expect(projetarEventos(BIA, moveu(600, 600), aVista, noBreu)).toEqual([
      { type: 'token.changed', tokenId: 'tok_npc', token: null, seq: 7 },
    ]);
    expect(projetarEventos(BIA, moveu(120, 120), aVista, comNpc(120, 120))).toEqual(
      moveu(120, 120),
    );
    expect(projetarEventos(BIA, moveu(610, 610), noBreu, comNpc(610, 610))).toEqual([]);
  });

  it('breu novo esconde e revela tokens com o mesmo número de sequência', () => {
    const semBreu: EstadoDaMesa = { ...comNpc(600, 600), breu: [] };
    const comBreu = comNpc(600, 600);
    const mudou = (estado: EstadoDaMesa): EventoDaMesa[] => [
      { type: 'darkness.changed', breu: estado.breu, seq: 9 },
    ];

    expect(projetarEventos(BIA, mudou(comBreu), semBreu, comBreu)).toEqual([
      ...mudou(comBreu),
      { type: 'token.changed', tokenId: 'tok_npc', token: null, seq: 9 },
    ]);
    expect(projetarEventos(BIA, mudou(semBreu), comBreu, semBreu)).toEqual([
      ...mudou(semBreu),
      { type: 'token.changed', tokenId: 'tok_npc', token: semBreu.tokens[0], seq: 9 },
    ]);
  });

  it('token ocultado pelo mestre some da vista do jogador', () => {
    const visivel = comNpc(100, 100);
    const oculto: EstadoDaMesa = {
      ...visivel,
      tokens: [token({ id: 'tok_npc', oculto: true })],
    };
    const evento: EventoDaMesa = {
      type: 'token.changed',
      tokenId: 'tok_npc',
      token: oculto.tokens[0] ?? null,
      seq: 3,
    };
    expect(projetarEventos(BIA, [evento], visivel, oculto)).toEqual([{ ...evento, token: null }]);
    // Já estava fora da vista: nada a mandar.
    expect(projetarEventos(BIA, [evento], oculto, oculto)).toEqual([]);
  });

  it('pista que deixa de ser visível vira null; que nunca foi, não chega', () => {
    const base = mesaCheiaDeSegredos();
    const escondida: EstadoDaMesa = {
      ...base,
      pistas: base.pistas.map((p) => (p.id === 'pst_aberta' ? { ...p, visivel: false } : p)),
    };
    const evento: EventoDaMesa = {
      type: 'clue.changed',
      pistaId: 'pst_aberta',
      pista: escondida.pistas[0] ?? null,
      seq: 4,
    };
    expect(projetarEventos(BIA, [evento], base, escondida)).toEqual([{ ...evento, pista: null }]);
  });

  it('pista visível sob o breu não aparece para o jogador e surge ao revelar (#87, RF-41)', () => {
    const pistaNoBreu = {
      id: 'pst_breu',
      titulo: 'Diário queimado',
      texto: 'Página arrancada.',
      notaMestre: SEGREDOS.notaDoMestre,
      x: 600,
      y: 600,
      visivel: true,
      descoberta: true,
    };
    const coberta: EstadoDaMesa = {
      ...estadoVazioDaMesa(),
      breu: [BREU],
      pistas: [pistaNoBreu],
    };
    const revelada: EstadoDaMesa = { ...coberta, breu: [] };

    expect(projetarEstado(BIA, coberta).pistas).toEqual([]);
    expect(vazados(projetarEstado(BIA, coberta))).toEqual([]);

    const mudou = (estado: EstadoDaMesa): EventoDaMesa[] => [
      { type: 'darkness.changed', breu: estado.breu, seq: 11 },
    ];
    expect(projetarEventos(BIA, mudou(revelada), coberta, revelada)).toEqual([
      ...mudou(revelada),
      {
        type: 'clue.changed',
        pistaId: 'pst_breu',
        pista: {
          id: 'pst_breu',
          x: 600,
          y: 600,
          descoberta: true,
          titulo: 'Diário queimado',
          texto: 'Página arrancada.',
          imagem: null,
        },
        seq: 11,
      },
    ]);
    expect(projetarEventos(BIA, mudou(coberta), revelada, coberta)).toEqual([
      ...mudou(coberta),
      { type: 'clue.changed', pistaId: 'pst_breu', pista: null, seq: 11 },
    ]);
  });

  it('clue.presented chega a todos os jogadores sem vazar nota do mestre (#89)', () => {
    const estado = mesaCheiaDeSegredos();
    const apresentada: EventoDaMesa = {
      type: 'clue.presented',
      item: {
        pistaId: 'pst_da_bia',
        personagemId: 'chr_davi',
        apresentada: true,
        em: '2026-11-27T12:00:00.000Z',
        titulo: 'Chave pequena',
        texto: 'Tem um número gravado.',
      },
      seq: 15,
    };
    expect(projetarEventos(BIA, [apresentada], estado, estado)).toEqual([apresentada]);
    expect(projetarEventos(CAIO, [apresentada], estado, estado)).toEqual([apresentada]);
    expect(projetarRegistro(CAIO, [apresentada])).toEqual([apresentada]);
  });
});

describe('troca de mapa', () => {
  it('cada um recebe o mapa novo inteiro, do jeito que pode ver, com o mesmo número', () => {
    const antes = estadoVazioDaMesa();
    const mapa = {
      id: 'map_2',
      nome: 'Porão',
      imagem: `${'a'.repeat(64)}.webp`,
      largura: 800,
      altura: 600,
      grade: { celula: 50, deslocamentoX: 0, deslocamentoY: 0 },
    };
    const depois: EstadoDaMesa = {
      ...antes,
      mapa,
      tokens: [token({ id: 'tok_npc' }), token({ id: SEGREDOS.tokenOculto, oculto: true })],
    };
    const trocou: EventoDaMesa[] = [{ type: 'map.activated', mapa, seq: 5 }];

    const paraBia = projetarEventos(BIA, trocou, antes, depois);
    expect(paraBia).toEqual([
      { type: 'map.activated', mapa, seq: 5 },
      { type: 'mesa.estado', estado: projetarEstado(BIA, depois), seq: 5 },
    ]);
    expect(vazados(paraBia)).toEqual([]);

    const paraAna = projetarEventos(ANA, trocou, antes, depois);
    expect(paraAna[1]).toEqual({
      type: 'mesa.estado',
      estado: projetarEstado(ANA, depois),
      seq: 5,
    });
    expect(vazados(paraAna)).toEqual([SEGREDOS.tokenOculto]);
  });

  it('a grade nova vai para todos como está', () => {
    const estado = mesaCheiaDeSegredos();
    const evento: EventoDaMesa = {
      type: 'map.changed',
      mapa: {
        id: 'map_1',
        nome: 'Rádio',
        imagem: 'x',
        largura: 1,
        altura: 1,
        grade: { celula: 70, deslocamentoX: 0, deslocamentoY: 0 },
      },
      seq: 2,
    };
    expect(projetarEventos(BIA, [evento], estado, estado)).toEqual([evento]);
  });
});

describe('props que entram e saem da vista', () => {
  const comProp = (x: number, y: number, breu = [BREU]): EstadoDaMesa => ({
    ...estadoVazioDaMesa(),
    breu,
    props: [prop({ id: 'prp_1', x, y })],
  });
  const mudou = (estado: EstadoDaMesa): EventoDaMesa[] => [
    { type: 'prop.changed', propId: 'prp_1', prop: estado.props[0] ?? null, seq: 5 },
  ];

  it('prop posto no breu não chega; que sai dele, chega inteiro; que entra, some', () => {
    const noBreu = comProp(600, 600);
    const aVista = comProp(100, 100);
    expect(projetarEventos(BIA, mudou(noBreu), estadoVazioDaMesa(), noBreu)).toEqual([]);
    expect(projetarEventos(BIA, mudou(aVista), noBreu, aVista)).toEqual(mudou(aVista));
    expect(projetarEventos(BIA, mudou(noBreu), aVista, noBreu)).toEqual([
      { type: 'prop.changed', propId: 'prp_1', prop: null, seq: 5 },
    ]);
    // Removido sob o breu: o jogador nem sabia dele.
    const removido: EventoDaMesa[] = [
      { type: 'prop.changed', propId: 'prp_1', prop: null, seq: 5 },
    ];
    expect(projetarEventos(BIA, removido, noBreu, { ...noBreu, props: [] })).toEqual([]);
    expect(projetarEventos(ANA, mudou(noBreu), aVista, noBreu)).toEqual(mudou(noBreu));
  });

  it('o arrasto só chega enquanto o prop está à vista', () => {
    const aVista = comProp(100, 100);
    const arrasto = (x: number, y: number): EventoDaMesa[] => [
      { type: 'prop.dragging', propId: 'prp_1', x, y, seq: 6 },
    ];
    expect(projetarEventos(BIA, arrasto(120, 120), aVista, aVista)).toEqual(arrasto(120, 120));
    expect(projetarEventos(BIA, arrasto(600, 600), aVista, aVista)).toEqual([]);
    const noBreu = comProp(600, 600);
    expect(projetarEventos(BIA, arrasto(100, 100), noBreu, noBreu)).toEqual([]);
  });

  it('breu novo esconde e revela props com o mesmo número de sequência', () => {
    const semBreu = comProp(600, 600, []);
    const comBreu = comProp(600, 600);
    const darkness = (estado: EstadoDaMesa): EventoDaMesa[] => [
      { type: 'darkness.changed', breu: estado.breu, seq: 9 },
    ];
    expect(projetarEventos(BIA, darkness(comBreu), semBreu, comBreu)).toEqual([
      ...darkness(comBreu),
      { type: 'prop.changed', propId: 'prp_1', prop: null, seq: 9 },
    ]);
    expect(projetarEventos(BIA, darkness(semBreu), comBreu, semBreu)).toEqual([
      ...darkness(semBreu),
      { type: 'prop.changed', propId: 'prp_1', prop: semBreu.props[0], seq: 9 },
    ]);
  });
});

describe('projetarRegistro (session_log)', () => {
  it('não vaza rolagem secreta nem sussurro alheio ao carregar o registro da sessão', () => {
    const estado = mesaCheiaDeSegredos();
    const gravados: EventoDaMesa[] = [
      ...eventosComSegredos(estado),
      { type: 'round.started', numero: 2, seq: 13 },
    ];
    expect(vazados(projetarRegistro(BIA, gravados))).toEqual([]);
    expect(projetarRegistro(BIA, gravados).map((e) => e.type)).toEqual(['round.started']);
    expect(projetarRegistro(CAIO, gravados).map((e) => e.type)).toEqual([
      'chat.message',
      'poi.infoRevealed',
      'round.started',
    ]);
    expect(projetarRegistro(ANA, gravados)).toEqual(gravados);
  });

  it('board.pinged chega para mestre e jogadores', () => {
    const estado = mesaCheiaDeSegredos();
    const pulso: EventoDaMesa = {
      type: 'board.pinged',
      autorId: BIA.id,
      x: 150,
      y: 220,
      seq: 14,
    };
    expect(projetarEventos(ANA, [pulso], estado, estado)).toEqual([pulso]);
    expect(projetarEventos(BIA, [pulso], estado, estado)).toEqual([pulso]);
  });

  it('a névoa por área é só visual: o jogador recebe as áreas, na visão e no evento', () => {
    const area = {
      id: 'nva_1',
      forma: { tipo: 'retangulo' as const, x: 0, y: 0, largura: 40, altura: 40 },
      nivel: 70,
    };
    const estado: EstadoDaMesa = { ...estadoVazioDaMesa(), nevoaAreas: [area] };
    expect(projetarEstado(BIA, estado).nevoaAreas).toEqual([area]);
    const evento: EventoDaMesa = { type: 'mist.areasChanged', areas: [area], seq: 4 };
    expect(projetarEventos(BIA, [evento], estado, estado)).toEqual([evento]);
  });

  it('investigação generosa: o jogador sabe se o 1º examinar do ponto ainda sai de graça', () => {
    const poi = {
      id: 'poi_g',
      salaId: null,
      numero: 1,
      nome: 'Mesa',
      descricao: '',
      x: 1,
      y: 1,
      pericias: [{ periciaId: 'pesquisa' as const }],
      informacoes: [],
      desafio: null,
      contextoMestre: '',
    } satisfies PoiNaMesa;
    const antes: EstadoDaMesa = { ...estadoVazioDaMesa(), pois: [poi] };
    expect(projetarEstado(BIA, antes).pois[0]).toMatchObject({ examinarGratis: true });
    const depois: EstadoDaMesa = { ...antes, poisExaminados: ['poi_g'] };
    expect(projetarEstado(BIA, depois).pois[0]).toMatchObject({ examinarGratis: false });
    const evento = { type: 'poi.changed' as const, poiId: 'poi_g', poi, seq: 3 };
    expect(projetarEventos(BIA, [evento], antes, depois)).toMatchObject([
      { type: 'poi.changed', poi: { examinarGratis: false } },
    ]);
  });

  it('nenhuma DT de ponto de interesse chega ao jogador, nem na visão nem em poi.changed', () => {
    const poi = {
      id: 'poi_dt',
      salaId: null,
      numero: 2,
      nome: 'Arquivo',
      descricao: 'Gavetas de metal',
      x: 10,
      y: 10,
      pericias: [{ periciaId: 'pesquisa' as const }],
      informacoes: [
        { id: 'inf_a', periciaId: 'pesquisa', nivel: 6, texto: 'Ficha rasgada', descoberta: true },
        { id: 'inf_b', periciaId: 'pesquisa', nivel: 10, texto: 'Nome riscado', descoberta: false },
      ],
      desafio: { tipo: 'destrancar', descricao: 'Cadeado', dt: 13 },
      contextoMestre: '',
    } satisfies PoiNaMesa;
    const estado: EstadoDaMesa = { ...estadoVazioDaMesa(), pois: [poi] };
    const semDt = (valor: unknown) => {
      const texto = JSON.stringify(valor);
      expect(texto).not.toMatch(/"dt"|"nivel"/);
    };

    const naVisao = projetarEstado(BIA, estado).pois[0];
    semDt(naVisao);
    // O ponto começa só com a descrição: o que ainda não foi descoberto nem aparece.
    expect(naVisao).toMatchObject({
      pericias: [{ periciaId: 'pesquisa' }],
      informacoes: [
        { id: 'inf_a', descoberta: true, texto: 'Ficha rasgada', periciaId: 'pesquisa' },
      ],
      desafio: { tipo: 'destrancar' },
    });
    expect(naVisao?.informacoes).toHaveLength(1);
    semDt(
      projetarEventos(
        BIA,
        [{ type: 'poi.changed', poiId: 'poi_dt', poi, seq: 3 }],
        estadoVazioDaMesa(),
        estado,
      ),
    );

    // O mestre continua vendo tudo.
    expect(projetarEstado(ANA, estado).pois[0]).toMatchObject({
      pericias: [{ periciaId: 'pesquisa' }],
      informacoes: [
        { id: 'inf_a', periciaId: 'pesquisa', nivel: 6 },
        { id: 'inf_b', nivel: 10 },
      ],
      desafio: { tipo: 'destrancar', dt: 13 },
    });
  });

  it('o jogador não recebe a perícia nem o desafio que o mestre ocultou', () => {
    const poi = {
      id: 'poi_oculto',
      salaId: null,
      numero: 3,
      nome: 'Altar',
      descricao: 'Pedra fria',
      x: 10,
      y: 10,
      pericias: [{ periciaId: 'percepcao' as const }, { periciaId: 'ocultismo', oculta: true }],
      informacoes: [
        { id: 'inf_p', periciaId: 'percepcao', nivel: 5, texto: 'Velas novas' },
        { id: 'inf_o', periciaId: 'ocultismo', nivel: 15, texto: 'Sigilo de Sangue' },
      ],
      desafio: { tipo: 'destrancar', descricao: 'Gaveta', dt: 12, oculto: true },
      estadoDesafio: null,
      contextoMestre: '',
    } satisfies PoiNaMesa;
    const estado: EstadoDaMesa = { ...estadoVazioDaMesa(), pois: [poi] };

    const naVisao = projetarEstado(BIA, estado).pois[0];
    expect(naVisao).toMatchObject({
      pericias: [{ periciaId: 'percepcao' }],
      periciasEsgotadas: [],
      informacoes: [],
      desafio: null,
    });
    expect(naVisao && 'estadoDesafio' in naVisao).toBe(false);
    expect(JSON.stringify(naVisao)).not.toMatch(/ocultismo|Gaveta|Sigilo/);

    // O mestre vê tudo, com as marcas.
    expect(projetarEstado(ANA, estado).pois[0]).toMatchObject({
      pericias: [{ periciaId: 'percepcao' }, { periciaId: 'ocultismo', oculta: true }],
      desafio: { oculto: true },
    });
  });

  it('tranca: jogador não recebe senha, DT nem PA de arrombar; recebe quantidade, faces e tentativas (#195)', () => {
    const poiTranca: PoiNaMesa = {
      id: 'poi_cofre',
      salaId: null,
      numero: 3,
      nome: 'Cofre',
      descricao: 'Cofre de parede',
      x: 30,
      y: 40,
      pericias: [],
      informacoes: [],
      desafio: {
        tipo: 'tranca',
        tranca: {
          dados: { quantidade: 3, faces: 8 },
          tentativasMaximas: 10,
          arrombar: { dt: 10, pa: 25 },
        },
      },
      estadoDesafio: {
        tipo: 'tranca',
        senha: [2, 7, 4],
        tentativasUsadas: 1,
        emperrada: false,
        progressoArrombar: 4,
        aberta: false,
        historico: [],
      },
      contextoMestre: '',
    };
    const estado: EstadoDaMesa = { ...estadoVazioDaMesa(), pois: [poiTranca] };

    const paraJogador = projetarEstado(BIA, estado).pois[0];
    expect(paraJogador?.desafio).toEqual({
      tipo: 'tranca',
      dados: { quantidade: 3, faces: 8 },
      tentativasMaximas: 10,
    });
    expect(paraJogador?.estadoDesafio).toEqual({
      tipo: 'tranca',
      tentativasUsadas: 1,
      emperrada: false,
      progressoArrombar: 4,
      aberta: false,
      historico: [],
    });
    const texto = JSON.stringify(paraJogador);
    expect(texto).not.toMatch(/"senha"|"arrombar"|"dt"|"pa"/);

    const eventosJogador = projetarEventos(
      BIA,
      [{ type: 'poi.changed', poiId: 'poi_cofre', poi: poiTranca, seq: 4 }],
      estadoVazioDaMesa(),
      estado,
    );
    expect(JSON.stringify(eventosJogador)).not.toMatch(/"senha"|"arrombar"|"dt"|"pa"/);

    const paraMestre = projetarEstado(ANA, estado).pois[0];
    expect(paraMestre?.estadoDesafio).toMatchObject({ senha: [2, 7, 4] });
    expect(paraMestre?.desafio).toMatchObject({
      tipo: 'tranca',
      tranca: { arrombar: { dt: 10, pa: 25 } },
    });
  });

  it('destinoMapaId de POI de atalho nunca vaza para jogadores na visão nem em poi.changed (#167)', () => {
    const poiAtalho = {
      id: 'poi_atalho',
      salaId: null,
      numero: 1,
      nome: 'Entrada da casa',
      descricao: 'Porta de madeira',
      x: 80,
      y: 90,
      pericias: [],
      informacoes: [],
      desafio: null,
      contextoMestre: 'Leva ao mapa interno',
      destinoMapaId: 'map_casa',
    };
    const estado: EstadoDaMesa = {
      ...estadoVazioDaMesa(),
      pois: [poiAtalho],
    };

    const visaoJogador = projetarEstado(BIA, estado);
    expect(visaoJogador.pois).toHaveLength(1);
    expect('destinoMapaId' in (visaoJogador.pois[0] ?? {})).toBe(false);

    const visaoMestre = projetarEstado(ANA, estado);
    expect(
      (visaoMestre.pois[0] as { destinoMapaId?: string | null } | undefined)?.destinoMapaId,
    ).toBe('map_casa');

    const evento: EventoDaMesa = {
      type: 'poi.changed',
      poiId: 'poi_atalho',
      poi: poiAtalho,
      seq: 20,
    };
    const paraJogador = projetarEventos(BIA, [evento], estadoVazioDaMesa(), estado);
    expect(paraJogador).toHaveLength(1);
    const poiNoEvento = paraJogador[0]?.type === 'poi.changed' ? paraJogador[0].poi : null;
    expect(poiNoEvento).not.toBeNull();
    expect('destinoMapaId' in (poiNoEvento ?? {})).toBe(false);
  });
});

describe('pontos de interesse sob o breu', () => {
  const comPoi = (breu: EstadoDaMesa['breu']): EstadoDaMesa => ({
    ...mesaCheiaDeSegredos(),
    breu,
  });

  it('o jogador não recebe o POI sob o breu; o mestre recebe', () => {
    const estado = comPoi([BREU]);
    expect(projetarEstado(BIA, estado).pois.map((p) => p.id)).toEqual(['poi_1']);
    expect(projetarEstado(ANA, estado).pois.map((p) => p.id)).toEqual(['poi_1', 'poi_no_breu']);
  });

  it('revelar o breu faz o POI chegar inteiro; cobrir de novo, sumir', () => {
    const coberto = comPoi([BREU]);
    const revelado = comPoi([]);
    const revelar = projetarEventos(
      BIA,
      [{ type: 'darkness.changed', breu: [], seq: 30 }],
      coberto,
      revelado,
    );
    expect(revelar).toContainEqual(
      expect.objectContaining({
        type: 'poi.changed',
        poiId: 'poi_no_breu',
        poi: expect.objectContaining({ nome: SEGREDOS.poiNoBreu }) as unknown,
        seq: 30,
      }),
    );
    const cobrir = projetarEventos(
      BIA,
      [{ type: 'darkness.changed', breu: [BREU], seq: 31 }],
      revelado,
      coberto,
    );
    expect(cobrir).toContainEqual({
      type: 'poi.changed',
      poiId: 'poi_no_breu',
      poi: null,
      seq: 31,
    });
  });

  it('POI que o mestre arrasta para dentro do breu some da vista do jogador', () => {
    const antes = comPoi([BREU]);
    const fora = {
      ...antes,
      pois: antes.pois.map((p) => (p.id === 'poi_1' ? p : { ...p, x: 50, y: 50 })),
    };
    expect(
      projetarEventos(
        BIA,
        [{ type: 'poi.changed', poiId: 'poi_no_breu', poi: null, seq: 40 }],
        fora,
        antes,
      ),
    ).toEqual([{ type: 'poi.changed', poiId: 'poi_no_breu', poi: null, seq: 40 }]);
    // Que nunca esteve à vista, nem chega.
    expect(
      projetarEventos(
        BIA,
        [{ type: 'poi.changed', poiId: 'poi_no_breu', poi: antes.pois[1] ?? null, seq: 41 }],
        antes,
        antes,
      ),
    ).toEqual([]);
  });
});

describe('pontos de interesse presos a um NPC', () => {
  const poiDoNpc = (tokenId: string) => ({
    id: 'poi_npc',
    salaId: null,
    numero: 9,
    nome: 'Zelador',
    descricao: 'Um senhor de macacão.',
    // A posição do próprio ponto fica fora do breu: vale a do token.
    x: 50,
    y: 50,
    pericias: [{ periciaId: 'intuicao' }],
    informacoes: [{ id: 'inf_npc', periciaId: 'intuicao', nivel: 6, texto: 'Ele mente.' }],
    desafio: null,
    contextoMestre: '',
    tokenId,
  });
  const comPoiDoNpc = (tokenId: string, tokens?: TokenNaMesa[]): EstadoDaMesa => {
    const base = mesaCheiaDeSegredos();
    return { ...base, tokens: tokens ?? base.tokens, pois: [poiDoNpc(tokenId)] };
  };

  it('chega ao jogador com o token, e o token dele junto', () => {
    const estado = comPoiDoNpc('tok_npc', [token({ id: 'tok_npc' })]);
    expect(projetarEstado(BIA, estado).pois).toEqual([
      expect.objectContaining({ id: 'poi_npc', tokenId: 'tok_npc' }),
    ]);
  });

  it('com o token oculto ou sob o breu, o jogador não recebe o ponto; o mestre recebe', () => {
    for (const tokenId of [SEGREDOS.tokenOculto, SEGREDOS.tokenNoBreu]) {
      const estado = comPoiDoNpc(tokenId);
      expect(projetarEstado(BIA, estado).pois).toEqual([]);
      expect(projetarEstado(ANA, estado).pois.map((p) => p.id)).toEqual(['poi_npc']);
    }
  });

  it('sem o token no mapa, o ponto não chega ao jogador', () => {
    expect(projetarEstado(BIA, comPoiDoNpc('tok_que_saiu')).pois).toEqual([]);
  });

  it('revelar o token faz o ponto chegar; esconder de novo, sumir', () => {
    const oculto = comPoiDoNpc('tok_npc', [token({ id: 'tok_npc', oculto: true })]);
    const revelado = comPoiDoNpc('tok_npc', [token({ id: 'tok_npc' })]);
    const evento = { type: 'poi.changed' as const, poiId: 'poi_npc', poi: null, seq: 50 };
    expect(projetarEventos(BIA, [evento], oculto, revelado)).toEqual([
      expect.objectContaining({
        type: 'poi.changed',
        poi: expect.objectContaining({ nome: 'Zelador', tokenId: 'tok_npc' }) as unknown,
      }),
    ]);
    expect(projetarEventos(BIA, [evento], revelado, oculto)).toEqual([
      { type: 'poi.changed', poiId: 'poi_npc', poi: null, seq: 50 },
    ]);
  });
});

describe('DT e veredito só para o mestre', () => {
  const registro: RegistroDeTeste = {
    id: 'tst_1',
    personagemId: 'chr_davi',
    campanhaId: 'cmp_1',
    autor: { id: BIA.id, nome: 'Bia' },
    periciaId: 'percepcao',
    atributo: 'mente',
    origem: 'virtual',
    resultado: {
      dados: [],
      total: 9,
      dt: 13,
      ra: 6,
      rb: 3,
      veredito: 'falhaCritica',
      informado: false,
    },
    falhaCritica: { d8: 2, nome: 'Acidente', descricao: 'Perde d4 PV.' },
    efeitos: ['Ímpeto +1 (1/3).'],
    em: 'x',
  };

  it('o test.resolved chega ao jogador sem DT, veredito e falha crítica; ao mestre, inteiro', () => {
    const estado = mesaCheiaDeSegredos();
    const evento: EventoDaMesa = { type: 'test.resolved', registro, seq: 50 };
    const [doJogador] = projetarEventos(BIA, [evento], estado, estado);
    expect(doJogador).toMatchObject({
      registro: { resultado: { total: 9 }, efeitos: registro.efeitos },
    });
    expect(doJogador).not.toHaveProperty('registro.resultado.dt');
    expect(doJogador).not.toHaveProperty('registro.resultado.veredito');
    expect(doJogador).toHaveProperty('registro.falhaCritica', null);
    expect(projetarEventos(ANA, [evento], estado, estado)).toEqual([evento]);
    expect(projetarRegistro(BIA, [evento])[0]).not.toHaveProperty('registro.resultado.dt');
  });

  it('os efeitos (que entregam o veredito) vão só ao dono do personagem', () => {
    const estado = mesaCheiaDeSegredos();
    const evento: EventoDaMesa = { type: 'test.resolved', registro, seq: 53 };
    const [doCaio] = projetarEventos(CAIO, [evento], estado, estado);
    expect(doCaio).toHaveProperty('registro.efeitos', []);
    expect(doCaio).toHaveProperty('registro.resultado.total', 9);
    expect(projetarRegistro(CAIO, [evento])[0]).toHaveProperty('registro.efeitos', []);
    expect(projetarRegistro(BIA, [evento])[0]).toHaveProperty('registro.efeitos', registro.efeitos);
  });

  it('no "só o resultado" sem a soma, o total (tirado da DT) também não vai', () => {
    const soVeredito: RegistroDeTeste = {
      ...registro,
      origem: 'fisico',
      resultado: {
        ...registro.resultado,
        total: 13,
        informado: true,
        soVeredito: { soma: false, maior: false, menor: false },
      },
    };
    const [doJogador] = projetarEventos(
      BIA,
      [{ type: 'test.resolved', registro: soVeredito, seq: 51 }],
      mesaCheiaDeSegredos(),
      mesaCheiaDeSegredos(),
    );
    expect(doJogador).not.toHaveProperty('registro.resultado.total');
  });

  it('o pedido de teste em grupo chega ao jogador sem a DT', () => {
    const estado = mesaCheiaDeSegredos();
    const pedido: EventoDaMesa = {
      type: 'group.testRequested',
      autorId: ANA.id,
      periciaId: 'percepcao',
      dt: 15,
      seq: 52,
    };
    expect(projetarEventos(BIA, [pedido], estado, estado)).toEqual([
      { type: 'group.testRequested', autorId: ANA.id, periciaId: 'percepcao', seq: 52 },
    ]);
    expect(projetarEventos(ANA, [pedido], estado, estado)).toEqual([pedido]);
  });

  it('o pedido guardado no estado nunca vai para o jogador', () => {
    const estado = {
      ...mesaCheiaDeSegredos(),
      pedidoDeTeste: { periciaId: 'percepcao' as const, dt: 15 },
    };
    expect(projetarEstado(BIA, estado)).not.toHaveProperty('pedidoDeTeste');
  });
});
