import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { fichaDoDavi, type PoiNaMesa, type PoiParaJogador } from '@membrana/shared';
import { ToastProvider } from '../ui/index.ts';
import { CartaoPoi } from './CartaoPoi.tsx';

afterEach(cleanup);

function poiExemplo(sobrepor: Partial<PoiParaJogador> = {}): PoiParaJogador {
  return {
    id: 'poi_1',
    numero: 1,
    nome: 'Mesa do radialista',
    descricao: 'Papéis espalhados e um microfone desligado.',
    x: 200,
    y: 200,
    pericias: [{ periciaId: 'pesquisa' }, { periciaId: 'percepcao' }],
    periciasEsgotadas: ['pesquisa'],
    informacoes: [
      { id: 'inf_1', descoberta: true, periciaId: 'pesquisa', texto: 'Registro de 1998.' },
      { id: 'inf_2', descoberta: true, periciaId: 'percepcao', texto: 'Marca de cinza.' },
      { id: 'inf_3', descoberta: false },
    ],
    desafio: null,
    tudoDescoberto: false,
    ...sobrepor,
  };
}

function poiDoMestre(): PoiNaMesa {
  return {
    id: 'poi_1',
    salaId: null,
    numero: 1,
    nome: 'Mesa do radialista',
    descricao: 'Papéis espalhados e um microfone desligado.',
    x: 200,
    y: 200,
    pericias: [{ periciaId: 'pesquisa' }, { periciaId: 'percepcao' }],
    informacoes: [
      {
        id: 'inf_1',
        periciaId: 'pesquisa',
        nivel: 6,
        texto: 'Registro de 1998.',
        descoberta: true,
      },
      {
        id: 'inf_2',
        periciaId: 'percepcao',
        nivel: 10,
        texto: 'Gravador escondido sob o tampo.',
        descoberta: false,
      },
    ],
    desafio: null,
    contextoMestre: 'Anselmo gravou a última fita aqui antes de sumir.',
  };
}

