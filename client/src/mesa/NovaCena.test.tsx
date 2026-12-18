// Modal "+ Nova cena" (issue 229): validação antes de enviar, arrastar e soltar, nome automático
// que respeita o digitado e erros do servidor no campo certo.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { MapaDoCaso } from '@membrana/shared';
import { json, servidor } from '../teste/apoio.tsx';
import { NovaCena } from './NovaCena.tsx';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const RUA: MapaDoCaso = {
  id: 'map_rua',
  nome: 'Rua',
  imagem: 'mapa:porao',
  largura: 1000,
  altura: 800,
  grade: { celula: 50, deslocamentoX: 0, deslocamentoY: 0 },
  tipo: 'tatico',
  paiId: null,
  ativo: true,
  criadoEm: '2026-11-20T10:00:00Z',
};
const HOSPITAL: MapaDoCaso = { ...RUA, id: 'map_hosp', nome: 'Hospital', paiId: 'map_rua' };

function abrirModal(rotas: Parameters<typeof servidor>[0] = {}, paiInicial: string | null = null) {
  const chamadas = servidor(rotas);
  const aoCriar = vi.fn().mockResolvedValue(undefined);
  const aoFechar = vi.fn();
  render(
    <NovaCena
      campanhaId="cmp_1"
      cenas={[HOSPITAL, RUA]}
      paiInicial={paiInicial}
      aoCriar={aoCriar}
      aoFechar={aoFechar}
    />,
  );
  return { chamadas, aoCriar, aoFechar, modal: screen.getByRole('dialog', { name: 'Nova cena' }) };
}

const arquivo = (nome = 'porao.jpg') => new File(['x'], nome, { type: 'image/jpeg' });

