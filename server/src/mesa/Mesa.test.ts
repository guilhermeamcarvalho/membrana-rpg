import { afterEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import {
  TIPOS_DE_COMANDO,
  fichaDoDavi,
  ID_OP2,
  rngComSemente,
  type EventoDaMesa,
  type FichaOp2,
  type Rng,
  type TokenNaMesa,
} from '@membrana/shared';
import { campaigns, characters, memberships, sessionLog, testLog, tracks } from '../db/schema.ts';
import { bancoDeTeste, casoDeTeste, mapaDeTeste } from '../teste/apoio.ts';
import type { ResultadoDoComando } from './Mesa.ts';
import { temTratador } from './comandos/index.ts';
import { projetarEstado, projetarEventos } from './projecao.ts';
import { casasEmVolta } from './comandos/tokens.ts';
import { Mesas } from './mesas.ts';

const bancos: { close: () => void }[] = [];
afterEach(() => {
  for (const banco of bancos.splice(0)) banco.close();
});

/** O caso com um mapa de 2000 × 1500 já na mesa (salvo como ativo: a mesa abre com ele). */
function montar({ comMapa = true, sorteio }: { comMapa?: boolean; sorteio?: Rng } = {}) {
  const { db, sqlite } = bancoDeTeste();
  const pessoas = casoDeTeste({ db });
  const mapa = comMapa ? mapaDeTeste({ db }, pessoas.caso, { ativo: true }) : null;
  const mesas = new Mesas(db, sorteio ? { sorteio } : {});
  bancos.push({
    close: () => {
      mesas.salvarTudo();
      sqlite.close();
    },
  });
  return { db, mesas, mapa, mesa: mesas.obter(pessoas.caso), ...pessoas };
}

function eventos(r: ResultadoDoComando): EventoDaMesa[] {
  if (!r.ok) throw new Error(`recusado: ${r.motivo}`);
  return r.eventos;
}

function motivo(r: ResultadoDoComando): string {
  if (r.ok) throw new Error('era para recusar');
  return r.motivo;
}

function criarToken(
  m: ReturnType<typeof montar>,
  campos: Record<string, unknown> = {},
): TokenNaMesa {
  const [evento] = eventos(
    m.mesa.aplicar(m.ana, { type: 'token.create', nome: 'Vulto', x: 100, y: 100, ...campos }),
  );
  if (evento?.type !== 'token.changed' || !evento.token) throw new Error('token não criado');
  return evento.token;
}

const BREU_NO_CANTO = {
  type: 'darkness.add',
  forma: { tipo: 'retangulo', x: 500, y: 500, largura: 200, altura: 200 },
} as const;

describe('Mesa.aplicar', () => {
  it('comando inválido volta motivo em português e não muda o estado', () => {
    const m = montar();
    const token = criarToken(m);
    const antes = m.mesa.estado;
    const seq = m.mesa.seq;

    expect(motivo(m.mesa.aplicar(m.ana, { type: 'token.move', tokenId: token.id, x: 'a' }))).toBe(
      'A posição precisa ser um número.',
    );
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'token.voar', tokenId: token.id }))).toBe(
      'Comando desconhecido.',
    );
    expect(motivo(m.mesa.aplicar(m.ana, 'oi'))).toBe('Comando inválido.');
    expect(m.mesa.estado).toBe(antes);
    expect(m.mesa.seq).toBe(seq);
  });

  it('recusa no meio do tratador não deixa mudança pela metade', () => {
    const m = montar();
    const token = criarToken(m);
    const antes = structuredClone(m.mesa.estado);
    // O jogador tenta mudar campos que não pode: nada do pedido é aplicado.
    expect(
      motivo(m.mesa.aplicar(m.bia, { type: 'token.update', tokenId: token.id, nome: 'Meu' })),
    ).toBe('Só o mestre pode mudar este token.');
    expect(m.mesa.estado).toEqual(antes);
  });

  it('quem não participa do caso é recusado', () => {
    const m = montar();
    expect(motivo(m.mesa.aplicar(m.estranho, { type: 'mist.set', nivel: 10 }))).toBe(
      'Você não está neste caso.',
    );
  });

  it('todo comando do contrato tem tratador (nenhum fica "ainda não disponível")', () => {
    expect(TIPOS_DE_COMANDO.filter((tipo) => !temTratador(tipo))).toEqual([]);
  });

  it('eventos saem numerados em sequência, comando após comando', () => {
    const m = montar();
    const token = criarToken(m, { personagemId: m.davi });
    const seqs = [
      ...eventos(m.mesa.aplicar(m.bia, { type: 'token.move', tokenId: token.id, x: 10, y: 10 })),
      ...eventos(m.mesa.aplicar(m.ana, BREU_NO_CANTO)),
      ...eventos(m.mesa.aplicar(m.ana, { type: 'mist.set', nivel: 10 })),
    ].map((e) => e.seq);
    expect(seqs).toEqual([2, 3, 4]);
    expect(m.mesa.carimbar({ type: 'presence.changed', online: [] }).seq).toBe(5);
    expect(m.mesa.seq).toBe(5);
  });
});

describe('tokens', () => {
  it('o dono move o próprio token; outro jogador não', () => {
    const m = montar();
    const token = criarToken(m, { personagemId: m.davi });
    expect(token.donoId).toBe(m.bia.id);

    expect(
      eventos(m.mesa.aplicar(m.bia, { type: 'token.move', tokenId: token.id, x: 50, y: 60 })),
    ).toMatchObject([{ type: 'token.moved', tokenId: token.id, x: 50, y: 60 }]);
    expect(m.mesa.estado.tokens[0]).toMatchObject({ x: 50, y: 60 });

    expect(
      motivo(m.mesa.aplicar(m.caio, { type: 'token.move', tokenId: token.id, x: 1, y: 1 })),
    ).toBe('Só o dono do token ou o mestre pode movê-lo.');
  });

  it('o jogador não entra no breu; o mestre põe o token onde quiser', () => {
    const m = montar();
    const token = criarToken(m, { personagemId: m.davi });
    eventos(m.mesa.aplicar(m.ana, BREU_NO_CANTO));

    const dentro = { type: 'token.move', tokenId: token.id, x: 600, y: 600 } as const;
    expect(motivo(m.mesa.aplicar(m.bia, dentro))).toBe('Não dá para entrar no breu.');
    expect(motivo(m.mesa.aplicar(m.bia, { ...dentro, type: 'token.drag' }))).toBe(
      'Não dá para entrar no breu.',
    );
    expect(m.mesa.estado.tokens[0]).toMatchObject({ x: 100, y: 100 });
    expect(eventos(m.mesa.aplicar(m.ana, dentro))).toHaveLength(1);
  });

  it('o arrasto confere e avisa, mas não grava a posição', () => {
    const m = montar();
    const token = criarToken(m, { personagemId: m.davi });
    const salvo = m.mesa.estado;
    expect(
      eventos(m.mesa.aplicar(m.bia, { type: 'token.drag', tokenId: token.id, x: 70, y: 80 })),
    ).toMatchObject([{ type: 'token.dragging', x: 70, y: 80 }]);
    expect(m.mesa.estado.tokens[0]).toMatchObject({ x: 100, y: 100 });
    expect(m.mesa.estado).toEqual(salvo);
  });

  it('posição fora do mapa é recusada; a borda vale', () => {
    const m = montar();
    const token = criarToken(m);
    expect(
      motivo(m.mesa.aplicar(m.ana, { type: 'token.move', tokenId: token.id, x: 2001, y: 10 })),
    ).toBe('Fora do mapa.');
    expect(
      eventos(m.mesa.aplicar(m.ana, { type: 'token.move', tokenId: token.id, x: 2000, y: 1500 })),
    ).toHaveLength(1);
  });

  it('sem mapa na mesa, não há onde pôr token, prop ou breu', () => {
    const m = montar({ comMapa: false });
    const semMapa = 'Ponha um mapa na mesa antes.';
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'token.create', nome: 'V', x: 1, y: 1 }))).toBe(
      semMapa,
    );
    const imagem = `${'a'.repeat(64)}.webp`;
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'prop.create', imagem, x: 1, y: 1 }))).toBe(
      semMapa,
    );
    expect(motivo(m.mesa.aplicar(m.ana, BREU_NO_CANTO))).toBe(semMapa);
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'darkness.remove', tudo: true }))).toBe(semMapa);
  });

  it('só o mestre cria e remove; personagem precisa ser do caso e ter um token só', () => {
    const m = montar();
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'token.create', nome: 'Eu', x: 1, y: 1 }))).toBe(
      'Só o mestre cria tokens.',
    );
    expect(
      motivo(
        m.mesa.aplicar(m.ana, {
          type: 'token.create',
          nome: 'Outro',
          x: 1,
          y: 1,
          personagemId: 'chr_de_outro_caso',
        }),
      ),
    ).toBe('Esse personagem não está neste caso.');

    const token = criarToken(m, { personagemId: m.davi });
    expect(
      motivo(
        m.mesa.aplicar(m.ana, {
          type: 'token.create',
          nome: 'Davi 2',
          x: 1,
          y: 1,
          personagemId: m.davi,
        }),
      ),
    ).toBe('Esse personagem já tem um token no mapa.');

    expect(motivo(m.mesa.aplicar(m.bia, { type: 'token.delete', tokenId: token.id }))).toBe(
      'Só o mestre remove tokens.',
    );
    expect(eventos(m.mesa.aplicar(m.ana, { type: 'token.delete', tokenId: token.id }))).toEqual([
      // Recusas não gastam número: criar foi o 1, remover é o 2.
      { type: 'token.changed', tokenId: token.id, token: null, seq: 2 },
    ]);
    expect(m.mesa.estado.tokens).toEqual([]);
    expect(
      motivo(m.mesa.aplicar(m.ana, { type: 'token.move', tokenId: token.id, x: 1, y: 1 })),
    ).toBe('Esse token não está mais no mapa.');
  });

  it('o jogador troca só a imagem e o tamanho do próprio token', () => {
    const m = montar();
    const token = criarToken(m, { personagemId: m.davi });
    expect(
      eventos(m.mesa.aplicar(m.bia, { type: 'token.update', tokenId: token.id, tamanho: 2 })),
    ).toMatchObject([{ type: 'token.changed', token: { tamanho: 2 } }]);
    expect(
      motivo(m.mesa.aplicar(m.bia, { type: 'token.update', tokenId: token.id, oculto: true })),
    ).toBe('No seu token, você troca só a imagem e o tamanho.');
    expect(
      motivo(m.mesa.aplicar(m.caio, { type: 'token.update', tokenId: token.id, tamanho: 3 })),
    ).toBe('Só o mestre pode mudar este token.');
  });
});

