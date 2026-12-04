// A tranca do ponto de interesse. Do mestre (#195): sortear senha de novo, abrir com a chave e
// reiniciar. Do jogador: Destrancar, adivinhando a senha número a número (#196), e Arrombar, com
// teste de Luta somando o RA até a PA (#197).
import {
  abrirTrancaComChave,
  criarEstadoDaTranca,
  ehDesafioTranca,
  ehEstadoDaTranca,
  ErroDeRegra,
  FORCA_BRUTA,
  migrarFicha,
  PERICIA_DO_ARROMBAR,
  podeConduzirMesa,
  reiniciarTranca,
  sobBreu,
  sortearNovaSenhaDaTranca,
  temHabilidade,
  testarPericia,
  tentarArrombar,
  tentarDestrancar,
  tentativasPorRodada,
  type EventoDaMesaSemSeq,
} from '@membrana/shared';
import { Recusa, type Tratadores } from './contexto.ts';
import { resolverPersonagemId } from './investigar.ts';
import { gastarAcaoImportante, gastarTentativaDeDestrancar } from './turno.ts';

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
    // Escondido pelo mestre ou sob o breu, o jogador nem recebe o ponto: responde como se não existisse.
    if (
      !podeConduzirMesa(ctx.quem, ctx.campanha) &&
      (poi.oculto || sobBreu(ctx.estado.breu, poi))
    ) {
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

  'poi.force'(ctx, { poiId, personagemId: pidPedido }) {
    const poi = ctx.estado.pois.find((p) => p.id === poiId);
    if (!poi) throw new Recusa('Esse ponto de interesse não existe neste mapa.');
    if (
      !podeConduzirMesa(ctx.quem, ctx.campanha) &&
      (poi.oculto || sobBreu(ctx.estado.breu, poi))
    ) {
      throw new Recusa('Esse ponto de interesse não existe neste mapa.');
    }
    if (!ehDesafioTranca(poi.desafio)) {
      throw new Recusa('Este ponto de interesse não tem uma tranca.');
    }
    const config = poi.desafio.tranca;
    const atual = ehEstadoDaTranca(poi.estadoDesafio)
      ? poi.estadoDesafio
      : criarEstadoDaTranca(config, ctx.sorteio);
    if (atual.aberta) throw new Recusa('Esta tranca já está aberta.');

    const personagemId = resolverPersonagemId(ctx, pidPedido);
    const alvo = ctx.fichaNoCaso(personagemId);
    if (!alvo) throw new Recusa('Esse personagem não está neste caso.');
    const ficha = migrarFicha(alvo.ficha);
    // Força bruta (Trabalhador braçal, p. 9): +d4 no teste e não gasta o PV de esforço.
    const forcaBruta = temHabilidade(ficha, FORCA_BRUTA);
    // O PV é pago antes de tentar: não se gasta o que não tem.
    if (!forcaBruta && ficha.pv <= 0) throw new Recusa('Sem PV para o esforço.');

    // No combate, arrombar é a ação importante (Cap. 4, "Ações"); fora dele, é livre.
    const saida: EventoDaMesaSemSeq[] = gastarAcaoImportante(ctx, personagemId);

    // Casa: o livro (p. 26) usa Atletismo; na mesa, sempre Luta. O PV sai da ficha que o teste
    // grava, junto com o Ímpeto e a falha crítica.
    const teste = testarPericia(
      forcaBruta ? ficha : { ...ficha, pv: ficha.pv - 1 },
      {
        periciaId: PERICIA_DO_ARROMBAR,
        dt: config.arrombar.dt,
        ...(forcaBruta && { extras: [{ tipo: FORCA_BRUTA.dado, origem: FORCA_BRUTA.nome }] }),
      },
      ctx.sorteio,
    );
    const efeitos = forcaBruta
      ? teste.efeitos
      : ['Arrombar: −1 PV pelo esforço.', ...teste.efeitos];
    const registro = ctx.gravarTeste({
      personagemId,
      autorId: ctx.quem.id,
      origem: 'virtual',
      periciaId: PERICIA_DO_ARROMBAR,
      teste: { ...teste, efeitos },
    });
    saida.push({ type: 'test.resolved', registro });

    const passou = teste.resultado.veredito === 'sucesso' || teste.resultado.veredito === 'critico';
    const resultado = tentarArrombar(atual, config, { passou, ra: teste.resultado.ra });
    poi.estadoDesafio = resultado.estado;
    saida.push(
      { type: 'character.changed', campanhaId: ctx.campanha.id, personagemId, removido: false },
      { type: 'poi.changed', poiId: poi.id, poi },
    );
    if (resultado.abriu) {
      saida.push({
        type: 'poi.lockChanged',
        poiId: poi.id,
        poiNome: poi.nome,
        estado: 'aberta',
        motivo: 'arrombar',
        autorId: ctx.quem.id,
        em: new Date().toISOString(),
      });
    }
    return saida;
  },
};
