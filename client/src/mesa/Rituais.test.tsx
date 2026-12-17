import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  fichaDoDavi,
  formaAmpliada,
  RITUAIS_OP2,
  type EstadoDoCombate,
  type FichaOp2,
  type RespostaDoComando,
} from '@membrana/shared';
import { ToastProvider } from '../ui/index.ts';
import { CartaoDoRitualErrado, JanelaDeRituais } from './Rituais.tsx';

afterEach(cleanup);

const RITUAL = (() => {
  const r = RITUAIS_OP2.find((x) => x.circulo === 1 && x.elemento !== 'medo');
  if (!r) throw new Error('Sem ritual de 1º círculo nos dados.');
  return r;
})();

function abrir(ficha: FichaOp2) {
  const enviar = vi.fn().mockResolvedValue({ ok: true });
  const fechar = vi.fn();
  render(
    <ToastProvider>
      <JanelaDeRituais
        open
        onClose={fechar}
        ficha={ficha}
        personagemId="chr_davi"
        enviar={enviar}
      />
    </ToastProvider>,
  );
  return { enviar, fechar };
}

describe('conjurar pela HUD (issue 236)', () => {
  it('mostra o custo (+1 PD sem o kit) e conjura o ritual conhecido', async () => {
    const { enviar, fechar } = abrir({ ...fichaDoDavi(), nex: 1, pd: 10, rituais: [RITUAL.id] });
    const custo = RITUAL.custoPd + 1;
    expect(screen.getByText(new RegExp(`${String(custo)} PD`))).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: `Conjurar ${RITUAL.nome}` }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'ritual.cast',
        ritualId: RITUAL.id,
        personagemId: 'chr_davi',
      });
    });
    expect(fechar).toHaveBeenCalled();
  });

  it('sem PD, o botão trava e diz por quê', () => {
    abrir({ ...fichaDoDavi(), nex: 1, pd: 0, rituais: [RITUAL.id] });
    expect(screen.getByRole('button', { name: `Conjurar ${RITUAL.nome}` })).toHaveProperty(
      'disabled',
      true,
    );
    expect(screen.getByText(/Sem PD suficiente/)).toBeTruthy();
  });

  it('sem rituais na ficha, avisa', () => {
    abrir({ ...fichaDoDavi(), rituais: [] });
    expect(screen.getByText(/não conhece rituais/)).toBeTruthy();
  });
});

describe('forma ampliada', () => {
  it('com NEX para a forma ampliada, conjura ampliado; sem NEX, nem mostra', async () => {
    const forma = formaAmpliada(RITUAL);
    const { enviar } = abrir({ ...fichaDoDavi(), nex: forma.nex, pd: 20, rituais: [RITUAL.id] });
    fireEvent.click(screen.getByRole('button', { name: `Conjurar ${RITUAL.nome} ampliado` }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'ritual.cast',
        ritualId: RITUAL.id,
        personagemId: 'chr_davi',
        ampliado: true,
      });
    });
    cleanup();
    if (forma.nex > 1) {
      abrir({ ...fichaDoDavi(), nex: forma.nex - 1, pd: 20, rituais: [RITUAL.id] });
      expect(screen.queryByRole('button', { name: `Conjurar ${RITUAL.nome} ampliado` })).toBeNull();
    }
  });
});

const PARTICIPANTE = {
  tokenId: null,
  oculto: false,
  incapacitado: false,
  condicoes: [],
  iniciativa: 10,
};

const NO_COMBATE: EstadoDoCombate = {
  ativo: true,
  rodada: 1,
  turnoIndex: 0,
  participantes: [
    {
      ...PARTICIPANTE,
      id: 'p_davi',
      tipo: 'jogador',
      nome: 'Davi',
      donoId: 'usr_bia',
      personagemId: 'chr_davi',
    },
    {
      ...PARTICIPANTE,
      id: 'p_zumbi',
      tipo: 'npc',
      nome: 'Zumbi',
      donoId: null,
      personagemId: null,
    },
    {
      ...PARTICIPANTE,
      id: 'p_vulto',
      tipo: 'npc',
      nome: 'Vulto',
      donoId: null,
      personagemId: null,
    },
  ],
};