describe('props, breu e turno', () => {
  it('só o mestre mexe em props; o novo fica por cima', () => {
    const m = montar();
    const imagem = `${'a'.repeat(64)}.webp`;
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'prop.create', imagem, x: 1, y: 1 }))).toBe(
      'Só o mestre mexe nos props.',
    );
    eventos(m.mesa.aplicar(m.ana, { type: 'prop.create', imagem, x: 1, y: 1 }));
    eventos(m.mesa.aplicar(m.ana, { type: 'prop.create', imagem, x: 2, y: 2 }));
    expect(m.mesa.estado.props.map((p) => p.ordem)).toEqual([0, 1]);

    const [primeiro] = m.mesa.estado.props;
    if (!primeiro) throw new Error('sem prop');
    eventos(m.mesa.aplicar(m.ana, { type: 'prop.update', propId: primeiro.id, rotacao: 90 }));
    expect(m.mesa.estado.props[0]?.rotacao).toBe(90);
    eventos(m.mesa.aplicar(m.ana, { type: 'prop.delete', propId: primeiro.id }));
    expect(m.mesa.estado.props).toHaveLength(1);
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'prop.delete', propId: primeiro.id }))).toBe(
      'Esse prop não está mais no mapa.',
    );
  });

  it('breu: cobrir, revelar, remover uma área e limpar tudo', () => {
    const m = montar();
    expect(motivo(m.mesa.aplicar(m.bia, BREU_NO_CANTO))).toBe('Só o mestre mexe no breu.');
    eventos(m.mesa.aplicar(m.ana, BREU_NO_CANTO));
    const [evento] = eventos(m.mesa.aplicar(m.ana, { ...BREU_NO_CANTO, type: 'darkness.reveal' }));
    expect(evento).toMatchObject({
      type: 'darkness.changed',
      breu: [{ modo: 'cobrir' }, { modo: 'revelar' }],
    });

    const id = m.mesa.estado.breu[0]?.id ?? '';
    eventos(m.mesa.aplicar(m.ana, { type: 'darkness.remove', formaId: id }));
    expect(m.mesa.estado.breu.map((a) => a.modo)).toEqual(['revelar']);
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'darkness.remove', formaId: id }))).toBe(
      'Essa área do breu não existe mais.',
    );
    eventos(m.mesa.aplicar(m.ana, { type: 'darkness.remove', tudo: true }));
    expect(m.mesa.estado.breu).toEqual([]);
  });

  it('breu: cobrir tudo vira uma área só, e revelar tudo limpa', () => {
    const m = montar();
    const tudo = { tipo: 'retangulo', x: 0, y: 0, largura: 2000, altura: 1500 } as const;
    eventos(m.mesa.aplicar(m.ana, BREU_NO_CANTO));
    eventos(m.mesa.aplicar(m.ana, { ...BREU_NO_CANTO, type: 'darkness.reveal' }));
    const [cobriu] = eventos(m.mesa.aplicar(m.ana, { type: 'darkness.add', forma: tudo }));
    expect(cobriu).toMatchObject({
      type: 'darkness.changed',
      breu: [{ modo: 'cobrir', forma: tudo }],
    });
    expect(m.mesa.estado.breu).toHaveLength(1);

    // Revelar uma sala empilha; revelar o mapa inteiro deixa sem breu.
    eventos(m.mesa.aplicar(m.ana, { ...BREU_NO_CANTO, type: 'darkness.reveal' }));
    expect(m.mesa.estado.breu.map((a) => a.modo)).toEqual(['cobrir', 'revelar']);
    eventos(m.mesa.aplicar(m.ana, { type: 'darkness.reveal', forma: tudo }));
    expect(m.mesa.estado.breu).toEqual([]);
  });

  it('névoa: só o mestre muda o nível, e vale sem mapa na mesa', () => {
    const m = montar({ comMapa: false });
    expect(m.mesa.estado.nevoa).toBe(0);
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'mist.set', nivel: 40 }))).toBe(
      'Só o mestre mexe na névoa.',
    );
    expect(eventos(m.mesa.aplicar(m.ana, { type: 'mist.set', nivel: 40 }))).toEqual([
      { type: 'mist.changed', nivel: 40, seq: 1 },
    ]);
    expect(m.mesa.estado.nevoa).toBe(40);
  });

  it('névoa por área: o mestre desenha, ajusta a densidade e apaga; precisa de mapa', () => {
    const m = montar();
    const canto = { tipo: 'retangulo', x: 0, y: 0, largura: 200, altura: 100 } as const;
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'mist.addArea', forma: canto, nivel: 60 }))).toBe(
      'Só o mestre mexe na névoa.',
    );

    const [criada] = eventos(
      m.mesa.aplicar(m.ana, { type: 'mist.addArea', forma: canto, nivel: 60 }),
    );
    expect(criada).toMatchObject({
      type: 'mist.areasChanged',
      areas: [{ forma: canto, nivel: 60 }],
    });
    const areaId = m.mesa.estado.nevoaAreas[0]?.id ?? '';
    expect(areaId).toMatch(/^nva_/);

    eventos(m.mesa.aplicar(m.ana, { type: 'mist.updateArea', areaId, nivel: 100 }));
    expect(m.mesa.estado.nevoaAreas[0]?.nivel).toBe(100);
    expect(
      motivo(m.mesa.aplicar(m.ana, { type: 'mist.updateArea', areaId: 'nva_x', nivel: 5 })),
    ).toBe('Essa área da névoa não existe mais.');

    eventos(m.mesa.aplicar(m.ana, { type: 'mist.addArea', forma: canto, nivel: 30 }));
    eventos(m.mesa.aplicar(m.ana, { type: 'mist.removeArea', areaId }));
    expect(m.mesa.estado.nevoaAreas.map((a) => a.nivel)).toEqual([30]);
    eventos(m.mesa.aplicar(m.ana, { type: 'mist.removeArea', tudo: true }));
    expect(m.mesa.estado.nevoaAreas).toEqual([]);
    // A névoa da cena inteira é outra coisa e não muda.
    expect(m.mesa.estado.nevoa).toBe(0);

    const semMapa = montar({ comMapa: false });
    expect(
      motivo(semMapa.mesa.aplicar(semMapa.ana, { type: 'mist.addArea', forma: canto, nivel: 60 })),
    ).toBe('Ponha um mapa na mesa antes.');
  });

  it('névoa é só visual: no máximo, o jogador anda e vê tudo igual', () => {
    const m = montar();
    const token = criarToken(m, { personagemId: m.davi });
    eventos(m.mesa.aplicar(m.ana, { type: 'mist.set', nivel: 100 }));
    expect(
      eventos(m.mesa.aplicar(m.bia, { type: 'token.move', tokenId: token.id, x: 600, y: 600 })),
    ).toMatchObject([{ type: 'token.moved', x: 600, y: 600 }]);
    expect(m.mesa.estado.breu).toEqual([]);
  });

  it('fora do combate, investigar é livre: o jogador age quantas vezes quiser', () => {
    const m = montar();
    eventos(m.mesa.aplicar(m.ana, { type: 'poi.create', nome: 'Porão', x: 100, y: 100 }));
    const poiId = m.mesa.estado.pois[0]?.id ?? '';
    const interagir = { type: 'poi.investigate', poiId, modo: 'interagir', texto: 'Abro a porta' };
    for (let i = 0; i < 3; i++) {
      expect(eventos(m.mesa.aplicar(m.bia, interagir)).map((e) => e.type)).toEqual([
        'chat.message',
      ]);
    }
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'round.end' }))).toBe('Comando desconhecido.');
  });

  it('no combate, a vez é de quem age: 1 ação importante, até 6 quadrados, e reação fora da vez', () => {
    const m = montar();
    eventos(m.mesa.aplicar(m.ana, { type: 'poi.create', nome: 'Porão', x: 100, y: 100 }));
    const poiId = m.mesa.estado.pois[0]?.id ?? '';
    const interagir = { type: 'poi.investigate', poiId, modo: 'interagir', texto: 'Chuto a porta' };
    const testar = { type: 'test.resolve', personagemId: m.davi, periciaId: 'luta' };
    // Grade de 50 px: 6 quadrados são 300 px.
    const token = criarToken(m, { personagemId: m.davi });
    const vulto = criarToken(m);
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'combat.start',
        participantes: [
          {
            id: 'p_davi',
            tipo: 'jogador',
            nome: 'Davi',
            tokenId: token.id,
            donoId: m.bia.id,
            personagemId: m.davi,
            iniciativa: 15,
            oculto: false,
            incapacitado: false,
            condicoes: [],
          },
          {
            id: 'p_vulto',
            tipo: 'npc',
            nome: 'Vulto',
            tokenId: vulto.id,
            donoId: null,
            personagemId: null,
            iniciativa: 5,
            oculto: false,
            incapacitado: false,
            condicoes: [],
          },
        ],
      }),
    );

    // Na vez do Davi: a primeira ação importante passa e fica marcada; a segunda (e um teste), não.
    expect(eventos(m.mesa.aplicar(m.bia, interagir)).map((e) => e.type)).toEqual([
      'combat.updated',
      'chat.message',
    ]);
    expect(m.mesa.estado.combate?.turno?.acaoImportante).toBe(true);
    const jaUsou = 'Você já usou a ação importante deste turno. Mova-se ou encerre o turno.';
    expect(motivo(m.mesa.aplicar(m.bia, interagir))).toBe(jaUsou);
    expect(motivo(m.mesa.aplicar(m.bia, testar))).toBe(jaUsou);

    // Anda até 6 quadrados de onde saiu, em quantos passos quiser; 7 é demais.
    eventos(m.mesa.aplicar(m.bia, { type: 'token.move', tokenId: token.id, x: 250, y: 100 }));
    expect(m.mesa.estado.combate?.turno?.inicio).toEqual({ x: 100, y: 100 });
    eventos(m.mesa.aplicar(m.bia, { type: 'token.move', tokenId: token.id, x: 400, y: 100 }));
    expect(
      motivo(m.mesa.aplicar(m.bia, { type: 'token.move', tokenId: token.id, x: 450, y: 100 })),
    ).toBe('No combate, você anda até 6 quadrados por turno.');
    expect(
      motivo(m.mesa.aplicar(m.bia, { type: 'token.drag', tokenId: token.id, x: 450, y: 100 })),
    ).toBe('No combate, você anda até 6 quadrados por turno.');

    // Na vez do Vulto: o jogador não anda nem investiga, mas testa (é a reação dele) sem gastar nada.
    eventos(m.mesa.aplicar(m.ana, { type: 'combat.nextTurn' }));
    const naoEhAVez = 'Não é o seu turno. Espere a sua vez no combate.';
    expect(motivo(m.mesa.aplicar(m.bia, interagir))).toBe(naoEhAVez);
    expect(
      motivo(m.mesa.aplicar(m.bia, { type: 'token.move', tokenId: token.id, x: 400, y: 150 })),
    ).toBe('Não é o seu turno. Espere a sua vez para mover o token.');
    expect(eventos(m.mesa.aplicar(m.bia, testar)).map((e) => e.type)).toEqual([
      'test.resolved',
      'character.changed',
    ]);
    // O mestre nunca é barrado.
    eventos(m.mesa.aplicar(m.ana, { type: 'token.move', tokenId: vulto.id, x: 1500, y: 1000 }));
    eventos(m.mesa.aplicar(m.ana, { type: 'token.move', tokenId: token.id, x: 1500, y: 1100 }));

    // Turno novo, orçamento novo.
    eventos(m.mesa.aplicar(m.ana, { type: 'combat.nextTurn' }));
    expect(m.mesa.estado.combate?.turno).toEqual({ acaoImportante: false, inicio: null });
    expect(eventos(m.mesa.aplicar(m.bia, interagir)).map((e) => e.type)).toContain('chat.message');

    // Sem combate, tudo volta a ser livre.
    eventos(m.mesa.aplicar(m.ana, { type: 'combat.end' }));
    eventos(m.mesa.aplicar(m.bia, interagir));
    eventos(m.mesa.aplicar(m.bia, { type: 'token.move', tokenId: token.id, x: 100, y: 100 }));
  });

  it('a carga pesa no turno (Cap. 3): sobrecarregado anda 4; acima do dobro, não sai do lugar', () => {
    const m = montar();
    // A Davi tem Físico d8: 13 espaços; 14 sobrecarrega, 27 passa do dobro.
    const carregar = (espacos: number) => {
      m.db
        .update(characters)
        .set({
          ficha: {
            ...fichaDoDavi(),
            itens: [
              { id: 'saco', nome: 'Saco', descricao: '', espacos: 10 },
              { id: 'caixa', nome: 'Caixa', descricao: '', espacos: espacos - 10 },
            ],
          },
        })
        .where(eq(characters.id, m.davi))
        .run();
    };
    carregar(14);
    const token = criarToken(m, { personagemId: m.davi });
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'combat.start',
        participantes: [
          {
            id: 'p_davi',
            tipo: 'jogador',
            nome: 'Davi',
            tokenId: token.id,
            donoId: m.bia.id,
            personagemId: m.davi,
            iniciativa: 15,
            oculto: false,
            incapacitado: false,
            condicoes: [],
          },
        ],
      }),
    );
    expect(m.mesa.estado.combate?.participantes[0]?.carga).toBe('sobrecarregado');
    // Grade de 50 px: 5 quadrados (250 px) é demais; 4 (200 px), não.
    const mover = (x: number) =>
      m.mesa.aplicar(m.bia, { type: 'token.move', tokenId: token.id, x, y: 100 });
    expect(motivo(mover(350))).toBe('Sobrecarregado, você anda até 4 quadrados por turno.');
    eventos(mover(300));

    carregar(27);
    expect(motivo(mover(310))).toBe(
      'Carga acima do dobro do limite: você não sai do lugar. Largue algum item.',
    );
  });

  it('movimento não entra no registro da sessão', () => {
    const m = montar();
    criarToken(m);
    expect(m.db.select().from(sessionLog).all()).toEqual([]);
  });
});

describe('mapa', () => {
  it('trocar o mapa traz o que está sobre ele e guarda o que estava no outro', () => {
    const m = montar();
    const primeiro = m.mapa?.id ?? '';
    criarToken(m, { nome: 'No primeiro' });
    const segundo = mapaDeTeste(m, m.caso, { nome: 'Porão', largura: 800, altura: 600 });

    const trocou = eventos(m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: segundo.id }));
    expect(trocou).toMatchObject([
      { type: 'map.activated', mapa: { id: segundo.id, nome: 'Porão' } },
    ]);
    expect(m.mesa.estado.mapa).toMatchObject({ id: segundo.id, largura: 800, altura: 600 });
    expect(m.mesa.estado.tokens).toEqual([]);

    criarToken(m, { nome: 'No porão' });
    // A névoa por área é do mapa, como o breu: fica no porão e não vai para o outro.
    const neblina = { tipo: 'retangulo', x: 10, y: 10, largura: 100, altura: 100 } as const;
    eventos(m.mesa.aplicar(m.ana, { type: 'mist.addArea', forma: neblina, nivel: 70 }));
    eventos(m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: primeiro }));
    expect(m.mesa.estado.tokens.map((t) => t.nome)).toEqual(['No primeiro']);
    expect(m.mesa.estado.nevoaAreas).toEqual([]);
    eventos(m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: segundo.id }));
    expect(m.mesa.estado.tokens.map((t) => t.nome)).toEqual(['No porão']);
    expect(m.mesa.estado.nevoaAreas).toMatchObject([{ forma: neblina, nivel: 70 }]);
  });

  it('a troca entra no registro da sessão; ativar o mapa que já está na mesa não faz nada', () => {
    const m = montar();
    const segundo = mapaDeTeste(m, m.caso, { nome: 'Porão' });
    eventos(m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: segundo.id }));
    expect(m.db.select().from(sessionLog).all()).toMatchObject([{ tipo: 'map.activated' }]);

    const estado = m.mesa.estado;
    expect(eventos(m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: segundo.id }))).toEqual(
      [],
    );
    expect(m.mesa.estado).toBe(estado);
  });

  it('só o mestre troca o mapa; mapa de outro caso ou apagado não existe', () => {
    const m = montar();
    const segundo = mapaDeTeste(m, m.caso);
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'map.activate', mapaId: segundo.id }))).toBe(
      'Só o mestre mexe no mapa.',
    );
    const outroCaso = casoDeTeste(m);
    const deFora = mapaDeTeste(m, outroCaso.caso);
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: deFora.id }))).toBe(
      'Esse mapa não existe mais.',
    );
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'map.activate', mapaId: 'map_nenhum' }))).toBe(
      'Esse mapa não existe mais.',
    );
  });

  it('a grade do mapa ativo muda pelo mestre', () => {
    const m = montar();
    const grade = { celula: 70, deslocamentoX: 12, deslocamentoY: 4 };
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'map.grid', grade }))).toBe(
      'Só o mestre mexe no mapa.',
    );
    expect(eventos(m.mesa.aplicar(m.ana, { type: 'map.grid', grade }))).toMatchObject([
      { type: 'map.changed', mapa: { grade } },
    ]);
    expect(m.mesa.estado.mapa?.grade).toEqual(grade);
    const semMapa = montar({ comMapa: false });
    expect(motivo(semMapa.mesa.aplicar(semMapa.ana, { type: 'map.grid', grade }))).toBe(
      'Ponha um mapa na mesa antes.',
    );
  });
});

