// A página de administração (/admin): só quem foi marcado como administrador vê. Ele acha o usuário,
// gera uma senha provisória, bloqueia a conta (que não entra mais) e desbloqueia.
import { expect, test } from '@playwright/test';
import { novoContexto, proximoEmail } from './apoio.ts';

test('o administrador bloqueia e desbloqueia uma conta, e gera uma senha provisória', async ({
  browser,
  page,
}) => {
  await page.context().setExtraHTTPHeaders({ 'x-forwarded-for': '10.10.0.58' });
  const emailDaAdmin = proximoEmail('admin');
  const emailDoRui = proximoEmail('rui-admin');
  const cadastro = (api: typeof page.request, nome: string, email: string) =>
    api.post('/api/auth/cadastro', {
      data: { nome, email, senha: 'SenhaForte123!', aceite: true, manter: true },
    });
  expect((await cadastro(page.request, 'Iara Admin', emailDaAdmin)).ok()).toBe(true);

  // Rui tem conta e está conectado noutro navegador.
  const ctxRui = await novoContexto(browser);
  try {
    expect((await cadastro(ctxRui.request, 'Rui Batista', emailDoRui)).ok()).toBe(true);

    // 1. Antes de marcada, a página não existe para ela.
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible();

    // 2. Marcada (o que o script tornar-admin faz no servidor), o menu mostra a Administração.
    expect((await page.request.post('/e2e/admin', { data: { email: emailDaAdmin } })).ok()).toBe(
      true,
    );
    await page.goto('/');
    await page.getByRole('link', { name: 'Administração' }).first().click();
    await expect(page.getByRole('heading', { name: 'Administração', level: 1 })).toBeVisible();

    // 3. Acha o Rui pela busca e bloqueia.
    await page.getByRole('searchbox', { name: 'Buscar usuário por nome ou e-mail' }).fill('rui');
    await page.getByRole('button', { name: 'Bloquear Rui Batista' }).click();
    await page
      .getByRole('dialog', { name: 'Bloquear Rui Batista?' })
      .getByRole('button', { name: 'Bloquear' })
      .click();
    await expect(page.getByRole('button', { name: 'Desbloquear Rui Batista' })).toBeVisible();

    // O Rui caiu e não entra mais.
    expect((await ctxRui.request.get('/api/me')).status()).toBe(401);
    const recusado = await ctxRui.request.post('/api/auth/entrar', {
      data: { email: emailDoRui, senha: 'SenhaForte123!', manter: false },
    });
    expect(recusado.status()).toBe(403);

    // 4. Desbloqueia e gera uma senha provisória: ele entra com ela.
    await page.getByRole('button', { name: 'Desbloquear Rui Batista' }).click();
    await expect(page.getByRole('button', { name: 'Bloquear Rui Batista' })).toBeVisible();
    await page.getByRole('button', { name: 'Redefinir a senha de Rui Batista' }).click();
    await page
      .getByRole('dialog', { name: 'Gerar uma senha provisória para Rui Batista?' })
      .getByRole('button', { name: 'Gerar senha' })
      .click();
    const janela = page.getByRole('dialog', { name: 'Senha provisória de Rui Batista' });
    const senha = (await janela.getByLabel('Senha provisória').textContent()) ?? '';
    expect(senha).toMatch(/^\S{14}$/);
    await janela.getByRole('button', { name: 'Pronto' }).click();
    const entrou = await ctxRui.request.post('/api/auth/entrar', {
      data: { email: emailDoRui, senha, manter: false },
    });
    expect(entrou.status()).toBe(200);
  } finally {
    await ctxRui.close();
  }
});
