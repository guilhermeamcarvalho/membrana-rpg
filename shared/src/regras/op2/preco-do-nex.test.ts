import { describe, expect, it } from 'vitest';
import { esquemaFichaOp2, type ItemDaFicha } from '../../schemas/ficha-op2.ts';
import { rngComSemente } from '../dados.ts';
import { armasDosItens, protecaoDosItens } from './ataque.ts';
import { fichaDoDavi } from './exemplos.ts';
import { passivosAtivos } from './itens.ts';
import {
  beneficioDoItem,
  disciplinasAoTranscender,
  itensLigados,
  lembreteDaPersuasao,
  limiteDeItensLigados,
  passosContraDanoMental,
  perderPdAoTranscender,
  temPassoContraDanoMental,
} from './preco-do-nex.ts';
import { comPerdaDaTranscendencia, testarPericia } from './teste-da-ficha.ts';

const MALDICAO = { gatilho: 'ao-usar', descricao: 'Sussurra seu nome.' } as const;

const faca = (extra: Partial<ItemDaFicha> = {}): ItemDaFicha => ({
  id: 'faca',
  nome: 'Faca sedenta',
  descricao: 'Dano: RA+2',
  espacos: 1,
  maldicao: MALDICAO,
  ...extra,
});

const colete = (extra: Partial<ItemDaFicha> = {}): ItemDaFicha => ({
  id: 'colete',
  nome: 'Colete amaldiçoado',
  descricao: '',
  espacos: 1,
  equipado: true,
  passivo: { protecao: 2, penalidades: [{ periciaId: 'furtividade', passos: 1 }] },
  maldicao: MALDICAO,
  ...extra,
});

describe('preço do NEX (Cap. 5)', () => {
  it('NEX 3+: lembrete só em Persuasão', () => {
    const ficha = { ...fichaDoDavi(), nex: 3 };
    expect(lembreteDaPersuasao(ficha, 'persuasao')).toMatch(/−1 passo em Persuasão/);
    expect(lembreteDaPersuasao(ficha, 'enganacao')).toBeNull();
    expect(lembreteDaPersuasao({ nex: 2 }, 'persuasao')).toBeNull();
  });

  it('uma Disciplina por NEX novo a partir do 5', () => {
    expect(disciplinasAoTranscender(0, 4)).toBe(0);
    expect(disciplinasAoTranscender(4, 5)).toBe(1);
    expect(disciplinasAoTranscender(3, 7)).toBe(3);
    expect(disciplinasAoTranscender(6, 6)).toBe(0);
    expect(disciplinasAoTranscender(7, 5)).toBe(0);
  });

  it('quem falha perde o d4 dos PD máximos, nunca abaixo de 1', () => {
    const ficha = fichaDoDavi(); // PD 11/13
    expect(perderPdAoTranscender(ficha, 3)).toMatchObject({ pdMax: 10, pd: 10, pdPerdidoNoNex: 3 });
    const fraca = { ...ficha, pdMax: 2, pd: 2 };
    expect(perderPdAoTranscender(fraca, 4)).toMatchObject({ pdMax: 1, pd: 1, pdPerdidoNoNex: 1 });
  });

  it('NEX 7: +1 passo contra dano mental, que soma com a Mente sã', () => {
    expect(temPassoContraDanoMental(fichaDoDavi())).toBe(false);
    expect(passosContraDanoMental({ ...fichaDoDavi(), nex: 7 })).toEqual([
      { passos: 1, origem: 'NEX 7' },
    ]);
    const intuitivo = {
      ...fichaDoDavi(),
      nex: 7,
      caminhoParanormal: 'intuitivo' as const,
      passosParanormais: 1,
    };
    expect(passosContraDanoMental(intuitivo).map((p) => p.origem)).toEqual(['Mente sã', 'NEX 7']);
  });

  it('a Disciplina da transcendência: DT 10, gasta a pendência e, na falha, rola o d4', () => {
    const ficha = { ...fichaDoDavi(), nex: 5, disciplinasDoNex: 2 };
    const pedido = { periciaId: 'disciplina' as const, transcendencia: true };
    // Emoção d6 e Disciplina d6: 2 + 2 = 4, abaixo da DT 10.
    const teste = testarPericia(ficha, pedido, rngFila([2, 6], [2, 6]));
    expect(teste.resultado).toMatchObject({ dt: 10, veredito: 'falha' });
    expect(teste.ficha.disciplinasDoNex).toBe(1);
    const depois = comPerdaDaTranscendencia(teste, pedido, () => 3);
    expect(depois.ficha).toMatchObject({ pdMax: 10, pdPerdidoNoNex: 3 });
    expect(depois.efeitos.at(-1)).toBe(
      'Transcendência: falhou na Disciplina, d4 = 3: −3 PD máximos.',
    );
  });

  it('quem passa na Disciplina da transcendência não perde PD', () => {
    const ficha = { ...fichaDoDavi(), nex: 5, disciplinasDoNex: 1 };
    const pedido = { periciaId: 'disciplina' as const, transcendencia: true };
    const teste = testarPericia(ficha, pedido, rngFila([6, 6], [5, 6]));
    expect(teste.resultado.veredito).toBe('sucesso');
    const depois = comPerdaDaTranscendencia(teste, pedido, () => {
      throw new Error('não rola o d4');
    });
    expect(depois.ficha).toMatchObject({ pdMax: 13, pdPerdidoNoNex: 0, disciplinasDoNex: 0 });
    expect(depois.efeitos.at(-1)).toBe('Transcendência: passou na Disciplina.');
    // Outro teste passa direto.
    expect(comPerdaDaTranscendencia(teste, {}, () => 4)).toBe(teste);
  });

  it('ficha parcial, sem NEX nem caminho: nenhum passo contra dano mental', () => {
    expect(passosContraDanoMental({})).toEqual([]);
  });

  it('sem pendência, ou fora da Disciplina, a transcendência é recusada', () => {
    const rng = rngComSemente(1);
    expect(() =>
      testarPericia(fichaDoDavi(), { periciaId: 'disciplina', transcendencia: true }, rng),
    ).toThrow(/não tem transcendência/);
    const pendente = { ...fichaDoDavi(), disciplinasDoNex: 1 };
    expect(() =>
      testarPericia(pendente, { periciaId: 'vigor', transcendencia: true }, rng),
    ).toThrow(/pede Disciplina/);
  });
});