function abrirNoCombate(ficha: FichaOp2, combate: EstadoDoCombate = NO_COMBATE) {
  const enviar = vi.fn().mockResolvedValue({ ok: true });
  const fechar = vi.fn();
  render(
    <ToastProvider>
      <JanelaDeRituais
        open
        onClose={fechar}
        ficha={ficha}
        personagemId="chr_davi"
        combate={combate}
        enviar={enviar}
      />
    </ToastProvider>,
  );
  return { enviar, fechar };
}

const informarTodos = (valor: string) => {
  for (const campo of screen.getAllByLabelText(/^Valor do/)) {
    fireEvent.change(campo, { target: { value: valor } });
  }
};

describe('o teste do ritual e os alvos (Cap. 6)', () => {
  it('Eletrocussão: escolhe o alvo (até 1), marca o fraco, rola Emoção + Ocultismo e manda', async () => {
    const { enviar, fechar } = abrirNoCombate({
      ...fichaDoDavi(),
      nex: 1,
      pd: 10,
      rituais: ['eletrocussao'],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Conjurar Eletrocussão' }));
    expect(screen.getByText(/resistem com/)).toBeTruthy();
    expect(screen.getByText('Até 1 alvo:')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Zumbi'));
    // O limite trava os outros.
    expect(screen.getByLabelText('Vulto')).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByLabelText('Zumbi é fraco a Energia'));
    fireEvent.click(screen.getByRole('button', { name: 'Rolar o teste' }));
    expect(screen.getByText(/Emoção \+ Ocultismo: o total é a DT/)).toBeTruthy();
    informarTodos('2');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalled();
    });
    expect(enviar.mock.calls[0]?.[0]).toMatchObject({
      type: 'ritual.cast',
      ritualId: 'eletrocussao',
      dados: { valores: [2, 2] },
      alvos: [{ participanteId: 'p_zumbi', fraco: true }],
    });
    expect(fechar).toHaveBeenCalled();
    expect(await screen.findByText('Eletrocussão conjurado')).toBeTruthy();
  });

  it('recusado no envio do teste, o motivo aparece no modal; voltar e desmarcar funcionam', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: false, motivo: 'Já há uma área em andamento.' });
    render(
      <ToastProvider>
        <JanelaDeRituais
          open
          onClose={vi.fn()}
          ficha={{ ...fichaDoDavi(), nex: 1, pd: 10, rituais: ['eletrocussao'] }}
          personagemId="chr_davi"
          combate={NO_COMBATE}
          enviar={enviar}
        />
      </ToastProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Conjurar Eletrocussão' }));
    fireEvent.click(screen.getByLabelText('Zumbi'));
    fireEvent.click(screen.getByLabelText('Zumbi'));
    expect(screen.queryByLabelText('Zumbi é fraco a Energia')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Conjurar Eletrocussão' }));
    fireEvent.click(screen.getByRole('button', { name: 'Rolar o teste' }));
    informarTodos('2');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
    expect(await screen.findByText('Já há uma área em andamento.')).toBeTruthy();
    expect(enviar.mock.calls[0]?.[0]).not.toHaveProperty('alvos');
  });

  it('fora do combate, o ritual que resiste ainda pede o teste, sem alvos', () => {
    abrir({ ...fichaDoDavi(), nex: 1, pd: 10, rituais: ['eletrocussao'] });
    fireEvent.click(screen.getByRole('button', { name: 'Conjurar Eletrocussão' }));
    expect(screen.getByText(/Fora do combate, o teste e a DT vão ao registro/)).toBeTruthy();
  });

  it('Cicatrização: escolhe quem recupera os PV, sem teste', async () => {
    const { enviar } = abrirNoCombate({
      ...fichaDoDavi(),
      nex: 1,
      pd: 10,
      rituais: ['cicatrizacao'],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Conjurar Cicatrização' }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'p_zumbi' } });
    fireEvent.click(screen.getByRole('button', { name: 'Conjurar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'ritual.cast',
        ritualId: 'cicatrizacao',
        personagemId: 'chr_davi',
        alvos: [{ participanteId: 'p_zumbi' }],
      });
    });
  });

  it('Transfusão vital: quanto vai para cada aliado, até o máximo', async () => {
    const { enviar } = abrirNoCombate({
      ...fichaDoDavi(),
      nex: 2,
      pd: 10,
      rituais: ['transfusao-vital'],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Conjurar Transfusão vital' }));
    const conjurar = screen.getByRole('button', { name: 'Conjurar' });
    expect(conjurar).toHaveProperty('disabled', true);
    fireEvent.change(screen.getByLabelText('PV para Zumbi'), { target: { value: '11' } });
    expect(screen.getByText('Você perde 11 de 10 PV.')).toBeTruthy();
    expect(conjurar).toHaveProperty('disabled', true);
    fireEvent.change(screen.getByLabelText('PV para Zumbi'), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText('PV para Vulto'), { target: { value: '2' } });
    fireEvent.click(conjurar);
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'ritual.cast',
        ritualId: 'transfusao-vital',
        personagemId: 'chr_davi',
        transfusao: [
          { participanteId: 'p_zumbi', pv: 4 },
          { participanteId: 'p_vulto', pv: 2 },
        ],
      });
    });
  });

  it('fora do combate, a cura só paga e rola: o mestre aplica', async () => {
    const { enviar } = abrir({ ...fichaDoDavi(), nex: 1, pd: 10, rituais: ['cicatrizacao'] });
    fireEvent.click(screen.getByRole('button', { name: 'Conjurar Cicatrização' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'ritual.cast',
        ritualId: 'cicatrizacao',
        personagemId: 'chr_davi',
      });
    });
  });
});

