// A tranca do ponto de interesse e da passagem entre cenas (issue 230). Do mestre (#195): sortear
// senha de novo, abrir com a chave e reiniciar. Do jogador: Destrancar, adivinhando a senha número
// a número (#196), e Arrombar, com teste de Atletismo somando o RA até a PA (#197).
import {
  poiEscondidoDoJogador,
  abrirTrancaComChave,
  criarEstadoDaTranca,
  desafioOculto,
  ehDesafioTranca,
  ehEstadoDaTranca,
  ErroDeRegra,
  FORCA_BRUTA,
  migrarFicha,
  PERICIA_DO_ARROMBAR,
  podeConduzirMesa,
  reiniciarTranca,
  sortearNovaSenhaDaTranca,
  temHabilidade,
  testarPericia,
  tentarArrombar,
  tentarDestrancar,
  tentativasPorRodada,
  type ConfigDaTranca,
  type EstadoDaTranca,
  type EventoDaMesaSemSeq,
  type PoiNaMesa,
} from '@membrana/shared';
import { Recusa, type Contexto, type Tratadores } from './contexto.ts';
import { resolverPersonagemId } from './investigar.ts';
import { gastarAcaoImportante, gastarTentativaDeDestrancar } from './turno.ts';

type EstadoNoRegistro = 'aberta' | 'emperrada';
type MotivoNoRegistro = 'chave' | 'destrancar' | 'arrombar' | 'tentativas';

/** O que tem a tranca (um ponto de interesse, uma passagem), visto pelas regras da tranca. */
export interface DonoDaTranca {
  config: ConfigDaTranca;
  /** O estado de agora (sorteado na hora, se ainda não havia). */
  atual: EstadoDaTranca;
  guardar(estado: EstadoDaTranca): void;
  /** O evento de que o dono mudou (lido depois de guardar). */
  mudou(): EventoDaMesaSemSeq;
  /** A linha do registro da sessão: a tranca abriu ou emperrou. */
  registro(estado: EstadoNoRegistro, motivo: MotivoNoRegistro): EventoDaMesaSemSeq;
}

/** As ações do mestre na tranca: senha nova, abrir com a chave ou reiniciar. */
export function mexerNaTranca(
  dono: DonoDaTranca,
  acao: 'sortear' | 'abrirChave' | 'reiniciar',
  sorteio: Contexto['sorteio'],
): EventoDaMesaSemSeq[] {
  const { atual, config } = dono;
  if (acao === 'sortear') {
    dono.guardar(sortearNovaSenhaDaTranca(atual, config, sorteio));
    return [dono.mudou()];
  }
  if (acao === 'abrirChave') {
    dono.guardar(abrirTrancaComChave(atual));
    const eventos = [dono.mudou()];
    if (!atual.aberta) eventos.push(dono.registro('aberta', 'chave'));
    return eventos;
  }
  dono.guardar(reiniciarTranca(atual, config, sorteio));
  return [dono.mudou()];
}

