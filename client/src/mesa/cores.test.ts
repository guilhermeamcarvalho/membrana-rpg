import { afterEach, describe, expect, it } from 'vitest';
import { cores } from './cores.ts';

const raiz = document.documentElement;

afterEach(() => {
  delete raiz.dataset['tema'];
  raiz.removeAttribute('style');
});

describe('cores do canvas', () => {
  it('lê de novo ao trocar o tema: as etiquetas sobre o mapa seguem o escuro ou o papel', () => {
    raiz.style.setProperty('--bg', 'fundo-escuro');
    raiz.style.setProperty('--text', 'texto-claro');
    expect(cores().text).toBe('texto-claro');

    // Mesmo tema: fica a leitura guardada.
    raiz.style.setProperty('--text', 'mudou-sem-trocar-tema');
    expect(cores().text).toBe('texto-claro');

    raiz.dataset['tema'] = 'papel';
    raiz.style.setProperty('--bg', 'fundo-papel');
    raiz.style.setProperty('--text', 'tinta');
    expect(cores().text).toBe('tinta');
    expect(cores().bg).toBe('fundo-papel');
  });

  it('lê os dois traços da grade (linha clara e sombra de contraste)', () => {
    raiz.style.setProperty('--bg', 'fundo');
    raiz.style.setProperty('--map-grid', 'linha-clara');
    raiz.style.setProperty('--map-grid-sombra', 'sombra-escura');
    expect(cores()['map-grid']).toBe('linha-clara');
    expect(cores()['map-grid-sombra']).toBe('sombra-escura');
  });
});
