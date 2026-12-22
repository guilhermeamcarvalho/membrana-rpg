import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { BlocoDoEscudo, FichaDeAmeaca } from '@membrana/shared';
import { BlocosEditaveis } from './BlocosEditaveis.tsx';

afterEach(cleanup);

const FICHA: FichaDeAmeaca = {
  fisico: 'd8',
  mente: 'd4',
  emocao: 'd6',
  acrobacia: 'd6',
  luta: 'd6',
  pontaria: 'd6',
  pvMax: 8,
};

function abrirFichaDoZumbi(ficha: FichaDeAmeaca = FICHA) {
  const aoMudar = vi.fn<(b: BlocoDoEscudo[]) => void>();
  render(
    <BlocosEditaveis
      blocos={[{ id: 'blk_1', titulo: 'Zumbi', texto: '', ficha }]}
      rotuloAdicionar="Adicionar ameaça"
      tituloModal="Nova ameaça"
      placeholderTitulo=""
      placeholderTexto=""
      vazio=""
      comFicha
      aoMudar={aoMudar}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Ficha' }));
  return { aoMudar, janela: screen.getByRole('dialog') };
}

/** Os golpes da ficha que o editor mandou salvar. */
const golpesSalvos = (aoMudar: { mock: { calls: BlocoDoEscudo[][][] } }) =>
  aoMudar.mock.calls.at(-1)?.[0]?.[0]?.ficha?.golpes;

describe('golpes da ameaça no Escudo (issue 236)', () => {
  it('adiciona um golpe com nome, dano, bônus e alcance, e salva na ficha', () => {
    const { aoMudar, janela } = abrirFichaDoZumbi();
    fireEvent.click(within(janela).getByRole('button', { name: 'Adicionar golpe' }));
    fireEvent.change(within(janela).getByLabelText('Nome do golpe 1'), {
      target: { value: 'Garras' },
    });
    fireEvent.change(within(janela).getByLabelText('Bônus do golpe 1'), {
      target: { value: '3' },
    });
    fireEvent.change(within(janela).getByLabelText('Alcance do golpe 1'), {
      target: { value: 'curto' },
    });
    fireEvent.click(within(janela).getByRole('button', { name: 'Salvar ficha' }));

    expect(golpesSalvos(aoMudar)).toEqual([
      { nome: 'Garras', base: 'RA', bonus: 3, alcance: 'curto', quadrados: 1 },
    ]);
  });

  it('golpe sem nome não vai para a ficha, e o removido sai', () => {
    const { aoMudar, janela } = abrirFichaDoZumbi({
      ...FICHA,
      golpes: [{ nome: 'Mordida', base: 'RA', bonus: 2, alcance: 'corpo', quadrados: 1 }],
    });
    fireEvent.click(within(janela).getByRole('button', { name: 'Adicionar golpe' }));
    fireEvent.click(within(janela).getByRole('button', { name: 'Remover golpe Mordida' }));
    fireEvent.click(within(janela).getByRole('button', { name: 'Salvar ficha' }));

    expect(golpesSalvos(aoMudar)).toEqual([]);
  });
});

describe('elemento da ameaça (Cap. 6 e 8)', () => {
  const fichaSalva = (aoMudar: { mock: { calls: BlocoDoEscudo[][][] } }) =>
    aoMudar.mock.calls.at(-1)?.[0]?.[0]?.ficha;

  it('escolhe o elemento, o patamar o mantém, e "Nenhum" tira', () => {
    const { aoMudar, janela } = abrirFichaDoZumbi();
    fireEvent.change(within(janela).getByLabelText('Elemento'), { target: { value: 'morte' } });
    fireEvent.click(within(janela).getByRole('button', { name: 'Tenente' }));
    fireEvent.click(within(janela).getByRole('button', { name: 'Salvar ficha' }));
    expect(fichaSalva(aoMudar)).toMatchObject({ patamar: 'tenente', elemento: 'morte' });

    cleanup();
    const outra = abrirFichaDoZumbi({ ...FICHA, elemento: 'morte' });
    fireEvent.change(within(outra.janela).getByLabelText('Elemento'), { target: { value: '' } });
    fireEvent.click(within(outra.janela).getByRole('button', { name: 'Salvar ficha' }));
    expect(fichaSalva(outra.aoMudar)).toEqual(FICHA);
  });
});

describe('NPC investigável no Escudo', () => {
  function montarNpcs(blocos: BlocoDoEscudo[]) {
    const aoMudar = vi.fn<(b: BlocoDoEscudo[]) => void>();
    render(
      <BlocosEditaveis
        blocos={blocos}
        rotuloAdicionar="Adicionar NPC"
        tituloModal="Novo NPC"
        placeholderTitulo=""
        placeholderTexto=""
        vazio=""
        comFicha
        aoMudar={aoMudar}
      />,
    );
    return aoMudar;
  }
  const ultimo = (aoMudar: { mock: { calls: BlocoDoEscudo[][][] } }) =>
    aoMudar.mock.calls.at(-1)?.[0];

  it('cria o NPC já investigável, com a descrição e o quadro de perícias', () => {
    const aoMudar = montarNpcs([]);
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar NPC' }));
    const janela = screen.getByRole('dialog');
    fireEvent.change(within(janela).getByLabelText('Título'), { target: { value: 'Zelador' } });
    fireEvent.click(within(janela).getByLabelText('Montar ficha de combate (entra na iniciativa)'));
    fireEvent.click(within(janela).getByLabelText('Investigável (ponto de interesse)'));
    fireEvent.change(within(janela).getByLabelText('Descrição para cena'), {
      target: { value: 'Um senhor de macacão.' },
    });
    fireEvent.change(within(janela).getByLabelText('Perícia da informação'), {
      target: { value: 'enganacao' },
    });
    fireEvent.change(within(janela).getByLabelText('O que descobrem'), {
      target: { value: 'Ele mente sobre a chave.' },
    });
    fireEvent.click(within(janela).getByRole('button', { name: '+ Info' }));
    // O teste da perícia oculto dos jogadores.
    fireEvent.click(within(janela).getByLabelText('Ocultar dos jogadores o teste de Enganação'));
    fireEvent.click(within(janela).getByRole('button', { name: 'Adicionar NPC' }));

    expect(ultimo(aoMudar)?.[0]).toMatchObject({
      titulo: 'Zelador',
      investigacao: {
        descricao: 'Um senhor de macacão.',
        pericias: [{ periciaId: 'enganacao', oculta: true }],
        informacoes: [{ periciaId: 'enganacao', nivel: 6, texto: 'Ele mente sobre a chave.' }],
      },
    });
  });

  it('na edição, liga e desliga a investigação do NPC', () => {
    const investigacao = { descricao: 'Guarda a porta.', pericias: [], informacoes: [] };
    const aoMudar = montarNpcs([{ id: 'blk_z', titulo: 'Zelador', texto: '', investigacao }]);
    expect(screen.getByText(/Investigável · 0 informações/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Editar Zelador' }));
    const janela = screen.getByRole('dialog');
    expect(within(janela).getByLabelText<HTMLTextAreaElement>('Descrição para cena').value).toBe(
      'Guarda a porta.',
    );
    fireEvent.click(within(janela).getByLabelText('Investigável (ponto de interesse)'));
    fireEvent.click(within(janela).getByRole('button', { name: 'Salvar' }));
    expect(ultimo(aoMudar)?.[0]).toMatchObject({ id: 'blk_z', investigacao: null });
  });
});
