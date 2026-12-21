// #199 [3.26] Jornada de investigação e tranca no Playwright: mestre e jogador em navegadores
// diferentes, passando por Investigar, Examinar, Destrancar e Arrombar no mesmo ponto de interesse.
// O sorteio é controlado (dados viciados do servidor de teste) e a senha é lida na tela do mestre:
// nada depende de sorte. No fim, confere que nenhum segredo do mestre chegou ao jogador.
import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  ajustarFicha,
  cadastrarPelaTela,
  capturarTrafegoMesa,
  clicarNoPoi,
  criarPersonagemGuiado,
  criarPoiComTrancaPelaTela,
  novoContexto,
  proximoEmail,
  recursosDaFicha,
  viciarDados,
} from './apoio.ts';

const PONTO = 'Gaveta da recepção';
const INFO_PERCEPCAO_6 = 'Arranhões frescos em volta do cadeado';
const INFO_PERCEPCAO_10 = 'Uma chave colada com fita sob o tampo';
const INFO_PESQUISA_6 = 'O recibo na gaveta é de uma loja fechada em 1998';
const SEGREDO_DO_MESTRE = 'SEGREDO_POI_INVESTIGACAO_MESTRE';

/** Os palpites na tranca, como cada tela mostra ("1. 4 toc 1 tic"). */
const palpites = (cartao: Locator) =>
  cartao.getByRole('list', { name: 'Palpites na tranca' }).getByRole('listitem');

/** Fecha o cartão do resultado no canto e dispensa o véu da revelação se ele já tiver aberto. */
async function fecharResultado(page: Page) {
  const veu = page.locator('.revelacao-veu');
  if (await veu.isVisible().catch(() => false)) {
    await veu.click();
  }
  await page.getByRole('button', { name: 'Fechar resultado' }).click();
}

