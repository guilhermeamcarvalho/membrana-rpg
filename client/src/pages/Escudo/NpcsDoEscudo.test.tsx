import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { BlocoDoEscudo, FichaDeAmeaca, TokenNaMesa } from '@membrana/shared';
import { ToastProvider } from '../../ui/index.ts';
import { NpcsDoEscudo } from './NpcsDoEscudo.tsx';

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

const ZUMBI: BlocoDoEscudo = { id: 'blk_1', titulo: 'Zumbi', texto: '', ficha: FICHA };

function montar(npcs: BlocoDoEscudo[], motivo: string | null = null) {
  const aoMudar = vi.fn<(b: BlocoDoEscudo[]) => Promise<string | null>>(() =>
    Promise.resolve(motivo),
  );
  render(
    <ToastProvider>
      <NpcsDoEscudo campanhaId="cmp_1" npcs={npcs} aoMudar={aoMudar} />
    </ToastProvider>,
  );
  return aoMudar;
}

const ultimo = (aoMudar: { mock: { calls: BlocoDoEscudo[][][] } }) =>
  aoMudar.mock.calls.at(-1)?.[0];

/** Abre o formulário do NPC (editar ou novo) e devolve a janela. */
function abrir(nome: string) {
  fireEvent.click(screen.getByRole('button', { name: nome }));
  return screen.getByRole('dialog');
}

async function salvar(janela: HTMLElement, aoMudar: { mock: { calls: unknown[] } }) {
  const antes = aoMudar.mock.calls.length;
  await act(async () => {
    fireEvent.click(within(janela).getByRole('button', { name: 'Salvar' }));
    await Promise.resolve();
  });
  await waitFor(() => {
    expect(aoMudar.mock.calls.length).toBeGreaterThan(antes);
  });
}

