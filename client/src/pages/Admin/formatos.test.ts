import { describe, expect, it } from 'vitest';
import type { PessoaNoAdmin } from '@membrana/shared';
import {
  backupAtrasado,
  entradasEmTexto,
  filtrarPessoas,
  haQuanto,
  tamanhoEmTexto,
} from './formatos.ts';

const HORA = 60 * 60 * 1000;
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
});
