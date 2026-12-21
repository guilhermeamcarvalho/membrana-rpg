import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type {
  ComandoDaMesa,
  EventoDaMesa,
  Membro,
  PersonagemNaMesa,
  RegistroDeTeste,
  RespostaDoComando,
} from '@membrana/shared';
import { Chat, interpretarEntradaDoChat, LOTE_DO_CHAT } from './Chat.tsx';
import { filtrarAcontecimentos, REGISTRO_POR_PAGINA, Registro } from './Registro.tsx';

afterEach(() => {
  cleanup();
});

const MEMBROS: Membro[] = [
  { id: 'usr_ana', nome: 'Helena', papel: 'mestre' },
  { id: 'usr_bia', nome: 'Bia', papel: 'jogador' },
  { id: 'usr_caio', nome: 'Caio', papel: 'jogador' },
];

const PERSONAGENS: PersonagemNaMesa[] = [
  { id: 'chr_davi', donoId: 'usr_bia', nome: 'Davi Rocha', perfil: 'executor' },
  { id: 'chr_iara', donoId: 'usr_caio', nome: 'Iara Nunes', perfil: 'vigilante' },
];

function testeResolvido(
  seq: number,
  origem: 'virtual' | 'fisico' = 'virtual',
  veredito: 'sucesso' | 'falha' = 'sucesso',
): EventoDaMesa {
  const registro: RegistroDeTeste = {
    id: `tst_${String(seq)}`,
    personagemId: 'chr_davi',
    personagemNome: 'Davi',
    campanhaId: 'cmp_1',
    autor: { id: 'usr_bia', nome: 'Bia' },
    periciaId: 'furtividade',
    atributo: 'fisico',
    origem,
    resultado: {
      dados: [
        { tipo: 'd8', valor: 2, papel: 'atributo', descartado: false },
        { tipo: 'd4', valor: 1, papel: 'pericia', descartado: false },
      ],
      total: veredito === 'sucesso' ? 9 : 3,
      dt: 7,
      ra: 2,
      rb: 1,
      veredito,
      informado: origem === 'fisico',
    },
    falhaCritica: null,
    efeitos: [],
    em: '2026-11-26T21:43:00.000Z',
  };
  return { type: 'test.resolved', registro, seq };
}

describe('interpretarEntradaDoChat', () => {
  it('converte /r e /rs em dice.roll e texto comum em chat.send', () => {
    expect(interpretarEntradaDoChat('/r 2d6 + 1')).toEqual({
      ok: true,
      comando: { type: 'dice.roll', expressao: '2d6+1' },
    });
    expect(interpretarEntradaDoChat('/rs d20')).toEqual({
      ok: true,
      comando: { type: 'dice.roll', expressao: 'd20', secreta: true },
    });
    expect(interpretarEntradaDoChat('/r')).toEqual({
      ok: false,
      motivo: 'Diga o que rolar depois de /r, como /r 2d6+1.',
    });
    expect(interpretarEntradaDoChat('Olha os faders', { para: 'usr_caio' })).toEqual({
      ok: true,
      comando: { type: 'chat.send', texto: 'Olha os faders', para: 'usr_caio' },
    });
    expect(interpretarEntradaDoChat('O ar esfria.', { narracao: true, para: 'usr_caio' })).toEqual({
      ok: true,
      comando: { type: 'chat.send', texto: 'O ar esfria.', narracao: true },
    });
  });
});

