import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { esquemaFichaOp2, fichaDoDavi, fichaNova, type FichaOp2 } from '@membrana/shared';
import {
  abrir,
  detalhe,
  endereco,
  json,
  personagem,
  servidor,
  type Chamada,
} from '../../teste/apoio.tsx';

/** O dado marcado num atributo ou perícia (a fileira d4…d12). */
function dadoDe(rotulo: string): string | undefined {
  const grupo = screen.getByRole('radiogroup', { name: rotulo });
  return within(grupo)
    .getAllByRole<HTMLInputElement>('radio')
    .find((r) => r.checked)?.value;
}

/** Escolhe o dado de um atributo ou perícia. */
function escolherDado(rotulo: string, dado: string) {
  const grupo = screen.getByRole('radiogroup', { name: rotulo });
  fireEvent.click(within(grupo).getByRole('radio', { name: dado }));
}
import { fichaDoRascunho, RASCUNHO_VAZIO } from '../Criar/rascunho.ts';
import { contarMudancas, daForm, errosDaFicha, paraForm } from './Edicao.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const salvarFicha = () => screen.getByRole('button', { name: 'Criar personagem' });

describe('Ficha em branco', () => {
  it('abre em edição com os valores de partida e o nível do caso', async () => {
    servidor({
      'GET /api/campanhas/cmp_1': json(200, { campanha: detalhe({ nivelInicial: 3 }) }),
    });
    abrir('/personagens/novo/ficha?caso=cmp_1');

    expect(await screen.findByText('Ficha em branco')).toBeDefined();
    expect(screen.getByLabelText<HTMLInputElement>('Nível').value).toBe('3');
    expect(dadoDe('Físico')).toBe('d4');
    expect(dadoDe('Luta')).toBe('d4');
    // Físico d4: PV 12 e PD 16 no nível 1; os +2 dos níveis 2 e 3 vão para o PD até a escolha.
    expect(screen.getByLabelText<HTMLInputElement>('PV máximo').value).toBe('12');
    expect(screen.getByLabelText<HTMLInputElement>('PD máximo').value).toBe('20');
    expect(screen.getByText('O Sinal de Santa Ermida')).toBeDefined();
  });

  it('os +2 de cada nível vão para o PV ou o PD, à escolha, e o recalcular usa a escolha', async () => {
    servidor({
      'GET /api/campanhas/cmp_1': json(200, { campanha: detalhe({ nivelInicial: 3 }) }),
    });
    abrir('/personagens/novo/ficha?caso=cmp_1');
    await screen.findByText('Ficha em branco');

    fireEvent.change(screen.getByLabelText('Níveis com +2 em PV'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Recalcular pelos atributos' }));
    expect(screen.getByLabelText<HTMLInputElement>('PV máximo').value).toBe('16');
    expect(screen.getByLabelText<HTMLInputElement>('PD máximo').value).toBe('16');

    // Escolha a mais que os níveis é erro no campo.
    fireEvent.change(screen.getByLabelText('Níveis com +2 em PV'), { target: { value: '3' } });
    expect(
      await screen.findByText('Os níveis com +2 em PV não podem passar dos níveis acima do 1.'),
    ).toBeDefined();
    fireEvent.change(screen.getByLabelText('Nível'), { target: { value: '1' } });
    // Baixou o nível com escolha feita: o campo fica, com o erro, até voltar a 0.
    expect(screen.getByLabelText('Níveis com +2 em PV')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Níveis com +2 em PV'), { target: { value: '0' } });
    expect(screen.queryByLabelText('Níveis com +2 em PV')).toBeNull();
  });

  it('avisos RF-09 iguais aos da criação, sem bloquear', async () => {
    const chamadas = servidor({
      'POST /api/personagens': (c: Chamada) =>
        json(201, { personagem: { id: 'chr_1', ficha: (c.corpo as { ficha: FichaOp2 }).ficha } }),
      'GET /api/me/personagens': json(200, { personagens: [] }),
      'GET /api/campanhas': json(200, { campanhas: [] }),
    });
    abrir('/personagens/novo/ficha');
    await screen.findByText('Ficha em branco');

    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Rui Batista' } });
    escolherDado('Mente', 'd12');
    expect(screen.getByText('Mente d12 passa do limite da criação (d10).')).toBeDefined();
    expect(screen.getByText('1 aviso', { exact: false })).toBeDefined();

    fireEvent.click(salvarFicha());

    await waitFor(() => {
      expect(chamadas.some((c) => c.metodo === 'POST')).toBe(true);
    });
    const post = chamadas.find((c) => c.metodo === 'POST');
    expect(post?.corpo).toMatchObject({
      sistemaId: 'sys_op2',
      ficha: { nome: 'Rui Batista', atributos: { mente: 'd12' } },
    });
    await waitFor(() => {
      expect(endereco()).toBe('/personagens');
    });
  });

  it('erro bloqueia salvar, aparece no campo e leva o foco para ele', async () => {
    const chamadas = servidor();
    abrir('/personagens/novo/ficha');
    await screen.findByText('Ficha em branco');
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Rui' } });
    fireEvent.change(screen.getByLabelText('PV atual'), { target: { value: '50' } });

    fireEvent.click(salvarFicha());

    expect(await screen.findByText('O PV não pode passar do máximo.')).toBeDefined();
    expect(screen.getByText('Corrija 1 campo para salvar.')).toBeDefined();
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByLabelText('PV atual'));
    });
    expect(chamadas.some((c) => c.metodo === 'POST')).toBe(false);
  });

  it('criar pela ficha em branco gera a mesma estrutura da criação guiada', () => {
    const emBranco = daForm(paraForm(fichaNova({ nivel: 1 })));
    const guiada = fichaDoRascunho({ ...RASCUNHO_VAZIO, perfil: 'executor', nome: 'X' }, 1);

    expect(Object.keys(emBranco).sort()).toEqual(Object.keys(guiada).sort());
    expect(Object.keys(emBranco.pericias).sort()).toEqual(Object.keys(guiada.pericias).sort());
    expect(esquemaFichaOp2.safeParse({ ...emBranco, nome: 'X' }).success).toBe(true);
  });
});

