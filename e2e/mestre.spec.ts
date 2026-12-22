// #126 [D.6] Jornada do mestre no Playwright: criar caso, convidar, subir mapa, cobrir com névoa
// e breu, criar ponto de interesse e pista, revelar sala, iniciar combate, passar o turno e
// encerrar o combate — confirmando que o jogador conectado não recebe nada do Escudo.
import { expect, test } from '@playwright/test';
import {
  abrirEscudoComCards,
  abrirFerramentaDoMestre,
  cadastrarPelaTela,
  capturarTrafegoMesa,
  criarPersonagemGuiado,
  gerarPng,
  novoContexto,
  proximoEmail,
} from './apoio.ts';

const SEGREDO_SALA = 'SEGREDO_SALA_EXCLUSIVO_MESTRE';
const SEGREDO_POI = 'SEGREDO_POI_EXCLUSIVO_MESTRE';
const SEGREDO_PISTA_NOTA = 'SEGREDO_NOTA_PISTA_MESTRE';
const CONTEUDO_PISTA_OCULTA = 'CONTEUDO_SECRETO_PISTA_OCULTA';
const SEGREDO_ESCUDO = 'SEGREDO_ESCUDO_EXCLUSIVO_MESTRE';
const DETALHE_ESCUDO = 'DETALHE_SECRETO_ESCUDO_MESTRE';

