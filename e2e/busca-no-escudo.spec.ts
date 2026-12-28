// A busca do Escudo (Ctrl+K): acha um ponto de interesse numa cena que não está na mesa, leva o
// Escudo até essa cena, abre o card e acende o ponto.
import { expect, test } from '@playwright/test';
import { proximoEmail } from './apoio.ts';

test('o mestre busca um ponto de outra cena e o Escudo vai até ele', async ({ page }) => {
  await page.context().setExtraHTTPHeaders({ 'x-forwarded-for': '10.10.0.55' });
  const api = page.request;
  expect(
    (
      await api.post('/api/auth/cadastro', {
        data: {
          nome: 'Iara Mestra',
          email: proximoEmail('mestra-busca'),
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
  const comando = (data: Record<string, unknown>, cena?: string) =>
    api.post(`/api/campanhas/${campanha.id}/escudo/comandos${cena ? `?cena=${cena}` : ''}`, {
      data,
    });
  expect((await comando({ type: 'map.activate', mapaId: hospital })).ok()).toBe(true);
  // Um ponto preparado no Porão, que não está na mesa.
  expect(
    (
      await comando(
        { type: 'poi.create', nome: 'Caldeira', x: 300, y: 300, contextoMestre: 'O bilhete' },
        porao,
      )
    ).ok(),
  ).toBe(true);

  await page.goto(`/campanhas/${campanha.id}/escudo`);
  await expect(page.getByRole('button', { name: 'Mover Grupo' })).toBeVisible();
  await page.keyboard.press('Control+k');
  const janela = page.getByRole('dialog', { name: 'Buscar no Escudo' });
  await expect(janela).toBeVisible();
  await janela.getByRole('combobox', { name: 'Buscar no Escudo' }).fill('bilhete');
  await expect(janela.getByRole('option', { name: /Caldeira/ })).toBeVisible();
  await page.keyboard.press('Enter');

  await expect(janela).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`cena=${porao}`));
  await expect(page.getByText(/Preparando «Porão»/)).toBeVisible();
  await expect(page.getByRole('button', { name: /^Pontos de interesse/ })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await expect(page.locator('[data-busca^="poi:"].escudo-acende')).toBeVisible();
});
