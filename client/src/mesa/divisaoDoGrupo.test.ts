import { describe, expect, it } from 'vitest';
import type { Membro, VisaoDaMesa } from '@membrana/shared';
import {
  cenaDaPessoa,
  divisaoDoGrupo,
  jogadoresPorCena,
  resumoDaVisao,
  textoDoResumo,
} from './divisaoDoGrupo.ts';

const membros: Membro[] = [
  { id: 'ana', nome: 'Ana', papel: 'mestre' },
  { id: 'bia', nome: 'Bia', papel: 'jogador' },
  { id: 'caio', nome: 'Caio', papel: 'jogador' },
  { id: 'duda', nome: 'Duda', papel: 'jogador' },
];

type Visao = Pick<VisaoDaMesa, 'grupoDividido' | 'cenaDe' | 'cenaPrincipal' | 'mapa'>;
const mapa = (id: string, nome = id) => ({ id, nome }) as NonNullable<VisaoDaMesa['mapa']>;

/** O mestre olha o porão; a Bia está lá; o resto na rua (principal). */
const dividido: Visao = {
  grupoDividido: true,
  cenaPrincipal: 'rua',
  cenaDe: { ana: 'porao', bia: 'porao' },
  mapa: mapa('porao', 'Porão'),
};
const nomes: Record<string, string> = { rua: 'Rua', porao: 'Porão' };
const nomeDaCena = (id: string) => nomes[id] ?? id;

describe('onde cada jogador está', () => {
  it('com o grupo dividido: a cena dele, ou a principal', () => {
    expect(cenaDaPessoa(dividido, 'bia')).toBe('porao');
    expect(cenaDaPessoa(dividido, 'caio')).toBe('rua');
    expect(cenaDaPessoa({ ...dividido, cenaPrincipal: null }, 'caio')).toBe('porao');
    expect(cenaDaPessoa({ grupoDividido: true, mapa: mapa('x') }, 'caio')).toBe('x');
  });

  it('com o grupo junto: a da mesa (ou nenhuma)', () => {
    expect(cenaDaPessoa({ mapa: mapa('rua') }, 'bia')).toBe('rua');
    expect(cenaDaPessoa({ mapa: null }, 'bia')).toBeNull();
  });

  it('agrupa só os jogadores, por cena', () => {
    const porCena = jogadoresPorCena(dividido, membros);
    expect(porCena.get('porao')?.map((m) => m.id)).toEqual(['bia']);
    expect(porCena.get('rua')?.map((m) => m.id)).toEqual(['caio', 'duda']);
    expect(jogadoresPorCena({ mapa: null }, membros).size).toBe(0);
  });
});

describe('o resumo do mestre', () => {
  it('quem está aqui e quem está nas outras cenas', () => {
    const resumo = resumoDaVisao(dividido, membros, nomeDaCena);
    expect(resumo).toMatchObject({ cenaId: 'porao', fora: [{ cenaId: 'rua', nome: 'Rua' }] });
    if (!resumo) throw new Error('sem resumo');
    expect(textoDoResumo(resumo, 'Porão')).toBe('Visualizando Porão · 1 jogador aqui, 2 em Rua');
  });

  it('ninguém aqui conta como zero jogadores', () => {
    const resumo = resumoDaVisao({ ...dividido, cenaDe: { ana: 'porao' } }, membros, nomeDaCena);
    if (!resumo) throw new Error('sem resumo');
    expect(textoDoResumo(resumo, 'Porão')).toBe('Visualizando Porão · 0 jogadores aqui, 3 em Rua');
  });

  it('nada a avisar com o grupo junto, sem mapa ou com todos aqui', () => {
    expect(resumoDaVisao({ ...dividido, grupoDividido: false }, membros, nomeDaCena)).toBeNull();
    expect(resumoDaVisao({ ...dividido, mapa: null }, membros, nomeDaCena)).toBeNull();
    const juntos = { ...dividido, cenaDe: {}, cenaPrincipal: 'porao' };
    expect(resumoDaVisao(juntos, membros, nomeDaCena)).toBeNull();
  });
});

describe('divisaoDoGrupo', () => {
  it('monta o que o painel Grupo precisa', () => {
    const divisao = divisaoDoGrupo(dividido, membros, nomes);
    expect(divisao).toMatchObject({ ligado: true, minhaCena: 'porao', alguemFora: true });
    expect(divisao.cenaDe('caio')).toBe('rua');
    expect(divisao.nomeDaCena('rua')).toBe('Rua');
    expect(divisao.nomeDaCena('sotao')).toBe('outra cena');
  });

  it('sem a lista de cenas, a cena atual tem o nome do mapa; desligado, ninguém fora', () => {
    const divisao = divisaoDoGrupo({ mapa: mapa('porao', 'Porão') }, membros, {});
    expect(divisao).toMatchObject({ ligado: false, alguemFora: false });
    expect(divisao.nomeDaCena('porao')).toBe('Porão');
    expect(divisaoDoGrupo({ mapa: null }, membros, {}).minhaCena).toBeNull();
  });
});
