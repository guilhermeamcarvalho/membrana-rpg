// NPC como ponto de interesse: o mestre torna o token do NPC investigável pelo menu do token, o
// jogador vê o "?" no NPC e abre só a descrição e as perícias que o mestre não ocultou; com o NPC
// oculto, o ponto some junto.
import { expect, test } from '@playwright/test';
import {
  cadastrarPelaTela,
  clicarNoPoi,
  novoContexto,
  pontosNoPalco,
  posicaoDoPrimeiroToken,
  proximoEmail,
} from './apoio.ts';

const NPC = 'Zelador Ernesto';
const DESCRICAO = 'Um senhor de macacão que não tira os olhos do chão.';
const INFO_OCULTA = 'SEGREDO_NPC_ELE_ESCONDE_A_CHAVE';

test('NPC investigável: o mestre cria pelo menu do token e o jogador investiga a pessoa', async ({
  browser,
  page,
  context,
}) => {
  await context.setExtraHTTPHeaders({ 'x-forwarded-for': '10.10.0.51' });
  const ctxMestre = await novoContexto(browser, { viewport: { width: 1440, height: 900 } });
  const mestre = await ctxMestre.newPage();
  const api = ctxMestre.request;

  try {
    // 1. Caso com mapa ativo, um NPC no mapa e um convite (pela API).
    expect(
      (
        await api.post('/api/auth/cadastro', {
          data: {
            nome: 'Iara Mestra',
            email: proximoEmail('mestra-npc'),
            senha: 'SenhaForte123!',
            aceite: true,
            manter: true,
          },
        })
      ).ok(),
    ).toBe(true);
    const { campanha } = (await (
      await api.post('/api/campanhas', {
        data: { nome: 'Caso do Zelador', gancho: 'Ele viu algo.', nivelInicial: 1 },
      })
    ).json()) as { campanha: { id: string } };
    const comando = (data: object) =>
      api.post(`/api/campanhas/${campanha.id}/escudo/comandos`, { data });
    const { mapa } = (await (
      await api.post(`/api/campanhas/${campanha.id}/mapas/prontos`, { data: { id: 'mapa:porao' } })
    ).json()) as { mapa: { id: string } };
    await comando({ type: 'map.activate', mapaId: mapa.id });
    expect((await comando({ type: 'token.create', nome: NPC, x: 400, y: 300 })).ok()).toBe(true);
    const { convite } = (await (
      await api.post(`/api/campanhas/${campanha.id}/convites`, { data: { vagas: 4 } })
    ).json()) as { convite: { codigo: string } };

    // 2. O mestre abre a mesa e, no clique direito do NPC, torna o NPC investigável.
    await mestre.goto(`/campanhas/${campanha.id}/mesa`);
    await expect(mestre.getByText('Ao vivo')).toBeVisible();
    const { x, y } = await posicaoDoPrimeiroToken(mestre);
    await mestre.mouse.click(x, y, { button: 'right' });
    await mestre.getByRole('menuitem', { name: 'Tornar investigável' }).click();
    // A edição abre na hora, com o nome do NPC.
    const edicao = mestre.getByRole('dialog', { name: new RegExp(`Editar ponto 1 · ${NPC}`) });
    await expect(edicao).toBeVisible();
    await edicao.getByRole('button', { name: 'Concluir' }).click();

    // O que o NPC sabe, com uma perícia oculta (pela API, como o Escudo faria).
    const escudo = (await (await api.get(`/api/campanhas/${campanha.id}/escudo`)).json()) as {
      pois: { id: string; tokenId?: string }[];
    };
    const poi = escudo.pois.find((p) => p.tokenId);
    expect(poi?.tokenId).toMatch(/^tok_/);
    expect(
      (
        await comando({
          type: 'poi.update',
          poiId: poi?.id,
          descricao: DESCRICAO,
          pericias: [{ periciaId: 'intuicao' }, { periciaId: 'enganacao', oculta: true }],
          informacoes: [
            { id: 'inf_1', periciaId: 'intuicao', nivel: 6, texto: 'Ele está nervoso.' },
            { id: 'inf_2', periciaId: 'enganacao', nivel: 6, texto: INFO_OCULTA },
          ],
        })
      ).ok(),
    ).toBe(true);

    // 3. O jogador entra pelo convite, vê o "?" no NPC e abre a investigação.
    await cadastrarPelaTela(page, {
      nome: 'Rui Jogador',
      email: proximoEmail('jogador-npc'),
      senha: 'SenhaForte123!',
      voltar: `/c/${convite.codigo}`,
    });
    await page.getByRole('button', { name: 'Aceitar convite' }).click();
    await page.goto(`/campanhas/${campanha.id}/mesa`);
    await expect(page.getByText('Ao vivo')).toBeVisible();
    await clicarNoPoi(page);
    const cartao = page.getByRole('dialog', { name: `Ponto de interesse: ${NPC}` });
    await expect(cartao).toBeVisible();
    await expect(cartao.getByText(DESCRICAO)).toBeVisible();
    await expect(cartao.getByRole('radio', { name: /^Intuição/ })).toBeVisible();
    await expect(cartao.getByRole('radio', { name: /^Enganação/ })).toHaveCount(0);
    await expect(page.getByText(INFO_OCULTA)).toHaveCount(0);

    // 4. O mestre esconde o NPC: o ponto some do jogador junto com o token.
    await comando({ type: 'token.update', tokenId: poi?.tokenId, oculto: true });
    await expect.poll(() => pontosNoPalco(page)).toBe(0);
  } finally {
    await ctxMestre.close();
  }
});
