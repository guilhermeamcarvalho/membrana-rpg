// Interações universais de itens na mesa (issue 242): Task 1 (item.share) e Task 2 (item.transfer).
import { afterEach, describe, expect, it } from 'vitest';
import {
  alternarLigado,
  espacosDeItens,
  fichaDoDavi,
  ID_OP2,
  ITENS_PRONTOS,
  migrarFicha,
  projetarEventos,
  projetarRegistro,
  type FichaOp2,
  type ItemDaFicha,
  type ParticipanteDoCombate,
} from '@membrana/shared';
import { eq } from 'drizzle-orm';
import { characters, maps, memberships, sessionLog } from '../db/schema.ts';
import { bancoDeTeste, casoDeTeste } from '../teste/apoio.ts';
import { gravarEstado, lerEstadoSalvo } from './dados.ts';
import type { ResultadoDoComando } from './Mesa.ts';
import { Mesas } from './mesas.ts';

const bancos: { close: () => void }[] = [];
afterEach(() => {
  for (const banco of bancos.splice(0)) banco.close();
});

function pronto(nome: string, id: string, extra: Partial<ItemDaFicha> = {}): ItemDaFicha {
  const item = ITENS_PRONTOS.find((i) => i.nome === nome);
  if (!item) throw new Error(`sem ${nome}`);
  return { id, ...item, ...extra };
}

function montar() {
  const { db, sqlite } = bancoDeTeste();
  const pessoas = casoDeTeste({ db });
  const mesas = new Mesas(db);
  bancos.push({
    close: () => {
      mesas.salvarTudo();
      sqlite.close();
    },
  });

  const ficha = (id: string) =>
    migrarFicha(db.select().from(characters).where(eq(characters.id, id)).get()?.ficha);
  const mudar = (id: string, mudanca: Partial<FichaOp2>) => {
    db.update(characters)
      .set({ ficha: { ...ficha(id), ...mudanca } })
      .where(eq(characters.id, id))
      .run();
  };

  const chave: ItemDaFicha = {
    id: 'chave_porao',
    nome: 'Chave enferrujada',
    categoria: 'Pista',
    descricao: 'Abre o cadeado do porão antigo.',
    espacos: 0,
  };
  mudar(pessoas.davi, { itens: [chave, pronto('Lanterna', 'lanterna')] });

  const { id: eva } = db
    .insert(characters)
    .values({
      ownerId: pessoas.caio.id,
      campaignId: pessoas.caso,
      systemId: ID_OP2,
      ficha: {
        ...fichaDoDavi(),
        nome: 'Eva',
        itens: [{ id: 'diario', nome: 'Diário', descricao: 'Páginas arrancadas.', espacos: 1 }],
      },
    })
    .returning({ id: characters.id })
    .get();
  db.update(memberships)
    .set({ characterId: eva })
    .where(eq(memberships.userId, pessoas.caio.id))
    .run();

  const mesa = mesas.obter(pessoas.caso);
  return { db, mesa, ficha, mudar, eva, ...pessoas };
}

function ok(r: ResultadoDoComando) {
  if (!r.ok) throw new Error(`recusado: ${r.motivo}`);
  return r;
}

function motivo(r: ResultadoDoComando): string {
  if (r.ok) throw new Error('era para recusar');
  return r.motivo;
}

