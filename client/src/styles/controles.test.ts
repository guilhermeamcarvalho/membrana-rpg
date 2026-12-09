/// <reference types="node" />
// Controles nativos sem estilo: o navegador desenha do próprio jeito (caixa branca, lista do sistema).
// Estes testes barram o que já escapou uma vez: select e textarea crus fora da biblioteca, campo cru
// com classe que nenhum CSS define e token `var(--…)` que não existe.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = join(import.meta.dirname, '..');

const arquivos = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .map((arquivo) => arquivo.replaceAll('\\', '/'))
  .filter((arquivo) => /\.(css|ts|tsx)$/.test(arquivo) && !/\.test\.tsx?$/.test(arquivo));
const fontes = Object.fromEntries(
  arquivos.map((arquivo) => [arquivo, readFileSync(join(SRC, arquivo), 'utf8')]),
);
const componentes = Object.entries(fontes).filter(([arquivo]) => arquivo.endsWith('.tsx'));
const todoCss = Object.entries(fontes)
  .filter(([arquivo]) => arquivo.endsWith('.css'))
  .map(([, texto]) => texto)
  .join('\n');

/** As tags JSX `<tag ...>` de um arquivo, com a linha e os atributos. */
function tags(texto: string, tag: string) {
  return [...texto.matchAll(new RegExp(`<${tag}\\b([^>]*?)/?>`, 'gs'))].map((m) => ({
    linha: texto.slice(0, m.index).split('\n').length,
    atributos: m[1] ?? '',
  }));
}

describe('controles nativos', () => {
  it('select e textarea só pela biblioteca (Select e Textarea já vêm estilizados)', () => {
    const crus = componentes
      .filter(([arquivo]) => !arquivo.startsWith('ui/'))
      .flatMap(([arquivo, texto]) =>
        ['select', 'textarea'].flatMap((tag) =>
          tags(texto, tag).map(({ linha }) => `${arquivo}:${String(linha)} <${tag}>`),
        ),
      );
    expect(crus).toEqual([]);
  });

  it('campo cru de texto ou número usa só classes que algum CSS define', () => {
    // Marcar, escolher, régua e arquivo têm estilo global em controles.css; os outros dependem da classe.
    const comEstiloGlobal = /type=["{']?(checkbox|radio|range|file|hidden)/;
    const semEstilo = componentes.flatMap(([arquivo, texto]) =>
      tags(texto, 'input')
        .filter(({ atributos }) => !comEstiloGlobal.test(atributos))
        .flatMap(({ linha, atributos }) => {
          const classes = /className="([^"]*)"/.exec(atributos)?.[1];
          if (classes === undefined) {
            // Sem classe nenhuma: só vale dentro da biblioteca, que põe a classe por variável.
            return arquivo.startsWith('ui/') ? [] : [`${arquivo}:${String(linha)} sem classe`];
          }
          return classes
            .split(/\s+/)
            .filter((classe) => classe && !new RegExp(`\\.${classe}\\b`).test(todoCss))
            .map((classe) => `${arquivo}:${String(linha)} .${classe}`);
        }),
    );
    expect(semEstilo).toEqual([]);
  });
});

describe('tokens', () => {
  it('todo var(--…) sem valor reserva está definido em algum lugar', () => {
    const definidos = new Set<string>();
    for (const texto of Object.values(fontes)) {
      // Em CSS (`--x: …`) e em estilo inline do React (`'--x': …`).
      for (const m of texto.matchAll(/['"`]?(--[\w-]+)['"`]?\s*:/g)) definidos.add(m[1] ?? '');
    }
    const soltos = Object.entries(fontes).flatMap(([arquivo, texto]) =>
      texto.split('\n').flatMap((linha, i) =>
        [...linha.matchAll(/var\((--[\w-]+)\s*\)/g)]
          .map((m) => m[1] ?? '')
          .filter((nome) => !definidos.has(nome))
          .map((nome) => `${arquivo}:${String(i + 1)} ${nome}`),
      ),
    );
    expect(soltos).toEqual([]);
  });
});
