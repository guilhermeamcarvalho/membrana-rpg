// Aba Itens da mesa (issue 240): equipados primeiro, passivos no topo, botões que mandam o comando
// certo, cura com alvo e teste, usos recentes com Aplicar e Desfazer.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
  armasDosItens,
  ITENS_PRONTOS,
  type FichaOp2,
  type ItemDaFicha,
  type ItemDoMestre,
  type UsoDeItem,
  type VisaoDaMesa,
} from '@membrana/shared';
import { json, personagem, servidor } from '../teste/apoio.tsx';
import { ToastProvider } from '../ui/index.ts';
import { AbaItens, type MesaDosItens } from './Inventario.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function pronto(nome: string, id: string, extra: Partial<ItemDaFicha> = {}): ItemDaFicha {
  const item = ITENS_PRONTOS.find((i) => i.nome === nome);
  if (!item) throw new Error(`sem ${nome}`);
  return { id, ...item, ...extra };
}

const ITENS: ItemDaFicha[] = [
  pronto('Kit de primeiros socorros', 'kit'),
  pronto('Fuzil de assalto', 'fuzil'),
  pronto('Colete leve', 'colete', { equipado: true }),
  pronto('Taser', 'taser', { cargas: { atual: 0, maxima: 1, recarga: 'cena' } }),
  {
    id: 'amuleto',
    nome: 'Amuleto',
    descricao: '',
    espacos: 0,
    dados: [{ rotulo: 'Sorte', expressao: '2d6' }],
  },
];

const VISAO: VisaoDaMesa = {
  papel: 'jogador',
  mapa: null,
  tokens: [],
  props: [],
  breu: [],
  nevoa: 0,
  nevoaAreas: [],
  pois: [],
  passagens: [],
  pistas: [],
  inventario: [],
  trilha: null,
};

const PERSONAGENS = [
  { id: 'chr_davi', donoId: 'usr_1', nome: 'Davi', perfil: null },
  { id: 'chr_eva', donoId: 'usr_2', nome: 'Eva', perfil: null },
];

function abrirAba(mesa: Partial<MesaDosItens> = {}, personagemId: string | null = 'chr_davi') {
  servidor({
    'GET /api/personagens/chr_davi': json(200, {
      personagem: personagem({}, { itens: ITENS }),
    }),
  });
  const enviar = vi.fn().mockResolvedValue({ ok: true });
  render(
    <ToastProvider>
      <AbaItens
        personagemId={personagemId}
        versao={0}
        mesa={{
          visao: VISAO,
          meuId: 'usr_1',
          personagens: PERSONAGENS,
          versoes: {},
          enviar,
          ...mesa,
        }}
      />
    </ToastProvider>,
  );
  return enviar;
}

const acoesDe = (nome: string) => screen.getByRole('group', { name: `Ações de ${nome}` });

