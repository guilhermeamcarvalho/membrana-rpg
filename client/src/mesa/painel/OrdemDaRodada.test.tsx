import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { EstadoDoCombate, ParticipanteDoCombate } from '@membrana/shared';
import { ToastProvider } from '../../ui/index.ts';
import { OrdemDaRodada } from './OrdemDaRodada.tsx';
import { valorDigitado } from './VidaNoCombate.tsx';

afterEach(cleanup);

const BASE: ParticipanteDoCombate = {
  id: 'p_zumbi',
  tipo: 'npc',
  nome: 'Zumbi',
  tokenId: null,
  donoId: null,
  personagemId: null,
  iniciativa: 12,
  oculto: false,
  incapacitado: false,
  condicoes: [],
};

function montar(
  papel: 'mestre' | 'jogador',
  participantes: ParticipanteDoCombate[],
  extra: Partial<EstadoDoCombate> = {},
  callbacks: { aoAtacar?: () => void; aoEncerrar?: () => void } = {},
) {
  const enviar = vi.fn().mockResolvedValue({ ok: true });
  render(
    <ToastProvider>
      <OrdemDaRodada
        papel={papel}
        membros={[]}
        personagens={[]}
        online={[]}
        combate={{ ativo: true, rodada: 1, turnoIndex: 0, participantes, ...extra }}
        meuId="usr_bia"
        enviar={enviar}
        {...callbacks}
      />
    </ToastProvider>,
  );
  return enviar;
}

describe('valor digitado no PV e no PD', () => {
  it('aceita relativo (-5, +4) e exato (8), entre 0 e o máximo', () => {
    expect(valorDigitado('-5', 13, 14)).toBe(8);
    expect(valorDigitado('+4', 10, 14)).toBe(14);
    expect(valorDigitado('8', 13, 14)).toBe(8);
    expect(valorDigitado(' − 20', 13, 14)).toBe(0);
    expect(valorDigitado('99', 13, 14)).toBe(14);
    expect(valorDigitado('abc', 13, 14)).toBeNull();
    expect(valorDigitado('', 13, 14)).toBeNull();
  });
});

describe('PV e PD na ordem de iniciativa (issue 234)', () => {
  it('o mestre ajusta 1 ponto por clique em [−] e [+], em PV e em PD', () => {
    const enviar = montar('mestre', [{ ...BASE, pv: 7, pvMax: 12, pd: 4, pdMax: 4 }]);
    expect(screen.getByRole('meter', { name: 'PV' }).getAttribute('aria-valuetext')).toBe(
      '7 de 12 PV',
    );
    // Sem o campo numérico solto e sem a fileira −PV/+PV/−PD/+PD.
    expect(screen.queryByLabelText(/Quanto ajustar/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Tirar 1 PV de Zumbi' }));
    expect(enviar).toHaveBeenCalledWith({
      type: 'combat.applyDamage',
      participanteId: 'p_zumbi',
      valor: 1,
      tipo: 'pv',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Somar 1 PV a Zumbi' }));
    expect(enviar).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'combat.applyHeal', tipo: 'pv', valor: 1 }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tirar 1 PD de Zumbi' }));
    expect(enviar).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'combat.applyDamage', tipo: 'pd', valor: 1 }),
    );
    // No máximo, o [+] trava.
    expect(screen.getByRole('button', { name: 'Somar 1 PD a Zumbi' })).toHaveProperty(
      'disabled',
      true,
    );
  });

  it('clicar no valor edita: -5 é dano, +4 é cura, 8 é exato; Enter e sair confirmam, Esc cancela', () => {
    const enviar = montar('mestre', [{ ...BASE, pv: 13, pvMax: 14 }]);
    const editar = () => {
      fireEvent.click(screen.getByRole('button', { name: /^Editar PV de Zumbi/ }));
      return screen.getByLabelText('Novo PV de Zumbi');
    };

    let campo = editar();
    fireEvent.change(campo, { target: { value: '-5' } });
    fireEvent.keyDown(campo, { key: 'Enter' });
    expect(enviar).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'combat.applyDamage', tipo: 'pv', valor: 5 }),
    );
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(screen.queryByLabelText('Novo PV de Zumbi')).toBeNull();

    // Exato acima do atual: cura da diferença, sem passar do máximo.
    campo = editar();
    fireEvent.change(campo, { target: { value: '20' } });
    fireEvent.blur(campo);
    expect(enviar).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'combat.applyHeal', tipo: 'pv', valor: 1 }),
    );

    campo = editar();
    fireEvent.change(campo, { target: { value: '8' } });
    fireEvent.keyDown(campo, { key: 'Escape' });
    expect(enviar).toHaveBeenCalledTimes(2);
    expect(screen.queryByLabelText('Novo PV de Zumbi')).toBeNull();
  });

  it('o jogador vê só o estado da ameaça, sem números nem atalhos', () => {
    montar('jogador', [{ ...BASE, saude: 'machucado' }]);
    expect(screen.getByText('Machucado')).toBeTruthy();
    expect(screen.queryByRole('meter')).toBeNull();
    expect(screen.queryByRole('button', { name: /Tirar 1 PV/ })).toBeNull();
  });
});

