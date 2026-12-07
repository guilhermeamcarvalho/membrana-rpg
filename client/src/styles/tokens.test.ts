/// <reference types="node" />
// Lê do disco: o Vitest entrega CSS vazio para imports `?raw`.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '..');
const ler = (caminho: string) => readFileSync(join(SRC, caminho), 'utf8');

const tokensCss = ler('styles/tokens.css');
const indexHtml = ler('../index.html');

// Todo arquivo de código e de estilo do client, como texto.
const fontes = Object.fromEntries(
  readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .map((arquivo) => arquivo.replaceAll('\\', '/'))
    .filter((arquivo) => /\.(css|ts|tsx)$/.test(arquivo))
    .map((arquivo) => [arquivo, ler(arquivo)]),
);

const HEX = /#[0-9a-f]{3,8}\b/i;

function token(nome: string): string {
  const achado = new RegExp(`--${nome}:\\s*(#[0-9a-f]{6})\\s*;`, 'i').exec(tokensCss);
  if (!achado?.[1]) throw new Error(`Token --${nome} não encontrado em tokens.css`);
  return achado[1];
}

/** Luminância relativa, como no WCAG 2. */
function luminancia(hex: string): number {
  const canais = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = canais.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function contraste(a: string, b: string): number {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return ((claro ?? 0) + 0.05) / ((escuro ?? 0) + 0.05);
}

describe('tokens.css', () => {
  it('é o único arquivo do client com cores hexadecimais', () => {
    const comHex = Object.entries(fontes)
      .filter(([arquivo]) => !arquivo.endsWith('/tokens.css') && !arquivo.endsWith('.test.ts'))
      .filter(([, texto]) => HEX.test(texto.replace(/&#\d+;/g, '')))
      .map(([arquivo]) => arquivo);

    expect(comHex).toEqual([]);
  });

  it.each([
    ['text', 'bg'],
    ['muted', 'bg'],
    ['muted', 'panel'],
    ['muted', 'panel-2'],
    ['red-soft', 'bg'],
    ['ink', 'paper'],
  ])('--%s sobre --%s passa 4,5:1', (frente, fundo) => {
    expect(contraste(token(frente), token(fundo))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('tema papel (RF-82)', () => {
  const bloco = /:root\[data-tema='papel'\]\s*\{([^}]*)\}/.exec(tokensCss)?.[1] ?? '';

  /** O valor do tema papel, ou o do tema escuro quando o papel não troca o token. */
  function tokenPapel(nome: string): string {
    const achado = new RegExp(`--${nome}:\\s*(#[0-9a-f]{6})\\s*;`, 'i').exec(bloco);
    return achado?.[1] ?? token(nome);
  }

  it('existe e é claro', () => {
    expect(bloco).toContain('color-scheme: light');
    expect(luminancia(tokenPapel('bg'))).toBeGreaterThan(0.6);
  });

  it.each([
    ['text', 'bg'],
    ['text', 'panel-3'],
    ['text-forte', 'panel-4'],
    ['muted', 'bg'],
    ['muted', 'panel'],
    ['muted', 'panel-2'],
    ['placeholder', 'field'],
    ['red-soft', 'bg'],
    ['gold', 'bg'],
    ['gold', 'panel'],
    ['green-hi', 'bg'],
    ['blue-hi', 'bg'],
    ['typed', 'panel'],
    ['ink', 'paper'],
  ])('--%s sobre --%s passa 4,5:1', (frente, fundo) => {
    expect(contraste(tokenPapel(frente), tokenPapel(fundo))).toBeGreaterThanOrEqual(4.5);
  });
});

describe('estilos de dados (RF-82)', () => {
  const expandirHex = (hex: string) =>
    hex.length === 4 ? `#${hex.slice(1).replace(/./g, (c) => c + c)}` : hex;

  function tokenNoBloco(bloco: string, nome: string): string {
    const achado = new RegExp(`--${nome}:\\s*(#[0-9a-f]{3,6})\\s*;`, 'i').exec(bloco);
    if (!achado?.[1]) throw new Error(`Token --${nome} não encontrado no bloco`);
    return expandirHex(achado[1]);
  }

  function tokenRaiz(nome: string): string {
    const achado = new RegExp(`--${nome}:\\s*(#[0-9a-f]{3,6})\\s*;`, 'i').exec(tokensCss);
    if (!achado?.[1]) throw new Error(`Token --${nome} não encontrado em tokens.css`);
    return expandirHex(achado[1]);
  }

  const blocoPapel = /:root\[data-tema='papel'\]\s*\{([^}]*)\}/.exec(tokensCss)?.[1] ?? '';
  function tokenPapelOuRaiz(nome: string): string {
    const achado = new RegExp(`--${nome}:\\s*(#[0-9a-f]{3,6})\\s*;`, 'i').exec(blocoPapel);
    return achado?.[1] ? expandirHex(achado[1]) : tokenRaiz(nome);
  }

  it.each([
    ['white', 'red'],
    ['panel-2', 'text'],
    ['panel-2', 'gold'],
  ])('clássico (--%s sobre --%s) passa 4,5:1 nos temas escuro e papel', (frente, fundo) => {
    expect(contraste(tokenRaiz(frente), tokenRaiz(fundo))).toBeGreaterThanOrEqual(4.5);
    expect(contraste(tokenPapelOuRaiz(frente), tokenPapelOuRaiz(fundo))).toBeGreaterThanOrEqual(
      4.5,
    );
  });

  it.each(['osso', 'obsidiana', 'membrana'])(
    '%s passa 4,5:1 em atributo, perícia e bônus',
    (estilo) => {
      const bloco =
        new RegExp(`\\[data-estilo-dados='${estilo}'\\]\\s*\\{([^}]*)\\}`).exec(tokensCss)?.[1] ??
        '';
      expect(bloco).not.toBe('');
      expect(
        contraste(tokenNoBloco(bloco, 'dado-atr-fg'), tokenNoBloco(bloco, 'dado-atr-bg')),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contraste(tokenNoBloco(bloco, 'dado-per-fg'), tokenNoBloco(bloco, 'dado-per-bg')),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contraste(tokenNoBloco(bloco, 'dado-bon-fg'), tokenNoBloco(bloco, 'dado-bon-bg')),
      ).toBeGreaterThanOrEqual(4.5);
    },
  );
});

describe('paletas de tokens no mapa', () => {
  const expandirHex = (hex: string) =>
    hex.length === 4 ? `#${hex.slice(1).replace(/./g, (c) => c + c)}` : hex;

  function tokenRaiz(nome: string): string {
    const achado = new RegExp(`--${nome}:\\s*(#[0-9a-f]{3,6})\\s*;`, 'i').exec(tokensCss);
    if (!achado?.[1]) throw new Error(`Token --${nome} não encontrado em tokens.css`);
    return expandirHex(achado[1]);
  }

  it.each(['rubi', 'cobalto', 'esmeralda', 'ambar', 'ametista', 'cobre', 'petroleo', 'bronze'])(
    '--white sobre --tok-%s-claro e --tok-%s-escuro passa 4,5:1',
    (paleta) => {
      const branco = tokenRaiz('white');
      expect(contraste(branco, tokenRaiz(`tok-${paleta}-claro`))).toBeGreaterThanOrEqual(4.5);
      expect(contraste(branco, tokenRaiz(`tok-${paleta}-escuro`))).toBeGreaterThanOrEqual(4.5);
    },
  );
});

describe('paletas de tokens no mapa', () => {
  const expandirHex = (hex: string) =>
    hex.length === 4 ? `#${hex.slice(1).replace(/./g, (c) => c + c)}` : hex;

  function tokenRaiz(nome: string): string {
    const achado = new RegExp(`--${nome}:\\s*(#[0-9a-f]{3,6})\\s*;`, 'i').exec(tokensCss);
    if (!achado?.[1]) throw new Error(`Token --${nome} não encontrado em tokens.css`);
    return expandirHex(achado[1]);
  }

  it.each(['rubi', 'cobalto', 'esmeralda', 'ambar', 'ametista', 'cobre', 'petroleo', 'bronze'])(
    '--white sobre --tok-%s-claro e --tok-%s-escuro passa 4,5:1',
    (paleta) => {
      const branco = tokenRaiz('white');
      expect(contraste(branco, tokenRaiz(`tok-${paleta}-claro`))).toBeGreaterThanOrEqual(4.5);
      expect(contraste(branco, tokenRaiz(`tok-${paleta}-escuro`))).toBeGreaterThanOrEqual(4.5);
    },
  );
});

describe('fontes', () => {
  const fontsCss = ler('styles/fonts.css');
  const faces = [...fontsCss.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(([, corpo = '']) => corpo);

  it('declara as quatro famílias, todas com font-display: swap', () => {
    const familias = faces.map((corpo) => /font-family:\s*'([^']+)'/.exec(corpo)?.[1]);
    expect(new Set(familias)).toEqual(
      new Set(['IM Fell English', 'IBM Plex Sans', 'Special Elite', 'Courier Prime']),
    );
    for (const corpo of faces) expect(corpo).toContain('font-display: swap');
  });

  it('cada arquivo de fonte existe em public/fonts', () => {
    const arquivos = faces.map((corpo) => /url\('\/fonts\/([^']+)'\)/.exec(corpo)?.[1] ?? '');
    for (const arquivo of arquivos) {
      expect(() => readFileSync(join(SRC, '../public/fonts', arquivo))).not.toThrow();
    }
  });

  it('não depende do Google: nenhuma chamada a fonts.googleapis ou gstatic', () => {
    const comGoogle = Object.entries({ 'index.html': indexHtml, ...fontes })
      .filter(([arquivo]) => !arquivo.endsWith('.test.ts'))
      .filter(([, texto]) => /fonts\.(googleapis|gstatic)\.com/.test(texto))
      .map(([arquivo]) => arquivo);
    expect(comGoogle).toEqual([]);
  });
});

describe('ícones', () => {
  it('nenhum emoji no client: ícone é sempre <Icon />', () => {
    const comEmoji = Object.entries(fontes)
      .filter(([, texto]) => /\p{Extended_Pictographic}/u.test(texto))
      .map(([arquivo]) => arquivo);
    expect(comEmoji).toEqual([]);
  });
});
