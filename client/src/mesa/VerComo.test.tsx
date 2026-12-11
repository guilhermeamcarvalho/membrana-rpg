import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { estadoVazioDaMesa, projetarEstado, type VisaoDaMesa } from '@membrana/shared';
import {
  alvosParaVerComo,
  FaixaVerComo,
  projetarVisaoComoJogador,
  MenuDaVisao,
} from './VerComo.tsx';

afterEach(cleanup);

const VISAO_MESTRE: VisaoDaMesa = {
  ...estadoVazioDaMesa(),
  papel: 'mestre',
  mapa: {
    id: 'map_1',
    nome: 'Rádio',
    imagem: `${'a'.repeat(64)}.webp`,
    largura: 1000,
    altura: 800,
    grade: { celula: 50, deslocamentoX: 0, deslocamentoY: 0 },
  },
  tokens: [
    {
      id: 'tok_davi',
      nome: 'Davi',
      x: 100,
      y: 100,
      tamanho: 1,
      donoId: 'usr_davi',
      personagemId: 'chr_davi',
      oculto: false,
      imagem: null,
    },
    {
      id: 'tok_oculto',
      nome: 'Vulto',
      x: 200,
      y: 200,
      tamanho: 1,
      donoId: null,
      personagemId: null,
      oculto: true,
      imagem: null,
    },
  ],
  salas: [
    {
      id: 'sal_1',
      nome: 'Porão',
      area: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
      ],
      notasMestre: 'Segredo do porão',
    },
  ],
  pois: [
    {
      id: 'poi_1',
      salaId: 'sal_1',
      numero: 1,
      nome: 'Porta',
      descricao: 'Trancada',
      x: 50,
      y: 50,
      pericias: [],
      informacoes: [],
      desafio: { tipo: 'nenhum', descricao: '' },
      contextoMestre: 'Só o mestre vê',
    },
  ],
  pistas: [],
  inventario: [],
};

describe('Ver como jogador (#97)', () => {
  it('usa a mesma projetarEstado do servidor, ocultando tokens secretos, salas e contextoMestre', () => {
    const alvo = { donoId: 'usr_davi', personagemId: 'chr_davi', nome: 'Davi' };
    const visaoJogador = projetarVisaoComoJogador(VISAO_MESTRE, alvo);

    expect(visaoJogador.papel).toBe('jogador');
    expect(visaoJogador.tokens.map((t) => t.id)).toEqual(['tok_davi']);
    expect(visaoJogador.salas).toBeUndefined();
    expect('contextoMestre' in (visaoJogador.pois[0] ?? {})).toBe(false);

    // Deve bater exatamente com projetarEstado direta.
    const direta = projetarEstado(
      { id: 'usr_davi', papel: 'jogador', personagemId: 'chr_davi' },
      {
        mapa: VISAO_MESTRE.mapa,
        tokens: VISAO_MESTRE.tokens,
        props: VISAO_MESTRE.props,
        breu: VISAO_MESTRE.breu,
        nevoa: VISAO_MESTRE.nevoa,
        nevoaAreas: [],
        salas: VISAO_MESTRE.salas ?? [],
        pois: VISAO_MESTRE.pois as never,
        passagens: [],
        pistas: [],
        comAlguem: [],
        trilha: null,
        combate: null,
        guia: '',
        escudo: '',
      },
    );
    expect(visaoJogador).toEqual(direta);
  });

  it('menu "Visão: Mestre ▾" escolhe o jogador e liga o Modo Foco; faixa "Vendo como Davi" com saída', () => {
    const alvos = alvosParaVerComo(
      [{ id: 'usr_davi', nome: 'Davi Rocha', papel: 'jogador' }],
      [{ id: 'chr_davi', donoId: 'usr_davi', nome: 'Davi Rocha', perfil: 'executor' }],
    );
    const aoEscolher = vi.fn();
    const aoAlternar = vi.fn();
    render(
      <MenuDaVisao
        mestre
        alvos={alvos}
        atual={null}
        aoEscolher={aoEscolher}
        foco={{ ligado: false, aoAlternar }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Visão: Mestre' }));
    const menu = screen.getByRole('menu', { name: 'Visão da mesa' });
    expect(
      within(menu).getByRole('menuitemradio', { name: 'Mestre' }).getAttribute('aria-checked'),
    ).toBe('true');
    fireEvent.click(within(menu).getByRole('menuitemradio', { name: 'Davi' }));
    expect(aoEscolher).toHaveBeenCalledWith(alvos[0]);
    expect(screen.queryByRole('menu')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Visão: Mestre' }));
    fireEvent.click(screen.getByRole('menuitemcheckbox', { name: /Modo Foco/ }));
    expect(aoAlternar).toHaveBeenCalledTimes(1);

    const aoSair = vi.fn();
    render(<FaixaVerComo nome="Davi" aoSair={aoSair} />);
    expect(screen.getByText('Vendo como Davi')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao mestre' }));
    expect(aoSair).toHaveBeenCalledTimes(1);
  });
});