describe('aba Ordem: cabeçalho, cards e rodapé', () => {
  const DAVI: ParticipanteDoCombate = {
    ...BASE,
    id: 'p_davi',
    tipo: 'jogador',
    nome: 'Davi',
    donoId: 'usr_bia',
    pv: 10,
    pvMax: 10,
  };

  it('só o card da vez fica aberto; os outros abrem e fecham com um clique', () => {
    montar('mestre', [
      { ...DAVI, pv: 10, pvMax: 10 },
      { ...BASE, pv: 7, pvMax: 12 },
    ]);
    const daVez = screen.getByRole('button', { name: 'Davi' });
    const outro = screen.getByRole('button', { name: 'Zumbi' });
    expect(daVez.getAttribute('aria-expanded')).toBe('true');
    expect(outro.getAttribute('aria-expanded')).toBe('false');
    // Recolhido: só as barras finas, sem os ajustes.
    expect(screen.queryByRole('button', { name: 'Tirar 1 PV de Zumbi' })).toBeNull();
    fireEvent.click(outro);
    expect(outro.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('button', { name: 'Tirar 1 PV de Zumbi' })).toBeDefined();
  });

  it('o modo fica no cabeçalho; Atacar e os selos no card da vez; Encerrar e Adicionar no rodapé', () => {
    const aoAtacar = vi.fn();
    const aoEncerrar = vi.fn();
    const enviar = montar('mestre', [DAVI, BASE], {}, { aoAtacar, aoEncerrar });
    expect(screen.getByText('Rodada 1')).toBeDefined();
    fireEvent.change(screen.getByLabelText('Automação do combate'), {
      target: { value: 'automatico' },
    });
    expect(enviar).toHaveBeenCalledWith({ type: 'combat.setMode', modo: 'automatico' });

    expect(screen.getByText('Ação livre')).toBeDefined();
    expect(screen.getByText(/6 quad\./)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Atacar' }));
    expect(aoAtacar).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Encerrar combate' }));
    expect(aoEncerrar).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));
    fireEvent.change(screen.getByLabelText('Nome do participante'), {
      target: { value: 'Cultista' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Incluir' }));
    expect(enviar).toHaveBeenLastCalledWith(
      expect.objectContaining({
        type: 'combat.addParticipant',
        participante: expect.objectContaining({ nome: 'Cultista' }) as unknown,
      }),
    );
  });

  it('no modo Manual não há Atacar', () => {
    montar('mestre', [DAVI], { modoAutomacao: 'manual' }, { aoAtacar: vi.fn() });
    expect(screen.queryByRole('button', { name: 'Atacar' })).toBeNull();
  });

  it('o ⋯ do card oculta, marca incapacitado, sobe, desce e remove (com confirmação)', async () => {
    const enviar = montar('mestre', [DAVI, BASE]);
    const abrirMenu = (nome: string) => {
      fireEvent.click(screen.getByRole('button', { name: `Ações de ${nome}` }));
      return screen.getByRole('menu', { name: `Ações de ${nome}` });
    };

    fireEvent.click(
      within(abrirMenu('Zumbi')).getByRole('menuitem', { name: 'Ocultar dos jogadores' }),
    );
    expect(enviar).toHaveBeenLastCalledWith({
      type: 'combat.updateParticipant',
      id: 'p_zumbi',
      oculto: true,
    });

    fireEvent.click(
      within(abrirMenu('Zumbi')).getByRole('menuitem', { name: 'Marcar incapacitado' }),
    );
    expect(enviar).toHaveBeenLastCalledWith({
      type: 'combat.updateParticipant',
      id: 'p_zumbi',
      incapacitado: true,
    });

    const menuDoDavi = abrirMenu('Davi');
    expect(within(menuDoDavi).getByRole('menuitem', { name: 'Subir na ordem' })).toHaveProperty(
      'disabled',
      true,
    );
    fireEvent.click(within(menuDoDavi).getByRole('menuitem', { name: 'Descer na ordem' }));
    expect(enviar).toHaveBeenLastCalledWith({
      type: 'combat.reorder',
      ordem: ['p_zumbi', 'p_davi'],
    });

    fireEvent.click(
      within(abrirMenu('Zumbi')).getByRole('menuitem', { name: 'Remover do combate' }),
    );
    const dialogo = await screen.findByRole('dialog', { name: 'Remover Zumbi do combate?' });
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Remover' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenLastCalledWith({
        type: 'combat.removeParticipant',
        id: 'p_zumbi',
      });
    });
  });

  it('arrastar o cabeçalho de um card e soltar em outro reordena', () => {
    const enviar = montar('mestre', [DAVI, BASE, { ...BASE, id: 'p_cao', nome: 'Cão' }]);
    const itens = screen.getAllByRole('listitem');
    const alca = itens[2]?.querySelector('.combate-card-topo');
    const dados = { setData: vi.fn(), setDragImage: vi.fn(), effectAllowed: '' };
    if (!alca || !itens[0]) throw new Error('sem a alça');
    fireEvent.dragStart(alca, { dataTransfer: dados });
    fireEvent.dragOver(itens[0], { dataTransfer: dados });
    fireEvent.drop(itens[0], { dataTransfer: dados });
    expect(enviar).toHaveBeenCalledWith({
      type: 'combat.reorder',
      ordem: ['p_cao', 'p_davi', 'p_zumbi'],
    });
  });

  it('o jogador não arrasta e não tem ⋯, modo nem rodapé', () => {
    montar('jogador', [DAVI, BASE]);
    expect(document.querySelector('[draggable="true"]')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Ações de/ })).toBeNull();
    expect(screen.queryByLabelText('Automação do combate')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Encerrar combate' })).toBeNull();
  });
});