describe('trazer o grupo', () => {
  it('cria o token de quem falta (com o token da ficha) e põe em volta do ponto', () => {
    const m = montar();
    m.db
      .update(characters)
      .set({ tokenImg: `${'f'.repeat(64)}.webp` })
      .where(eq(characters.id, m.davi))
      .run();
    const r = eventos(m.mesa.aplicar(m.ana, { type: 'token.gather', x: 500, y: 400 }));
    expect(r).toMatchObject([
      {
        type: 'token.changed',
        token: {
          nome: 'Davi Rocha',
          personagemId: m.davi,
          donoId: m.bia.id,
          imagem: `${'f'.repeat(64)}.webp`,
          x: 500,
          y: 400,
        },
      },
    ]);
  });

  it('quem já está no mapa vai para perto do ponto; NPC fica onde está', () => {
    const m = montar();
    criarToken(m, { personagemId: m.davi, x: 10, y: 10 });
    const npc = criarToken(m, { nome: 'Vulto', x: 30, y: 30 });
    expect(eventos(m.mesa.aplicar(m.ana, { type: 'token.gather', x: 700, y: 600 }))).toMatchObject([
      { type: 'token.moved', x: 700, y: 600 },
    ]);
    expect(m.mesa.estado.tokens.find((t) => t.id === npc.id)).toMatchObject({ x: 30, y: 30 });
  });

  it('só o mestre; sem mapa ou sem ninguém no grupo, não há o que trazer', () => {
    const m = montar();
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'token.gather', x: 1, y: 1 }))).toBe(
      'Só o mestre traz o grupo.',
    );
    m.db
      .update(memberships)
      .set({ characterId: null })
      .where(eq(memberships.userId, m.bia.id))
      .run();
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'token.gather', x: 1, y: 1 }))).toBe(
      'Ninguém do grupo escolheu um personagem ainda.',
    );
    const semMapa = montar({ comMapa: false });
    expect(motivo(semMapa.mesa.aplicar(semMapa.ana, { type: 'token.gather', x: 1, y: 1 }))).toBe(
      'Ponha um mapa na mesa antes.',
    );
  });

  it('as casas vão do centro para fora, uma célula de distância, sem sair do mapa', () => {
    const limite = { largura: 1000, altura: 1000 };
    expect(casasEmVolta({ x: 500, y: 500 }, 3, 50, limite)).toEqual([
      { x: 500, y: 500 },
      { x: 450, y: 450 },
      { x: 500, y: 450 },
    ]);
    expect(casasEmVolta({ x: 0, y: 0 }, 9, 50, limite)).toHaveLength(9);
    expect(casasEmVolta({ x: 0, y: 0 }, 9, 50, limite).every((c) => c.x >= 0 && c.y >= 0)).toBe(
      true,
    );
  });
});

describe('props: prontos, trava e arrasto', () => {
  function criarProp(m: ReturnType<typeof montar>, imagem = 'pronto:caixote') {
    const [evento] = eventos(
      m.mesa.aplicar(m.ana, { type: 'prop.create', imagem, x: 100, y: 100 }),
    );
    if (evento?.type !== 'prop.changed' || !evento.prop) throw new Error('prop não criado');
    return evento.prop;
  }

  it('aceita os props prontos e as imagens enviadas; recusa o resto', () => {
    const m = montar();
    expect(criarProp(m).imagem).toBe('pronto:caixote');
    expect(criarProp(m, `${'a'.repeat(64)}.webp`).imagem).toMatch(/\.webp$/);
    expect(
      motivo(m.mesa.aplicar(m.ana, { type: 'prop.create', imagem: 'pronto:piano', x: 1, y: 1 })),
    ).toBe('Use um prop pronto ou uma imagem enviada pelo app.');
  });

  it('travado não sai do lugar até destravar; trazer à frente continua valendo', () => {
    const m = montar();
    const prop = criarProp(m);
    eventos(m.mesa.aplicar(m.ana, { type: 'prop.update', propId: prop.id, travado: true }));
    const travado = 'O prop está travado. Destrave para mexer nele.';
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'prop.update', propId: prop.id, x: 5 }))).toBe(
      travado,
    );
    expect(
      motivo(m.mesa.aplicar(m.ana, { type: 'prop.update', propId: prop.id, rotacao: 45 })),
    ).toBe(travado);
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'prop.drag', propId: prop.id, x: 5, y: 5 }))).toBe(
      travado,
    );
    eventos(m.mesa.aplicar(m.ana, { type: 'prop.update', propId: prop.id, ordem: 9 }));
    // Destravar e mover no mesmo pedido vale.
    eventos(m.mesa.aplicar(m.ana, { type: 'prop.update', propId: prop.id, travado: false, x: 5 }));
    expect(m.mesa.estado.props[0]).toMatchObject({ x: 5, ordem: 9, travado: false });
  });

  it('o arrasto do prop é do mestre, avisa todos e não grava', () => {
    const m = montar();
    const prop = criarProp(m);
    m.mesas.salvarTudo();
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'prop.drag', propId: prop.id, x: 5, y: 5 }))).toBe(
      'Só o mestre mexe nos props.',
    );
    expect(
      eventos(m.mesa.aplicar(m.ana, { type: 'prop.drag', propId: prop.id, x: 50, y: 60 })),
    ).toMatchObject([{ type: 'prop.dragging', propId: prop.id, x: 50, y: 60 }]);
    expect(m.mesa.estado.props[0]).toMatchObject({ x: 100, y: 100 });
    expect(m.mesas.pendentes).toBe(0);
  });
});

describe('dados avulsos, testes da ficha e chat', () => {
  it('dice.roll: rola expressão simples ou secreta, grava no registro e recusa expressão inválida', () => {
    const m = montar({ sorteio: rngComSemente(11) });
    const [publica] = eventos(m.mesa.aplicar(m.bia, { type: 'dice.roll', expressao: '2d6 + 1' }));
    expect(publica).toMatchObject({
      type: 'dice.rolled',
      autorId: m.bia.id,
      expressao: '2d6+1',
      secreta: false,
    });
    if (publica?.type !== 'dice.rolled') throw new Error('esperava dice.rolled');
    expect(publica.dados).toHaveLength(2);
    expect(publica.total).toBe((publica.dados[0] ?? 0) + (publica.dados[1] ?? 0) + 1);

    const [secreta] = eventos(
      m.mesa.aplicar(m.ana, { type: 'dice.roll', expressao: 'd20', secreta: true }),
    );
    expect(secreta).toMatchObject({
      type: 'dice.rolled',
      autorId: m.ana.id,
      expressao: 'd20',
      secreta: true,
    });

    expect(motivo(m.mesa.aplicar(m.bia, { type: 'dice.roll', expressao: 'banana' }))).toBe(
      'Expressão inválida. Use algo como d20, 2d6 ou 2d6+1.',
    );
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'dice.roll', expressao: '1d1' }))).toBe(
      'O dado precisa ter entre 2 e 100 lados.',
    );
    expect(
      m.db
        .select()
        .from(sessionLog)
        .all()
        .map((l) => l.tipo),
    ).toEqual(['dice.rolled', 'dice.rolled']);
  });

  it('a DT do jogador vem do pedido do mestre ou do caso, nunca do que o cliente manda', () => {
    const m = montar({ sorteio: () => 0.5 });
    const dtDe = (r: ResultadoDoComando) => {
      const evento = eventos(r).find((e) => e.type === 'test.resolved');
      return evento?.type === 'test.resolved' ? evento.registro.resultado.dt : undefined;
    };
    const testar = (quem: { id: string }, dt?: number) =>
      m.mesa.aplicar(quem, {
        type: 'test.resolve',
        personagemId: m.davi,
        periciaId: 'percepcao',
        ...(dt !== undefined && { dt }),
      });

    // Sem pedido: a DT padrão do caso (casoDeTeste usa a padrão do sistema), mesmo pedindo 1.
    const padrao = dtDe(testar(m.bia, 1));
    expect(padrao).not.toBe(1);

    eventos(m.mesa.aplicar(m.ana, { type: 'group.requestTest', periciaId: 'percepcao', dt: 17 }));
    expect(dtDe(testar(m.bia, 1))).toBe(17);
    // O mestre escolhe a que quiser.
    expect(dtDe(testar(m.ana, 3))).toBe(3);
    // Outra perícia não é o pedido.
    const outra = m.mesa.aplicar(m.bia, {
      type: 'test.resolve',
      personagemId: m.davi,
      periciaId: 'luta',
      dt: 1,
    });
    expect(dtDe(outra)).toBe(padrao);
  });

  it('test.resolve: aplica consequências na ficha, avisa todos e grava sem repetir no registro', () => {
    const fila: [number, number][] = [
      [5, 6],
      [9, 10],
      [3, 4],
      [2, 4],
    ];
    const m = montar({
      sorteio: () => {
        const par = fila.shift();
        if (!par) throw new Error('faltou dado');
        return (par[0] - 0.5) / par[1];
      },
    });

    const gerados = eventos(
      m.mesa.aplicar(m.bia, {
        type: 'test.resolve',
        personagemId: m.davi,
        periciaId: 'maquinas',
        impeto: true,
        habilidades: ['gambiarra'],
      }),
    );
    expect(gerados).toMatchObject([
      {
        type: 'test.resolved',
        registro: {
          personagemId: m.davi,
          personagemNome: 'Davi Rocha',
          autor: { id: m.bia.id, nome: 'Bia' },
          origem: 'virtual',
          periciaId: 'maquinas',
          atributo: 'mente',
          // Sem pedido do mestre, a jogadora rola sem DT: o veredito espera o mestre.
          resultado: { total: 17, dt: null, veredito: 'pendente' },
          efeitos: ['Ímpeto gasto: +d4.', 'Gambiarra usada.'],
        },
      },
      { type: 'character.changed', campanhaId: m.caso, personagemId: m.davi, removido: false },
    ]);

    // O mestre define a DT depois de ver o total; a jogadora não pode.
    const testeId = gerados[0]?.type === 'test.resolved' ? gerados[0].registro.id : '';
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'test.judge', testeId, dt: 12 }))).toBe(
      'Só o mestre define a DT de um teste.',
    );
    expect(eventos(m.mesa.aplicar(m.ana, { type: 'test.judge', testeId, dt: 18 }))).toMatchObject([
      {
        type: 'test.judged',
        registro: { id: testeId, resultado: { total: 17, dt: 18, veredito: 'falha' } },
      },
      { type: 'character.changed', personagemId: m.davi },
    ]);
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'test.judge', testeId, dt: 5 }))).toBe(
      'Este teste já tem veredito.',
    );
    // O histórico e o registro da sessão guardam o veredito: quem recarregar vê o julgado.
    expect(m.db.select().from(testLog).get()?.registro).toMatchObject({
      resultado: { dt: 18, veredito: 'falha' },
    });
    expect(m.db.select().from(sessionLog).get()?.dados).toMatchObject({
      registro: { resultado: { dt: 18, veredito: 'falha' } },
    });

    const salvo = m.db.select().from(characters).where(eq(characters.id, m.davi)).get();
    // Máquinas é Mente: falha do Executor não devolve Ímpeto; Gambiarra não gasta PV nem entra em usadasNaCena.
    expect(salvo?.ficha).toMatchObject({ impeto: 0, pv: fichaDoDavi().pv, usadasNaCena: [] });
    expect(m.db.select().from(testLog).all()).toHaveLength(1);
    // Só test.resolved entra em session_log (character.changed não repete lá).
    expect(
      m.db
        .select()
        .from(sessionLog)
        .all()
        .map((l) => l.tipo),
    ).toEqual(['test.resolved']);

    // Outro jogador não testa pela ficha alheia; o mestre pode.
    expect(
      motivo(
        m.mesa.aplicar(m.caio, {
          type: 'test.resolve',
          personagemId: m.davi,
          periciaId: 'luta',
        }),
      ),
    ).toBe('Só quem joga com este personagem ou o mestre do caso pode testar por ele.');
  });

  it('test.report: modo físico com valores ou veredito, falha crítica e permissões', () => {
    const m = montar();
    const fichaFisica: FichaOp2 = { ...fichaDoDavi(), modoDados: 'fisico' };
    m.db.update(characters).set({ ficha: fichaFisica }).where(eq(characters.id, m.davi)).run();

    // No modo físico, test.resolve avisa para informar manualmente.
    expect(
      motivo(
        m.mesa.aplicar(m.bia, {
          type: 'test.resolve',
          personagemId: m.davi,
          periciaId: 'maquinas',
        }),
      ),
    ).toBe('Esta ficha está no modo de dados físicos: role na mão e informe o resultado.');

    // Outro jogador não informa dados físicos na ficha alheia.
    expect(
      motivo(
        m.mesa.aplicar(m.caio, {
          type: 'test.report',
          personagemId: m.davi,
          periciaId: 'maquinas',
          resultado: { modo: 'dados', valores: [5, 8] },
        }),
      ),
    ).toBe('Só quem joga com este personagem ou o mestre pode informar dados físicos.');

    const gerados = eventos(
      m.mesa.aplicar(m.bia, {
        type: 'test.report',
        personagemId: m.davi,
        periciaId: 'luta',
        impeto: true,
        resultado: { modo: 'veredito', veredito: 'falhaCritica' },
        falhaCritica: { d8: 5, d4: 3 },
      }),
    );
    expect(gerados[0]).toMatchObject({
      type: 'test.resolved',
      registro: {
        origem: 'fisico',
        falhaCritica: { d8: 5, d4: 3, nome: 'Acidente' },
      },
    });
    const salvo = m.db.select().from(characters).where(eq(characters.id, m.davi)).get();
    // Falha em Luta (Físico) enche 1 de Ímpeto de volta; Acidente tira 3 PV de 17 -> 14.
    expect(salvo?.ficha).toMatchObject({ pv: fichaDoDavi().pv - 3, impeto: 1 });

    m.db.update(campaigns).set({ dadosFisicos: false }).where(eq(campaigns.id, m.caso)).run();
    expect(
      motivo(
        m.mesa.aplicar(m.bia, {
          type: 'test.report',
          personagemId: m.davi,
          periciaId: 'maquinas',
          resultado: { modo: 'veredito', veredito: 'sucesso' },
        }),
      ),
    ).toBe('O mestre deste caso não permite dados físicos. Troque a ficha para dados virtuais.');
  });

  it('o mestre usa os próprios dados em qualquer ficha: físicos ou virtuais, como ele escolher', () => {
    const m = montar();
    const teste = { personagemId: m.davi, periciaId: 'maquinas' } as const;
    // O caso nem permite dados físicos aos jogadores: isso não vale para o mestre.
    m.db.update(campaigns).set({ dadosFisicos: false }).where(eq(campaigns.id, m.caso)).run();

    // Ficha no modo virtual: o mestre rolou na mão e informa.
    expect(
      eventos(
        m.mesa.aplicar(m.ana, {
          type: 'test.report',
          ...teste,
          resultado: { modo: 'dados', valores: [5, 6] },
        }),
      )[0],
    ).toMatchObject({
      type: 'test.resolved',
      registro: { origem: 'fisico', autor: { id: m.ana.id }, resultado: { total: 11 } },
    });

    // Ficha no modo físico: o mestre deixa o app rolar.
    const fichaFisica: FichaOp2 = { ...fichaDoDavi(), modoDados: 'fisico' };
    m.db.update(characters).set({ ficha: fichaFisica }).where(eq(characters.id, m.davi)).run();
    expect(eventos(m.mesa.aplicar(m.ana, { type: 'test.resolve', ...teste }))[0]).toMatchObject({
      type: 'test.resolved',
      registro: { origem: 'virtual' },
    });
  });

  it('chat.send: mensagem comum, narração só do mestre e sussurro só para membro do caso', () => {
    const m = montar();
    expect(
      eventos(m.mesa.aplicar(m.bia, { type: 'chat.send', texto: 'Olhem os faders.' })),
    ).toMatchObject([
      {
        type: 'chat.message',
        autorId: m.bia.id,
        texto: 'Olhem os faders.',
        para: null,
        narracao: false,
      },
    ]);

    expect(
      motivo(m.mesa.aplicar(m.bia, { type: 'chat.send', texto: 'Escurece.', narracao: true })),
    ).toBe('Só o mestre pode narrar.');
    expect(
      eventos(m.mesa.aplicar(m.ana, { type: 'chat.send', texto: 'O ar esfria.', narracao: true })),
    ).toMatchObject([{ type: 'chat.message', autorId: m.ana.id, narracao: true, para: null }]);

    expect(
      motivo(
        m.mesa.aplicar(m.ana, {
          type: 'chat.send',
          texto: 'Segredo',
          narracao: true,
          para: m.bia.id,
        }),
      ),
    ).toBe('A narração é para toda a mesa, não um sussurro.');
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'chat.send', texto: 'Oi', para: m.bia.id }))).toBe(
      'Escolha outra pessoa para sussurrar.',
    );
    expect(
      motivo(m.mesa.aplicar(m.bia, { type: 'chat.send', texto: 'Oi', para: m.estranho.id })),
    ).toBe('Essa pessoa não está neste caso.');

    expect(
      eventos(m.mesa.aplicar(m.ana, { type: 'chat.send', texto: 'Ouviu isso?', para: m.bia.id })),
    ).toMatchObject([{ type: 'chat.message', autorId: m.ana.id, para: m.bia.id, narracao: false }]);
  });

  it('board.ping: qualquer membro marca um ponto no mapa sem gravar no estado nem no registro', () => {
    const m = montar();
    const largura = m.mapa?.largura ?? 0;
    expect(
      eventos(m.mesa.aplicar(m.bia, { type: 'board.ping', x: largura + 200, y: 400 })),
    ).toMatchObject([{ type: 'board.pinged', autorId: m.bia.id, x: largura, y: 400 }]);
    expect(m.db.select().from(sessionLog).all()).toEqual([]);

    const semMapa = montar({ comMapa: false });
    expect(motivo(semMapa.mesa.aplicar(semMapa.ana, { type: 'board.ping', x: 50, y: 50 }))).toBe(
      'Ponha um mapa na mesa antes.',
    );
  });

  it('board.ping com puxarCamera (issue 244): só o mestre puxa a câmera de todos', () => {
    const m = montar();
    expect(
      eventos(m.mesa.aplicar(m.ana, { type: 'board.ping', x: 50, y: 60, puxarCamera: true })),
    ).toMatchObject([{ type: 'board.pinged', autorId: m.ana.id, x: 50, y: 60, puxarCamera: true }]);
    expect(
      motivo(m.mesa.aplicar(m.bia, { type: 'board.ping', x: 50, y: 60, puxarCamera: true })),
    ).toBe('Só o mestre puxa a câmera de todos.');
  });
});

