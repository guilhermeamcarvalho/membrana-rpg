import { describe, expect, it } from 'vitest';
import {
  aplicarPenalidades,
  avisosDoTurno,
  comCondicao,
  duracoesAoEditar,
  duracaoPadrao,
  expirarCondicoes,
  penalidadesContraOAlvo,
  penalidadesDasCondicoes,
  nomeDaCondicao,
  rodadasRestantes,
  semCondicao,
  travasDoTurno,
  type CondicoesComDuracao,
} from './condicoes-no-combate.ts';
import type { TesteOp2 } from './teste.ts';

const teste = (atributo: TesteOp2['atributo'], pericia: TesteOp2['pericia']): TesteOp2 => ({
  atributo,
  pericia,
  extras: [],
  dt: null,
});

describe('duração das condições no combate', () => {
  it('Exposto dura até o fim da próxima rodada', () => {
    expect(duracaoPadrao('exposto', 3)).toEqual({ tipo: 'rodadas', ateRodada: 4 });
  });

  it('Surpreendido sai no primeiro ataque ou no fim da rodada em que entrou', () => {
    expect(duracaoPadrao('surpreendido', 1)).toEqual({ tipo: 'proximo-ataque', ateRodada: 1 });
  });

  it('Paralisado sai depois da próxima ação perdida', () => {
    expect(duracaoPadrao('paralisado', 2)).toEqual({ tipo: 'proxima-acao' });
  });

  it('as outras ficam até o mestre tirar', () => {
    for (const id of ['abalado', 'agarrado', 'sangrando', 'em-chamas', 'lento', 'cego']) {
      expect(duracaoPadrao(id, 1)).toEqual({ tipo: 'manual' });
    }
  });

  it('conta as rodadas que faltam, contando a atual', () => {
    expect(rodadasRestantes({ tipo: 'rodadas', ateRodada: 4 }, 3)).toBe(2);
    expect(rodadasRestantes({ tipo: 'rodadas', ateRodada: 4 }, 4)).toBe(1);
    expect(rodadasRestantes({ tipo: 'manual' }, 4)).toBeNull();
  });
});

describe('aplicar uma condição', () => {
  it('não acumula: aplicar de novo só renova a duração', () => {
    const antes: CondicoesComDuracao = {
      condicoes: ['exposto'],
      duracoes: { exposto: { tipo: 'rodadas', ateRodada: 2 } },
    };
    const depois = comCondicao(antes, 'exposto', 3);
    expect(depois.condicoes).toEqual(['exposto']);
    expect(depois.duracoes).toEqual({ exposto: { tipo: 'rodadas', ateRodada: 4 } });
  });

  it('a duração dada vale no lugar da padrão', () => {
    const depois = comCondicao({ condicoes: [] }, 'lento', 1, { tipo: 'rodadas', ateRodada: 2 });
    expect(depois).toEqual({
      condicoes: ['lento'],
      duracoes: { lento: { tipo: 'rodadas', ateRodada: 2 } },
    });
  });
});

describe('fim da rodada', () => {
  it('tira as que venceram nesta rodada e guarda as outras', () => {
    const r = expirarCondicoes(
      {
        condicoes: ['exposto', 'surpreendido', 'sangrando', 'lento'],
        duracoes: {
          exposto: { tipo: 'rodadas', ateRodada: 2 },
          surpreendido: { tipo: 'proximo-ataque', ateRodada: 1 },
          lento: { tipo: 'rodadas', ateRodada: 1 },
        },
      },
      1,
    );
    expect(r.condicoes).toEqual(['exposto', 'sangrando']);
    expect(r.duracoes).toEqual({ exposto: { tipo: 'rodadas', ateRodada: 2 } });
    expect(r.removidas).toEqual(['surpreendido', 'lento']);
  });

  it('esquece a duração de condição que já saiu', () => {
    const r = expirarCondicoes(
      { condicoes: [], duracoes: { exposto: { tipo: 'rodadas', ateRodada: 5 } } },
      1,
    );
    expect(r.duracoes).toEqual({});
    expect(r.removidas).toEqual([]);
  });
});

