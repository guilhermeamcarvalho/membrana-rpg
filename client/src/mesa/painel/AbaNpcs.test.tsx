import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import {
  estadoVazioDaMesa,
  type BlocoDoEscudo,
  type ComandoDaMesa,
  type RespostaDoComando,
  type VisaoDaMesa,
} from '@membrana/shared';
import { ToastProvider } from '../../ui/index.ts';
import { AbaNpcs } from './AbaNpcs.tsx';

afterEach(cleanup);

const VISAO: VisaoDaMesa = {
  ...estadoVazioDaMesa(),
  papel: 'mestre',
  inventario: [],
  mapa: {
    id: 'map_1',
    nome: 'Rádio',
    imagem: `${'a'.repeat(64)}.webp`,
    largura: 1000,
    altura: 800,
    grade: { celula: 50, deslocamentoX: 0, deslocamentoY: 0 },
  },
  tokens: [
    {
      id: 'tok_1',
      nome: 'Segurança Brito',
      x: 100,
      y: 100,
      tamanho: 1,
      donoId: null,
      personagemId: null,
      oculto: false,
      imagem: null,
    },
  ],
};

const BRITO: BlocoDoEscudo = {
  id: 'npc_brito',
  titulo: 'Segurança Brito',
  texto: 'Sabe mais do que diz.',
  imagem: 'npc:cultista',
  tamanho: 1.5,
};

const VULTO: BlocoDoEscudo = {
  id: 'amc_vulto',
  titulo: 'Vulto',
  texto: '',
  ficha: {
    fisico: 'd8',
    mente: 'd4',
    emocao: 'd6',
    acrobacia: 'd6',
    luta: 'd6',
    pontaria: 'd6',
    pvMax: 8,
  },
};

function montar({
  visao = VISAO,
  npcs = [BRITO, VULTO],
}: { visao?: VisaoDaMesa; npcs?: BlocoDoEscudo[] } = {}) {
  const enviar = vi.fn<(c: ComandoDaMesa) => Promise<RespostaDoComando>>(() =>
    Promise.resolve({ ok: true }),
  );
  const aoSalvar = vi.fn<(n: BlocoDoEscudo) => Promise<string | null>>(() => Promise.resolve(null));
  render(
    <ToastProvider>
      <AbaNpcs
        campanhaId="cmp_1"
        visao={visao}
        npcs={npcs}
        aoSalvar={aoSalvar}
        enviar={enviar}
        centroRef={{ current: { x: 500, y: 400 } }}
      />
    </ToastProvider>,
  );
  return { enviar, aoSalvar };
}

async function clicar(elemento: HTMLElement) {
  await act(async () => {
    fireEvent.click(elemento);
    await Promise.resolve();
  });
}

