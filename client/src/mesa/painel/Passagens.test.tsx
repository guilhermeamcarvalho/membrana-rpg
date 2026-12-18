// Ferramenta "Passagens" (issue 230): criar pede a cena e o nome, depois o ponto no mapa; a lista
// atravessa, esconde e apaga. O cartão no mapa: o jogador atravessa só a livre.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type {
  AreaDoBreu,
  ComandoDaMesa,
  MapaNaMesa,
  PassagemNaMesa,
  PassagemParaJogador,
  PortaNaMesa,
  SalaNaMesa,
} from '@membrana/shared';
import { ToastProvider } from '../../ui/index.ts';
import type { Ponto } from '../camera.ts';
import { CartaoPassagem } from '../CartaoPassagem.tsx';
import { FerramentaDePassagens, type CenaDoCaso } from './Passagens.tsx';
import { PedidosDePassagem } from '../PedidosDePassagem.tsx';

afterEach(cleanup);

const RUA: MapaNaMesa = {
  id: 'map_rua',
  nome: 'Rua',
  imagem: 'mapa:porao',
  largura: 1000,
  altura: 800,
  grade: { celula: 50, deslocamentoX: 0, deslocamentoY: 0 },
};
const cena = (id: string, nome: string): CenaDoCaso => ({
  id,
  nome,
  imagem: 'mapa:porao',
  largura: 1000,
  altura: 800,
});
const CENAS = [cena('map_rua', 'Rua'), cena('map_porao', 'Porão')];
const ESCADA: PassagemNaMesa = {
  id: 'prt_1',
  destinoMapaId: 'map_porao',
  rotulo: 'Escada para o porão',
  icone: 'escada',
  x: 10,
  y: 20,
  area: null,
  chegada: null,
  trazerGrupo: true,
  oculto: false,
  acesso: 'mestre',
  tranca: null,
  estadoTranca: null,
};

function montar(passagens: PassagemNaMesa[] = [], cenas = CENAS) {
  const enviar = vi.fn<(comando: ComandoDaMesa) => Promise<{ ok: true }>>(() =>
    Promise.resolve({ ok: true }),
  );
  let aoClicar: ((ponto: Ponto) => void) | null = null;
  let desenho: { traco: string; aoDesenhar: (area: Ponto[]) => void } | null = null;
  render(
    <ToastProvider>
      <FerramentaDePassagens
        passagens={passagens}
        mapa={RUA}
        cenas={cenas}
        enviar={enviar}
        aoEscolherNoMapa={(cb) => {
          aoClicar = cb;
        }}
        aoDesenharNoMapa={(traco, aoDesenhar) => {
          desenho = { traco, aoDesenhar };
        }}
      />
    </ToastProvider>,
  );
  return {
    enviar,
    clicarNoMapa: (ponto: Ponto) => aoClicar?.(ponto),
    desenho: () => desenho,
  };
}