describe('Nova cena', () => {
  it('sem imagem ou sem mapa pronto escolhido, não envia e diz o que falta', () => {
    const { modal, chamadas } = abrirModal();
    fireEvent.click(within(modal).getByRole('button', { name: 'Salvar no caso' }));
    expect(within(modal).getByText('Escolha uma imagem.')).toBeTruthy();
    fireEvent.click(within(modal).getByRole('tab', { name: 'Mapas prontos' }));
    fireEvent.click(within(modal).getByRole('button', { name: 'Salvar no caso' }));
    expect(within(modal).getByText('Escolha um dos mapas prontos.')).toBeTruthy();
    expect(chamadas.some((c) => c.metodo === 'POST')).toBe(false);
  });

  it('arrastar e soltar escolhe a imagem e sugere o nome', () => {
    const { modal } = abrirModal();
    fireEvent.drop(within(modal).getByRole('button', { name: /Arraste a imagem aqui/ }), {
      dataTransfer: { files: [arquivo('sala-de-espera.png')] },
    });
    expect(within(modal).getByText('sala-de-espera.png')).toBeTruthy();
    expect(within(modal).getByLabelText('Nome da cena')).toHaveProperty('value', 'sala-de-espera');
  });

  it('o nome digitado não é trocado ao escolher outro arquivo', () => {
    const { modal } = abrirModal();
    fireEvent.change(within(modal).getByLabelText('Nome da cena'), {
      target: { value: 'Necrotério' },
    });
    fireEvent.change(within(modal).getByLabelText('Arquivo do mapa'), {
      target: { files: [arquivo()] },
    });
    expect(within(modal).getByLabelText('Nome da cena')).toHaveProperty('value', 'Necrotério');
  });

  it('as cenas aparecem em árvore no seletor, com a de cima já escolhida pelo atalho', () => {
    const { modal } = abrirModal({}, 'map_hosp');
    const seletor = within(modal).getByLabelText<HTMLSelectElement>(
      'Dentro de qual cena? (opcional)',
    );
    expect([...seletor.options].map((o) => o.textContent)).toEqual([
      'Nenhuma: cena principal',
      'Rua',
      '— Hospital',
    ]);
    expect(seletor.value).toBe('map_hosp');
  });

  it('erro do servidor aparece no campo; o modal fica aberto', async () => {
    const { modal, aoCriar, aoFechar } = abrirModal({
      'POST /api/campanhas/cmp_1/mapas': json(400, {
        erro: {
          codigo: 'DADOS_INVALIDOS',
          mensagem: 'Confira os campos destacados.',
          campos: { paiId: 'Escolha uma cena deste caso.' },
        },
      }),
    });
    fireEvent.change(within(modal).getByLabelText('Arquivo do mapa'), {
      target: { files: [arquivo()] },
    });
    fireEvent.click(within(modal).getByRole('button', { name: 'Salvar no caso' }));
    expect(await within(modal).findByText('Escolha uma cena deste caso.')).toBeTruthy();
    expect(aoCriar).not.toHaveBeenCalled();
    expect(aoFechar).not.toHaveBeenCalled();
  });

  it('salvar e ir para a mesa avisa quem abriu com o pedido de trocar a mesa', async () => {
    const novo = { ...RUA, id: 'map_novo', nome: 'porao', ativo: false };
    const { modal, aoCriar, aoFechar } = abrirModal({
      'POST /api/campanhas/cmp_1/mapas': json(201, { mapa: novo }),
    });
    fireEvent.change(within(modal).getByLabelText('Arquivo do mapa'), {
      target: { files: [arquivo()] },
    });
    fireEvent.click(within(modal).getByRole('button', { name: 'Salvar e ir para a mesa' }));
    await waitFor(() => {
      expect(aoCriar).toHaveBeenCalledWith(novo, true);
    });
    expect(aoFechar).toHaveBeenCalled();
  });

  it('dentro de outra cena, oferece a passagem na cena pai, marcada; desmarcada, não pede', async () => {
    const novo = { ...RUA, id: 'map_novo', nome: 'Porão', ativo: false };
    const rota = { 'POST /api/campanhas/cmp_1/mapas/prontos': json(201, { mapa: novo }) };
    const caixa = 'Criar passagem na cena pai apontando para esta cena';

    const semPai = abrirModal(rota);
    expect(within(semPai.modal).queryByLabelText(caixa)).toBeNull();
    cleanup();

    const { modal, chamadas, aoCriar } = abrirModal(rota, 'map_hosp');
    expect(within(modal).getByLabelText<HTMLInputElement>(caixa).checked).toBe(true);
    fireEvent.click(within(modal).getByRole('tab', { name: 'Mapas prontos' }));
    fireEvent.click(within(modal).getAllByRole('button', { pressed: false })[0] as HTMLElement);
    fireEvent.change(within(modal).getByLabelText('Ambiente sonoro (opcional)'), {
      target: { value: 'amb:chuva' },
    });
    fireEvent.click(within(modal).getByRole('button', { name: 'Salvar no caso' }));
    await waitFor(() => {
      expect(aoCriar).toHaveBeenCalled();
    });
    expect(chamadas.find((c) => c.metodo === 'POST')?.corpo).toMatchObject({
      paiId: 'map_hosp',
      passagemNoPai: true,
      ambiente: 'amb:chuva',
    });

    cleanup();
    const outra = abrirModal(rota, 'map_hosp');
    fireEvent.click(within(outra.modal).getByLabelText(caixa));
    fireEvent.click(within(outra.modal).getByRole('tab', { name: 'Mapas prontos' }));
    fireEvent.click(
      within(outra.modal).getAllByRole('button', { pressed: false })[0] as HTMLElement,
    );
    fireEvent.click(within(outra.modal).getByRole('button', { name: 'Salvar no caso' }));
    await waitFor(() => {
      expect(outra.aoCriar).toHaveBeenCalled();
    });
    const corpo = outra.chamadas.find((c) => c.metodo === 'POST')?.corpo;
    expect(corpo).toMatchObject({ paiId: 'map_hosp' });
    expect(corpo).not.toHaveProperty('passagemNoPai');
  });
});
