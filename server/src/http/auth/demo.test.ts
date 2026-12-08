import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { eq, inArray } from 'drizzle-orm';
import { migrarFicha } from '@membrana/shared';
import { characters, memberships } from '../../db/schema.ts';
import { criarApp } from '../../app.ts';
import { carregarConfig } from '../../config.ts';
import { appDeTeste, ENV_DE_TESTE } from '../../teste/apoio.ts';
import { casoDemoDesatualizado } from './demo-caso.ts';
import { ID_CAMPANHA_DEMO, SENHA_DEMO } from './demo.ts';

let app: FastifyInstance | undefined;
afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function montar(env?: NodeJS.ProcessEnv) {
  app = await appDeTeste({ discord: null, ...(env && { env }) });
  await app.ready();
  return app;
}

// Cada teste semeia o caso demo inteiro (e às vezes duas vezes): mais que os 5 s padrão.
describe('modo demo (/api/auth/demo)', { timeout: 20_000 }, () => {
  it('lista o mestre, os quatro jogadores e o caso demo quando MODO_DEMO está ligado', async () => {
    const a = await montar();

    const opcoes = await a.inject({ method: 'GET', url: '/api/auth/opcoes' });
    expect(opcoes.statusCode).toBe(200);
    expect(opcoes.json()).toMatchObject({ demo: true });

    const lista = await a.inject({ method: 'GET', url: '/api/auth/demo' });
    expect(lista.statusCode).toBe(200);
    expect(lista.json()).toEqual({
      habilitado: true,
      campanhaId: ID_CAMPANHA_DEMO,
      contas: [
        expect.objectContaining({
          chave: 'mestre',
          nome: 'Mestre Demo',
          email: 'mestre@demo.membrana.app',
          senha: SENHA_DEMO,
          papel: 'mestre',
          personagem: null,
        }),
        expect.objectContaining({
          chave: 'jogador',
          nome: 'Jogador Demo',
          email: 'jogador@demo.membrana.app',
          senha: SENHA_DEMO,
          papel: 'jogador',
          personagem: 'Clara Mendes',
        }),
        expect.objectContaining({
          chave: 'jogador2',
          email: 'jogador2@demo.membrana.app',
          personagem: 'Rafael Torres',
        }),
        expect.objectContaining({
          chave: 'jogador3',
          email: 'jogador3@demo.membrana.app',
          personagem: 'Bia Okada',
        }),
        expect.objectContaining({
          chave: 'jogador4',
          email: 'jogador4@demo.membrana.app',
          personagem: 'Joaquim Vidal',
        }),
      ],
    });
  });

  it('entra como Mestre e como Jogador com o caso, mapa, pista e ficha prontos', async () => {
    const a = await montar();

    const entrarMestre = await a.inject({
      method: 'POST',
      url: '/api/auth/demo',
      payload: { conta: 'mestre' },
    });
    expect(entrarMestre.statusCode).toBe(200);
    expect(entrarMestre.json()).toMatchObject({
      campanhaId: ID_CAMPANHA_DEMO,
      usuario: {
        nome: 'Mestre Demo',
        email: 'mestre@demo.membrana.app',
        emailConfirmado: true,
      },
    });
    const cookieMestre =
      entrarMestre.cookies.find((c) => c.name === 'membrana_sessao')?.value ?? '';
    expect(cookieMestre.length).toBeGreaterThan(10);

    const campanhasMestre = await a.inject({
      method: 'GET',
      url: '/api/campanhas',
      cookies: { membrana_sessao: cookieMestre },
    });
    expect(campanhasMestre.statusCode).toBe(200);
    expect(campanhasMestre.json()).toMatchObject({
      campanhas: [{ id: ID_CAMPANHA_DEMO, papel: 'mestre' }],
    });

    const escudo = await a.inject({
      method: 'GET',
      url: `/api/campanhas/${ID_CAMPANHA_DEMO}/escudo`,
      cookies: { membrana_sessao: cookieMestre },
    });
    expect(escudo.statusCode).toBe(200);
    const dadosDoEscudo = escudo.json<{
      mapa: { imagem: string };
      mapas: { nome: string }[];
      salas: { nome: string }[];
      pois: { nome: string; desafio: { tipo: string } | null; oculto: boolean }[];
      pistas: { titulo: string; visivel: boolean }[];
      personagens: { nome: string }[];
      notas: {
        ameacas: { titulo: string; ficha?: { patamar?: string } | null }[];
        relogios: unknown[];
        segredos: unknown[];
        guia?: { roteiro: unknown[] };
      };
    }>();
    expect(dadosDoEscudo.mapa.imagem).toBe('mapa:radio');
    const estado = a.mesas.obter(ID_CAMPANHA_DEMO).estado;
    expect(estado.breu).toHaveLength(4);
    expect(estado.nevoaAreas).toHaveLength(1);
    expect(estado.tokens.map((t) => t.nome)).toEqual(
      expect.arrayContaining(['Clara Mendes', 'Cultista de vigia', 'Técnico possuído']),
    );
    expect(dadosDoEscudo.mapas.map((m) => m.nome).sort()).toEqual([
      'Porão da rádio',
      'Rádio, 2º andar',
    ]);
    expect(dadosDoEscudo.salas).toHaveLength(7);
    expect(dadosDoEscudo.pois.map((p) => [p.nome, p.desafio?.tipo ?? null, p.oculto])).toEqual(
      expect.arrayContaining([
        ['Mesa de som', 'hack', false],
        ['Armário do arquivo', 'tranca', false],
        ['Alçapão', 'arrombar', false],
        ['Mancha de sangue', null, true],
      ]),
    );
    expect(dadosDoEscudo.pistas.map((p) => [p.titulo, p.visivel])).toEqual(
      expect.arrayContaining([
        ['Fita cassete 33', true],
        ['Carta do diretor', false],
      ]),
    );
    expect(dadosDoEscudo.personagens.map((p) => p.nome).sort()).toEqual([
      'Bia Okada',
      'Clara Mendes',
      'Joaquim Vidal',
      'Rafael Torres',
    ]);
    expect(dadosDoEscudo.notas.ameacas.map((m) => m.ficha?.patamar ?? null)).toEqual([
      'capanga',
      'tenente',
      'chefe',
      null,
    ]);
    expect(dadosDoEscudo.notas.relogios).toHaveLength(2);
    expect(dadosDoEscudo.notas.segredos).toHaveLength(2);
    expect(dadosDoEscudo.notas.guia?.roteiro).toHaveLength(5);

    const objetivos = await a.inject({
      method: 'GET',
      url: `/api/campanhas/${ID_CAMPANHA_DEMO}/objetivos`,
      cookies: { membrana_sessao: cookieMestre },
    });
    expect(objetivos.json<{ objetivos: { feito: boolean }[] }>().objetivos).toHaveLength(3);

    const quadro = await a.inject({
      method: 'GET',
      url: `/api/campanhas/${ID_CAMPANHA_DEMO}/quadro`,
      cookies: { membrana_sessao: cookieMestre },
    });
    expect(quadro.json()).toMatchObject({
      pistas: expect.arrayContaining([
        expect.objectContaining({ titulo: 'Recorte de jornal', apresentadaPor: 'Clara Mendes' }),
        expect.objectContaining({ titulo: 'Fotografia da equipe', apresentadaPor: 'Bia Okada' }),
      ]) as unknown,
      quadro: { ligacoes: [expect.any(Array), expect.any(Array)], anotacoes: [expect.any(Object)] },
    });

    // Entra como Jogador pela rota demo (idempotente) e também confere login normal por e-mail/senha.
    const entrarJogador = await a.inject({
      method: 'POST',
      url: '/api/auth/demo',
      payload: { conta: 'jogador' },
    });
    expect(entrarJogador.statusCode).toBe(200);
    const cookieJogador =
      entrarJogador.cookies.find((c) => c.name === 'membrana_sessao')?.value ?? '';

    const campanhasJogador = await a.inject({
      method: 'GET',
      url: '/api/campanhas',
      cookies: { membrana_sessao: cookieJogador },
    });
    expect(campanhasJogador.statusCode).toBe(200);
    expect(campanhasJogador.json()).toMatchObject({
      campanhas: [{ id: ID_CAMPANHA_DEMO, papel: 'jogador' }],
    });

    // Os outros três jogadores também entram, cada um no mesmo caso.
    for (const conta of ['jogador2', 'jogador3', 'jogador4']) {
      const entrar = await a.inject({ method: 'POST', url: '/api/auth/demo', payload: { conta } });
      expect(entrar.statusCode).toBe(200);
      expect(entrar.json()).toMatchObject({ campanhaId: ID_CAMPANHA_DEMO });
    }

    // Não duplica caso ao chamar novamente.
    await a.inject({ method: 'POST', url: '/api/auth/demo', payload: { conta: 'mestre' } });
    const campanhasDepois = await a.inject({
      method: 'GET',
      url: '/api/campanhas',
      cookies: { membrana_sessao: cookieMestre },
    });
    expect(campanhasDepois.json<{ campanhas: unknown[] }>().campanhas).toHaveLength(1);

    // As credenciais da conta demo também funcionam na tela /entrar normal.
    const loginEmail = await a.inject({
      method: 'POST',
      url: '/api/auth/entrar',
      payload: { email: 'jogador@demo.membrana.app', senha: SENHA_DEMO, manter: false },
    });
    expect(loginEmail.statusCode).toBe(200);
    expect(loginEmail.json()).toMatchObject({
      usuario: { nome: 'Jogador Demo', emailConfirmado: true },
    });
  });

  it('recria o caso de uma versão anterior da demo (sem os novos jogadores) ao entrar', async () => {
    const a = await montar();
    await a.inject({ method: 'POST', url: '/api/auth/demo', payload: { conta: 'mestre' } });
    // Como o caso antigo: só a Clara no grupo.
    a.db
      .delete(memberships)
      .where(
        inArray(memberships.characterId, ['chr_demo_rafael', 'chr_demo_bia', 'chr_demo_joaquim']),
      )
      .run();

    const entrar = await a.inject({
      method: 'POST',
      url: '/api/auth/demo',
      payload: { conta: 'jogador3' },
    });
    expect(entrar.statusCode).toBe(200);
    const cookie = entrar.cookies.find((c) => c.name === 'membrana_sessao')?.value ?? '';

    const dossie = await a.inject({
      method: 'GET',
      url: `/api/campanhas/${ID_CAMPANHA_DEMO}`,
      cookies: { membrana_sessao: cookie },
    });
    expect(dossie.statusCode).toBe(200);
    expect(dossie.json()).toMatchObject({ campanha: { papel: 'jogador' } });
  });

  it('ao subir o servidor, troca o caso de uma versão anterior da demo pelo atual', async () => {
    const a = await montar();
    await a.inject({ method: 'POST', url: '/api/auth/demo', payload: { conta: 'mestre' } });
    a.db
      .delete(memberships)
      .where(
        inArray(memberships.characterId, ['chr_demo_rafael', 'chr_demo_bia', 'chr_demo_joaquim']),
      )
      .run();
    expect(casoDemoDesatualizado(a.db)).toBe(true);

    // Outro servidor no mesmo banco, como depois de um deploy.
    const outro = await criarApp({
      config: carregarConfig(ENV_DE_TESTE),
      db: a.db,
      logger: false,
      discord: null,
    });
    await outro.ready();
    expect(casoDemoDesatualizado(a.db)).toBe(false);

    // A conta do jogador 4 entra pela tela normal e já está no caso.
    const login = await outro.inject({
      method: 'POST',
      url: '/api/auth/entrar',
      payload: { email: 'jogador4@demo.membrana.app', senha: SENHA_DEMO, manter: false },
    });
    const cookie = login.cookies.find((c) => c.name === 'membrana_sessao')?.value ?? '';
    const dossie = await outro.inject({
      method: 'GET',
      url: `/api/campanhas/${ID_CAMPANHA_DEMO}`,
      cookies: { membrana_sessao: cookie },
    });
    expect(dossie.statusCode).toBe(200);
    await outro.close();
  });

  it('a demo de antes dos itens estruturados (issue 240) também conta como desatualizada', async () => {
    const a = await montar();
    await a.inject({ method: 'POST', url: '/api/auth/demo', payload: { conta: 'mestre' } });
    expect(casoDemoDesatualizado(a.db)).toBe(false);
    const linha = a.db
      .select({ ficha: characters.ficha })
      .from(characters)
      .where(eq(characters.id, 'chr_demo_clara'))
      .get();
    const ficha = migrarFicha(linha?.ficha);
    a.db
      .update(characters)
      .set({ ficha: { ...ficha, itens: ficha.itens.map((i) => ({ ...i, acoes: [] })) } })
      .where(eq(characters.id, 'chr_demo_clara'))
      .run();
    expect(casoDemoDesatualizado(a.db)).toBe(true);
  });

  it('restaura o caso demo ao estado inicial', async () => {
    const a = await montar();
    const entrarMestre = await a.inject({
      method: 'POST',
      url: '/api/auth/demo',
      payload: { conta: 'mestre' },
    });
    const cookieMestre =
      entrarMestre.cookies.find((c) => c.name === 'membrana_sessao')?.value ?? '';

    const renomeado = await a.inject({
      method: 'PATCH',
      url: `/api/campanhas/${ID_CAMPANHA_DEMO}`,
      cookies: { membrana_sessao: cookieMestre },
      payload: { nome: 'Caso alterado no teste' },
    });
    expect(renomeado.statusCode).toBe(200);

    const reset = await a.inject({ method: 'POST', url: '/api/auth/demo/resetar' });
    expect(reset.statusCode).toBe(200);

    const detalhe = await a.inject({
      method: 'GET',
      url: `/api/campanhas/${ID_CAMPANHA_DEMO}`,
      cookies: { membrana_sessao: cookieMestre },
    });
    expect(detalhe.statusCode).toBe(200);
    expect(detalhe.json()).toMatchObject({
      campanha: { nome: 'Sinal na Frequência 88.7 (Demo)' },
    });
  });

  it('desliga as rotas demo quando MODO_DEMO=false', async () => {
    const a = await montar({ MODO_DEMO: 'false' });

    const opcoes = await a.inject({ method: 'GET', url: '/api/auth/opcoes' });
    expect(opcoes.json()).toMatchObject({ demo: false });

    expect((await a.inject({ method: 'GET', url: '/api/auth/demo' })).statusCode).toBe(404);
    expect(
      (
        await a.inject({
          method: 'POST',
          url: '/api/auth/demo',
          payload: { conta: 'mestre' },
        })
      ).statusCode,
    ).toBe(404);
    expect((await a.inject({ method: 'POST', url: '/api/auth/demo/resetar' })).statusCode).toBe(
      404,
    );
  });
});
