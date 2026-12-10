import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { MapaNaMesa, TokenNaMesa, VisaoDaMesa } from '@membrana/shared';
import { useDesfazer } from './useDesfazer.ts';

const token = (x: number) =>
  ({ id: 'tok_z', nome: 'Zumbi', x, y: 100, tamanho: 1, oculto: false }) as TokenNaMesa;

const visao = (x: number, mapaId = 'map_1') =>
  ({
    mapa: { id: mapaId, largura: 1000, altura: 800 } as MapaNaMesa,
    tokens: [token(x)],
    props: [],
    breu: [],
  }) as unknown as VisaoDaMesa;

describe('useDesfazer (issue 244)', () => {
  it('empilha só o que o servidor aceitou e desfaz com o comando inverso', async () => {
    const enviar = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, motivo: 'Não é o seu turno.' })
      .mockResolvedValue({ ok: true });
    const { result, rerender } = renderHook(({ v }) => useDesfazer(v, enviar), {
      initialProps: { v: visao(100) },
    });

    await act(() =>
      result.current.enviar({ type: 'token.move', tokenId: 'tok_z', x: 300, y: 100 }),
    );
    expect(result.current.podeDesfazer).toBe(false);

    await act(() =>
      result.current.enviar({ type: 'token.move', tokenId: 'tok_z', x: 300, y: 100 }),
    );
    expect(result.current.podeDesfazer).toBe(true);

    rerender({ v: visao(300) });
    let resultado;
    await act(async () => {
      resultado = await result.current.desfazer();
    });
    expect(enviar).toHaveBeenLastCalledWith({
      type: 'token.move',
      tokenId: 'tok_z',
      x: 100,
      y: 100,
    });
    expect(resultado).toEqual({ ok: true, texto: 'Desfeito: movimento de Zumbi' });
    // O desfazer não entra na pilha: não há "refazer" acidental.
    expect(result.current.podeDesfazer).toBe(false);
  });

  it('o que mudou depois não desfaz, e sai da pilha', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    const { result, rerender } = renderHook(({ v }) => useDesfazer(v, enviar), {
      initialProps: { v: visao(100) },
    });
    await act(() =>
      result.current.enviar({ type: 'token.move', tokenId: 'tok_z', x: 300, y: 100 }),
    );
    rerender({ v: visao(700) });
    let resultado;
    await act(async () => {
      resultado = await result.current.desfazer();
    });
    expect(resultado).toEqual({ ok: false, texto: 'Zumbi mudou depois: não dá para desfazer.' });
    expect(enviar).toHaveBeenCalledTimes(1);
    expect(result.current.podeDesfazer).toBe(false);
  });

  it('trocar de mapa esvazia a pilha; pilha vazia avisa', async () => {
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    const { result, rerender } = renderHook(({ v }) => useDesfazer(v, enviar), {
      initialProps: { v: visao(100) },
    });
    await act(() =>
      result.current.enviar({ type: 'token.move', tokenId: 'tok_z', x: 300, y: 100 }),
    );
    rerender({ v: visao(300, 'map_2') });
    expect(result.current.podeDesfazer).toBe(false);
    let resultado;
    await act(async () => {
      resultado = await result.current.desfazer();
    });
    expect(resultado).toEqual({ ok: false, texto: 'Nada para desfazer.' });
  });
});
