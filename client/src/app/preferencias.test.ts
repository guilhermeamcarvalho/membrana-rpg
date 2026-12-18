import { afterEach, describe, expect, it, vi } from 'vitest';
import { caso } from '../teste/apoio.tsx';
import { PREFERENCIAS_PADRAO } from '@membrana/shared';
import { hora, quandoCurto } from '../casos/formatos.ts';
import { mesaAbertaAgora } from '../pages/Central/index.tsx';
import {
  aplicarEstiloDados,
  aplicarPreferencias,
  aplicarTema,
  dados3dAtivos,
  dadosAnimados,
  estiloDadosGuardado,
  partesNoFuso,
  rolagemNoModal3d,
  suportaWebGL,
  temaGuardado,
  verDadosDosOutros,
} from './preferencias.ts';

afterEach(() => {
  aplicarPreferencias(PREFERENCIAS_PADRAO);
  vi.unstubAllGlobals();
});

describe('fuso horário do Perfil', () => {
  // 21/11/2026 (sábado), 00:30 em UTC.
  const MEIA_NOITE_UTC = new Date('2026-11-21T00:30:00.000Z');

  it('com fuso escolhido, a hora e o dia são os de lá', () => {
    aplicarPreferencias({ ...PREFERENCIAS_PADRAO, fuso: 'America/Sao_Paulo' });
    expect(partesNoFuso(MEIA_NOITE_UTC)).toEqual({
      diaDaSemana: 5,
      dia: 20,
      mes: 11,
      horas: 21,
      minutos: 30,
    });
    expect(hora(MEIA_NOITE_UTC)).toBe('21h30');
    expect(quandoCurto(MEIA_NOITE_UTC.toISOString())).toBe('sex 20/11, 21h30');

    aplicarPreferencias({ ...PREFERENCIAS_PADRAO, fuso: 'Europe/Lisbon' });
    expect(quandoCurto(MEIA_NOITE_UTC.toISOString())).toBe('sáb 21/11, 0h30');
  });

  it('sem fuso, vale o do aparelho', () => {
    const local = new Date(2026, 10, 20, 21, 5);
    expect(hora(local)).toBe('21h05');
  });
});

describe('animação dos dados', () => {
  it('liga e desliga pelo Perfil; "menos movimento" sempre desliga', () => {
    expect(dadosAnimados()).toBe(true);
    aplicarPreferencias({ ...PREFERENCIAS_PADRAO, animacaoDosDados: false });
    expect(dadosAnimados()).toBe(false);

    aplicarPreferencias(PREFERENCIAS_PADRAO);
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduced-motion') }));
    expect(dadosAnimados()).toBe(false);
  });

  it('dados 3D exigem animação ligada, preferência 3D e suporte a WebGL', () => {
    expect(suportaWebGL()).toBe(false);
    expect(dados3dAtivos()).toBe(false);

    const espiao = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockImplementation((() => ({})) as unknown as HTMLCanvasElement['getContext']);

    expect(suportaWebGL()).toBe(true);
    expect(suportaWebGL()).toBe(true);
    expect(dados3dAtivos()).toBe(true);
    expect(dados3dAtivos()).toBe(true);
    expect(espiao).toHaveBeenCalledTimes(1);
    expect(verDadosDosOutros()).toBe('todos');
    expect(rolagemNoModal3d()).toBe('mapa');

    aplicarPreferencias({
      ...PREFERENCIAS_PADRAO,
      dados3d: false,
      verDadosDosOutros: 'meus',
      rolagemNoModal3d: 'bandeja',
    });
    expect(dados3dAtivos()).toBe(false);
    expect(verDadosDosOutros()).toBe('meus');
    expect(rolagemNoModal3d()).toBe('bandeja');

    aplicarPreferencias({ ...PREFERENCIAS_PADRAO, animacaoDosDados: false, dados3d: true });
    expect(dados3dAtivos()).toBe(false);

    aplicarPreferencias(PREFERENCIAS_PADRAO);
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduced-motion') }));
    expect(dados3dAtivos()).toBe(false);

    vi.restoreAllMocks();
  });
});

describe('abrir direto na mesa', () => {
  it('escolhe o caso em curso com a mesa aberta mais recente', () => {
    const casos = [
      caso({ id: 'a', mesaAbertaDesde: '2026-12-02T20:00:00.000Z' }),
      caso({ id: 'b', mesaAbertaDesde: '2026-12-02T21:00:00.000Z' }),
      caso({ id: 'c', mesaAbertaDesde: '2026-12-02T22:00:00.000Z', situacao: 'encerrado' }),
      caso({ id: 'd' }),
    ];
    expect(mesaAbertaAgora(casos)?.id).toBe('b');
    expect(mesaAbertaAgora([caso({ id: 'd' })])).toBeNull();
  });
});

describe('tema do Perfil (RF-82)', () => {
  afterEach(() => {
    localStorage.clear();
    document.head.querySelector('meta[name="theme-color"]')?.remove();
  });

  it('papel marca a raiz, guarda no aparelho e pinta a barra do navegador', () => {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.content = 'cor-escura';
    document.head.append(meta);

    aplicarPreferencias({ ...PREFERENCIAS_PADRAO, tema: 'papel' });
    expect(document.documentElement.dataset['tema']).toBe('papel');
    expect(temaGuardado()).toBe('papel');

    aplicarTema('escuro');
    expect(document.documentElement.dataset['tema']).toBeUndefined();
    expect(temaGuardado()).toBe('escuro');
    expect(meta.content).toBe('cor-escura');
  });

  it('sem nada guardado, o tema é o escuro', () => {
    expect(temaGuardado()).toBe('escuro');
  });
});

describe('estilo dos dados do Perfil (RF-82)', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('marca a raiz, guarda no aparelho e volta ao padrão quando clássico', () => {
    aplicarPreferencias({ ...PREFERENCIAS_PADRAO, estiloDados: 'obsidiana' });
    expect(document.documentElement.dataset['estiloDados']).toBe('obsidiana');
    expect(estiloDadosGuardado()).toBe('obsidiana');

    aplicarEstiloDados('classico');
    expect(document.documentElement.dataset['estiloDados']).toBeUndefined();
    expect(estiloDadosGuardado()).toBe('classico');
  });

  it('sem valor válido guardado, usa clássico', () => {
    expect(estiloDadosGuardado()).toBe('classico');
    localStorage.setItem('membrana:estilo-dados', 'desconhecido');
    expect(estiloDadosGuardado()).toBe('classico');
  });
});
