import { describe, expect, it } from 'vitest';
import {
  OPACIDADE_PADRAO_DA_GRADE,
  TIPOS_DE_COMANDO,
  opacidadeDaGrade,
  validarComando,
  type ComandoDaMesa,
  type EventosDoCliente,
} from './mesa.ts';

const motivo = (entrada: unknown) => {
  const r = validarComando(entrada);
  if (r.ok) throw new Error('era para recusar');
  return r.motivo;
};

describe('validarComando', () => {
  it('aceita um comando dentro do contrato', () => {
    const r = validarComando({ type: 'token.move', tokenId: 'tok_1', x: 500, y: 340 });
    expect(r).toEqual({
      ok: true,
      comando: { type: 'token.move', tokenId: 'tok_1', x: 500, y: 340 },
    });
  });

  it('recusa campo errado, com o motivo em português', () => {
    expect(motivo({ type: 'token.move', tokenId: 'tok_1', x: 'longe', y: 340 })).toBe(
      'A posição precisa ser um número.',
    );
    expect(motivo({ type: 'token.move', tokenId: 'tok_1', x: -5, y: 340 })).toBe(
      'A posição não pode ser negativa.',
    );
    expect(motivo({ type: 'token.move', x: 1, y: 2 })).toBe('Falta o campo token.');
  });

  it('recusa campo que não está no contrato', () => {
    expect(motivo({ type: 'token.move', tokenId: 'tok_1', x: 1, y: 2, dono: 'eu' })).toBe(
      'Campo desconhecido: dono.',
    );
  });

  it('recusa comando desconhecido e o que nem é um objeto', () => {
    expect(motivo({ type: 'token.teleport', tokenId: 'tok_1' })).toBe('Comando desconhecido.');
    expect(motivo({})).toBe('Comando desconhecido.');
    expect(motivo(null)).toBe('Comando inválido.');
    expect(motivo('token.move')).toBe('Comando inválido.');
    expect(motivo([{ type: 'combat.end' }])).toBe('Comando inválido.');
  });

  it('sem mensagem própria no schema, a recusa sai numa mensagem padrão em português', () => {
    const forma = { tipo: 'retangulo', x: 0, y: 0, largura: 0, altura: 10 };
    expect(motivo({ type: 'darkness.add', forma })).toBe('O campo largura está fora do limite.');
    expect(motivo({ type: 'darkness.remove', tudo: false })).toBe('O campo tudo está errado.');
    expect(motivo({ type: 'token.delete', tokenId: 7 })).toBe('O campo token está errado.');
  });

  it('update sem nada para mudar é recusado', () => {
    expect(motivo({ type: 'token.update', tokenId: 'tok_1' })).toBe('Diga o que mudar.');
    expect(motivo({ type: 'prop.update', propId: 'prp_1' })).toBe('Diga o que mudar.');
  });

  it('a camada do prop pode ficar negativa ("Enviar para trás", issue 244)', () => {
    expect(validarComando({ type: 'prop.update', propId: 'prp_1', ordem: -3 }).ok).toBe(true);
    expect(validarComando({ type: 'prop.update', propId: 'prp_1', ordem: -10_001 }).ok).toBe(false);
  });

  it('tamanho do token aceita valores manuais entre 0,25 e 10 células', () => {
    expect(
      validarComando({ type: 'token.create', nome: 'Golem', x: 1, y: 1, tamanho: 0.25 }).ok,
    ).toBe(true);
    expect(validarComando({ type: 'token.update', tokenId: 'tok_1', tamanho: 1.5 }).ok).toBe(true);
    expect(validarComando({ type: 'token.update', tokenId: 'tok_1', tamanho: 10 }).ok).toBe(true);
    expect(motivo({ type: 'token.update', tokenId: 'tok_1', tamanho: 0.1 })).toBe(
      'O tamanho vai de 0,25 a 10 células.',
    );
    expect(motivo({ type: 'token.update', tokenId: 'tok_1', tamanho: 10.5 })).toBe(
      'O tamanho vai de 0,25 a 10 células.',
    );
  });

  it('darkness.remove: uma área ou tudo, nunca os dois nem nenhum', () => {
    expect(validarComando({ type: 'darkness.remove', formaId: 'nev_1' }).ok).toBe(true);
    expect(validarComando({ type: 'darkness.remove', tudo: true }).ok).toBe(true);
    expect(motivo({ type: 'darkness.remove' })).toBe('Diga qual área remover, ou remova tudo.');
    expect(motivo({ type: 'darkness.remove', formaId: 'nev_1', tudo: true })).toBe(
      'Diga qual área remover, ou remova tudo.',
    );
  });

  it('breu: polígono precisa de 3 pontos', () => {
    const forma = {
      tipo: 'poligono',
      pontos: [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
      ],
    };
    expect(motivo({ type: 'darkness.add', forma })).toBe('Um polígono tem pelo menos 3 pontos.');
    expect(motivo({ type: 'darkness.add', forma: { tipo: 'circulo' } })).toBe(
      'Desenhe um retângulo ou um polígono.',
    );
  });

  it('imagem do token: um arquivo enviado pelo app ou um modelo de NPC', () => {
    const base = { type: 'token.create', nome: 'Vulto', x: 1, y: 1 };
    expect(validarComando({ ...base, imagem: 'npc:cultista' }).ok).toBe(true);
    expect(validarComando({ type: 'token.update', tokenId: 'tok_1', imagem: 'npc:corvo' }).ok).toBe(
      true,
    );
    expect(motivo({ ...base, imagem: 'npc:dragao' })).toBe(
      'Use uma imagem enviada pelo app ou um modelo de NPC.',
    );
    // Prop pronto não é imagem de token.
    expect(motivo({ ...base, imagem: 'pronto:caixote' })).toBe(
      'Use uma imagem enviada pelo app ou um modelo de NPC.',
    );
    expect(validarComando({ ...base, imagem: `${'a'.repeat(64)}.webp` }).ok).toBe(true);
    expect(motivo({ ...base, imagem: '../../etc/passwd' })).toBe(
      'Use uma imagem enviada pelo app ou um modelo de NPC.',
    );
  });

  it('os testes da mesa usam o mesmo pedido da ficha, com o personagem', () => {
    expect(
      validarComando({ type: 'test.resolve', personagemId: 'chr_1', periciaId: 'luta' }).ok,
    ).toBe(true);
    expect(motivo({ type: 'test.resolve', personagemId: 'chr_1', periciaId: 'voar' })).toBe(
      'Escolha uma das perícias da ficha.',
    );
  });

  it('o contrato tem todos os comandos da arquitetura', () => {
    expect([...TIPOS_DE_COMANDO].sort()).toEqual(
      [
        'token.move',
        'token.drag',
        'token.create',
        'token.update',
        'token.delete',
        'token.gather',
        'prop.create',
        'prop.update',
        'prop.delete',
        'prop.drag',
        'darkness.add',
        'darkness.reveal',
        'darkness.remove',
        'mist.set',
        'mist.addArea',
        'mist.updateArea',
        'mist.removeArea',
        'map.activate',
        'map.grid',
        'map.update',
        'room.create',
        'room.update',
        'room.delete',
        'poi.create',
        'poi.update',
        'poi.delete',
        'portal.create',
        'portal.update',
        'portal.delete',
        'portal.enter',
        'portal.request',
        'portal.resolveRequest',
        'portal.lock',
        'portal.unlock',
        'portal.force',
        'door.create',
        'door.update',
        'door.delete',
        'door.toggle',
        'door.lock',
        'door.unlock',
        'door.force',
        'clue.create',
        'clue.update',
        'clue.delete',
        'clue.store',
        'clue.send',
        'clue.revoke',
        'clue.take',
        'clue.present',
        'dice.roll',
        'test.resolve',
        'test.report',
        'test.judge',
        'poi.investigate',
        'poi.lock',
        'poi.unlock',
        'poi.force',
        'audio.play',
        'audio.stop',
        'audio.volume',
        'chat.send',
        'combat.start',
        'combat.end',
        'combat.nextTurn',
        'combat.prevTurn',
        'combat.finishTurn',
        'combat.addParticipant',
        'combat.removeParticipant',
        'combat.updateParticipant',
        'combat.reorder',
        'combat.applyDamage',
        'combat.applyHeal',
        'combat.undoDamage',
        'combat.deathSave',
        'combat.stabilize',
        'combat.setMode',
        'combat.attackDeclare',
        'combat.attackReact',
        'combat.attackApply',
        'combat.attackCancel',
        'combat.soniferoResist',
        'combat.taserResist',
        'combat.ongoingApply',
        'combat.ongoingDismiss',
        'combat.areaDeclare',
        'combat.areaResist',
        'combat.areaApply',
        'combat.areaUndo',
        'combat.areaClose',
        'template.place',
        'template.update',
        'template.remove',
        'ritual.cast',
        'ritual.mishap',
        'ritual.sustain',
        'ritual.end',
        'ritual.concentrate',
        'power.use',
        'board.ping',
        'group.requestTest',
        'group.adjustPd',
        'session.start',
        'session.end',
        'scene.recap',
        'scene.judgeRecap',
        'scene.share',
        'scene.reset',
        'group.split',
        'group.pull',
        'group.reunite',
        'combat.prepare',
        'combat.rollInitiative',
        'combat.startNow',
        'combat.cancelInitiative',
        'item.toggleEquip',
        'item.use',
        'item.recharge',
        'item.applyUse',
        'item.undoUse',
        'item.resolveCurse',
        'item.share',
        'item.transfer',
        'item.drop',
        'item.pickup',
      ].sort(),
    );
  });
});

