// Moldes de área no mapa (issue 238): círculo, cone e linha para mostrar onde algo acontece (a
// granada, a fumaça, o ritual). Qualquer pessoa do caso põe um, e todos veem; muda ou tira quem pôs,
// ou o mestre. São do mapa ativo: saem na troca de cena. Resolver o efeito (testes e dano) é do
// mestre, no combate (`combat.areaDeclare`).
import { MOLDES_NO_MAPA, podeConduzirMesa, type EventoDaMesaSemSeq } from '@membrana/shared';
import { novoId } from '../../db/ids.ts';
import { exigirMapa, Recusa, type Contexto, type Tratadores } from './contexto.ts';

const moldesMudaram = (ctx: Contexto): EventoDaMesaSemSeq[] => [
  { type: 'template.changed', moldes: ctx.estado.moldes ?? [] },
];

function exigirMolde(ctx: Contexto, moldeId: string) {
  const molde = ctx.estado.moldes?.find((m) => m.id === moldeId);
  if (!molde) throw new Recusa('Esse molde não está mais no mapa.');
  if (molde.autorId !== ctx.quem.id && !podeConduzirMesa(ctx.quem, ctx.campanha)) {
    throw new Recusa('Só quem pôs o molde, ou o mestre, mexe nele.');
  }
  return molde;
}

export const tratadoresDosMoldes: Tratadores = {
  'template.place'(ctx, { molde, nome }) {
    exigirMapa(ctx);
    const moldes = ctx.estado.moldes ?? [];
    if (moldes.length >= MOLDES_NO_MAPA) {
      throw new Recusa(
        `O mapa já tem ${String(MOLDES_NO_MAPA)} moldes: tire algum antes de pôr outro.`,
      );
    }
    ctx.estado.moldes = [
      ...moldes,
      { id: novoId('mld'), autorId: ctx.quem.id, molde, ...(nome && { nome }) },
    ];
    return moldesMudaram(ctx);
  },

  'template.update'(ctx, { moldeId, molde }) {
    exigirMapa(ctx);
    const atual = exigirMolde(ctx, moldeId);
    ctx.estado.moldes = (ctx.estado.moldes ?? []).map((m) =>
      m.id === atual.id ? { ...m, molde } : m,
    );
    return moldesMudaram(ctx);
  },

  'template.remove'(ctx, { moldeId }) {
    if (moldeId === undefined) {
      if (!podeConduzirMesa(ctx.quem, ctx.campanha)) {
        throw new Recusa('Só o mestre limpa todos os moldes.');
      }
      ctx.estado.moldes = [];
    } else {
      exigirMolde(ctx, moldeId);
      ctx.estado.moldes = (ctx.estado.moldes ?? []).filter((m) => m.id !== moldeId);
    }
    return moldesMudaram(ctx);
  },
};