describe('salas e pontos de interesse (#82, #83)', () => {
  it('mestre cria, edita e apaga salas e pontos de interesse; jogador é recusado', () => {
    const m = montar();
    const area = [
      { x: 10, y: 10 },
      { x: 200, y: 10 },
      { x: 200, y: 150 },
      { x: 10, y: 150 },
    ];
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'room.create', nome: 'Hall', area }))).toBe(
      'Só o mestre mexe nas salas e pontos de interesse.',
    );

    const criada = eventos(
      m.mesa.aplicar(m.ana, {
        type: 'room.create',
        nome: 'Recepção',
        area,
        notasMestre: 'Nota secreta',
      }),
    );
    expect(criada).toMatchObject([
      { type: 'room.updated', sala: { nome: 'Recepção', notasMestre: 'Nota secreta' } },
    ]);
    const salaId = m.mesa.estado.salas[0]?.id ?? '';

    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'poi.create',
        salaId,
        nome: 'Balcão',
        x: 60,
        y: 80,
        contextoMestre: 'Chave escondida',
      }),
    );
    expect(m.mesa.estado.pois).toMatchObject([
      { numero: 1, salaId, nome: 'Balcão', contextoMestre: 'Chave escondida' },
    ]);
    const poiId = m.mesa.estado.pois[0]?.id ?? '';

    eventos(m.mesa.aplicar(m.ana, { type: 'poi.update', poiId, nome: 'Mesa de som' }));
    expect(m.mesa.estado.pois[0]?.nome).toBe('Mesa de som');

    // Remover a sala desvincula os POIs dela sem apagá-los.
    eventos(m.mesa.aplicar(m.ana, { type: 'room.delete', salaId }));
    expect(m.mesa.estado.salas).toEqual([]);
    expect(m.mesa.estado.pois[0]?.salaId).toBeNull();

    eventos(m.mesa.aplicar(m.ana, { type: 'poi.delete', poiId }));
    expect(m.mesa.estado.pois).toEqual([]);
  });

  it('cada informação tem a sua perícia, e a perícia entra na lista do ponto (#193)', () => {
    const m = montar();
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'poi.create',
        nome: 'Arquivo',
        x: 10,
        y: 10,
        pericias: [{ periciaId: 'crime' }],
      }),
    );
    const poiId = m.mesa.estado.pois[0]?.id ?? '';

    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'poi.update',
        poiId,
        informacoes: [
          { id: 'inf_1', periciaId: 'percepcao', nivel: 6, texto: 'Pegadas' },
          { id: 'inf_2', periciaId: 'percepcao', nivel: 10, texto: 'Sangue seco' },
          { id: 'inf_3', periciaId: 'pesquisa', nivel: 6, texto: 'Ficha antiga' },
        ],
      }),
    );
    // Crime fica, mesmo sem informação: o ponto pode só gastar o tempo do grupo.
    expect(m.mesa.estado.pois[0]?.pericias).toEqual([
      { periciaId: 'crime' },
      { periciaId: 'percepcao' },
      { periciaId: 'pesquisa' },
    ]);

    // Informação sem perícia é recusada.
    const r = m.mesa.aplicar(m.ana, {
      type: 'poi.update',
      poiId,
      informacoes: [{ id: 'inf_4', nivel: 6, texto: 'Sem perícia' }],
    });
    expect(r.ok).toBe(false);
  });

  describe('ponto preso a um NPC', () => {
    function npcInvestigavel(m: ReturnType<typeof montar>, campos: Record<string, unknown> = {}) {
      const npc = criarToken(m, { nome: 'Zelador', x: 300, y: 200, ...campos });
      eventos(
        m.mesa.aplicar(m.ana, {
          type: 'poi.create',
          nome: 'Zelador',
          x: 0,
          y: 0,
          tokenId: npc.id,
          informacoes: [{ id: 'inf_z', periciaId: 'intuicao', nivel: 1, texto: 'Ele mente.' }],
        }),
      );
      const poi = m.mesa.estado.pois.find((p) => p.tokenId === npc.id);
      if (!poi) throw new Error('ponto não criado');
      return { npc, poi };
    }

    it('nasce na posição do token e anda com ele', () => {
      const m = montar();
      const { npc, poi } = npcInvestigavel(m);
      expect(poi).toMatchObject({ x: 300, y: 200, tokenId: npc.id });

      const movido = eventos(
        m.mesa.aplicar(m.ana, { type: 'token.move', tokenId: npc.id, x: 420, y: 380 }),
      );
      expect(m.mesa.estado.pois[0]).toMatchObject({ x: 420, y: 380 });
      expect(movido).toContainEqual(
        expect.objectContaining({ type: 'poi.changed', poiId: poi.id }),
      );
    });

    it('só prende a um token de NPC que está no mapa, e um ponto por token', () => {
      const m = montar();
      const davi = criarToken(m, { personagemId: m.davi });
      const criar = (tokenId: string) =>
        m.mesa.aplicar(m.ana, { type: 'poi.create', nome: 'X', x: 0, y: 0, tokenId });
      expect(motivo(criar('tok_nenhum'))).toBe('Esse token não está mais no mapa.');
      expect(motivo(criar(davi.id))).toBe('Só um NPC pode ser investigado como ponto.');
      const { npc } = npcInvestigavel(m);
      expect(motivo(criar(npc.id))).toBe('Este NPC já é um ponto de interesse.');
    });

    it('apagar o token apaga o ponto; esconder o token esconde o ponto do jogador', () => {
      const m = montar({ sorteio: () => 0.99 });
      const { npc, poi } = npcInvestigavel(m);
      const investigar = { type: 'poi.investigate', poiId: poi.id, modo: 'investigar' };

      eventos(m.mesa.aplicar(m.ana, { type: 'token.update', tokenId: npc.id, oculto: true }));
      expect(motivo(m.mesa.aplicar(m.bia, { ...investigar, periciaId: 'intuicao' }))).toBe(
        'Esse ponto de interesse não existe neste mapa.',
      );

      eventos(m.mesa.aplicar(m.ana, { type: 'token.update', tokenId: npc.id, oculto: false }));
      const apagado = eventos(m.mesa.aplicar(m.ana, { type: 'token.delete', tokenId: npc.id }));
      expect(m.mesa.estado.pois).toEqual([]);
      expect(apagado).toContainEqual({
        type: 'poi.changed',
        poiId: poi.id,
        poi: null,
        seq: expect.any(Number) as number,
      });
    });

    it('o NPC investigável do Escudo já entra no mapa com o ponto, numa cópia do quadro', () => {
      const m = montar();
      const investigacao = {
        descricao: 'Um senhor de macacão.',
        contextoMestre: 'Ele roubou a chave.',
        pericias: [{ periciaId: 'enganacao', oculta: true }],
        informacoes: [
          { id: 'inf_e', periciaId: 'enganacao', nivel: 6, texto: 'Ele mente.', descoberta: true },
        ],
      };
      const criado = eventos(
        m.mesa.aplicar(m.ana, {
          type: 'token.create',
          nome: 'Zelador',
          x: 300,
          y: 200,
          investigacao,
        }),
      );
      const token = m.mesa.estado.tokens[0];
      expect(m.mesa.estado.pois).toMatchObject([
        {
          nome: 'Zelador',
          tokenId: token?.id,
          x: 300,
          y: 200,
          descricao: 'Um senhor de macacão.',
          contextoMestre: 'Ele roubou a chave.',
          pericias: [{ periciaId: 'enganacao', oculta: true }],
          // A cópia começa sem nada descoberto.
          informacoes: [{ id: 'inf_e', texto: 'Ele mente.', descoberta: false }],
        },
      ]);
      expect(criado.map((e) => e.type)).toEqual(['token.changed', 'poi.changed']);

      // Token de personagem não é investigável.
      expect(
        motivo(
          m.mesa.aplicar(m.ana, {
            type: 'token.create',
            nome: 'Davi',
            x: 10,
            y: 10,
            personagemId: m.davi,
            investigacao,
          }),
        ),
      ).toBe('Só um NPC pode ser investigado como ponto.');
    });

    it('a ligação com o token volta ao reabrir a mesa', () => {
      const m = montar();
      const { npc } = npcInvestigavel(m);
      m.mesas.salvarTudo();
      const recarregada = new Mesas(m.db).obter(m.caso);
      expect(recarregada.estado.pois[0]?.tokenId).toBe(npc.id);
      expect(recarregada.estado.tokens.some((t) => t.id === npc.id)).toBe(true);
    });
  });

  it('o jogador não investiga um ponto de interesse sob o breu; o mestre pode', () => {
    const m = montar({ sorteio: () => 0.5 });
    eventos(m.mesa.aplicar(m.ana, { type: 'poi.create', nome: 'Porão', x: 100, y: 100 }));
    const poiId = m.mesa.estado.pois[0]?.id ?? '';
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'darkness.add',
        forma: { tipo: 'retangulo', x: 0, y: 0, largura: 300, altura: 300 },
      }),
    );

    expect(
      motivo(m.mesa.aplicar(m.bia, { type: 'poi.investigate', poiId, modo: 'investigar' })),
    ).toBe('Esse ponto de interesse não existe neste mapa.');
    expect(m.mesa.aplicar(m.ana, { type: 'poi.investigate', poiId, modo: 'liberar' }).ok).toBe(
      true,
    );
  });

  it('testes ocultos: o jogador não usa a perícia nem o desafio que o mestre escondeu', () => {
    const m = montar({ sorteio: () => 0.99 });
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'poi.create',
        nome: 'Altar',
        x: 100,
        y: 100,
        pericias: [{ periciaId: 'percepcao' }, { periciaId: 'ocultismo', oculta: true }],
        informacoes: [
          { id: 'inf_o', periciaId: 'ocultismo', nivel: 5, texto: 'Sigilo de Sangue.' },
        ],
        desafio: { tipo: 'destrancar', descricao: 'Gaveta do altar', dt: 5, oculto: true },
      }),
    );
    const poiId = m.mesa.estado.pois[0]?.id ?? '';
    // A marca sobrevive à arrumação das perícias.
    expect(m.mesa.estado.pois[0]?.pericias).toEqual([
      { periciaId: 'percepcao' },
      { periciaId: 'ocultismo', oculta: true },
    ]);

    expect(
      motivo(
        m.mesa.aplicar(m.bia, {
          type: 'poi.investigate',
          poiId,
          modo: 'investigar',
          periciaId: 'ocultismo',
        }),
      ),
    ).toBe('Escolha uma das perícias disponíveis neste ponto.');
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'poi.investigate', poiId, modo: 'desafio' }))).toBe(
      'Este ponto não tem um desafio.',
    );

    // O mestre ainda pede o teste oculto por um personagem.
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'poi.investigate',
        poiId,
        modo: 'investigar',
        periciaId: 'ocultismo',
        personagemId: m.davi,
      }),
    );
    expect(m.mesa.estado.pois[0]?.informacoes[0]?.descoberta).toBe(true);

    // Revelada, a perícia volta a valer para o jogador.
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'poi.update',
        poiId,
        pericias: [{ periciaId: 'percepcao' }, { periciaId: 'ocultismo' }],
      }),
    );
    expect(
      m.mesa.aplicar(m.bia, {
        type: 'poi.investigate',
        poiId,
        modo: 'investigar',
        periciaId: 'ocultismo',
      }).ok,
    ).toBe(true);
  });

  it('tranca oculta: o jogador não destranca nem arromba', () => {
    const m = montar({ sorteio: () => 0.5 });
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'poi.create',
        nome: 'Baú',
        x: 100,
        y: 100,
        desafio: {
          tipo: 'tranca',
          oculto: true,
          tranca: {
            dados: { quantidade: 2, faces: 4 },
            tentativasMaximas: 6,
            arrombar: { dt: 6, pa: 6 },
          },
        },
      }),
    );
    const poiId = m.mesa.estado.pois[0]?.id ?? '';
    const semTranca = 'Este ponto de interesse não tem uma tranca.';
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'poi.unlock', poiId, palpite: [1, 1] }))).toBe(
      semTranca,
    );
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'poi.force', poiId }))).toBe(semTranca);
    // O mestre mexe nela normalmente.
    expect(m.mesa.aplicar(m.ana, { type: 'poi.lock', poiId, acao: 'sortear' }).ok).toBe(true);
  });

  it('ponto escondido: o jogador não recebe nem age nele até o mestre revelar', () => {
    const m = montar({ sorteio: () => 0.5 });
    const bia = { id: m.bia.id, papel: 'jogador' as const, personagemId: m.davi };
    const criar = m.mesa.aplicar(m.ana, {
      type: 'poi.create',
      nome: 'Cofre escondido',
      x: 100,
      y: 100,
      oculto: true,
      desafio: {
        tipo: 'tranca',
        tranca: {
          dados: { quantidade: 2, faces: 4 },
          tentativasMaximas: 6,
          arrombar: { dt: 6, pa: 6 },
        },
      },
    });
    if (!criar.ok) throw new Error(criar.motivo);
    const poiId = m.mesa.estado.pois[0]?.id ?? '';
    expect(m.mesa.estado.pois[0]?.oculto).toBe(true);
    // Criado escondido: nem o evento chega ao jogador.
    expect(projetarEventos(bia, criar.eventos, criar.antes, criar.depois)).toEqual([]);
    expect(projetarEstado(bia, m.mesa.estado).pois).toEqual([]);

    const sumiu = 'Esse ponto de interesse não existe neste mapa.';
    expect(
      motivo(m.mesa.aplicar(m.bia, { type: 'poi.investigate', poiId, modo: 'investigar' })),
    ).toBe(sumiu);
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'poi.unlock', poiId, palpite: [1, 1] }))).toBe(
      sumiu,
    );
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'poi.force', poiId }))).toBe(sumiu);
    // O jogador não revela sozinho.
    expect(
      motivo(m.mesa.aplicar(m.bia, { type: 'poi.update', poiId, oculto: false })),
    ).toBeTruthy();

    // O mestre revela: o ponto chega inteiro, sem o campo `oculto`.
    const revelar = m.mesa.aplicar(m.ana, { type: 'poi.update', poiId, oculto: false });
    if (!revelar.ok) throw new Error(revelar.motivo);
    const chegou = projetarEventos(bia, revelar.eventos, revelar.antes, revelar.depois);
    expect(chegou).toEqual([
      expect.objectContaining({
        type: 'poi.changed',
        poiId,
        poi: expect.objectContaining({ nome: 'Cofre escondido' }) as unknown,
      }),
    ]);
    expect(JSON.stringify(chegou)).not.toContain('oculto');
    // Revelado, o jogador já age nele.
    eventos(m.mesa.aplicar(m.bia, { type: 'poi.force', poiId }));

    // Esconder de novo: some da vista do jogador.
    const esconder = m.mesa.aplicar(m.ana, { type: 'poi.update', poiId, oculto: true });
    if (!esconder.ok) throw new Error(esconder.motivo);
    expect(projetarEventos(bia, esconder.eventos, esconder.antes, esconder.depois)).toEqual([
      expect.objectContaining({ type: 'poi.changed', poiId, poi: null }),
    ]);
  });

  it('desafio já superado é recusado sem gastar ação, teste nem PV', () => {
    // Rolagem alta: o primeiro "destrancar" com DT 1 passa.
    const m = montar({ sorteio: () => 0.99 });
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'poi.create',
        nome: 'Gaveta',
        x: 160,
        y: 390,
        desafio: { tipo: 'destrancar', descricao: 'Trinco frouxo', dt: 1 },
      }),
    );
    const poiId = m.mesa.estado.pois[0]?.id ?? '';
    eventos(m.mesa.aplicar(m.bia, { type: 'poi.investigate', poiId, modo: 'desafio' }));
    expect(m.mesa.estado.pois[0]?.estadoDesafio).toMatchObject({ resolvido: true });

    expect(motivo(m.mesa.aplicar(m.bia, { type: 'poi.investigate', poiId, modo: 'desafio' }))).toBe(
      'Este desafio já foi superado.',
    );
  });

  it('investigar (grátis), examinar (sem rolar, −1 PD), interagir e desafio travado (#84, #85, #86)', () => {
    // Semente com rolagem baixa para testar falha/sucesso previsíveis.
    const m = montar({ sorteio: () => 0.1 });
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'poi.create',
        nome: 'Armário de fitas',
        x: 160,
        y: 390,
        pericias: [{ periciaId: 'percepcao' }],
        informacoes: [
          { id: 'inf_facil', periciaId: 'percepcao', nivel: 2, texto: 'Fita 33 no fundo.' },
          { id: 'inf_dificil', periciaId: 'percepcao', nivel: 20, texto: 'Código no verso.' },
        ],
        desafio: { tipo: 'destrancar', descricao: 'Cadeado de 3 dígitos', dt: 20 },
      }),
    );
    const poiId = m.mesa.estado.pois[0]?.id ?? '';

    const pdAntes = (
      m.db.select().from(characters).where(eq(characters.id, m.davi)).get()?.ficha as {
        pd: number;
      }
    ).pd;

    // 1. Investigar (grátis): rola e revela informação com nível <= total; mesmo sem alcançar inf_dificil, não perde PD.
    const inv = eventos(
      m.mesa.aplicar(m.bia, {
        type: 'poi.investigate',
        poiId,
        modo: 'investigar',
        periciaId: 'percepcao',
      }),
    );
    expect(inv.some((e) => e.type === 'test.resolved')).toBe(true);
    expect(inv.some((e) => e.type === 'poi.infoRevealed')).toBe(true);
    expect(m.mesa.estado.pois[0]?.informacoes[0]?.descoberta).toBe(true);
    expect(m.mesa.estado.pois[0]?.informacoes[1]?.descoberta).toBeFalsy();
    const pdAposInv = (
      m.db.select().from(characters).where(eq(characters.id, m.davi)).get()?.ficha as {
        pd: number;
      }
    ).pd;
    expect(pdAposInv).toBe(pdAntes);

    // 2. Bia Examina (sem rolar). O 1º examinar do ponto sai de graça (investigação generosa); o
    // seguinte gasta 1 PD mesmo quando nada abaixo da face do dado está pendente.
    const examinar = () =>
      eventos(
        m.mesa.aplicar(m.bia, {
          type: 'poi.investigate',
          poiId,
          modo: 'examinar',
          periciaId: 'percepcao',
        }),
      );
    const ex = examinar();
    expect(ex.some((e) => e.type === 'test.resolved')).toBe(false);
    expect(ex.some((e) => e.type === 'poi.changed')).toBe(true);
    expect(m.mesa.estado.poisExaminados).toEqual([poiId]);
    const pdGratis = (
      m.db.select().from(characters).where(eq(characters.id, m.davi)).get()?.ficha as {
        pd: number;
      }
    ).pd;
    expect(pdGratis).toBe(pdAntes);
    examinar();
    const pdDepois = (
      m.db.select().from(characters).where(eq(characters.id, m.davi)).get()?.ficha as {
        pd: number;
      }
    ).pd;
    expect(pdDepois).toBe(pdAntes - 1);

    // 3. Interagir envia descrição ao chat da mesa.
    const inter = eventos(
      m.mesa.aplicar(m.bia, {
        type: 'poi.investigate',
        poiId,
        modo: 'interagir',
        texto: 'Lanço luz por baixo da fresta',
      }),
    );
    expect(inter).toMatchObject([
      { type: 'chat.message', texto: '[Armário de fitas] Lanço luz por baixo da fresta' },
    ]);

    // 4. Esgotar tentativas no desafio (6 padrão na v1.2) trava o ponto até o mestre liberar.
    for (let i = 0; i < 6; i++) {
      eventos(m.mesa.aplicar(m.bia, { type: 'poi.investigate', poiId, modo: 'desafio' }));
    }
    expect(m.mesa.estado.pois[0]?.estadoDesafio).toMatchObject({ travado: true });

    expect(
      motivo(m.mesa.aplicar(m.bia, { type: 'poi.investigate', poiId, modo: 'investigar' })),
    ).toBe('Este ponto está travado. Aguarde o mestre liberar.');

    eventos(m.mesa.aplicar(m.ana, { type: 'poi.investigate', poiId, modo: 'liberar' }));
    expect(m.mesa.estado.pois[0]?.estadoDesafio).toMatchObject({ travado: false });
  });

  it('Investigar e Examinar filtram pela perícia escolhida, exigem d6+ e PD/Faro no Examinar e tratam esgotamento (#194)', () => {
    const atualizarFicha = (
      db: ReturnType<typeof montar>['db'],
      charId: string,
      patch: {
        ocupacao?: string;
        especializado?: boolean;
        atributos?: Record<string, unknown>;
        pericias?: Record<string, unknown>;
        pd?: number;
        pdMax?: number;
        usadasNaCena?: string[];
      },
    ) => {
      const atual = db.select().from(characters).where(eq(characters.id, charId)).get()
        ?.ficha as Record<string, unknown>;
      db.update(characters)
        .set({
          ficha: {
            ...atual,
            ...(patch.ocupacao !== undefined && { ocupacao: patch.ocupacao }),
            ...(patch.especializado !== undefined && { especializado: patch.especializado }),
            ...(patch.pd !== undefined && { pd: patch.pd }),
            ...(patch.pdMax !== undefined && { pdMax: patch.pdMax }),
            ...(patch.usadasNaCena !== undefined && { usadasNaCena: patch.usadasNaCena }),
            ...(patch.atributos && {
              atributos: { ...(atual.atributos as Record<string, unknown>), ...patch.atributos },
            }),
            ...(patch.pericias && {
              pericias: { ...(atual.pericias as Record<string, unknown>), ...patch.pericias },
            }),
          },
        })
        .where(eq(characters.id, charId))
        .run();
    };

    // 1. Examinar (1 PD, sem rolar) libera só a perícia escolhida com DT <= face do dado.
    const m = montar({ sorteio: () => 0.99 });
    atualizarFicha(m.db, m.davi, {
      atributos: { fisico: 'd6', mente: 'd8', emocao: 'd6' },
      pericias: { pesquisa: 'd6', percepcao: 'd8', ocultismo: 'd4' },
      pd: 5,
      pdMax: 12,
    });
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'poi.create',
        nome: 'Mesa do radialista',
        x: 160,
        y: 390,
        pericias: [
          { periciaId: 'pesquisa' },
          { periciaId: 'percepcao' },
          { periciaId: 'ocultismo' },
        ],
        informacoes: [
          { id: 'pesq_6', periciaId: 'pesquisa', nivel: 6, texto: 'Registro de 1998.' },
          { id: 'pesq_8', periciaId: 'pesquisa', nivel: 8, texto: 'Assinatura rasurada.' },
          { id: 'perc_6', periciaId: 'percepcao', nivel: 6, texto: 'Marca de cinza.' },
          { id: 'perc_8', periciaId: 'percepcao', nivel: 8, texto: 'Fio solto sob a mesa.' },
          { id: 'perc_10', periciaId: 'percepcao', nivel: 10, texto: 'Gravador escondido.' },
          { id: 'perc_12', periciaId: 'percepcao', nivel: 12, texto: 'Senha anotada no fundo.' },
        ],
      }),
    );
    const poiId = m.mesa.estado.pois[0]?.id ?? '';

    // Recusa perícia fora da lista do ponto (não cai para Percepção).
    expect(
      motivo(
        m.mesa.aplicar(m.bia, {
          type: 'poi.investigate',
          poiId,
          modo: 'investigar',
          periciaId: 'crime',
        }),
      ),
    ).toBe('Escolha uma das perícias disponíveis neste ponto.');

    // Examinar com Ocultismo d4 -> recusado (exige d6+), sem gastar PD.
    expect(
      motivo(
        m.mesa.aplicar(m.bia, {
          type: 'poi.investigate',
          poiId,
          modo: 'examinar',
          periciaId: 'ocultismo',
        }),
      ),
    ).toBe('Examinar exige a perícia em d6 ou mais.');

    // Examinar Pesquisa d6 -> libera apenas pesq_6; é o 1º examinar do ponto: grátis (fica 5).
    const exPesq = eventos(
      m.mesa.aplicar(m.bia, {
        type: 'poi.investigate',
        poiId,
        modo: 'examinar',
        periciaId: 'pesquisa',
      }),
    );
    expect(exPesq.some((e) => e.type === 'test.resolved')).toBe(false);
    expect(m.mesa.estado.pois[0]?.informacoes.filter((i) => i.descoberta).map((i) => i.id)).toEqual(
      ['pesq_6'],
    );
    expect(
      (
        m.db.select().from(characters).where(eq(characters.id, m.davi)).get()?.ficha as {
          pd: number;
        }
      ).pd,
    ).toBe(5);

    // Examinar Percepção d8 -> libera perc_6 e perc_8 (não pesq_8 nem perc_10) e gasta 1 PD (5 -> 4).
    eventos(
      m.mesa.aplicar(m.bia, {
        type: 'poi.investigate',
        poiId,
        modo: 'examinar',
        periciaId: 'percepcao',
      }),
    );
    expect(m.mesa.estado.pois[0]?.informacoes.filter((i) => i.descoberta).map((i) => i.id)).toEqual(
      ['pesq_6', 'perc_6', 'perc_8'],
    );
    expect(
      (
        m.db.select().from(characters).where(eq(characters.id, m.davi)).get()?.ficha as {
          pd: number;
        }
      ).pd,
    ).toBe(4);

    // 2. Investigar (grátis, rolando) com total alto (mente d8=8 + percepcao d8=8 = 16) libera perc_10 e perc_12, nunca pesq_8, sem gastar PD.
    const invPerc = eventos(
      m.mesa.aplicar(m.bia, {
        type: 'poi.investigate',
        poiId,
        modo: 'investigar',
        periciaId: 'percepcao',
      }),
    );
    expect(invPerc.some((e) => e.type === 'poi.infoRevealed')).toBe(true);
    expect(m.mesa.estado.pois[0]?.informacoes.filter((i) => i.descoberta).map((i) => i.id)).toEqual(
      ['pesq_6', 'perc_6', 'perc_8', 'perc_10', 'perc_12'],
    );
    expect(
      (
        m.db.select().from(characters).where(eq(characters.id, m.davi)).get()?.ficha as {
          pd: number;
        }
      ).pd,
    ).toBe(4);

    // 3. Investigar Percepção já esgotada (mesmo com rolagem máxima / crítico): falha, sem perder PD, aviso e sem esperar DT.
    const invEsgotada = eventos(
      m.mesa.aplicar(m.bia, {
        type: 'poi.investigate',
        poiId,
        modo: 'investigar',
        periciaId: 'percepcao',
      }),
    );
    const regEsgotada = invEsgotada.find((e) => e.type === 'test.resolved')?.registro;
    expect(regEsgotada?.resultado.veredito).toBe('falha');
    expect(regEsgotada?.efeitos.some((e) => /nada mais a descobrir/i.test(e))).toBe(true);
    expect(
      (
        m.db.select().from(characters).where(eq(characters.id, m.davi)).get()?.ficha as {
          pd: number;
        }
      ).pd,
    ).toBe(4);

    // 4. Com 0 PD: Técnico não pode Examinar; Investigador usa Faro 1×/cena (2×/cena especializado) sem gastar PD.
    atualizarFicha(m.db, m.davi, { pd: 0 });
    expect(
      motivo(
        m.mesa.aplicar(m.bia, {
          type: 'poi.investigate',
          poiId,
          modo: 'examinar',
          periciaId: 'percepcao',
        }),
      ),
    ).toBe('Examinar custa 1 PD, e o personagem está sem PD.');

    atualizarFicha(m.db, m.davi, { ocupacao: 'Investigador', usadasNaCena: [] });
    expect(
      m.mesa.aplicar(m.bia, {
        type: 'poi.investigate',
        poiId,
        modo: 'examinar',
        periciaId: 'percepcao',
      }).ok,
    ).toBe(true);
    expect(
      m.db.select().from(characters).where(eq(characters.id, m.davi)).get()?.ficha as {
        usadasNaCena: string[];
        pd: number;
      },
    ).toMatchObject({ usadasNaCena: ['faro'], pd: 0 });
    // Segundo Examinar com 0 PD falha até especializar (Fonte segura: 2×/cena).
    expect(
      motivo(
        m.mesa.aplicar(m.bia, {
          type: 'poi.investigate',
          poiId,
          modo: 'examinar',
          periciaId: 'percepcao',
        }),
      ),
    ).toBe('Examinar custa 1 PD, e o personagem está sem PD.');
    atualizarFicha(m.db, m.davi, { especializado: true });
    expect(
      m.mesa.aplicar(m.bia, {
        type: 'poi.investigate',
        poiId,
        modo: 'examinar',
        periciaId: 'percepcao',
      }).ok,
    ).toBe(true);

    // 5. No combate, Investigar gasta a ação importante da rodada (segunda ação no mesmo turno é recusada).
    atualizarFicha(m.db, m.davi, { pd: 3 });
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'combat.start',
        participantes: [
          {
            id: 'p1',
            tipo: 'jogador',
            nome: 'Davi',
            tokenId: null,
            donoId: m.bia.id,
            personagemId: m.davi,
            iniciativa: 12,
            oculto: false,
            incapacitado: false,
            condicoes: [],
          },
        ],
      }),
    );
    expect(
      m.mesa.aplicar(m.bia, {
        type: 'poi.investigate',
        poiId,
        modo: 'investigar',
        periciaId: 'pesquisa',
      }).ok,
    ).toBe(true);
    expect(
      m.mesa.aplicar(m.bia, {
        type: 'poi.investigate',
        poiId,
        modo: 'examinar',
        periciaId: 'pesquisa',
      }).ok,
    ).toBe(false);
  });

  it('no crítico em Investigar, a informação extra sai apenas da mesma perícia (#194)', () => {
    // Dois 6 em d6+d6 -> total 12, sucesso crítico.
    const m = montar({ sorteio: () => 0.99 });
    const atual = m.db.select().from(characters).where(eq(characters.id, m.davi)).get()
      ?.ficha as Record<string, unknown>;
    m.db
      .update(characters)
      .set({
        ficha: {
          ...atual,
          atributos: { fisico: 'd6', mente: 'd6', emocao: 'd6' },
          pericias: {
            ...(atual.pericias as Record<string, unknown>),
            pesquisa: 'd6',
            percepcao: 'd6',
          },
        },
      })
      .where(eq(characters.id, m.davi))
      .run();
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'poi.create',
        nome: 'Cofre',
        x: 160,
        y: 390,
        pericias: [{ periciaId: 'pesquisa' }, { periciaId: 'percepcao' }],
        informacoes: [
          { id: 'perc_4', periciaId: 'percepcao', nivel: 4, texto: 'Digital na maçaneta.' },
          { id: 'pesq_12', periciaId: 'pesquisa', nivel: 12, texto: 'Número de série.' },
          { id: 'pesq_15', periciaId: 'pesquisa', nivel: 15, texto: 'Fabricante secreto.' },
        ],
      }),
    );
    const poiId = m.mesa.estado.pois[0]?.id ?? '';

    eventos(
      m.mesa.aplicar(m.bia, {
        type: 'poi.investigate',
        poiId,
        modo: 'investigar',
        periciaId: 'pesquisa',
      }),
    );
    const descobertas = m.mesa.estado.pois[0]?.informacoes
      .filter((i) => i.descoberta)
      .map((i) => i.id);
    // Total 12 revela pesq_12 e o crítico revela a próxima de pesquisa (pesq_15), nunca perc_4.
    expect(descobertas).toEqual(['pesq_12', 'pesq_15']);
  });

  it('tranca sorteia senha ao criar e ao trocar dados; poi.lock sortear, abrirChave e reiniciar (#195)', () => {
    let passo = 0;
    const valores = [0.0, 0.5, 0.9, 0.2, 0.7, 0.1, 0.4, 0.8];
    const m = montar({ sorteio: () => valores[passo++ % valores.length] ?? 0.5 });

    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'poi.create',
        nome: 'Cofre da diretoria',
        x: 160,
        y: 390,
        desafio: {
          tipo: 'tranca',
          tranca: {
            dados: { quantidade: 2, faces: 6 },
            tentativasMaximas: 6,
            arrombar: { dt: 7, pa: 10 },
          },
        },
      }),
    );

    const poi = m.mesa.estado.pois[0];
    const poiId = poi?.id ?? '';
    expect(poi?.estadoDesafio?.tipo).toBe('tranca');
    if (poi?.estadoDesafio?.tipo !== 'tranca') throw new Error('Esperava tranca');
    const senhaInicial = [...poi.estadoDesafio.senha];
    expect(senhaInicial).toHaveLength(2);

    // Jogador não pode mexer na tranca via poi.lock nem usar modo=desafio.
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'poi.lock', poiId, acao: 'sortear' }))).toBe(
      'Só o mestre pode mexer na tranca.',
    );
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'poi.investigate', poiId, modo: 'desafio' }))).toBe(
      'Use Destrancar ou Arrombar para abrir esta tranca.',
    );

    // Sortear de novo troca a senha.
    eventos(m.mesa.aplicar(m.ana, { type: 'poi.lock', poiId, acao: 'sortear' }));
    const depoisSortear = m.mesa.estado.pois[0]?.estadoDesafio;
    expect(depoisSortear?.tipo).toBe('tranca');
    if (depoisSortear?.tipo === 'tranca') {
      expect(depoisSortear.senha).not.toEqual(senhaInicial);
    }

    // Trocar a configuração de dados da tranca (ex.: 3d8) sorteia nova senha no tamanho novo.
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'poi.update',
        poiId,
        desafio: {
          tipo: 'tranca',
          tranca: {
            dados: { quantidade: 3, faces: 8 },
            tentativasMaximas: 10,
            arrombar: { dt: 10, pa: 25 },
          },
        },
      }),
    );
    const depoisTrocarDados = m.mesa.estado.pois[0]?.estadoDesafio;
    if (depoisTrocarDados?.tipo === 'tranca') {
      expect(depoisTrocarDados.senha).toHaveLength(3);
    }

    // Abrir com a chave marca aberta e registra poi.lockChanged na sessão.
    const evsChave = eventos(
      m.mesa.aplicar(m.ana, { type: 'poi.lock', poiId, acao: 'abrirChave' }),
    );
    expect(evsChave).toContainEqual(
      expect.objectContaining({
        type: 'poi.lockChanged',
        poiId,
        poiNome: 'Cofre da diretoria',
        estado: 'aberta',
        motivo: 'chave',
      }),
    );
    const depoisAbrir = m.mesa.estado.pois[0]?.estadoDesafio;
    if (depoisAbrir?.tipo === 'tranca') {
      expect(depoisAbrir.aberta).toBe(true);
    }

    // Reiniciar desemperra, zera tentativas/progresso, fecha e sorteia senha nova.
    if (m.mesa.estado.pois[0]?.estadoDesafio?.tipo === 'tranca') {
      m.mesa.estado.pois[0].estadoDesafio.emperrada = true;
      m.mesa.estado.pois[0].estadoDesafio.tentativasUsadas = 5;
      m.mesa.estado.pois[0].estadoDesafio.progressoArrombar = 8;
    }
    eventos(m.mesa.aplicar(m.ana, { type: 'poi.lock', poiId, acao: 'reiniciar' }));
    const reiniciada = m.mesa.estado.pois[0]?.estadoDesafio;
    expect(reiniciada).toMatchObject({
      tipo: 'tranca',
      aberta: false,
      emperrada: false,
      tentativasUsadas: 0,
      progressoArrombar: 0,
      historico: [],
    });

    // Outros desafios (ex.: hack) continuam com travado e Liberar ponto.
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'poi.update',
        poiId,
        desafio: { tipo: 'hack', descricao: 'Terminal', dt: 30 },
      }),
    );
    expect(m.mesa.estado.pois[0]?.estadoDesafio).toBeNull();
    for (let i = 0; i < 6; i++) {
      eventos(m.mesa.aplicar(m.bia, { type: 'poi.investigate', poiId, modo: 'desafio' }));
    }
    expect(m.mesa.estado.pois[0]?.estadoDesafio).toMatchObject({
      tipo: 'hack',
      travado: true,
    });
    eventos(m.mesa.aplicar(m.ana, { type: 'poi.investigate', poiId, modo: 'liberar' }));
    expect(m.mesa.estado.pois[0]?.estadoDesafio).toMatchObject({
      tipo: 'hack',
      travado: false,
    });
  });
});