/** Abre a ficha do Davi e entra no modo de edição. */
async function editarDavi() {
  fireEvent.click(await screen.findByRole('button', { name: 'Editar ficha' }));
  return screen.findByText('Editando a ficha de Davi');
}

describe('Edição de uma ficha salva', () => {
  it('Salvar envia, volta para a ficha com o valor novo e avisa', async () => {
    const davi = personagem();
    const chamadas = servidor({
      'GET /api/personagens/chr_davi': json(200, { personagem: davi }),
      'GET /api/campanhas/cmp_1': json(200, { campanha: detalhe() }),
      'PUT /api/personagens/chr_davi': (c: Chamada) =>
        json(200, {
          personagem: {
            ...davi,
            ficha: (c.corpo as { ficha: FichaOp2 }).ficha,
            atualizadoEm: '2026-11-24T12:00:00.000Z',
          },
        }),
    });
    abrir('/personagens/chr_davi/ficha');

    expect(await editarDavi()).toBeDefined();
    fireEvent.change(screen.getByLabelText('PV atual'), { target: { value: '7' } });
    expect(screen.getByText(/^1 mudança/)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Salvar ficha' }));

    await waitFor(() => {
      expect(chamadas.find((c) => c.metodo === 'PUT')?.corpo).toMatchObject({ ficha: { pv: 7 } });
    });
    expect(await screen.findByText('Ficha salva')).toBeDefined();
    expect(screen.queryByText('Editando a ficha de Davi')).toBeNull();
    expect(screen.getByRole('group', { name: 'PV: 7 de 17' })).toBeDefined();
  });

  it('rituais: o NEX libera o círculo; marcar salva e a ficha mostra o ritual', async () => {
    const davi = personagem();
    const chamadas = servidor({
      'GET /api/personagens/chr_davi': json(200, { personagem: davi }),
      'GET /api/campanhas/cmp_1': json(200, { campanha: detalhe() }),
      'PUT /api/personagens/chr_davi': (c: Chamada) =>
        json(200, {
          personagem: {
            ...davi,
            ficha: (c.corpo as { ficha: FichaOp2 }).ficha,
            atualizadoEm: '2026-11-24T12:00:00.000Z',
          },
        }),
    });
    abrir('/personagens/chr_davi/ficha');
    await editarDavi();
    expect(screen.getByText('Sem NEX, o personagem ainda não conhece rituais.')).toBeDefined();
    fireEvent.change(screen.getByLabelText('NEX'), { target: { value: '1' } });
    // NEX 1: só o 1º círculo.
    expect(screen.queryByRole('checkbox', { name: /Localização/ })).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: /Compreensão paranormal/ }));
    expect(screen.getByText('1 de 6')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar ficha' }));
    await waitFor(() => {
      expect(chamadas.find((c) => c.metodo === 'PUT')?.corpo).toMatchObject({
        ficha: { nex: 1, rituais: ['compreensao-paranormal'] },
      });
    });
    const cartao = await screen.findByLabelText('Rituais');
    expect(within(cartao).getByText('Compreensão paranormal')).toBeDefined();
  });

  it('caminho de perfil: só os do perfil, com as habilidades do nível; trocar de perfil limpa', async () => {
    const davi = personagem();
    const chamadas = servidor({
      'GET /api/personagens/chr_davi': json(200, { personagem: davi }),
      'GET /api/campanhas/cmp_1': json(200, { campanha: detalhe() }),
      'PUT /api/personagens/chr_davi': (c: Chamada) =>
        json(200, {
          personagem: {
            ...davi,
            ficha: (c.corpo as { ficha: FichaOp2 }).ficha,
            atualizadoEm: '2026-11-24T12:00:00.000Z',
          },
        }),
    });
    abrir('/personagens/chr_davi/ficha');
    await editarDavi();
    const campo = screen.getByLabelText('Caminho de perfil');
    // Nível 2: a opção Caminho só vem no nível 4.
    expect(campo).toHaveProperty('disabled', true);

    fireEvent.change(screen.getByLabelText('Nível'), { target: { value: '7' } });
    expect(
      within(campo)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual([
      'Nenhum',
      'Insistente: quem não desiste.',
      'Aniquilador: uma arma, levada ao limite.',
      'Tropa de choque: o escudo do grupo.',
    ]);
    fireEvent.change(campo, { target: { value: 'insistente' } });
    expect(screen.getByText(/Insistência\./)).toBeDefined();
    expect(screen.getByText(/Ímpeto transbordante\./)).toBeDefined();
    expect(screen.queryByText(/Imparável\./)).toBeNull();

    fireEvent.change(screen.getByLabelText('Perfil'), { target: { value: 'vigilante' } });
    expect(screen.getByLabelText<HTMLSelectElement>('Caminho de perfil').value).toBe('');
    fireEvent.change(screen.getByLabelText('Perfil'), { target: { value: 'executor' } });
    fireEvent.change(screen.getByLabelText('Caminho de perfil'), {
      target: { value: 'insistente' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Salvar ficha' }));
    await waitFor(() => {
      expect(chamadas.find((c) => c.metodo === 'PUT')?.corpo).toMatchObject({
        ficha: { nivel: 7, caminho: 'insistente' },
      });
    });
  });

  it('Cancelar volta exatamente ao estado salvo, sem enviar nada', async () => {
    const chamadas = servidor({
      'GET /api/personagens/chr_davi': json(200, { personagem: personagem() }),
    });
    abrir('/personagens/chr_davi/ficha');
    await editarDavi();

    fireEvent.change(screen.getByLabelText('PV atual'), { target: { value: '3' } });
    escolherDado('Mente', 'd10');
    expect(screen.getByText(/^2 mudanças/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(await screen.findByRole('group', { name: 'PV: 17 de 17' })).toBeDefined();
    await editarDavi();
    expect(screen.getByLabelText<HTMLInputElement>('PV atual').value).toBe('17');
    expect(dadoDe('Mente')).toBe('d6');
    expect(screen.getByText(/^0 mudanças/)).toBeDefined();
    expect(chamadas.some((c) => c.metodo === 'PUT')).toBe(false);
  });

  it('erro bloqueia salvar, aparece no campo e leva o foco; testes ficam pausados', async () => {
    const chamadas = servidor({
      'GET /api/personagens/chr_davi': json(200, { personagem: personagem() }),
    });
    abrir('/personagens/chr_davi/ficha');
    await editarDavi();
    expect(screen.getByText(/Os testes ficam pausados/)).toBeDefined();
    expect(screen.queryByRole('button', { name: /^Testar / })).toBeNull();

    fireEvent.change(screen.getByLabelText('PV atual'), { target: { value: '50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar ficha' }));

    expect(await screen.findByText('O PV não pode passar do máximo.')).toBeDefined();
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByLabelText('PV atual'));
    });
    expect(chamadas.some((c) => c.metodo === 'PUT')).toBe(false);
  });

  it('erro do servidor aparece no campo, com o foco nele', async () => {
    servidor({
      'GET /api/personagens/chr_davi': json(200, { personagem: personagem() }),
      'PUT /api/personagens/chr_davi': json(422, {
        erro: {
          codigo: 'FICHA_INVALIDA',
          mensagem: 'A ficha tem campos inválidos.',
          campos: { 'ficha.origem': 'Origem recusada pelo servidor.' },
        },
      }),
    });
    abrir('/personagens/chr_davi/ficha');
    await editarDavi();

    fireEvent.click(screen.getByRole('button', { name: 'Salvar ficha' }));

    expect(await screen.findByText('Origem recusada pelo servidor.')).toBeDefined();
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByLabelText('Origem'));
    });
    fireEvent.change(screen.getByLabelText('Origem'), { target: { value: 'Outra' } });
    expect(screen.queryByText('Origem recusada pelo servidor.')).toBeNull();
  });
});

