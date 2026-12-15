import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { FichaOp2, ItemDoMestre, PersonagemNaMesa } from '@membrana/shared';
import { json, personagem, servidor } from '../../teste/apoio.tsx';
import { ToastProvider } from '../../ui/index.ts';
import { ItensDoEscudo } from './Itens.tsx';

afterEach(cleanup);

const DAVI = personagem();
const NO_CASO: PersonagemNaMesa[] = [
  { id: DAVI.id, donoId: DAVI.donoId, nome: DAVI.ficha.nome, perfil: 'executor' },
];
const FACAO: ItemDoMestre = {
  id: 'itm_1',
  nome: 'Facão',
  categoria: 'Armas',
  espacos: 1,
  descricao: 'Corta mato e gente.',
  dados: [
    { rotulo: 'Teste', expressao: 'd8' },
    { rotulo: 'Dano', expressao: 'RA+2' },
  ],
  acoes: [
    { tipo: 'atacar', nome: 'Golpe', pericia: 'luta', alcance: 'corpo-a-corpo', dano: 'RA+2' },
  ],
  criadoEm: '2026-12-01T10:00:00.000Z',
};
const LANTERNA: ItemDoMestre = {
  espacos: 1,
  criadoEm: FACAO.criadoEm,
  id: 'itm_2',
  nome: 'Lanterna tática',
  categoria: 'Luz',
  descricao: '',
  dados: [],
};
const AMULETO: ItemDoMestre = { ...LANTERNA, id: 'itm_3', nome: 'Amuleto', categoria: '' };

function montar(rotas: Parameters<typeof servidor>[0] = {}, meus: ItemDoMestre[] = []) {
  const chamadas = servidor({
    'GET /api/me/itens': json(200, { itens: meus }),
    'GET /api/personagens/chr_davi': json(200, { personagem: DAVI }),
    ...rotas,
  });
  render(
    <ToastProvider>
      <ItensDoEscudo personagens={NO_CASO} />
    </ToastProvider>,
  );
  return chamadas;
}

const secao = () => screen.getByRole('region', { name: 'Meus itens' });
const categoria = () =>
  within(secao()).findByRole<HTMLSelectElement>('combobox', { name: 'Categoria para consultar' });