describe('pistas: criar, enviar, pegar no mapa e apresentar (#87, #88, #89)', () => {
  it('mestre cria, edita, envia, recolhe e remove pistas; jogador não mexe (#87)', () => {
    const m = montar();
    expect(
      motivo(
        m.mesa.aplicar(m.bia, {
          type: 'clue.create',
          titulo: 'Bilhete',
          texto: '3h33',
          x: 100,
          y: 100,
        }),
      ),
    ).toBe('Só o mestre mexe nas pistas.');

    const [criada] = eventos(
      m.mesa.aplicar(m.ana, {
        type: 'clue.create',
        titulo: 'Fita 33',
        texto: 'Gravada de madrugada.',
        notaMestre: 'Encontrada atrás do rádio.',
        x: 120,
        y: 140,
      }),
    );
    expect(criada).toMatchObject({
      type: 'clue.changed',
      pista: {
        titulo: 'Fita 33',
        notaMestre: 'Encontrada atrás do rádio.',
        visivel: false,
        descoberta: false,
      },
    });
    const pistaId = m.mesa.estado.pistas[0]?.id ?? '';
    expect(pistaId).toMatch(/^pst_/);

    // Enviar e recolher de um personagem do caso.
    const [recebida] = eventos(
      m.mesa.aplicar(m.ana, { type: 'clue.send', pistaId, personagemId: m.davi }),
    );
    expect(recebida).toMatchObject({
      type: 'clue.received',
      item: { pistaId, personagemId: m.davi, apresentada: false, titulo: 'Fita 33' },
    });
    // Enviar de novo para quem já tem não duplica.
    expect(
      eventos(m.mesa.aplicar(m.ana, { type: 'clue.send', pistaId, personagemId: m.davi })),
    ).toEqual([]);

    // Editar título/texto atualiza quem já está com a pista.
    const editada = eventos(
      m.mesa.aplicar(m.ana, {
        type: 'clue.update',
        pistaId,
        titulo: 'Fita 33 (lado B)',
        visivel: true,
      }),
    );
    expect(editada).toMatchObject([
      { type: 'clue.changed', pistaId, pista: { titulo: 'Fita 33 (lado B)', visivel: true } },
      { type: 'clue.received', item: { pistaId, titulo: 'Fita 33 (lado B)' } },
    ]);

    // Recolher tira do inventário.
    expect(
      eventos(m.mesa.aplicar(m.ana, { type: 'clue.revoke', pistaId, personagemId: m.davi })),
    ).toMatchObject([{ type: 'clue.revoked', pistaId, personagemId: m.davi }]);
    expect(m.mesa.estado.comAlguem).toEqual([]);

    // Excluir remove do mapa e revoga de quem tivesse.
    eventos(m.mesa.aplicar(m.ana, { type: 'clue.send', pistaId, personagemId: m.davi }));
    const removida = eventos(m.mesa.aplicar(m.ana, { type: 'clue.delete', pistaId }));
    expect(removida).toMatchObject([
      { type: 'clue.changed', pistaId, pista: null },
      { type: 'clue.revoked', pistaId, personagemId: m.davi },
    ]);
    expect(m.mesa.estado.pistas).toEqual([]);
    expect(m.mesa.estado.comAlguem).toEqual([]);
  });

  it('clue.take exige pista visível fora do breu e token a até 1 célula; ao pegar, some do mapa (#88)', () => {
    const m = montar();
    criarToken(m, { personagemId: m.davi, x: 300, y: 300 });
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'clue.create',
        titulo: 'Chave enferrujada',
        texto: 'Abre o armário do porão.',
        x: 100,
        y: 100,
        visivel: false,
      }),
    );
    const pistaId = m.mesa.estado.pistas[0]?.id ?? '';

    // Oculta: não dá para pegar.
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'clue.take', pistaId }))).toBe(
      'Essa pista não está visível neste mapa.',
    );

    // Visível, mas longe (300,300 vs 100,100 com célula 50): recusa explicando o alcance.
    eventos(m.mesa.aplicar(m.ana, { type: 'clue.update', pistaId, visivel: true }));
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'clue.take', pistaId }))).toBe(
      'Seu token está longe demais: chegue a até 1 célula da pista para guardá-la.',
    );

    // Move para 1 célula de distância (150, 100) e guarda.
    const tokenId = m.mesa.estado.tokens[0]?.id ?? '';
    eventos(m.mesa.aplicar(m.bia, { type: 'token.move', tokenId, x: 150, y: 100 }));
    const pegou = eventos(m.mesa.aplicar(m.bia, { type: 'clue.take', pistaId }));
    expect(pegou).toMatchObject([
      { type: 'clue.changed', pistaId, pista: { visivel: false, descoberta: true } },
      {
        type: 'clue.received',
        item: { pistaId, personagemId: m.davi, titulo: 'Chave enferrujada', apresentada: false },
      },
    ]);
    expect(m.mesa.estado.pistas[0]?.visivel).toBe(false);
    expect(m.mesa.estado.comAlguem).toHaveLength(1);
  });

  it('clue.present grava no registro, torna visível ao grupo e mantém com quem apresentou; persiste no banco (#89)', () => {
    const m = montar();
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'clue.create',
        titulo: 'Recibo do hotel',
        texto: 'Quarto 204, pago em dinheiro.',
        imagem: 'pista:carta',
        notaMestre: 'Assinatura falsa.',
        x: 80,
        y: 80,
      }),
    );
    const pistaId = m.mesa.estado.pistas[0]?.id ?? '';
    eventos(m.mesa.aplicar(m.ana, { type: 'clue.send', pistaId, personagemId: m.davi }));

    // Outro jogador que não tem a pista não pode apresentá-la.
    expect(motivo(m.mesa.aplicar(m.caio, { type: 'clue.present', pistaId }))).toBe(
      'Você não tem esta pista para apresentar ao grupo.',
    );

    const [apresentada] = eventos(m.mesa.aplicar(m.bia, { type: 'clue.present', pistaId }));
    expect(apresentada).toMatchObject({
      type: 'clue.presented',
      item: {
        pistaId,
        personagemId: m.davi,
        apresentada: true,
        titulo: 'Recibo do hotel',
        texto: 'Quarto 204, pago em dinheiro.',
        imagem: 'pista:carta',
      },
    });
    // Quem apresentou continua com ela.
    expect(m.mesa.estado.comAlguem).toMatchObject([
      { pistaId, personagemId: m.davi, apresentada: true },
    ]);
    // Foi gravada em session_log.
    const registrados = m.db
      .select()
      .from(sessionLog)
      .where(eq(sessionLog.campaignId, m.caso))
      .all();
    expect(registrados.map((r) => r.tipo)).toContain('clue.presented');

    // Não apresenta duas vezes.
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'clue.present', pistaId }))).toBe(
      'Esta pista já foi apresentada ao grupo.',
    );

    // Persiste em clues e clue_holders após salvar e recarregar do banco.
    m.mesas.salvarTudo();
    const recarregada = new Mesas(m.db).obter(m.caso);
    expect(recarregada.estado.pistas).toEqual(m.mesa.estado.pistas);
    expect(recarregada.estado.comAlguem).toEqual(m.mesa.estado.comAlguem);
  });

  it('clue.take com manterVisivel mantém a pista visível no mapa após examinada', () => {
    const m = montar();
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'token.create',
        nome: 'Davi',
        personagemId: m.davi,
        x: 120,
        y: 100,
      }),
    );
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'clue.create',
        titulo: 'Quadro na parede',
        texto: 'Um retrato rasgado.',
        x: 100,
        y: 100,
        visivel: true,
        manterVisivel: true,
      }),
    );
    const pistaId = m.mesa.estado.pistas[0]?.id ?? '';
    eventos(m.mesa.aplicar(m.bia, { type: 'clue.take', pistaId }));
    expect(m.mesa.estado.pistas[0]).toMatchObject({ visivel: true, descoberta: true });
  });
  it('pista do caso: criada sem mapa, vale em qualquer cena, vai ao mapa e volta; persiste', () => {
    const m = montar({ comMapa: false });
    // Sem x e y e sem mapa na mesa: fica no caso.
    const [criada] = eventos(
      m.mesa.aplicar(m.ana, {
        type: 'clue.create',
        titulo: 'Carta anônima',
        texto: 'Não confie no delegado.',
        imagem: 'pista:carta',
        notaMestre: 'Escrita pela irmã.',
      }),
    );
    expect(criada).toMatchObject({
      type: 'clue.caseChanged',
      pista: { titulo: 'Carta anônima', notaMestre: 'Escrita pela irmã.', imagem: 'pista:carta' },
    });
    expect(m.mesa.estado.pistas).toEqual([]);
    const pistaId = m.mesa.estado.pistasDoCaso?.[0]?.id ?? '';
    expect(pistaId).toMatch(/^pst_/);

    // Só x, sem y, é recusado no contrato.
    expect(
      motivo(m.mesa.aplicar(m.ana, { type: 'clue.create', titulo: 'A', texto: 'B', x: 10 })),
    ).toContain('Diga onde fica a pista no mapa');

    // Enviar e editar: quem tem recebe o conteúdo novo.
    eventos(m.mesa.aplicar(m.ana, { type: 'clue.send', pistaId, personagemId: m.davi }));
    expect(
      eventos(m.mesa.aplicar(m.ana, { type: 'clue.update', pistaId, texto: 'Fuja da cidade.' })),
    ).toMatchObject([
      { type: 'clue.caseChanged', pistaId, pista: { texto: 'Fuja da cidade.' } },
      { type: 'clue.received', item: { pistaId, texto: 'Fuja da cidade.' } },
    ]);
    // Só a nota do mestre: ninguém é avisado.
    expect(
      eventos(m.mesa.aplicar(m.ana, { type: 'clue.update', pistaId, notaMestre: 'Mentira.' })),
    ).toMatchObject([{ type: 'clue.caseChanged', pistaId, pista: { notaMestre: 'Mentira.' } }]);

    // O jogador não vê o banco do caso, só a pista que tem.
    const doJogador = m.mesas.obter(m.caso);
    expect(
      projetarEstado({ id: m.bia.id, papel: 'jogador', personagemId: m.davi }, doJogador.estado)
        .pistasDoCaso,
    ).toBeUndefined();
    expect(
      projetarEventos(
        { id: m.bia.id, papel: 'jogador', personagemId: m.davi },
        [{ seq: 1, type: 'clue.caseChanged', pistaId, pista: null }],
        doJogador.estado,
        doJogador.estado,
      ),
    ).toEqual([]);

    // Sem mapa, não dá para pôr no mapa.
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'clue.update', pistaId, x: 50, y: 50 }))).toMatch(
      /mapa/,
    );

    // Persiste no banco sem mapa nenhum.
    m.mesas.salvarTudo();
    const recarregada = new Mesas(m.db).obter(m.caso);
    expect(recarregada.estado.pistasDoCaso).toEqual(m.mesa.estado.pistasDoCaso);
    expect(recarregada.estado.comAlguem).toEqual(m.mesa.estado.comAlguem);
  });

  it('pista do caso: pôr no mapa aberto, guardar de volta e excluir (com o mesmo id)', () => {
    const m = montar();
    eventos(m.mesa.aplicar(m.ana, { type: 'clue.create', titulo: 'Foto', texto: 'Três pessoas.' }));
    const pistaId = m.mesa.estado.pistasDoCaso?.[0]?.id ?? '';
    eventos(m.mesa.aplicar(m.ana, { type: 'clue.send', pistaId, personagemId: m.davi }));

    // Pôr no mapa: sai do caso e entra no mapa, a posição fica dentro dele.
    expect(
      eventos(
        m.mesa.aplicar(m.ana, { type: 'clue.update', pistaId, x: 1900, y: 30, visivel: true }),
      ),
    ).toMatchObject([
      { type: 'clue.caseChanged', pistaId, pista: null },
      { type: 'clue.changed', pistaId, pista: { x: 1900, y: 30, visivel: true, tamanho: 1 } },
    ]);
    expect(m.mesa.estado.pistasDoCaso).toEqual([]);
    expect(m.mesa.estado.pistas.map((p) => p.id)).toEqual([pistaId]);

    // Quem tinha continua com ela, inclusive depois de salvar e recarregar.
    m.mesas.salvarTudo();
    let recarregada = new Mesas(m.db).obter(m.caso);
    expect(recarregada.estado.pistas).toEqual(m.mesa.estado.pistas);
    expect(recarregada.estado.pistasDoCaso).toEqual([]);
    expect(recarregada.estado.comAlguem).toEqual(m.mesa.estado.comAlguem);

    // Guardar no caso: sai do mapa e volta ao banco.
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'clue.store', pistaId }))).toBe(
      'Só o mestre mexe nas pistas.',
    );
    expect(eventos(m.mesa.aplicar(m.ana, { type: 'clue.store', pistaId }))).toMatchObject([
      { type: 'clue.changed', pistaId, pista: null },
      { type: 'clue.caseChanged', pistaId, pista: { titulo: 'Foto', texto: 'Três pessoas.' } },
    ]);
    expect(m.mesa.estado.pistas).toEqual([]);
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'clue.store', pistaId }))).toBe(
      'Essa pista não está neste mapa.',
    );
    m.mesas.salvarTudo();
    recarregada = new Mesas(m.db).obter(m.caso);
    expect(recarregada.estado.pistas).toEqual([]);
    expect(recarregada.estado.pistasDoCaso).toEqual(m.mesa.estado.pistasDoCaso);
    expect(recarregada.estado.comAlguem).toEqual(m.mesa.estado.comAlguem);

    // O jogador apresenta a pista do caso que tem.
    expect(eventos(m.mesa.aplicar(m.bia, { type: 'clue.present', pistaId }))).toMatchObject([
      { type: 'clue.presented', item: { pistaId, titulo: 'Foto', apresentada: true } },
    ]);

    // Excluir do caso revoga de quem tinha; pista que não existe é recusada.
    expect(eventos(m.mesa.aplicar(m.ana, { type: 'clue.delete', pistaId }))).toMatchObject([
      { type: 'clue.caseChanged', pistaId, pista: null },
      { type: 'clue.revoked', pistaId, personagemId: m.davi },
    ]);
    expect(m.mesa.estado.pistasDoCaso).toEqual([]);
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'clue.delete', pistaId }))).toBe(
      'Essa pista não existe neste mapa nem no caso.',
    );
    m.mesas.salvarTudo();
    recarregada = new Mesas(m.db).obter(m.caso);
    expect(recarregada.estado.pistasDoCaso).toEqual([]);
    expect(recarregada.estado.comAlguem).toEqual([]);
  });
});