describe('0 PV: lutando pela vida (v1.2)', () => {
  const MORRENDO: ParticipanteDoCombate = {
    ...BASE,
    id: 'p_davi',
    tipo: 'jogador',
    nome: 'Davi',
    donoId: 'usr_bia',
    pv: 0,
    pvMax: 17,
    pd: 11,
    pdMax: 13,
    incapacitado: true,
    condicoes: ['inconsciente'],
    morrendo: { sucessos: 1, falhas: 2 },
  };

  it('o card conta as marcas e, na vez, o dono luta pela vida', () => {
    montar('jogador', [MORRENDO, BASE]);
    expect(screen.getByTitle(/Lutando pela vida/).textContent).toBe('Morrendo · 1✓ 2✗');
    // O nome continua à vista, e as condições ficam na linha de baixo.
    expect(screen.getByRole('button', { name: 'Davi' })).toBeTruthy();
    expect(screen.getByText('Inconsciente')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lutar pela vida · Vigor DT 7' }));
    // Sem ficha para rolar, o modal explica o caminho na mão.
    expect(screen.getByText(/não tem ficha para rolar/)).toBeTruthy();
  });

  it('o mestre estabiliza e anota o Vigor rolado na mão pelo ⋯', () => {
    const enviar = montar('mestre', [MORRENDO, BASE]);
    const menu = () => {
      fireEvent.click(screen.getByRole('button', { name: 'Ações de Davi' }));
      return screen.getByRole('menu', { name: 'Ações de Davi' });
    };
    fireEvent.click(within(menu()).getByRole('menuitem', { name: 'Estabilizar (Medicina DT 10)' }));
    expect(enviar).toHaveBeenLastCalledWith({ type: 'combat.stabilize', participanteId: 'p_davi' });
    fireEvent.click(within(menu()).getByRole('menuitem', { name: 'Vigor rolado na mão: falhou' }));
    expect(enviar).toHaveBeenLastCalledWith({
      type: 'combat.deathSave',
      participanteId: 'p_davi',
      passou: false,
    });
  });

  it('morto: a etiqueta diz, e ninguém luta mais', () => {
    const morto = { ...MORRENDO, morto: true };
    delete morto.morrendo;
    montar('jogador', [morto, BASE]);
    expect(screen.getByText('Morto')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Lutar pela vida/ })).toBeNull();
  });
});

