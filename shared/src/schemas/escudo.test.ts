import { describe, expect, it } from 'vitest';
import {
  CAMINHOS_POR_SEGREDO,
  esquemaSegredoDoEscudo,
  mesmoCaminho,
  type CaminhoDoSegredo,
} from './escudo.ts';

const segredo = (caminhos?: unknown) => ({
  id: 'seg_1',
  titulo: 'O transmissor nunca foi desligado',
  texto: '',
  reveladoNaSessao: null,
  ...(caminhos !== undefined && { caminhos }),
});

const poi: CaminhoDoSegredo = {
  tipo: 'poi',
  mapaId: 'map_1',
  poiId: 'poi_1',
  infoId: 'inf_1',
  rotulo: 'Rádio do porão · a fita ainda gira',
};
const npc: CaminhoDoSegredo = {
  tipo: 'npc',
  npcId: 'npc_1',
  infoId: 'inf_1',
  rotulo: 'Zelador · ele desce lá toda noite',
};
const pista: CaminhoDoSegredo = { tipo: 'pista', pistaId: 'pst_1', rotulo: 'Chaveiro do zelador' };

describe('caminhos do segredo', () => {
  it('aceita os três tipos de caminho, e o segredo sem caminhos (como os antigos)', () => {
    expect(esquemaSegredoDoEscudo.safeParse(segredo([poi, npc, pista])).success).toBe(true);
    expect(esquemaSegredoDoEscudo.safeParse(segredo()).success).toBe(true);
  });

  it('recusa mais de 12 caminhos', () => {
    const doze = Array.from({ length: 12 }, (_, i) => ({ ...pista, pistaId: `pst_${String(i)}` }));
    expect(esquemaSegredoDoEscudo.safeParse(segredo(doze)).success).toBe(true);
    const treze = [...doze, { ...pista, pistaId: 'pst_13' }];
    const lido = esquemaSegredoDoEscudo.safeParse(segredo(treze));
    expect(lido.success).toBe(false);
    expect(lido.error?.issues[0]?.message).toBe('Um segredo tem no máximo 12 caminhos.');
  });

  it('recusa caminho sem o que ele aponta', () => {
    expect(
      esquemaSegredoDoEscudo.safeParse(segredo([{ tipo: 'poi', poiId: 'poi_1', rotulo: 'x' }]))
        .success,
    ).toBe(false);
  });

  it('mesmoCaminho compara pelo que o caminho aponta, não pelo rótulo nem pela cena', () => {
    expect(mesmoCaminho(poi, { ...poi, rotulo: 'outro', mapaId: 'map_2' })).toBe(true);
    expect(mesmoCaminho(poi, { ...poi, infoId: 'inf_2' })).toBe(false);
    // Mesmo id de informação, mas de origens diferentes (a cópia do NPC repete os ids).
    expect(mesmoCaminho(npc, { ...npc, npcId: 'npc_2' })).toBe(false);
    expect(mesmoCaminho(pista, { ...pista, rotulo: 'outro' })).toBe(true);
    expect(mesmoCaminho(poi, pista)).toBe(false);
  });

  it('a regra das três pistas (Cap. 7)', () => {
    expect(CAMINHOS_POR_SEGREDO).toBe(3);
  });
});