describe('Chat', () => {
  it('mostra só mensagens: narração, fala comum e sussurro; testes e rolagens ficam no Registro', () => {
    const eventos: EventoDaMesa[] = [
      {
        type: 'chat.message',
        id: 'msg_1',
        autorId: 'usr_ana',
        texto: 'O ar do corredor esfria de repente.',
        para: null,
        narracao: true,
        em: '2026-11-26T21:40:00.000Z',
        seq: 1,
      },
      {
        type: 'chat.message',
        id: 'msg_2',
        autorId: 'usr_caio',
        texto: 'Davi, olha os faders.',
        para: null,
        narracao: false,
        em: '2026-11-26T21:41:00.000Z',
        seq: 2,
      },
      {
        type: 'chat.message',
        id: 'msg_3',
        autorId: 'usr_ana',
        texto: 'Você ouve seu nome.',
        para: 'usr_bia',
        narracao: false,
        em: '2026-11-26T21:42:00.000Z',
        seq: 3,
      },
      testeResolvido(4, 'fisico', 'falha'),
      {
        type: 'dice.rolled',
        autorId: 'usr_bia',
        expressao: '2d6+1',
        dados: [4, 5],
        total: 10,
        secreta: false,
        seq: 5,
      },
    ];

    const { container } = render(
      <Chat
        eventos={eventos}
        meuId="usr_bia"
        papel="jogador"
        membros={MEMBROS}
        personagens={PERSONAGENS}
        meuPersonagemNome="Davi Rocha"
        enviar={() => Promise.resolve({ ok: true })}
      />,
    );

    expect(container.querySelector('.narr')?.textContent).toBe(
      'O ar do corredor esfria de repente.',
    );
    expect(screen.getByText('Davi, olha os faders.')).toBeDefined();
    expect(container.querySelector('.msg.sussurro')?.textContent).toContain(
      'Helena · só para você',
    );
    expect(container.querySelector('.rmsg')).toBeNull();
    expect(screen.queryByText('Davi · 2d6+1')).toBeNull();
  });

  it('envia /r 2d6 pelo campo de mensagem e limpa o campo ao confirmar', async () => {
    const enviados: ComandoDaMesa[] = [];
    const enviar = vi.fn((cmd: ComandoDaMesa): Promise<RespostaDoComando> => {
      enviados.push(cmd);
      return Promise.resolve({ ok: true });
    });

    render(
      <Chat
        eventos={[]}
        meuId="usr_bia"
        papel="jogador"
        membros={MEMBROS}
        personagens={PERSONAGENS}
        meuPersonagemNome="Davi Rocha"
        enviar={enviar}
      />,
    );

    const campo = screen.getByPlaceholderText('Fale como Davi… (/r para rolar)');
    fireEvent.change(campo, { target: { value: '/r 2d6+1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    await waitFor(() => {
      expect(enviados).toEqual([{ type: 'dice.roll', expressao: '2d6+1' }]);
    });
    expect((campo as HTMLInputElement).value).toBe('');
  });

  it('rola até o fim ao chegar mensagem, mas não pula se a pessoa estiver lendo acima', () => {
    const inicial: EventoDaMesa[] = [
      {
        type: 'chat.message',
        id: 'msg_1',
        autorId: 'usr_caio',
        texto: 'Primeira',
        para: null,
        narracao: false,
        em: '2026-11-26T21:40:00.000Z',
        seq: 1,
      },
    ];

    const { rerender } = render(
      <Chat
        eventos={inicial}
        meuId="usr_bia"
        papel="jogador"
        membros={MEMBROS}
        personagens={PERSONAGENS}
        meuPersonagemNome="Davi Rocha"
        enviar={() => Promise.resolve({ ok: true })}
      />,
    );

    const lista = screen.getByRole('log', { name: 'Mensagens do chat' });
    Object.defineProperty(lista, 'scrollHeight', { value: 600, configurable: true });
    Object.defineProperty(lista, 'clientHeight', { value: 200, configurable: true });

    // No fim: acompanha a mensagem nova.
    lista.scrollTop = 400;
    fireEvent.scroll(lista);
    Object.defineProperty(lista, 'scrollHeight', { value: 720, configurable: true });
    const segunda: EventoDaMesa = {
      type: 'chat.message',
      id: 'msg_2',
      autorId: 'usr_caio',
      texto: 'Segunda',
      para: null,
      narracao: false,
      em: '2026-11-26T21:41:00.000Z',
      seq: 2,
    };
    rerender(
      <Chat
        eventos={[...inicial, segunda]}
        meuId="usr_bia"
        papel="jogador"
        membros={MEMBROS}
        personagens={PERSONAGENS}
        meuPersonagemNome="Davi Rocha"
        enviar={() => Promise.resolve({ ok: true })}
      />,
    );
    expect(lista.scrollTop).toBe(720);

    // Lendo acima: não pula quando chega mensagem de outra pessoa; mostra aviso para descer.
    lista.scrollTop = 80;
    fireEvent.scroll(lista);
    Object.defineProperty(lista, 'scrollHeight', { value: 840, configurable: true });
    const terceira: EventoDaMesa = {
      type: 'chat.message',
      id: 'msg_3',
      autorId: 'usr_caio',
      texto: 'Terceira',
      para: null,
      narracao: false,
      em: '2026-11-26T21:42:00.000Z',
      seq: 3,
    };
    rerender(
      <Chat
        eventos={[...inicial, segunda, terceira]}
        meuId="usr_bia"
        papel="jogador"
        membros={MEMBROS}
        personagens={PERSONAGENS}
        meuPersonagemNome="Davi Rocha"
        enviar={() => Promise.resolve({ ok: true })}
      />,
    );
    expect(lista.scrollTop).toBe(80);
    const botaoNovas = screen.getByRole('button', { name: 'Novas mensagens abaixo' });
    fireEvent.click(botaoNovas);
    expect(lista.scrollTop).toBe(840);
  });
});

describe('Registro (Acontecimentos)', () => {
  const todosOsTipos: EventoDaMesa[] = [
    {
      type: 'chat.message',
      id: 'msg_1',
      autorId: 'usr_bia',
      texto: 'Fala que fica só no chat',
      para: null,
      narracao: false,
      em: '2026-11-26T21:00:00.000Z',
      seq: 1,
    },
    {
      type: 'chat.message',
      id: 'msg_2',
      autorId: 'usr_ana',
      texto: 'Narração que fica só no chat',
      para: null,
      narracao: true,
      em: '2026-11-26T21:01:00.000Z',
      seq: 2,
    },
    testeResolvido(3, 'virtual', 'sucesso'),
    {
      type: 'clue.presented',
      item: {
        pistaId: 'pst_1',
        personagemId: 'chr_iara',
        apresentada: true,
        em: '2026-11-26T21:05:00.000Z',
        titulo: 'Fita 33',
        texto: 'Gravada às 3h33.',
      },
      seq: 4,
    },
    {
      type: 'map.activated',
      mapa: {
        id: 'map_2',
        nome: 'Estúdio B',
        imagem: 'a.webp',
        largura: 800,
        altura: 600,
        grade: { celula: 50, deslocamentoX: 0, deslocamentoY: 0 },
      },
      seq: 5,
    },
    {
      type: 'audio.changed',
      trilha: {
        faixaId: 'amb:estatica',
        nome: 'Estática da madrugada',
        arquivo: null,
        volume: 0.7,
        iniciadaEm: '2026-11-26T21:06:00.000Z',
      },
      seq: 6,
    },
    { type: 'round.started', numero: 2, seq: 7 },
  ];

  it('exclui conversa e narração, não repete seq e filtra por tipo', () => {
    // Mesmo passando eventos repetidos, cada seq aparece uma vez só.
    expect(
      filtrarAcontecimentos([...todosOsTipos, ...todosOsTipos.slice(0, 4)]).map((e) => e.seq),
    ).toEqual([3, 4, 5, 6, 7]);

    render(
      <Registro
        eventos={todosOsTipos}
        papel="mestre"
        membros={MEMBROS}
        personagens={PERSONAGENS}
      />,
    );

    expect(screen.queryByText('Fala que fica só no chat')).toBeNull();
    expect(screen.queryByText('Narração que fica só no chat')).toBeNull();
    // O mestre vê a origem em tooltip (dados virtuais).
    expect(screen.getByTitle('Dados virtuais')).toBeDefined();
    expect(screen.getByText(/Iara Nunes/)).toBeDefined();
    expect(screen.getByText('Fita 33')).toBeDefined();
    expect(screen.getByText('Estúdio B')).toBeDefined();
    expect(screen.getByText('Estática da madrugada')).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Pistas' }));
    expect(screen.getByText('Fita 33')).toBeDefined();
    expect(screen.queryByText('Estúdio B')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Trilha' }));
    expect(screen.getByText('Estática da madrugada')).toBeDefined();
    expect(screen.queryByText('Fita 33')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Cenas' }));
    expect(screen.getByText('Estúdio B')).toBeDefined();
    expect(screen.getByText(/Rodada 2/)).toBeDefined();
  });

  it('o ritual conjurado aparece em Cenas com o custo, e a busca acha pelo nome', () => {
    const eventos: EventoDaMesa[] = [
      {
        type: 'ritual.performed',
        personagemId: 'chr_davi',
        personagemNome: 'Davi Rocha',
        ritualId: 'luz',
        ritualNome: 'Luz',
        custo: 2,
        ampliado: false,
        semKit: true,
        autorId: 'usr_bia',
        em: '2026-11-26T21:43:00.000Z',
        seq: 1,
      },
    ];
    render(
      <Registro eventos={eventos} papel="jogador" membros={MEMBROS} personagens={PERSONAGENS} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cenas' }));
    expect(screen.getByText(/conjurou/).textContent).toBe(
      'Davi Rocha conjurou Luz · −2 PD (sem o kit)',
    );
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar no registro' }), {
      target: { value: 'luz' },
    });
    expect(screen.getByText(/conjurou/)).toBeDefined();
  });

  it('o ritual com teste mostra o total, a DT, os alvos e a cura; o que saiu errado também', () => {
    const base = {
      type: 'ritual.performed' as const,
      personagemId: 'chr_davi',
      personagemNome: 'Davi Rocha',
      custo: 2,
      ampliado: false,
      semKit: true,
      autorId: 'usr_bia',
      em: '2026-11-26T21:43:00.000Z',
    };
    const eventos: EventoDaMesa[] = [
      {
        ...base,
        ritualId: 'eletrocussao',
        ritualNome: 'Eletrocussão',
        teste: { total: 9, dt: 12, critico: true, falhaCritica: false },
        alvos: ['Zumbi', 'Vulto'],
        seq: 1,
      },
      {
        ...base,
        ritualId: 'cicatrizacao',
        ritualNome: 'Cicatrização',
        cura: 7,
        alvos: ['Zumbi'],
        seq: 2,
      },
      {
        ...base,
        ritualId: 'descarnar',
        ritualNome: 'Descarnar',
        teste: { total: 3, dt: 3, critico: false, falhaCritica: true },
        seq: 3,
      },
      // O jogador recebe só o total.
      { ...base, ritualId: 'luz', ritualNome: 'Luz', teste: { total: 5 }, seq: 4 },
      {
        ...base,
        ritualId: 'cineraria',
        ritualNome: 'Cinerária',
        custo: 3,
        semKit: false,
        sobrecarga: true,
        medo: { total: 4, passou: false, dano: 5 },
        seq: 6,
      },
      {
        ...base,
        ritualId: 'cineraria',
        ritualNome: 'Cinerária',
        semKit: false,
        medo: { total: 11, passou: true },
        seq: 7,
      },
      {
        type: 'ritual.mishap',
        personagemNome: 'Davi Rocha',
        ritualNome: 'Descarnar',
        escolha: 'mental',
        texto: 'Davi sofre 4 de dano mental.',
        autorId: 'usr_ana',
        em: '2026-11-26T21:44:00.000Z',
        seq: 5,
      },
      {
        ...base,
        ritualId: 'dissipar-ritual',
        ritualNome: 'Dissipar ritual',
        dissipar: [
          { ritualNome: 'Localização', dissipado: true },
          { ritualNome: 'Luz', dissipado: false },
        ],
        seq: 8,
      },
      {
        type: 'ritual.ended',
        ritualNome: 'Localização',
        personagemNome: 'Bia',
        motivo: 'sem-sustentar',
        em: '2026-11-26T21:45:00.000Z',
        seq: 9,
      },
    ];
    render(
      <Registro eventos={eventos} papel="mestre" membros={MEMBROS} personagens={PERSONAGENS} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cenas' }));
    expect(screen.getByText('teste 9 · DT 12 (crítico, +3) · em Zumbi, Vulto')).toBeDefined();
    expect(screen.getByText('7 PV · em Zumbi')).toBeDefined();
    expect(screen.getByText('teste 3 · falha crítica: o ritual sai errado')).toBeDefined();
    expect(screen.getByText('teste 5')).toBeDefined();
    expect(screen.getByText('Disciplina 4: falhou, 5 de dano mental')).toBeDefined();
    expect(screen.getByText('Disciplina 11: passou')).toBeDefined();
    expect(screen.getByText('Localização dissipado · Luz resistiu')).toBeDefined();
    expect(screen.getByText(/acabou:/).textContent).toBe(
      'Localização de Bia acabou: não foi sustentado na rodada.',
    );
    expect(screen.getAllByText(/conjurou/).map((e) => e.textContent)).toContain(
      'Davi Rocha conjurou Cinerária · −3 PD (Sobrecarga)',
    );
    expect(screen.getByText(/saiu errado:/).textContent).toBe(
      'Descarnar de Davi Rocha saiu errado: Davi sofre 4 de dano mental.',
    );
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar no registro' }), {
      target: { value: 'dano mental' },
    });
    expect(screen.getByText(/saiu errado:/)).toBeDefined();
    expect(screen.queryByText(/conjurou/)).toBeNull();
  });

  it('a tranca da passagem aberta ou emperrada aparece em Cenas e na busca pelo nome', () => {
    const eventos: EventoDaMesa[] = [
      {
        type: 'portal.lockChanged',
        passagemId: 'prt_1',
        rotulo: 'Porta do porão',
        estado: 'aberta',
        motivo: 'arrombar',
        autorId: 'usr_bia',
        em: '2026-11-26T21:43:00.000Z',
        seq: 1,
      },
      {
        type: 'portal.lockChanged',
        passagemId: 'prt_2',
        rotulo: 'Portão dos fundos',
        estado: 'emperrada',
        motivo: 'tentativas',
        autorId: 'usr_bia',
        em: '2026-11-26T21:44:00.000Z',
        seq: 2,
      },
    ];
    render(
      <Registro eventos={eventos} papel="jogador" membros={MEMBROS} personagens={PERSONAGENS} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Cenas' }));
    expect(screen.getByText('Porta do porão')).toBeDefined();
    expect(screen.getByText(/tranca arrombada/)).toBeDefined();
    expect(screen.getByText(/tranca emperrou/)).toBeDefined();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar no registro' }), {
      target: { value: 'portão' },
    });
    expect(screen.queryByText('Porta do porão')).toBeNull();
    expect(screen.getByText('Portão dos fundos')).toBeDefined();
  });

  it('mostra o mais recente primeiro, busca por texto e separa o Registro em páginas numeradas', () => {
    const quantos = REGISTRO_POR_PAGINA + 5;
    const muitos: EventoDaMesa[] = Array.from({ length: quantos }, (_, i) => ({
      type: 'round.started',
      numero: i + 1,
      seq: i + 1,
    }));

    render(
      <Registro eventos={muitos} papel="mestre" membros={MEMBROS} personagens={PERSONAGENS} />,
    );

    expect(screen.getByText(`Rodada ${String(quantos)}`)).toBeDefined();
    expect(screen.queryByText('Rodada 1')).toBeNull();

    const barra = screen.getByRole('navigation', { name: 'Páginas do registro' });
    fireEvent.click(within(barra).getByRole('button', { name: 'Página 2' }));
    expect(screen.getByText('Rodada 1')).toBeDefined();
    expect(screen.queryByText(`Rodada ${String(quantos)}`)).toBeNull();

    // Buscar volta para a primeira página dos resultados.
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar no registro' }), {
      target: { value: 'rodada 3' },
    });
    expect(screen.getByText('Rodada 3')).toBeDefined();
    expect(screen.queryByText('Rodada 1')).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Páginas do registro' })).toBeNull();
  });
});