describe('trilha sonora (RF-70 a RF-74)', () => {
  it('o mestre toca um ambiente pronto, muda o volume e para; o jogador não mexe', () => {
    const m = montar();
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'audio.play', faixaId: 'amb:chuva' }))).toBe(
      'Só o mestre mexe na trilha.',
    );

    const tocou = eventos(m.mesa.aplicar(m.ana, { type: 'audio.play', faixaId: 'amb:chuva' }));
    expect(tocou).toMatchObject([
      {
        type: 'audio.changed',
        trilha: { faixaId: 'amb:chuva', nome: 'Chuva na janela', arquivo: null, volume: 0.6 },
      },
    ]);
    expect(eventos(m.mesa.aplicar(m.ana, { type: 'audio.volume', volume: 0.3 }))).toMatchObject([
      { type: 'audio.volumeChanged', volume: 0.3 },
    ]);
    expect(m.mesa.estado.trilha?.volume).toBe(0.3);
    expect(eventos(m.mesa.aplicar(m.ana, { type: 'audio.stop' }))).toMatchObject([
      { type: 'audio.changed', trilha: null },
    ]);
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'audio.volume', volume: 0.5 }))).toBe(
      'Nenhuma trilha tocando agora.',
    );
  });

  it('toca uma música do caso; faixa que não é do caso é recusada; só a troca vai para o registro', () => {
    const m = montar();
    const { id: faixaId } = m.db
      .insert(tracks)
      .values({ campaignId: m.caso, nome: 'Sirene', arquivo: `${'c'.repeat(64)}.mp3` })
      .returning({ id: tracks.id })
      .get();

    expect(
      eventos(m.mesa.aplicar(m.ana, { type: 'audio.play', faixaId, volume: 0.8 })),
    ).toMatchObject([
      {
        type: 'audio.changed',
        trilha: { faixaId, nome: 'Sirene', arquivo: `${'c'.repeat(64)}.mp3`, volume: 0.8 },
      },
    ]);
    expect(motivo(m.mesa.aplicar(m.ana, { type: 'audio.play', faixaId: 'trk_de_outro' }))).toBe(
      'Essa faixa não existe mais.',
    );
    eventos(m.mesa.aplicar(m.ana, { type: 'audio.volume', volume: 0.2 }));
    const tipos = m.db
      .select({ tipo: sessionLog.tipo })
      .from(sessionLog)
      .all()
      .map((l) => l.tipo);
    expect(tipos).toEqual(['audio.changed']);
  });
});

