// #123 [D.3] Exemplos de regras usados como testes: lê a tabela de exemplos de
// `docs/regras-do-jogo.md` e executa o motor de regras com os mesmos números. Mudar um número no
// documento sem atualizar a regra (ou vice-versa) quebra este teste na hora.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  atributoDaPericia,
  dadoEfetivo,
  faces,
  fichaDoDavi,
  gastarImpetoNoAtributo,
  testarPericia,
  type PericiaOp2,
  type Rng,
} from '@membrana/shared';
import { describe, expect, it } from 'vitest';

interface ExemploDaDoc {
  nome: string;
  periciaId: PericiaOp2;
  dt: number;
  impeto: boolean;
  habilidades: string[];
  rolagens: number[];
  falhaCritica: { d8: number; d4?: number } | null;
  total: number;
  ra: number;
  rb: number;
  veredito: string;
  pvFinal: number;
  impetoFinal: number;
}

const CAMINHO_DOC = join(import.meta.dirname, '../../docs/regras-do-jogo.md');
const TEXTO_DOC = readFileSync(CAMINHO_DOC, 'utf8');

function lerTabelaDeExemplos(markdown: string): ExemploDaDoc[] {
  const marcador = '### Tabela de conferência dos exemplos';
  const inicio = markdown.indexOf(marcador);
  if (inicio < 0) throw new Error(`Seção "${marcador}" não encontrada em docs/regras-do-jogo.md`);

  const resto = markdown.slice(inicio + marcador.length);
  const proxSecao = resto.search(/\r?\n## /);
  const bloco = proxSecao >= 0 ? resto.slice(0, proxSecao) : resto;
  const linhas = bloco
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith('|'));

  // Pula cabeçalho e separador (`| --- |`).
  return linhas.slice(2).map((linha) => {
    const celulas = linha
      .slice(1, -1)
      .split('|')
      .map((c) => c.trim());
    const [
      nome = '',
      pericia = '',
      dt = '',
      extras = '',
      rolagens = '',
      falha = '',
      total = '',
      ra = '',
      rb = '',
      veredito = '',
      pvFinal = '',
      impetoFinal = '',
    ] = celulas;

    const listaExtras =
      extras === '-'
        ? []
        : extras
            .split(',')
            .map((e) => e.trim())
            .filter(Boolean);
    const impeto = listaExtras.includes('impeto');
    const habilidades = listaExtras.filter((e) => e !== 'impeto');

    let falhaCritica: { d8: number; d4?: number } | null = null;
    if (falha !== '-') {
      const [d8Str, d4Str] = falha.split('/');
      falhaCritica = {
        d8: Number(d8Str),
        ...(d4Str !== undefined && { d4: Number(d4Str) }),
      };
    }

    return {
      nome,
      periciaId: pericia as PericiaOp2,
      dt: Number(dt),
      impeto,
      habilidades,
      rolagens: rolagens.split(',').map((n) => Number(n.trim())),
      falhaCritica,
      total: Number(total),
      ra: Number(ra),
      rb: Number(rb),
      veredito,
      pvFinal: Number(pvFinal),
      impetoFinal: Number(impetoFinal),
    };
  });
}

function sorteioDeterministico(pares: [number, number][]): Rng {
  const fila = [...pares];
  return () => {
    const proximo = fila.shift();
    if (!proximo) throw new Error('O motor rolou mais dados do que o exemplo previa.');
    const [valor, lados] = proximo;
    return (valor - 0.5) / lados;
  };
}

describe('Exemplos de docs/regras-do-jogo.md (#123)', () => {
  const exemplos = lerTabelaDeExemplos(TEXTO_DOC);

  it('a documentação traz os exemplos de teste comum, crítico, falha crítica, Ímpeto e Gambiarra', () => {
    expect(exemplos.map((e) => e.nome)).toEqual([
      'Teste comum (sucesso)',
      'Teste comum (falha em Físico)',
      'Sucesso crítico',
      'Falha crítica (Acidente)',
      'Ímpeto (+d4)',
      'Ímpeto e Gambiarra (4 dados)',
    ]);
  });

  it.each(exemplos)('$nome bate exatamente com o motor de regras', (ex) => {
    const davi = fichaDoDavi();
    const ladosAtributo = faces(davi.atributos[atributoDaPericia(ex.periciaId)]);
    const ladosPericia = faces(davi.pericias[ex.periciaId]);
    const pares: [number, number][] = ex.rolagens.map((valor, i) => [
      valor,
      i === 0 ? ladosAtributo : i === 1 ? ladosPericia : 4,
    ]);
    if (ex.falhaCritica) {
      pares.push([ex.falhaCritica.d8, 8]);
      if (ex.falhaCritica.d4 !== undefined) {
        pares.push([ex.falhaCritica.d4, 4]);
      }
    }

    const r = testarPericia(
      davi,
      {
        periciaId: ex.periciaId,
        dt: ex.dt,
        ...(ex.impeto && { impeto: true }),
        ...(ex.habilidades.length > 0 && { habilidades: ex.habilidades }),
      },
      sorteioDeterministico(pares),
    );

    expect(r.resultado.total).toBe(ex.total);
    expect(r.resultado.ra).toBe(ex.ra);
    expect(r.resultado.rb).toBe(ex.rb);
    expect(r.resultado.veredito).toBe(ex.veredito);
    expect(r.ficha.pv).toBe(ex.pvFinal);
    expect(r.ficha.impeto).toBe(ex.impetoFinal);

    if (ex.rolagens.length === 4) {
      // Com 4 dados (Ímpeto + Gambiarra), o menor valor é descartado.
      const menor = Math.min(...ex.rolagens);
      expect(r.resultado.dados.find((d) => d.descartado)?.valor).toBe(menor);
    }
  });

  it('exemplo 7 da documentação: gastar 3 de Ímpeto sobe Mente de d6 para d8', () => {
    const trecho = TEXTO_DOC.match(
      /7\. \*\*Ímpeto \(gastar 3 para subir atributo\):\*\* .*?Mente vai de `(d\d+)` para `(d\d+)` e Ímpeto vai para `(\d+)`\./,
    );
    expect(trecho).not.toBeNull();
    const [, antes, depois, impetoFinal] = trecho ?? [];

    const cheio = { ...fichaDoDavi(), impeto: 3 };
    expect(dadoEfetivo(cheio, 'mente')).toBe(antes);
    const apos = gastarImpetoNoAtributo(cheio, 'mente');
    expect(dadoEfetivo(apos, 'mente')).toBe(depois);
    expect(apos.impeto).toBe(Number(impetoFinal));
  });
});
