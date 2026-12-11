import { describe, expect, it } from 'vitest';
import { modoAtivo, type SituacaoDoPalco } from './modoAtivo.ts';

const parado: SituacaoDoPalco = {
  painel: null,
  modo: 'mover',
  escolhendoGrupo: false,
  escolhendoPoi: false,
  escolhendoPista: false,
  escolhendoPassagem: false,
  desenhandoPassagem: null,
  breuRevela: false,
  desenhandoSala: null,
};

describe('modo ativo no palco (issue 245)', () => {
  it('Mover é o padrão: sem pílula', () => {
    expect(modoAtivo(parado)).toBeNull();
    expect(modoAtivo({ ...parado, painel: 'tokens' })).toBeNull();
    expect(modoAtivo({ ...parado, painel: 'salas' })).toBeNull();
  });

  it('medir, marcar, breu, névoa e sala dizem o que fazem e de onde se sai', () => {
    expect(modoAtivo({ ...parado, modo: 'medir' })).toEqual({
      texto: 'Medindo distância',
      origem: 'modo',
    });
    expect(modoAtivo({ ...parado, modo: 'marcar' })?.origem).toBe('modo');
    expect(modoAtivo({ ...parado, painel: 'breu' })).toEqual({
      texto: 'Desenhando Breu',
      origem: 'painel',
    });
    expect(modoAtivo({ ...parado, painel: 'breu', breuRevela: true })?.texto).toBe(
      'Revelando Breu',
    );
    expect(modoAtivo({ ...parado, painel: 'nevoa' })?.texto).toBe('Desenhando Névoa');
    expect(modoAtivo({ ...parado, painel: 'salas', desenhandoSala: 'nova' })).toEqual({
      texto: 'Desenhando sala',
      origem: 'sala',
    });
  });

  it('escolher um ponto passa na frente de tudo', () => {
    expect(modoAtivo({ ...parado, painel: 'breu', modo: 'medir', escolhendoGrupo: true })).toEqual({
      texto: 'Clique no mapa onde o grupo deve ficar.',
      origem: 'escolha',
    });
    expect(modoAtivo({ ...parado, desenhandoPassagem: 'poligono' })?.texto).toMatch(
      /^Clique os cantos/,
    );
  });

  it('com uma ferramenta que toma o clique, ela vence o modo Medir', () => {
    expect(modoAtivo({ ...parado, painel: 'breu', modo: 'medir' })?.origem).toBe('painel');
  });
});
