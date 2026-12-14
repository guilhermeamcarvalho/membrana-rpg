// O Mestre do treino de ponta a ponta: a jogadora manda os comandos dela (como o socket faria) e o
// mestre automático responde pela mesa, do jeito que um mestre de verdade responderia.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import {
  ID_DA_RITA_NO_COMBATE,
  ID_DO_VULTO_NO_COMBATE,
  migrarFicha,
  rngComSemente,
  type ComandoDaMesa,
  type EventoDaMesa,
} from '@membrana/shared';
import { appDeTeste, pessoaLogada } from '../../teste/apoio.ts';
import { characters } from '../../db/schema.ts';
import { MESTRE_DO_TREINO } from './caso.ts';

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

type Pessoa = ReturnType<typeof pessoaLogada>;

async function treino(papel: 'jogador' | 'mestre' = 'jogador') {
  app = await appDeTeste({ discord: null, sorteio: rngComSemente(7), atrasoDoMestreDoTreino: 0 });
  await app.ready();
  const a = app;
  const ana = pessoaLogada(a, 'Ana');
  const r = await a.inject({
    method: 'POST',
    url: '/api/treino',
    cookies: ana.cookies,
    payload: { papel },
  });
  const campanhaId = r.json<{ campanhaId: string }>().campanhaId;
  const mesa = a.mesas.obter(campanhaId);

  // O que o mestre mandou para a sala.
  const doMestre: EventoDaMesa[] = [];
  a.mesa.ouvir((e) => {
    if (e.type === 'mesa.aplicados' && e.campanhaId === campanhaId) doMestre.push(...e.eventos);
  });
  const narracoes = () =>
    doMestre.flatMap((e) => (e.type === 'chat.message' && e.narracao ? [e.texto] : []));

  /** A jogadora manda um comando, como pelo socket. */
  function jogar(quem: Pessoa, comando: ComandoDaMesa) {
    const resultado = mesa.aplicar({ id: quem.id }, comando);
    if (!resultado.ok) throw new Error(`${comando.type}: ${resultado.motivo}`);
    a.mesa.emitir({
      type: 'mesa.comando',
      campanhaId,
      autorId: quem.id,
      eventos: resultado.eventos,
    });
  }
  const entrar = (quem: Pessoa) => {
    a.mesa.emitir({ type: 'mesa.entrou', campanhaId, userId: quem.id });
  };
  const rita = () => {
    const token = mesa.estado.tokens.find((t) => t.personagemId);
    if (!token?.personagemId) throw new Error('sem a Rita');
    return { ...token, personagemId: token.personagemId };
  };
  return { a, ana, campanhaId, mesa, doMestre, narracoes, jogar, entrar, rita };
}

const esperar = (condicao: () => unknown) =>
  vi.waitFor(
    () => {
      if (!condicao()) throw new Error('ainda não');
    },
    { timeout: 2000, interval: 5 },
  );
/** Dá tempo ao mestre (atraso 0) de dar os passos dele. */
const quieto = () => new Promise((r) => setTimeout(r, 25));

type Treino = Awaited<ReturnType<typeof treino>>;

/** Joga a investigação inteira, até o combate começar. */
async function ateOCombate(t: Treino) {
  t.entrar(t.ana);
  await esperar(() => t.narracoes().length === 1);
  t.jogar(t.ana, { type: 'chat.send', texto: 'Rita olha em volta.' });
  await esperar(() => t.narracoes().length === 2);

  // Perto da mancha, o mestre pede Percepção ao grupo.
  t.jogar(t.ana, { type: 'token.move', tokenId: t.rita().id, x: 360, y: 600 });
  await esperar(() => t.doMestre.some((e) => e.type === 'group.testRequested'));
  t.jogar(t.ana, {
    type: 'test.resolve',
    personagemId: t.rita().personagemId,
    periciaId: 'percepcao',
  });

  // O bilhete aparece; a Rita o guarda e apresenta ao grupo.
  await esperar(() => t.mesa.estado.pistas[0]?.visivel);
  const bilhete = t.mesa.estado.pistas[0];
  if (!bilhete) throw new Error('sem bilhete');
  t.jogar(t.ana, { type: 'token.move', tokenId: t.rita().id, x: 680, y: 600 });
  t.jogar(t.ana, { type: 'clue.take', pistaId: bilhete.id });
  t.jogar(t.ana, { type: 'clue.present', pistaId: bilhete.id });

  // O vulto rola a iniciativa dele; a Rita rola a dela e o combate começa.
  await esperar(() =>
    t.mesa.estado.iniciativa?.vagas.some(
      (v) => v.participante.id === ID_DO_VULTO_NO_COMBATE && v.pronto,
    ),
  );
  t.jogar(t.ana, { type: 'combat.rollInitiative', participanteId: ID_DA_RITA_NO_COMBATE });
  await esperar(() => t.mesa.estado.combate?.ativo);
  await quieto();
}

