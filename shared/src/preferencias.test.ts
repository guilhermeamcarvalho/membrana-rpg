import { describe, expect, it } from 'vitest';
import {
  esquemaPreferencias,
  lerPreferencias,
  MODOS_MODAL_DADOS_3D,
  PREFERENCIAS_PADRAO,
  VISIBILIDADES_DADOS_3D,
} from './preferencias.ts';

describe('preferências do usuário', () => {
  it('inclui os defaults dos dados 3D', () => {
    expect(PREFERENCIAS_PADRAO.dados3d).toBe(true);
    expect(PREFERENCIAS_PADRAO.verDadosDosOutros).toBe('todos');
    expect(PREFERENCIAS_PADRAO.rolagemNoModal3d).toBe('mapa');
    expect(PREFERENCIAS_PADRAO.transicaoDeCena).toBe(true);
    expect(VISIBILIDADES_DADOS_3D).toEqual(['todos', 'meus']);
    expect(MODOS_MODAL_DADOS_3D).toEqual(['mapa', 'bandeja']);
  });

  it('preenche campos faltantes ou inválidos com o padrão sem quebrar contas antigas', () => {
    const lido = lerPreferencias({
      tema: 'papel',
      dados3d: 'sim',
      verDadosDosOutros: 'ninguem',
      rolagemNoModal3d: 'bandeja',
    });
    expect(lido).toEqual({
      ...PREFERENCIAS_PADRAO,
      tema: 'papel',
      dados3d: true,
      verDadosDosOutros: 'todos',
      rolagemNoModal3d: 'bandeja',
    });
  });

  it('aceita alterações parciais válidas e rejeita valores desconhecidos', () => {
    expect(
      esquemaPreferencias.safeParse({
        dados3d: false,
        verDadosDosOutros: 'meus',
        rolagemNoModal3d: 'bandeja',
        transicaoDeCena: false,
      }).success,
    ).toBe(true);
    expect(esquemaPreferencias.safeParse({ verDadosDosOutros: 'ninguem' }).success).toBe(false);
    expect(esquemaPreferencias.safeParse({ rolagemNoModal3d: 'flutuante' }).success).toBe(false);
  });
});
