import { describe, expect, it } from 'vitest';
import {
  BREU_DO_TREINO,
  POSICOES_DO_TREINO,
  type EventoDaMesa,
  type TokenNaMesa,
  type VisaoDaMesa,
} from '@membrana/shared';
import { SECOES } from '../conteudo/index.ts';
import { TAREFAS_DO_MESTRE, tarefasCumpridas, type SinaisDoTreino } from './treino.ts';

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

  it('abrir o mini-Escudo', () => {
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
});