describe('item.share (issue 242)', () => {
  it('jogador compartilha item narrativo, grava no log e projeta para outros jogadores', () => {
    const { db, mesa, ana, bia, caio, davi, eva } = montar();
    const res = ok(mesa.aplicar(bia, { type: 'item.share', itemId: 'chave_porao' }));
    const ev = res.eventos.find((e) => e.type === 'item.shared');
    if (ev?.type !== 'item.shared') throw new Error('faltou item.shared');
    expect(ev).toMatchObject({
      type: 'item.shared',
      autorId: bia.id,
      personagemId: davi,
      personagemNome: 'Davi Rocha',
      item: {
        id: 'chave_porao',
        nome: 'Chave enferrujada',
        categoria: 'Pista',
        descricao: 'Abre o cadeado do porão antigo.',
        espacos: 0,
      },
    });

    const linhas = db.select().from(sessionLog).all();
    expect(linhas.some((l) => l.tipo === 'item.shared')).toBe(true);

    const paraCaio = { id: caio.id, papel: 'jogador' as const, personagemId: eva };
    expect(projetarEventos(paraCaio, [ev], res.antes, res.depois)).toEqual([ev]);
    expect(projetarRegistro(paraCaio, [ev])).toEqual([ev]);

    const paraAna = { id: ana.id, papel: 'mestre' as const, personagemId: null };
    expect(projetarRegistro(paraAna, [ev])).toEqual([ev]);
  });

  it('mestre compartilha item de qualquer personagem', () => {
    const { mesa, ana, eva } = montar();
    const res = ok(mesa.aplicar(ana, { type: 'item.share', personagemId: eva, itemId: 'diario' }));
    const ev = res.eventos.find((e) => e.type === 'item.shared');
    expect(ev).toMatchObject({
      type: 'item.shared',
      autorId: ana.id,
      personagemId: eva,
      personagemNome: 'Eva',
      item: { id: 'diario', nome: 'Diário' },
    });
  });

  it('recusa compartilhar item de outro jogador ou inexistente', () => {
    const { mesa, bia, eva } = montar();
    expect(
      motivo(mesa.aplicar(bia, { type: 'item.share', personagemId: eva, itemId: 'diario' })),
    ).toBe('Só quem joga com este personagem pode agir por ele.');
    expect(motivo(mesa.aplicar(bia, { type: 'item.share', itemId: 'inexistente' }))).toBe(
      'Esse item não está na ficha.',
    );
  });
});

