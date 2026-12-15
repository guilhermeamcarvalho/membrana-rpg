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

  const paletas = ['laranja', 'amarelo', 'verde', 'ciano', 'azul', 'roxo', 'rosa'];

  it.each(paletas)('--white sobre --tok-%s-fundo passa 4,5:1', (paleta) => {
    expect(contraste(tokenRaiz('white'), tokenRaiz(`tok-${paleta}-fundo`))).toBeGreaterThanOrEqual(
      4.5,
    );
  });

  it.each(paletas)('--tok-%s-anel se destaca do chão do mapa (3:1)', (paleta) => {
    expect(
      contraste(tokenRaiz(`tok-${paleta}-anel`), tokenRaiz('map-floor')),
    ).toBeGreaterThanOrEqual(3);
  });

  // Distância perceptual no OKLab: cores com mais de ~0,08 de distância se distinguem lado a lado.
  function oklab(hex: string): [number, number, number] {
    const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  }
  const distancia = (a: string, b: string) => {
    const [x, y] = [oklab(a), oklab(b)];
    return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
  };

  it('as cores dos tokens se distinguem entre si (aros a 0,08 e fundos a 0,04 no OKLab)', () => {
    for (const [i, a] of paletas.entries()) {
      for (const b of paletas.slice(i + 1)) {
        expect(
          distancia(tokenRaiz(`tok-${a}-anel`), tokenRaiz(`tok-${b}-anel`)),
          `${a} × ${b}`,
        ).toBeGreaterThanOrEqual(0.08);
        expect(
          distancia(tokenRaiz(`tok-${a}-fundo`), tokenRaiz(`tok-${b}-fundo`)),
          `${a} × ${b}`,
        ).toBeGreaterThanOrEqual(0.04);
      }
    }
  });

  it('cada cor de token é de um matiz diferente (28° ou mais entre aros na roda do OKLab)', () => {
    const matiz = (hex: string) => {
      const [, a, b] = oklab(hex);
      return ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
    };
    for (const [i, a] of paletas.entries()) {
      for (const b of paletas.slice(i + 1)) {
        const diferenca = Math.abs(
          matiz(tokenRaiz(`tok-${a}-anel`)) - matiz(tokenRaiz(`tok-${b}-anel`)),
        );
        expect(Math.min(diferenca, 360 - diferenca), `${a} × ${b}`).toBeGreaterThanOrEqual(28);
      }
    }
  });

  it('a cor padrão de NPC e ameaça é legível e não se confunde com a de nenhum personagem', () => {
    expect(contraste(tokenRaiz('white'), tokenRaiz('tok-npc-fundo'))).toBeGreaterThanOrEqual(4.5);
    expect(contraste(tokenRaiz('tok-npc-anel'), tokenRaiz('map-floor'))).toBeGreaterThanOrEqual(3);
    for (const paleta of paletas) {
      expect(
        distancia(tokenRaiz('tok-npc-anel'), tokenRaiz(`tok-${paleta}-anel`)),
        paleta,
      ).toBeGreaterThanOrEqual(0.07);
    }
    for (const reservada of ['red-hi', 'gold', 'map-ouro']) {
      expect(
        distancia(tokenRaiz('tok-npc-anel'), tokenRaiz(reservada)),
        reservada,
      ).toBeGreaterThanOrEqual(0.12);
    }
  });

  it.each(paletas)(
    '--tok-%s-anel não se confunde com as cores que já dizem algo na mesa',
    (paleta) => {
      const anel = tokenRaiz(`tok-${paleta}-anel`);
      // Vermelho (meu token, seleção, crítico) e dourado (turno, oculto) ficam fora dos tokens.
      for (const reservada of ['red-hi', 'gold', 'map-ouro']) {
        expect(distancia(anel, tokenRaiz(reservada)), reservada).toBeGreaterThanOrEqual(0.12);
      }
      // Verde e azul podem aparecer, mas nunca no tom da vida, do PD, da passagem ou do ponto
      // já investigado.
      for (const vizinha of ['green', 'blue', 'map-passagem', 'map-poi-descoberto']) {
        expect(distancia(anel, tokenRaiz(vizinha)), vizinha).toBeGreaterThanOrEqual(0.07);
      }
    },
  );

  it('nenhuma cor de token se repete, nem entre si nem com outra cor do site', () => {
    const raiz = /:root\s*\{([^}]*)\}/.exec(tokensCss)?.[1] ?? '';
    const todas = [...raiz.matchAll(/--([\w-]+):\s*(#[0-9a-f]{3,6})\s*;/gi)].map(
      ([, nome = '', hex = '']) => ({ nome, hex: expandirHex(hex.toLowerCase()) }),
    );
    const doToken = todas.filter((c) => c.nome.startsWith('tok-'));
    // As paletas dos personagens e a cor padrão de NPC e ameaça.
    expect(doToken).toHaveLength(paletas.length * 2 + 2);
    for (const cor of doToken) {
      expect(todas.filter((c) => c.hex === cor.hex).map((c) => c.nome)).toEqual([cor.nome]);
    }
  });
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