describe('os rituais de bônus no combate (Cap. 6)', () => {
  const COM_ARMAS: EstadoDoCombate = {
    ...NO_COMBATE,
    participantes: [
      {
        ...PARTICIPANTE,
        id: 'p_davi',
        tipo: 'jogador',
        nome: 'Davi',
        donoId: 'usr_bia',
        personagemId: 'chr_davi',
        armas: [
          {
            nome: 'Desarmado',
            base: 'RB',
            bonus: 0,
            alcance: 'corpo',
            quadrados: 1,
            dispersa: false,
          },
          { nome: 'Faca', base: 'RA', bonus: 1, alcance: 'corpo', quadrados: 1, dispersa: false },
        ],
      },
      {
        ...PARTICIPANTE,
        id: 'p_lia',
        tipo: 'jogador',
        nome: 'Lia',
        donoId: 'usr_caio',
        personagemId: 'chr_lia',
        armasAVista: [
          { nome: 'Desarmado', alcance: 'corpo' },
          { nome: 'Machete', alcance: 'corpo' },
          { nome: 'Revólver', alcance: 'curto' },
        ],
      },
    ],
  };
  const ficha = (rituais: string[]) => ({ ...fichaDoDavi(), nex: 3, pd: 10, rituais });

  it('Arma atroz: escolhe o aliado e uma arma de corpo a corpo dele', async () => {
    const { enviar } = abrirNoCombate(ficha(['arma-atroz']), COM_ARMAS);
    fireEvent.click(screen.getByRole('button', { name: 'Conjurar Arma atroz' }));
    const [quem, arma] = screen.getAllByRole('combobox');
    if (!quem || !arma) throw new Error('faltam os seletores');
    // Davi: só a faca serve (desarmado, não).
    expect([...arma.querySelectorAll('option')].map((o) => o.textContent)).toEqual([
      'Escolha…',
      'Faca',
    ]);
    expect(screen.getByRole('button', { name: 'Conjurar' })).toHaveProperty('disabled', true);
    fireEvent.change(quem, { target: { value: 'p_lia' } });
    expect([...arma.querySelectorAll('option')].map((o) => o.textContent)).toEqual([
      'Escolha…',
      'Machete',
    ]);
    fireEvent.change(arma, { target: { value: 'Machete' } });
    fireEvent.click(screen.getByRole('button', { name: 'Conjurar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'ritual.cast',
        ritualId: 'arma-atroz',
        personagemId: 'chr_davi',
        alvos: [{ participanteId: 'p_lia' }],
        arma: 'Machete',
      });
    });
  });

  it('Amaldiçoar arma pede o elemento; tecnologia aceita um aparelho', async () => {
    const { enviar } = abrirNoCombate(
      ficha(['amaldicoar-arma', 'amaldicoar-tecnologia']),
      COM_ARMAS,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Conjurar Amaldiçoar arma' }));
    const [, arma, elemento] = screen.getAllByRole('combobox');
    if (!arma || !elemento) throw new Error('faltam os seletores');
    fireEvent.change(arma, { target: { value: 'Faca' } });
    expect(screen.getByRole('button', { name: 'Conjurar' })).toHaveProperty('disabled', true);
    expect([...elemento.querySelectorAll('option')].map((o) => o.textContent)).not.toContain(
      'Medo',
    );
    fireEvent.change(elemento, { target: { value: 'sangue' } });
    fireEvent.click(screen.getByRole('button', { name: 'Conjurar' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith(
        expect.objectContaining({ ritualId: 'amaldicoar-arma', arma: 'Faca', elemento: 'sangue' }),
      );
    });
    cleanup();

    const outro = abrirNoCombate(ficha(['amaldicoar-tecnologia']), COM_ARMAS);
    fireEvent.click(screen.getByRole('button', { name: 'Conjurar Amaldiçoar tecnologia' }));
    expect(screen.getByText('Um aparelho (o mestre narra)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Conjurar' }));
    await waitFor(() => {
      expect(outro.enviar).toHaveBeenCalledWith({
        type: 'ritual.cast',
        ritualId: 'amaldicoar-tecnologia',
        personagemId: 'chr_davi',
        alvos: [{ participanteId: 'p_davi' }],
      });
    });
  });

  it('Armadura de sangue é pessoal: conjura direto', async () => {
    const { enviar } = abrirNoCombate(ficha(['armadura-de-sangue']), COM_ARMAS);
    fireEvent.click(screen.getByRole('button', { name: 'Conjurar Armadura de sangue' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'ritual.cast',
        ritualId: 'armadura-de-sangue',
        personagemId: 'chr_davi',
      });
    });
  });
});

