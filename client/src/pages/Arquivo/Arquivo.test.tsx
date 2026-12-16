import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { abrir, endereco, json, personagem, servidor } from '../../teste/apoio.tsx';

afterEach(() => {
  cleanup();
});

const DAVI = personagem();
const RUI = personagem(
  { id: 'chr_rui', emUso: false, campanhaId: null, campanha: null },
  { nome: 'Rui Batista' },
);

function montar(lista = [DAVI, RUI], caminho = '/arquivo') {
  servidor({
    'GET /api/me/personagens': json(200, { personagens: lista }),
    'GET /api/campanhas': json(200, { campanhas: [] }),
  });
  abrir(caminho);
}

const secoes = () => screen.getByRole('navigation', { name: 'Seções do Arquivo' });
const lista = () => screen.getByRole('list', { name: /^Entradas de/ });
const busca = () => screen.getByRole('searchbox', { name: 'Buscar no Arquivo' });

describe('Arquivo (#55)', () => {
  it('abre em Como jogar, com as nove seções e o detalhe da primeira entrada', async () => {
    montar();
    expect(await screen.findByRole('heading', { name: 'Arquivo', level: 1 })).toBeDefined();
    expect(within(secoes()).getAllByRole('button')).toHaveLength(9);
    expect(
      within(secoes())
        .getByRole('button', { name: /Como jogar/ })
        .getAttribute('aria-current'),
    ).toBe('true');
    expect(screen.getByRole('heading', { name: 'O que é RPG', level: 2 })).toBeDefined();
  });

  it('o endereço abre a seção pedida', async () => {
    montar(undefined, '/arquivo?secao=testes-e-dados');
    await screen.findByRole('heading', { name: 'Arquivo', level: 1 });
    expect(
      within(secoes())
        .getByRole('button', { name: /Testes e dados/ })
        .getAttribute('aria-current'),
    ).toBe('true');
    expect(screen.getByRole('heading', { name: 'Como funciona um teste', level: 2 })).toBeDefined();
  });

  it('o endereço abre a entrada pedida, dentro da seção dela', async () => {
    montar(undefined, '/arquivo?secao=como-mestrar&entrada=pedir-testes');
    expect(await screen.findByRole('heading', { name: 'Pedir testes', level: 2 })).toBeDefined();
    expect(
      within(secoes())
        .getByRole('button', { name: /Como mestrar/ })
        .getAttribute('aria-current'),
    ).toBe('true');
  });

  it('seção ou entrada que não existe: abre no começo, sem quebrar', async () => {
    montar(undefined, '/arquivo?secao=nada&entrada=coisa');
    expect(await screen.findByRole('heading', { name: 'O que é RPG', level: 2 })).toBeDefined();
  });

  it('trocar de seção e de entrada vai para o endereço (dá para voltar e compartilhar)', async () => {
    montar(undefined, '/arquivo?secao=como-jogar&entrada=pistas');
    expect(await screen.findByRole('heading', { name: 'Pistas', level: 2 })).toBeDefined();
    fireEvent.click(within(secoes()).getByRole('button', { name: /Como mestrar/ }));
    expect(endereco()).toBe('/arquivo?secao=como-mestrar');
    expect(screen.getByRole('heading', { name: 'O papel do mestre', level: 2 })).toBeDefined();
    fireEvent.click(within(lista()).getByRole('button', { name: /O Escudo/ }));
    expect(endereco()).toBe('/arquivo?secao=como-mestrar&entrada=o-escudo');
    expect(screen.getByRole('heading', { name: 'O Escudo', level: 2 })).toBeDefined();
  });

  it('os itens saíram do Arquivo: ficam só no Escudo do mestre', async () => {
    montar();
    fireEvent.change(await screen.findByRole('searchbox'), {
      target: { value: 'jaqueta de couro' },
    });
    expect(screen.getByText('0 resultados')).toBeDefined();
    expect(within(secoes()).queryByRole('button', { name: /Itens/ })).toBeNull();
  });

  it('escolher uma entrada mostra o detalhe em papel', async () => {
    montar();
    fireEvent.change(await screen.findByRole('searchbox'), {
      target: { value: 'rastejador sombrio' },
    });
    fireEvent.click(within(lista()).getByRole('button', { name: /Rastejador sombrio/ }));
    expect(screen.getByRole('article', { name: 'Rastejador sombrio' })).toBeDefined();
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
    ).toEqual(['Todos', 'Regra', 'Patamar', 'Criatura', 'Pessoa', 'Perigo']);

    fireEvent.click(within(filtros).getByRole('button', { name: 'Criatura' }));
    expect(
      within(filtros).getByRole('button', { name: 'Criatura' }).getAttribute('aria-pressed'),
    ).toBe('true');
    const nomes = within(lista())
      .getAllByRole('button')
      .map((b) => b.querySelector('b')?.textContent);
    expect(nomes).toContain('Rastejador sombrio');
    expect(nomes).not.toContain('Cultista');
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
