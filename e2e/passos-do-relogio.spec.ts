// Os passos do relógio (Cap. 7, "divida isso em 3 a 5 passos"; "o relógio anda: a ameaça faz algo
// novo, e isso deixa uma pista nova"): o mestre prepara um passo com uma pista do caso no Escudo,
// avança o relógio, e o aviso do passo põe a pista no mapa e a entrega a um personagem.
import { expect, test } from '@playwright/test';
import {
  abrirEscudoComCards,
  cadastrarPelaTela,
  criarPersonagemGuiado,
  novoContexto,
  proximoEmail,
} from './apoio.ts';

test('o relógio chega num passo com pista, e o aviso mostra a pista no mapa e a entrega', async ({
  browser,
  page,
}) => {
  await page.context().setExtraHTTPHeaders({ 'x-forwarded-for': '10.10.0.57' });
  const api = page.request;
  expect(
    (
      await api.post('/api/auth/cadastro', {
        data: {
          nome: 'Iara Mestra',
          email: proximoEmail('mestra-passos'),
          senha: 'SenhaForte123!',
          aceite: true,
          manter: true,
        },
      })
    ).ok(),
  ).toBe(true);
  const { campanha } = (await (
    await api.post('/api/campanhas', {
      data: { nome: 'Caso da Vela', gancho: 'A chama não apaga.', nivelInicial: 1 },
    })
  ).json()) as { campanha: { id: string } };
  const comando = (data: object) =>
    api.post(`/api/campanhas/${campanha.id}/escudo/comandos`, { data });
  const { mapa } = (await (
    await api.post(`/api/campanhas/${campanha.id}/mapas/prontos`, { data: { id: 'mapa:porao' } })
  ).json()) as { mapa: { id: string } };
  expect((await comando({ type: 'map.activate', mapaId: mapa.id })).ok()).toBe(true);
  expect(
    (await comando({ type: 'clue.create', titulo: 'Bilhete', texto: 'Ao amanhecer.' })).ok(),
  ).toBe(true);
  const { convite } = (await (
    await api.post(`/api/campanhas/${campanha.id}/convites`, { data: { vagas: 4 } })
  ).json()) as { convite: { codigo: string } };

  // Um jogador entra no caso com um personagem, para a pista ter a quem ir.
  const ctxJogador = await novoContexto(browser);
  try {
    const jogador = await ctxJogador.newPage();
    await cadastrarPelaTela(jogador, {
      nome: 'Rui Jogador',
      email: proximoEmail('jogador-passos'),
      senha: 'SenhaForte123!',
      voltar: `/c/${convite.codigo}`,
    });
    await jogador.getByRole('button', { name: 'Aceitar convite' }).click();
    await expect(jogador).toHaveURL(/\/personagens/);
    await jogador.goto(`/personagens/novo?caso=${encodeURIComponent(campanha.id)}`);
    await criarPersonagemGuiado(jogador, { nome: 'Lia Duarte' });
  } finally {
    await ctxJogador.close();
  }

  // 1. No editor do relógio do modelo, o passo 1 ganha um texto e a pista do caso.
  await abrirEscudoComCards(page, campanha.id);
  await page.getByRole('button', { name: 'Editar A Membrana afina' }).click();
  const editor = page.getByRole('dialog', { name: 'Editar relógio · A Membrana afina' });
  await editor
    .getByRole('textbox', { name: 'Passo 1: o que acontece' })
    .fill('Um bilhete aparece na porta');
  const pista = editor.getByRole('combobox', { name: 'Pista do passo 1' });
  await expect(pista.getByRole('option', { name: 'Bilhete' })).toBeAttached();
  await pista.selectOption({ label: 'Bilhete' });
  await editor.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Salvo')).toBeVisible();
  await expect(page.getByText('Próximo:').locator('..')).toHaveText(
    'Próximo: Um bilhete aparece na porta · pista “Bilhete”',
  );

  // 2. O relógio avança e chega ao passo: o aviso aparece com os atalhos.
  await page.getByRole('button', { name: 'Avançar A Membrana afina' }).click();
  const aviso = page.getByRole('region', { name: 'Passo 1 de A Membrana afina' });
  await expect(aviso).toContainText('Pista “Bilhete” · Pista do caso');

  // 3. Mostrar no mapa: a pista do caso vai para a cena da mesa, já visível.
  await aviso.getByRole('button', { name: 'Mostrar no mapa' }).click();
  await expect(aviso).toContainText('Pista “Bilhete” · Porão · Pista');
  const noEscudo = (await (await api.get(`/api/campanhas/${campanha.id}/escudo`)).json()) as {
    pistas: { titulo: string; visivel: boolean }[];
  };
  expect(noEscudo.pistas.find((p) => p.titulo === 'Bilhete')?.visivel).toBe(true);

  // 4. Entregar a…: a pista vai para a Lia, e o aviso diz com quem está.
  await aviso.getByRole('button', { name: 'Entregar a…' }).click();
  await aviso.getByRole('button', { name: 'Entregar a pista Bilhete a Lia Duarte' }).click();
  await expect(aviso).toContainText('Está com Lia Duarte.');
  await aviso.getByRole('button', { name: 'Fechar' }).click();
  await expect(aviso).toBeHidden();
});
