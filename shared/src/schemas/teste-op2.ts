// Testes de perícia pela ficha: o pedido (POST /personagens/:id/testes) e o registro que fica no
// histórico. O servidor rola e aplica as consequências com regras/op2/teste-da-ficha.ts.
import { z } from 'zod';
import type { Pagina } from '../paginacao.ts';
import type { FalhaCriticaDoTeste } from '../regras/op2/teste-da-ficha.ts';
import { IDS_DAS_PERICIAS_OP2, type AtributoOp2, type PericiaOp2 } from '../regras/op2/pericias.ts';
import type { ResultadoDeTeste } from '../regras/op2/teste.ts';

export const esquemaPedidoDeTeste = z
  .object({
    periciaId: z.enum(IDS_DAS_PERICIAS_OP2, { error: 'Escolha uma das perícias da ficha.' }),
    /** Só o mestre manda; sem ela, o teste sai sem DT e o mestre a define depois. */
    dt: z
      .int({ error: 'A DT precisa ser um número inteiro.' })
      .min(1, { error: 'A DT vai de 1 a 99.' })
      .max(99, { error: 'A DT vai de 1 a 99.' })
      .optional(),
    /**
     * Um aliado ajuda: os passos que a perícia dele dá (d6–d8: 1; d10–d12: 2). Várias ajudas não
     * se somam: vale a melhor (Cap. 4).
     */
    ajuda: z
      .union([z.literal(1), z.literal(2)], {
        error: 'A ajuda dá 1 passo (perícia d6 ou d8 de quem ajuda) ou 2 (d10 ou d12).',
      })
      .optional(),
    /** Gasta 1 de Ímpeto (Executor) para somar um d4. */
    impeto: z.boolean().optional(),
    /** Ocultismo sobre o elemento da afinidade: +1 passo (Cap. 6). */
    afinidade: z.boolean().optional(),
    /** Disciplina contra efeito paranormal ou dano mental, com Mente sã (Intuitivo): +1 passo. */
    menteSa: z.boolean().optional(),
    /**
     * A Disciplina DT 10 de uma transcendência (o preço do NEX, Cap. 5): só com uma pendente na
     * ficha; se falhar, o servidor rola o d4 de PD máximos perdidos.
     */
    transcendencia: z.boolean().optional(),
    /** Habilidades usadas neste teste, como ["gambiarra"]. */
    habilidades: z.array(z.string().trim().min(1).max(40)).max(2).optional(),
  })
  .strict();
export type PedidoDeTeste = z.input<typeof esquemaPedidoDeTeste>;

// A faixa de cada valor (um d10 vai de 1 a 10) é conferida pela regra, que sabe qual dado é qual e
// devolve a mensagem no campo certo. Aqui só se recusa o que nem é um número de dado.
const numeroDeDado = z
  .int({ error: 'Informe um número inteiro.' })
  .min(0, { error: 'Informe um número de 1 para cima.' })
  .max(99, { error: 'Informe um número até 99.' });

/** Na falha crítica: o d8 da tabela e, em Acidente e Frustração, o d4 da perda. */
const esquemaFalhaCriticaInformada = z
  .object({ d8: numeroDeDado, d4: numeroDeDado.optional() })
  .strict();

/** De onde vieram os valores: o botão Rolar do modal (`app`) ou os dados na mão (`mao`). */
export const ORIGENS_DOS_DADOS = ['app', 'mao'] as const;
export type OrigemDosDados = (typeof ORIGENS_DOS_DADOS)[number];

/**
 * Os dados de uma rolagem do ataque, sempre vindos do modal de rolagem: um valor por dado, na ordem
 * atributo, perícia e extras, o d8 da falha crítica e a origem. Sem "só o resultado": o teste
 * oposto precisa do total, da RA e da RB.
 */
export const esquemaDadosInformados = z
  .object({
    valores: z.array(numeroDeDado).min(1).max(4, { error: 'No máximo 4 dados.' }),
    falhaCritica: esquemaFalhaCriticaInformada.optional(),
    /**
     * Os dados de dano rolados com o ataque, na ordem de `dadosDeDanoPedidos`: o d6 da Arma Precisa
     * (só pedido no crítico), o do Disparo letal, os 2d6 do Toque do tempo, o da Fúria rubra e os
     * dos rituais ativos (Arma atroz ampliada, Amaldiçoar arma). No revide, os da arma de quem revida.
     * Não entram no teste.
     */
    dano: z.array(numeroDeDado).max(6, { error: 'No máximo 6 dados de dano.' }).optional(),
    origem: z.enum(ORIGENS_DOS_DADOS, {
      error: 'Diga se os dados foram rolados no app ou na mão.',
    }),
  })
  .strict();