describe('funções da edição', () => {
  it('conta as mudanças campo a campo', () => {
    const salvo = paraForm(fichaDoDavi());
    const atual = {
      ...salvo,
      pv: '3',
      atributos: { ...salvo.atributos, mente: 'd8' as const },
      pericias: { ...salvo.pericias, luta: 'd10' as const, vigor: 'd8' as const },
    };
    expect(contarMudancas(salvo, salvo)).toBe(0);
    expect(contarMudancas(atual, salvo)).toBe(4);
  });

  it('número vazio é erro; idade vazia é "sem idade"', () => {
    const f = { ...paraForm(fichaDoDavi()), pvMax: '', idade: '' };
    expect(errosDaFicha(f)).toHaveProperty('pvMax');
    expect(daForm(f).idade).toBeNull();
  });
});

describe('Esgotamento mental na ficha (Cap. 4)', () => {
  it('com o PD abaixo da metade, a ficha mostra o d12 que vale; acima, nada', async () => {
    servidor({
      'GET /api/personagens/chr_davi': json(200, {
        personagem: personagem({}, { pd: 4, pdMax: 13, esgotamento: 10 }),
      }),
      'GET /api/campanhas/cmp_1': json(200, { campanha: detalhe() }),
    });
    abrir('/personagens/chr_davi/ficha');
    expect(await screen.findByText('Sobrecarga')).toBeDefined();
    expect(screen.getByText(/Vale até o PD voltar à metade/)).toBeDefined();
    cleanup();
    servidor({
      'GET /api/personagens/chr_davi': json(200, {
        personagem: personagem({}, { pd: 10, pdMax: 13, esgotamento: 10 }),
      }),
      'GET /api/campanhas/cmp_1': json(200, { campanha: detalhe() }),
    });
    abrir('/personagens/chr_davi/ficha');
    await screen.findByRole('button', { name: 'Editar ficha' });
    expect(screen.queryByText(/Esgotamento mental \(d12/)).toBeNull();
  });
});

describe('Afinidade (Cap. 6)', () => {
  const ficaComAfinidade = (davi = personagem()) =>
    servidor({
      'GET /api/personagens/chr_davi': json(200, { personagem: davi }),
      'GET /api/campanhas/cmp_1': json(200, { campanha: detalhe() }),
      'PUT /api/personagens/chr_davi': (c: Chamada) =>
        json(200, {
          personagem: {
            ...davi,
            ficha: (c.corpo as { ficha: FichaOp2 }).ficha,
            atualizadoEm: '2026-11-24T12:00:00.000Z',
          },
        }),
    });

  it('só com NEX 3; escolhida, aparece no topo e o cartão arma +1 passo em Ocultismo', async () => {
    const chamadas = ficaComAfinidade();
    abrir('/personagens/chr_davi/ficha');
    await editarDavi();
    const afinidade = screen.getByLabelText<HTMLSelectElement>('Afinidade');
    expect(afinidade.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('NEX'), { target: { value: '3' } });
    expect(afinidade.disabled).toBe(false);
    fireEvent.change(afinidade, { target: { value: 'sangue' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar ficha' }));
    await waitFor(() => {
      expect(chamadas.find((c) => c.metodo === 'PUT')?.corpo).toMatchObject({
        ficha: { nex: 3, afinidade: 'sangue' },
      });
    });
    expect(await screen.findByText('Afinidade: Sangue')).toBeDefined();
    const cartao = screen.getByLabelText('Afinidade');
    expect(within(cartao).getByText(/Rituais de Morte: \+1 PD/)).toBeDefined();
    const armar = within(cartao).getByRole('button', {
      name: '+1 passo em Ocultismo sobre Sangue',
    });
    fireEvent.click(armar);
    expect(armar.getAttribute('aria-pressed')).toBe('true');
    expect(armar.textContent).toContain('Afinidade no próximo Ocultismo');
  });

  it('permanente: o jogador não troca; o mestre troca', async () => {
    const comAfinidade = personagem({}, { nex: 3, afinidade: 'morte' });
    ficaComAfinidade(comAfinidade);
    abrir('/personagens/chr_davi/ficha');
    await editarDavi();
    expect(screen.getByLabelText<HTMLSelectElement>('Afinidade').disabled).toBe(true);
    expect(screen.getByText('Permanente (Cap. 6): só o mestre do caso troca.')).toBeDefined();
    cleanup();
    servidor({
      'GET /api/personagens/chr_davi': json(200, { personagem: comAfinidade }),
      'GET /api/campanhas/cmp_1': json(200, { campanha: detalhe({ papel: 'mestre' }) }),
    });
    abrir('/personagens/chr_davi/ficha');
    await editarDavi();
    expect(screen.getByLabelText<HTMLSelectElement>('Afinidade').disabled).toBe(false);
  });
});

describe('Caminho paranormal (Cap. 5)', () => {
  it('só com NEX 2; os passos seguem o NEX, e o cartão mostra cada passo e arma a Mente sã', async () => {
    const davi = personagem();
    const chamadas = servidor({
      'GET /api/personagens/chr_davi': json(200, { personagem: davi }),
      'GET /api/campanhas/cmp_1': json(200, { campanha: detalhe() }),
      'PUT /api/personagens/chr_davi': (c: Chamada) =>
        json(200, {
          personagem: {
            ...davi,
            ficha: (c.corpo as { ficha: FichaOp2 }).ficha,
            atualizadoEm: '2026-11-24T12:00:00.000Z',
          },
        }),
    });
    abrir('/personagens/chr_davi/ficha');
    await editarDavi();
    const caminho = screen.getByLabelText<HTMLSelectElement>('Caminho paranormal');
    expect(caminho.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('NEX'), { target: { value: '2' } });
    fireEvent.change(caminho, { target: { value: 'intuitivo' } });
    fireEvent.change(screen.getByLabelText('Passos do caminho paranormal'), {
      target: { value: '2' },
    });
    expect(screen.getByText('O 2º passo do caminho paranormal exige NEX 4.')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Passos do caminho paranormal'), {
      target: { value: '1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar ficha' }));
    await waitFor(() => {
      expect(chamadas.find((c) => c.metodo === 'PUT')?.corpo).toMatchObject({
        ficha: { nex: 2, caminhoParanormal: 'intuitivo', passosParanormais: 1 },
      });
    });
    const cartao = await screen.findByLabelText('Caminho paranormal');
    expect(within(cartao).getByText(/1º passo \(NEX 2\) · Mente sã/)).toBeDefined();
    const armar = within(cartao).getByRole('button', { name: '+1 passo em Disciplina (Mente sã)' });
    fireEvent.click(armar);
    expect(armar.getAttribute('aria-pressed')).toBe('true');
  });
});

describe('Poderes paranormais (Cap. 6)', () => {
  it('o II exige o I, o III exige NEX 3; tirar o I tira os de cima; o cartão mostra o custo', async () => {
    const davi = personagem();
    const chamadas = servidor({
      'GET /api/personagens/chr_davi': json(200, { personagem: davi }),
      'GET /api/campanhas/cmp_1': json(200, { campanha: detalhe() }),
      'PUT /api/personagens/chr_davi': (c: Chamada) =>
        json(200, {
          personagem: {
            ...davi,
            ficha: (c.corpo as { ficha: FichaOp2 }).ficha,
            atualizadoEm: '2026-11-24T12:00:00.000Z',
          },
        }),
    });
    abrir('/personagens/chr_davi/ficha');
    await editarDavi();
    const caixa = (nome: RegExp) => screen.getByRole<HTMLInputElement>('checkbox', { name: nome });
    expect(caixa(/Fúria rubra/).disabled).toBe(true);
    fireEvent.click(caixa(/Pele de cicatriz/));
    fireEvent.click(caixa(/Fúria rubra/));
    expect(caixa(/Banquete/).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('NEX'), { target: { value: '3' } });
    fireEvent.click(caixa(/Banquete/));
    fireEvent.click(caixa(/Pele de cicatriz/));
    expect(caixa(/Fúria rubra/).checked).toBe(false);
    expect(caixa(/Banquete/).checked).toBe(false);
    fireEvent.click(caixa(/Faísca/));
    fireEvent.click(screen.getByRole('button', { name: 'Salvar ficha' }));
    await waitFor(() => {
      expect(chamadas.find((c) => c.metodo === 'PUT')?.corpo).toMatchObject({
        ficha: { nex: 3, poderes: ['faisca'] },
      });
    });
    const cartao = await screen.findByLabelText('Poderes paranormais');
    expect(within(cartao).getByText(/Faísca \(Ação \+ 1 PD\)/)).toBeDefined();
  });
});

describe('Casca grossa (Tropa de choque, Cap. 5)', () => {
  it('o recalcular soma +4 PV no nível 4 e +1 por nível acima', async () => {
    servidor({
      'GET /api/personagens/chr_davi': json(200, { personagem: personagem() }),
      'GET /api/campanhas/cmp_1': json(200, { campanha: detalhe() }),
    });
    abrir('/personagens/chr_davi/ficha');
    await editarDavi();
    const pvMaximo = () => screen.getByLabelText<HTMLInputElement>('PV máximo').value;
    const recalcular = () => {
      fireEvent.click(screen.getByRole('button', { name: 'Recalcular pelos atributos' }));
    };

    // Físico d8: PV 16 de base; os +2 dos níveis vão para o PD.
    fireEvent.change(screen.getByLabelText('Nível'), { target: { value: '5' } });
    recalcular();
    expect(pvMaximo()).toBe('16');

    fireEvent.change(screen.getByLabelText('Caminho de perfil'), {
      target: { value: 'tropa-de-choque' },
    });
    recalcular();
    expect(pvMaximo()).toBe('21');

    fireEvent.change(screen.getByLabelText('Caminho de perfil'), {
      target: { value: 'insistente' },
    });
    recalcular();
    expect(pvMaximo()).toBe('16');
  });
});