describe('aba Itens da mesa', () => {
  it('separa Equipados e Na mochila; passivos só em etiquetas; descrição retrátil', async () => {
    abrirAba();
    const equipados = await screen.findByRole('region', { name: 'Equipados' });
    const mochila = screen.getByRole('region', { name: 'Na mochila' });
    expect(within(equipados).getByRole('heading').textContent).toBe('Equipados 1');
    expect(within(mochila).getByRole('heading').textContent).toBe('Na mochila 4');
    expect(within(equipados).getByRole('group', { name: 'Ações de Colete leve' })).toBeTruthy();
    expect(screen.queryByText('Equipado')).toBeNull();

    const ativos = screen.getByText('Ativos dos itens equipados').parentElement as HTMLElement;
    expect(within(ativos).getByText('Proteção 2')).toBeTruthy();
    expect(within(ativos).getByText('Furtividade −1')).toBeTruthy();
    // A etiqueta do passivo fica no card; a das ações e o dano solto, não.
    expect(within(equipados).getByText('−1 em Furtividade')).toBeTruthy();
    expect(screen.queryByText(/^Dano RA/)).toBeNull();
    expect(screen.queryByText('Tiro · RA+3, médio')).toBeNull();

    // Cabeçalho numa linha: nome, cargas e espaços; a descrição só ao abrir.
    expect(screen.getByText('0/1 carga')).toBeTruthy();
    const topo = screen.getByRole('button', { name: /^Taser/ });
    expect(topo.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText(/Ataque corpo a corpo sem dano/)).toBeNull();
    fireEvent.click(topo);
    expect(topo.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText(/Ataque corpo a corpo sem dano/)).toBeTruthy();

    // O Taser sem carga: o botão fica desligado; o rótulo traz a rolagem e o teste.
    expect(
      within(acoesDe('Taser'))
        .getByRole('button', { name: /^Choque/ })
        .hasAttribute('disabled'),
    ).toBe(true);
    // Fora do combate, atacar não dá; o botão mostra o dano e o alcance.
    expect(
      within(acoesDe('Fuzil de assalto'))
        .getByRole('button', { name: 'Rajada · RA+3 (Médio · rajada +d6 · 1 carga)' })
        .hasAttribute('disabled'),
    ).toBe(true);
  });

  it('rolar, equipar e recarregar mandam o comando do item', async () => {
    const enviar = abrirAba();
    fireEvent.click(
      within(await screen.findByRole('group', { name: 'Ações de Amuleto' })).getByRole('button', {
        name: 'Sorte · 2d6',
      }),
    );
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'item.use', itemId: 'amuleto', acaoIndex: 0 });
    });
    fireEvent.click(within(acoesDe('Colete leve')).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'item.toggleEquip', itemId: 'colete' });
    });
    fireEvent.click(within(acoesDe('Taser')).getByRole('button', { name: 'Recarregar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'item.recharge', itemId: 'taser' });
    });
  });

  it('a cura escolhe o aliado e o teste de Medicina antes de usar', async () => {
    const enviar = abrirAba();
    fireEvent.click(
      within(
        await screen.findByRole('group', { name: 'Ações de Kit de primeiros socorros' }),
      ).getByRole('button', { name: /^Socorrer · d6\+2 PV/ }),
    );
    fireEvent.change(screen.getByRole('combobox', { name: /Em quem usar/ }), {
      target: { value: 'chr_eva' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: /Testar Medicina DT 7/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Usar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'item.use',
        itemId: 'kit',
        acaoIndex: 0,
        alvoId: 'chr_eva',
        comMelhoria: true,
      });
    });
  });

  it('no combate, na vez, o Atacar abre a janela com a arma do item', async () => {
    const armas = armasDosItens(ITENS);
    abrirAba({
      visao: {
        ...VISAO,
        combate: {
          ativo: true,
          rodada: 1,
          turnoIndex: 0,
          participantes: [
            {
              id: 'p_davi',
              tipo: 'jogador',
              nome: 'Davi',
              tokenId: null,
              donoId: 'usr_1',
              personagemId: 'chr_davi',
              iniciativa: 10,
              oculto: false,
              incapacitado: false,
              condicoes: [],
              armas,
            },
            {
              id: 'p_z',
              tipo: 'npc',
              nome: 'Zumbi',
              tokenId: null,
              donoId: null,
              personagemId: null,
              iniciativa: 1,
              oculto: false,
              incapacitado: false,
              condicoes: [],
            },
          ],
        },
      },
    });
    fireEvent.click(
      within(await screen.findByRole('group', { name: 'Ações de Fuzil de assalto' })).getByRole(
        'button',
        { name: /^Rajada/ },
      ),
    );
    const escolhida = await screen.findByRole('option', { name: /Fuzil de assalto \(Rajada\)/ });
    expect((escolhida as HTMLOptionElement).selected).toBe(true);
  });

  it('o mestre escolhe a ficha, aplica a cura esperando e desfaz', async () => {
    const uso: UsoDeItem = {
      id: 'uso_1',
      em: '2026-12-08T12:00:00.000Z',
      autorId: 'usr_1',
      personagemId: 'chr_davi',
      personagemNome: 'Davi',
      itemId: 'kit',
      itemNome: 'Kit de primeiros socorros',
      acaoNome: 'Socorrer',
      tipo: 'curar',
      alvoPersonagemId: 'chr_eva',
      alvoNome: 'Eva',
      recurso: 'pv',
      rolagem: { expressao: '2d6+2', dados: [3, 4], total: 9 },
      melhorou: true,
      valor: 9,
      detalhes: [],
      gastouCarga: true,
      estado: 'pendente',
    };
    const enviar = abrirAba({ visao: { ...VISAO, papel: 'mestre', usosDeItens: [uso] } }, null);
    expect(screen.getByRole('combobox', { name: 'Itens de qual personagem' })).toBeTruthy();
    expect(
      await screen.findByText('Davi usou Kit de primeiros socorros (Socorrer) em Eva'),
    ).toBeTruthy();
    expect(
      screen.getByText('2d6+2 = 9 PV · teste passou · gastou 1 carga · esperando o mestre aplicar'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'item.applyUse', usoId: 'uso_1' });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Desfazer' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'item.undoUse', usoId: 'uso_1' });
    });
    // O mestre manda pelo personagem escolhido.
    fireEvent.click(within(acoesDe('Colete leve')).getByRole('button', { name: 'Guardar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'item.toggleEquip',
        personagemId: 'chr_davi',
        itemId: 'colete',
      });
    });
  });
});