export type DadosInformados = z.infer<typeof esquemaDadosInformados>;

export const VEREDITOS = ['sucesso', 'falha', 'critico', 'falhaCritica'] as const;

/**
 * POST /personagens/:id/testes/informado: o teste com dados físicos (o `test.report` da mesa). O
 * pedido é o mesmo do teste virtual, mais o que o jogador rolou na mão.
 */
export const esquemaTesteInformado = esquemaPedidoDeTeste
  .extend({
    resultado: z.discriminatedUnion(
      'modo',
      [
        /** "Informar os dados": um valor por dado, na ordem atributo, perícia e extras. */
        z
          .object({
            modo: z.literal('dados'),
            valores: z.array(numeroDeDado).min(1).max(4, { error: 'No máximo 4 dados.' }),
          })
          .strict(),
        /** "Só o resultado": o veredito e, se o teste pedir, a soma, o maior e o menor. */
        z
          .object({
            modo: z.literal('veredito'),
            veredito: z.enum(VEREDITOS, { error: 'Diga como foi o teste.' }),
            soma: numeroDeDado.optional(),
            maior: numeroDeDado.optional(),
            menor: numeroDeDado.optional(),
          })
          .strict(),
      ],
      { error: 'Informe os dados ou só o resultado.' },
    ),
    /** Na falha crítica: o d8 da tabela e, em Acidente e Frustração, o d4 da perda. */
    falhaCritica: esquemaFalhaCriticaInformada.optional(),
  })
  .strict();
export type TesteInformado = z.input<typeof esquemaTesteInformado>;

/**
 * O registro como o jogador recebe (pela mesa, pelo histórico e pela resposta da rota de testes):
 * sem DT, veredito e falha crítica. Os `efeitos` dizem o que mudou na ficha, mas também entregam
 * o veredito ("Falha crítica (Acidente)…", "Ímpeto +1"): vão só para o `dono` do personagem.
 */
export function registroParaJogador(
  registro: RegistroDeTeste,
  { dono }: { dono: boolean },
): RegistroDeTeste {
  const r = registro.resultado;
  const totalTiradoDaDt = r.soVeredito !== undefined && !r.soVeredito.soma;
  const resultado: ResultadoParaJogador = {
    dados: r.dados,
    ra: r.ra,
    rb: r.rb,
    informado: r.informado,
    ...(r.soVeredito && { soVeredito: r.soVeredito }),
    ...(!totalTiradoDaDt && r.total !== undefined && { total: r.total }),
  };
  return { ...registro, resultado, falhaCritica: null, efeitos: dono ? registro.efeitos : [] };
}

/** Quem rolou: o app (virtual) ou o jogador, que informou os valores (físico). */
export type OrigemDoTeste = 'virtual' | 'fisico';

/**
 * O resultado como o jogador recebe: sem a DT e o veredito, que só o mestre vê. No "só o resultado"
 * sem a soma, o total é tirado da DT (RF-85) e também não vai.
 */
export type ResultadoParaJogador = Omit<ResultadoDeTeste, 'dt' | 'veredito' | 'total'> & {
  total?: number;
  dt?: undefined;
  veredito?: undefined;
};

/** O resultado de um registro: completo para o mestre, sem DT e veredito para o jogador. */
export type ResultadoVisto = ResultadoDeTeste | ResultadoParaJogador;

/** Um teste no histórico da ficha ou da mesa. */
export interface RegistroDeTeste {
  id: string;
  personagemId: string;
  /** Nome na ficha na hora do teste; opcional para registros antigos. */
  personagemNome?: string | undefined;
  /** O caso onde o teste aconteceu, se o personagem estava num. */
  campanhaId: string | null;
  /** Quem pediu o teste (o jogador ou o mestre). Nulo se a conta foi apagada. */
  autor: { id: string; nome: string } | null;
  periciaId: PericiaOp2;
  atributo: AtributoOp2;
  origem: OrigemDoTeste;
  resultado: ResultadoVisto;
  /** Nula também para o jogador: o efeito da tabela entrega o veredito (está nos `efeitos`). */
  falhaCritica: FalhaCriticaDoTeste | null;
  /** O que mudou na ficha: "Gambiarra usada: −2 PV.", "Ímpeto +1 (2/3)." */
  efeitos: string[];
  /** ISO. */
  em: string;
}

/** GET /api/personagens/:id/testes: uma página do histórico, do mais novo para o mais antigo. */
export interface RespostaDoHistorico {
  testes: RegistroDeTeste[];
  pagina: Pagina;
}
