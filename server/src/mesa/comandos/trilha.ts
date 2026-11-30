// Trilha sonora (RF-70 a RF-74): só o mestre toca, para e muda o volume da mesa. Toca um ambiente
// pronto ou uma música do caso, uma por vez, em repetição; `iniciadaEm` deixa quem chega no meio
// começar do ponto certo. Trocar de faixa vai para o registro; mudar o volume, não.
import { nomeDoAmbiente, podeConduzirMesa, VOLUME_PADRAO_DA_TRILHA } from '@membrana/shared';
import { Recusa, type Contexto, type Tratadores } from './contexto.ts';

function exigirMestre(ctx: Contexto) {
  if (!podeConduzirMesa(ctx.quem, ctx.campanha)) throw new Recusa('Só o mestre mexe na trilha.');
}

export const tratadoresDaTrilha: Tratadores = {
  'audio.play'(ctx, { faixaId, volume }) {
    exigirMestre(ctx);
    const ambiente = nomeDoAmbiente(faixaId);
    const musica = ambiente === null ? ctx.faixa(faixaId) : null;
    if (ambiente === null && !musica) throw new Recusa('Essa faixa não existe mais.');
    const trilha = {
      faixaId,
      nome: ambiente ?? musica?.nome ?? 'Trilha',
      arquivo: musica?.arquivo ?? null,
      volume: volume ?? ctx.estado.trilha?.volume ?? VOLUME_PADRAO_DA_TRILHA,
      iniciadaEm: new Date().toISOString(),
    };
    ctx.estado.trilha = trilha;
    return [{ type: 'audio.changed', trilha }];
  },

  'audio.stop'(ctx) {
    exigirMestre(ctx);
    if (!ctx.estado.trilha) return [];
    ctx.estado.trilha = null;
    return [{ type: 'audio.changed', trilha: null }];
  },

  'audio.volume'(ctx, { volume }) {
    exigirMestre(ctx);
    if (!ctx.estado.trilha) throw new Recusa('Nenhuma trilha tocando agora.');
    ctx.estado.trilha.volume = volume;
    return [{ type: 'audio.volumeChanged', volume }];
  },
};