describe('condições vivas (issue 237)', () => {
  it('a etiqueta diz quanto falta e explica a condição', () => {
    montar('jogador', [
      {
        ...BASE,
        condicoes: ['exposto', 'sangrando', 'surpreendido'],
        duracoes: {
          exposto: { tipo: 'rodadas', ateRodada: 2 },
          surpreendido: { tipo: 'proximo-ataque', ateRodada: 1 },
        },
      },
    ]);
    const exposto = screen.getByText('Exposto · 2 rod.');
    expect(exposto.getAttribute('title')).toMatch(/−1 passo em tudo\..*Faltam 2 rodadas/s);
    expect(screen.getByText('Sangrando').getAttribute('title')).toMatch(/Perde 1 PV/);
    expect(screen.getByText('Surpreendido · 1º ataque')).toBeTruthy();
  });

  it('o mestre aplica condições pelo ⋯, com a duração de cada uma', () => {
    const enviar = montar('mestre', [{ ...BASE, condicoes: ['caido'] }], { rodada: 3 });
    fireEvent.click(screen.getByRole('button', { name: 'Ações de Zumbi' }));
    fireEvent.click(
      within(screen.getByRole('menu', { name: 'Ações de Zumbi' })).getByRole('menuitem', {
        name: 'Condições…',
      }),
    );
    const janela = screen.getByRole('dialog', { name: 'Condições de Zumbi' });
    expect(within(janela).getByRole('checkbox', { name: /Caído/ })).toHaveProperty('checked', true);
    fireEvent.click(within(janela).getByRole('checkbox', { name: /Caído/ }));
    fireEvent.click(within(janela).getByRole('checkbox', { name: /Exposto/ }));
    fireEvent.click(within(janela).getByRole('checkbox', { name: /Lento/ }));
    fireEvent.change(within(janela).getByRole('combobox', { name: 'Duração de Lento' }), {
      target: { value: '2' },
    });
    fireEvent.click(within(janela).getByRole('button', { name: 'Salvar' }));
    expect(enviar).toHaveBeenLastCalledWith({
      type: 'combat.updateParticipant',
      id: 'p_zumbi',
      condicoes: ['exposto', 'lento'],
      duracoes: { lento: { tipo: 'rodadas', ateRodada: 4 } },
    });
  });

  it('assistido: o mestre aplica ou dispensa o dano de fim de rodada', () => {
    const enviar = montar('mestre', [BASE], {
      rodada: 2,
      danoContinuo: [
        {
          id: 'dfr_1',
          participanteId: 'p_zumbi',
          nome: 'Zumbi',
          condicao: 'sangrando',
          valor: 1,
          rodada: 1,
        },
        {
          id: 'dfr_2',
          participanteId: 'p_zumbi',
          nome: 'Zumbi',
          condicao: 'em-chamas',
          valor: 4,
          rodada: 1,
        },
      ],
    });
    const fila = screen.getByRole('region', { name: 'Fim da rodada 1' });
    expect(within(fila).getByText('Zumbi · Em chamas · −4 PV')).toBeTruthy();
    fireEvent.click(within(fila).getByRole('button', { name: 'Aplicar Em chamas em Zumbi' }));
    expect(enviar).toHaveBeenLastCalledWith({ type: 'combat.ongoingApply', id: 'dfr_2' });
    fireEvent.click(within(fila).getByRole('button', { name: 'Dispensar' }));
    expect(enviar).toHaveBeenLastCalledWith({ type: 'combat.ongoingDismiss' });
  });
});

describe('avisos das condições no turno (issue 237)', () => {
  it('Apavorado avisa que a ação é para se afastar; Lento, que é uma coisa ou outra', () => {
    montar('jogador', [
      { ...BASE, tipo: 'jogador', donoId: 'usr_bia', condicoes: ['apavorado', 'lento'] },
    ]);
    const vez = screen.getByRole('status');
    expect(within(vez).getByText(/Apavorado: use a ação importante para se afastar/)).toBeTruthy();
    expect(
      within(vez).getByText(/Lento: neste turno, a ação importante ou o movimento/),
    ).toBeTruthy();
  });
});
