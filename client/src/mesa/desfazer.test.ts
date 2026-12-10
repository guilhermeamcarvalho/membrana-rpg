import { describe, expect, it } from 'vitest';
import type {
  AreaDoBreu,
  FormaDoBreu,
  MapaNaMesa,
  PropNaMesa,
  TokenNaMesa,
  VisaoDaMesa,
} from '@membrana/shared';
import { empilhar, inverso, LIMITE_DA_PILHA, registrar, type Entrada } from './desfazer.ts';

const token: TokenNaMesa = {
  id: 'tok_z',
  nome: 'Zumbi',
  imagem: null,
  x: 100,
  y: 100,
  tamanho: 1,
  oculto: false,
  personagemId: null,
  donoId: null,
};

const prop: PropNaMesa = {
  id: 'prp_1',
  imagem: 'mesa.png',
  x: 50,
  y: 50,
  tamanho: 2,
  rotacao: 0,
  travado: false,
  ordem: 3,
};

const QUADRADO: FormaDoBreu = { tipo: 'retangulo', x: 10, y: 10, largura: 40, altura: 40 };

const visao = (campos: Partial<VisaoDaMesa> = {}) =>
  ({
    mapa: { id: 'map_1', largura: 1000, altura: 800 } as MapaNaMesa,
    tokens: [token],
    props: [prop],
    breu: [],
    ...campos,
  }) as VisaoDaMesa;

describe('desfazer no palco (issue 244)', () => {
  it('movimento de token: volta para onde estava antes do arrasto', () => {
    const e = registrar({ type: 'token.move', tokenId: 'tok_z', x: 300, y: 200 }, visao());
    expect(e?.rotulo).toBe('movimento de Zumbi');
    const depois = visao({ tokens: [{ ...token, x: 300, y: 200 }] });
    expect(e && inverso(e, depois)).toEqual({
      comando: { type: 'token.move', tokenId: 'tok_z', x: 100, y: 100 },
    });
  });

  it('se outra pessoa mexeu depois, ou o token sumiu, não desfaz', () => {
    const e = registrar({ type: 'token.move', tokenId: 'tok_z', x: 300, y: 200 }, visao());
    const mexido = visao({ tokens: [{ ...token, x: 900, y: 200 }] });
    expect(e && inverso(e, mexido)).toEqual({
      recusa: 'Zumbi mudou depois: não dá para desfazer.',
    });
    expect(e && inverso(e, visao({ tokens: [] }))).toEqual({
      recusa: 'Zumbi não está mais no mapa.',
    });
  });

  it('prop: volta só os campos que mudaram', () => {
    const e = registrar({ type: 'prop.update', propId: 'prp_1', rotacao: 45, ordem: 9 }, visao());
    expect(e?.rotulo).toBe('mudança no prop');
    const depois = visao({ props: [{ ...prop, rotacao: 45, ordem: 9 }] });
    expect(e && inverso(e, depois)).toEqual({
      comando: { type: 'prop.update', propId: 'prp_1', rotacao: 0, ordem: 3 },
    });
  });

  it('breu: remove a forma que o traço criou, achada pelo desenho', () => {
    const antes: AreaDoBreu = { id: 'nev_velha', modo: 'cobrir', forma: QUADRADO };
    const e = registrar({ type: 'darkness.add', forma: QUADRADO }, visao({ breu: [antes] }));
    expect(e?.rotulo).toBe('traço do Breu');
    const depois = visao({ breu: [antes, { id: 'nev_nova', modo: 'cobrir', forma: QUADRADO }] });
    expect(e && inverso(e, depois)).toEqual({
      comando: { type: 'darkness.remove', formaId: 'nev_nova' },
    });
    expect(e && inverso(e, visao({ breu: [antes] }))).toEqual({
      recusa: 'Esse traço do Breu não está mais no mapa.',
    });
  });

  it('o que não se desfaz: cobrir o mapa inteiro, comando de outro tipo, item que não existe', () => {
    const inteiro: FormaDoBreu = { tipo: 'retangulo', x: 0, y: 0, largura: 1000, altura: 800 };
    expect(registrar({ type: 'darkness.add', forma: inteiro }, visao())).toBeNull();
    expect(registrar({ type: 'board.ping', x: 1, y: 1 }, visao())).toBeNull();
    expect(registrar({ type: 'token.move', tokenId: 'tok_x', x: 1, y: 1 }, visao())).toBeNull();
  });

  it('a pilha guarda as últimas 20', () => {
    const e = registrar({ type: 'token.move', tokenId: 'tok_z', x: 1, y: 1 }, visao());
    let pilha: Entrada[] = [];
    for (let i = 0; i < LIMITE_DA_PILHA + 5; i++) if (e) pilha = empilhar(pilha, e);
    expect(LIMITE_DA_PILHA).toBe(20);
    expect(pilha).toHaveLength(20);
  });
});