describe('o ritual que saiu errado (Cap. 6)', () => {
  const ERRADO: EstadoDoCombate = {
    ...NO_COMBATE,
    ritualErrado: {
      participanteId: 'p_davi',
      personagemId: 'chr_davi',
      ritualId: 'eletrocussao',
      ritualNome: 'Eletrocussão',
      ampliado: false,
      total: 2,
    },
  };

  function cartao(combate: EstadoDoCombate, resposta: RespostaDoComando = { ok: true }) {
    const enviar = vi.fn().mockResolvedValue(resposta);
    render(
      <ToastProvider>
        <CartaoDoRitualErrado combate={combate} enviar={enviar} />
      </ToastProvider>,
    );
    return enviar;
  }

  it('o mestre escolhe: atinge um aliado, d6 de dano mental ou o Outro Lado', async () => {
    const enviar = cartao(ERRADO);
    expect(screen.getByText(/Eletrocussão: o ritual sai errado/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Aliado que o ritual atinge'), {
      target: { value: 'p_vulto' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Atinge um aliado' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'ritual.mishap',
        escolha: 'aliado',
        aliadoId: 'p_vulto',
      });
    });
    // Cada escolha espera a anterior: o cartão trava enquanto envia.
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'd6 de dano mental' })).toHaveProperty(
        'disabled',
        false,
      );
    });
    fireEvent.click(screen.getByRole('button', { name: 'd6 de dano mental' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Chama o Outro Lado' })).toHaveProperty(
        'disabled',
        false,
      );
    });
    fireEvent.click(screen.getByRole('button', { name: 'Chama o Outro Lado' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledTimes(3);
    });
    expect(enviar.mock.calls.map((c) => (c[0] as { escolha: string }).escolha)).toEqual([
      'aliado',
      'mental',
      'outro-lado',
    ]);
  });

  it('recusado, avisa; sem ritual errado, nada aparece', async () => {
    cartao(ERRADO, { ok: false, motivo: 'Nenhum ritual saiu errado agora.' });
    fireEvent.click(screen.getByRole('button', { name: 'Chama o Outro Lado' }));
    expect(await screen.findByText('Nenhum ritual saiu errado agora.')).toBeTruthy();
    cleanup();
    cartao(NO_COMBATE);
    expect(screen.queryByLabelText('O ritual saiu errado')).toBeNull();
  });

  it('um ritual sem alvo não oferece atingir um aliado', () => {
    cartao({
      ...ERRADO,
      ritualErrado: {
        ...(ERRADO.ritualErrado as NonNullable<EstadoDoCombate['ritualErrado']>),
        ritualId: 'compreensao-paranormal',
      },
    });
    expect(screen.queryByRole('button', { name: 'Atinge um aliado' })).toBeNull();
  });
});

