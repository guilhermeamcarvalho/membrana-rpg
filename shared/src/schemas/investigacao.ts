// O quadro de perícias de um ponto de interesse (Cap. 7, "O ponto de interesse"): cada perícia que
// o ponto oferece e as informações que ela dá, cada uma com a sua DT. Fica num arquivo à parte
// porque o ponto da mesa (schemas/mesa.ts) e o NPC do Escudo (schemas/escudo.ts) usam o mesmo
// quadro, e mesa.ts já importa escudo.ts.
import { z } from 'zod';

const textoDaInformacao = z.string().max(5000, { error: 'No máximo 5000 caracteres.' });

/**
 * Perícia disponível no ponto. A DT não fica aqui: cada informação tem a sua (#193). Oculta, só o
 * mestre sabe que ela existe: o jogador não vê o teste nem as informações dela até o mestre revelar.
 */
export const esquemaPericiaDoPoi = z
  .object({
    periciaId: z.string().trim().min(1).max(40),
    oculta: z.boolean().optional(),
  })
  .strict();
/** Uma informação do ponto: sai só pela sua perícia, a partir da sua DT (`nivel`). */
export const esquemaInformacaoDoPoi = z
  .object({
    id: z.string().trim().min(1).max(40),
    periciaId: z.string().trim().min(1).max(40),
    nivel: z.int().min(1).max(30),
    texto: textoDaInformacao,
    descoberta: z.boolean().optional(),
  })
  .strict();

export type PericiaDoPoi = z.infer<typeof esquemaPericiaDoPoi>;
export type InformacaoDoPoi = z.infer<typeof esquemaInformacaoDoPoi>;

/**
 * O que um NPC do Escudo sabe, preparado fora do ao vivo: o modelo do ponto de interesse que o
 * token dele ganha ao entrar no mapa. Cada token recebe uma cópia, que o mestre ajusta na cena.
 */
export const esquemaInvestigacaoDoNpc = z
  .object({
    /** Lida em voz alta na primeira vez que alguém investiga o NPC. */
    descricao: textoDaInformacao,
    pericias: z.array(esquemaPericiaDoPoi).max(20),
    informacoes: z.array(esquemaInformacaoDoPoi).max(30),
  })
  .strict();

export type InvestigacaoDoNpc = z.infer<typeof esquemaInvestigacaoDoNpc>;