describe('item.transfer (issue 242)', () => {
  it('move item atomicamente, preserva cargas/descrição, chega nas mãos de quem recebe e sincroniza luz', () => {
    const { db, mesa, bia, caio, davi, eva, ficha, mudar, caso, ana } = montar();
    const lanternaAcesa = alternarLigado(pronto('Lanterna', 'lanterna', { equipado: true }), 0);
    const lenteLigada = pronto('Lente da verdade (Amaldiçoado · Conhecimento)', 'lente', {
      equipado: true,
      ligado: true,
    });
    const sprayUsado = pronto('Spray de pimenta', 'spray', {
      cargas: { atual: 1, maxima: 3, recarga: 'consumivel' },
    });
    mudar(davi, { itens: [lanternaAcesa, lenteLigada, sprayUsado] });

    const { id: mapaId } = db
      .insert(maps)
      .values({
        campaignId: caso,
        nome: 'Sala',
        imagem: 'a'.repeat(64) + '.webp',
        largura: 800,
        altura: 600,
        grade: { celula: 80, deslocamentoX: 0, deslocamentoY: 0 },
      })
      .returning({ id: maps.id })
      .get();
    ok(mesa.aplicar(ana, { type: 'map.activate', mapaId }));
    ok(
      mesa.aplicar(ana, {
        type: 'token.create',
        nome: 'Davi',
        x: 100,
        y: 100,
        personagemId: davi,
      }),
    );
    ok(
      mesa.aplicar(ana, {
        type: 'token.create',
        nome: 'Eva',
        x: 160,
        y: 100,
        personagemId: eva,
      }),
    );
    expect(mesa.estado.tokens.find((t) => t.personagemId === davi)?.luzQuadrados).toBe(6);

    const res = ok(
      mesa.aplicar(bia, {
        type: 'item.transfer',
        itemId: 'lanterna',
        destinoPersonagemId: eva,
      }),
    );
    expect(ficha(davi).itens.some((i) => i.id === 'lanterna')).toBe(false);
    const recebida = ficha(eva).itens.find((i) => i.id === 'lanterna');
    expect(recebida).toBeDefined();
    // Quem recebe segura o item (Cap. 3): a Eva tem as mãos livres.
    expect(recebida?.equipado).toBe(true);
    expect(recebida?.acoes?.[0]).toMatchObject({ tipo: 'alternar', ligado: true });

    // Luz sai do Davi e acompanha a Eva (lanterna segue acesa, agora na mão dela).
    expect(res.depois.tokens.find((t) => t.personagemId === davi)?.luzQuadrados).toBeUndefined();
    expect(res.depois.tokens.find((t) => t.personagemId === eva)?.luzQuadrados).toBe(6);

    const ev = res.eventos.find((e) => e.type === 'item.transferred');
    expect(ev).toMatchObject({
      type: 'item.transferred',
      autorId: bia.id,
      origemPersonagemId: davi,
      destinoPersonagemId: eva,
      itemId: 'lanterna',
      itemNome: 'Lanterna',
    });
    expect(res.eventos.filter((e) => e.type === 'character.changed')).toHaveLength(2);
    expect(
      db
        .select()
        .from(sessionLog)
        .all()
        .some((l) => l.tipo === 'item.transferred'),
    ).toBe(true);

    const paraCaio = { id: caio.id, papel: 'jogador' as const, personagemId: eva };
    if (ev) {
      expect(projetarEventos(paraCaio, [ev], res.antes, res.depois)).toEqual([ev]);
      expect(projetarRegistro(paraCaio, [ev])).toEqual([ev]);
    }

    // Item amaldiçoado perde ligado ao ser transferido e consumível preserva cargas.
    ok(mesa.aplicar(bia, { type: 'item.transfer', itemId: 'lente', destinoPersonagemId: eva }));
    expect(ficha(eva).itens.find((i) => i.id === 'lente')?.ligado).toBeUndefined();
    ok(mesa.aplicar(bia, { type: 'item.transfer', itemId: 'spray', destinoPersonagemId: eva }));
    expect(ficha(eva).itens.find((i) => i.id === 'spray')?.cargas?.atual).toBe(1);
    // A lente ocupou a segunda mão; o spray (que se usa da mochila) não vai para a mão.
    expect(ficha(eva).itens.find((i) => i.id === 'lente')?.equipado).toBe(true);
    expect(ficha(eva).itens.find((i) => i.id === 'spray')?.equipado).toBeUndefined();
  });

  it('com as mãos cheias, o item passado vai para a mochila de quem recebe', () => {
    const { mesa, bia, davi, eva, ficha, mudar } = montar();
    mudar(eva, { itens: [pronto('Fuzil de assalto', 'fuzil', { equipado: true })] });
    mudar(davi, { itens: [pronto('Pistola / Revólver', 'pistola', { equipado: true })] });
    ok(mesa.aplicar(bia, { type: 'item.transfer', itemId: 'pistola', destinoPersonagemId: eva }));
    expect(ficha(eva).itens.find((i) => i.id === 'pistola')?.equipado).toBeUndefined();
  });

  it('permite transferência que deixa destinatário sobrecarregado e emite aviso', () => {
    const { mesa, bia, davi, eva, ficha, mudar } = montar();
    const limiteEva = espacosDeItens(ficha(eva).atributos);
    mudar(eva, {
      itens: [{ id: 'caixa', nome: 'Caixa pesada', descricao: '', espacos: limiteEva }],
    });
    mudar(davi, {
      itens: [{ id: 'maleta', nome: 'Maleta', descricao: '', espacos: 2 }],
    });

    const res = ok(
      mesa.aplicar(bia, { type: 'item.transfer', itemId: 'maleta', destinoPersonagemId: eva }),
    );
    const ev = res.eventos.find((e) => e.type === 'item.transferred');
    if (ev?.type !== 'item.transferred') throw new Error('faltou item.transferred');
    expect(ev.sobrecargaDestino).toBeTruthy();
    expect(ev.espacosDestino).toEqual({ ocupados: limiteEva + 2, maximo: limiteEva });
    expect(ficha(eva).itens.some((i) => i.id === 'maleta')).toBe(true);
    expect(ficha(davi).itens.some((i) => i.id === 'maleta')).toBe(false);
  });

  it('gera novo id quando destinatário já tem item com o mesmo id', () => {
    const { mesa, bia, davi, eva, ficha, mudar } = montar();
    mudar(davi, { itens: [{ id: 'chave', nome: 'Chave A', descricao: '', espacos: 0 }] });
    mudar(eva, { itens: [{ id: 'chave', nome: 'Chave B', descricao: '', espacos: 0 }] });

    const res = ok(
      mesa.aplicar(bia, { type: 'item.transfer', itemId: 'chave', destinoPersonagemId: eva }),
    );
    const itensEva = ficha(eva).itens;
    expect(itensEva).toHaveLength(2);
    expect(new Set(itensEva.map((i) => i.id)).size).toBe(2);
    expect(itensEva.map((i) => i.nome).sort()).toEqual(['Chave A', 'Chave B']);
    const ev = res.eventos.find((e) => e.type === 'item.transferred');
    if (ev?.type !== 'item.transferred') throw new Error('faltou item.transferred');
    expect(ev.itemId).not.toBe('chave');
  });

  it('em combate valida proximidade para jogadores e permite override do mestre', () => {
    const { db, mesa, ana, bia, davi, eva, caso, caio } = montar();
    const { id: mapaId } = db
      .insert(maps)
      .values({
        campaignId: caso,
        nome: 'Arena',
        imagem: 'b'.repeat(64) + '.webp',
        largura: 1000,
        altura: 800,
        grade: { celula: 80, deslocamentoX: 0, deslocamentoY: 0 },
      })
      .returning({ id: maps.id })
      .get();
    ok(mesa.aplicar(ana, { type: 'map.activate', mapaId }));
    const tDavi = ok(
      mesa.aplicar(ana, { type: 'token.create', nome: 'Davi', x: 80, y: 80, personagemId: davi }),
    ).depois.tokens.at(-1)?.id;
    const tEva = ok(
      mesa.aplicar(ana, { type: 'token.create', nome: 'Eva', x: 640, y: 80, personagemId: eva }),
    ).depois.tokens.at(-1)?.id;
    if (!tDavi || !tEva) throw new Error('faltaram tokens');

    const participantes: ParticipanteDoCombate[] = [
      {
        id: 'p_davi',
        tipo: 'jogador',
        nome: 'Davi',
        tokenId: tDavi,
        donoId: bia.id,
        personagemId: davi,
        iniciativa: 12,
        oculto: false,
        incapacitado: false,
        condicoes: [],
      },
      {
        id: 'p_eva',
        tipo: 'jogador',
        nome: 'Eva',
        tokenId: tEva,
        donoId: caio.id,
        personagemId: eva,
        iniciativa: 10,
        oculto: false,
        incapacitado: false,
        condicoes: [],
      },
    ];
    ok(mesa.aplicar(ana, { type: 'combat.start', participantes }));

    // Longe: jogador recusado.
    expect(
      motivo(
        mesa.aplicar(bia, {
          type: 'item.transfer',
          itemId: 'chave_porao',
          destinoPersonagemId: eva,
        }),
      ),
    ).toBe('Em combate, aproxime-se do aliado para passar o item (ou peça ao mestre).');

    // Mestre pode transferir mesmo à distância.
    ok(
      mesa.aplicar(ana, {
        type: 'item.transfer',
        personagemId: davi,
        itemId: 'chave_porao',
        destinoPersonagemId: eva,
      }),
    );

    // Adjacente: jogador consegue transferir.
    ok(mesa.aplicar(ana, { type: 'token.move', tokenId: tEva, x: 160, y: 80 }));
    ok(
      mesa.aplicar(bia, {
        type: 'item.transfer',
        itemId: 'lanterna',
        destinoPersonagemId: eva,
      }),
    );
  });

  it('recusa transferir de outro personagem, para si mesmo ou para fora do caso', () => {
    const { mesa, bia, davi, eva } = montar();
    expect(
      motivo(
        mesa.aplicar(bia, {
          type: 'item.transfer',
          personagemId: eva,
          itemId: 'diario',
          destinoPersonagemId: davi,
        }),
      ),
    ).toBe('Só quem joga com este personagem pode agir por ele.');
    expect(
      motivo(
        mesa.aplicar(bia, {
          type: 'item.transfer',
          itemId: 'chave_porao',
          destinoPersonagemId: davi,
        }),
      ),
    ).toBe('Escolha outro personagem para passar o item.');
    expect(
      motivo(
        mesa.aplicar(bia, {
          type: 'item.transfer',
          itemId: 'chave_porao',
          destinoPersonagemId: 'chr_fora',
        }),
      ),
    ).toBe('Esse personagem não está neste caso.');
  });
});