describe('iniciativa', () => {
  it('cada um rola a sua: online, ou informando de 2 a 24', () => {
    expect(validarComando({ type: 'combat.rollInitiative', participanteId: 'p1' }).ok).toBe(true);
    expect(
      validarComando({ type: 'combat.rollInitiative', participanteId: 'p1', valor: 24 }).ok,
    ).toBe(true);
    expect(
      validarComando({ type: 'combat.rollInitiative', participanteId: 'p1', valor: 25 }),
    ).toEqual({ ok: false, motivo: 'A iniciativa vai de 2 a 24.' });
    expect(
      validarComando({ type: 'combat.rollInitiative', participanteId: 'p1', valor: 1.5 }),
    ).toEqual({ ok: false, motivo: 'A iniciativa é um número inteiro.' });
    const participante = {
      id: 'p1',
      tipo: 'jogador',
      nome: 'Davi',
      tokenId: null,
      donoId: 'usr_1',
      personagemId: 'chr_1',
    };
    expect(validarComando({ type: 'combat.prepare', participantes: [participante] }).ok).toBe(true);
    // A iniciativa não vem do mestre: cada um rola a sua.
    expect(
      validarComando({
        type: 'combat.prepare',
        participantes: [{ ...participante, iniciativa: 12 }],
      }).ok,
    ).toBe(false);
    expect(
      validarComando({
        type: 'combat.prepare',
        participantes: [{ ...participante, pv: 5, pvMax: 3 }],
      }),
    ).toEqual({ ok: false, motivo: 'O PV passa do máximo.' });
  });
});

