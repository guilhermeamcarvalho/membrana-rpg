import { describe, expect, it } from 'vitest';
import {
  BREU_DO_TREINO,
  ID_DA_RITA_NO_COMBATE,
  ID_DO_VULTO_NO_COMBATE,
  POSICOES_DO_TREINO,
  type EventoDaMesa,
  type TokenNaMesa,
  type VisaoDaMesa,
} from '@membrana/shared';
import { SECOES } from '../conteudo/index.ts';
import { acharAlvo, passoDaVez } from '../tutorial/alvo.ts';
import {
  TAREFAS_DO_JOGADOR,
  TAREFAS_DO_MESTRE,
  passosDaTarefa,
  tarefasCumpridas,
  tarefasDoJogadorCumpridas,
  type SinaisDoJogador,
  type SinaisDoTreino,
} from './treino.ts';

const EU = 'usr_eu';

function token(campos: Partial<TokenNaMesa>): TokenNaMesa {
  return {
    id: 'tok_1',
    nome: 'Rita',
    imagem: null,
    x: 0,
    y: 0,
    tamanho: 1,
    oculto: false,
    personagemId: null,
    donoId: null,
    ...campos,
  };
}

/** O caso de treino como sai do servidor: nada feito ainda. */
function visaoInicial(): VisaoDaMesa {
  return {
    papel: 'mestre',
    mapa: null,
    tokens: [
      token({ id: 'tok_r', personagemId: 'chr_r', ...POSICOES_DO_TREINO[0] }),
      token({ id: 'tok_o', personagemId: 'chr_o', ...POSICOES_DO_TREINO[1] }),
      token({ id: 'tok_v', nome: 'Vulto do quarto', x: 1700, y: 1300, oculto: true }),
    ],
    props: [],
    breu: [...BREU_DO_TREINO],
    nevoa: 0,
    nevoaAreas: [],
    pois: [],
    passagens: [],
    pistas: [
      {
        id: 'pst_1',
        titulo: 'Bilhete rasgado',
        texto: '',
        notaMestre: '',
        x: 760,
        y: 600,
        visivel: false,
        descoberta: false,
      },
    ],
    inventario: [],
    trilha: null,
  };
}

const sinais = (campos: Partial<SinaisDoTreino> = {}): SinaisDoTreino => ({
  visao: visaoInicial(),
  eventos: [],
  meuId: EU,
  escudoAberto: false,
  ...campos,
});

const ev = (e: Record<string, unknown>) => ({ seq: 1, em: '', ...e }) as unknown as EventoDaMesa;