describe('item.drop e item.pickup (issue 242)', () => {
  it('ciclo completo: largar → recarregar → trocar de cena → voltar → pegar por aliado', () => {
    const { db, mesa, ana, bia, caio, davi, eva, ficha, mudar, caso } = montar();
    const lanternaAcesa = alternarLigado(pronto('Lanterna', 'lanterna', { equipado: true }), 0);
    mudar(davi, { itens: [lanternaAcesa] });

    const { id: mapaA } = db
      .insert(maps)
      .values({
        campaignId: caso,
        nome: 'Sala A',
        imagem: 'a'.repeat(64) + '.webp',
        largura: 800,
        altura: 600,
        grade: { celula: 80, deslocamentoX: 0, deslocamentoY: 0 },
      })
      .returning({ id: maps.id })
      .get();
    const { id: mapaB } = db
      .insert(maps)
      .values({
        campaignId: caso,
        nome: 'Sala B',
        imagem: 'b'.repeat(64) + '.webp',
        largura: 800,
        altura: 600,
        grade: { celula: 80, deslocamentoX: 0, deslocamentoY: 0 },
      })
      .returning({ id: maps.id })
      .get();

    ok(mesa.aplicar(ana, { type: 'map.activate', mapaId: mapaA }));
    ok(
      mesa.aplicar(ana, { type: 'token.create', nome: 'Davi', x: 100, y: 120, personagemId: davi }),
    );
    expect(mesa.estado.tokens.find((t) => t.personagemId === davi)?.luzQuadrados).toBe(6);

    const drop = ok(mesa.aplicar(bia, { type: 'item.drop', itemId: 'lanterna' }));
    expect(ficha(davi).itens.some((i) => i.id === 'lanterna')).toBe(false);
    expect(drop.depois.tokens.find((t) => t.personagemId === davi)?.luzQuadrados).toBeUndefined();
    const noChao = drop.depois.itensNoChao?.[0];
    if (!noChao) throw new Error('item não apareceu no chão');
    expect(noChao.item.nome).toBe('Lanterna');
    expect(noChao.largadoPorNome).toBe('Davi Rocha');
    expect(
      db
        .select()
        .from(sessionLog)
        .all()
        .some((l) => l.tipo === 'item.dropped'),
    ).toBe(true);

    // Salva e relê do banco: o item continua no chão do mapa A.
    gravarEstado(db, caso, mesa.estado, mesa.seq);
    expect(lerEstadoSalvo(db, caso)?.estado.itensNoChao).toHaveLength(1);

    // Troca para mapa B: chão vazio.
    const foiB = ok(mesa.aplicar(ana, { type: 'map.activate', mapaId: mapaB }));
    expect(foiB.depois.itensNoChao).toEqual([]);

    // Volta para mapa A: item continua lá com os mesmos dados.
    const voltouA = ok(mesa.aplicar(ana, { type: 'map.activate', mapaId: mapaA }));
    expect(voltouA.depois.itensNoChao).toHaveLength(1);
    expect(voltouA.depois.itensNoChao?.[0]?.id).toBe(noChao.id);

    // Outro jogador recolhe o item (preserva a ação ligada e, com a mão livre, segura a lanterna).
    const pickup = ok(mesa.aplicar(caio, { type: 'item.pickup', itemChaoId: noChao.id }));
    expect(pickup.depois.itensNoChao).toEqual([]);
    const pega = ficha(eva).itens.find((i) => i.id === 'lanterna');
    expect(pega?.acoes?.[0]).toMatchObject({ tipo: 'alternar', ligado: true });
    expect(pega?.equipado).toBe(true);
    expect(
      db
        .select()
        .from(sessionLog)
        .all()
        .some((l) => l.tipo === 'item.pickedUp'),
    ).toBe(true);

    // Tentar pegar de novo falha.
    expect(motivo(mesa.aplicar(caio, { type: 'item.pickup', itemChaoId: noChao.id }))).toBe(
      'Esse item não está mais no chão.',
    );
  });

  it('respeita o Breu: esconde item e bloqueia pickup até o mestre revelar', () => {
    const { db, mesa, ana, bia, caio, davi, eva, caso } = montar();
    const { id: mapaId } = db
      .insert(maps)
      .values({
        campaignId: caso,
        nome: 'Porão',
        imagem: 'c'.repeat(64) + '.webp',
        largura: 800,
        altura: 600,
        grade: { celula: 80, deslocamentoX: 0, deslocamentoY: 0 },
      })
      .returning({ id: maps.id })
      .get();
    ok(mesa.aplicar(ana, { type: 'map.activate', mapaId }));
    const drop = ok(
      mesa.aplicar(bia, { type: 'item.drop', itemId: 'chave_porao', x: 200, y: 200 }),
    );
    const itemChao = drop.depois.itensNoChao?.[0];
    if (!itemChao) throw new Error('faltou item no chão');

    const cobrir = ok(
      mesa.aplicar(ana, {
        type: 'darkness.add',
        forma: { tipo: 'retangulo', x: 100, y: 100, largura: 200, altura: 200 },
      }),
    );
    const paraCaio = { id: caio.id, papel: 'jogador' as const, personagemId: eva };
    expect(
      projetarEventos(paraCaio, cobrir.eventos, cobrir.antes, cobrir.depois).some(
        (e) => e.type === 'item.groundChanged' && e.itemNoChao === null,
      ),
    ).toBe(true);
    expect(motivo(mesa.aplicar(caio, { type: 'item.pickup', itemChaoId: itemChao.id }))).toBe(
      'Você não enxerga esse item no breu.',
    );

    const revelar = ok(
      mesa.aplicar(ana, {
        type: 'darkness.reveal',
        forma: { tipo: 'retangulo', x: 100, y: 100, largura: 200, altura: 200 },
      }),
    );
    expect(
      projetarEventos(paraCaio, revelar.eventos, revelar.antes, revelar.depois).some(
        (e) => e.type === 'item.groundChanged' && e.itemNoChao?.id === itemChao.id,
      ),
    ).toBe(true);
    ok(mesa.aplicar(ana, { type: 'item.pickup', personagemId: davi, itemChaoId: itemChao.id }));
  });

  it('recusa largar sem mapa ativo ou item de outro jogador', () => {
    const { mesa, bia, eva } = montar();
    expect(motivo(mesa.aplicar(bia, { type: 'item.drop', itemId: 'chave_porao' }))).toBe(
      'Ponha um mapa na mesa antes.',
    );
    expect(
      motivo(mesa.aplicar(bia, { type: 'item.drop', personagemId: eva, itemId: 'diario' })),
    ).toBe('Ponha um mapa na mesa antes.');
  });
});
