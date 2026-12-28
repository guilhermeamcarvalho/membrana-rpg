import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PistasDosPassos, RelogioDoEscudo } from '@membrana/shared';
import { ToastProvider } from '../../ui/index.ts';
import type { OpcoesDeCaminho } from './CaminhosDoSegredo.tsx';
import type { AtalhosDoPasso } from './PassosDoRelogio.tsx';
import { PainelRelogiosESegredos } from './Relogio.tsx';

afterEach(cleanup);

const relogio = (extra: Partial<RelogioDoEscudo> = {}): RelogioDoEscudo => ({
  id: 'rel_1',
  titulo: 'A Membrana afina',
  segmentos: 4,
  preenchidos: 1,
  passos: [
    { texto: 'As luzes piscam' },
    { texto: 'Um corpo no rádio', pista: { pistaId: 'pst_fita', rotulo: 'Fita' } },
    { texto: 'A vela apaga', pista: { pistaId: 'pst_vela', rotulo: 'Vela' } },
  ],
  ...extra,
});

const pistas: PistasDosPassos = {
  pst_fita: {
    estado: 'pendente',
    origem: 'Hospital · Pista',
    texto: 'Fita queimada',
    mapaId: 'map_hosp',
    cena: 'Hospital',
    aberta: true,
  },
  pst_vela: {
    estado: 'pendente',
    origem: 'Sótão · Pista',
    texto: 'Vela apagada',
    mapaId: 'map_sotao',
    cena: 'Sótão',
    aberta: false,
  },
};

const opcoes: OpcoesDeCaminho = {
  grupos: [
    {
      titulo: 'Hospital · Pistas',
      opcoes: [
        {
          caminho: { tipo: 'pista', pistaId: 'pst_fita', rotulo: 'Fita queimada' },
          titulo: 'Fita queimada',
          detalhe: '',
        },
      ],
    },
    {
      titulo: 'Pistas do caso',
      opcoes: [
        {
          caminho: { tipo: 'pista', pistaId: 'pst_bilhete', rotulo: 'Bilhete' },
          titulo: 'Bilhete',
          detalhe: '',
        },
      ],
    },
  ],
};

function montar({
  relogios = [relogio()],
  comAlguem = [] as AtalhosDoPasso['comAlguem'],
  temCenaNaMesa = true,
} = {}) {
  const aoMudarRelogios = vi.fn();
  const atalhos: AtalhosDoPasso = {
    personagens: [
      { id: 'chr_rita', nome: 'Rita' },
      { id: 'chr_beto', nome: 'Beto' },
    ],
    comAlguem,
    temCenaNaMesa,
    mostrar: vi.fn(() => Promise.resolve({ ok: true as const })),
    entregar: vi.fn(() => Promise.resolve({ ok: true as const })),
  };
  const props = {
    relogios,
    segredos: [],
    aoMudarRelogios,
    aoMudarSegredos: vi.fn(),
    carregarOpcoesDeCaminho: () => Promise.resolve(opcoes),
    pistasDosPassos: pistas,
    atalhosDoPasso: atalhos,
  };
  const r = render(
    <ToastProvider>
      <PainelRelogiosESegredos {...props} />
    </ToastProvider>,
  );
  // O Escudo grava e devolve as notas: o painel recebe o relógio novo.
  const regravar = (proximos: RelogioDoEscudo[]) => {
    r.rerender(
      <ToastProvider>
        <PainelRelogiosESegredos {...props} relogios={proximos} />
      </ToastProvider>,
    );
  };
  return { aoMudarRelogios, atalhos, regravar };
}