describe('Chat com muitas mensagens', () => {
  it('pagina mensagens antigas e filtra por tipo e busca', () => {
    const muitas: EventoDaMesa[] = Array.from({ length: LOTE_DO_CHAT + 4 }, (_, i) => ({
      type: 'chat.message',
      id: `msg_${String(i + 1)}`,
      autorId: 'usr_caio',
      texto: `Mensagem ${String(i + 1)}`,
      para: null,
      narracao: false,
      em: '2026-11-26T21:40:00.000Z',
      seq: i + 1,
    }));
    muitas.push({
      type: 'dice.rolled',
      autorId: 'usr_bia',
      expressao: '2d6',
      dados: [3, 4],
      total: 7,
      secreta: false,
      seq: LOTE_DO_CHAT + 5,
    });

    render(
      <Chat
        eventos={muitas}
        meuId="usr_bia"
        papel="jogador"
        membros={MEMBROS}
        personagens={PERSONAGENS}
        meuPersonagemNome="Davi Rocha"
        enviar={() => Promise.resolve({ ok: true })}
      />,
    );

    expect(screen.queryByText('Mensagem 1')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Carregar mais antigas (4)' }));
    expect(screen.getByText('Mensagem 1')).toBeDefined();

    expect(screen.queryByRole('button', { name: 'Dados' })).toBeNull();
    expect(screen.queryByText('Davi · 2d6')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Tudo' }));
    const campoBusca = screen.getByRole('searchbox', { name: 'Buscar no chat' });
    fireEvent.change(campoBusca, {
      target: { value: 'Mensagem 2' },
    });
    expect(screen.getByText('Mensagem 2')).toBeDefined();
    expect(screen.queryByText('Mensagem 1')).toBeNull();

    // Limpar busca restaura a lista e botão de atalho de dado preenche /r.
    fireEvent.click(screen.getByRole('button', { name: 'Limpar busca' }));
    expect(screen.getByText('Mensagem 1')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Rolar dado' }));
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Mensagem' }).value).toBe('/r ');
  });

  it('mostra cartão estruturado de item compartilhado no Chat e no Registro, com filtros e busca', () => {
    const eventos: EventoDaMesa[] = [
      {
        type: 'item.shared',
        autorId: 'usr_bia',
        em: '2026-12-18T17:15:00.000Z',
        personagemId: 'chr_davi',
        personagemNome: 'Davi Rocha',
        item: {
          id: 'lanterna',
          nome: 'Lanterna tática',
          categoria: 'Exploração',
          descricao: 'Ilumina 6 quadrados.',
          espacos: 1,
          cargas: { atual: 2, maxima: 2, recarga: 'cena' },
          passivo: { luzQuadrados: 6 },
          acoes: [{ tipo: 'alternar', nome: 'Acender / Apagar' }],
        },
        seq: 10,
      },
      {
        type: 'chat.message',
        id: 'msg_sussurro',
        autorId: 'usr_caio',
        texto: 'Segredo entre nós.',
        para: 'usr_bia',
        narracao: false,
        em: '2026-12-18T17:16:00.000Z',
        seq: 11,
      },
      {
        type: 'chat.message',
        id: 'msg_fala1',
        autorId: 'usr_bia',
        texto: 'Achei isto no armário.',
        para: null,
        narracao: false,
        em: '2026-12-18T17:17:00.000Z',
        seq: 12,
      },
      {
        type: 'chat.message',
        id: 'msg_fala2',
        autorId: 'usr_caio',
        texto: 'Boa!',
        para: null,
        narracao: false,
        em: '2026-12-18T17:18:00.000Z',
        seq: 13,
      },
      {
        type: 'chat.message',
        id: 'msg_fala3',
        autorId: 'usr_ana',
        texto: 'Continuem.',
        para: null,
        narracao: false,
        em: '2026-12-18T17:19:00.000Z',
        seq: 14,
      },
    ];

    render(
      <Chat
        eventos={eventos}
        meuId="usr_bia"
        papel="jogador"
        membros={MEMBROS}
        personagens={PERSONAGENS}
        meuPersonagemNome="Davi Rocha"
        enviar={() => Promise.resolve({ ok: true })}
      />,
    );

    const cartao = screen.getByRole('group', { name: 'Item: Lanterna tática' });
    expect(within(cartao).getByText('Exploração')).toBeDefined();
    expect(within(cartao).getByText('1 esp.')).toBeDefined();
    expect(within(cartao).getByText('2/2 cargas')).toBeDefined();
    expect(within(cartao).getByText('Ilumina 6 quadrados.')).toBeDefined();
    expect(within(cartao).getByText(/Acender \/ Apagar/)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Sussurros' }));
    expect(screen.queryByRole('group', { name: 'Item: Lanterna tática' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Falas' }));
    expect(screen.getByRole('group', { name: 'Item: Lanterna tática' })).toBeDefined();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar no chat' }), {
      target: { value: 'exploração' },
    });
    expect(screen.getByRole('group', { name: 'Item: Lanterna tática' })).toBeDefined();

    cleanup();
    render(
      <Registro eventos={eventos} papel="jogador" membros={MEMBROS} personagens={PERSONAGENS} />,
    );
    expect(screen.getByRole('group', { name: 'Item: Lanterna tática' })).toBeDefined();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar no registro' }), {
      target: { value: 'lanterna' },
    });
    expect(screen.getByRole('group', { name: 'Item: Lanterna tática' })).toBeDefined();
  });

  it('mostra transferência de item e aviso de sobrecarga no Registro, com busca', () => {
    const eventos: EventoDaMesa[] = [
      {
        type: 'item.transferred',
        autorId: 'usr_bia',
        em: '2026-12-21T11:30:00.000Z',
        origemPersonagemId: 'chr_davi',
        origemNome: 'Davi',
        destinoPersonagemId: 'chr_iara',
        destinoNome: 'Iara',
        itemId: 'lanterna',
        itemNome: 'Lanterna',
        sobrecargaDestino: 'Sobrecarregado: −1 passo em perícias físicas.',
        espacosDestino: { ocupados: 10, maximo: 8 },
        seq: 20,
      },
    ];
    render(
      <Registro eventos={eventos} papel="jogador" membros={MEMBROS} personagens={PERSONAGENS} />,
    );
    expect(screen.getByText(/passou/i)).toBeDefined();
    expect(
      screen.getByText('Iara: Sobrecarregado: −1 passo em perícias físicas. (10/8 esp.)'),
    ).toBeDefined();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar no registro' }), {
      target: { value: 'lanterna' },
    });
    expect(screen.getByText(/passou/i)).toBeDefined();
  });

  it('mostra item largado e item recolhido no Registro, com sobrecarga e busca', () => {
    const eventos: EventoDaMesa[] = [
      {
        type: 'item.dropped',
        autorId: 'usr_bia',
        em: '2026-12-21T12:00:00.000Z',
        personagemId: 'chr_davi',
        personagemNome: 'Davi',
        itemChaoId: 'drp_1',
        itemNome: 'Lanterna',
        seq: 30,
      },
      {
        type: 'item.pickedUp',
        autorId: 'usr_caio',
        em: '2026-12-21T12:01:00.000Z',
        personagemId: 'chr_iara',
        personagemNome: 'Iara',
        itemChaoId: 'drp_1',
        itemId: 'lanterna',
        itemNome: 'Lanterna',
        sobrecarga: 'Sobrecarregado: −1 passo.',
        espacos: { ocupados: 9, maximo: 8 },
        seq: 31,
      },
    ];
    render(
      <Registro eventos={eventos} papel="jogador" membros={MEMBROS} personagens={PERSONAGENS} />,
    );
    expect(screen.getByText(/largou/i)).toBeDefined();
    expect(screen.getByText(/pegou/i)).toBeDefined();
    expect(screen.getByText('Iara: Sobrecarregado: −1 passo. (9/8 esp.)')).toBeDefined();
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar no registro' }), {
      target: { value: 'pegou' },
    });
    expect(screen.getByText(/pegou/i)).toBeDefined();
    expect(screen.queryByText(/largou/i)).toBeNull();
  });
});