describe('Ferramenta de passagens', () => {
  it('nova passagem: escolhe a cena (o nome vem dela), depois o lugar no mapa', async () => {
    const { enviar, clicarNoMapa } = montar();
    fireEvent.click(screen.getByRole('button', { name: 'Nova passagem' }));
    const modal = screen.getByRole('dialog', { name: 'Nova passagem' });
    // A cena que está na mesa não é destino.
    const destino = within(modal).getByRole('combobox', { name: 'Leva a qual cena?' });
    expect(within(destino).queryByRole('option', { name: 'Rua' })).toBeNull();

    fireEvent.click(within(modal).getByRole('button', { name: 'Escolher o lugar no mapa' }));
    expect(within(modal).getByText('Escolha a cena para onde a passagem leva.')).toBeTruthy();

    fireEvent.change(destino, { target: { value: 'map_porao' } });
    expect(within(modal).getByRole('textbox', { name: /Nome da passagem/ })).toHaveProperty(
      'value',
      'Porão',
    );
    fireEvent.click(within(modal).getByRole('button', { name: 'Livre' }));
    fireEvent.click(within(modal).getByRole('button', { name: 'Escolher o lugar no mapa' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Nova passagem' })).toBeNull();
    });
    expect(enviar).not.toHaveBeenCalled();

    clicarNoMapa({ x: 120, y: 340 });
    expect(enviar).toHaveBeenCalledWith({
      type: 'portal.create',
      destinoMapaId: 'map_porao',
      rotulo: 'Porão',
      icone: 'porta',
      acesso: 'livre',
      oculto: false,
      trazerGrupo: true,
      criarVolta: true,
      x: 120,
      y: 340,
    });
  });

  it('sem outra cena no caso, explica em vez de oferecer a passagem', () => {
    montar([], [cena('map_rua', 'Rua')]);
    expect(screen.getByText('Só há esta cena')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Nova passagem' })).toBeNull();
  });

  it('a lista diz para onde leva, esconde e atravessa', () => {
    const { enviar } = montar([ESCADA]);
    expect(screen.getByText('Porão')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Visível para os jogadores' }));
    expect(enviar).toHaveBeenCalledWith({
      type: 'portal.update',
      passagemId: 'prt_1',
      oculto: true,
    });
    fireEvent.click(screen.getByRole('button', { name: 'Atravessar' }));
    expect(enviar).toHaveBeenCalledWith({ type: 'portal.enter', passagemId: 'prt_1' });
  });

  it('editar manda só a configuração, sem pedir o lugar de novo', async () => {
    const { enviar } = montar([ESCADA]);
    fireEvent.click(screen.getByRole('button', { name: 'Editar passagem Escada para o porão' }));
    const modal = screen.getByRole('dialog', { name: /Editar passagem/ });
    expect(within(modal).queryByRole('checkbox', { name: /passagem de volta/ })).toBeNull();
    fireEvent.click(within(modal).getByRole('checkbox', { name: 'Escondida dos jogadores' }));
    fireEvent.click(within(modal).getByRole('button', { name: 'Salvar passagem' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'portal.update',
        passagemId: 'prt_1',
        destinoMapaId: 'map_porao',
        rotulo: 'Escada para o porão',
        icone: 'escada',
        acesso: 'mestre',
        oculto: true,
        trazerGrupo: true,
        chegada: null,
      });
    });
  });

  it('a tranca: escolher um modelo manda a configuração; tirar manda null', async () => {
    const { enviar } = montar([ESCADA]);
    fireEvent.click(screen.getByRole('button', { name: 'Editar passagem Escada para o porão' }));
    let modal = screen.getByRole('dialog', { name: /Editar passagem/ });
    const tranca = within(modal).getByRole('combobox', { name: 'Tranca da passagem' });
    expect(tranca).toHaveProperty('value', 'nenhuma');
    fireEvent.change(tranca, { target: { value: '0' } });
    expect(within(modal).getByText(/A senha é sorteada/)).toBeTruthy();
    fireEvent.click(within(modal).getByRole('button', { name: 'Salvar passagem' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'portal.update',
          tranca: {
            dados: { quantidade: 2, faces: 4 },
            tentativasMaximas: 6,
            arrombar: { dt: 6, pa: 6 },
          },
        }),
      );
    });

    cleanup();
    const trancada: PassagemNaMesa = {
      ...ESCADA,
      tranca: {
        dados: { quantidade: 2, faces: 4 },
        tentativasMaximas: 6,
        arrombar: { dt: 6, pa: 10 },
      },
      estadoTranca: null,
    };
    const outro = montar([trancada]);
    expect(screen.getByText('Trancada')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Editar passagem Escada para o porão' }));
    modal = screen.getByRole('dialog', { name: /Editar passagem/ });
    fireEvent.change(within(modal).getByRole('combobox', { name: 'Tranca da passagem' }), {
      target: { value: 'nenhuma' },
    });
    fireEvent.click(within(modal).getByRole('button', { name: 'Salvar passagem' }));
    await waitFor(() => {
      expect(outro.enviar).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'portal.update', tranca: null }),
      );
    });
  });

  it('nova passagem de área: desenha no mapa e manda o polígono', async () => {
    const { enviar, desenho } = montar();
    fireEvent.click(screen.getByRole('button', { name: 'Nova passagem' }));
    const modal = screen.getByRole('dialog', { name: 'Nova passagem' });
    fireEvent.change(within(modal).getByRole('combobox', { name: 'Leva a qual cena?' }), {
      target: { value: 'map_porao' },
    });
    fireEvent.click(within(modal).getByRole('button', { name: 'Retângulo' }));
    fireEvent.click(within(modal).getByRole('button', { name: 'Desenhar no mapa' }));
    await waitFor(() => {
      expect(desenho()?.traco).toBe('retangulo');
    });
    const area = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ];
    desenho()?.aoDesenhar(area);
    expect(enviar).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'portal.create', destinoMapaId: 'map_porao', area }),
    );
    expect(enviar.mock.calls[0]?.[0]).not.toHaveProperty('x');
  });

  it('marca a chegada na prévia da outra cena, em pixels do mapa', async () => {
    const { enviar } = montar([ESCADA]);
    fireEvent.click(screen.getByRole('button', { name: 'Editar passagem Escada para o porão' }));
    fireEvent.click(screen.getByRole('button', { name: 'Marcar a chegada na outra cena' }));
    const previa = screen.getByRole('button', { name: /Mapa de Porão/ });
    // A prévia aparece com 500 × 400 px na tela; o mapa tem 1000 × 800.
    previa.getBoundingClientRect = () =>
      ({ left: 100, top: 50, width: 500, height: 400 }) as DOMRect;
    fireEvent.click(previa, { clientX: 350, clientY: 150 });
    fireEvent.click(screen.getByRole('button', { name: 'Usar este ponto' }));
    expect(screen.getByText('No ponto marcado da outra cena.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Salvar passagem' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'portal.update', chegada: { x: 500, y: 200 } }),
      );
    });
  });

  it('a passagem de área se redesenha pelo modal', () => {
    const fachada = {
      ...ESCADA,
      area: [
        { x: 0, y: 0 },
        { x: 9, y: 0 },
        { x: 0, y: 9 },
      ],
    };
    const { enviar, desenho } = montar([fachada]);
    fireEvent.click(screen.getByRole('button', { name: 'Editar passagem Escada para o porão' }));
    fireEvent.click(screen.getByRole('button', { name: 'Redesenhar como polígono' }));
    expect(desenho()?.traco).toBe('poligono');
    const nova = [
      { x: 1, y: 1 },
      { x: 5, y: 1 },
      { x: 1, y: 5 },
    ];
    desenho()?.aoDesenhar(nova);
    expect(enviar).toHaveBeenCalledWith({ type: 'portal.update', passagemId: 'prt_1', area: nova });
  });
});