describe('itens na mesa', () => {
  it('usar um item pede o item e a ação; o resto é opcional', () => {
    expect(validarComando({ type: 'item.use', itemId: 'i1', acaoIndex: 0 }).ok).toBe(true);
    expect(
      validarComando({
        type: 'item.use',
        personagemId: 'p1',
        itemId: 'i1',
        acaoIndex: 1,
        alvoId: 'p2',
        comMelhoria: true,
      }).ok,
    ).toBe(true);
    expect(validarComando({ type: 'item.use', acaoIndex: 0 })).toEqual({
      ok: false,
      motivo: 'Falta o campo item.',
    });
    expect(validarComando({ type: 'item.recharge', itemId: 'i1', quantidade: 0 })).toEqual({
      ok: false,
      motivo: 'O campo quantidade está fora do limite.',
    });
    expect(validarComando({ type: 'item.undoUse' })).toEqual({
      ok: false,
      motivo: 'Falta o campo uso do item.',
    });
  });
});

describe('névoa da Membrana', () => {
  it('mist.set: um inteiro de 0 a 100', () => {
    expect(validarComando({ type: 'mist.set', nivel: 0 }).ok).toBe(true);
    expect(validarComando({ type: 'mist.set', nivel: 100 }).ok).toBe(true);
    const forma = { tipo: 'retangulo', x: 0, y: 0, largura: 10, altura: 10 };
    expect(validarComando({ type: 'mist.addArea', forma, nivel: 60 }).ok).toBe(true);
    expect(motivo({ type: 'mist.addArea', forma, nivel: 0 })).toBe(
      'Uma área de névoa precisa de algum nível: para tirar, apague a área.',
    );
    expect(motivo({ type: 'mist.removeArea' })).toBe(
      'Diga qual área da névoa apagar, ou apague todas.',
    );
    expect(motivo({ type: 'mist.set', nivel: 101 })).toBe('O nível da névoa vai de 0 a 100.');
    expect(motivo({ type: 'mist.set', nivel: -1 })).toBe('O nível da névoa vai de 0 a 100.');
    expect(motivo({ type: 'mist.set', nivel: 50.5 })).toBe('O nível da névoa é um número inteiro.');
  });
});