test('jornada completa do mestre e isolamento dos segredos do escudo', async ({
  browser,
  page,
  context,
}) => {
  await context.setExtraHTTPHeaders({ 'x-forwarded-for': '10.10.0.31' });

  // 1. Mestre cria conta e abre um caso pelo assistente `/casos/novo`.
  await cadastrarPelaTela(page, {
    nome: 'Ana Mestra',
    email: proximoEmail('mestra'),
    senha: 'SenhaForte123!',
  });
  await expect(page).toHaveURL(/\/$/);

  await page.goto('/casos/novo');
  await page.getByLabel('Nome do caso').fill('Maré de Concreto');
  await page.getByLabel(/O gancho/).fill('Um prédio afunda um andar por noite.');
  await page.getByRole('button', { name: /^Próximo:/ }).click(); // Regras
  await page.getByRole('button', { name: /^Próximo:/ }).click(); // Agenda
  await page.getByRole('button', { name: /^Próximo:/ }).click(); // Convites
  await page.getByRole('button', { name: /^Próximo:/ }).click(); // Revisão
  await page.getByRole('button', { name: 'Abrir o caso' }).click();

  await expect(page).toHaveURL(/\/casos\/cmp_/);
  const urlDossie = page.url();
  const matchCaso = /\/casos\/(cmp_[^/?#]+)/.exec(urlDossie);
  expect(matchCaso?.[1]).toBeDefined();
  const campanhaId = matchCaso?.[1] ?? '';

  // 2. Mestre lê o convite do caso e um jogador entra em outro navegador, cria personagem e abre a mesa.
  const convitesRes = await page.request.get(`/api/campanhas/${campanhaId}/convites`);
  expect(convitesRes.ok()).toBe(true);
  const { convites } = (await convitesRes.json()) as { convites: { codigo: string }[] };
  const codigo = convites[0]?.codigo;
  expect(codigo).toBeDefined();
  if (!codigo) throw new Error('Convite inicial não gerado');

  const ctxJogador = await novoContexto(browser, { viewport: { width: 1440, height: 900 } });
  const pageJogador = await ctxJogador.newPage();
  const trafegoJogador = capturarTrafegoMesa(pageJogador);

  try {
    await cadastrarPelaTela(pageJogador, {
      nome: 'Caio Jogador',
      email: proximoEmail('jogador-m'),
      senha: 'SenhaForte123!',
      voltar: `/c/${codigo}`,
    });
    await pageJogador.getByRole('button', { name: 'Aceitar convite' }).click();
    await expect(pageJogador).toHaveURL(/\/personagens/);

    await pageJogador.goto(`/personagens/novo?caso=${encodeURIComponent(campanhaId)}`);
    await criarPersonagemGuiado(pageJogador, { nome: 'Bianca Moreira' });
    await pageJogador.getByRole('link', { name: 'Jogar na mesa' }).click();
    await expect(pageJogador).toHaveURL(new RegExp(`/campanhas/${campanhaId}/mesa`));
    await expect(pageJogador.getByText('Ao vivo')).toBeVisible();

    // 3. Mestre abre a mesa e sobe um mapa PNG real.
    await page.goto(`/campanhas/${campanhaId}/mesa`);
    await expect(page.getByText('Ao vivo')).toBeVisible();
    await abrirFerramentaDoMestre(page, 'Mapa e clima', 'Mapa e grade, ferramenta do mestre');
    await page
      .getByRole('complementary', { name: 'Mapa e grade' })
      .getByRole('button', { name: 'Nova cena' })
      .click();
    const modalCena = page.getByRole('dialog', { name: 'Nova cena' });
    await modalCena.getByLabel('Arquivo do mapa').setInputFiles({
      name: 'estacao-subterranea.png',
      mimeType: 'image/png',
      buffer: gerarPng(800, 600),
    });
    await modalCena.getByRole('button', { name: 'Salvar e ir para a mesa' }).click();
    await expect(modalCena).toBeHidden();
    await expect(page.locator('.mapa-na-lista', { hasText: 'estacao-subterranea' })).toBeVisible();

    // Aguarda o palco do mestre e do jogador exibirem o mapa enviado.
    await expect(page.locator('.mesa-palco canvas').first()).toBeVisible();
    await expect(pageJogador.locator('.mesa-palco canvas').first()).toBeVisible();

    // 4. Mestre cobre a cena com névoa (Densa) e cobre o mapa com breu.
    await abrirFerramentaDoMestre(page, 'Mapa e clima', 'Névoa, ferramenta do mestre');
    await page
      .getByRole('group', { name: 'Atalhos da névoa da cena' })
      .getByRole('button', { name: 'Densa' })
      .click();

    await abrirFerramentaDoMestre(page, 'Mapa e clima', 'Breu, ferramenta do mestre');
    await page.getByRole('button', { name: 'Cobrir tudo' }).click();

    // 5. No Escudo do mestre: cria sala secreta, ponto de interesse com contexto secreto, pista
    // oculta com nota secreta e segredo do escudo.
    await abrirEscudoComCards(page, campanhaId);
    await expect(page.getByRole('heading', { name: 'Escudo do mestre', level: 1 })).toBeVisible();

    // 5a. Sala secreta
    await page.getByRole('button', { name: 'Adicionar sala' }).click();
    const modalSala = page.getByRole('dialog', { name: 'Nova sala' });
    await modalSala.getByLabel('Nome da nova sala').fill('Porão Secreto');
    await modalSala.getByLabel('Notas secretas').fill(SEGREDO_SALA);
    await modalSala.getByRole('button', { name: 'Adicionar sala no mapa' }).click();
    await expect(page.getByText('Porão Secreto')).toBeVisible();

    // 5b. Ponto de interesse com contexto secreto
    await page.getByRole('button', { name: 'Adicionar ponto' }).click();
    const modalPoi = page.getByRole('dialog', { name: 'Novo ponto de interesse' });
    await modalPoi.getByLabel('Nome do ponto de interesse').fill('Mesa de som');
    await modalPoi.getByLabel('Descrição para cena').fill('Faders no máximo.');
    await modalPoi.getByLabel('Contexto do mestre (secreto)').fill(SEGREDO_POI);
    await modalPoi.getByRole('button', { name: 'Criar ponto' }).click();
    await expect(page.getByText('Mesa de som')).toBeVisible();

    // 5c. Pista oculta com nota secreta do mestre
    await page.getByRole('button', { name: 'Adicionar pista' }).click();
    const modalPista = page.getByRole('dialog', { name: 'Nova pista' });
    await modalPista.getByLabel('Título da nova pista').fill('Fita 33');
    await modalPista.getByLabel('Texto para o jogador').fill(CONTEUDO_PISTA_OCULTA);
    await modalPista.getByLabel('Nota do mestre (secreta)').fill(SEGREDO_PISTA_NOTA);
    await modalPista.getByRole('button', { name: 'Criar pista' }).click();
    await expect(page.getByText('Fita 33')).toBeVisible();

    // 5d. Segredo no Escudo (salvo nas notas privadas do Escudo)
    await page.getByRole('button', { name: 'Adicionar segredo' }).click();
    const modalSegredo = page.getByRole('dialog', { name: 'Novo segredo' });
    await modalSegredo.getByLabel('Título do segredo').fill(SEGREDO_ESCUDO);
    await modalSegredo.getByLabel('Detalhes para o mestre').fill(DETALHE_ESCUDO);
    await modalSegredo.getByRole('button', { name: 'Adicionar segredo' }).click();
    await expect(page.getByText(SEGREDO_ESCUDO)).toBeVisible();

    // 6. Mestre volta para a mesa, revela a sala no Breu, coloca token e roda um combate.
    await page.goto(`/campanhas/${campanhaId}/mesa`);
    await expect(page.locator('.mesa-palco canvas').first()).toBeVisible();

    // Revelar a sala criada no Escudo pela ferramenta Breu
    await abrirFerramentaDoMestre(page, 'Mapa e clima', 'Breu, ferramenta do mestre');
    await page.getByRole('button', { name: 'Revelar Porão Secreto' }).click();
    await expect(page.getByRole('button', { name: 'Cobrir Porão Secreto' })).toBeVisible();

    // Coloca o token da jogadora no mapa para entrar no combate
    const escudoDados = (await (
      await page.request.get(`/api/campanhas/${campanhaId}/escudo`)
    ).json()) as {
      personagens: { id: string; nome: string }[];
    };
    const bianca = escudoDados.personagens.find((p) => p.nome === 'Bianca Moreira');
    expect(bianca).toBeDefined();
    if (!bianca) throw new Error('Bianca não encontrada');

    await page.request.post(`/api/campanhas/${campanhaId}/escudo/comandos`, {
      data: {
        type: 'token.create',
        nome: 'Bianca Moreira',
        personagemId: bianca.id,
        x: 350,
        y: 280,
      },
    });

    // Inicia combate pelo botão da barra superior: pede a iniciativa e começa sem esperar os jogadores.
    await page.getByRole('button', { name: 'Iniciar combate' }).click();
    const modalCombate = page.getByRole('dialog', { name: 'Iniciar combate' });
    await modalCombate.getByRole('button', { name: /Pedir iniciativa/ }).click();
    const janelaIniciativa = page.getByRole('dialog', { name: 'Rolar iniciativa' });
    await janelaIniciativa.getByRole('button', { name: /Começar/ }).click();

    await expect(page.getByText('Rodada 1', { exact: true })).toBeVisible();
    // Confirma que o jogador conectado recebeu o combate ao vivo.
    await expect(pageJogador.getByText('Rodada 1', { exact: true })).toBeVisible();

    // Passa o turno (com 1 participante vira para a Rodada 2) e encerra o combate.
    await page.getByRole('button', { name: 'Próximo turno →' }).click();
    await expect(page.getByText('Rodada 2', { exact: true })).toBeVisible();
    await expect(pageJogador.getByText('Rodada 2', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Encerrar combate' }).click();
    const confirmarFim = page.getByRole('dialog', { name: 'Encerrar combate' });
    await confirmarFim.getByRole('button', { name: 'Encerrar combate' }).click();
    await expect(page.getByText(/^Rodada \d+$/)).toHaveCount(0);
    await expect(pageJogador.getByText(/^Rodada \d+$/)).toHaveCount(0);

    // 7. Confirma que o jogador conectado NÃO recebe nada do Escudo nem segredos do mestre:
    //    (a) rotas do Escudo devolvem 403 para o jogador
    const tentativaEscudo = await ctxJogador.request.get(`/api/campanhas/${campanhaId}/escudo`);
    expect(tentativaEscudo.status()).toBe(403);
    const tentativaNotas = await ctxJogador.request.get(
      `/api/campanhas/${campanhaId}/escudo/notas`,
    );
    expect(tentativaNotas.status()).toBe(403);

    //    (b) o jogador realmente recebeu eventos ao vivo da mesa, mas NENHUM contém segredos
    const todoTrafego = trafegoJogador.join('\n');
    expect(todoTrafego).toContain('"combat.started"');
    expect(todoTrafego).toContain('"combat.ended"');
    for (const proibido of [
      SEGREDO_SALA,
      SEGREDO_POI,
      SEGREDO_PISTA_NOTA,
      CONTEUDO_PISTA_OCULTA,
      SEGREDO_ESCUDO,
      DETALHE_ESCUDO,
      'Porão Secreto',
      'contextoMestre',
      'notaMestre',
      'notasMestre',
    ]) {
      expect(
        todoTrafego,
        `vazamento encontrado no tráfego Socket.IO do jogador: ${proibido}`,
      ).not.toContain(proibido);
    }

    //    (c) o DOM da tela do jogador também não exibe nada disso
    const textoTelaJogador = await pageJogador.locator('body').innerText();
    for (const proibido of [
      SEGREDO_SALA,
      SEGREDO_POI,
      SEGREDO_PISTA_NOTA,
      CONTEUDO_PISTA_OCULTA,
      SEGREDO_ESCUDO,
      DETALHE_ESCUDO,
      'Porão Secreto',
    ]) {
      expect(textoTelaJogador).not.toContain(proibido);
    }
  } finally {
    await ctxJogador.close();
  }
});