test('jornada de investigação e tranca: mestre e jogador, sem sorte e sem vazar segredos', async ({
  browser,
  page,
  context,
}, testInfo) => {
  const ehCelular = testInfo.project.name === 'celular';
  await context.setExtraHTTPHeaders({ 'x-forwarded-for': `10.10.0.${ehCelular ? '42' : '41'}` });

  // O mestre joga no desktop, num navegador à parte; o jogador é a `page` (desktop ou celular).
  const ctxMestre = await novoContexto(browser, { viewport: { width: 1440, height: 900 } });
  const mestre = await ctxMestre.newPage();
  const apiMestre = ctxMestre.request;

  try {
    // 1. Caso com mapa ativo e convite (pela API: o foco aqui é a investigação).
    const cadMestre = await apiMestre.post('/api/auth/cadastro', {
      data: {
        nome: 'Iara Mestra',
        email: proximoEmail('mestra-inv'),
        senha: 'SenhaForte123!',
        aceite: true,
        manter: true,
      },
    });
    expect(cadMestre.ok()).toBe(true);
    const casoRes = await apiMestre.post('/api/campanhas', {
      data: { nome: 'Caso da Recepção', gancho: 'A gaveta não abre.', nivelInicial: 1 },
    });
    const { campanha } = (await casoRes.json()) as { campanha: { id: string } };
    const mapaRes = await apiMestre.post(`/api/campanhas/${campanha.id}/mapas/prontos`, {
      data: { id: 'mapa:porao' },
    });
    const { mapa } = (await mapaRes.json()) as { mapa: { id: string } };
    await apiMestre.post(`/api/campanhas/${campanha.id}/escudo/comandos`, {
      data: { type: 'map.activate', mapaId: mapa.id },
    });
    const convRes = await apiMestre.post(`/api/campanhas/${campanha.id}/convites`, {
      data: { vagas: 4 },
    });
    const { convite } = (await convRes.json()) as { convite: { codigo: string } };

    // 2. Jogador entra pelo convite e cria o personagem. A ficha fica com o que a jornada pede:
    //    Percepção d6, Pesquisa d4, Crime d6 com gazuas e Luta d8 (Mente e Físico d8).
    await cadastrarPelaTela(page, {
      nome: 'Rui Jogador',
      email: proximoEmail('jogador-inv'),
      senha: 'SenhaForte123!',
      voltar: `/c/${convite.codigo}`,
    });
    await page.getByRole('button', { name: 'Aceitar convite' }).click();
    await expect(page).toHaveURL(/\/personagens/);
    await page.goto(`/personagens/novo?caso=${encodeURIComponent(campanha.id)}`);
    await criarPersonagemGuiado(page, { nome: 'Lia Duarte' });

    const escudo = (await (await apiMestre.get(`/api/campanhas/${campanha.id}/escudo`)).json()) as {
      personagens: { id: string; nome: string }[];
    };
    const personagemId = escudo.personagens.find((p) => p.nome === 'Lia Duarte')?.id ?? '';
    expect(personagemId).not.toBe('');

    await ajustarFicha(page.request, personagemId, (ficha) => ({
      ...ficha,
      atributos: { ...(ficha.atributos as object), fisico: 'd8', mente: 'd8' },
      pericias: {
        ...(ficha.pericias as object),
        percepcao: 'd6',
        pesquisa: 'd4',
        crime: 'd6',
        luta: 'd8',
      },
      modificadores: [],
      itens: [
        ...(ficha.itens as object[]),
        { id: 'item_gazuas', nome: 'Gazuas', descricao: '', espacos: 1 },
      ],
    }));

    // 3. Mestre cria, pela tela do Escudo, o ponto com as informações e a tranca.
    const senha = await criarPoiComTrancaPelaTela(mestre, campanha.id, {
      nome: PONTO,
      informacoes: [
        { periciaId: 'percepcao', dt: 6, texto: INFO_PERCEPCAO_6 },
        { periciaId: 'percepcao', dt: 10, texto: INFO_PERCEPCAO_10 },
        { periciaId: 'pesquisa', dt: 6, texto: INFO_PESQUISA_6 },
      ],
      modeloDeTranca: 'Gaveta, cadeado barato',
    });
    expect(senha).toHaveLength(2);
    await mestre.getByLabel('Contexto do mestre (secreto)').fill(SEGREDO_DO_MESTRE);
    await mestre.getByLabel('Nome do ponto', { exact: true }).click(); // tira o foco: salva o contexto
    await expect
      .poll(async () => {
        const r = await apiMestre.get(`/api/campanhas/${campanha.id}/escudo`);
        return (await r.text()).includes(SEGREDO_DO_MESTRE);
      })
      .toBe(true);

    // O mestre acompanha pela mesa, com o cartão do ponto aberto pela Guia.
    await mestre.goto(`/campanhas/${campanha.id}/mesa`);
    await expect(mestre.getByText('Ao vivo')).toBeVisible();
    const painelMestre = mestre.getByRole('complementary', { name: 'Chat e registros' });
    await painelMestre.getByRole('tab', { name: 'Guia' }).click();
    await painelMestre.getByRole('button', { name: 'Abrir' }).first().click();
    const cartaoMestre = mestre.getByRole('dialog', { name: `Ponto 1: ${PONTO}` });
    await expect(cartaoMestre).toBeVisible();

    // 4. Jogador abre a mesa e o ponto. A partir daqui, todo o tráfego ao vivo dele é conferido.
    const trafego = capturarTrafegoMesa(page);
    await page.goto(`/campanhas/${campanha.id}/mesa`);
    await expect(page.getByText('Ao vivo')).toBeVisible();
    await expect(page.locator('.mesa-palco canvas').first()).toBeVisible();
    await clicarNoPoi(page);
    const cartao = page.getByRole('dialog', { name: `Ponto de interesse: ${PONTO}` });
    await expect(cartao).toBeVisible();
    const pericia = (nome: string) => cartao.getByRole('radio', { name: new RegExp(`^${nome}`) });

    // 5. Examinar vs Investigar (v1.2):
    //    Com Pesquisa d4, Examinar fica desabilitado (exige d6+) e Investigar rola de graça sem perder PD.
    await pericia('Pesquisa').click();
    await expect(cartao.getByRole('button', { name: /^Examinar/ })).toBeDisabled();
    await expect(cartao.getByText(/Examinar exige a perícia em d6 ou mais\./)).toBeVisible();

    const antesDePesquisa = await recursosDaFicha(page.request, personagemId);
    await viciarDados(apiMestre, [
      { valor: 2, faces: 8 },
      { valor: 2, faces: 4 },
    ]);
    await cartao.getByRole('button', { name: /^Investigar/ }).click();
    await fecharResultado(page);
    await expect(cartao.getByText(INFO_PESQUISA_6)).toHaveCount(0);
    await expect
      .poll(async () => (await recursosDaFicha(page.request, personagemId)).pd)
      .toBe(antesDePesquisa.pd);
    // Até aqui, a informação de DT 10 não pode ter chegado ao jogador.
    expect(trafego.join('\n')).not.toContain(INFO_PERCEPCAO_10);

    //    Examinar com Percepção (d6): é o 1º examinar do ponto, então sai de graça (investigação
    //    generosa, Cap. 7), e revela sem rolar só a informação de DT 6.
    await expect(pericia('Percepção')).toHaveText('Percepção · d6');
    await pericia('Percepção').click();
    const antesDoExame = await recursosDaFicha(page.request, personagemId);
    await expect(
      cartao.getByRole('button', { name: /^Examinar.*1º examinar do ponto: 0 PD/ }),
    ).toBeVisible();
    await cartao.getByRole('button', { name: /^Examinar/ }).click();
    const descobertasPercepcao = cartao.locator('[aria-label="Descobertas de Percepção"]');
    await expect(descobertasPercepcao.getByText(INFO_PERCEPCAO_6)).toBeVisible();
    await expect(cartao.getByText(INFO_PERCEPCAO_10)).toHaveCount(0);
    await expect
      .poll(async () => (await recursosDaFicha(page.request, personagemId)).pd)
      .toBe(antesDoExame.pd);

    // 6. Investigar com Percepção: Mente 5 + Percepção 5 = 10, alcança a DT 10, de graça.
    const antesDeInvestigar = await recursosDaFicha(page.request, personagemId);
    await viciarDados(apiMestre, [
      { valor: 5, faces: 8 },
      { valor: 5, faces: 6 },
    ]);
    await cartao.getByRole('button', { name: /^Investigar/ }).click();
    await expect(descobertasPercepcao.getByText(INFO_PERCEPCAO_10)).toBeVisible();
    await expect(cartao.getByText(/Nada mais a descobrir com esta perícia/)).toBeVisible();
    await fecharResultado(page);
    await expect
      .poll(async () => (await recursosDaFicha(page.request, personagemId)).pd)
      .toBe(antesDeInvestigar.pd);

    //    Investigar de novo: nada pendente em Percepção, falha no registro mas NÃO perde PD.
    await viciarDados(apiMestre, [
      { valor: 3, faces: 8 },
      { valor: 3, faces: 6 },
    ]);
    await cartao.getByRole('button', { name: /^Investigar/ }).click();
    const resultado = page.getByRole('region', { name: 'Resultado do teste na mesa' });
    await expect(resultado.getByText(/nada mais a descobrir\./i)).toBeVisible();
    await expect
      .poll(async () => (await recursosDaFicha(page.request, personagemId)).pd)
      .toBe(antesDeInvestigar.pd);
    await fecharResultado(page);

    // 7. Destrancar com um palpite errado em cada número (a senha vem da tela do mestre).
    const errado = senha.map((n) => (n === 4 ? 1 : 4));
    await cartao.getByLabel('Número 1 da senha').selectOption(String(errado[0]));
    await cartao.getByLabel('Número 2 da senha').selectOption(String(errado[1]));
    await cartao.getByRole('button', { name: 'Tentar' }).click();
    await expect(palpites(cartao)).toHaveCount(1);
    for (const [i, valor] of errado.entries()) {
      const dica = valor < (senha[i] as number) ? 'baixo' : 'alto';
      await expect(palpites(cartao).first().locator('.fechadura-dica').nth(i)).toHaveAttribute(
        'aria-label',
        `${String(valor)}: ${dica}`,
      );
    }
    //    O mestre vê o mesmo histórico na tela dele.
    await expect(palpites(cartaoMestre)).toHaveCount(1);
    expect(await palpites(cartaoMestre).allInnerTexts()).toEqual(
      await palpites(cartao).allInnerTexts(),
    );

    // 8. Esgota as 6 tentativas; a 7ª emperra. Destrancar some e Arrombar continua.
    for (let n = 2; n <= 6; n++) {
      await cartao.getByRole('button', { name: 'Tentar' }).click();
      await expect(palpites(cartao)).toHaveCount(n);
    }
    await expect(cartao.getByText('A próxima tentativa emperra a tranca.')).toBeVisible();
    await cartao.getByRole('button', { name: 'Tentar' }).click();
    await expect(cartao.locator('.tag', { hasText: /^Emperrada$/ })).toBeVisible();
    await expect(cartao.getByRole('button', { name: 'Tentar' })).toHaveCount(0);
    await expect(cartaoMestre.locator('.tag', { hasText: /^Emperrada$/ })).toBeVisible();
    const arrombar = cartao.getByRole('button', { name: /^Arrombar/ });
    await expect(arrombar).toBeEnabled();

    // 9. Arrombar com Luta: Físico 4 + Luta 4 = 8 contra DT 6, soma o RA (4) até a PA 6.
    //    Duas tentativas, 1 PV cada; na segunda, a tranca abre para os dois.
    const antesDoArrombar = await recursosDaFicha(page.request, personagemId);
    await viciarDados(apiMestre, [
      { valor: 4, faces: 8 },
      { valor: 4, faces: 8 },
    ]);
    await arrombar.click();
    await expect(cartao.getByText('Força acumulada: 4. Cada sucesso soma o RA.')).toBeVisible();
    await expect(cartaoMestre.getByText('Arrombar: 4/6 PA')).toBeVisible();
    await fecharResultado(page);
    await viciarDados(apiMestre, [
      { valor: 4, faces: 8 },
      { valor: 4, faces: 8 },
    ]);
    await arrombar.click();
    await expect(cartao.locator('.tag', { hasText: /^Aberta$/ })).toBeVisible();
    await expect(cartaoMestre.locator('.tag', { hasText: /^Aberta$/ })).toBeVisible();
    await expect
      .poll(async () => (await recursosDaFicha(page.request, personagemId)).pv)
      .toBe(antesDoArrombar.pv - 2);

    // 10. Segredos: o jogador recebeu a jornada ao vivo, mas nunca a senha, as DTs, a PA nem o
    //     contexto do mestre, nem a informação que ninguém descobriu.
    const tudo = trafego.join('\n');
    expect(tudo).toContain('"poi.infoRevealed"');
    expect(tudo).toContain('"poi.lockChanged"');
    for (const proibido of [
      '"senha":',
      '"nivel":',
      '"dt":',
      '"pa":',
      '"arrombar":',
      '"contextoMestre":',
      SEGREDO_DO_MESTRE,
      INFO_PESQUISA_6,
    ]) {
      expect(tudo, `vazou para o jogador: ${proibido}`).not.toContain(proibido);
    }
  } finally {
    await ctxMestre.close();
  }
});
