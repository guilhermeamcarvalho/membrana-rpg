// Comandos do mestre sobre a tranca do ponto de interesse (#195): sortear senha de novo,
// abrir com a chave e reiniciar a tranca.
import {
  abrirTrancaComChave,
  criarEstadoDaTranca,
  ehDesafioTranca,
  ehEstadoDaTranca,
  podeConduzirMesa,
  reiniciarTranca,
  sortearNovaSenhaDaTranca,
  type EventoDaMesaSemSeq,
} from '@membrana/shared';
import { Recusa, type Tratadores } from './contexto.ts';

export const tratadoresDeTranca: Tratadores = {
  'poi.lock'(ctx, { poiId, acao }) {
    if (!podeConduzirMesa(ctx.quem, ctx.campanha)) {
      throw new Recusa('Só o mestre pode mexer na tranca.');
    }
    const poi = ctx.estado.pois.find((p) => p.id === poiId);
    if (!poi) throw new Recusa('Esse ponto de interesse não existe neste mapa.');
    if (!ehDesafioTranca(poi.desafio)) {
      throw new Recusa('Este ponto de interesse não tem uma tranca.');
    }
    const config = poi.desafio.tranca;
    const atual = ehEstadoDaTranca(poi.estadoDesafio)
      ? poi.estadoDesafio
      : criarEstadoDaTranca(config, ctx.sorteio);

    if (acao === 'sortear') {
      poi.estadoDesafio = sortearNovaSenhaDaTranca(atual, config, ctx.sorteio);
      return [{ type: 'poi.changed', poiId: poi.id, poi }];
    }

    if (acao === 'abrirChave') {
      const jaAberta = atual.aberta;
      poi.estadoDesafio = abrirTrancaComChave(atual);
      const eventos: EventoDaMesaSemSeq[] = [{ type: 'poi.changed', poiId: poi.id, poi }];
      if (!jaAberta) {
        eventos.push({
          type: 'poi.lockChanged',
          poiId: poi.id,
          poiNome: poi.nome,
          estado: 'aberta',
          motivo: 'chave',
          autorId: ctx.quem.id,
          em: new Date().toISOString(),
        });
      }
      return eventos;
    }

    poi.estadoDesafio = reiniciarTranca(atual, config, ctx.sorteio);
    return [{ type: 'poi.changed', poiId: poi.id, poi }];
  },
};