describe('Medo, kit do elemento e Sobrecarga (Cap. 4 e 6)', () => {
  it('Medo: sem kit; depois de conjurar, rola a Disciplina DT 10 e manda junto', async () => {
    const { enviar } = abrir({ ...fichaDoDavi(), nex: 5, pd: 10, rituais: ['cineraria'] });
    expect(screen.getByText(/Medo: sem componentes\. Depois, Disciplina DT 10/)).toBeTruthy();
    expect(screen.queryByText(/sem o kit/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Conjurar Cinerária' }));
    expect(screen.getByText(/Ritual de Medo: o conjurador é o componente/)).toBeTruthy();
    informarTodos('2');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalled();
    });
    expect(enviar.mock.calls[0]?.[0]).toMatchObject({
      type: 'ritual.cast',
      ritualId: 'cineraria',
      disciplina: { valores: [2, 2] },
    });
  });

  it('Medo com teste: o do ritual primeiro, depois a Disciplina; cancelar volta', async () => {
    // Nenhum ritual de Medo pede resistência no livro: a Eletrocussão faz as vezes, com o elemento trocado.
    const original = RITUAIS_OP2.find((r) => r.id === 'eletrocussao');
    if (!original) throw new Error('sem Eletrocussão');
    const elemento = original.elemento;
    Object.assign(original, { elemento: 'medo' });
    try {
      const { enviar } = abrirNoCombate({
        ...fichaDoDavi(),
        nex: 5,
        pd: 10,
        rituais: ['eletrocussao'],
      });
      fireEvent.click(screen.getByRole('button', { name: 'Conjurar Eletrocussão' }));
      fireEvent.click(screen.getByRole('button', { name: 'Rolar o teste' }));
      informarTodos('2');
      fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
      expect(screen.getByText(/Ritual de Medo: o conjurador é o componente/)).toBeTruthy();
      expect(enviar).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Cancelar · nada é enviado' }));
      // Volta para os alvos.
      expect(screen.getByRole('button', { name: 'Rolar o teste' })).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Rolar o teste' }));
      informarTodos('2');
      fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
      informarTodos('3');
      fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
      await waitFor(() => {
        expect(enviar).toHaveBeenCalled();
      });
      expect(enviar.mock.calls[0]?.[0]).toMatchObject({
        dados: { valores: [2, 2] },
        disciplina: { valores: [3, 3] },
      });
    } finally {
      Object.assign(original, { elemento });
    }
  });

  it('cancelar a Disciplina de um ritual sem alvos volta para a lista', () => {
    abrir({ ...fichaDoDavi(), nex: 5, pd: 10, rituais: ['cineraria'] });
    fireEvent.click(screen.getByRole('button', { name: 'Conjurar Cinerária' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar · nada é enviado' }));
    expect(screen.getByRole('button', { name: 'Conjurar Cinerária' })).toBeTruthy();
  });

  it('avisa o kit de outro elemento, o kit antigo sem elemento e a Sobrecarga', () => {
    abrir({
      ...fichaDoDavi(),
      nex: 1,
      pd: 3,
      pdMax: 10,
      esgotamento: 10,
      rituais: ['luz'],
      itens: [
        {
          id: 'k',
          nome: 'Kit de componentes (Sangue)',
          descricao: '',
          espacos: 1,
          componentes: 'sangue',
        },
      ],
    });
    expect(screen.getByText('+1 PD: sem o kit de Energia.')).toBeTruthy();
    expect(screen.getByText('+1 PD: Sobrecarga (esgotamento mental).')).toBeTruthy();
    cleanup();
    abrir({
      ...fichaDoDavi(),
      nex: 1,
      pd: 10,
      rituais: ['luz'],
      itens: [{ id: 'k', nome: 'Kit de componentes ritualísticos', descricao: '', espacos: 1 }],
    });
    expect(screen.getByText(/Seu kit de componentes não diz o elemento/)).toBeTruthy();
  });

  it('afinidade (Cap. 6): −1 PD e sem kit no elemento; +1 PD no que vence o seu', () => {
    abrir({ ...fichaDoDavi(), nex: 3, pd: 10, afinidade: 'energia', rituais: ['luz'] });
    expect(screen.getByText('−1 PD e sem kit: afinidade com Energia.')).toBeTruthy();
    expect(screen.queryByText(/sem o kit de/)).toBeNull();
    cleanup();
    abrir({
      ...fichaDoDavi(),
      nex: 3,
      pd: 10,
      afinidade: 'energia',
      rituais: ['compreensao-paranormal'],
    });
    expect(screen.getByText('+1 PD: Conhecimento vence a sua afinidade.')).toBeTruthy();
  });
});

describe('caminho paranormal ao conjurar (Cap. 5)', () => {
  it('Conduíte: Ampliar dobra os alvos e Acelerar vai no comando, com o custo novo', async () => {
    const { enviar } = abrirNoCombate({
      ...fichaDoDavi(),
      nex: 4,
      pd: 13,
      rituais: ['eletrocussao'],
      caminhoParanormal: 'conduite',
      passosParanormais: 2,
    });
    // 1 do círculo, +1 sem kit.
    expect(screen.getByText(/1º círculo · 2 PD/)).toBeTruthy();
    fireEvent.click(screen.getByLabelText(/^Ampliar ritual/));
    fireEvent.click(screen.getByLabelText(/^Acelerar ritual/));
    expect(screen.getByText(/1º círculo · 7 PD/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Conjurar Eletrocussão' }));
    expect(screen.getByText('Até 2 alvos:')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Zumbi'));
    fireEvent.click(screen.getByLabelText('Vulto'));
    fireEvent.click(screen.getByRole('button', { name: 'Rolar o teste' }));
    informarTodos('2');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalled();
    });
    expect(enviar.mock.calls[0]?.[0]).toMatchObject({
      type: 'ritual.cast',
      ritualId: 'eletrocussao',
      ampliarConduite: true,
      acelerar: true,
      alvos: [{ participanteId: 'p_zumbi' }, { participanteId: 'p_vulto' }],
    });
  });

  it('Acelerar só aparece no combate; os passos de lembrete aparecem no topo', () => {
    abrir({
      ...fichaDoDavi(),
      nex: 6,
      pd: 10,
      rituais: [RITUAL.id],
      caminhoParanormal: 'conduite',
      passosParanormais: 3,
    });
    expect(screen.getByLabelText(/^Ampliar ritual/)).toBeTruthy();
    expect(screen.queryByLabelText(/^Acelerar ritual/)).toBeNull();
    expect(screen.getByText('Anular ritual:')).toBeTruthy();
  });

  it('Flagelador: paga com PV e mostra o custo em PV', async () => {
    const { enviar } = abrir({
      ...fichaDoDavi(),
      nex: 2,
      pd: 0,
      rituais: [RITUAL.id],
      caminhoParanormal: 'flagelador',
      passosParanormais: 1,
    });
    fireEvent.click(screen.getByLabelText(/^Poder do flagelo/));
    const pv = (RITUAL.custoPd + 1) * 2;
    expect(screen.getByText(new RegExp(`${String(pv)} PV`))).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: `Conjurar ${RITUAL.nome}` }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalledWith({
        type: 'ritual.cast',
        ritualId: RITUAL.id,
        personagemId: 'chr_davi',
        pagarComPv: true,
      });
    });
  });
});

describe('Dissipar ritual (Cap. 6)', () => {
  const ATIVO = {
    ritualNome: 'Localização',
    participanteId: 'p_zumbi',
    personagemId: 'chr_x',
    nome: 'Zumbi',
    duracao: 'sustentada' as const,
    desdeRodada: 1,
    sustentadoNaRodada: 1,
    total: 8,
  };
  const COM_ATIVOS: EstadoDoCombate = {
    ...NO_COMBATE,
    rituaisAtivos: [
      { ...ATIVO, id: 'rat_1', ritualId: 'localizacao' },
      {
        ...ATIVO,
        id: 'rat_2',
        ritualId: 'terceiro-olho',
        ritualNome: 'Terceiro olho',
        duracao: 'cena',
      },
    ],
  };
  const DAVI = { ...fichaDoDavi(), nex: 7, pd: 20, rituais: ['dissipar-ritual'] };

  it('escolhe o ritual ativo (um só), rola o teste e a Disciplina do Medo, e manda', async () => {
    const { enviar } = abrirNoCombate(DAVI, COM_ATIVOS);
    fireEvent.click(screen.getByRole('button', { name: 'Conjurar Dissipar ritual' }));
    expect(screen.getByRole('button', { name: 'Rolar o teste' })).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByLabelText('Localização (Zumbi, sustentada)'));
    expect(screen.getByLabelText('Terceiro olho (Zumbi, até o fim da cena)')).toHaveProperty(
      'disabled',
      true,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Rolar o teste' }));
    expect(screen.getByText(/contra o total de quem conjurou/)).toBeTruthy();
    informarTodos('3');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
    informarTodos('5');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar valores' }));
    await waitFor(() => {
      expect(enviar).toHaveBeenCalled();
    });
    expect(enviar.mock.calls[0]?.[0]).toMatchObject({
      type: 'ritual.cast',
      ritualId: 'dissipar-ritual',
      dados: { valores: [3, 3] },
      disciplina: { valores: [5, 5] },
      dissipar: ['rat_1'],
    });
  });

  it('ampliado, vários de uma vez; sem rituais ativos, só a Disciplina', () => {
    abrirNoCombate(DAVI, COM_ATIVOS);
    fireEvent.click(screen.getByRole('button', { name: 'Conjurar Dissipar ritual ampliado' }));
    fireEvent.click(screen.getByLabelText('Localização (Zumbi, sustentada)'));
    expect(screen.getByLabelText('Terceiro olho (Zumbi, até o fim da cena)')).toHaveProperty(
      'disabled',
      false,
    );
    cleanup();
    abrirNoCombate(DAVI);
    fireEvent.click(screen.getByRole('button', { name: 'Conjurar Dissipar ritual' }));
    expect(screen.getByText(/Ritual de Medo: o conjurador é o componente/)).toBeTruthy();
  });
});
