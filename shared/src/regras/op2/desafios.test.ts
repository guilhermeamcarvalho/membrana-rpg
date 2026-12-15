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
  tentarArrombar,
  tentarDestrancar,
  tentativasDeDestrancar,
  tentativasPorRodada,
  compararPalpite,
  type ConfigDaTranca,
  type DicaDaTranca,
  type EstadoDaTranca,
} from './desafios.ts';
import { fichaDoDavi } from './exemplos.ts';
import type { FichaOp2 } from '../../schemas/ficha-op2.ts';

describe('desafios de acesso (#84)', () => {
  it('define tentativas por dado de Crime e usa o mesmo teto padrão', () => {
    expect(TENTATIVAS_MAXIMAS_PADRAO).toBe(6);
    expect(tentativasDeDestrancar('d4')).toBeNull();
    expect(tentativasDeDestrancar('d6')).toBe(2);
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
          dicas: ['baixo', 'alto', 'baixo'] as DicaDaTranca[],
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

describe('destrancar: adivinhar a senha (#196)', () => {
  const cadeado: ConfigDaTranca = {
    dados: { quantidade: 2, faces: 4 },
    tentativasMaximas: 6,
    arrombar: { dt: 6, pa: 6 },
  };
  const trancada = (senha: number[]): EstadoDaTranca => ({
    tipo: 'tranca',
    senha,
    tentativasUsadas: 0,
    emperrada: false,
    progressoArrombar: 0,
    aberta: false,
    historico: [],
  });

  it('responde baixo, alto ou exato em cada número, na ordem', () => {
    expect(compararPalpite([2, 4], [3, 1])).toEqual(['baixo', 'alto']);
    expect(compararPalpite([4, 1], [3, 1])).toEqual(['alto', 'exato']);
    expect(() => compararPalpite([1], [3, 1])).toThrow(ErroDeRegra);
  });

  it('segue o exemplo do livro: 3-1 abre na 3ª tentativa e guarda o histórico', () => {
    let r = tentarDestrancar(trancada([3, 1]), cadeado, [2, 2], 'p1');
    expect(r.dicas).toEqual(['baixo', 'alto']);
    expect(r.abriu).toBe(false);
    r = tentarDestrancar(r.estado, cadeado, [4, 1], 'p2');
    expect(r.dicas).toEqual(['alto', 'exato']);
    r = tentarDestrancar(r.estado, cadeado, [3, 1], 'p1');
    expect(r.abriu).toBe(true);
    expect(r.estado.aberta).toBe(true);
    expect(r.estado.tentativasUsadas).toBe(3);
    expect(r.estado.historico.map((h) => h.personagemId)).toEqual(['p1', 'p2', 'p1']);
    expect(() => tentarDestrancar(r.estado, cadeado, [3, 1])).toThrow('já está aberta');
  });

  it('recusa palpite com tamanho ou números fora do dado', () => {
    expect(() => tentarDestrancar(trancada([3, 1]), cadeado, [1, 2, 3])).toThrow('2 números');
    expect(() => tentarDestrancar(trancada([3, 1]), cadeado, [0, 2])).toThrow('de 1 a 4');
    expect(() => tentarDestrancar(trancada([3, 1]), cadeado, [5, 2])).toThrow('de 1 a 4');
    const umDado: ConfigDaTranca = { ...cadeado, dados: { quantidade: 1, faces: 6 } };
    expect(() => tentarDestrancar(trancada([4]), umDado, [1, 2])).toThrow(
      'Coloque 1 número, um por dado.',
    );
  });

  it('errou as 6: a 7ª emperra sem conferir, e daí em diante recusa', () => {
    let estado = trancada([3, 1]);
    for (let i = 0; i < 6; i++) estado = tentarDestrancar(estado, cadeado, [1, 1]).estado;
    expect(estado.emperrada).toBe(false);
    const setima = tentarDestrancar(estado, cadeado, [3, 1]);
    expect(setima.emperrou).toBe(true);
    expect(setima.abriu).toBe(false);
    expect(setima.estado.emperrada).toBe(true);
    expect(setima.estado.historico).toHaveLength(6);
    expect(() => tentarDestrancar(setima.estado, cadeado, [3, 1])).toThrow('emperrou');
  });
});

describe('tentativas de destrancar por rodada (#196)', () => {
  const gazuas = { id: 'gazuas', nome: 'Gazuas', descricao: '', espacos: 0 };
  const ficha = (mudar: Partial<FichaOp2> = {}, crime: FichaOp2['pericias']['crime'] = 'd6') => {
    const base = fichaDoDavi();
    return {
      ...base,
      ocupacao: 'Policial',
      pericias: { ...base.pericias, crime },
      itens: [gazuas],
      ...mudar,
    };
  };
  const total = (f: FichaOp2) => {
    const r = tentativasPorRodada(f);
    if (!r.pode) throw new Error(r.motivo);
    return r.total;
  };

  it('Crime d4 não destranca', () => {
    const r = tentativasPorRodada(ficha({}, 'd4'));
    expect(r.pode).toBe(false);
  });

  it('base pelo Crime, −1 sem gazuas', () => {
    expect(total(ficha())).toBe(2);
    expect(total(ficha({}, 'd12'))).toBe(5);
    expect(total(ficha({ itens: [] }))).toBe(1);
    const r = tentativasPorRodada(ficha({ itens: [] }));
    expect(r.pode && r.texto).toBe('Crime d6: 2 · sem gazuas: -1 → 1 por rodada');
  });

  it('acha as gazuas pelo nome, sem acento nem maiúscula', () => {
    expect(total(ficha({ itens: [{ ...gazuas, nome: 'Kit de GAZUA' }] }))).toBe(2);
  });

  it('Criminoso com Mão leve e Profissional, Crime d6 e gazuas: 4 por rodada', () => {
    expect(total(ficha({ ocupacao: 'Criminoso' }))).toBe(3);
    expect(total(ficha({ ocupacao: 'Criminoso', especializado: true }))).toBe(4);
  });

  it('Técnico com Tudo tem um jeito: +1 da especialização e +1 do +d4 só com gazuas', () => {
    expect(total(ficha({ ocupacao: 'Técnico' }))).toBe(2);
    expect(total(ficha({ ocupacao: 'Técnico', especializado: true }))).toBe(4);
    expect(total(ficha({ ocupacao: 'Técnico', especializado: true, itens: [] }))).toBe(2);
  });

  it('passos em Crime somam ou tiram, e a Mão trêmula tira 1', () => {
    const machucado = {
      alvo: 'crime' as const,
      passos: -1,
      origem: 'Machucado',
      duracao: 'cena' as const,
    };
    expect(total(ficha({ modificadores: [machucado] }))).toBe(1);
    expect(total(ficha({ modificadores: [{ ...machucado, passos: 2, origem: 'Bênção' }] }))).toBe(
      4,
    );
    expect(total(ficha({ marcas: ['Mão trêmula'] }, 'd8'))).toBe(2);
    expect(total(ficha({ marcas: ['Mãos trêmulas'] }, 'd8'))).toBe(2);
    // Passo em outra perícia não mexe no destrancar.
    expect(total(ficha({ modificadores: [{ ...machucado, alvo: 'luta' }] }))).toBe(2);
  });

  it('nunca menos que 1', () => {
    const f = ficha({
      itens: [],
      marcas: ['Mão trêmula'],
      modificadores: [{ alvo: 'crime', passos: -3, origem: 'Pânico', duracao: 'cena' }],
    });
    expect(total(f)).toBe(1);
    const r = tentativasPorRodada(f);
    expect(r.pode && r.texto).toContain('(mínimo 1)');
  });
});

describe('arrombar com Atletismo (#197)', () => {
  const gaveta: ConfigDaTranca = {
    dados: { quantidade: 2, faces: 4 },
    tentativasMaximas: 6,
    arrombar: { dt: 6, pa: 6 },
  };
  const trancada: EstadoDaTranca = {
    tipo: 'tranca',
    senha: [3, 1],
    tentativasUsadas: 0,
    emperrada: false,
    progressoArrombar: 0,
    aberta: false,
    historico: [],
  };

  it('gaveta (DT 6, PA 6): duas tentativas que passam com RA 3 abrem', () => {
    let r = tentarArrombar(trancada, gaveta, { passou: true, ra: 3 });
    expect(r).toMatchObject({ abriu: false, estado: { progressoArrombar: 3, aberta: false } });
    r = tentarArrombar(r.estado, gaveta, { passou: true, ra: 3 });
    expect(r).toMatchObject({ abriu: true, estado: { progressoArrombar: 6, aberta: true } });
    expect(r.estado.tentativasUsadas).toBe(0);
  });

  it('falhar não soma; a soma para na PA', () => {
    expect(tentarArrombar(trancada, gaveta, { passou: false, ra: 4 }).estado).toBe(trancada);
    const r = tentarArrombar({ ...trancada, progressoArrombar: 5 }, gaveta, {
      passou: true,
      ra: 4,
    });
    expect(r.estado.progressoArrombar).toBe(6);
  });

  it('a tranca emperrada ainda se arromba; a aberta, não', () => {
    const emperrada = { ...trancada, emperrada: true, progressoArrombar: 4 };
    expect(tentarArrombar(emperrada, gaveta, { passou: true, ra: 2 }).abriu).toBe(true);
    expect(() =>
      tentarArrombar({ ...trancada, aberta: true }, gaveta, { passou: true, ra: 2 }),
    ).toThrow('já está aberta');
  });
});
