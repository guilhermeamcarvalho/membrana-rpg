// A tranca do ponto de interesse. Do mestre (#195): sortear senha de novo, abrir com a chave e
// reiniciar. Do jogador (#196): Destrancar, adivinhando a senha número a número.
import {
  abrirTrancaComChave,
  criarEstadoDaTranca,
  ehDesafioTranca,
  ehEstadoDaTranca,
  ErroDeRegra,
  migrarFicha,
  podeConduzirMesa,
  reiniciarTranca,
  sobBreu,
  sortearNovaSenhaDaTranca,
  tentarDestrancar,
  tentativasPorRodada,
  type EventoDaMesaSemSeq,
} from '@membrana/shared';
import { Recusa, type Tratadores } from './contexto.ts';
import { resolverPersonagemId } from './investigar.ts';
import { gastarTentativaDeDestrancar } from './turno.ts';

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

  'poi.unlock'(ctx, { poiId, personagemId: pidPedido, palpite }) {
    const poi = ctx.estado.pois.find((p) => p.id === poiId);
    if (!poi) throw new Recusa('Esse ponto de interesse não existe neste mapa.');
    // Sob o breu, o jogador nem recebe o ponto: responde como se não existisse.
    if (!podeConduzirMesa(ctx.quem, ctx.campanha) && sobBreu(ctx.estado.breu, poi)) {
      throw new Recusa('Esse ponto de interesse não existe neste mapa.');
    }
    if (!ehDesafioTranca(poi.desafio)) {
      throw new Recusa('Este ponto de interesse não tem uma tranca.');
    }
    const config = poi.desafio.tranca;

    const personagemId = resolverPersonagemId(ctx, pidPedido);
    const alvo = ctx.fichaNoCaso(personagemId);
    if (!alvo) throw new Recusa('Esse personagem não está neste caso.');
    const porRodada = tentativasPorRodada(migrarFicha(alvo.ficha));
    if (!porRodada.pode) throw new Recusa(porRodada.motivo);

    const atual = ehEstadoDaTranca(poi.estadoDesafio)
      ? poi.estadoDesafio
      : criarEstadoDaTranca(config, ctx.sorteio);
    let resultado;
    try {
      resultado = tentarDestrancar(atual, config, palpite, personagemId);
    } catch (erro) {
      if (erro instanceof ErroDeRegra) throw new Recusa(erro.message);
      throw erro;
    }

    // No combate: a 1ª tentativa do turno gasta a ação importante; as outras vêm junto, até o limite.
    const saida: EventoDaMesaSemSeq[] = gastarTentativaDeDestrancar(
      ctx,
      personagemId,
      porRodada.total,
    );
    poi.estadoDesafio = resultado.estado;
    saida.push({ type: 'poi.changed', poiId: poi.id, poi });
    // No registro da sessão, só abriu e emperrou: cada palpite fica no histórico da tranca.
    if (resultado.abriu || resultado.emperrou) {
      saida.push({
        type: 'poi.lockChanged',
        poiId: poi.id,
        poiNome: poi.nome,
        estado: resultado.abriu ? 'aberta' : 'emperrada',
        motivo: resultado.abriu ? 'destrancar' : 'tentativas',
        autorId: ctx.quem.id,
        em: new Date().toISOString(),
      });
    }
    return saida;
  },
};
