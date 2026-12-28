import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { BuscaDoEscudo } from './BuscaDoEscudo.tsx';
import type { ResultadoDaBusca, TipoDaBusca } from './busca.ts';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

const resultado = (
  id: string,
  titulo: string,
  grupo: string,
  tipo: TipoDaBusca = 'sala',
  naMesa = false,
): ResultadoDaBusca => ({
  id,
  tipo,
  titulo,
  grupo,
  naMesa,
  palavras: '',
  alvo: { chave: `${tipo}:${id}`, card: 'escudo-salas', cena: 'map_1' },
});

const RESULTADOS: ResultadoDaBusca[] = [
  ...['Cabine', 'Corredor', 'Copa', 'Camarim', 'Cozinha', 'Cofre', 'Coxia'].map((nome, i) =>
    resultado(`rom_${String(i)}`, nome, 'Cena · Estúdio', 'sala', true),
  ),
  resultado('poi_1', 'Caldeira com um nome muito comprido', 'Cena · Porão', 'poi'),
  resultado('amc_1', 'Vulto', 'Ameaças e NPCs', 'npc'),
];

function abrir() {
  const aoEscolher = vi.fn();
  const onClose = vi.fn();
  render(
    <BuscaDoEscudo
      open
      onClose={onClose}
      campanhaId="cmp_1"
      montarResultados={() => RESULTADOS}
      aoEscolher={aoEscolher}
    />,
  );
  return { aoEscolher, onClose };
}

const campo = () => screen.getByRole('combobox', { name: 'Buscar no Escudo' });
const opcoes = () => screen.queryAllByRole('option').map((o) => o.textContent);
const ativa = () =>
  screen.queryAllByRole('option').find((o) => o.getAttribute('aria-selected') === 'true')
    ?.textContent;

describe('Buscar no Escudo', () => {
  it('vazia, mostra só os filtros e a dica; nada da lista', () => {
    abrir();
    const filtros = screen.getByRole('group', { name: 'Filtrar por tipo' });
    expect(
      within(filtros)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Salas', 'Pontos', 'Pistas', 'NPCs', 'Segredos', 'Relógios', 'Regras', 'Itens']);
    expect(opcoes()).toEqual([]);
    expect(
      screen.getByText('Digite para buscar em todas as cenas do caso, ou escolha um tipo.'),
    ).toBeDefined();
  });

  it('cada linha tem o título e a pill do tipo; o grupo da mesa diz "na mesa"', () => {
    abrir();
    fireEvent.change(campo(), { target: { value: 'caldeira' } });
    const linha = screen.getByRole('option');
    expect(linha.querySelector('.busca-escudo-titulo')?.textContent).toBe(
      'Caldeira com um nome muito comprido',
    );
    expect(linha.querySelector('.busca-escudo-pill')?.textContent).toBe('Ponto');

    fireEvent.change(campo(), { target: { value: 'cabine' } });
    expect(screen.getByRole('group', { name: 'Cena · Estúdio (na mesa)' })).toBeDefined();
  });

  it('um filtro mostra a lista do tipo, até 5 por grupo, e "Mostrar mais" abre o resto', () => {
    abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Salas' }));
    expect(screen.getByRole('button', { name: 'Salas' }).getAttribute('aria-pressed')).toBe('true');
    expect(opcoes()).toEqual([
      'CabineSala',
      'CorredorSala',
      'CopaSala',
      'CamarimSala',
      'CozinhaSala',
      'Mostrar mais 2',
    ]);
    fireEvent.click(screen.getByRole('option', { name: 'Mostrar mais 2' }));
    expect(opcoes()).toHaveLength(7);

    // Clicar de novo no filtro ativo tira o filtro: volta ao começo.
    fireEvent.click(screen.getByRole('button', { name: 'Salas' }));
    expect(opcoes()).toEqual([]);
  });

  it('↑/↓ andam pelas linhas (e dão a volta), Enter no "Mostrar mais" abre o grupo', () => {
    abrir();
    fireEvent.change(campo(), { target: { value: 'c' } });
    expect(ativa()).toBe('CabineSala');
    fireEvent.keyDown(campo(), { key: 'ArrowUp' });
    expect(ativa()).toBe('VultoNPC');
    fireEvent.keyDown(campo(), { key: 'ArrowDown' });
    expect(ativa()).toBe('CabineSala');
    for (let i = 0; i < 5; i += 1) fireEvent.keyDown(campo(), { key: 'ArrowDown' });
    expect(ativa()).toBe('Mostrar mais 2');
    fireEvent.keyDown(campo(), { key: 'Enter' });
    expect(ativa()).toBe('CofreSala');
  });

  it('Enter abre o resultado, fecha a janela e o guarda nos recentes', () => {
    const { aoEscolher, onClose } = abrir();
    fireEvent.change(campo(), { target: { value: 'vulto' } });
    fireEvent.keyDown(campo(), { key: 'Enter' });
    expect(onClose).toHaveBeenCalled();
    expect(aoEscolher).toHaveBeenCalledWith({
      chave: 'npc:amc_1',
      card: 'escudo-salas',
      cena: 'map_1',
    });

    // Na próxima vez, a busca vazia mostra o recente (e só ele).
    cleanup();
    abrir();
    expect(screen.getByRole('group', { name: 'Recentes' })).toBeDefined();
    expect(opcoes()).toEqual(['VultoNPC']);
  });
});
