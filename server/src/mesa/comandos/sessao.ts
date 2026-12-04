// Sessão de jogo (4.05, 4.07, 4.08): o mestre abre e encerra. Os dois eventos vão para o registro
// (session_log); o diário, a linha do tempo e o resumo da Central contam as sessões por eles.
import { podeConduzirMesa } from '@membrana/shared';
import { novaCena } from './cena.ts';
import { Recusa, type Contexto, type Tratadores } from './contexto.ts';

function exigirMestre(ctx: Contexto) {
  if (!podeConduzirMesa(ctx.quem, ctx.campanha)) {
    throw new Recusa('Só o mestre abre e encerra a sessão.');
  }
}

export const tratadoresDaSessao: Tratadores = {
  'session.start'(ctx) {
    exigirMestre(ctx);
    if (ctx.estado.sessao) {
      throw new Recusa(`A sessão ${String(ctx.estado.sessao.numero)} já está aberta.`);
    }
    const sessao = { numero: (ctx.estado.sessoes ?? 0) + 1, iniciadaEm: new Date().toISOString() };
    ctx.estado.sessao = sessao;
    ctx.estado.sessoes = sessao.numero;
    // Sessão nova começa cena nova (RF-34).
    return [{ type: 'session.started', sessao }, ...novaCena(ctx.estado)];
  },

  'session.end'(ctx) {
    exigirMestre(ctx);
    const aberta = ctx.estado.sessao;
    if (!aberta) throw new Recusa('Nenhuma sessão aberta agora.');
    ctx.estado.sessao = null;
    return [{ type: 'session.ended', numero: aberta.numero, em: new Date().toISOString() }];
  },
};