describe('Ameaças e NPCs no Escudo: o formulário único', () => {
  it('cada NPC tem Editar e Remover, sem a janela de Ficha à parte', () => {
    montar([ZUMBI]);
    expect(screen.getByText('Zumbi')).toBeDefined();
    expect(screen.getByText(/Ficha: FÍS d8/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Editar Zumbi' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Remover Zumbi' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Ficha' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Montar ficha' })).toBeNull();
    // A rolagem em segredo continua no card.
    expect(screen.getByRole('button', { name: 'Rolar em segredo' })).toBeDefined();
  });

  it('cria com a ficha já marcada, a arte de um modelo, o tamanho e a investigação', async () => {
    const aoMudar = montar([]);
    const janela = abrir('Adicionar ameaça ou NPC');
    expect(within(janela).getByLabelText<HTMLInputElement>('Ficha de combate').checked).toBe(true);
    // Na mesa existe "Salvar e pôr no mapa"; no Escudo, não.
    expect(within(janela).queryByRole('button', { name: 'Salvar e pôr no mapa' })).toBeNull();

    fireEvent.change(within(janela).getByLabelText('Nome'), { target: { value: 'Zelador' } });
    fireEvent.change(within(janela).getByLabelText('Tamanho'), { target: { value: '1.5' } });
    fireEvent.click(within(janela).getByRole('button', { name: 'Escolher modelo' }));
    const [primeiro] = within(janela).getAllByRole('button', { name: /^Escolher (?!modelo)/ });
    if (!primeiro) throw new Error('sem modelos');
    fireEvent.click(primeiro);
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
    fireEvent.click(within(janela).getByLabelText('Ocultar dos jogadores o teste de Enganação'));
    await salvar(janela, aoMudar);

    const [criado] = ultimo(aoMudar) ?? [];
    expect(criado).toMatchObject({
      id: expect.stringMatching(/^npc_/) as unknown,
      titulo: 'Zelador',
      tamanho: 1.5,
      imagem: expect.stringMatching(/^npc:/) as unknown,
      ficha: { patamar: 'capanga', pvMax: 8 },
      investigacao: {
        descricao: 'Um senhor de macacão.',
        pericias: [{ periciaId: 'enganacao', oculta: true }],
        informacoes: [{ periciaId: 'enganacao', nivel: 6, texto: 'Ele mente sobre a chave.' }],
      },
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('editar mantém o id e o resto do bloco; desmarcar a ficha tira a ficha', async () => {
    const investigacao = { descricao: 'Guarda a porta.', pericias: [], informacoes: [] };
    const aoMudar = montar([
      { ...ZUMBI, investigacao, imagem: 'npc:cultista', tamanho: 2 },
      { id: 'blk_2', titulo: 'Delegado', texto: '' },
    ]);
    const janela = abrir('Editar Zumbi');
    expect(within(janela).getByLabelText<HTMLInputElement>('Nome').value).toBe('Zumbi');
    expect(within(janela).getByLabelText<HTMLInputElement>('Tamanho').value).toBe('2');
    expect(within(janela).getByLabelText<HTMLTextAreaElement>('Descrição para cena').value).toBe(
      'Guarda a porta.',
    );
    fireEvent.click(within(janela).getByLabelText('Ficha de combate'));
    fireEvent.click(within(janela).getByLabelText('Investigável (ponto de interesse)'));
    await salvar(janela, aoMudar);

    expect(ultimo(aoMudar)).toEqual([
      expect.objectContaining({
        id: 'blk_1',
        titulo: 'Zumbi',
        imagem: 'npc:cultista',
        tamanho: 2,
        ficha: null,
        investigacao: null,
      }),
      { id: 'blk_2', titulo: 'Delegado', texto: '' },
    ]);
  });

  it('o motivo de não ter salvo aparece no formulário, que continua aberto', async () => {
    const aoMudar = montar([], 'O Escudo já tem NPCs e ameaças demais.');
    const janela = abrir('Adicionar ameaça ou NPC');
    fireEvent.change(within(janela).getByLabelText('Nome'), { target: { value: 'Vulto' } });
    await salvar(janela, aoMudar);
    expect(await within(janela).findByText('O Escudo já tem NPCs e ameaças demais.')).toBeDefined();
    expect(screen.getByRole('dialog')).toBeDefined();
  });

  it('remove com confirmação', async () => {
    const aoMudar = montar([ZUMBI]);
    fireEvent.click(screen.getByRole('button', { name: 'Remover Zumbi' }));
    await act(async () => {
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remover' }));
      await Promise.resolve();
    });
    expect(ultimo(aoMudar)).toEqual([]);
  });
});

describe('a ficha de combate dentro do formulário', () => {
  const fichaSalva = (aoMudar: { mock: { calls: BlocoDoEscudo[][][] } }) =>
    ultimo(aoMudar)?.[0]?.ficha;

  it('adiciona um golpe com nome, dano, bônus e alcance (issue 236)', async () => {
    const aoMudar = montar([ZUMBI]);
    const janela = abrir('Editar Zumbi');
    fireEvent.click(within(janela).getByRole('button', { name: 'Adicionar golpe' }));
    fireEvent.change(within(janela).getByLabelText('Nome do golpe 1'), {
      target: { value: 'Garras' },
    });
    fireEvent.change(within(janela).getByLabelText('Bônus do golpe 1'), { target: { value: '3' } });
    fireEvent.change(within(janela).getByLabelText('Alcance do golpe 1'), {
      target: { value: 'curto' },
    });
    await salvar(janela, aoMudar);
    expect(fichaSalva(aoMudar)?.golpes).toEqual([
      { nome: 'Garras', base: 'RA', bonus: 3, alcance: 'curto', quadrados: 1 },
    ]);
  });

  it('golpe sem nome não vai para a ficha, e o removido sai', async () => {
    const aoMudar = montar([
      {
        ...ZUMBI,
        ficha: {
          ...FICHA,
          golpes: [{ nome: 'Mordida', base: 'RA', bonus: 2, alcance: 'corpo', quadrados: 1 }],
        },
      },
    ]);
    const janela = abrir('Editar Zumbi');
    fireEvent.click(within(janela).getByRole('button', { name: 'Adicionar golpe' }));
    fireEvent.click(within(janela).getByRole('button', { name: 'Remover golpe Mordida' }));
    await salvar(janela, aoMudar);
    expect(fichaSalva(aoMudar)?.golpes).toEqual([]);
  });

  it('escolhe o elemento, o patamar o mantém, e "Nenhum" tira (Cap. 6 e 8)', async () => {
    const aoMudar = montar([ZUMBI]);
    const janela = abrir('Editar Zumbi');
    fireEvent.change(within(janela).getByLabelText('Elemento'), { target: { value: 'morte' } });
    fireEvent.click(within(janela).getByRole('button', { name: 'Tenente' }));
    await salvar(janela, aoMudar);
    expect(fichaSalva(aoMudar)).toMatchObject({ patamar: 'tenente', elemento: 'morte' });

    cleanup();
    const outro = montar([{ ...ZUMBI, ficha: { ...FICHA, elemento: 'morte' } }]);
    const segunda = abrir('Editar Zumbi');
    fireEvent.change(within(segunda).getByLabelText('Elemento'), { target: { value: '' } });
    await salvar(segunda, outro);
    expect(fichaSalva(outro)).toEqual(FICHA);
  });
});

describe('NPCs do Escudo no modo sessão', () => {
  const VULTO: BlocoDoEscudo = { id: 'blk_2', titulo: 'Vulto', texto: '' };
  const GUARDA: BlocoDoEscudo = { id: 'blk_3', titulo: 'Guarda', texto: '' };
  const token = (id: string, nome: string, personagemId: string | null = null): TokenNaMesa => ({
    id,
    nome,
    imagem: null,
    x: 0,
    y: 0,
    tamanho: 1,
    oculto: false,
    personagemId,
    donoId: null,
  });
  const tokens = [
    token('tok_1', 'vulto '),
    token('tok_2', 'Vulto'),
    token('tok_3', 'Guarda', 'chr_1'),
  ];

  function montarComTokens(emSessao: boolean) {
    render(
      <ToastProvider>
        <NpcsDoEscudo
          campanhaId="cmp_1"
          npcs={[GUARDA, ZUMBI, VULTO]}
          tokens={tokens}
          emSessao={emSessao}
          aoMudar={() => Promise.resolve(null)}
        />
      </ToastProvider>,
    );
  }
  const nomes = () => [...document.querySelectorAll('.mesa-bloco b')].map((b) => b.textContent);

  it('fora do modo sessão, segue a ordem do mestre e diz quantos estão no mapa', () => {
    montarComTokens(false);
    // O token de personagem com o mesmo nome não conta como NPC no mapa.
    expect(nomes()).toEqual(['Guarda', 'Zumbi', 'Vulto · 2 no mapa']);
    expect(screen.queryByRole('button', { name: /Fora de cena/ })).toBeNull();
  });

  it('no modo sessão, os do mapa vêm primeiro e o resto fica recolhido em "Fora de cena"', () => {
    montarComTokens(true);
    expect(nomes()).toEqual(['Vulto · 2 no mapa']);
    const fora = screen.getByRole('button', { name: 'Fora de cena (2)' });
    expect(fora.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(fora);
    expect(fora.getAttribute('aria-expanded')).toBe('true');
    expect(nomes()).toEqual(['Vulto · 2 no mapa', 'Guarda', 'Zumbi']);
  });

  it('no modo sessão, sem nenhum no mapa, avisa e deixa todos em "Fora de cena"', () => {
    render(
      <ToastProvider>
        <NpcsDoEscudo
          campanhaId="cmp_1"
          npcs={[GUARDA]}
          tokens={[]}
          emSessao
          aoMudar={() => Promise.resolve(null)}
        />
      </ToastProvider>,
    );
    expect(screen.getByText('Nenhum deles está no mapa desta cena.')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Fora de cena (1)' })).toBeDefined();
  });
});