/** A jogadora atira com `valores` na vez dela e encerra o turno; ao ser atacada, não reage. */
async function lutar(t: Treino, valores: number[]) {
  for (let i = 0; i < 40 && t.mesa.estado.combate?.ativo; i++) {
    const c = t.mesa.estado.combate;
    if (c.ataque?.fase === 'reacao' && c.ataque.alvoId === ID_DA_RITA_NO_COMBATE) {
      t.jogar(t.ana, { type: 'combat.attackReact', ataqueId: c.ataque.id, reacao: 'nenhuma' });
    } else if (c.participantes[c.turnoIndex]?.id !== ID_DA_RITA_NO_COMBATE) {
      throw new Error('o mestre parou na vez do vulto');
    } else if (!c.turno?.acaoImportante) {
      t.jogar(t.ana, {
        type: 'combat.attackDeclare',
        atacanteId: ID_DA_RITA_NO_COMBATE,
        alvoId: ID_DO_VULTO_NO_COMBATE,
        arma: 1,
        dados: { valores, origem: 'app' },
      });
    } else {
      t.jogar(t.ana, { type: 'combat.finishTurn' });
    }
    await quieto();
  }
  await esperar(() => t.narracoes().some((n) => /Fim da cena/.test(n)));
}

describe('Mestre do treino', () => {
  it('narra a chegada quando a jogadora entra, e só uma vez', async () => {
    const t = await treino();
    t.entrar(t.ana);
    await esperar(() => t.narracoes().length === 1);
    t.entrar(t.ana);
    await new Promise((r) => setTimeout(r, 30));
    expect(t.narracoes()).toHaveLength(1);
    expect(t.narracoes()[0]).toMatch(/Rua das Acácias/);
  });

  it('não faz nada num treino de mestre', async () => {
    const t = await treino('mestre');
    t.entrar(t.ana);
    await new Promise((r) => setTimeout(r, 30));
    expect(t.doMestre).toEqual([]);
  });

  it('espera a jogadora: sem falar no chat, a sala não é descrita', async () => {
    const t = await treino();
    t.entrar(t.ana);
    await esperar(() => t.narracoes().length === 1);
    t.jogar(t.ana, { type: 'token.move', tokenId: t.rita().id, x: 440, y: 440 });
    await new Promise((r) => setTimeout(r, 30));
    expect(t.narracoes()).toHaveLength(1);
    t.jogar(t.ana, { type: 'chat.send', texto: 'Rita entra devagar, com a lanterna.' });
    await esperar(() => t.narracoes().length === 2);
    expect(t.narracoes()[1]).toMatch(/mancha/);
  });

  it('a investigação: Percepção perto da mancha, o bilhete e o vulto que chega', async () => {
    const t = await treino();
    await ateOCombate(t);
    expect(t.doMestre.some((e) => e.type === 'group.testRequested')).toBe(true);
    expect(t.mesa.estado.breu).toEqual([]);
    const vulto = t.mesa.estado.tokens.find((tk) => tk.nome === 'Vulto do quarto');
    const rita = t.rita();
    expect(vulto?.oculto).toBe(false);
    expect(Math.hypot((vulto?.x ?? 0) - rita.x, (vulto?.y ?? 0) - rita.y)).toBe(80);
    expect(t.mesa.estado.combate?.ativo).toBe(true);
  });

  it('a Rita erra sempre: o vulto ataca na vez dele e foge quando ela fica com metade do PV', async () => {
    const t = await treino();
    await ateOCombate(t);
    await lutar(t, [2, 2]);
    expect(t.narracoes().some((n) => /some pela janela/.test(n))).toBe(true);
    expect(t.mesa.estado.combate ?? null).toBeNull();
    expect(t.mesa.estado.tokens.find((tk) => tk.nome === 'Vulto do quarto')?.oculto).toBe(true);
    // O vulto bateu até a Rita ficar com metade do PV (16), e ninguém morreu.
    const linha = t.a.db.select().from(characters).get();
    const ficha = linha && migrarFicha(linha.ficha);
    expect(ficha?.pv).toBeLessThanOrEqual(8);
    expect(ficha?.pv).toBeGreaterThan(0);
  });

  it('a Rita acerta em cheio: o vulto cai e a cena fecha', async () => {
    const t = await treino();
    await ateOCombate(t);
    await lutar(t, [6, 6]);
    expect(t.narracoes().some((n) => /desfaz-se|some pela janela/.test(n))).toBe(true);
    expect(t.mesa.estado.combate ?? null).toBeNull();
  });

  it('o que o próprio mestre manda não conta como ação da jogadora', async () => {
    const t = await treino();
    t.entrar(t.ana);
    await esperar(() => t.narracoes().length === 1);
    t.a.mesa.emitir({
      type: 'mesa.comando',
      campanhaId: t.campanhaId,
      autorId: MESTRE_DO_TREINO,
      eventos: t.doMestre,
    });
    await new Promise((r) => setTimeout(r, 30));
    expect(t.narracoes()).toHaveLength(1);
  });

  it('esquece o treino quando o caso é apagado', async () => {
    const t = await treino();
    t.entrar(t.ana);
    await esperar(() => t.narracoes().length === 1);
    const r = await t.a.inject({
      method: 'DELETE',
      url: `/api/treino/${t.campanhaId}`,
      cookies: t.ana.cookies,
    });
    expect(r.statusCode).toBe(204);
    t.entrar(t.ana);
    await new Promise((r) => setTimeout(r, 30));
    expect(t.narracoes()).toHaveLength(1);
  });
});
