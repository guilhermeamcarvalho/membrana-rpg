// O modo sessão do Escudo: com a sessão aberta na mesa, o Escudo se arruma para o jogo. O NPC que
// está no mapa vem em cima, e os outros ficam recolhidos em "Fora de cena".
import { expect, test } from '@playwright/test';
import { proximoEmail } from './apoio.ts';

test('a sessão abre e o Escudo entra no modo sessão, com o NPC do mapa em cima', async ({
  page,
}) => {
  await page.context().setExtraHTTPHeaders({ 'x-forwarded-for': '10.10.0.54' });
  const api = page.request;
  expect(
    (
      await api.post('/api/auth/cadastro', {
        data: {
          nome: 'Iara Mestra',
          email: proximoEmail('mestra-sessao'),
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
  const { mapa } = (await (
    await api.post(`/api/campanhas/${campanha.id}/mapas/prontos`, {
      data: { id: 'mapa:hospital' },
    })
  ).json()) as { mapa: { id: string } };
  const comando = (data: Record<string, unknown>) =>
    api.post(`/api/campanhas/${campanha.id}/escudo/comandos`, { data });
  expect((await comando({ type: 'map.activate', mapaId: mapa.id })).ok()).toBe(true);

  // Dois NPCs anotados no Escudo; só o Vulto tem token no mapa.
  const { notas } = (await (
    await api.get(`/api/campanhas/${campanha.id}/escudo/notas`)
  ).json()) as {
    notas: Record<string, unknown>;
  };
  expect(
    (
      await api.put(`/api/campanhas/${campanha.id}/escudo/notas`, {
        data: {
          ...notas,
          ameacas: [
            { id: 'amc_guarda', titulo: 'Guarda noturno', texto: '' },
            { id: 'amc_vulto', titulo: 'Vulto', texto: '' },
          ],
        },
      })
    ).ok(),
  ).toBe(true);
  expect((await comando({ type: 'token.create', nome: 'Vulto', x: 200, y: 200 })).ok()).toBe(true);

  // Sem sessão, o Escudo está no preparo.
  await page.goto(`/campanhas/${campanha.id}/escudo`);
  const chave = page.getByRole('button', { name: 'Modo sessão' });
  await expect(chave).toHaveAttribute('aria-pressed', 'false');

  // A sessão abre na mesa: o Escudo entra sozinho no modo sessão.
  expect((await comando({ type: 'session.start' })).ok()).toBe(true);
  await expect(page.getByText('Sessão 1 em andamento')).toBeVisible();
  await expect(chave).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: /^Ameaças e NPCs/ })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await expect(page.getByText('Vulto · 1 no mapa')).toBeVisible();
  const fora = page.getByRole('button', { name: 'Fora de cena (1)' });
  await expect(fora).toBeVisible();
  await expect(page.getByText('Guarda noturno')).toHaveCount(0);
  await fora.click();
  await expect(page.getByText('Guarda noturno')).toBeVisible();
});