describe('passos do relógio no card', () => {
  it('mostra o passo de agora e o próximo, com a pista', () => {
    montar();
    expect(screen.getByText('Agora:').parentElement?.textContent).toBe('Agora: As luzes piscam');
    expect(screen.getByText('Próximo:').parentElement?.textContent).toBe(
      'Próximo: Um corpo no rádio · pista “Fita queimada”',
    );
  });

  it('a lista marca os passos que já aconteceram', () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: 'Passos (3)' }));
    const itens = within(
      screen.getByRole('list', { name: 'Passos de A Membrana afina' }),
    ).getAllByRole('listitem');
    expect(itens[0]?.textContent).toContain('Passo 1, já aconteceu: As luzes piscam');
    expect(itens[1]?.textContent).toContain('Passo 2: Um corpo no rádio · pista “Fita queimada”');
  });

  it('relógio sem passos não mostra nada a mais', () => {
    const semPassos: RelogioDoEscudo = {
      id: 'rel_1',
      titulo: 'A Membrana afina',
      segmentos: 4,
      preenchidos: 1,
    };
    montar({ relogios: [semPassos] });
    expect(screen.queryByRole('button', { name: /Passos/ })).toBeNull();
  });
});

describe('aviso ao chegar num passo com pista', () => {
  it('o "+" que chega ao passo abre o aviso; mostrar e entregar usam a cena da pista', async () => {
    const { aoMudarRelogios, atalhos, regravar } = montar();
    fireEvent.click(screen.getByRole('button', { name: 'Avançar A Membrana afina' }));
    expect(aoMudarRelogios).toHaveBeenCalledWith([relogio({ preenchidos: 2 })]);
    regravar([relogio({ preenchidos: 2 })]);

    const aviso = screen.getByRole('region', { name: 'Passo 2 de A Membrana afina' });
    expect(aviso.textContent).toContain('Pista “Fita queimada” · Hospital · Pista');

    fireEvent.click(within(aviso).getByRole('button', { name: 'Mostrar no mapa' }));
    await waitFor(() => {
      expect(atalhos.mostrar).toHaveBeenCalledWith('pst_fita', pistas['pst_fita']);
    });

    fireEvent.click(within(aviso).getByRole('button', { name: 'Entregar a…' }));
    fireEvent.click(
      within(aviso).getByRole('button', { name: 'Entregar a pista Fita queimada a Beto' }),
    );
    await waitFor(() => {
      expect(atalhos.entregar).toHaveBeenCalledWith('pst_fita', 'chr_beto', pistas['pst_fita']);
    });
  });

  it('o "−" e o passo sem pista não avisam', () => {
    montar({ relogios: [relogio({ preenchidos: 2 })] });
    fireEvent.click(screen.getByRole('button', { name: 'Recuar A Membrana afina' }));
    expect(screen.queryByRole('region', { name: /^Passo / })).toBeNull();
    cleanup();
    montar({ relogios: [relogio({ preenchidos: 0 })] });
    fireEvent.click(screen.getByRole('button', { name: 'Avançar A Membrana afina' }));
    expect(screen.queryByRole('region', { name: /^Passo / })).toBeNull();
  });

  it('pista de cena fechada: atalhos desligados, com o motivo; "Depois" fecha', () => {
    const { regravar } = montar({ relogios: [relogio({ preenchidos: 2 })] });
    fireEvent.click(screen.getByRole('button', { name: 'Avançar A Membrana afina' }));
    regravar([relogio({ preenchidos: 3 })]);
    const aviso = screen.getByRole('region', { name: 'Passo 3 de A Membrana afina' });
    expect(aviso.textContent).toContain(
      'Esta pista está na cena Sótão, que não está aberta na mesa.',
    );
    expect(within(aviso).getByRole('button', { name: 'Mostrar no mapa' })).toHaveProperty(
      'disabled',
      true,
    );
    expect(within(aviso).getByRole('button', { name: 'Entregar a…' })).toHaveProperty(
      'disabled',
      true,
    );
    fireEvent.click(within(aviso).getByRole('button', { name: 'Depois' }));
    expect(screen.queryByRole('region', { name: /^Passo / })).toBeNull();
  });

  it('o passo que ficou para depois aparece como "Não entregue" e reabre o aviso pela lista', () => {
    montar({ relogios: [relogio({ preenchidos: 2 })] });
    fireEvent.click(screen.getByRole('button', { name: 'Passos (3)' }));
    const lista = screen.getByRole('list', { name: 'Passos de A Membrana afina' });
    expect(within(lista).getAllByRole('listitem')[1]?.textContent).toContain('Não entregue');
    fireEvent.click(within(lista).getByRole('button', { name: 'Entregar a pista do passo 2' }));
    expect(screen.getByRole('region', { name: 'Passo 2 de A Membrana afina' })).toBeTruthy();
  });

  it('com a pista já com alguém, diz com quem e o botão vira "Fechar"', () => {
    const { regravar } = montar({ comAlguem: [{ pistaId: 'pst_fita', personagemId: 'chr_rita' }] });
    fireEvent.click(screen.getByRole('button', { name: 'Avançar A Membrana afina' }));
    regravar([relogio({ preenchidos: 2 })]);
    const aviso = screen.getByRole('region', { name: 'Passo 2 de A Membrana afina' });
    expect(aviso.textContent).toContain('Está com Rita.');
    expect(within(aviso).getByRole('button', { name: 'Fechar' })).toBeTruthy();
  });
});

