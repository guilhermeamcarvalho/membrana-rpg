import { describe, expect, it } from 'vitest';
import type { CasoNoAdmin, PessoaNoAdmin } from '@membrana/shared';
import {
  aparelhosEmTexto,
  atividadeDoCaso,
  backupAtrasado,
  contarPorFiltro,
  entradasEmTexto,
  filtrarPessoas,
  haQuanto,
  muitosAparelhos,
  porFiltro,
  tamanhoEmTexto,
} from './formatos.ts';

const HORA = 60 * 60 * 1000;
const DIA = 24 * HORA;
const agora = new Date('2026-12-28T12:00:00Z').getTime();
const antes = (ms: number) => new Date(agora - ms).toISOString();

describe('formatos da administração', () => {
  it('tamanho em bytes, com vírgula', () => {
    expect(tamanhoEmTexto(0)).toBe('0 B');
    expect(tamanhoEmTexto(512)).toBe('512 B');
    expect(tamanhoEmTexto(1536)).toBe('1,5 KB');
    expect(tamanhoEmTexto(12.34 * 1024 * 1024)).toBe('12,3 MB');
    expect(tamanhoEmTexto(3 * 1024 ** 3)).toBe('3 GB');
  });

  it('há quanto tempo, do mais perto ao mais longe', () => {
    expect(haQuanto(antes(10 * 60 * 1000), agora)).toBe('há menos de 1 hora');
    expect(haQuanto(antes(5 * HORA), agora)).toBe('há 5 h');
    expect(haQuanto(antes(24 * HORA), agora)).toBe('há 1 dia');
    expect(haQuanto(antes(3 * 24 * HORA), agora)).toBe('há 3 dias');
  });

  it('como a pessoa entra', () => {
    expect(entradasEmTexto(['email'])).toBe('E-mail e senha');
    expect(entradasEmTexto(['discord', 'email'])).toBe('E-mail e senha · Discord');
    expect(entradasEmTexto([])).toBe('Sem forma de entrar');
  });

  it('backup atrasado: sem anotação ou com mais de 2 dias', () => {
    expect(backupAtrasado(null, agora)).toBe(true);
    expect(backupAtrasado(antes(30 * HORA), agora)).toBe(false);
    expect(backupAtrasado(antes(49 * HORA), agora)).toBe(true);
  });

  it('a busca acha pelo nome ou pelo e-mail, sem acento e sem caixa', () => {
    const pessoa = (nome: string, email: string | null) => ({ nome, email }) as PessoaNoAdmin;
    const lista = [pessoa('Márcia Lopes', 'marcia@exemplo.com'), pessoa('Caio', null)];
    expect(filtrarPessoas(lista, 'marcia').map((p) => p.nome)).toEqual(['Márcia Lopes']);
    expect(filtrarPessoas(lista, 'EXEMPLO').map((p) => p.nome)).toEqual(['Márcia Lopes']);
    expect(filtrarPessoas(lista, '  ')).toHaveLength(2);
  });

  it('os filtros rápidos: reais, demo, administradores e bloqueadas, com a conta de cada um', () => {
    type P = Pick<PessoaNoAdmin, 'nome' | 'demo' | 'admin' | 'bloqueadaEm'>;
    const p = (nome: string, campos: Partial<P> = {}): P => ({
      nome,
      demo: false,
      admin: false,
      bloqueadaEm: null,
      ...campos,
    });
    const lista = [
      p('Ana', { admin: true }),
      p('Rui', { bloqueadaEm: '2026-12-01T00:00:00Z' }),
      p('Caio'),
      p('Mestre da demo', { demo: true }),
    ];
    const nomes = (f: Parameters<typeof porFiltro>[1]) => porFiltro(lista, f).map((x) => x.nome);
    expect(nomes('todos')).toHaveLength(4);
    expect(nomes('reais')).toEqual(['Ana', 'Rui', 'Caio']);
    expect(nomes('demo')).toEqual(['Mestre da demo']);
    expect(nomes('admins')).toEqual(['Ana']);
    expect(nomes('bloqueados')).toEqual(['Rui']);
    expect(contarPorFiltro(lista)).toEqual({
      todos: 4,
      reais: 3,
      demo: 1,
      admins: 1,
      bloqueados: 1,
    });
  });

  it('aparelhos conectados, com alerta a partir de 4', () => {
    expect(aparelhosEmTexto(0)).toBe('Em nenhum aparelho');
    expect(aparelhosEmTexto(1)).toBe('Em 1 aparelho');
    expect(aparelhosEmTexto(3)).toBe('Em 3 aparelhos');
    expect(muitosAparelhos(3)).toBe(false);
    expect(muitosAparelhos(4)).toBe(true);
  });

  it('a atividade do caso: encerrado, demo, ativo nas últimas 2 semanas, parado ou sem sessões', () => {
    const c = (campos: Partial<CasoNoAdmin>) =>
      ({ ultimaSessaoEm: null, encerradoEm: null, demo: false, ...campos }) as CasoNoAdmin;
    expect(atividadeDoCaso(c({ encerradoEm: antes(DIA), demo: true }), agora).estado).toBe(
      'encerrado',
    );
    expect(atividadeDoCaso(c({ demo: true, ultimaSessaoEm: antes(DIA) }), agora).estado).toBe(
      'demo',
    );
    expect(atividadeDoCaso(c({ ultimaSessaoEm: antes(13 * DIA) }), agora)).toEqual({
      estado: 'ativo',
      rotulo: 'Ativo',
    });
    expect(atividadeDoCaso(c({ ultimaSessaoEm: antes(15 * DIA) }), agora)).toEqual({
      estado: 'parado',
      rotulo: 'Parado',
    });
    expect(atividadeDoCaso(c({}), agora)).toEqual({ estado: 'sem-sessoes', rotulo: 'Sem sessões' });
  });
});