describe('Entregar do Escudo (mestre)', () => {
  const FACAO: ItemDoMestre = {
    id: 'itm_1',
    nome: 'Facão',
    categoria: 'Armas',
    espacos: 1,
    descricao: 'Corta mato e gente.',
    dados: [{ rotulo: 'Dano', expressao: 'RA+2' }],
    criadoEm: '2026-12-01T10:00:00.000Z',
  };
  const LANTERNA: ItemDoMestre = { ...FACAO, id: 'itm_2', nome: 'Lanterna', categoria: 'Luz' };
  const DAVI = personagem({}, { nome: 'Davi Moreira', itens: [] });
  const EVA = personagem({ id: 'chr_eva' }, { nome: 'Eva Lins', itens: [] });
  const MESTRE: VisaoDaMesa = { ...VISAO, papel: 'mestre' };

  function abrirComoMestre(rotas: Parameters<typeof servidor>[0] = {}, meus = [FACAO, LANTERNA]) {
    const chamadas = servidor({
      'GET /api/me/itens': json(200, { itens: meus }),
      'GET /api/personagens/chr_davi': json(200, { personagem: DAVI }),
      'GET /api/personagens/chr_eva': json(200, { personagem: EVA }),
      'PUT /api/personagens/chr_davi': (c) => {
        const { ficha } = c.corpo as { ficha: FichaOp2 };
        return json(200, { personagem: { ...DAVI, ficha } });
      },
      ...rotas,
    });
    render(
      <ToastProvider>
        <AbaItens
          personagemId={null}
          versao={0}
          mesa={{
            visao: MESTRE,
            meuId: 'usr_9',
            personagens: PERSONAGENS,
            versoes: {},
            enviar: vi.fn().mockResolvedValue({ ok: true }),
          }}
        />
      </ToastProvider>,
    );
    return chamadas;
  }

  const secao = () => screen.getByRole('region', { name: 'Entregar do Escudo' });

  it('entrega o item do Escudo ao personagem escolhido, com aviso', async () => {
    const chamadas = abrirComoMestre();
    fireEvent.click(await within(secao()).findByRole('button', { name: 'Entregar Facão a Davi' }));
    await screen.findByText('Facão entregue a Davi');
    const put = chamadas.find((c) => c.metodo === 'PUT');
    expect((put?.corpo as { ficha: FichaOp2 }).ficha.itens.at(-1)).toMatchObject({
      nome: 'Facão',
      espacos: 1,
      categoria: 'Armas',
    });
  });

  it('trocar o personagem no seletor muda quem recebe', async () => {
    abrirComoMestre();
    await within(secao()).findByRole('button', { name: 'Entregar Facão a Davi' });
    fireEvent.change(screen.getByLabelText('Itens de qual personagem'), {
      target: { value: 'chr_eva' },
    });
    expect(
      await within(secao()).findByRole('button', { name: 'Entregar Facão a Eva' }),
    ).toBeTruthy();
  });

  it('sem espaço, o botão fica desativado e diz por quê', async () => {
    const lotado = personagem(
      {},
      {
        nome: 'Davi Moreira',
        atributos: { fisico: 'd4', mente: 'd6', emocao: 'd6' },
        itens: [{ id: 'i1', nome: 'Mochila cheia', descricao: '', espacos: 9 }],
      },
    );
    abrirComoMestre({ 'GET /api/personagens/chr_davi': json(200, { personagem: lotado }) });
    const botao = await within(secao()).findByRole<HTMLButtonElement>('button', {
      name: 'Entregar Facão a Davi',
    });
    expect(botao.disabled).toBe(true);
    expect(within(secao()).getAllByText(/Sem espaço no inventário de Davi/)).not.toHaveLength(0);
  });

  it('busca filtra os itens do Escudo', async () => {
    abrirComoMestre();
    await within(secao()).findByText('Lanterna');
    fireEvent.change(within(secao()).getByLabelText('Buscar no Escudo'), {
      target: { value: 'fac' },
    });
    expect(within(secao()).queryByText('Lanterna')).toBeNull();
    expect(within(secao()).getByText('Facão')).toBeTruthy();
  });

  it('com o Escudo vazio, avisa onde cadastrar', async () => {
    abrirComoMestre({}, []);
    expect(await within(secao()).findByText(/Nenhum item no Escudo/)).toBeTruthy();
  });

  it('o jogador não vê a seção', async () => {
    abrirAba();
    await screen.findByRole('region', { name: 'Na mochila' });
    expect(screen.queryByRole('region', { name: 'Entregar do Escudo' })).toBeNull();
  });
});