describe('grupo dividido (issue 233)', () => {
  const porao = { id: 'map_porao', nome: 'Porão' };

  it('a mensagem e o sussurro dizem de que cena vieram', () => {
    const eventos: EventoDaMesa[] = [
      {
        type: 'chat.message',
        id: 'msg_1',
        autorId: 'usr_caio',
        texto: 'Desci.',
        para: null,
        narracao: false,
        em: '2026-11-26T21:41:00.000Z',
        cena: porao,
        seq: 1,
      },
      {
        type: 'chat.message',
        id: 'msg_2',
        autorId: 'usr_caio',
        texto: 'Só você.',
        para: 'usr_bia',
        narracao: false,
        em: '2026-11-26T21:42:00.000Z',
        cena: porao,
        seq: 2,
      },
    ];
    render(
      <Chat
        eventos={eventos}
        meuId="usr_bia"
        papel="jogador"
        membros={MEMBROS}
        personagens={PERSONAGENS}
        meuPersonagemNome="Davi Rocha"
        enviar={() => Promise.resolve({ ok: true })}
      />,
    );
    expect(screen.getAllByTitle('Veio de Porão')).toHaveLength(2);
  });

  it('a rolagem no registro diz de que cena veio', () => {
    const eventos: EventoDaMesa[] = [
      {
        type: 'dice.rolled',
        autorId: 'usr_bia',
        expressao: '1d20',
        dados: [12],
        total: 12,
        secreta: false,
        cena: porao,
        seq: 1,
      },
    ];
    render(
      <Registro eventos={eventos} papel="jogador" membros={MEMBROS} personagens={PERSONAGENS} />,
    );
    expect(screen.getByTitle('Veio de Porão')).toBeDefined();
  });
});
