import { describe, expect, it } from 'vitest';
import type { PassoDoRelogio } from '@membrana/shared';
import type { GrupoDeCaminhos } from './caminhos.ts';
import {
  chegouNoPasso,
  gruposDePistas,
  passosParaGuardar,
  passosQueSaem,
  rascunhoDosPassos,
} from './passos.ts';

const comPista = (pistaId: string, texto = ''): PassoDoRelogio => ({
  texto,
  pista: { pistaId, rotulo: pistaId },
});

describe('passos do relógio no editor', () => {
  it('o rascunho tem um passo por segmento, com os que já existem', () => {
    expect(rascunhoDosPassos([{ texto: 'As luzes piscam' }], 3)).toEqual([
      { texto: 'As luzes piscam' },
      { texto: '' },
      { texto: '' },
    ]);
    // Mais segmentos que antes: o rascunho cresce; os passos guardados a mais continuam nele.
    expect(rascunhoDosPassos([{ texto: 'a' }, { texto: 'b' }, { texto: 'c' }], 2)).toHaveLength(3);
  });

  it('guarda só até os segmentos, sem os passos vazios do fim; tudo vazio, nada', () => {
    const rascunho = [{ texto: ' Luzes ' }, { texto: '' }, comPista('pst_1'), { texto: '' }];
    expect(passosParaGuardar(rascunho, 4)).toEqual([
      { texto: 'Luzes' },
      { texto: '' },
      comPista('pst_1'),
    ]);
    expect(passosParaGuardar(rascunho, 2)).toEqual([{ texto: 'Luzes' }]);
    expect(passosParaGuardar([{ texto: ' ' }, { texto: '' }], 2)).toBeUndefined();
  });

  it('diz quais passos com algo escrito saem ao reduzir os segmentos', () => {
    const rascunho = [{ texto: 'a' }, { texto: '' }, comPista('pst_1'), { texto: 'd' }];
    expect(passosQueSaem(rascunho, 2)).toEqual([3, 4]);
    expect(passosQueSaem(rascunho, 4)).toEqual([]);
  });

  it('as opções de pista são só as pistas, agrupadas por cena', () => {
    const grupos: GrupoDeCaminhos[] = [
      {
        titulo: 'Porão · Rádio',
        opcoes: [
          {
            caminho: { tipo: 'poi', mapaId: 'm', poiId: 'p', infoId: 'i', rotulo: '' },
            titulo: 'Info',
            detalhe: '',
          },
        ],
      },
      {
        titulo: 'Porão · Pistas',
        opcoes: [
          {
            caminho: { tipo: 'pista', pistaId: 'pst_1', rotulo: 'Vela' },
            titulo: 'Vela',
            detalhe: '',
          },
        ],
      },
    ];
    expect(gruposDePistas(grupos)).toEqual([
      { titulo: 'Porão · Pistas', pistas: [{ pistaId: 'pst_1', titulo: 'Vela' }] },
    ]);
  });
});

describe('o relógio chegou num passo', () => {
  const passos = [{ texto: 'Luzes' }, comPista('pst_1', 'Corpo no rádio'), { texto: '' }];

  it('só avisa ao avançar para um passo com pista', () => {
    expect(chegouNoPasso(passos, 1, 2)).toBe(1);
    expect(chegouNoPasso(passos, 0, 1)).toBeNull();
    expect(chegouNoPasso(passos, 2, 1)).toBeNull();
    expect(chegouNoPasso(passos, 2, 3)).toBeNull();
    expect(chegouNoPasso(undefined, 0, 1)).toBeNull();
  });
});