describe('tarefas do treino de mestre', () => {
  it('no começo, nenhuma tarefa está feita', () => {
    expect([...tarefasCumpridas(sinais())]).toEqual([]);
  });

  it('abrir o Escudo (numa nova guia)', () => {
    expect(tarefasCumpridas(sinais({ escudoAberto: true })).has('escudo')).toBe(true);
  });

  it('narrar: só a narração do próprio mestre conta, não a fala comum', () => {
    const narracao = (autorId: string, narr: boolean) =>
      ev({ type: 'chat.message', id: 'm', autorId, texto: 'oi', para: null, narracao: narr });
    expect(tarefasCumpridas(sinais({ eventos: [narracao(EU, false)] })).has('narrar')).toBe(false);
    expect(tarefasCumpridas(sinais({ eventos: [narracao('outro', true)] })).has('narrar')).toBe(
      false,
    );
    expect(tarefasCumpridas(sinais({ eventos: [narracao(EU, true)] })).has('narrar')).toBe(true);
  });

  it('mover um investigador (o vulto não conta)', () => {
    const visao = visaoInicial();
    visao.tokens = visao.tokens.map((t) => (t.id === 'tok_v' ? { ...t, x: 100 } : t));
    expect(tarefasCumpridas(sinais({ visao })).has('mover')).toBe(false);
    visao.tokens = visao.tokens.map((t) => (t.id === 'tok_r' ? { ...t, x: 600 } : t));
    expect(tarefasCumpridas(sinais({ visao })).has('mover')).toBe(true);
  });

  it('revelar parte da casa: abrir uma área ou tirar uma das cobertas', () => {
    const aberta = visaoInicial();
    aberta.breu = [
      ...BREU_DO_TREINO,
      { id: 'b', modo: 'revelar', forma: { tipo: 'retangulo', x: 0, y: 0, largura: 1, altura: 1 } },
    ];
    expect(tarefasCumpridas(sinais({ visao: aberta })).has('breu')).toBe(true);
    const tirada = visaoInicial();
    tirada.breu = BREU_DO_TREINO.slice(1);
    expect(tarefasCumpridas(sinais({ visao: tirada })).has('breu')).toBe(true);
  });

  it('um teste resolvido', () => {
    expect(
      tarefasCumpridas(sinais({ eventos: [ev({ type: 'test.resolved' })] })).has('teste'),
    ).toBe(true);
  });

  it('mostrar o bilhete: visível no mapa ou entregue a alguém', () => {
    const visivel = visaoInicial();
    visivel.pistas = visivel.pistas.map((p) => ({ ...p, visivel: true }));
    expect(tarefasCumpridas(sinais({ visao: visivel })).has('pista')).toBe(true);
    const entregue = visaoInicial();
    entregue.pistas = [];
    entregue.inventario = [
      { pistaId: 'pst_1', personagemId: 'chr_r', titulo: 'Bilhete', texto: '' } as never,
    ];
    expect(tarefasCumpridas(sinais({ visao: entregue })).has('pista')).toBe(true);
  });

  it('revelar o vulto', () => {
    const visao = visaoInicial();
    visao.tokens = visao.tokens.map((t) => ({ ...t, oculto: false }));
    expect(tarefasCumpridas(sinais({ visao })).has('vulto')).toBe(true);
  });

  it('o combate: começar (ou já em curso), aplicar dano e encerrar', () => {
    const feitas = tarefasCumpridas(
      sinais({
        eventos: [
          ev({ type: 'combat.started' }),
          ev({ type: 'combat.vitalsChanged' }),
          ev({ type: 'combat.ended' }),
        ],
      }),
    );
    expect([...feitas].sort()).toEqual(['combate', 'dano', 'encerrar']);
    const emCurso = visaoInicial();
    emCurso.combate = { ativo: true } as never;
    expect(tarefasCumpridas(sinais({ visao: emCurso })).has('combate')).toBe(true);
  });

  it('cada tarefa explica o porquê numa entrada que existe no guia do mestre', () => {
    const guia = SECOES.find((s) => s.id === 'como-mestrar');
    const entradas = new Set(guia?.entradas.map((e) => e.id));
    for (const tarefa of TAREFAS_DO_MESTRE) {
      expect(entradas).toContain(`como-mestrar/${tarefa.porQue}`);
    }
    expect(new Set(TAREFAS_DO_MESTRE.map((t) => t.id)).size).toBe(TAREFAS_DO_MESTRE.length);
  });
});

