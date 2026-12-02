// Configuração de um sistema de jogo, guardada em game_systems.config.
// Por enquanto só Ordem Paranormal II, com regras em código (shared/regras/op2).
// Referência: docs/regras-do-jogo.md.
import { z } from 'zod';
import { ATRIBUTOS_OP2, PERICIAS_OP2 } from './regras/op2/pericias.ts';

/** Os tipos de sistema que o app conhece. */
export const TIPOS_DE_SISTEMA = ['op2'] as const;
export type TipoDeSistema = (typeof TIPOS_DE_SISTEMA)[number];

export const DADOS = ['d4', 'd6', 'd8', 'd10', 'd12'] as const;
export const esquemaDado = z.enum(DADOS);

const idCurto = z
  .string()
  .regex(/^[a-z][a-z0-9-]*$/, { error: 'use minúsculas, números e hífen, como "fisico"' });

const esquemaAtributo = z.object({ id: idCurto, nome: z.string().min(1) });

/** Recurso como PV e PD: base mais o valor máximo dos dados de alguns atributos. */
const esquemaRecurso = z.object({
  nome: z.string().min(1),
  base: z.int().min(0),
  somaMaximoDe: z.array(idCurto),
});

function semRepetir(lista: { id: string }[]) {
  return new Set(lista.map((item) => item.id)).size === lista.length;
}

export const esquemaConfigOp2 = z
  .object({
    versao: z.literal(1),
    dados: z.array(esquemaDado).min(1),
    atributos: z.array(esquemaAtributo).min(1),
    pericias: z.array(esquemaAtributo.extend({ atributo: idCurto })).min(1),
    recursos: z.object({ pv: esquemaRecurso, pd: esquemaRecurso }),
    dtPadrao: z.int().min(1),
  })
  .superRefine((config, ctx) => {
    const atributos = new Set(config.atributos.map((a) => a.id));
    if (!semRepetir(config.atributos))
      ctx.addIssue({ code: 'custom', path: ['atributos'], message: 'atributo repetido' });
    if (!semRepetir(config.pericias))
      ctx.addIssue({ code: 'custom', path: ['pericias'], message: 'perícia repetida' });
    config.pericias.forEach((pericia, i) => {
      if (!atributos.has(pericia.atributo))
        ctx.addIssue({
          code: 'custom',
          path: ['pericias', i, 'atributo'],
          message: `"${pericia.nome}" aponta para o atributo "${pericia.atributo}", que não existe`,
        });
    });
    for (const nome of ['pv', 'pd'] as const) {
      for (const id of config.recursos[nome].somaMaximoDe) {
        if (!atributos.has(id))
          ctx.addIssue({
            code: 'custom',
            path: ['recursos', nome, 'somaMaximoDe'],
            message: `atributo "${id}" não existe`,
          });
      }
    }
  });

export type ConfigOp2 = z.infer<typeof esquemaConfigOp2>;

/* ---------- Ordem Paranormal II ---------- */

export const ID_OP2 = 'sys_op2';

export const CONFIG_OP2: ConfigOp2 = {
  versao: 1,
  dados: [...DADOS],
  // A lista vem de regras/op2/pericias.ts: a ficha, as regras e o config usam a mesma.
  atributos: ATRIBUTOS_OP2.map(({ id, nome }) => ({ id, nome })),
  pericias: PERICIAS_OP2.map(({ id, nome, atributo }) => ({ id, nome, atributo })),
  recursos: {
    pv: { nome: 'PV', base: 4, somaMaximoDe: ['fisico'] },
    pd: { nome: 'PD', base: 0, somaMaximoDe: ['mente', 'emocao'] },
  },
  dtPadrao: 7,
};