describe('Destrancar: adivinhar a senha (#196)', () => {
  const CADEADO = {
    tipo: 'tranca',
    tranca: {
      dados: { quantidade: 2, faces: 4 },
      tentativasMaximas: 6,
      arrombar: { dt: 6, pa: 6 },
    },
  } as const;

  /** Cria o cadeado e fixa a senha em 3-1. */
  function comCadeado(m: ReturnType<typeof montar>) {
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'poi.create',
        nome: 'Gaveta',
        x: 100,
        y: 100,
        desafio: CADEADO,
      }),
    );
    const poi = m.mesa.estado.pois[0];
    if (poi?.estadoDesafio?.tipo !== 'tranca') throw new Error('Esperava tranca');
    poi.estadoDesafio.senha = [3, 1];
    return poi.id;
  }

  function mudarFicha(
    m: ReturnType<typeof montar>,
    personagemId: string,
    mudar: Partial<FichaOp2>,
  ) {
    const atual = fichaDoDavi();
    m.db
      .update(characters)
      .set({ ficha: { ...atual, ...mudar } })
      .where(eq(characters.id, personagemId))
      .run();
  }

  const gazuas = { id: 'gazuas', nome: 'Gazuas', descricao: '', espacos: 0 };
  const tranca = (m: ReturnType<typeof montar>) => {
    const e = m.mesa.estado.pois[0]?.estadoDesafio;
    if (e?.tipo !== 'tranca') throw new Error('Esperava tranca');
    return e;
  };

  it('responde baixo/alto/exato, abre com a senha e registra só o "abriu"', () => {
    const m = montar();
    const poiId = comCadeado(m);
    mudarFicha(m, m.davi, { itens: [gazuas] });

    eventos(m.mesa.aplicar(m.bia, { type: 'poi.unlock', poiId, palpite: [2, 4] }));
    expect(tranca(m).historico).toEqual([
      { palpite: [2, 4], dicas: ['baixo', 'alto'], personagemId: m.davi },
    ]);
    const abriu = eventos(m.mesa.aplicar(m.bia, { type: 'poi.unlock', poiId, palpite: [3, 1] }));
    expect(abriu).toContainEqual(
      expect.objectContaining({
        type: 'poi.lockChanged',
        estado: 'aberta',
        motivo: 'destrancar',
      }),
    );
    expect(tranca(m)).toMatchObject({ aberta: true, tentativasUsadas: 2 });
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'poi.unlock', poiId, palpite: [3, 1] }))).toBe(
      'Esta tranca já está aberta.',
    );
    const registro = m.db.select().from(sessionLog).all();
    expect(registro.map((r) => r.tipo)).toEqual(['poi.lockChanged']);
  });

  it('a senha nunca vai para o jogador', () => {
    const m = montar();
    const poiId = comCadeado(m);
    const r = m.mesa.aplicar(m.bia, { type: 'poi.unlock', poiId, palpite: [2, 4] });
    if (!r.ok) throw new Error(r.motivo);
    const paraBia = projetarEventos(
      { id: m.bia.id, papel: 'jogador', personagemId: m.davi },
      r.eventos,
      r.antes,
      r.depois,
    );
    const poiChanged = paraBia.find((e) => e.type === 'poi.changed');
    expect(poiChanged).toBeDefined();
    expect(JSON.stringify(paraBia)).not.toContain('senha');
  });

  it('recusa Crime d4, palpite fora do dado e quem não tem personagem', () => {
    const m = montar();
    const poiId = comCadeado(m);
    mudarFicha(m, m.davi, {
      pericias: { ...fichaDoDavi().pericias, crime: 'd4' },
    });
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'poi.unlock', poiId, palpite: [3, 1] }))).toBe(
      'Destrancar exige Crime d6 ou mais.',
    );
    mudarFicha(m, m.davi, {});
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'poi.unlock', poiId, palpite: [5, 1] }))).toBe(
      'Cada número vai de 1 a 4.',
    );
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'poi.unlock', poiId, palpite: [1] }))).toBe(
      'Coloque 2 números, um por dado.',
    );
    expect(motivo(m.mesa.aplicar(m.caio, { type: 'poi.unlock', poiId, palpite: [3, 1] }))).toBe(
      'Escolha um personagem neste caso para investigar.',
    );
  });

  it('o limite é da tranca: dois jogadores somam, e a 7ª tentativa emperra', () => {
    const m = montar();
    const poiId = comCadeado(m);
    const { id: rita } = m.db
      .insert(characters)
      .values({
        ownerId: m.caio.id,
        campaignId: m.caso,
        systemId: ID_OP2,
        ficha: { ...fichaDoDavi(), nome: 'Rita' },
      })
      .returning({ id: characters.id })
      .get();
    m.db
      .update(memberships)
      .set({ characterId: rita })
      .where(eq(memberships.userId, m.caio.id))
      .run();

    for (let i = 0; i < 3; i++) {
      eventos(m.mesa.aplicar(m.bia, { type: 'poi.unlock', poiId, palpite: [1, 1] }));
      eventos(m.mesa.aplicar(m.caio, { type: 'poi.unlock', poiId, palpite: [2, 2] }));
    }
    expect(tranca(m).tentativasUsadas).toBe(6);
    expect(tranca(m).historico.map((h) => h.personagemId)).toEqual([
      m.davi,
      rita,
      m.davi,
      rita,
      m.davi,
      rita,
    ]);
    const emperrou = eventos(m.mesa.aplicar(m.bia, { type: 'poi.unlock', poiId, palpite: [3, 1] }));
    expect(emperrou).toContainEqual(
      expect.objectContaining({
        type: 'poi.lockChanged',
        estado: 'emperrada',
        motivo: 'tentativas',
      }),
    );
    expect(tranca(m)).toMatchObject({ emperrada: true, aberta: false });
    expect(motivo(m.mesa.aplicar(m.caio, { type: 'poi.unlock', poiId, palpite: [3, 1] }))).toBe(
      'A tranca emperrou: agora só arrombando ou com a chave.',
    );
  });

  it('no combate: a 1ª tentativa gasta a ação importante; Crime d6 com gazuas faz 2 por rodada', () => {
    const m = montar();
    const poiId = comCadeado(m);
    mudarFicha(m, m.davi, {
      ocupacao: 'Policial',
      pericias: { ...fichaDoDavi().pericias, crime: 'd6' },
      itens: [gazuas],
    });
    const token = criarToken(m, { personagemId: m.davi });
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'combat.start',
        participantes: [
          {
            id: 'p_davi',
            tipo: 'jogador',
            nome: 'Davi',
            tokenId: token.id,
            donoId: m.bia.id,
            personagemId: m.davi,
            iniciativa: 15,
            oculto: false,
            incapacitado: false,
            condicoes: [],
          },
        ],
      }),
    );
    const tentar = { type: 'poi.unlock', poiId, palpite: [1, 1] };
    expect(eventos(m.mesa.aplicar(m.bia, tentar)).map((e) => e.type)).toEqual([
      'combat.updated',
      'poi.changed',
    ]);
    expect(m.mesa.estado.combate?.turno).toMatchObject({ acaoImportante: true, destrancar: 1 });
    eventos(m.mesa.aplicar(m.bia, tentar));
    expect(motivo(m.mesa.aplicar(m.bia, tentar))).toBe(
      'No combate, você faz até 2 tentativas de destrancar por rodada. Tente de novo no próximo turno.',
    );
    // Já gastou a ação importante: não ataca (nem investiga) no mesmo turno.
    expect(
      motivo(
        m.mesa.aplicar(m.bia, { type: 'test.resolve', personagemId: m.davi, periciaId: 'luta' }),
      ),
    ).toBe('Você já usou a ação importante deste turno. Mova-se ou encerre o turno.');

    // Turno novo: mais 2.
    eventos(m.mesa.aplicar(m.ana, { type: 'combat.nextTurn' }));
    eventos(m.mesa.aplicar(m.bia, tentar));
    eventos(m.mesa.aplicar(m.bia, tentar));
    expect(tranca(m).tentativasUsadas).toBe(4);

    // Com a ação importante já gasta em outra coisa, não destranca.
    eventos(m.mesa.aplicar(m.ana, { type: 'combat.nextTurn' }));
    eventos(
      m.mesa.aplicar(m.bia, { type: 'test.resolve', personagemId: m.davi, periciaId: 'luta' }),
    );
    expect(motivo(m.mesa.aplicar(m.bia, tentar))).toBe(
      'Você já usou a ação importante deste turno. Mova-se ou encerre o turno.',
    );

    // Fora do combate, sem limite por rodada (só o da tranca).
    eventos(m.mesa.aplicar(m.ana, { type: 'combat.end' }));
    eventos(m.mesa.aplicar(m.bia, tentar));
    eventos(m.mesa.aplicar(m.bia, tentar));
    expect(tranca(m).tentativasUsadas).toBe(6);
  });

  it('sem gazuas, Crime d6 faz 1 por rodada no combate', () => {
    const m = montar();
    const poiId = comCadeado(m);
    mudarFicha(m, m.davi, {
      ocupacao: 'Policial',
      pericias: { ...fichaDoDavi().pericias, crime: 'd6' },
      itens: [],
    });
    const token = criarToken(m, { personagemId: m.davi });
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'combat.start',
        participantes: [
          {
            id: 'p_davi',
            tipo: 'jogador',
            nome: 'Davi',
            tokenId: token.id,
            donoId: m.bia.id,
            personagemId: m.davi,
            iniciativa: 15,
            oculto: false,
            incapacitado: false,
            condicoes: [],
          },
        ],
      }),
    );
    const tentar = { type: 'poi.unlock', poiId, palpite: [1, 1] };
    eventos(m.mesa.aplicar(m.bia, tentar));
    expect(motivo(m.mesa.aplicar(m.bia, tentar))).toContain('até 1 tentativa de destrancar');
  });
});