describe('CartaoPoi (issue 194)', () => {
  it('mostra o dado do jogador, avisa quando a perícia está esgotada e agrupa descobertas por perícia', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    const davi = fichaDoDavi();
    const ficha = {
      ...davi,
      pericias: { ...davi.pericias, pesquisa: 'd6' as const, percepcao: 'd8' as const },
    };

    render(
      <ToastProvider>
        <CartaoPoi
          poi={poiExemplo()}
          papel="jogador"
          meuPersonagemId="chr_davi"
          ficha={ficha}
          novasInfoIds={[]}
          enviar={enviar}
          aoFechar={vi.fn()}
        />
      </ToastProvider>,
    );

    // Mostra o dado do jogador em cada perícia disponível.
    expect(screen.getByRole('radio', { name: 'Pesquisa · d6' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(screen.getByRole('radio', { name: 'Percepção · d8' }).getAttribute('aria-checked')).toBe(
      'false',
    );

    // Pesquisa está esgotada -> exibe o aviso de que examinar ainda custa 1 PD sem revelar nada.
    expect(
      screen.getByText(
        /Nada mais a descobrir com esta perícia — examinar ainda custa 1 PD sem revelar nada/i,
      ),
    ).toBeTruthy();

    // Trocar para Percepção (que ainda tem pendência) remove o aviso e atualiza Investigar e Examinar.
    fireEvent.click(screen.getByRole('radio', { name: 'Percepção · d8' }));
    expect(screen.queryByText(/Nada mais a descobrir com esta perícia/i)).toBeNull();
    expect(
      screen.getByText(/Percepção \(d8\) · rola o teste \(grátis, não perde PD\)/),
    ).toBeTruthy();
    expect(screen.getByText(/Percepção \(d8\) · libera até DT 8 sem rolar \(−1 PD\)/)).toBeTruthy();

    // Clicar em Investigar envia a perícia escolhida.
    fireEvent.click(screen.getByRole('button', { name: /Investigar/ }));
    expect(enviar).toHaveBeenCalledWith({
      type: 'poi.investigate',
      poiId: 'poi_1',
      modo: 'investigar',
      periciaId: 'percepcao',
      personagemId: 'chr_davi',
    });

    // Clicar em Examinar envia modo 'examinar' e, quando nada novo revela, orienta a tentar Investigar.
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Examinar/ }).hasAttribute('disabled')).toBe(false);
    });
    fireEvent.click(screen.getByRole('button', { name: /Examinar/ }));
    expect(enviar).toHaveBeenCalledWith({
      type: 'poi.investigate',
      poiId: 'poi_1',
      modo: 'examinar',
      periciaId: 'percepcao',
      personagemId: 'chr_davi',
    });

    await waitFor(() => {
      expect(
        screen.getByText(
          /Com Percepção \(d8\) nada novo até DT 8 — tente Investigar para rolar o teste/i,
        ),
      ).toBeTruthy();
    });

    // Informações descobertas aparecem agrupadas por perícia; o que falta descobrir não aparece.
    expect(screen.getByLabelText('Descobertas de Pesquisa').textContent).toContain(
      'Registro de 1998.',
    );
    expect(screen.getByLabelText('Descobertas de Percepção').textContent).toContain(
      'Marca de cinza.',
    );
    expect(screen.queryByLabelText('Informação oculta')).toBeNull();
    expect(screen.queryByText(/escondida/)).toBeNull();
    // O jogador vê o "?" e não o número do ponto.
    expect(
      screen.getByRole('dialog', { name: 'Ponto de interesse: Mesa do radialista' }),
    ).toBeTruthy();
    expect(document.querySelector('.selo-poi-numero')?.textContent).toBe('?');
  });

  it('investigação generosa: o 1º examinar do ponto sai de graça, mesmo com 0 PD', () => {
    const davi = fichaDoDavi();
    render(
      <ToastProvider>
        <CartaoPoi
          poi={poiExemplo({ periciasEsgotadas: [], examinarGratis: true })}
          papel="jogador"
          meuPersonagemId="chr_davi"
          ficha={{ ...davi, pd: 0, pericias: { ...davi.pericias, pesquisa: 'd6' } }}
          novasInfoIds={[]}
          enviar={vi.fn().mockResolvedValue({ ok: true })}
          aoFechar={vi.fn()}
        />
      </ToastProvider>,
    );
    expect(screen.getByRole('button', { name: /Examinar/ }).hasAttribute('disabled')).toBe(false);
    expect(
      screen.getByText(
        /Pesquisa \(d6\) · libera até DT 6 sem rolar \(1º examinar do ponto: 0 PD\)/,
      ),
    ).toBeTruthy();
  });

  it('Examinar desabilita com perícia d4 ou 0 PD e libera com Faro do Investigador (v1.2)', () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    const davi = fichaDoDavi();
    const cartao = (ficha: ReturnType<typeof fichaDoDavi>) => (
      <ToastProvider>
        <CartaoPoi
          poi={poiExemplo({ periciasEsgotadas: [] })}
          papel="jogador"
          meuPersonagemId="chr_davi"
          ficha={ficha}
          novasInfoIds={[]}
          enviar={enviar}
          aoFechar={vi.fn()}
        />
      </ToastProvider>
    );

    const { rerender } = render(
      cartao({ ...davi, pericias: { ...davi.pericias, pesquisa: 'd4' } }),
    );
    expect(screen.getByRole('button', { name: /Examinar/ }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByText(/Examinar exige a perícia em d6 ou mais\./)).toBeTruthy();

    rerender(cartao({ ...davi, pd: 0, pericias: { ...davi.pericias, pesquisa: 'd6' } }));
    expect(screen.getByRole('button', { name: /Examinar/ }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByText(/Examinar custa 1 PD, e o personagem está sem PD\./)).toBeTruthy();

    rerender(
      cartao({
        ...davi,
        ocupacao: 'Investigador',
        pd: 0,
        pericias: { ...davi.pericias, pesquisa: 'd6' },
      }),
    );
    expect(screen.getByRole('button', { name: /Examinar/ }).hasAttribute('disabled')).toBe(false);
    expect(
      screen.getByText(/Pesquisa \(d6\) · libera até DT 6 sem rolar \(Faro: 0 PD\)/),
    ).toBeTruthy();
  });

  it('na visão do mestre mostra o segredo do mestre e todas as informações disponíveis, sem botões de teste do jogador', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });

    render(
      <ToastProvider>
        <CartaoPoi
          poi={poiDoMestre()}
          papel="mestre"
          meuPersonagemId={null}
          novasInfoIds={[]}
          enviar={enviar}
          aoFechar={vi.fn()}
        />
      </ToastProvider>,
    );

    // Não mostra botões de teste do jogador.
    expect(screen.queryByRole('button', { name: /Investigar/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Examinar/ })).toBeNull();

    // Mostra o segredo do mestre.
    expect(screen.getByLabelText('Segredo do mestre').textContent).toContain(
      'Anselmo gravou a última fita aqui antes de sumir.',
    );

    // Mostra TODAS as informações (reveladas e ocultas) com DT e texto completo, agrupadas por perícia.
    expect(screen.getByLabelText('Informações de Pesquisa').textContent).toContain(
      'Registro de 1998.',
    );
    expect(screen.getByLabelText('Informações de Percepção').textContent).toContain(
      'Gravador escondido sob o tampo.',
    );
    expect(screen.getByLabelText('Informações de Percepção').textContent).toContain('DT 10');

    // Mestre pode revelar uma informação oculta direto do cartão.
    fireEvent.click(screen.getByRole('button', { name: 'Revelar' }));
    expect(enviar).toHaveBeenCalledWith({
      type: 'poi.update',
      poiId: 'poi_1',
      informacoes: [
        {
          id: 'inf_1',
          periciaId: 'pesquisa',
          nivel: 6,
          texto: 'Registro de 1998.',
          descoberta: true,
        },
        {
          id: 'inf_2',
          periciaId: 'percepcao',
          nivel: 10,
          texto: 'Gravador escondido sob o tampo.',
          descoberta: true,
        },
      ],
    });

    // Mestre pode narrar a descrição direto no chat.
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Narrar descrição' }).hasAttribute('disabled'),
      ).toBe(false);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Narrar descrição' }));
    expect(enviar).toHaveBeenCalledWith({
      type: 'chat.send',
      texto: 'Papéis espalhados e um microfone desligado.',
      narracao: true,
    });
  });

  it('mostra tranca no cartão do mestre com senha e ações, e no do jogador sem segredos (issue 195)', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    const poiTrancaMestre: PoiNaMesa = {
      ...poiDoMestre(),
      desafio: {
        tipo: 'tranca',
        tranca: {
          dados: { quantidade: 3, faces: 8 },
          tentativasMaximas: 10,
          arrombar: { dt: 10, pa: 25 },
        },
      },
      estadoDesafio: {
        tipo: 'tranca',
        senha: [2, 7, 4],
        tentativasUsadas: 1,
        emperrada: false,
        progressoArrombar: 4,
        aberta: false,
        historico: [],
      },
    };

    render(
      <ToastProvider>
        <CartaoPoi
          poi={poiTrancaMestre}
          papel="mestre"
          meuPersonagemId={null}
          novasInfoIds={[]}
          enviar={enviar}
          aoFechar={vi.fn()}
        />
      </ToastProvider>,
    );

    expect(screen.getByText(/3d8 · 1\/10 tentativas · Arrombar DT 10/)).toBeTruthy();
    expect(screen.getByText('Arrombar: 4/25 PA')).toBeTruthy();
    expect(
      screen.getByRole('meter', { name: 'Progresso do arrombar' }).getAttribute('aria-valuenow'),
    ).toBe('4');
    // O mestre não arromba: o botão é do jogador.
    expect(screen.queryByRole('button', { name: /Arrombar \(/ })).toBeNull();
    expect(screen.getByText(/2 · 7 · 4/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Sortear de novo' }));
    expect(enviar).toHaveBeenCalledWith({ type: 'poi.lock', poiId: 'poi_1', acao: 'sortear' });

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Abrir com a chave' }).hasAttribute('disabled'),
      ).toBe(false);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Abrir com a chave' }));
    expect(enviar).toHaveBeenCalledWith({ type: 'poi.lock', poiId: 'poi_1', acao: 'abrirChave' });

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: 'Reiniciar tranca' }).hasAttribute('disabled'),
      ).toBe(false);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reiniciar tranca' }));
    expect(enviar).toHaveBeenCalledWith({ type: 'poi.lock', poiId: 'poi_1', acao: 'reiniciar' });

    cleanup();

    const poiTrancaJogador = poiExemplo({
      desafio: {
        tipo: 'tranca',
        dados: { quantidade: 3, faces: 8 },
        tentativasMaximas: 10,
      },
      estadoDesafio: {
        tipo: 'tranca',
        tentativasUsadas: 1,
        emperrada: false,
        progressoArrombar: 4,
        aberta: false,
        historico: [],
      },
    });
    render(
      <ToastProvider>
        <CartaoPoi
          poi={poiTrancaJogador}
          papel="jogador"
          meuPersonagemId="chr_davi"
          ficha={fichaDoDavi()}
          novasInfoIds={[]}
          enviar={enviar}
          aoFechar={vi.fn()}
        />
      </ToastProvider>,
    );

    // No selo do cabeçalho e no quadro da tranca.
    expect(screen.getAllByText('Trancada')).toHaveLength(2);
    expect(screen.getByText(/3d8 · tentativas: 1 de 10/)).toBeTruthy();
    expect(screen.queryByText(/DT 10|PA|Senha/)).toBeNull();
    expect(screen.queryByRole('meter', { name: 'Progresso do arrombar' })).toBeNull();
    expect(screen.getByText(/Força acumulada: 4/)).toBeTruthy();
  });

  it('destrancar: um campo por dado, Tentar envia o palpite e o histórico mostra tic/toc/click (issue 196)', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    const davi = {
      ...fichaDoDavi(),
      itens: [{ id: 'g', nome: 'Gazuas', descricao: '', espacos: 0 }],
    };
    const poi = poiExemplo({
      desafio: { tipo: 'tranca', dados: { quantidade: 2, faces: 4 }, tentativasMaximas: 6 },
      estadoDesafio: {
        tipo: 'tranca',
        tentativasUsadas: 1,
        emperrada: false,
        progressoArrombar: 0,
        aberta: false,
        historico: [{ palpite: [2, 4], dicas: ['baixo', 'alto'], personagemId: 'chr_rita' }],
      },
    });
    render(
      <ToastProvider>
        <CartaoPoi
          poi={poi}
          papel="jogador"
          meuPersonagemId="chr_davi"
          ficha={davi}
          novasInfoIds={[]}
          enviar={enviar}
          aoFechar={vi.fn()}
        />
      </ToastProvider>,
    );

    expect(screen.getByText(/2d4 · tentativas: 1 de 6/)).toBeTruthy();
    expect(screen.getByLabelText('2: baixo').textContent).toContain('tic');
    expect(screen.getByLabelText('4: alto').textContent).toContain('toc');
    // Davi: Crime d8 (3), com gazuas.
    expect(screen.getByText(/Crime d8: 3 → 3 por rodada/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Número 1 da senha'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tentar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'poi.unlock',
        poiId: 'poi_1',
        palpite: [3, 1],
        personagemId: 'chr_davi',
      });
    });
  });

  it('destrancar: desligado com Crime d4; avisa que a próxima emperra (issue 196)', () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    const base = fichaDoDavi();
    const semCrime = { ...base, pericias: { ...base.pericias, crime: 'd4' as const } };
    const poi = poiExemplo({
      desafio: { tipo: 'tranca', dados: { quantidade: 2, faces: 4 }, tentativasMaximas: 6 },
      estadoDesafio: {
        tipo: 'tranca',
        tentativasUsadas: 6,
        emperrada: false,
        progressoArrombar: 0,
        aberta: false,
        historico: [],
      },
    });
    render(
      <ToastProvider>
        <CartaoPoi
          poi={poi}
          papel="jogador"
          meuPersonagemId="chr_davi"
          ficha={semCrime}
          novasInfoIds={[]}
          enviar={enviar}
          aoFechar={vi.fn()}
        />
      </ToastProvider>,
    );
    expect(screen.getByRole('button', { name: 'Tentar' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByText('Destrancar exige Crime d6 ou mais.')).toBeTruthy();
    expect(screen.getByText('A próxima tentativa emperra a tranca.')).toBeTruthy();
  });

  it('arrombar: botão com Atletismo e −1 PV, também na tranca emperrada (issue 197)', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    const base = fichaDoDavi();
    const poi = poiExemplo({
      desafio: { tipo: 'tranca', dados: { quantidade: 2, faces: 4 }, tentativasMaximas: 6 },
      estadoDesafio: {
        tipo: 'tranca',
        tentativasUsadas: 7,
        emperrada: true,
        progressoArrombar: 0,
        aberta: false,
        historico: [],
      },
    });
    render(
      <ToastProvider>
        <CartaoPoi
          poi={poi}
          papel="jogador"
          meuPersonagemId="chr_davi"
          ficha={{ ...base, pericias: { ...base.pericias, crime: 'd4' } }}
          novasInfoIds={[]}
          enviar={enviar}
          aoFechar={vi.fn()}
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Arrombar (Atletismo · −1 PV)' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'poi.force',
        poiId: 'poi_1',
        personagemId: 'chr_davi',
      });
    });
  });

  it('arrombar: desligado com 0 PV; Força bruta arromba sem PV (issue 197)', () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    const poi = poiExemplo({
      desafio: { tipo: 'tranca', dados: { quantidade: 2, faces: 4 }, tentativasMaximas: 6 },
      estadoDesafio: {
        tipo: 'tranca',
        tentativasUsadas: 0,
        emperrada: false,
        progressoArrombar: 0,
        aberta: false,
        historico: [],
      },
    });
    const cartao = (ficha: ReturnType<typeof fichaDoDavi>) => (
      <ToastProvider>
        <CartaoPoi
          poi={poi}
          papel="jogador"
          meuPersonagemId="chr_davi"
          ficha={ficha}
          novasInfoIds={[]}
          enviar={enviar}
          aoFechar={vi.fn()}
        />
      </ToastProvider>
    );
    const { rerender } = render(cartao({ ...fichaDoDavi(), pv: 0 }));
    expect(
      screen.getByRole('button', { name: 'Arrombar (Atletismo · −1 PV)' }).hasAttribute('disabled'),
    ).toBe(true);
    expect(screen.getByText('Sem PV para o esforço.')).toBeTruthy();

    rerender(cartao({ ...fichaDoDavi(), pv: 0, ocupacao: 'Trabalhador braçal' }));
    expect(
      screen
        .getByRole('button', { name: 'Arrombar (Atletismo + d4 · sem PV)' })
        .hasAttribute('disabled'),
    ).toBe(false);
  });

  it('aberta: sem botão de arrombar (issue 197)', () => {
    const poi = poiExemplo({
      desafio: { tipo: 'tranca', dados: { quantidade: 2, faces: 4 }, tentativasMaximas: 6 },
      estadoDesafio: {
        tipo: 'tranca',
        tentativasUsadas: 0,
        emperrada: false,
        progressoArrombar: 6,
        aberta: true,
        historico: [],
      },
    });
    render(
      <ToastProvider>
        <CartaoPoi
          poi={poi}
          papel="jogador"
          meuPersonagemId="chr_davi"
          ficha={fichaDoDavi()}
          novasInfoIds={[]}
          enviar={vi.fn()}
          aoFechar={vi.fn()}
        />
      </ToastProvider>,
    );
    expect(screen.queryByRole('button', { name: /Arrombar/ })).toBeNull();
  });

  it('o mestre esconde e revela o ponto pelo cartão do mapa', () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    const cartao = (poi: PoiNaMesa) => (
      <ToastProvider>
        <CartaoPoi
          poi={poi}
          papel="mestre"
          meuPersonagemId={null}
          novasInfoIds={[]}
          enviar={enviar}
          aoFechar={vi.fn()}
        />
      </ToastProvider>
    );
    const { rerender } = render(cartao(poiDoMestre()));
    expect(screen.queryByText(/os jogadores não veem/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar dos jogadores' }));
    expect(enviar).toHaveBeenCalledWith({ type: 'poi.update', poiId: 'poi_1', oculto: true });

    rerender(cartao({ ...poiDoMestre(), oculto: true }));
    expect(screen.getByText('Escondido: os jogadores não veem este ponto.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Revelar para os jogadores' })).toBeTruthy();
  });

  it('o mestre oculta e revela o teste de uma perícia e o desafio', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    const cartao = (poi: PoiNaMesa) => (
      <ToastProvider>
        <CartaoPoi
          poi={poi}
          papel="mestre"
          meuPersonagemId={null}
          novasInfoIds={[]}
          enviar={enviar}
          aoFechar={vi.fn()}
        />
      </ToastProvider>
    );
    const desafio = { tipo: 'escalar', descricao: 'Muro alto', dt: 12 };
    const { rerender } = render(cartao({ ...poiDoMestre(), desafio }));
    expect(screen.getByText('1').closest('.selo-poi')).toBeTruthy();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Ocultar o teste de Percepção' }));
      await Promise.resolve();
    });
    expect(enviar).toHaveBeenLastCalledWith({
      type: 'poi.update',
      poiId: 'poi_1',
      pericias: [{ periciaId: 'pesquisa' }, { periciaId: 'percepcao', oculta: true }],
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Ocultar desafio' }));
      await Promise.resolve();
    });
    expect(enviar).toHaveBeenLastCalledWith({
      type: 'poi.update',
      poiId: 'poi_1',
      desafio: { ...desafio, oculto: true },
    });

    rerender(
      cartao({
        ...poiDoMestre(),
        pericias: [{ periciaId: 'pesquisa' }, { periciaId: 'percepcao', oculta: true }],
        desafio: { ...desafio, oculto: true },
      }),
    );
    expect(screen.getByText(/Percepção · teste oculto/)).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Revelar o teste de Percepção' }));
      await Promise.resolve();
    });
    expect(enviar).toHaveBeenLastCalledWith({
      type: 'poi.update',
      poiId: 'poi_1',
      pericias: [{ periciaId: 'pesquisa' }, { periciaId: 'percepcao' }],
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Revelar desafio' }));
      await Promise.resolve();
    });
    expect(enviar).toHaveBeenLastCalledWith({ type: 'poi.update', poiId: 'poi_1', desafio });
  });
});