describe('passos no editor do relógio', () => {
  it('um passo por segmento; escolher pista e escrever o texto guardam o passo', async () => {
    const { aoMudarRelogios } = montar({
      relogios: [relogio({ passos: [{ texto: 'As luzes piscam' }] })],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Editar A Membrana afina' }));
    const modal = screen.getByRole('dialog', { name: 'Editar relógio · A Membrana afina' });
    expect(
      within(modal).getAllByRole('textbox', { name: /^Passo \d: o que acontece$/ }),
    ).toHaveLength(4);
    const pista2 = within(modal).getByRole<HTMLSelectElement>('combobox', {
      name: 'Pista do passo 2',
    });
    await waitFor(() => {
      expect(within(pista2).getByRole('option', { name: 'Bilhete' })).toBeTruthy();
    });
    fireEvent.change(pista2, { target: { value: 'pst_bilhete' } });
    fireEvent.change(within(modal).getByRole('textbox', { name: 'Passo 2: o que acontece' }), {
      target: { value: 'Um corpo no rádio' },
    });
    fireEvent.click(within(modal).getByRole('button', { name: 'Salvar' }));
    expect(aoMudarRelogios).toHaveBeenCalledWith([
      relogio({
        passos: [
          { texto: 'As luzes piscam' },
          { texto: 'Um corpo no rádio', pista: { pistaId: 'pst_bilhete', rotulo: 'Bilhete' } },
        ],
      }),
    ]);
  });

  it('reduzir os segmentos avisa quais passos saem, e eles saem ao salvar', () => {
    const { aoMudarRelogios } = montar();
    fireEvent.click(screen.getByRole('button', { name: 'Editar A Membrana afina' }));
    const modal = screen.getByRole('dialog', { name: 'Editar relógio · A Membrana afina' });
    fireEvent.change(within(modal).getByLabelText('Segmentos'), { target: { value: '2' } });
    expect(within(modal).getByRole('alert').textContent).toBe('O passo 3 sai do relógio.');
    fireEvent.click(within(modal).getByRole('button', { name: 'Salvar' }));
    expect(aoMudarRelogios).toHaveBeenCalledWith([
      relogio({ segmentos: 2, passos: relogio().passos?.slice(0, 2) }),
    ]);
  });

  it('a pista que não existe mais aparece com o rótulo guardado', async () => {
    montar({
      relogios: [
        relogio({ passos: [{ texto: '', pista: { pistaId: 'pst_x', rotulo: 'Recibo' } }] }),
      ],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Editar A Membrana afina' }));
    const pista1 = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Pista do passo 1' });
    await waitFor(() => {
      expect(within(pista1).getByRole('option', { name: 'Recibo (não existe mais)' })).toBeTruthy();
    });
    expect(pista1.value).toBe('pst_x');
  });
});
