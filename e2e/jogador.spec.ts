// #125 [D.5] Jornada do jogador no Playwright: entrar por convite, criar personagem, abrir a mesa,
// mover o token, rolar um teste e apresentar uma pista. Roda em 1440×900 (desktop) e 390×844 (celular).
import { expect, test } from '@playwright/test';
import {
  cadastrarPelaTela,
  capturarTrafegoMesa,
  criarPersonagemGuiado,
  novoContexto,
  proximoEmail,
} from './apoio.ts';

test('jornada completa do jogador: convite, personagem, mesa, token, teste e pista', async ({
  browser,
  page,
  context,
}, testInfo) => {
  const ehCelular = testInfo.project.name === 'celular';

  // Dá um IP próprio ao contexto do jogador para não dividir rate-limit entre projetos.
  await context.setExtraHTTPHeaders({ 'x-forwarded-for': `10.10.0.${ehCelular ? '21' : '11'}` });

  // 1. Preparação do mestre em outro contexto: cria caso, coloca mapa pronto e gera convite.
  const ctxMestre = await novoContexto(browser);
  const apiMestre = ctxMestre.request;
  try {
    const cadMestre = await apiMestre.post('/api/auth/cadastro', {
      data: {
        nome: 'Helena Mestre',
        email: proximoEmail('mestre-j'),
        senha: 'SenhaForte123!',
        aceite: true,
        manter: true,
      },
    });
    expect(cadMestre.ok()).toBe(true);

    const casoRes = await apiMestre.post('/api/campanhas', {
      data: { nome: 'Caso da Estação', gancho: 'Um rádio toca sem pilha.', nivelInicial: 1 },
    });
    expect(casoRes.ok()).toBe(true);
    const { campanha } = (await casoRes.json()) as { campanha: { id: string; nome: string } };

    const mapaRes = await apiMestre.post(`/api/campanhas/${campanha.id}/mapas/prontos`, {
      data: { id: 'mapa:porao' },
    });
    expect(mapaRes.ok()).toBe(true);
    const { mapa } = (await mapaRes.json()) as {
      mapa: { id: string; largura: number; altura: number };
    };

    const ativarMapa = await apiMestre.post(`/api/campanhas/${campanha.id}/escudo/comandos`, {
      data: { type: 'map.activate', mapaId: mapa.id },
    });
    expect(ativarMapa.ok()).toBe(true);

    const convRes = await apiMestre.post(`/api/campanhas/${campanha.id}/convites`, {
      data: { vagas: 4 },
    });
    expect(convRes.ok()).toBe(true);
    const { convite } = (await convRes.json()) as { convite: { codigo: string } };

    // 2. Jogador abre o link do convite, cria sua conta e aceita o convite.
    await page.goto(`/c/${convite.codigo}`);
    await expect(page.getByRole('heading', { name: 'Caso da Estação' })).toBeVisible();

    await cadastrarPelaTela(page, {
      nome: 'Bia Jogadora',
      email: proximoEmail('jogadora'),
      senha: 'SenhaForte123!',
      voltar: `/c/${convite.codigo}`,
    });

    await expect(page.getByRole('button', { name: 'Aceitar convite' })).toBeVisible();
    await page.getByRole('button', { name: 'Aceitar convite' }).click();
    await expect(page).toHaveURL(/\/personagens/);

    // 3. Criar personagem pela criação guiada para o caso aceito.
    await page.goto(`/personagens/novo?caso=${encodeURIComponent(campanha.id)}`);
    await criarPersonagemGuiado(page, { nome: 'Davi Rocha' });

    // Descobre o id do personagem e coloca o token dele no centro do mapa + envia uma pista.
    const resumoRes = await apiMestre.get(`/api/campanhas/${campanha.id}/escudo`);
    expect(resumoRes.ok()).toBe(true);
    const escudo = (await resumoRes.json()) as {
      personagens: { id: string; nome: string; donoId: string }[];
    };
    const davi = escudo.personagens.find((p) => p.nome === 'Davi Rocha');
    expect(davi).toBeDefined();
    if (!davi) throw new Error('Davi não encontrado no caso');

    const centroX = Math.round(mapa.largura / 2);
    const centroY = Math.round(mapa.altura / 2);
    const criarToken = await apiMestre.post(`/api/campanhas/${campanha.id}/escudo/comandos`, {
      data: {
        type: 'token.create',
        nome: 'Davi Rocha',
        personagemId: davi.id,
        x: centroX,
        y: centroY,
      },
    });
    expect(criarToken.ok()).toBe(true);

    const criarPista = await apiMestre.post(`/api/campanhas/${campanha.id}/escudo/comandos`, {
      data: {
        type: 'clue.create',
        titulo: 'Fita 33',
        texto: 'Gravada às 3h33 na cabine.',
        x: centroX + 80,
        y: centroY,
        visivel: false,
      },
    });
    expect(criarPista.ok()).toBe(true);
    const { pistas } = (await criarPista.json()) as { pistas: { id: string; titulo: string }[] };
    const pistaId = pistas.find((p) => p.titulo === 'Fita 33')?.id;
    expect(pistaId).toBeDefined();
    if (!pistaId) throw new Error('Pista não criada');

    const enviarPista = await apiMestre.post(`/api/campanhas/${campanha.id}/escudo/comandos`, {
      data: { type: 'clue.send', pistaId, personagemId: davi.id },
    });
    expect(enviarPista.ok()).toBe(true);

    // 4. Jogador abre a mesa ao vivo.
    const trafego = capturarTrafegoMesa(page);
    await page.getByRole('link', { name: 'Jogar na mesa' }).click();
    await expect(page).toHaveURL(new RegExp(`/campanhas/${campanha.id}/mesa`));
    const canvas = page.locator('.mesa-palco canvas').first();
    await expect(canvas).toBeVisible();
    await expect(page.getByText('Ao vivo')).toBeVisible();

    // 5. Selecionar e mover o próprio token no palco (centro do palco = centro do mapa).
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    if (!box) throw new Error('Canvas sem dimensões');
    const clickX = box.x + box.width / 2;
    const clickY = box.y + box.height / 2;
    await page.mouse.click(clickX, clickY);

    // O clique esquerdo só seleciona: a barra de tamanho e imagem fica para o clique direito.
    await expect(page.getByRole('toolbar', { name: 'Token Davi Rocha' })).toHaveCount(0);
    await page.keyboard.press('ArrowRight');

    // Confirma que o servidor emitiu `token.moved` com a nova posição.
    await expect.poll(() => trafego.some((f) => f.includes('"token.moved"'))).toBe(true);

    // Fecha a seleção do token antes de continuar.
    await page.keyboard.press('Escape');

    // 6. Rolar um teste de perícia (no desktop pelo painel esquerdo; no celular pela aba Teste).
    if (ehCelular) {
      await page
        .getByRole('navigation', { name: 'Mesa' })
        .getByRole('button', { name: 'Teste' })
        .click();
      await page.getByLabel('Perícia para testar').selectOption('maquinas');
      await page.getByRole('button', { name: /Testar Máquinas/ }).click();
    } else {
      const painelEsquerdo = page.getByRole('complementary', { name: 'Você e o grupo' });
      await expect(painelEsquerdo.getByText('Testes rápidos')).toBeVisible();
      await painelEsquerdo.getByRole('button', { name: /Máquinas/ }).click();
    }

    await expect.poll(() => trafego.some((f) => f.includes('"test.resolved"'))).toBe(true);

    // Fecha o cartão de resultado do teste se estiver aberto sobre o mapa.
    const fecharResultado = page.getByRole('button', { name: 'Fechar resultado' });
    if (await fecharResultado.isVisible().catch(() => false)) {
      await fecharResultado.click();
    }

    // 7. Apresentar a pista recebida ao grupo.
    if (ehCelular) {
      await page
        .getByRole('navigation', { name: 'Mesa' })
        .getByRole('button', { name: 'Pistas' })
        .click();
      await expect(page.getByText('Fita 33')).toBeVisible();
      await page.getByRole('button', { name: 'Apresentar ao grupo' }).click();
      await page.getByRole('tab', { name: /Do grupo/ }).click();
      await expect(page.getByText('Fita 33')).toBeVisible();
      await expect(page.getByText(/apresentada por Davi/i)).toBeVisible();
    } else {
      const painelDireito = page.getByRole('complementary', { name: 'Chat e registros' });
      await painelDireito.getByRole('tab', { name: /Pistas/ }).click();
      await expect(painelDireito.getByText('Fita 33')).toBeVisible();
      await painelDireito.getByRole('button', { name: 'Apresentar ao grupo' }).click();
      await expect(painelDireito.getByText(/apresentada por Davi/i)).toBeVisible();
    }

    await expect.poll(() => trafego.some((f) => f.includes('"clue.presented"'))).toBe(true);
  } finally {
    await ctxMestre.close();
  }
});