describe('itens no Escudo do mestre', () => {
  it('mostra uma categoria por vez, escolhida na lista, e todas de uma vez', async () => {
    montar({}, [LANTERNA, AMULETO, FACAO]);
    const seletor = await categoria();
    // Em ordem alfabética, "Outros" (sem categoria) no fim, e a opção de ver todas.
    expect([...seletor.options].map((o) => o.textContent)).toEqual([
      'Armas (1)',
      'Luz (1)',
      'Outros (1)',
      'Todas as categorias (3)',
    ]);
    // Começa na primeira: só os itens dela.
    expect(within(secao()).getByText('Facão')).toBeDefined();
    expect(within(secao()).queryByText('Lanterna tática')).toBeNull();

    fireEvent.change(seletor, { target: { value: 'Luz' } });
    expect(within(secao()).getByText('Lanterna tática')).toBeDefined();
    expect(within(secao()).queryByText('Facão')).toBeNull();

    // Todas: separadas por categoria.
    fireEvent.change(seletor, { target: { value: '__todas__' } });
    expect(
      within(secao())
        .getAllByRole('region')
        .map((g) => g.getAttribute('aria-label')),
    ).toEqual(['Armas', 'Luz', 'Outros']);
    fireEvent.change(within(secao()).getByRole('searchbox', { name: 'Buscar nos meus itens' }), {
      target: { value: 'facao' },
    });
    expect(
      within(secao())
        .getAllByRole('region')
        .map((g) => g.getAttribute('aria-label')),
    ).toEqual(['Armas']);
  });

  it('cadastra num modal, com categoria nova e dados ligados ao item', async () => {
    const corpos: unknown[] = [];
    const corda: ItemDoMestre = {
      ...LANTERNA,
      id: 'itm_9',
      nome: 'Corda',
      categoria: 'Ferramentas',
    };
    let salvos: ItemDoMestre[] = [corda];
    montar({
      // A lista do servidor já tem o item salvo: vale mesmo se ela for buscada de novo.
      'GET /api/me/itens': () => json(200, { itens: salvos }),
      'POST /api/me/itens': (c) => {
        corpos.push(c.corpo);
        salvos = [corda, FACAO];
        return json(201, { item: FACAO });
      },
    });
    await categoria();
    fireEvent.click(within(secao()).getByRole('button', { name: 'Novo item' }));
    const modal = await screen.findByRole('dialog', { name: 'Novo item' });

    // A categoria é uma lista com as que existem, e cria uma nova no mesmo lugar.
    const campo = within(modal).getByLabelText<HTMLSelectElement>('Categoria');
    const opcoes = [...campo.options].map((o) => o.textContent);
    expect(opcoes).toContain('Ferramentas');
    expect(opcoes.at(-1)).toBe('+ Nova categoria…');
    fireEvent.change(campo, { target: { value: '__nova__' } });
    fireEvent.change(within(modal).getByLabelText('Nova categoria'), {
      target: { value: 'Armas' },
    });

    fireEvent.change(within(modal).getByLabelText('Nome'), { target: { value: 'Facão' } });
    fireEvent.click(within(modal).getByRole('button', { name: 'Adicionar dado' }));
    fireEvent.click(within(modal).getByRole('button', { name: 'Adicionar dado' }));
    // O primeiro dado já vem como o do teste; o segundo, como o do dano.
    expect(within(modal).getByLabelText<HTMLInputElement>('Para que serve o dado 1').value).toBe(
      'Teste',
    );
    expect(within(modal).getByLabelText<HTMLInputElement>('Para que serve o dado 2').value).toBe(
      'Dano',
    );
    fireEvent.change(within(modal).getByLabelText('Dado 1'), { target: { value: 'd8' } });
    fireEvent.change(within(modal).getByLabelText('Dado 2'), { target: { value: 'RA+2' } });
    fireEvent.click(within(modal).getByRole('button', { name: 'Salvar item' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Novo item' })).toBeNull();
    });
    expect(corpos).toEqual([
      {
        nome: 'Facão',
        categoria: 'Armas',
        espacos: 1,
        descricao: '',
        dados: [
          { rotulo: 'Teste', expressao: 'd8' },
          { rotulo: 'Dano', expressao: 'RA+2' },
        ],
      },
    ]);
    // A lista passa para a categoria do item salvo, e ele aparece na hora.
    expect((await categoria()).value).toBe('Armas');
    expect(await within(secao()).findByText('Teste d8')).toBeDefined();
  });

  it('o erro do servidor aparece no modal, embaixo do dado errado', async () => {
    montar({
      'POST /api/me/itens': json(400, {
        erro: {
          codigo: 'DADOS_INVALIDOS',
          mensagem: 'Confira os campos destacados.',
          campos: { 'dados.0.expressao': 'Use um dado (d8, 2d6+1)…' },
        },
      }),
    });
    fireEvent.click(within(secao()).getByRole('button', { name: 'Novo item' }));
    const modal = await screen.findByRole('dialog', { name: 'Novo item' });
    fireEvent.change(within(modal).getByLabelText('Nome'), { target: { value: 'Facão' } });
    fireEvent.click(within(modal).getByRole('button', { name: 'Adicionar dado' }));
    fireEvent.change(within(modal).getByLabelText('Dado 1'), { target: { value: 'muito' } });
    fireEvent.click(within(modal).getByRole('button', { name: 'Salvar item' }));
    expect((await within(modal).findByRole('alert')).textContent).toBe('Use um dado (d8, 2d6+1)…');
  });

  it('edita no modal e exclui com confirmação', async () => {
    const corpos: unknown[] = [];
    montar(
      {
        'PUT /api/me/itens/itm_1': (c) => {
          corpos.push(c.corpo);
          return json(200, { item: { ...FACAO, espacos: 2 } });
        },
        'DELETE /api/me/itens/itm_1': () => new Response(null, { status: 204 }),
      },
      [FACAO],
    );
    await categoria();
    expect(within(secao()).getByText('Dano RA+2')).toBeDefined();

    fireEvent.click(within(secao()).getByRole('button', { name: 'Editar Facão' }));
    const modal = await screen.findByRole('dialog', { name: 'Editar Facão' });
    expect(within(modal).getByLabelText<HTMLSelectElement>('Categoria').value).toBe('Armas');
    fireEvent.change(within(modal).getByLabelText('Espaços'), { target: { value: '2' } });
    fireEvent.click(within(modal).getByRole('button', { name: 'Salvar item' }));
    expect(await within(secao()).findByText('2 espaços · Armas')).toBeDefined();
    expect(corpos[0]).toMatchObject({ espacos: 2, dados: FACAO.dados });

    fireEvent.click(within(secao()).getByRole('button', { name: 'Excluir Facão' }));
    fireEvent.click(within(secao()).getByRole('button', { name: 'Confirmar a exclusão de Facão' }));
    expect(await within(secao()).findByText('Você ainda não cadastrou nenhum item.')).toBeDefined();
  });

  it('cadastra ações, cargas e passivo pelo bloco recolhido (issue 239)', async () => {
    const corpos: unknown[] = [];
    montar({
      'POST /api/me/itens': (c) => {
        corpos.push(c.corpo);
        return json(201, { item: FACAO });
      },
    });
    fireEvent.click(within(secao()).getByRole('button', { name: 'Novo item' }));
    const modal = await screen.findByRole('dialog', { name: 'Novo item' });
    fireEvent.change(within(modal).getByLabelText('Nome'), { target: { value: 'Pistola' } });

    fireEvent.click(within(modal).getByRole('button', { name: 'Adicionar ação' }));
    const acao = within(modal).getByRole('group', { name: 'Ação 1' });
    fireEvent.change(within(acao).getByLabelText('Nome da ação'), { target: { value: 'Tiro' } });
    fireEvent.change(within(acao).getByLabelText('Perícia'), { target: { value: 'pontaria' } });
    fireEvent.change(within(acao).getByLabelText('Alcance'), { target: { value: 'curto' } });
    fireEvent.change(within(acao).getByLabelText('Dano'), { target: { value: 'RA+3' } });
    fireEvent.click(within(acao).getByLabelText('Barulho'));
    fireEvent.click(within(modal).getByLabelText('Tem cargas (usos, munição)'));
    fireEvent.change(within(modal).getByLabelText('Máximo'), { target: { value: '6' } });
    fireEvent.change(within(modal).getByLabelText('Agora'), { target: { value: '6' } });
    fireEvent.change(within(modal).getByRole('combobox', { name: 'Recarga' }), {
      target: { value: 'municao' },
    });
    fireEvent.change(within(modal).getByLabelText('Proteção (redução de dano)'), {
      target: { value: '0' },
    });
    fireEvent.click(within(modal).getByRole('button', { name: 'Salvar item' }));

    await waitFor(() => {
      expect(corpos).toHaveLength(1);
    });
    expect(corpos[0]).toEqual({
      nome: 'Pistola',
      categoria: '',
      espacos: 1,
      descricao: '',
      dados: [],
      cargas: { atual: 6, maxima: 6, recarga: 'municao' },
      acoes: [
        {
          tipo: 'atacar',
          nome: 'Tiro',
          pericia: 'pontaria',
          alcance: 'curto',
          dano: 'RA+3',
          propriedades: ['barulho'],
        },
      ],
    });
  });

  it('o erro do servidor numa ação aparece no campo dela', async () => {
    montar({
      'POST /api/me/itens': json(400, {
        erro: {
          codigo: 'DADOS_INVALIDOS',
          mensagem: 'Confira os campos destacados.',
          campos: { 'acoes.0.dano': 'O dano de um ataque é RA ou RB, com bônus (RA+2).' },
        },
      }),
    });
    fireEvent.click(within(secao()).getByRole('button', { name: 'Novo item' }));
    const modal = await screen.findByRole('dialog', { name: 'Novo item' });
    fireEvent.change(within(modal).getByLabelText('Nome'), { target: { value: 'Clava' } });
    fireEvent.click(within(modal).getByRole('button', { name: 'Adicionar ação' }));
    fireEvent.change(within(modal).getByLabelText('Dano'), { target: { value: '2d6' } });
    fireEvent.click(within(modal).getByRole('button', { name: 'Salvar item' }));
    expect(
      await within(modal).findByText('O dano de um ataque é RA ou RB, com bônus (RA+2).'),
    ).toBeDefined();
  });

  it('entrega o item à ficha com os espaços e os dados dele, e desfaz', async () => {
    const enviados: FichaOp2[] = [];
    montar(
      {
        'PUT /api/personagens/chr_davi': (c) => {
          const { ficha } = c.corpo as { ficha: FichaOp2 };
          enviados.push(ficha);
          return json(200, { personagem: { ...DAVI, ficha } });
        },
      },
      [FACAO],
    );
    await categoria();
    fireEvent.click(within(secao()).getByRole('button', { name: 'Entregar Facão' }));
    expect(within(secao()).getByLabelText('Personagem que recebe Facão')).toBeDefined();
    fireEvent.click(await within(secao()).findByRole('button', { name: /^Entregar a / }));

    await waitFor(() => {
      expect(enviados).toHaveLength(1);
    });
    // O item vai inteiro: a descrição como está, com categoria, dados e ações (issue 239).
    expect(enviados[0]?.itens.at(-1)).toMatchObject({
      nome: 'Facão',
      espacos: 1,
      descricao: 'Corta mato e gente.',
      categoria: 'Armas',
      dados: FACAO.dados,
      acoes: FACAO.acoes,
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Desfazer' }));
    await waitFor(() => {
      expect(enviados).toHaveLength(2);
    });
    expect(enviados[1]?.itens).toHaveLength(DAVI.ficha.itens.length);
  });

  it('sem espaço no inventário, não entrega e diz por quê', async () => {
    const lotado = personagem(
      {},
      {
        atributos: { fisico: 'd4', mente: 'd6', emocao: 'd6' },
        itens: [{ id: 'i1', nome: 'Mochila cheia', descricao: '', espacos: 9 }],
      },
    );
    montar({ 'GET /api/personagens/chr_davi': json(200, { personagem: lotado }) }, [FACAO]);
    await categoria();
    fireEvent.click(within(secao()).getByRole('button', { name: 'Entregar Facão' }));
    const botao = await within(secao()).findByRole<HTMLButtonElement>('button', {
      name: /^Entregar a /,
    });
    expect(botao.disabled).toBe(true);
    expect(within(secao()).getByRole('alert').textContent).toMatch(/Sem espaço no inventário/);
  });
});
