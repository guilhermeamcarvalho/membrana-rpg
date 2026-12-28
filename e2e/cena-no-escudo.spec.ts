// O seletor de cena do Escudo: o mestre prepara um ponto de interesse numa cena que não está na
// mesa. A mesa (e quem joga) não vê nada até a cena abrir; ao abrir, o ponto já está lá.
import { expect, test } from '@playwright/test';
import { abrirEscudoComCards, pontosNoPalco, proximoEmail } from './apoio.ts';

test('o mestre prepara uma cena fora da mesa pelo Escudo, e ela abre pronta', async ({ page }) => {
  await page.context().setExtraHTTPHeaders({ 'x-forwarded-for': '10.10.0.53' });
  const api = page.request;
  expect(
    (
      await api.post('/api/auth/cadastro', {
        data: {
          nome: 'Iara Mestra',
          email: proximoEmail('mestra-cena'),
          senha: 'SenhaForte123!',
          aceite: true,
          manter: true,
        },
      })
    ).ok(),
  ).toBe(true);
  const { campanha } = (await (
    await api.post('/api/campanhas', {
      data: { nome: 'Caso da Ala 13', gancho: 'As luzes piscam.', nivelInicial: 1 },
    })
  ).json()) as { campanha: { id: string } };
  const pronto = async (id: string) =>
    (
      (await (
        await api.post(`/api/campanhas/${campanha.id}/mapas/prontos`, { data: { id } })
      ).json()) as { mapa: { id: string } }
    ).mapa.id;
  const hospital = await pronto('mapa:hospital');
  const porao = await pronto('mapa:porao');
  const ativar = (mapaId: string) =>
    api.post(`/api/campanhas/${campanha.id}/escudo/comandos`, {
      data: { type: 'map.activate', mapaId },
    });
  expect((await ativar(hospital)).ok()).toBe(true);

  // 1. No Escudo, o mestre escolhe o Porão, que não está na mesa, e cria um ponto nele.
  await abrirEscudoComCards(page, campanha.id);
  await page.getByRole('combobox', { name: 'Cena' }).selectOption({ label: 'Porão' });
  await expect(
    page.getByText('Preparando «Porão», fora da mesa. Os jogadores só veem quando a cena abrir.'),
  ).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`cena=${porao}`));
  await page.getByRole('button', { name: 'Adicionar ponto' }).click();
  const modal = page.getByRole('dialog', { name: 'Novo ponto de interesse' });
  await modal.getByLabel('Nome do ponto de interesse').fill('Caldeira');
  await modal.getByRole('button', { name: 'Criar ponto' }).click();
  await expect(page.getByRole('button', { name: 'Editar Caldeira' })).toBeVisible();

  // 2. A mesa segue no hospital, sem o ponto.
  const mesa = await page.context().newPage();
  await mesa.goto(`/campanhas/${campanha.id}/mesa`);
  await expect(mesa.getByText('Ao vivo')).toBeVisible();
  await expect(mesa.locator('.mesa-palco canvas').first()).toBeVisible();
  expect(await pontosNoPalco(mesa)).toBe(0);

  // 3. A mesa abre o Porão: o ponto preparado já está lá.
  expect((await ativar(porao)).ok()).toBe(true);
  await expect.poll(() => pontosNoPalco(mesa)).toBe(1);

  // E o Escudo, agora com o Porão na mesa, perde a faixa: o que se faz ali vale ao vivo.
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Cena' })).toBeVisible();
  await expect(page.getByText(/Preparando «Porão»/)).toHaveCount(0);
});
