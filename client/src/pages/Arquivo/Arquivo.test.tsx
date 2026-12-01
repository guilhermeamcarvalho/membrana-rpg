import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { abrir, json, personagem, servidor } from '../../teste/apoio.tsx';

afterEach(() => {
  cleanup();
});

const DAVI = personagem();
const RUI = personagem(
  { id: 'chr_rui', emUso: false, campanhaId: null, campanha: null },
  { nome: 'Rui Batista' },
);

function montar(lista = [DAVI, RUI]) {
  servidor({
    'GET /api/me/personagens': json(200, { personagens: lista }),
    'GET /api/campanhas': json(200, { campanhas: [] }),
  });
  abrir('/arquivo');
}

const secoes = () => screen.getByRole('navigation', { name: 'Seções do Arquivo' });
const lista = () => screen.getByRole('list', { name: /^Entradas de/ });
const busca = () => screen.getByRole('searchbox', { name: 'Buscar no Arquivo' });

describe('Arquivo (#55)', () => {
  it('abre em Testes e dados, com as seis seções e o detalhe da primeira entrada', async () => {
    montar();
    expect(await screen.findByRole('heading', { name: 'Arquivo', level: 1 })).toBeDefined();
    expect(within(secoes()).getAllByRole('button')).toHaveLength(6);
    expect(
      within(secoes())
        .getByRole('button', { name: /Testes e dados/ })
        .getAttribute('aria-current'),
    ).toBe('true');
    expect(screen.getByRole('heading', { name: 'Como funciona um teste', level: 2 })).toBeDefined();
  });

  it('os itens saíram do Arquivo: ficam só no Escudo do mestre', async () => {
    montar();
    fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'lanterna' } });
    expect(screen.getByText('0 resultados')).toBeDefined();
    expect(within(secoes()).queryByRole('button', { name: /Itens/ })).toBeNull();
  });

  it('escolher uma entrada mostra o detalhe em papel', async () => {
    montar();
    fireEvent.change(await screen.findByRole('searchbox'), {
      target: { value: 'sombra rastejante' },
    });
    fireEvent.click(within(lista()).getByRole('button', { name: /Sombra rastejante/ }));
    expect(screen.getByRole('article', { name: 'Sombra rastejante' })).toBeDefined();
  });

  it('os filtros são as categorias da seção', async () => {
    montar();
    await screen.findByRole('navigation', { name: 'Seções do Arquivo' });
    fireEvent.click(within(secoes()).getByRole('button', { name: /Ameaças/ }));
    const filtros = screen.getByRole('group', { name: 'Filtrar por categoria' });
    expect(
      within(filtros)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Todos', 'Pessoa', 'Criatura', 'Fenômeno']);

    fireEvent.click(within(filtros).getByRole('button', { name: 'Criatura' }));
    expect(
      within(filtros).getByRole('button', { name: 'Criatura' }).getAttribute('aria-pressed'),
    ).toBe('true');
    const nomes = within(lista())
      .getAllByRole('button')
      .map((b) => b.querySelector('b')?.textContent);
    expect(nomes).toContain('Sombra rastejante');
    expect(nomes).not.toContain('Vigia do culto');
  });

  it('busca sem resultado avisa', async () => {
    montar();
    fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'zzzz' } });
    expect(screen.getByText('0 resultados')).toBeDefined();
    expect(screen.getByText('Nada encontrado')).toBeDefined();
    expect(busca()).toBeDefined();
  });

  it('a busca ignora acentos', async () => {
    montar();
    fireEvent.change(await screen.findByRole('searchbox'), { target: { value: 'percepcao' } });
    expect(within(secoes()).getByRole('button', { name: /As 20 perícias/ }).textContent).toMatch(
      /1$/,
    );
  });
});
