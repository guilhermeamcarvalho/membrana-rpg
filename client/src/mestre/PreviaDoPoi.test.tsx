import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../ui/index.ts';
import { PreviaDoPoi, textoDaPrevia, type DadosDaPrevia } from './PreviaDoPoi.tsx';

afterEach(cleanup);

const completo: DadosDaPrevia = {
  numero: 3,
  nome: 'Mesa de som',
  sala: 'Estúdio A',
  descricao: 'Uma mesa coberta de poeira, com um fader solto.',
  contextoMestre: 'O fader 3 esconde a fita da última transmissão.',
  pericias: [{ periciaId: 'percepcao' }, { periciaId: 'tecnologia' }, { periciaId: 'ocultismo' }],
  informacoes: [
    {
      id: 'i2',
      periciaId: 'percepcao',
      nivel: 12,
      texto: 'Há sangue seco no fader 3.',
      descoberta: false,
    },
    {
      id: 'i1',
      periciaId: 'percepcao',
      nivel: 6,
      texto: 'Alguém mexeu aqui há pouco.',
      descoberta: true,
    },
    {
      id: 'i3',
      periciaId: 'tecnologia',
      nivel: 10,
      texto: 'A mesa ainda grava.',
      descoberta: false,
    },
  ],
  desafio: {
    tipo: 'tranca',
    tranca: {
      dados: { quantidade: 2, faces: 6 },
      tentativasMaximas: 8,
      arrombar: { dt: 12, pa: 15 },
    },
  },
};

const vazio: DadosDaPrevia = {
  numero: 1,
  nome: 'Armário',
  sala: null,
  descricao: '',
  contextoMestre: '',
  pericias: [],
  informacoes: [],
  desafio: null,
};

function renderizar(dados: DadosDaPrevia) {
  return render(
    <ToastProvider>
      <PreviaDoPoi dados={dados} />
    </ToastProvider>,
  );
}

describe('PreviaDoPoi', () => {
  it('mostra cabeçalho, quadro de perícias por DT, tranca e contexto do mestre', () => {
    renderizar(completo);
    const previa = screen.getByRole('region', { name: 'Prévia do ponto no formato do livro' });
    expect(within(previa).getByRole('heading', { name: '3 Mesa de som' })).toBeTruthy();
    expect(within(previa).getByText('Estúdio A')).toBeTruthy();
    expect(within(previa).getByText(completo.descricao)).toBeTruthy();

    const linhas = within(previa).getAllByRole('row').slice(1);
    expect(linhas.map((l) => l.textContent)).toEqual([
      'Percepção6Alguém mexeu aqui há pouco.',
      '12Há sangue seco no fader 3.',
      'Tecnologia10A mesa ainda grava.',
      'Ocultismo–Nada a descobrir',
    ]);

    expect(
      within(previa).getByText(/Destrancar 2d6 · 8 tentativas · Arrombar DT 12, 15 PA/),
    ).toBeTruthy();
    expect(within(previa).getByText('Só para o mestre')).toBeTruthy();
    expect(within(previa).getByText(completo.contextoMestre)).toBeTruthy();
  });

  it('não mostra blocos vazios', () => {
    renderizar(vazio);
    const previa = screen.getByRole('region', { name: 'Prévia do ponto no formato do livro' });
    expect(within(previa).queryByRole('table')).toBeNull();
    expect(within(previa).queryByText('Só para o mestre')).toBeNull();
    expect(within(previa).queryByText(/Tranca|Desafio/)).toBeNull();
    expect(within(previa).getByRole('heading', { name: '1 Armário' })).toBeTruthy();
  });

  it('mostra desafio simples com a DT', () => {
    renderizar({
      ...vazio,
      desafio: { tipo: 'Escalada', descricao: 'A parede está úmida.', dt: 14 },
    });
    expect(screen.getByText('Escalada (DT 14): A parede está úmida.')).toBeTruthy();
  });

  it('gera o texto corrido para copiar, sem blocos vazios', () => {
    expect(textoDaPrevia(completo)).toBe(
      [
        '3. Mesa de som (Estúdio A)',
        '',
        completo.descricao,
        '',
        'Perícias',
        '- Percepção DT 6: Alguém mexeu aqui há pouco.',
        '- Percepção DT 12: Há sangue seco no fader 3.',
        '- Tecnologia DT 10: A mesa ainda grava.',
        '- Ocultismo: nada a descobrir',
        '',
        'Tranca: Destrancar 2d6 · 8 tentativas · Arrombar DT 12, 15 PA',
        '',
        'Só para o mestre',
        completo.contextoMestre,
      ].join('\n'),
    );
    expect(textoDaPrevia(vazio)).toBe('1. Armário');
  });

  it('copia o texto para a área de transferência', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    renderizar(vazio);
    fireEvent.click(screen.getByRole('button', { name: 'Copiar texto' }));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('1. Armário');
    });
    expect(await screen.findByText('Ponto copiado')).toBeTruthy();
  });
});
