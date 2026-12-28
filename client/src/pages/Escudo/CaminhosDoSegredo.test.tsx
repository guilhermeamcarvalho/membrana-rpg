import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CaminhoDoSegredo, CaminhoResolvido, SegredoDoEscudo } from '@membrana/shared';
import { CaminhosDoSegredo, type OpcoesDeCaminho } from './CaminhosDoSegredo.tsx';

afterEach(cleanup);

const radio: CaminhoDoSegredo = {
  tipo: 'poi',
  mapaId: 'map_1',
  poiId: 'poi_1',
  infoId: 'inf_1',
  rotulo: 'Porão · Rádio · A fita ainda gira.',
};
const bilhete: CaminhoDoSegredo = { tipo: 'pista', pistaId: 'pst_1', rotulo: 'Bilhete' };
const recibo: CaminhoDoSegredo = { tipo: 'pista', pistaId: 'pst_2', rotulo: 'Recibo' };

const segredo = (caminhos: CaminhoDoSegredo[]): SegredoDoEscudo => ({
  id: 'seg_1',
  titulo: 'O transmissor nunca foi desligado',
  texto: '',
  reveladoNaSessao: null,
  caminhos,
});

const resolvidos: CaminhoResolvido[] = [
  {
    caminho: radio,
    estado: 'achado',
    origem: 'Porão · Rádio',
    texto: 'A fita ainda gira.',
    periciaId: 'tecnologia',
    nivel: 8,
  },
  { caminho: bilhete, estado: 'pendente', origem: 'Pista do caso', texto: 'Bilhete' },
  { caminho: recibo, estado: 'sumiu', origem: '', texto: 'Recibo' },
];

const opcoes: OpcoesDeCaminho = {
  grupos: [
    {
      titulo: 'Porão · Rádio',
      opcoes: [
        { caminho: radio, titulo: 'A fita ainda gira.', detalhe: 'Tecnologia · DT 8' },
        {
          caminho: { ...radio, infoId: 'inf_2', rotulo: 'Porão · Rádio · Trocaram a fita.' },
          titulo: 'Trocaram a fita.',
          detalhe: 'Tecnologia · DT 12',
        },
      ],
    },
    { titulo: 'Pistas do caso', opcoes: [{ caminho: bilhete, titulo: 'Bilhete', detalhe: '' }] },
  ],
};

function montar(caminhos: CaminhoDoSegredo[], comResolvidos = resolvidos) {
  const aoMudar = vi.fn();
  const carregarOpcoes = vi.fn(() => Promise.resolve(opcoes));
  render(
    <CaminhosDoSegredo
      segredo={segredo(caminhos)}
      resolvidos={comResolvidos}
      aoMudar={aoMudar}
      carregarOpcoes={carregarOpcoes}
    />,
  );
  return { aoMudar, carregarOpcoes };
}

describe('caminhos do segredo no card', () => {
  it('conta os caminhos que valem e os achados, e avisa quantos faltam para os três', () => {
    montar([radio, bilhete, recibo]);
    expect(screen.getByRole('button', { name: '2 de 3 caminhos · 1 achado' })).toBeDefined();
    expect(screen.getByText('Falta 1 caminho')).toBeDefined();
  });

  it('sem caminho nenhum: 0 de 3, faltam 3', () => {
    montar([], []);
    expect(screen.getByRole('button', { name: '0 de 3 caminhos · 0 achados' })).toBeDefined();
    expect(screen.getByText('Faltam 3 caminhos')).toBeDefined();
  });

  it('abre a lista com achado, pendente e riscado; tirar devolve a lista sem ele', () => {
    const { aoMudar } = montar([radio, bilhete, recibo]);
    fireEvent.click(screen.getByRole('button', { name: /de 3 caminhos/ }));
    const lista = screen.getByRole('list', {
      name: 'Caminhos até O transmissor nunca foi desligado',
    });
    const itens = within(lista).getAllByRole('listitem');
    expect(itens[0]?.textContent).toContain(
      'Achado: Porão · Rádio · Tecnologia · DT 8: A fita ainda gira.',
    );
    expect(itens[1]?.textContent).toContain('Ainda não achado: Pista do caso: Bilhete');
    expect(itens[2]?.textContent).toContain('Não existe mais: Recibo (não existe mais)');
    expect(itens[2]?.querySelector('s')).not.toBeNull();

    fireEvent.click(within(lista).getByRole('button', { name: 'Tirar o caminho Bilhete' }));
    expect(aoMudar).toHaveBeenCalledWith([radio, recibo]);
  });

  it('a janela marca o que já está ligado; clicar liga e clicar de novo desliga', async () => {
    const { aoMudar, carregarOpcoes } = montar([radio]);
    fireEvent.click(screen.getByRole('button', { name: /de 3 caminhos/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Ligar caminho' }));
    const janela = await screen.findByRole('dialog', {
      name: 'Ligar caminho · O transmissor nunca foi desligado',
    });
    expect(carregarOpcoes).toHaveBeenCalledOnce();
    const fita = within(janela).getByRole('button', { name: /A fita ainda gira/ });
    expect(fita.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(fita);
    expect(aoMudar).toHaveBeenLastCalledWith([]);

    fireEvent.click(within(janela).getByRole('button', { name: /Trocaram a fita/ }));
    expect(aoMudar).toHaveBeenLastCalledWith([
      radio,
      { ...radio, infoId: 'inf_2', rotulo: 'Porão · Rádio · Trocaram a fita.' },
    ]);
  });

  it('a busca da janela filtra os grupos', async () => {
    montar([]);
    fireEvent.click(screen.getByRole('button', { name: /de 3 caminhos/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Ligar caminho' }));
    const janela = await screen.findByRole('dialog');
    fireEvent.change(within(janela).getByLabelText('Buscar'), { target: { value: 'bilhete' } });
    expect(within(janela).queryByRole('region', { name: 'Porão · Rádio' })).toBeNull();
    expect(within(janela).getByRole('region', { name: 'Pistas do caso' })).toBeDefined();
  });

  it('com 12 caminhos, não liga mais nenhum', () => {
    const doze = Array.from({ length: 12 }, (_, i) => ({
      ...bilhete,
      pistaId: `pst_x${String(i)}`,
    }));
    montar(doze, []);
    fireEvent.click(screen.getByRole('button', { name: /de 3 caminhos/ }));
    const ligar = screen.getByRole('button', { name: 'Ligar caminho' });
    expect((ligar as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('relógio no segredo', () => {
  it('o caminho de pista que um passo do relógio deixa diz de qual passo vem', () => {
    render(
      <CaminhosDoSegredo
        segredo={segredo([bilhete])}
        resolvidos={resolvidos}
        aoMudar={vi.fn()}
        carregarOpcoes={vi.fn()}
        relogios={[
          {
            id: 'rel_1',
            titulo: 'A Membrana afina',
            segmentos: 4,
            preenchidos: 0,
            passos: [
              { texto: '' },
              { texto: '' },
              { texto: '', pista: { pistaId: 'pst_1', rotulo: 'Bilhete' } },
            ],
          },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /de 3 caminhos/ }));
    expect(screen.getByRole('listitem').textContent).toContain(
      'Pista do caso: Bilhete · vem no passo 3 de A Membrana afina',
    );
  });
});