describe('opacidade da grade', () => {
  it('map.grid: aceita opacidade inteira de 0 a 100 ou omitida', () => {
    const base = { celula: 50, deslocamentoX: 0, deslocamentoY: 0 };
    expect(validarComando({ type: 'map.grid', grade: base }).ok).toBe(true);
    expect(validarComando({ type: 'map.grid', grade: { ...base, opacidade: 0 } }).ok).toBe(true);
    expect(validarComando({ type: 'map.grid', grade: { ...base, opacidade: 20 } }).ok).toBe(true);
    expect(validarComando({ type: 'map.grid', grade: { ...base, opacidade: 100 } }).ok).toBe(true);
    expect(motivo({ type: 'map.grid', grade: { ...base, opacidade: -1 } })).toBe(
      'A opacidade vai de 0 a 100%.',
    );
    expect(motivo({ type: 'map.grid', grade: { ...base, opacidade: 101 } })).toBe(
      'A opacidade vai de 0 a 100%.',
    );
    expect(motivo({ type: 'map.grid', grade: { ...base, opacidade: 12.5 } })).toBe(
      'A opacidade é um número inteiro.',
    );
  });

  it('opacidadeDaGrade usa padrão 20% quando omitida e respeita limites', () => {
    expect(opacidadeDaGrade({})).toBe(OPACIDADE_PADRAO_DA_GRADE);
    expect(opacidadeDaGrade({ opacidade: 0 })).toBe(0);
    expect(opacidadeDaGrade({ opacidade: 75 })).toBe(75);
    expect(opacidadeDaGrade({ opacidade: 150 })).toBe(100);
    expect(opacidadeDaGrade({ opacidade: -10 })).toBe(0);
  });
});

describe('tipos para o client', () => {
  // Estas linhas só existem para o `tsc` (pnpm typecheck): o client não compila fora do contrato.
  it('comando fora do contrato não compila', () => {
    const emitir: EventosDoCliente['cmd'] = () => undefined;
    const certo: ComandoDaMesa = { type: 'token.move', tokenId: 'tok_1', x: 1, y: 2 };
    emitir(certo, () => undefined);
    // @ts-expect-error: comando que não existe
    emitir({ type: 'token.teleport', tokenId: 'tok_1' }, () => undefined);
    // @ts-expect-error: campo com o tipo errado
    emitir({ type: 'token.move', tokenId: 'tok_1', x: '1', y: 2 }, () => undefined);
    // @ts-expect-error: falta um campo obrigatório
    emitir({ type: 'chat.send' }, () => undefined);
    expect(true).toBe(true);
  });
});

describe('dados do ataque', () => {
  const declarar = (dados: unknown) =>
    validarComando({
      type: 'combat.attackDeclare',
      atacanteId: 'p_davi',
      alvoId: 'p_zumbi',
      arma: 1,
      dados,
    });

  it('aceita os valores, a origem e o d8 da falha crítica, no ataque e na reação', () => {
    expect(declarar({ valores: [7, 3], origem: 'app' }).ok).toBe(true);
    expect(declarar({ valores: [1, 1], origem: 'mao', falhaCritica: { d8: 3, d4: 2 } }).ok).toBe(
      true,
    );
    expect(
      validarComando({
        type: 'combat.attackReact',
        ataqueId: 'atq_1',
        reacao: 'esquivar',
        dados: { valores: [4, 2, 1], origem: 'mao' },
      }).ok,
    ).toBe(true);
  });

  it('recusa sem origem, sem valores, com mais de 4 dados ou com o modo "só o resultado"', () => {
    expect(declarar({ valores: [7, 3] }).ok).toBe(false);
    expect(declarar({ valores: [], origem: 'app' }).ok).toBe(false);
    expect(declarar({ valores: [1, 2, 3, 4, 5], origem: 'app' }).ok).toBe(false);
    expect(declarar({ modo: 'veredito', veredito: 'sucesso', origem: 'mao' }).ok).toBe(false);
  });
});