describe('passos das tarefas', () => {
  it('toda tarefa diz onde clicar; as do mapa apontam para onde o token está agora', () => {
    const visao = visaoInicial();
    visao.tokens = [
      token({ id: 'tok_r', nome: 'Rita Paiva', personagemId: 'chr_r', x: 300, y: 400 }),
      token({ id: 'tok_v', nome: 'Vulto do quarto', x: 1700, y: 1300, oculto: true }),
    ];
    for (const tarefa of TAREFAS_DO_MESTRE) expect(tarefa.passos(visao).length).toBeGreaterThan(0);
    const porId = (id: string) => TAREFAS_DO_MESTRE.find((t) => t.id === id);
    expect(porId('mover')?.passos(visao)).toEqual([
      expect.objectContaining({ ponto: { x: 300, y: 400 } }),
    ]);
    expect(porId('vulto')?.passos(visao)[0]).toEqual(
      expect.objectContaining({ ponto: { x: 1700, y: 1300 } }),
    );
  });

  it('sem o token no mapa, a tarefa do mapa fica só com a dica geral', () => {
    const visao = visaoInicial();
    visao.tokens = [];
    expect(TAREFAS_DO_MESTRE.find((t) => t.id === 'mover')?.passos(visao)).toEqual([]);
  });

  it('com o mapa e a mancha, mover aponta o destino (a mancha), não a Rita', () => {
    const visao = visaoInicial();
    visao.pois = [{ id: 'poi_1', x: 400, y: 690 } as VisaoDaMesa['pois'][number]];
    const mover = TAREFAS_DO_MESTRE.find((t) => t.id === 'mover');
    expect(mover?.passos(visao)[0]?.ponto).toEqual({ x: 400, y: 690 });
  });

  it('uma gaveta aberta que a missão não usa cobre o mapa: o último passo é fechá-la', () => {
    const visao = visaoInicial();
    const porId = (id: string) => TAREFAS_DO_MESTRE.find((t) => t.id === id);
    const breu = porId('breu');
    const pista = porId('pista');
    if (!breu || !pista) throw new Error('sem as tarefas');
    const fechar: unknown = expect.objectContaining({
      alvo: expect.objectContaining({ nome: 'Fechar ', dentro: '.mesa-gaveta' }) as unknown,
    });
    expect(passosDaTarefa(breu, visao, 'ameaca').at(-1)).toEqual(fechar);
    expect(passosDaTarefa(breu, visao, null)).not.toContainEqual(fechar);
    expect(passosDaTarefa(pista, visao, 'ficha').at(-1)).toEqual(fechar);
  });

  it('o bilhete se mostra pela aba Guia, no cartão da pista', () => {
    const pista = TAREFAS_DO_MESTRE.find((t) => t.id === 'pista');
    const alvos = pista?.passos(visaoInicial()).map((passo) => passo.alvo);
    expect(alvos).toEqual([
      { papel: 'tab', nome: 'Guia' },
      { papel: 'button', nome: 'Abrir pista Bilhete rasgado' },
      expect.objectContaining({ css: expect.stringContaining('Visível no mapa') as unknown }),
    ]);
  });

  it('a ficha aberta no modal cobre a mesa: depois da missão da ficha, o balão pede para fechá-la', () => {
    const visao = visaoInicial();
    const porId = (id: string) => TAREFAS_DO_JOGADOR.find((t) => t.id === id);
    const ficha = porId('ficha');
    const chat = porId('chat');
    if (!ficha || !chat) throw new Error('sem as tarefas');
    const modal = document.createElement('div');
    modal.setAttribute('role', 'dialog');
    modal.innerHTML = '<button aria-label="Fechar a ficha">x</button>';
    document.body.append(modal);
    const ultimo = (tarefa: typeof ficha) => {
      const passo = passosDaTarefa(tarefa, visao, null).at(-1);
      return passo?.alvo ? acharAlvo(passo.alvo) : null;
    };
    expect(ultimo(chat)?.getAttribute('aria-label')).toBe('Fechar a ficha');
    expect(ultimo(ficha)).toBeNull();
    modal.remove();
  });

  it('um painel da barra que ficou aberto (os Testes, depois do teste) também pede para fechar', () => {
    const visao = visaoInicial();
    const porId = (id: string) => TAREFAS_DO_MESTRE.find((t) => t.id === id);
    const vulto = porId('vulto');
    const teste = porId('teste');
    if (!vulto || !teste) throw new Error('sem as tarefas');
    const painel = document.createElement('aside');
    painel.className = 'mesa-painel';
    painel.dataset.painel = 'testes';
    painel.innerHTML = '<button aria-label="Fechar testes da ficha">x</button>';
    document.body.append(painel);
    const fechar = (tarefa: typeof vulto) => {
      // O passo que vale é o mais adiantado que está na tela.
      const vez = passoDaVez(passosDaTarefa(tarefa, visao, null))?.passo;
      return vez?.alvo ? acharAlvo(vez.alvo) : null;
    };
    expect(fechar(vulto)?.getAttribute('aria-label')).toBe('Fechar testes da ficha');
    // A missão do teste se faz no próprio painel dos Testes.
    expect(fechar(teste)).toBeNull();
    painel.remove();
  });
});

