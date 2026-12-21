import { describe, expect, it } from 'vitest';
import {
  estadoVazioDaMesa,
  type CenaAberta,
  type EstadoDaMesa,
  type MapaNaMesa,
} from '../schemas/mesa.ts';
import {
  arrumarCenas,
  cenaAberta,
  cenaDoEstado,
  cenaDoUsuario,
  cenasAbertas,
  ehEventoDoCaso,
  focar,
} from './cenas.ts';

const mapa = (id: string): MapaNaMesa =>
  ({ id, nome: id, imagem: `${id}.webp`, largura: 100, altura: 100 }) as MapaNaMesa;

const cena = (id: string, extra: Partial<CenaAberta> = {}): CenaAberta => ({
  ...(cenaDoEstado({ ...estadoVazioDaMesa(), mapa: mapa(id) }) as CenaAberta),
  ...extra,
});

/** Rua em cima (principal), porão e sótão abertos; a Bia no porão. */
function dividido(extra: Partial<EstadoDaMesa> = {}): EstadoDaMesa {
  return {
    ...estadoVazioDaMesa(),
    mapa: mapa('rua'),
    moldes: [],
    grupoDividido: true,
    cenaPrincipal: 'rua',
    cenaDe: { bia: 'porao' },
    outrasCenas: { porao: cena('porao', { nevoa: 40 }), sotao: cena('sotao') },
    ...extra,
  };
}

describe('focar', () => {
  it('põe a cena em cima e guarda a de cima entre as outras, campo a campo', () => {
    const focado = focar(dividido(), 'porao');
    expect(focado.mapa?.id).toBe('porao');
    expect(focado.nevoa).toBe(40);
    // O porão não tinha moldes: o campo da rua não fica para trás.
    expect(focado).not.toHaveProperty('moldes');
    expect(Object.keys(focado.outrasCenas ?? {}).sort()).toEqual(['rua', 'sotao']);
    expect(focado.outrasCenas?.rua?.moldes).toEqual([]);
    expect(focar(focado, 'rua')).toEqual(dividido());
  });

  it('a mesma cena, nenhuma ou uma fechada: o próprio estado', () => {
    const estado = dividido();
    expect(focar(estado, 'rua')).toBe(estado);
    expect(focar(estado, null)).toBe(estado);
    expect(focar(estado, 'cozinha')).toBe(estado);
  });

  it('sem mapa em cima, só traz a outra', () => {
    const semMapa = { ...estadoVazioDaMesa(), outrasCenas: { porao: cena('porao') } };
    expect(focar(semMapa, 'porao').outrasCenas).toEqual({});
    expect(cenaDoEstado(semMapa)).toBeNull();
  });
});

describe('onde cada um está', () => {
  it('com o grupo dividido: a cena dele, ou a principal', () => {
    const estado = dividido();
    expect(cenaDoUsuario(estado, 'bia')).toBe('porao');
    expect(cenaDoUsuario(estado, 'caio')).toBe('rua');
    const semPrincipal: EstadoDaMesa = { ...estado };
    delete semPrincipal.cenaPrincipal;
    expect(cenaDoUsuario(semPrincipal, 'caio')).toBe('rua');
  });

  it('com o grupo junto, todos na de cima (e ninguém sem mapa)', () => {
    expect(cenaDoUsuario({ ...dividido(), grupoDividido: false }, 'bia')).toBe('rua');
    expect(cenaDoUsuario(estadoVazioDaMesa(), 'bia')).toBeNull();
  });

  it('as cenas abertas: a de cima e as outras', () => {
    expect(cenasAbertas(dividido()).map((c) => c.mapa.id)).toEqual(['rua', 'porao', 'sotao']);
    expect(cenasAbertas(estadoVazioDaMesa())).toEqual([]);
    expect(cenaAberta(dividido(), 'rua')?.mapa.id).toBe('rua');
    expect(cenaAberta(dividido(), 'sotao')?.mapa.id).toBe('sotao');
    expect(cenaAberta(dividido(), 'cozinha')).toBeNull();
  });
});

describe('arrumarCenas', () => {
  const membros = new Set(['ana', 'bia', 'caio']);

  it('a principal volta para cima e fecha a cena sem ninguém', () => {
    const { estado, fechadas } = arrumarCenas(focar(dividido(), 'porao'), membros);
    expect(estado.mapa?.id).toBe('rua');
    expect(Object.keys(estado.outrasCenas ?? {})).toEqual(['porao']);
    expect(fechadas.map((c) => c.mapa.id)).toEqual(['sotao']);
  });

  it('esquece quem saiu do caso, quem está na principal e quem aponta para cena fechada', () => {
    const { estado } = arrumarCenas(
      dividido({ cenaDe: { bia: 'porao', ana: 'rua', caio: 'cozinha', saiu: 'sotao' } }),
      membros,
    );
    expect(estado.cenaDe).toEqual({ bia: 'porao' });
    expect(Object.keys(estado.outrasCenas ?? {})).toEqual(['porao']);
  });

  it('a cena com combate fica aberta mesmo sem ninguém', () => {
    const emCombate = { ...cena('sotao'), combate: { ativo: true } } as CenaAberta;
    const { estado, fechadas } = arrumarCenas(
      dividido({ outrasCenas: { porao: cena('porao'), sotao: emCombate } }),
      membros,
    );
    expect(Object.keys(estado.outrasCenas ?? {})).toEqual(['porao', 'sotao']);
    expect(fechadas).toEqual([]);
  });

  it('sem cenaDe nem outras cenas, nada para guardar', () => {
    const { estado } = arrumarCenas(
      { ...dividido(), cenaDe: undefined, outrasCenas: undefined } as unknown as EstadoDaMesa,
      membros,
    );
    expect(estado.cenaDe).toEqual({});
    expect(estado.outrasCenas).toEqual({});
  });

  it('com o grupo junto: só a de cima fica, e os campos do grupo dividido saem', () => {
    const { estado, fechadas } = arrumarCenas({ ...dividido(), grupoDividido: false }, membros);
    expect(estado).not.toHaveProperty('outrasCenas');
    expect(estado).not.toHaveProperty('cenaDe');
    expect(estado).not.toHaveProperty('cenaPrincipal');
    expect(fechadas.map((c) => c.mapa.id)).toEqual(['porao', 'sotao']);

    const junto = estadoVazioDaMesa();
    expect(arrumarCenas(junto, membros)).toEqual({ estado: junto, fechadas: [] });
    expect(arrumarCenas(junto, membros).estado).toBe(junto);
  });
});

describe('ehEventoDoCaso', () => {
  it('a conversa, as rolagens e a trilha são do caso; o token e o combate, da cena', () => {
    expect(ehEventoDoCaso('chat.message')).toBe(true);
    expect(ehEventoDoCaso('dice.rolled')).toBe(true);
    expect(ehEventoDoCaso('audio.changed')).toBe(true);
    expect(ehEventoDoCaso('group.scenesChanged')).toBe(true);
    expect(ehEventoDoCaso('token.moved')).toBe(false);
    expect(ehEventoDoCaso('combat.started')).toBe(false);
    expect(ehEventoDoCaso('scene.changed')).toBe(false);
  });
});
