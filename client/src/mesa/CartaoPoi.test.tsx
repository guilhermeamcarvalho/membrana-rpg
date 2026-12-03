import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { fichaDoDavi, type PoiParaJogador } from '@membrana/shared';
import { ToastProvider } from '../ui/index.ts';
import { CartaoPoi } from './CartaoPoi.tsx';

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

describe('CartaoPoi (issue 194)', () => {
  it('mostra o dado do jogador, avisa quando a perícia está esgotada e agrupa descobertas por perícia', () => {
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

    // Pesquisa está esgotada -> exibe o aviso de que examinar vai falhar e custar 1 PD.
    expect(
      screen.getByText(
        /Nada mais a descobrir com esta perícia — examinar vai falhar e custar 1 PD/i,
      ),
    ).toBeTruthy();

    // Trocar para Percepção (que ainda tem pendência) remove o aviso e atualiza o botão Investigar.
    fireEvent.click(screen.getByRole('radio', { name: 'Percepção · d8' }));
    expect(screen.queryByText(/Nada mais a descobrir com esta perícia/i)).toBeNull();
    expect(screen.getByText(/Percepção \(d8\) · libera até DT 8 sem rolar/)).toBeTruthy();

    // Clicar em Investigar envia a perícia escolhida.
    fireEvent.click(screen.getByRole('button', { name: /Investigar/ }));
    expect(enviar).toHaveBeenCalledWith({
      type: 'poi.investigate',
      poiId: 'poi_1',
      modo: 'investigar',
      periciaId: 'percepcao',
      personagemId: 'chr_davi',
    });

    // Informações descobertas aparecem agrupadas por perícia; a oculta fica como tarja.
    expect(screen.getByLabelText('Descobertas de Pesquisa').textContent).toContain(
      'Registro de 1998.',
    );
    expect(screen.getByLabelText('Descobertas de Percepção').textContent).toContain(
      'Marca de cinza.',
    );
    expect(screen.getByLabelText('Informação oculta').textContent).toContain(
      'informação escondida',
    );
  });
});
