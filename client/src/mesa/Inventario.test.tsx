// Aba Itens da mesa (issue 240): equipados primeiro, passivos no topo, botões que mandam o comando
// certo, cura com alvo e teste, usos recentes com Aplicar e Desfazer.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
  armasDosItens,
  ITENS_PRONTOS,
  type ItemDaFicha,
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
        .getByRole('button', { name: 'Rajada · RA+3 (Médio · 1 carga)' })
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