describe('penalidades de passo nas rolagens', () => {
  it('Abalado tira 1 passo do dado de Emoção (Disciplina é de Emoção)', () => {
    expect(penalidadesDasCondicoes(['abalado'], { periciaId: 'disciplina' })).toEqual([
      { condicaoId: 'abalado', nome: 'Abalado', passos: -1, dado: 'atributo' },
    ]);
    expect(penalidadesDasCondicoes(['abalado'], { periciaId: 'luta' })).toEqual([]);
  });

  it('Agarrado, Apavorado e Exposto tiram 1 passo de tudo, e somam entre si', () => {
    const p = penalidadesDasCondicoes(['agarrado', 'apavorado', 'exposto'], {
      periciaId: 'vigor',
    });
    expect(p.map((x) => [x.condicaoId, x.passos, x.dado])).toEqual([
      ['agarrado', -1, 'pericia'],
      ['apavorado', -1, 'pericia'],
      ['exposto', -1, 'pericia'],
    ]);
  });

  it('Caído tira 1 passo de Luta e da esquiva, não do resto', () => {
    expect(penalidadesDasCondicoes(['caido'], { periciaId: 'luta' })).toHaveLength(1);
    expect(
      penalidadesDasCondicoes(['caido'], { periciaId: 'acrobacia', esquiva: true }),
    ).toHaveLength(1);
    expect(penalidadesDasCondicoes(['caido'], { periciaId: 'acrobacia' })).toEqual([]);
    expect(penalidadesDasCondicoes(['caido'], { periciaId: 'pontaria', ataque: true })).toEqual([]);
  });

  it('Cego tira 2 passos dos ataques', () => {
    expect(penalidadesDasCondicoes(['cego'], { periciaId: 'pontaria', ataque: true })).toEqual([
      { condicaoId: 'cego', nome: 'Cego', passos: -2, dado: 'pericia' },
    ]);
    expect(penalidadesDasCondicoes(['cego'], { periciaId: 'vigor' })).toEqual([]);
  });

  it('o mestre pode deixar uma condição de fora daquela rolagem', () => {
    expect(
      penalidadesDasCondicoes(['exposto', 'agarrado'], { periciaId: 'luta' }, ['exposto']).map(
        (x) => x.condicaoId,
      ),
    ).toEqual(['agarrado']);
  });

  it('atirar em quem está Caído tira 1 passo de quem atira', () => {
    expect(penalidadesContraOAlvo(['caido'], { aDistancia: true })).toEqual([
      { condicaoId: 'caido', nome: 'Caído (alvo)', passos: -1, dado: 'pericia' },
    ]);
    expect(penalidadesContraOAlvo(['caido'], { aDistancia: false })).toEqual([]);
  });

  it('desce os passos no dado certo, sem passar de d4', () => {
    const t = aplicarPenalidades(teste('d8', 'd6'), [
      { condicaoId: 'abalado', nome: 'Abalado', passos: -1, dado: 'atributo' },
      { condicaoId: 'cego', nome: 'Cego', passos: -2, dado: 'pericia' },
    ]);
    expect(t.atributo).toBe('d6');
    expect(t.pericia).toBe('d4');
  });
});

describe('travas do turno', () => {
  it('Agarrado e Inconsciente não se movem', () => {
    expect(travasDoTurno(['agarrado']).semMovimento).toBe(true);
    expect(travasDoTurno(['inconsciente']).semMovimento).toBe(true);
    expect(travasDoTurno(['exposto']).semMovimento).toBe(false);
  });

  it('Inconsciente não age; Lento escolhe entre agir e andar', () => {
    expect(travasDoTurno(['inconsciente']).semAcao).toBe(true);
    expect(travasDoTurno(['lento'])).toEqual({ semMovimento: false, semAcao: false, lento: true });
  });
});

describe('o mestre edita as condições', () => {
  it('a condição nova ganha a duração do livro; a que ficou mantém a dela; a que saiu some', () => {
    const r = duracoesAoEditar(
      {
        condicoes: ['exposto', 'lento'],
        duracoes: {
          exposto: { tipo: 'rodadas', ateRodada: 3 },
          lento: { tipo: 'rodadas', ateRodada: 2 },
        },
      },
      ['exposto', 'surpreendido'],
      undefined,
      2,
    );
    expect(r).toEqual({
      exposto: { tipo: 'rodadas', ateRodada: 3 },
      surpreendido: { tipo: 'proximo-ataque', ateRodada: 2 },
    });
  });

  it('a duração pedida vale; manual tira a duração', () => {
    const r = duracoesAoEditar(
      { condicoes: ['exposto'], duracoes: { exposto: { tipo: 'rodadas', ateRodada: 3 } } },
      ['exposto', 'lento'],
      { exposto: { tipo: 'manual' }, lento: { tipo: 'rodadas', ateRodada: 4 } },
      2,
    );
    expect(r).toEqual({ lento: { tipo: 'rodadas', ateRodada: 4 } });
  });
});

describe('avisos do turno', () => {
  it('lembra o que cada condição pede de quem está na vez', () => {
    expect(avisosDoTurno(['apavorado', 'lento', 'exposto'])).toEqual([
      'Apavorado: use a ação importante para se afastar da fonte do medo.',
      'Lento: neste turno, a ação importante ou o movimento, não os dois.',
    ]);
    expect(avisosDoTurno(['agarrado'])).toEqual([
      'Agarrado: não se move e só ataca com armas leves.',
    ]);
  });
});

describe('tirar e nomear condições', () => {
  it('manual tira a duração guardada; sem durações, também funciona', () => {
    const antes: CondicoesComDuracao = {
      condicoes: ['lento'],
      duracoes: { lento: { tipo: 'rodadas', ateRodada: 3 } },
    };
    expect(comCondicao(antes, 'lento', 2, { tipo: 'manual' })).toEqual({
      condicoes: ['lento'],
      duracoes: {},
    });
    expect(comCondicao({ condicoes: [] }, 'caido', 1)).toEqual({
      condicoes: ['caido'],
      duracoes: {},
    });
  });

  it('semCondicao tira a condição e a duração; sem a condição, devolve o mesmo', () => {
    const antes: CondicoesComDuracao = {
      condicoes: ['exposto', 'caido'],
      duracoes: { exposto: { tipo: 'rodadas', ateRodada: 2 } },
    };
    expect(semCondicao(antes, 'exposto')).toEqual({ condicoes: ['caido'], duracoes: {} });
    expect(semCondicao(antes, 'lento')).toBe(antes);
  });

  it('nomeDaCondicao usa o nome do livro, ou o texto como veio', () => {
    expect(nomeDaCondicao('em-chamas')).toBe('Em chamas');
    expect(nomeDaCondicao('amarrado')).toBe('amarrado');
  });
});
