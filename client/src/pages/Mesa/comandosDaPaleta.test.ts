import { describe, expect, it, vi } from 'vitest';
import type { MapaDoCaso, VisaoDaMesa } from '@membrana/shared';
import { comandosDaPaleta, type AcoesDaPaleta, type ContextoDaPaleta } from './comandosDaPaleta.ts';

const acoes = (): AcoesDaPaleta => ({
  trocarModo: vi.fn(),
  abrirFerramenta: vi.fn(),
  iniciarCombate: vi.fn(),
  encerrarCombate: vi.fn(),
  proximoTurno: vi.fn(),
  trazerGrupo: vi.fn(),
  enquadrarMapa: vi.fn(),
  abrirAtalhos: vi.fn(),
  alternarFoco: vi.fn(),
  abrirMinhaFicha: vi.fn(),
  abrirEscudo: vi.fn(),
  trocarCena: vi.fn(),
  focarToken: vi.fn(),
  focarSala: vi.fn(),
  abrirPoi: vi.fn(),
  abrirPista: vi.fn(),
});

const visao = (campos: Record<string, unknown> = {}) =>
  ({
    papel: 'jogador',
    mapa: { id: 'map_1', nome: 'Rádio' },
    tokens: [{ id: 'tok_1', nome: 'Davi', x: 10, y: 20, personagemId: 'chr_1' }],
    pois: [{ id: 'poi_1', numero: 1, nome: 'Balcão', x: 5, y: 5 }],
    pistas: [
      { id: 'pis_1', titulo: 'Fita 33', x: 1, y: 1 },
      { id: 'pis_2', x: 2, y: 2, descoberta: false },
    ],
    ...campos,
  }) as unknown as VisaoDaMesa;

const contexto = (campos: Partial<ContextoDaPaleta> = {}): ContextoDaPaleta => ({
  visao: visao(),
  mestre: false,
  celular: false,
  temFicha: true,
  combateAtivo: false,
  iniciativaEmCurso: false,
  mapasDoCaso: [],
  acoes: acoes(),
  ...campos,
});

const ids = (c: ContextoDaPaleta) => comandosDaPaleta(c).map((i) => i.id);

describe('itens da paleta (issue 245)', () => {
  it('o jogador acha modos, ferramentas comuns e o que vê na cena, sem nada do mestre', () => {
    const lista = ids(contexto());
    expect(lista).toEqual(
      expect.arrayContaining([
        'modo:mover',
        'modo:medir',
        'ferramenta:dados',
        'ferramenta:testes',
        'acao:enquadrar',
        'acao:atalhos',
        'token:tok_1',
        'poi:poi_1',
        'pista:pis_1',
      ]),
    );
    expect(lista).not.toContain('ferramenta:breu');
    expect(lista).not.toContain('acao:iniciar-combate');
    expect(lista).not.toContain('acao:trazer-grupo');
    // A pista ainda não descoberta não aparece nem sem nome.
    expect(lista).not.toContain('pista:pis_2');
  });

  it('o mestre troca de cena (menos a atual) e inicia ou encerra o combate', () => {
    const mapas = [
      { id: 'map_1', nome: 'Rádio' },
      { id: 'map_2', nome: 'Porão' },
    ] as MapaDoCaso[];
    const c = contexto({
      mestre: true,
      mapasDoCaso: mapas,
      visao: visao({ papel: 'mestre', salas: [{ id: 'rom_1', nome: 'Recepção', area: [] }] }),
    });
    const lista = ids(c);
    expect(lista).toEqual(
      expect.arrayContaining([
        'ferramenta:breu',
        'acao:iniciar-combate',
        'acao:trazer-grupo',
        'cena:map_2',
        'sala:rom_1',
      ]),
    );
    expect(lista).not.toContain('cena:map_1');
    expect(lista).not.toContain('acao:encerrar-combate');

    const emCombate = ids({ ...c, combateAtivo: true });
    expect(emCombate).toContain('acao:encerrar-combate');
    expect(emCombate).toContain('acao:proximo-turno');
    expect(emCombate).not.toContain('acao:iniciar-combate');
  });

  it('cada item chama a ação certa', () => {
    const c = contexto({
      mestre: true,
      mapasDoCaso: [{ id: 'map_2', nome: 'Porão' } as MapaDoCaso],
    });
    const achar = (id: string) => comandosDaPaleta(c).find((i) => i.id === id);
    achar('ferramenta:breu')?.executar();
    expect(c.acoes.abrirFerramenta).toHaveBeenCalledWith('breu');
    achar('cena:map_2')?.executar();
    expect(c.acoes.trocarCena).toHaveBeenCalledWith('map_2');
    achar('token:tok_1')?.executar();
    expect(c.acoes.focarToken).toHaveBeenCalledWith(expect.objectContaining({ id: 'tok_1' }));
  });

  it('sem mapa, só o que não depende dele', () => {
    const lista = ids(contexto({ mestre: true, visao: visao({ papel: 'mestre', mapa: null }) }));
    expect(lista).toContain('ferramenta:mapa');
    expect(lista).not.toContain('modo:mover');
    expect(lista).not.toContain('ferramenta:tokens');
    expect(lista).not.toContain('token:tok_1');
  });

  it('Modo Foco para todos; a própria ficha para o jogador; o mini-Escudo para o mestre (issue 246)', () => {
    expect(ids(contexto())).toEqual(expect.arrayContaining(['acao:foco', 'acao:minha-ficha']));
    expect(ids(contexto())).not.toContain('acao:escudo');
    expect(ids(contexto({ temFicha: false }))).not.toContain('acao:minha-ficha');
    const doMestre = ids(contexto({ mestre: true }));
    expect(doMestre).toContain('acao:escudo');
    expect(doMestre).not.toContain('acao:minha-ficha');
    expect(ids(contexto({ celular: true }))).not.toContain('acao:foco');
  });

  it('no celular, o mestre não abre as ferramentas de preparar', () => {
    expect(ids(contexto({ mestre: true, celular: true }))).not.toContain('ferramenta:breu');
  });
});
