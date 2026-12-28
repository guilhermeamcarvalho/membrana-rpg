// Os caminhos até um segredo (Cap. 7, "A regra das três pistas"): o mestre liga a informação de um
// ponto a um segredo no Escudo, vê a etiqueta do segredo no ponto, e o caminho vira "achado" ao
// vivo quando a informação é descoberta na mesa.
import { expect, test } from '@playwright/test';
import { abrirEscudoComCards, proximoEmail } from './apoio.ts';

test('o mestre liga a informação de um ponto a um segredo, e ela vira achada ao ser descoberta', async ({
  page,
}) => {
  await page.context().setExtraHTTPHeaders({ 'x-forwarded-for': '10.10.0.56' });
  const api = page.request;
  expect(
    (
      await api.post('/api/auth/cadastro', {
        data: {
          nome: 'Iara Mestra',
          email: proximoEmail('mestra-caminhos'),
          senha: 'SenhaForte123!',
          aceite: true,
          manter: true,
        },
      })
    ).ok(),
  ).toBe(true);
  const { campanha } = (await (
    await api.post('/api/campanhas', {
      data: { nome: 'Caso da Rádio', gancho: 'A fita não para.', nivelInicial: 1 },
    })
  ).json()) as { campanha: { id: string } };
  const comando = (data: object) =>
    api.post(`/api/campanhas/${campanha.id}/escudo/comandos`, { data });
  const { mapa } = (await (
    await api.post(`/api/campanhas/${campanha.id}/mapas/prontos`, { data: { id: 'mapa:porao' } })
  ).json()) as { mapa: { id: string } };
  expect((await comando({ type: 'map.activate', mapaId: mapa.id })).ok()).toBe(true);
  const info = { id: 'inf_fita', periciaId: 'tecnologia', nivel: 8, texto: 'A fita ainda gira.' };
  const criado = await comando({
    type: 'poi.create',
    nome: 'Rádio',
    x: 300,
    y: 300,
    pericias: [{ periciaId: 'tecnologia' }],
    informacoes: [info],
  });
  expect(criado.ok()).toBe(true);
  const poiId = ((await criado.json()) as { pois: { id: string }[] }).pois[0]?.id ?? '';

  // 1. No card dos segredos, o segredo do modelo ainda não tem caminho.
  await abrirEscudoComCards(page, campanha.id);
  const resumo = page.getByRole('button', { name: '0 de 3 caminhos · 0 achados' });
  await expect(resumo).toBeVisible();
  await expect(page.getByText('Faltam 3 caminhos')).toBeVisible();

  // 2. Liga a informação do rádio pela janela.
  await resumo.click();
  await page.getByRole('button', { name: 'Ligar caminho' }).click();
  const janela = page.getByRole('dialog', {
    name: 'Ligar caminho · O transmissor nunca foi desligado',
  });
  await janela.getByRole('button', { name: /A fita ainda gira/ }).click();
  await expect(janela.getByRole('button', { name: /A fita ainda gira/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await janela.getByRole('button', { name: 'Pronto' }).click();
  await expect(page.getByRole('button', { name: '1 de 3 caminhos · 0 achados' })).toBeVisible();
  await expect(page.getByText('Salvo')).toBeVisible();

  // 3. No ponto, a informação mostra o segredo a que leva.
  await page.getByRole('button', { name: 'Editar Rádio' }).click();
  await expect(page.getByText('→ O transmissor nunca foi desligado')).toBeVisible();
  await page.keyboard.press('Escape');

  // 4. A informação é descoberta na mesa: o caminho vira achado, sem recarregar.
  expect(
    (
      await comando({ type: 'poi.update', poiId, informacoes: [{ ...info, descoberta: true }] })
    ).ok(),
  ).toBe(true);
  await expect(page.getByRole('button', { name: '1 de 3 caminhos · 1 achado' })).toBeVisible();
});