describe('itens amaldiçoados (Cap. 6)', () => {
  it('sem a ligação, o item não dá o benefício', () => {
    expect(beneficioDoItem({ nome: 'Lanterna' } as ItemDaFicha)).toBe(true);
    expect(beneficioDoItem(faca())).toBe(false);
    expect(beneficioDoItem(faca({ ligado: true }))).toBe(true);
  });

  it('a arma amaldiçoada só aparece com a ligação', () => {
    expect(armasDosItens([faca({ equipado: true })]).map((a) => a.nome)).toEqual(['Desarmado']);
    expect(armasDosItens([faca({ ligado: true, equipado: true })]).map((a) => a.nome)).toContain(
      'Faca sedenta',
    );
  });

  it('sem a ligação, o passivo não protege, mas o peso continua', () => {
    expect(protecaoDosItens([colete()]).protecao).toBe(0);
    const ativos = passivosAtivos([colete()]);
    expect(ativos).toMatchObject({ protecao: 0, itens: [], penalidades: { furtividade: 1 } });
    expect(passivosAtivos([colete({ ligado: true })]).protecao).toBe(2);
    expect(protecaoDosItens([colete({ ligado: true })]).protecao).toBe(2);
  });

  it('ninguém se liga a mais itens do que NEX + 1', () => {
    expect(limiteDeItensLigados(0)).toBe(1);
    const itens = [faca({ ligado: true }), colete({ ligado: true })];
    expect(itensLigados(itens)).toBe(2);
    const lido = esquemaFichaOp2.safeParse({ ...fichaDoDavi(), itens });
    expect(lido.success).toBe(false);
    expect(lido.error?.issues[0]?.message).toBe(
      'Com NEX 0, você se liga a no máximo 1 itens amaldiçoados.',
    );
    expect(esquemaFichaOp2.safeParse({ ...fichaDoDavi(), nex: 1, itens }).success).toBe(true);
  });
});

/** Sorteio que dá estes valores, na ordem. Cada par é [valor, faces do dado]. */
function rngFila(...pares: [number, number][]) {
  const fila = [...pares];
  return () => {
    const proximo = fila.shift();
    if (!proximo) throw new Error('Rolou mais dados do que o teste previa.');
    return (proximo[0] - 0.5) / proximo[1];
  };
}