describe('filtro por categoria do Entregar do Escudo', () => {
  it('mostra só os itens da categoria escolhida, com Outros para os sem categoria', async () => {
    servidor({
      'GET /api/me/itens': json(200, {
        itens: [
          {
            id: 'a',
            nome: 'Facão',
            categoria: 'Armas',
            espacos: 1,
            descricao: '',
            dados: [],
            criadoEm: '2026-12-01T10:00:00.000Z',
          },
          {
            id: 'b',
            nome: 'Lanterna',
            categoria: 'Luz',
            espacos: 1,
            descricao: '',
            dados: [],
            criadoEm: '2026-12-01T10:00:00.000Z',
          },
          {
            id: 'c',
            nome: 'Amuleto',
            categoria: '',
            espacos: 0,
            descricao: '',
            dados: [],
            criadoEm: '2026-12-01T10:00:00.000Z',
          },
        ] satisfies ItemDoMestre[],
      }),
      'GET /api/personagens/chr_davi': json(200, { personagem: personagem({}, { itens: [] }) }),
    });
    render(
      <ToastProvider>
        <AbaItens
          personagemId={null}
          versao={0}
          mesa={{
            visao: { ...VISAO, papel: 'mestre' },
            meuId: 'usr_9',
            personagens: PERSONAGENS,
            versoes: {},
            enviar: vi.fn().mockResolvedValue({ ok: true }),
          }}
        />
      </ToastProvider>,
    );
    const secao = await screen.findByRole('region', { name: 'Entregar do Escudo' });
    const filtro = await within(secao).findByLabelText<HTMLSelectElement>('Categoria do Escudo');
    expect([...filtro.options].map((o) => o.textContent)).toEqual([
      'Todas as categorias (3)',
      'Armas (1)',
      'Luz (1)',
      'Outros (1)',
    ]);
    fireEvent.change(filtro, { target: { value: 'Luz' } });
    expect(within(secao).getByText('Lanterna')).toBeTruthy();
    expect(within(secao).queryByText('Facão')).toBeNull();
    fireEvent.change(filtro, { target: { value: 'Outros' } });
    expect(within(secao).getByText('Amuleto')).toBeTruthy();
    expect(within(secao).queryByText('Lanterna')).toBeNull();
  });
});

