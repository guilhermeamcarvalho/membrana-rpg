// A aba Tutorial: os guias do Arquivo e os treinos de jogador e de mestre, num lugar só.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { abrir, endereco, json, servidor } from '../../teste/apoio.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const secao = (nome: string) => screen.findByRole('region', { name: nome });

describe('Tutorial', () => {
  it('está no menu lateral e abre a página', async () => {
    servidor({ 'GET /api/campanhas': json(200, { campanhas: [] }) });
    abrir('/');
    const [menu] = await screen.findAllByRole('navigation', { name: 'Principal' });
    if (!menu) throw new Error('sem menu');
    fireEvent.click(within(menu).getByRole('link', { name: 'Tutorial' }));
    expect(await screen.findByRole('heading', { name: 'Tutorial', level: 1 })).toBeDefined();
    expect(endereco()).toBe('/tutorial');
    expect(document.title).toMatch(/^Tutorial/);
  });

  it('leva aos guias de jogar e de mestrar, no Arquivo', async () => {
    servidor({});
    abrir('/tutorial');
    expect(
      within(await secao('Aprender a jogar'))
        .getByRole('link', { name: /Como jogar/ })
        .getAttribute('href'),
    ).toBe('/arquivo?secao=como-jogar');
    expect(
      within(await secao('Aprender a mestrar'))
        .getByRole('link', { name: /Como mestrar/ })
        .getAttribute('href'),
    ).toBe('/arquivo?secao=como-mestrar');
  });

  it.each([
    ['Aprender a jogar', 'Praticar como jogador', 'jogador'],
    ['Aprender a mestrar', 'Praticar como mestre', 'mestre'],
  ])('%s: %s cria o caso de treino e abre a mesa dele', async (nome, botao, papel) => {
    const chamadas = servidor({ 'POST /api/treino': json(201, { campanhaId: 'cmp_treino' }) });
    abrir('/tutorial');
    fireEvent.click(within(await secao(nome)).getByRole('button', { name: botao }));
    await waitFor(() => {
      expect(endereco()).toBe('/campanhas/cmp_treino/mesa');
    });
    expect(chamadas).toContainEqual({ metodo: 'POST', url: '/api/treino', corpo: { papel } });
  });

  it('se não der para criar o treino, avisa e fica no Tutorial', async () => {
    servidor({
      'POST /api/treino': json(500, { erro: { codigo: 'X', mensagem: 'Deu ruim.' } }),
    });
    abrir('/tutorial');
    fireEvent.click(
      within(await secao('Aprender a mestrar')).getByRole('button', {
        name: 'Praticar como mestre',
      }),
    );
    expect(await screen.findByText('Deu ruim.')).toBeDefined();
    expect(endereco()).toBe('/tutorial');
  });
});