describe('Arrombar com Luta (#197)', () => {
  const GAVETA = {
    tipo: 'tranca',
    tranca: {
      dados: { quantidade: 2, faces: 4 },
      tentativasMaximas: 6,
      arrombar: { dt: 6, pa: 6 },
    },
  } as const;

  /** Sorteio 0,3: Físico d8 e Luta d8 dão 3 e 3 (total 6, RA 3); o d4 dá 2. */
  const montarComGaveta = () => {
    const m = montar({ sorteio: () => 0.3 });
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'poi.create',
        nome: 'Gaveta',
        x: 100,
        y: 100,
        desafio: GAVETA,
      }),
    );
    return { m, poiId: m.mesa.estado.pois[0]?.id ?? '' };
  };

  function mudarFicha(
    m: ReturnType<typeof montar>,
    personagemId: string,
    mudar: Partial<FichaOp2>,
  ) {
    m.db
      .update(characters)
      .set({ ficha: { ...fichaDoDavi(), ...mudar } })
      .where(eq(characters.id, personagemId))
      .run();
  }

  const fichaSalva = (m: ReturnType<typeof montar>) =>
    m.db.select().from(characters).where(eq(characters.id, m.davi)).get()?.ficha as FichaOp2;
  const tranca = (m: ReturnType<typeof montar>) => {
    const e = m.mesa.estado.pois[0]?.estadoDesafio;
    if (e?.tipo !== 'tranca') throw new Error('Esperava tranca');
    return e;
  };

  it('gaveta: duas tentativas com RA 3 abrem; cada uma custa 1 PV, sai com Atletismo e entra no registro', () => {
    const { m, poiId } = montarComGaveta();
    // Crime d4 não impede: arrombar não exige Crime.
    mudarFicha(m, m.davi, { pericias: { ...fichaDoDavi().pericias, crime: 'd4' } });
    const arrombar = { type: 'poi.force', poiId };

    const primeira = eventos(m.mesa.aplicar(m.bia, arrombar));
    const teste = primeira.find((e) => e.type === 'test.resolved');
    expect(teste).toMatchObject({
      registro: { periciaId: 'atletismo', resultado: { total: 6, ra: 3, veredito: 'sucesso' } },
    });
    expect(tranca(m)).toMatchObject({ progressoArrombar: 3, aberta: false, tentativasUsadas: 0 });
    expect(fichaSalva(m).pv).toBe(16);

    const segunda = eventos(m.mesa.aplicar(m.bia, arrombar));
    expect(segunda).toContainEqual(
      expect.objectContaining({ type: 'poi.lockChanged', estado: 'aberta', motivo: 'arrombar' }),
    );
    expect(tranca(m)).toMatchObject({ progressoArrombar: 6, aberta: true });
    expect(fichaSalva(m).pv).toBe(15);
    const tipos = m.db
      .select()
      .from(sessionLog)
      .all()
      .map((r) => r.tipo);
    expect(tipos).toContain('poi.lockChanged');

    expect(motivo(m.mesa.aplicar(m.bia, arrombar))).toBe('Esta tranca já está aberta.');
  });

  it('a perícia pedida não conta: o comando nem a recebe, e o teste é de Atletismo', () => {
    const { m, poiId } = montarComGaveta();
    const r = m.mesa.aplicar(m.bia, { type: 'poi.force', poiId, periciaId: 'crime' });
    expect(r.ok).toBe(false);
  });

  it('o cadeado emperrado pelo Destrancar ainda pode ser arrombado', () => {
    const { m, poiId } = montarComGaveta();
    tranca(m).emperrada = true;
    tranca(m).progressoArrombar = 3;
    const evs = eventos(m.mesa.aplicar(m.bia, { type: 'poi.force', poiId }));
    expect(evs).toContainEqual(
      expect.objectContaining({ type: 'poi.lockChanged', estado: 'aberta' }),
    );
    expect(tranca(m)).toMatchObject({ emperrada: true, aberta: true });
  });

  it('com 0 PV recusa; o Trabalhador braçal com Força bruta arromba sem pagar e com +d4', () => {
    const { m, poiId } = montarComGaveta();
    mudarFicha(m, m.davi, { pv: 0 });
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'poi.force', poiId }))).toBe(
      'Sem PV para o esforço.',
    );
    expect(m.db.select().from(sessionLog).all()).toHaveLength(0);

    mudarFicha(m, m.davi, { pv: 0, ocupacao: 'Trabalhador braçal' });
    const evs = eventos(m.mesa.aplicar(m.bia, { type: 'poi.force', poiId }));
    const teste = evs.find((e) => e.type === 'test.resolved');
    expect(teste).toMatchObject({ registro: { periciaId: 'atletismo', resultado: { total: 8 } } });
    expect(fichaSalva(m).pv).toBe(0);
    expect(tranca(m).progressoArrombar).toBe(3);
  });

  it('falhar não soma, mas o PV vai', () => {
    // 0,2: Físico 2 e Atletismo 2, total 4 contra DT 6.
    const m = montar({ sorteio: () => 0.2 });
    eventos(
      m.mesa.aplicar(m.ana, { type: 'poi.create', nome: 'Gaveta', x: 1, y: 1, desafio: GAVETA }),
    );
    const poiId = m.mesa.estado.pois[0]?.id ?? '';
    eventos(m.mesa.aplicar(m.bia, { type: 'poi.force', poiId }));
    expect(tranca(m).progressoArrombar).toBe(0);
    expect(fichaSalva(m).pv).toBe(16);
  });

  it('recusa ponto sem tranca', () => {
    const m = montar();
    eventos(m.mesa.aplicar(m.ana, { type: 'poi.create', nome: 'Mesa', x: 1, y: 1 }));
    const poiId = m.mesa.estado.pois[0]?.id ?? '';
    expect(motivo(m.mesa.aplicar(m.bia, { type: 'poi.force', poiId }))).toBe(
      'Este ponto de interesse não tem uma tranca.',
    );
  });

  it('no combate, gasta a ação importante', () => {
    const { m, poiId } = montarComGaveta();
    const token = criarToken(m, { personagemId: m.davi });
    eventos(
      m.mesa.aplicar(m.ana, {
        type: 'combat.start',
        participantes: [
          {
            id: 'p_davi',
            tipo: 'jogador',
            nome: 'Davi',
            tokenId: token.id,
            donoId: m.bia.id,
            personagemId: m.davi,
            iniciativa: 15,
            oculto: false,
            incapacitado: false,
            condicoes: [],
          },
        ],
      }),
    );
    const arrombar = { type: 'poi.force', poiId };
    eventos(m.mesa.aplicar(m.bia, arrombar));
    expect(m.mesa.estado.combate?.turno).toMatchObject({ acaoImportante: true });
    expect(motivo(m.mesa.aplicar(m.bia, arrombar))).toBe(
      'Você já usou a ação importante deste turno. Mova-se ou encerre o turno.',
    );
  });
});