describe('tarefas do treino de jogador', () => {
  const RITA = 'chr_r';
  const doJogador = (campos: Partial<SinaisDoJogador> = {}): SinaisDoJogador => {
    const visao = visaoInicial();
    visao.papel = 'jogador';
    visao.tokens = [
      token({ id: 'tok_r', nome: 'Rita Paiva', personagemId: RITA, ...POSICOES_DO_TREINO[0] }),
    ];
    return { visao, eventos: [], meuId: EU, fichaAberta: false, ...campos };
  };
  const feitas = (campos: Partial<SinaisDoJogador> = {}) =>
    tarefasDoJogadorCumpridas(doJogador(campos));
  const item = (apresentada: boolean) => ({
    pistaId: 'pst_1',
    personagemId: RITA,
    apresentada,
    em: '',
    titulo: 'Bilhete rasgado',
    texto: '',
  });

  it('no começo, nada feito', () => {
    expect([...feitas()]).toEqual([]);
  });

  it('abrir a ficha e falar no chat (a narração do mestre não conta)', () => {
    expect(feitas({ fichaAberta: true }).has('ficha')).toBe(true);
    const fala = (autorId: string, narracao: boolean) =>
      ev({ type: 'chat.message', autorId, narracao, texto: 'oi', para: null, id: 'm' });
    expect(feitas({ eventos: [fala('usr_mestre', true)] }).has('chat')).toBe(false);
    expect(feitas({ eventos: [fala(EU, false)] }).has('chat')).toBe(true);
  });

  it('mover a Rita do lugar em que ela começou', () => {
    const visao = doJogador().visao;
    visao.tokens = [token({ id: 'tok_r', personagemId: RITA, x: 400, y: 600 })];
    expect(feitas({ visao }).has('mover')).toBe(true);
  });

  it('o teste pedido e a investigação: o primeiro teste, e outro depois (ou uma descoberta)', () => {
    const teste = ev({ type: 'test.resolved', registro: {} });
    expect(feitas({ eventos: [teste] }).has('teste')).toBe(true);
    expect(feitas({ eventos: [teste] }).has('investigar')).toBe(false);
    expect(feitas({ eventos: [teste, teste] }).has('investigar')).toBe(true);
    const achou = ev({ type: 'poi.infoRevealed', poiId: 'poi', personagemIds: [RITA], texto: '' });
    expect(feitas({ eventos: [achou] }).has('investigar')).toBe(true);
    // O teste rolado num ataque não conta.
    const doAtaque = ev({ type: 'test.resolved', registro: {}, doAtaque: true });
    expect(feitas({ eventos: [doAtaque] }).has('teste')).toBe(false);
  });

  it('guardar o bilhete e apresentá-lo ao grupo', () => {
    const guardado = doJogador().visao;
    guardado.inventario = [item(false)];
    expect(feitas({ visao: guardado }).has('guardar')).toBe(true);
    expect(feitas({ visao: guardado }).has('apresentar')).toBe(false);
    const mostrado = doJogador().visao;
    mostrado.inventario = [item(true)];
    expect(feitas({ visao: mostrado }).has('apresentar')).toBe(true);
  });

  it('o combate: iniciativa, o ataque da Rita e o fim do turno', () => {
    expect(feitas({ eventos: [ev({ type: 'combat.started' })] }).has('iniciativa')).toBe(true);
    const ataque = (atacanteId: string) =>
      ev({ type: 'combat.attackResolved', atacanteId, alvoId: 'x' });
    expect(feitas({ eventos: [ataque(ID_DO_VULTO_NO_COMBATE)] }).has('atacar')).toBe(false);
    expect(feitas({ eventos: [ataque(ID_DA_RITA_NO_COMBATE)] }).has('atacar')).toBe(true);
    expect(feitas({ eventos: [ev({ type: 'combat.roundChanged' })] }).has('turno')).toBe(true);
    expect(feitas({ eventos: [ev({ type: 'combat.ended' })] }).has('turno')).toBe(true);
  });

  it('o combate acabou sem a Rita atacar: a missão de ataque não fica presa', () => {
    expect(feitas({ eventos: [ev({ type: 'combat.ended' })] }).has('atacar')).toBe(true);
  });

  it('mover: o anel vai no destino, a mancha (o ponto 1), e não na Rita', () => {
    const visao = doJogador().visao;
    visao.pois = [{ id: 'poi_1', x: 400, y: 690 } as VisaoDaMesa['pois'][number]];
    const mover = TAREFAS_DO_JOGADOR.find((t) => t.id === 'mover');
    expect(mover?.passos(visao)[0]?.ponto).toEqual({ x: 400, y: 690 });
  });

  it('apresentar aponta para a aba Pistas; o combate ensina a reagir quando o vulto ataca', () => {
    const visao = doJogador().visao;
    const passos = (id: string) => TAREFAS_DO_JOGADOR.find((t) => t.id === id)?.passos(visao);
    expect(passos('apresentar')?.[0]?.alvo).toMatchObject({ papel: 'tab', nome: 'Pistas' });
    for (const id of ['atacar', 'turno']) {
      expect(
        passos(id)
          ?.slice(-3)
          .map((p) => p.alvo),
      ).toMatchObject([
        { nome: 'Esquivar' },
        { nome: 'Rolar', dentro: '[role="dialog"]' },
        { nome: 'Enviar resultado', dentro: '[role="dialog"]' },
      ]);
    }
    expect(passos('atacar')?.[0]?.alvo).toMatchObject({ nome: 'Atacar com Pistola' });
    // Clicado o vulto, abre a confirmação do ataque.
    expect(passos('atacar')?.map((p) => p.alvo)).toContainEqual({
      papel: 'button',
      nome: 'Atacar',
      dentro: '[role="dialog"]',
    });
  });

  it('cada tarefa explica o porquê numa entrada de "Como jogar" e diz onde clicar', () => {
    const entradas = new Set(SECOES.find((s) => s.id === 'como-jogar')?.entradas.map((e) => e.id));
    const visao = doJogador().visao;
    for (const tarefa of TAREFAS_DO_JOGADOR) {
      expect(entradas).toContain(`como-jogar/${tarefa.porQue}`);
      expect(tarefa.passos(visao).length).toBeGreaterThan(0);
    }
    expect(new Set(TAREFAS_DO_JOGADOR.map((t) => t.id)).size).toBe(TAREFAS_DO_JOGADOR.length);
  });
});
