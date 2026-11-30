// Ações de grupo do mestre na mesa (#96): pedir teste a todos, dano emocional em todos (-d4/-d6 PD)
// e descanso (+2 PD). Só o mestre pode disparar.
import { podeConduzirMesa, rolar, type EventoDaMesaSemSeq } from '@membrana/shared';
import { novoId } from '../../db/ids.ts';
import { Recusa, type Contexto, type Tratadores } from './contexto.ts';

function exigirMestre(ctx: Contexto) {
  if (!podeConduzirMesa(ctx.quem, ctx.campanha)) {
    throw new Recusa('Só o mestre deste caso pode executar ações de grupo.');
  }
}

export const tratadoresDeGrupo: Tratadores = {
  'group.requestTest'(ctx, cmd) {
    exigirMestre(ctx);
    // Guardado no estado (só o mestre recebe): o teste do jogador nessa perícia usa esta DT.
    ctx.estado.pedidoDeTeste = { periciaId: cmd.periciaId, dt: cmd.dt };
    return [
      {
        type: 'group.testRequested',
        autorId: ctx.quem.id,
        periciaId: cmd.periciaId,
        dt: cmd.dt,
      },
    ];
  },

  'group.adjustPd'(ctx, cmd) {
    exigirMestre(ctx);
    const grupo = ctx.grupo();
    if (grupo.length === 0) {
      throw new Recusa('Nenhum personagem em uso no grupo.');
    }

    const delta =
      cmd.modo === 'descanso' ? 2 : -rolar(cmd.modo === 'd4' ? 'd4' : 'd6', ctx.sorteio);

    const eventos: EventoDaMesaSemSeq[] = [];
    for (const personagem of grupo) {
      ctx.ajustarRecurso?.(personagem.personagemId, 'pd', delta);
      eventos.push({
        type: 'character.changed',
        campanhaId: ctx.campanha.id,
        personagemId: personagem.personagemId,
        removido: false,
      });
    }

    const texto =
      cmd.modo === 'descanso'
        ? 'Descanso do grupo: +2 PD para todos.'
        : `Dano emocional no grupo: −${String(Math.abs(delta))} PD (${cmd.modo}).`;

    eventos.push({
      type: 'chat.message',
      id: novoId('msg'),
      autorId: ctx.quem.id,
      texto,
      para: null,
      narracao: true,
      em: new Date().toISOString(),
    });

    return eventos;
  },
};