describe('paginação do Entregar do Escudo', () => {
  it('mostra 8 por página, navega e volta à primeira ao buscar', async () => {
    const itens: ItemDoMestre[] = Array.from({ length: 10 }, (_, i) => ({
      id: `itm_${String(i)}`,
      nome: `Item ${String(i + 1).padStart(2, '0')}`,
      categoria: 'Armas',
      espacos: 0,
      descricao: '',
      dados: [],
      criadoEm: '2026-12-01T10:00:00.000Z',
    }));
    servidor({
      'GET /api/me/itens': json(200, { itens }),
      'GET /api/personagens/chr_davi': json(200, { personagem: personagem({}, { itens: [] }) }),
    });
    render(
      <ToastProvider>
        <AbaItens
          personagemId={null}
          versao={0}
          mesa={{
            visao: { ...VISAO, papel: 'mestre' },
            meuId: 'usr_9',
            personagens: PERSONAGENS,
            versoes: {},
            enviar: vi.fn().mockResolvedValue({ ok: true }),
          }}
        />
      </ToastProvider>,
    );
    const secao = await screen.findByRole('region', { name: 'Entregar do Escudo' });
    await within(secao).findByText('Item 01');
    expect(within(secao).getAllByText(/^Item \d+$/)).toHaveLength(8);
    expect(within(secao).queryByText('Item 09')).toBeNull();

    const paginas = within(secao).getByRole('navigation', { name: 'Páginas do Escudo' });
    fireEvent.click(within(paginas).getByRole('button', { name: /Próxima/ }));
    expect(within(secao).getByText('Item 10')).toBeTruthy();
    expect(within(secao).queryByText('Item 01')).toBeNull();

    fireEvent.change(within(secao).getByLabelText('Buscar no Escudo'), {
      target: { value: 'item 0' },
    });
    expect(within(secao).getByText('Item 01')).toBeTruthy();
  });
});