describe('aba NPCs do mestre', () => {
  it('lista os NPCs do Escudo com a ficha e quantos estão no mapa', () => {
    montar();
    const lista = screen.getByRole('list', { name: 'NPCs do caso' });
    const [brito, vulto] = within(lista).getAllByRole('listitem');
    expect(brito?.textContent).toContain('Segurança Brito');
    expect(brito?.textContent).toContain('sem ficha');
    expect(brito?.textContent).toContain('1 no mapa');
    expect(vulto?.textContent).toContain('PV 8');
    expect(vulto?.textContent).not.toContain('no mapa');
  });

  it('põe o NPC no mapa com o nome, a arte e o tamanho dele, oculto se pedido', async () => {
    const { enviar } = montar();
    fireEvent.click(screen.getByLabelText('Entra oculto'));
    await clicar(screen.getByRole('button', { name: 'Pôr Segurança Brito no mapa' }));
    expect(enviar).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'token.create',
        nome: 'Segurança Brito',
        imagem: 'npc:cultista',
        tamanho: 1.5,
        oculto: true,
      }),
    );
  });

  it('sem cena aberta, não dá para pôr no mapa', () => {
    const semMapa: VisaoDaMesa = { ...VISAO, mapa: null, tokens: [] };
    montar({ visao: semMapa, npcs: [BRITO] });
    const botao = screen.getByRole('button', { name: 'Pôr Segurança Brito no mapa' });
    expect(botao.hasAttribute('disabled')).toBe(true);
  });

  it('sem NPCs, explica onde eles ficam', () => {
    montar({ npcs: [] });
    expect(screen.getByText(/ficam no Escudo/)).toBeTruthy();
  });

  it('cria um NPC com ficha de combate e grava no Escudo', async () => {
    const { aoSalvar, enviar } = montar({ npcs: [] });
    await clicar(screen.getByRole('button', { name: 'Novo NPC' }));
    const form = screen.getByRole('form', { name: 'Novo NPC' });
    await clicar(within(form).getByRole('button', { name: 'Salvar' }));
    expect(within(form).getByText('Dê um nome.')).toBeTruthy();
    expect(aoSalvar).not.toHaveBeenCalled();

    fireEvent.change(within(form).getByLabelText('Nome'), { target: { value: 'Dona Cida' } });
    fireEvent.change(within(form).getByLabelText('Descrição'), {
      target: { value: 'A vizinha que viu tudo.' },
    });
    fireEvent.click(within(form).getByLabelText('Ficha de combate'));
    await clicar(within(form).getByRole('button', { name: 'Salvar' }));
    expect(aoSalvar).toHaveBeenCalledWith(
      expect.objectContaining({
        titulo: 'Dona Cida',
        texto: 'A vizinha que viu tudo.',
        imagem: null,
        tamanho: 1,
        ficha: expect.objectContaining({ patamar: 'capanga' }) as unknown,
      }),
    );
    expect(aoSalvar.mock.calls[0]?.[0].id).toMatch(/^npc_/);
    expect(enviar).not.toHaveBeenCalled();
    // Salvo, o modal fecha.
    expect(screen.queryByRole('form', { name: 'Novo NPC' })).toBeNull();
  });

  it('o modelo pronto dá a arte e o nome', async () => {
    const { aoSalvar } = montar({ npcs: [] });
    await clicar(screen.getByRole('button', { name: 'Novo NPC' }));
    const form = screen.getByRole('form', { name: 'Novo NPC' });
    await clicar(within(form).getByRole('button', { name: 'Escolher modelo' }));
    const modelos = within(form).getAllByRole('button', { name: /^Escolher (?!modelo)/ });
    const primeiro = modelos[0];
    if (!primeiro) throw new Error('sem modelos');
    await clicar(primeiro);
    const nome = within(form).getByLabelText<HTMLInputElement>('Nome').value;
    expect(nome).not.toBe('');
    await clicar(within(form).getByRole('button', { name: 'Salvar' }));
    expect(aoSalvar.mock.calls[0]?.[0]).toMatchObject({ titulo: nome });
    expect(aoSalvar.mock.calls[0]?.[0].imagem).toMatch(/^npc:/);
  });

  it('edita o NPC mantendo o id, e "Salvar e pôr no mapa" faz os dois', async () => {
    const { aoSalvar, enviar } = montar();
    await clicar(screen.getByRole('button', { name: 'Editar Segurança Brito' }));
    const form = screen.getByRole('form', { name: 'Editar Segurança Brito' });
    expect(within(form).getByLabelText<HTMLInputElement>('Nome').value).toBe('Segurança Brito');
    fireEvent.change(within(form).getByLabelText('Tamanho'), { target: { value: '2' } });
    await clicar(within(form).getByRole('button', { name: 'Salvar e pôr no mapa' }));
    expect(aoSalvar).toHaveBeenCalledWith({
      ...BRITO,
      ficha: null,
      tamanho: 2,
      investigacao: null,
    });
    expect(enviar).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'token.create', nome: 'Segurança Brito', tamanho: 2 }),
    );
  });

  it('NPC investigável: o quadro fica no Escudo e o token entra no mapa com ele', async () => {
    const { aoSalvar, enviar } = montar({ npcs: [] });
    await clicar(screen.getByRole('button', { name: 'Novo NPC' }));
    const form = screen.getByRole('form', { name: 'Novo NPC' });
    fireEvent.change(within(form).getByLabelText('Nome'), { target: { value: 'Dona Cida' } });
    fireEvent.change(within(form).getByLabelText('Descrição'), {
      target: { value: 'Viu o carro preto.' },
    });
    fireEvent.click(within(form).getByLabelText('Investigável (ponto de interesse)'));
    fireEvent.change(within(form).getByLabelText('Descrição para cena'), {
      target: { value: 'Uma senhora na janela.' },
    });
    fireEvent.change(within(form).getByLabelText('Perícia da informação'), {
      target: { value: 'intuicao' },
    });
    fireEvent.change(within(form).getByLabelText('O que descobrem'), {
      target: { value: 'Ela tem medo de alguém.' },
    });
    await clicar(within(form).getByRole('button', { name: '+ Info' }));
    await clicar(within(form).getByRole('button', { name: 'Salvar e pôr no mapa' }));

    const investigacao = {
      descricao: 'Uma senhora na janela.',
      pericias: [{ periciaId: 'intuicao' }],
      informacoes: [
        expect.objectContaining({
          periciaId: 'intuicao',
          nivel: 6,
          texto: 'Ela tem medo de alguém.',
        }),
      ],
    };
    expect(aoSalvar).toHaveBeenCalledWith(expect.objectContaining({ investigacao }));
    // As notas do NPC viram o contexto do mestre do ponto.
    expect(enviar).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'token.create',
        investigacao: { ...investigacao, contextoMestre: 'Viu o carro preto.' },
      }),
    );
  });

  it('pôr no mapa um NPC investigável manda o quadro dele junto', async () => {
    const investigacao = { descricao: 'Guarda a porta.', pericias: [], informacoes: [] };
    const { enviar } = montar({ npcs: [{ ...BRITO, investigacao }] });
    await clicar(screen.getByRole('button', { name: 'Pôr Segurança Brito no mapa' }));
    expect(enviar).toHaveBeenCalledWith(
      expect.objectContaining({
        investigacao: { ...investigacao, contextoMestre: 'Sabe mais do que diz.' },
      }),
    );
  });

  it('mostra o motivo quando o Escudo recusa', async () => {
    const { aoSalvar } = montar({ npcs: [] });
    aoSalvar.mockResolvedValueOnce('O Escudo já tem NPCs e ameaças demais.');
    await clicar(screen.getByRole('button', { name: 'Novo NPC' }));
    const form = screen.getByRole('form', { name: 'Novo NPC' });
    fireEvent.change(within(form).getByLabelText('Nome'), { target: { value: 'Extra' } });
    await clicar(within(form).getByRole('button', { name: 'Salvar' }));
    expect(within(form).getByText('O Escudo já tem NPCs e ameaças demais.')).toBeTruthy();
  });
});