describe('Pedidos para atravessar', () => {
  it('o mestre vê quem pediu e aceita ou recusa', () => {
    const enviar = vi.fn<(comando: ComandoDaMesa) => Promise<{ ok: true }>>(() =>
      Promise.resolve({ ok: true }),
    );
    render(
      <ToastProvider>
        <PedidosDePassagem
          pedidos={[
            { id: 'ppd_1', passagemId: 'prt_1', rotulo: 'Porão', autorId: 'usr_bia', em: '' },
          ]}
          nomes={{ usr_bia: 'Bia' }}
          enviar={enviar}
        />
      </ToastProvider>,
    );
    expect(screen.getByRole('region', { name: 'Pedidos para atravessar' }).textContent).toContain(
      'Bia quer atravessar: Porão',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Recusar' }));
    expect(enviar).toHaveBeenCalledWith({
      type: 'portal.resolveRequest',
      pedidoId: 'ppd_1',
      aceitar: false,
    });
  });
});

describe('Cartão da passagem', () => {
  const doJogador = (acesso: PassagemParaJogador['acesso']): PassagemParaJogador => ({
    id: 'prt_1',
    rotulo: 'Escada para o porão',
    icone: 'escada',
    x: 10,
    y: 20,
    area: null,
    acesso,
    tranca: null,
    estadoTranca: null,
  });

  function abrir(passagem: PassagemNaMesa | PassagemParaJogador, destino: string | null = null) {
    const enviar = vi.fn<(comando: ComandoDaMesa) => Promise<{ ok: true }>>(() =>
      Promise.resolve({ ok: true }),
    );
    const aoFechar = vi.fn();
    render(
      <CartaoPassagem
        passagem={passagem}
        nomeDoDestino={destino}
        enviar={enviar}
        aoFechar={aoFechar}
      />,
    );
    return { enviar, aoFechar };
  }

  it('o jogador atravessa a livre e fecha o cartão', async () => {
    const { enviar, aoFechar } = abrir(doJogador('livre'));
    fireEvent.click(screen.getByRole('button', { name: 'Atravessar' }));
    expect(enviar).toHaveBeenCalledWith({ type: 'portal.enter', passagemId: 'prt_1' });
    await waitFor(() => {
      expect(aoFechar).toHaveBeenCalled();
    });
  });

  it('na do mestre, o jogador não tem botão e sabe o porquê', () => {
    abrir(doJogador('mestre'));
    expect(screen.getByText('Só o mestre abre esta passagem.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Atravessar' })).toBeNull();
  });

  it('na de pedir, o jogador pede; depois de pedir, espera', () => {
    const { enviar } = abrir(doJogador('pedir'));
    expect(screen.queryByRole('button', { name: 'Atravessar' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Pedir para atravessar' }));
    expect(enviar).toHaveBeenCalledWith({ type: 'portal.request', passagemId: 'prt_1' });
    cleanup();
    render(
      <CartaoPassagem
        passagem={doJogador('pedir')}
        nomeDoDestino={null}
        enviar={enviar}
        aoFechar={vi.fn()}
        jaPediu
      />,
    );
    expect(screen.getByText('Pedido enviado. Espere o mestre.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Pedir para atravessar' })).toBeNull();
  });

  const CADEADO = {
    dados: { quantidade: 2, faces: 4 as const },
    tentativasMaximas: 6,
    arrombar: { dt: 6, pa: 10 },
  };
  const FECHADA = {
    tipo: 'tranca' as const,
    tentativasUsadas: 0,
    emperrada: false,
    progressoArrombar: 0,
    aberta: false,
    historico: [],
  };

  it('trancada, o jogador destranca ou arromba e não atravessa', async () => {
    const enviar = vi.fn<(comando: ComandoDaMesa) => Promise<{ ok: true }>>(() =>
      Promise.resolve({ ok: true }),
    );
    render(
      <CartaoPassagem
        passagem={{
          ...doJogador('livre'),
          tranca: { dados: CADEADO.dados, tentativasMaximas: 6 },
          estadoTranca: FECHADA,
        }}
        nomeDoDestino={null}
        enviar={enviar}
        aoFechar={vi.fn()}
        meuPersonagemId="chr_davi"
        ficha={null}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Atravessar' })).toBeNull();
    expect(screen.getByText('Trancada: destranque ou arrombe para passar.')).toBeTruthy();
    fireEvent.change(screen.getByRole('combobox', { name: 'Número 1 da senha' }), {
      target: { value: '3' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Tentar' }));
    expect(enviar).toHaveBeenCalledWith({
      type: 'portal.unlock',
      passagemId: 'prt_1',
      palpite: [3, 1],
      personagemId: 'chr_davi',
    });
    const arrombar = screen.getByRole('button', { name: /Arrombar/ });
    await waitFor(() => {
      expect(arrombar).toHaveProperty('disabled', false);
    });
    fireEvent.click(arrombar);
    expect(enviar).toHaveBeenCalledWith({
      type: 'portal.force',
      passagemId: 'prt_1',
      personagemId: 'chr_davi',
    });
  });

  it('aberta, o jogador atravessa; a tranca aparece aberta', () => {
    render(
      <CartaoPassagem
        passagem={{
          ...doJogador('livre'),
          tranca: { dados: CADEADO.dados, tentativasMaximas: 6 },
          estadoTranca: { ...FECHADA, aberta: true },
        }}
        nomeDoDestino={null}
        enviar={vi.fn()}
        aoFechar={vi.fn()}
        ficha={null}
      />,
    );
    expect(screen.getByText('Aberta')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Atravessar' })).toBeTruthy();
  });

  it('trancada, o mestre vê a senha e abre com a chave', () => {
    const { enviar } = abrir(
      { ...ESCADA, tranca: CADEADO, estadoTranca: { ...FECHADA, senha: [3, 1] } },
      'Porão',
    );
    expect(screen.getByText('3 · 1')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Atravessar' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir com a chave' }));
    expect(enviar).toHaveBeenCalledWith({
      type: 'portal.lock',
      passagemId: 'prt_1',
      acao: 'abrirChave',
    });
  });

  it('o mestre vê para onde leva e atravessa qualquer uma', () => {
    abrir(ESCADA, 'Porão');
    expect(screen.getByText('Porão')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Atravessar' })).toBeTruthy();
  });

  it('a recusa do servidor aparece no cartão', async () => {
    const enviar = vi.fn(() =>
      Promise.resolve({ ok: false as const, motivo: 'Esse mapa não existe mais.' }),
    );
    render(
      <CartaoPassagem passagem={ESCADA} nomeDoDestino="Porão" enviar={enviar} aoFechar={vi.fn()} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Atravessar' }));
    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      'Esse mapa não existe mais.',
    );
  });
});

describe('Portas internas no painel Passagens (issue 231)', () => {
  it('cria porta vinculada a sala e área de breu, alterna aberta/fechada e apaga', async () => {
    const enviar = vi.fn<(c: ComandoDaMesa) => Promise<{ ok: true }>>(() =>
      Promise.resolve({ ok: true }),
    );
    let aoClicar: (ponto: Ponto) => void = () => undefined;
    const sala: SalaNaMesa = {
      id: 'rom_1',
      nome: 'Arquivo',
      area: [
        { x: 10, y: 10 },
        { x: 100, y: 10 },
        { x: 100, y: 100 },
      ],
      notasMestre: '',
    };
    const breu: AreaDoBreu[] = [
      {
        id: 'nev_1',
        modo: 'cobrir',
        forma: { tipo: 'retangulo', x: 20, y: 20, largura: 80, altura: 60 },
      },
    ];
    const porta: PortaNaMesa = {
      id: 'dor_1',
      rotulo: 'Porta do arquivo',
      x: 50,
      y: 60,
      aberta: false,
      oculto: false,
      acesso: 'livre',
      salaId: 'rom_1',
      breuIds: ['nev_1'],
      tranca: null,
      estadoTranca: null,
    };

    render(
      <ToastProvider>
        <FerramentaDePassagens
          passagens={[]}
          portas={[porta]}
          salas={[sala]}
          breu={breu}
          mapa={RUA}
          cenas={CENAS}
          enviar={enviar}
          aoEscolherNoMapa={(cb) => {
            aoClicar = cb;
          }}
          aoDesenharNoMapa={vi.fn()}
        />
      </ToastProvider>,
    );

    const seg = screen.getByRole('group', { name: 'Tipo no painel Passagens' });
    fireEvent.click(within(seg).getByRole('button', { name: 'Portas internas' }));

    expect(screen.getByText(/Revela: sala Arquivo \+ 1 área\(s\) de Breu\./)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Abrir' }));
    expect(enviar).toHaveBeenCalledWith({ type: 'door.toggle', portaId: 'dor_1' });

    fireEvent.click(screen.getByRole('button', { name: 'Nova porta' }));
    const modal = screen.getByRole('dialog', { name: 'Nova porta interna' });
    fireEvent.change(within(modal).getByLabelText('Nome da porta'), {
      target: { value: 'Porta lateral' },
    });
    fireEvent.change(within(modal).getByLabelText('Sala vinculada (revela o Breu ao abrir)'), {
      target: { value: 'rom_1' },
    });
    fireEvent.click(within(modal).getByRole('checkbox', { name: /Área 1/ }));
    fireEvent.click(within(modal).getByRole('button', { name: 'Escolher o lugar no mapa' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Nova porta interna' })).toBeNull();
    });

    aoClicar({ x: 140, y: 260 });
    expect(enviar).toHaveBeenCalledWith({
      type: 'door.create',
      rotulo: 'Porta lateral',
      x: 140,
      y: 260,
      acesso: 'livre',
      oculto: false,
      salaId: 'rom_1',
      breuIds: ['nev_1'],
    });
  });
});