describe('mira de itens táticos no combate', () => {
  it('Spray de pimenta entra em mira no palco com mapa ou pede alvo direto sem mapa; Taser abre mira da arma', async () => {
    const itensTaticos: ItemDaFicha[] = [
      pronto('Spray de pimenta', 'spray'),
      pronto('Taser', 'taser'),
    ];
    servidor({
      'GET /api/personagens/chr_davi': json(200, {
        personagem: personagem({}, { itens: itensTaticos }),
      }),
    });
    const combateAtivo = {
      ativo: true,
      rodada: 1,
      turnoIndex: 0,
      participantes: [
        {
          id: 'p_davi',
          tipo: 'jogador' as const,
          nome: 'Davi',
          tokenId: 'tok_davi',
          donoId: 'usr_1',
          personagemId: 'chr_davi',
          iniciativa: 12,
          oculto: false,
          incapacitado: false,
          condicoes: [],
        },
        {
          id: 'p_zumbi',
          tipo: 'npc' as const,
          nome: 'Zumbi',
          tokenId: 'tok_z',
          donoId: null,
          personagemId: null,
          iniciativa: 8,
          oculto: false,
          incapacitado: false,
          condicoes: [],
        },
      ],
    };
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    const aoMirarItem = vi.fn();
    const aoMirarArma = vi.fn();

    render(
      <ToastProvider>
        <AbaItens
          personagemId="chr_davi"
          versao={0}
          mesa={{
            visao: {
              ...VISAO,
              combate: combateAtivo,
              mapa: {
                id: 'map_1',
                nome: 'Rua',
                imagem: 'x',
                largura: 1000,
                altura: 1000,
                grade: { celula: 64, deslocamentoX: 0, deslocamentoY: 0 },
              },
              tokens: [
                {
                  id: 'tok_davi',
                  nome: 'Davi',
                  imagem: null,
                  x: 100,
                  y: 100,
                  tamanho: 1,
                  oculto: false,
                  personagemId: 'chr_davi',
                  donoId: 'usr_1',
                },
              ],
            },
            meuId: 'usr_1',
            personagens: PERSONAGENS,
            versoes: {},
            enviar,
            aoMirarItem,
            aoMirarArma,
          }}
        />
      </ToastProvider>,
    );

    const borrifar = await screen.findByRole('button', { name: /Borrifar/ });
    fireEvent.click(borrifar);
    expect(aoMirarItem).toHaveBeenCalledWith(
      expect.objectContaining({
        personagemId: 'chr_davi',
        atacanteId: 'p_davi',
        acaoIndex: 0,
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: /Choque/ }));
    expect(aoMirarArma).toHaveBeenCalledWith({ atacanteId: 'p_davi', indiceArma: 1 });

    // Sem callbacks de mira de mapa (ex.: sem mapa), Spray abre o seletor de alvo direto.
    cleanup();
    servidor({
      'GET /api/personagens/chr_davi': json(200, {
        personagem: personagem({}, { itens: itensTaticos }),
      }),
    });
    render(
      <ToastProvider>
        <AbaItens
          personagemId="chr_davi"
          versao={0}
          mesa={{
            visao: { ...VISAO, combate: combateAtivo },
            meuId: 'usr_1',
            personagens: PERSONAGENS,
            versoes: {},
            enviar,
          }}
        />
      </ToastProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: /Borrifar/ }));
    const seletorAlvo = screen.getByLabelText('Alvo de Spray de pimenta');
    expect((seletorAlvo as HTMLSelectElement).value).toBe('p_zumbi');
    fireEvent.click(screen.getByRole('button', { name: 'Usar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'item.use',
        itemId: 'spray',
        acaoIndex: 0,
        alvoParticipanteId: 'p_zumbi',
      });
    });

    // Granadas: clicar em Lançar entra em mira de área no palco (fragmentação e fumaça).
    cleanup();
    const granadas: ItemDaFicha[] = [
      pronto('Granada de fragmentação', 'frag'),
      pronto('Granada de fumaça', 'fumaca'),
    ];
    servidor({
      'GET /api/personagens/chr_davi': json(200, {
        personagem: personagem({}, { itens: granadas }),
      }),
    });
    const aoMirarGranada = vi.fn();
    render(
      <ToastProvider>
        <AbaItens
          personagemId="chr_davi"
          versao={0}
          mesa={{
            visao: {
              ...VISAO,
              combate: combateAtivo,
              mapa: {
                id: 'map_1',
                nome: 'Rua',
                imagem: 'x',
                largura: 1000,
                altura: 1000,
                grade: { celula: 64, deslocamentoX: 0, deslocamentoY: 0 },
              },
              tokens: [
                {
                  id: 'tok_davi',
                  nome: 'Davi',
                  imagem: null,
                  x: 100,
                  y: 100,
                  tamanho: 1,
                  oculto: false,
                  personagemId: 'chr_davi',
                  donoId: 'usr_1',
                },
              ],
            },
            meuId: 'usr_1',
            personagens: PERSONAGENS,
            versoes: {},
            enviar,
            aoMirarItem: aoMirarGranada,
          }}
        />
      </ToastProvider>,
    );
    const botoesLancar = await screen.findAllByRole('button', { name: /Lançar/ });
    expect(botoesLancar).toHaveLength(2);
    const primeiro = botoesLancar[0];
    if (primeiro) fireEvent.click(primeiro);
    expect(aoMirarGranada).toHaveBeenCalledTimes(1);
    const pedido = aoMirarGranada.mock.calls[0]?.[0] as
      | {
          origemTokenId: string | null;
          acaoIndex: number;
          acao: { alvo: string; raioQuadrados?: number };
        }
      | undefined;
    expect(pedido).toMatchObject({
      origemTokenId: 'tok_davi',
      acaoIndex: 0,
      acao: { alvo: 'area', raioQuadrados: 3 },
    });

    // Óculos de visão térmica vestido aparece nos passivos ativos ignorando escuridão/fumaça.
    cleanup();
    const oculos = pronto('Óculos de visão térmica', 'oculos', { equipado: true });
    servidor({
      'GET /api/personagens/chr_davi': json(200, {
        personagem: personagem({}, { itens: [oculos] }),
      }),
    });
    render(
      <ToastProvider>
        <AbaItens
          personagemId="chr_davi"
          versao={0}
          mesa={{ visao: VISAO, meuId: 'usr_1', personagens: PERSONAGENS, versoes: {}, enviar }}
        />
      </ToastProvider>,
    );
    expect(await screen.findByText('Visão térmica (ignora escuridão e fumaça)')).toBeTruthy();

    // Maldição pendente exibe ações rápidas Testar Disciplina DT 7 e −1 PD.
    cleanup();
    servidor({
      'GET /api/personagens/chr_davi': json(200, {
        personagem: personagem(
          {},
          {
            itens: [
              pronto('Lente da verdade (Amaldiçoado · Conhecimento)', 'lente', { ligado: true }),
            ],
          },
        ),
      }),
    });
    const enviarMaldicao = vi.fn().mockResolvedValue({ ok: true });
    render(
      <ToastProvider>
        <AbaItens
          personagemId="chr_davi"
          versao={0}
          mesa={{
            visao: {
              ...VISAO,
              usosDeItens: [
                {
                  id: 'uso_1',
                  em: '2026-12-18T12:00:00.000Z',
                  autorId: 'usr_1',
                  personagemId: 'chr_davi',
                  personagemNome: 'Davi',
                  itemId: 'lente',
                  itemNome: 'Lente da verdade',
                  acaoNome: 'Bônus',
                  tipo: 'rolar',
                  alvoPersonagemId: null,
                  alvoNome: null,
                  rolagem: { expressao: 'd6', dados: [4], total: 4 },
                  valor: 4,
                  detalhes: ['Maldição: A cada uso, Disciplina DT 7 ou sofre 1 de dano mental.'],
                  gastouCarga: false,
                  estado: 'anunciado',
                  maldicao: {
                    gatilho: 'ao-usar',
                    descricao: 'A cada uso, Disciplina DT 7 ou sofre 1 de dano mental.',
                    periciaId: 'disciplina',
                    dt: 7,
                    danoPd: 1,
                    estado: 'pendente',
                  },
                },
              ],
            },
            meuId: 'usr_1',
            personagens: PERSONAGENS,
            versoes: {},
            enviar: enviarMaldicao,
          }}
        />
      </ToastProvider>,
    );
    expect(await screen.findByText('Maldição pendente')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Testar Disciplina DT 7' }));
    await waitFor(() => {
      expect(enviarMaldicao).toHaveBeenCalledWith({
        type: 'item.resolveCurse',
        usoId: 'uso_1',
        acao: 'testar',
      });
    });
    fireEvent.click(screen.getByRole('button', { name: '−1 PD' }));
    await waitFor(() => {
      expect(enviarMaldicao).toHaveBeenCalledWith({
        type: 'item.resolveCurse',
        usoId: 'uso_1',
        acao: 'aplicar',
      });
    });
  });

  it('botão Mostrar no chat envia item.share para jogador e mestre, inclusive item narrativo', async () => {
    servidor({
      'GET /api/personagens/chr_davi': json(200, {
        personagem: personagem(
          {},
          {
            itens: [
              {
                id: 'chave_porao',
                nome: 'Chave enferrujada',
                categoria: 'Pista',
                descricao: 'Abre o cadeado do porão.',
                espacos: 0,
              },
            ],
          },
        ),
      }),
    });
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    render(
      <ToastProvider>
        <AbaItens
          personagemId="chr_davi"
          versao={0}
          mesa={{ visao: VISAO, meuId: 'usr_1', personagens: PERSONAGENS, versoes: {}, enviar }}
        />
      </ToastProvider>,
    );
    expect(await screen.findByText('Chave enferrujada')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar no chat' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'item.share', itemId: 'chave_porao' });
    });

    cleanup();
    const enviarMestre = vi.fn().mockResolvedValue({ ok: true });
    render(
      <ToastProvider>
        <AbaItens
          personagemId={null}
          versao={0}
          mesa={{
            visao: { ...VISAO, papel: 'mestre' },
            meuId: 'usr_mestre',
            personagens: PERSONAGENS,
            versoes: {},
            enviar: enviarMestre,
          }}
        />
      </ToastProvider>,
    );
    expect(await screen.findByText('Chave enferrujada')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar no chat' }));
    await waitFor(() => {
      expect(enviarMestre).toHaveBeenCalledWith({
        type: 'item.share',
        personagemId: 'chr_davi',
        itemId: 'chave_porao',
      });
    });
  });

  it('botão Passar para aliado destaca quem está online/na cena e envia item.transfer', async () => {
    const personagensComStatus = [
      { id: 'chr_davi', donoId: 'usr_1', nome: 'Davi', perfil: 'executor' as const },
      { id: 'chr_bia', donoId: 'usr_2', nome: 'Bia', perfil: 'analista' as const },
      { id: 'chr_caio', donoId: 'usr_3', nome: 'Caio', perfil: 'vigilante' as const },
    ];
    servidor({
      'GET /api/personagens/chr_davi': json(200, {
        personagem: personagem(
          {},
          {
            itens: [{ id: 'chave_porao', nome: 'Chave enferrujada', descricao: '', espacos: 0 }],
          },
        ),
      }),
    });
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    render(
      <ToastProvider>
        <AbaItens
          personagemId="chr_davi"
          versao={0}
          mesa={{
            visao: {
              ...VISAO,
              tokens: [
                {
                  id: 'tok_caio',
                  nome: 'Caio',
                  imagem: null,
                  personagemId: 'chr_caio',
                  donoId: 'usr_3',
                  x: 100,
                  y: 100,
                  tamanho: 1,
                  oculto: false,
                },
              ],
            },
            meuId: 'usr_1',
            personagens: personagensComStatus,
            online: [
              { id: 'usr_3', nome: 'Jogador Caio', papel: 'jogador', personagemId: 'chr_caio' },
            ],
            versoes: {},
            enviar,
          }}
        />
      </ToastProvider>,
    );
    expect(await screen.findByText('Chave enferrujada')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Passar para aliado' }));
    const seletor = screen.getByRole<HTMLSelectElement>('combobox', {
      name: 'Passar Chave enferrujada para',
    });
    const opcoes = [...seletor.options].map((o) => o.textContent);
    expect(opcoes).toEqual(['Caio (online · na cena)', 'Bia']);
    expect(seletor.value).toBe('chr_caio');

    fireEvent.click(screen.getByRole('button', { name: 'Passar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'item.transfer',
        itemId: 'chave_porao',
        destinoPersonagemId: 'chr_caio',
      });
    });

    cleanup();
    const enviarMestre = vi.fn().mockResolvedValue({ ok: true });
    render(
      <ToastProvider>
        <AbaItens
          personagemId={null}
          versao={0}
          mesa={{
            visao: { ...VISAO, papel: 'mestre' },
            meuId: 'usr_mestre',
            personagens: personagensComStatus,
            versoes: {},
            enviar: enviarMestre,
          }}
        />
      </ToastProvider>,
    );
    expect(await screen.findByText('Chave enferrujada')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Passar para aliado' }));
    fireEvent.click(screen.getByRole('button', { name: 'Passar' }));
    await waitFor(() => {
      expect(enviarMestre).toHaveBeenCalledWith({
        type: 'item.transfer',
        personagemId: 'chr_davi',
        itemId: 'chave_porao',
        destinoPersonagemId: 'chr_bia',
      });
    });
  });

  it('botão Largar no mapa aparece só com mapa ativo e envia item.drop', async () => {
    servidor({
      'GET /api/personagens/chr_davi': json(200, {
        personagem: personagem(
          {},
          {
            itens: [{ id: 'chave_porao', nome: 'Chave enferrujada', descricao: '', espacos: 0 }],
          },
        ),
      }),
    });
    const enviarSemMapa = vi.fn().mockResolvedValue({ ok: true });
    render(
      <ToastProvider>
        <AbaItens
          personagemId="chr_davi"
          versao={0}
          mesa={{
            visao: { ...VISAO, mapa: null },
            meuId: 'usr_1',
            personagens: PERSONAGENS,
            versoes: {},
            enviar: enviarSemMapa,
          }}
        />
      </ToastProvider>,
    );
    expect(await screen.findByText('Chave enferrujada')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Largar no mapa' })).toBeNull();

    cleanup();
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    render(
      <ToastProvider>
        <AbaItens
          personagemId="chr_davi"
          versao={0}
          mesa={{
            visao: {
              ...VISAO,
              mapa: {
                id: 'map_1',
                nome: 'Sala',
                imagem: 'a.webp',
                largura: 800,
                altura: 600,
                grade: { celula: 80, deslocamentoX: 0, deslocamentoY: 0 },
              },
            },
            meuId: 'usr_1',
            personagens: PERSONAGENS,
            versoes: {},
            enviar,
          }}
        />
      </ToastProvider>,
    );
    expect(await screen.findByText('Chave enferrujada')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Largar no mapa' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({ type: 'item.drop', itemId: 'chave_porao' });
    });
  });
});
