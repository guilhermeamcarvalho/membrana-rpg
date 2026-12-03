import { describe, expect, it } from 'vitest';
import { ErroDeRegra, rngComSemente } from '../dados.ts';
import {
  abrirTrancaComChave,
  aplicarTentativaDeDesafio,
  criarEstadoDaTranca,
  criarEstadoDoDesafio,
  ehEstadoDaTranca,
  liberarDesafio,
  OBSTACULOS_OP2,
  reiniciarTranca,
  sortearNovaSenhaDaTranca,
  sortearSenhaDaTranca,
  TENTATIVAS_MAXIMAS_PADRAO,
  tentativasDeDestrancar,
} from './desafios.ts';

describe('desafios de acesso (#84)', () => {
  it('define tentativas por dado de Crime e usa o mesmo teto padrão', () => {
    expect(TENTATIVAS_MAXIMAS_PADRAO).toBe(6);
    expect(tentativasDeDestrancar('d4')).toBe(1);
    expect(tentativasDeDestrancar('d8')).toBe(3);
    expect(tentativasDeDestrancar('d12')).toBe(5);
  });

  it('esgotar as tentativas trava o ponto até o mestre liberar', () => {
    let estado = criarEstadoDoDesafio('destrancar', { tentativasMaximas: 2 });
    estado = aplicarTentativaDeDesafio(estado, { sucesso: false, dica: 'baixo' });
    expect(estado.travado).toBe(false);
    expect(estado.tentativasUsadas).toBe(1);

    estado = aplicarTentativaDeDesafio(estado, { sucesso: false, dica: 'alto' });
    expect(estado.travado).toBe(true);
    expect(estado.resolvido).toBe(false);

    expect(() => aplicarTentativaDeDesafio(estado, { sucesso: true })).toThrow(ErroDeRegra);

    estado = liberarDesafio(estado);
    expect(estado.travado).toBe(false);
    expect(estado.tentativasUsadas).toBe(0);

    estado = aplicarTentativaDeDesafio(estado, { sucesso: true });
    expect(estado.resolvido).toBe(true);
    expect(aplicarTentativaDeDesafio(estado, { sucesso: false })).toBe(estado);
  });

  it('arrombar soma progresso até atingir a meta', () => {
    expect(criarEstadoDoDesafio('arrombar').meta).toBe(10);

    let estado = criarEstadoDoDesafio('arrombar', { meta: 15 });
    estado = aplicarTentativaDeDesafio(estado, { sucesso: false });
    expect(estado.progresso).toBe(0);

    estado = aplicarTentativaDeDesafio(estado, { sucesso: true, valorObtido: 8 });
    expect(estado.resolvido).toBe(false);
    expect(estado.progresso).toBe(8);

    estado = aplicarTentativaDeDesafio(estado, { sucesso: true, valorObtido: 9 });
    expect(estado.progresso).toBe(15);
    expect(estado.resolvido).toBe(true);
  });
});

describe('tranca configurada (#195)', () => {
  const cofre = OBSTACULOS_OP2[3];
  const config = {
    dados: { quantidade: cofre.quantidade, faces: cofre.faces },
    tentativasMaximas: cofre.tentativasMaximas,
    arrombar: { dt: cofre.arrombarDt, pa: cofre.pa },
  };

  it('sorteia a senha dentro do dado configurado e identifica o tipo de estado', () => {
    const rng = rngComSemente(42);
    const senha = sortearSenhaDaTranca({ quantidade: 4, faces: 6 }, rng);
    expect(senha).toHaveLength(4);
    for (const v of senha) {
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(6);
    }

    const estado = criarEstadoDaTranca(config, rng);
    expect(ehEstadoDaTranca(estado)).toBe(true);
    expect(ehEstadoDaTranca(criarEstadoDoDesafio('hack'))).toBe(false);
    expect(ehEstadoDaTranca(null)).toBe(false);
    expect(estado.senha).toHaveLength(3);
    for (const v of estado.senha) {
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(8);
    }
    expect(estado.aberta).toBe(false);
    expect(estado.emperrada).toBe(false);
    expect(estado.tentativasUsadas).toBe(0);
    expect(estado.progressoArrombar).toBe(0);
    expect(estado.historico).toEqual([]);
  });

  it('permite sortear nova senha, abrir com a chave e reiniciar a tranca', () => {
    const rng = rngComSemente(7);
    const inicial = criarEstadoDaTranca(config, rng);
    const modificada = {
      ...inicial,
      tentativasUsadas: 4,
      emperrada: true,
      progressoArrombar: 12,
      historico: [
        {
          palpite: [1, 2, 3],
          dicas: ['errado', 'errado', 'errado'] as ('certo' | 'outroLugar' | 'errado')[],
        },
      ],
    };

    const reSorteada = sortearNovaSenhaDaTranca(modificada, config, rng);
    expect(reSorteada.senha).not.toEqual(inicial.senha);
    expect(reSorteada.tentativasUsadas).toBe(4);
    expect(reSorteada.emperrada).toBe(true);
    expect(reSorteada.historico).toEqual([]);

    const aberta = abrirTrancaComChave(reSorteada);
    expect(aberta.aberta).toBe(true);
    expect(aberta.emperrada).toBe(true);

    const reiniciada = reiniciarTranca(aberta, config, rng);
    expect(reiniciada.aberta).toBe(false);
    expect(reiniciada.emperrada).toBe(false);
    expect(reiniciada.tentativasUsadas).toBe(0);
    expect(reiniciada.progressoArrombar).toBe(0);
    expect(reiniciada.historico).toEqual([]);
    expect(reiniciada.senha).toHaveLength(3);
  });
});