/** Destrancar: um palpite (um número por dado). Gasta a tentativa da rodada no combate. */
export function destrancar(
  ctx: Contexto,
  dono: DonoDaTranca,
  palpite: number[],
  pidPedido: string | undefined,
): EventoDaMesaSemSeq[] {
  const personagemId = resolverPersonagemId(ctx, pidPedido);
  const alvo = ctx.fichaNoCaso(personagemId);
  if (!alvo) throw new Recusa('Esse personagem não está neste caso.');
  const porRodada = tentativasPorRodada(migrarFicha(alvo.ficha));
  if (!porRodada.pode) throw new Recusa(porRodada.motivo);

  let resultado;
  try {
    resultado = tentarDestrancar(dono.atual, dono.config, palpite, personagemId);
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
  dono.guardar(resultado.estado);
  saida.push(dono.mudou());
  // No registro da sessão, só abriu e emperrou: cada palpite fica no histórico da tranca.
  if (resultado.abriu) saida.push(dono.registro('aberta', 'destrancar'));
  else if (resultado.emperrou) saida.push(dono.registro('emperrada', 'tentativas'));
  return saida;
}

/** Arrombar: teste de Atletismo contra a DT da tranca; o RA de cada sucesso soma até a PA. */
export function arrombar(
  ctx: Contexto,
  dono: DonoDaTranca,
  pidPedido: string | undefined,
): EventoDaMesaSemSeq[] {
  const { atual, config } = dono;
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

  // Atletismo (Cap. 4, "Arrombar"). O PV sai da ficha que o teste grava, junto com o Ímpeto e
  // a falha crítica.
  const teste = testarPericia(
    forcaBruta ? ficha : { ...ficha, pv: ficha.pv - 1 },
    {
      periciaId: PERICIA_DO_ARROMBAR,
      dt: config.arrombar.dt,
      ...(forcaBruta && { extras: [{ tipo: FORCA_BRUTA.dado, origem: FORCA_BRUTA.nome }] }),
    },
    ctx.sorteio,
  );
  const efeitos = forcaBruta ? teste.efeitos : ['Arrombar: −1 PV pelo esforço.', ...teste.efeitos];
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
  dono.guardar(resultado.estado);
  saida.push(
    { type: 'character.changed', campanhaId: ctx.campanha.id, personagemId, removido: false },
    dono.mudou(),
  );
  if (resultado.abriu) saida.push(dono.registro('aberta', 'arrombar'));
  return saida;
}

const POI_NAO_EXISTE = 'Esse ponto de interesse não existe neste mapa.';

/** A tranca do ponto: `soJogador` esconde o ponto escondido ou sob o breu de quem não é mestre. */
function trancaDoPoi(ctx: Contexto, poiId: string, soJogador: boolean): DonoDaTranca {
  const poi: PoiNaMesa | undefined = ctx.estado.pois.find((p) => p.id === poiId);
  if (!poi) throw new Recusa(POI_NAO_EXISTE);
  // Escondido pelo mestre ou sob o breu, o jogador nem recebe o ponto: responde como se não existisse.
  if (
    soJogador &&
    !podeConduzirMesa(ctx.quem, ctx.campanha) &&
    poiEscondidoDoJogador(poi, ctx.estado)
  ) {
    throw new Recusa(POI_NAO_EXISTE);
  }
  // A tranca que o mestre ocultou não existe para o jogador.
  const escondida =
    soJogador && !podeConduzirMesa(ctx.quem, ctx.campanha) && desafioOculto(poi.desafio);
  if (!ehDesafioTranca(poi.desafio) || escondida) {
    throw new Recusa('Este ponto de interesse não tem uma tranca.');
  }
  const config = poi.desafio.tranca;
  return {
    config,
    atual: ehEstadoDaTranca(poi.estadoDesafio)
      ? poi.estadoDesafio
      : criarEstadoDaTranca(config, ctx.sorteio),
    guardar: (estado) => {
      poi.estadoDesafio = estado;
    },
    mudou: () => ({ type: 'poi.changed', poiId: poi.id, poi }),
    registro: (estado, motivo) => ({
      type: 'poi.lockChanged',
      poiId: poi.id,
      poiNome: poi.nome,
      estado,
      motivo,
      autorId: ctx.quem.id,
      em: new Date().toISOString(),
    }),
  };
}

export const tratadoresDeTranca: Tratadores = {
  'poi.lock'(ctx, { poiId, acao }) {
    if (!podeConduzirMesa(ctx.quem, ctx.campanha)) {
      throw new Recusa('Só o mestre pode mexer na tranca.');
    }
    return mexerNaTranca(trancaDoPoi(ctx, poiId, false), acao, ctx.sorteio);
  },

  'poi.unlock'(ctx, { poiId, personagemId, palpite }) {
    return destrancar(ctx, trancaDoPoi(ctx, poiId, true), palpite, personagemId);
  },

  'poi.force'(ctx, { poiId, personagemId }) {
    return arrombar(ctx, trancaDoPoi(ctx, poiId, true), personagemId);
  },
};
