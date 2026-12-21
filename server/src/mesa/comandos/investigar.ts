// Investigar, Examinar, Interagir e Desafios de acesso nos pontos de interesse (#84, #85, #86, #194).
import {
  aplicarTentativaDeDesafio,
  criarEstadoDoDesafio,
  ehDesafioTranca,
  ehEstadoDaTranca,
  ErroDeRegra,
  ID_FARO,
  liberarDesafio,
  migrarFicha,
  ocupacaoConhecida,
  PERICIAS_OP2,
  PERICIA_DO_ARROMBAR,
  periciaOculta,
  periciasDoPoi,
  podeConduzirMesa,
  desafioOculto,
  examinarGratis,
  podeExaminar,
  sobBreu,
  testarPericia,
  TIPOS_DE_DESAFIO,
  type EventoDaMesaSemSeq,
  type PericiaOp2,
  type PoiNaMesa,
  type TipoDeDesafioSimples,
} from '@membrana/shared';
import { novoId } from '../../db/ids.ts';
import { Recusa, type Contexto, type Tratadores } from './contexto.ts';
import { gastarAcaoImportante } from './turno.ts';

function periciaValida(candidata: string | undefined): PericiaOp2 | null {
  if (!candidata) return null;
  const achada = PERICIAS_OP2.find((p) => p.id === candidata);
  return achada ? achada.id : null;
}

/** Para desafios (destrancar, arrombar...), aceita qualquer perícia válida da ficha. */
function resolverPericiaDoDesafio(pedida: string | undefined, poi: PoiNaMesa): PericiaOp2 {
  return periciaValida(pedida) ?? periciaValida(poi.pericias[0]?.periciaId) ?? 'percepcao';
}

/**
 * Para Investigar e Examinar (#194): só aceita uma perícia presente na lista do ponto.
 * Se vier uma perícia fora da lista, recusa em vez de cair silenciosamente para Percepção. O jogador
 * não usa a perícia que o mestre ocultou: para ele, ela não está no ponto.
 */
function resolverPericiaDaInvestigacao(
  pedida: string | undefined,
  poi: PoiNaMesa,
  mestre: boolean,
): PericiaOp2 {
  const permitidas = periciasDoPoi(poi.pericias, poi.informacoes)
    .filter((p) => mestre || !periciaOculta(poi.pericias, p.periciaId))
    .map((p) => periciaValida(p.periciaId))
    .filter((id): id is PericiaOp2 => id !== null);
  if (permitidas.length === 0) {
    throw new Recusa('Este ponto não tem perícias disponíveis para investigar.');
  }
  if (pedida === undefined) return permitidas[0] as PericiaOp2;
  const escolhida = periciaValida(pedida);
  if (!escolhida || !permitidas.includes(escolhida)) {
    throw new Recusa('Escolha uma das perícias disponíveis neste ponto.');
  }
  return escolhida;
}

export function resolverPersonagemId(ctx: Contexto, pedido: string | undefined): string {
  if (pedido) {
    const dono = ctx.personagem(pedido);
    if (!dono) throw new Recusa('Esse personagem não está neste caso.');
    if (!podeConduzirMesa(ctx.quem, ctx.campanha) && dono.donoId !== ctx.quem.id) {
      throw new Recusa('Só quem joga com este personagem pode agir por ele.');
    }
    return pedido;
  }
  const meu = ctx.grupo().find((p) => p.donoId === ctx.quem.id);
  if (!meu) throw new Recusa('Escolha um personagem neste caso para investigar.');
  return meu.personagemId;
}

const TIPOS_SIMPLES = TIPOS_DE_DESAFIO.filter((t): t is TipoDeDesafioSimples => t !== 'tranca');

function tipoDeDesafio(bruto: string | undefined): TipoDeDesafioSimples {
  return (TIPOS_SIMPLES as readonly string[]).includes(bruto ?? '')
    ? (bruto as TipoDeDesafioSimples)
    : 'destrancar';
}

/**
 * A DT do Investigar (#194, v1.2): a menor das informações ainda não descobertas **da perícia escolhida**.
 * Sem informação pendente nessa perícia, devolve `null` (Investigar será gravado como falha, sem perder PD).
 */
function menorDtPendente(poi: PoiNaMesa, periciaId: PericiaOp2): number | null {
  const pendentes = poi.informacoes
    .filter((i) => i.periciaId === periciaId && !i.descoberta)
    .map((i) => i.nivel);
  return pendentes.length > 0 ? Math.min(...pendentes) : null;
}

function revelarPorTotal(poi: PoiNaMesa, periciaId: PericiaOp2, total: number) {
  const novas: { id: string; nivel: number; texto: string }[] = [];
  for (const info of poi.informacoes) {
    if (info.periciaId === periciaId && !info.descoberta && info.nivel <= total) {
      info.descoberta = true;
      novas.push({ id: info.id, nivel: info.nivel, texto: info.texto });
    }
  }
  return novas;
}

export const tratadoresDeInvestigacao: Tratadores = {
  'poi.investigate'(ctx, comando) {
    const { poiId, modo, personagemId: pidPedido, periciaId: periciaPedida, texto } = comando;
    const poi = ctx.estado.pois.find((p) => p.id === poiId);

    if (!poi) throw new Recusa('Esse ponto de interesse não existe neste mapa.');

    // Escondido pelo mestre ou sob o breu, o jogador nem recebe o ponto: responde como se não existisse.
    if (
      !podeConduzirMesa(ctx.quem, ctx.campanha) &&
      (poi.oculto || sobBreu(ctx.estado.breu, poi))
    ) {
      throw new Recusa('Esse ponto de interesse não existe neste mapa.');
    }

    if (modo === 'liberar') {
      if (!podeConduzirMesa(ctx.quem, ctx.campanha)) {
        throw new Recusa('Só o mestre pode liberar um ponto travado.');
      }
      if (poi.estadoDesafio && !ehEstadoDaTranca(poi.estadoDesafio)) {
        poi.estadoDesafio = liberarDesafio(poi.estadoDesafio);
      }
      return [{ type: 'poi.changed', poiId: poi.id, poi }];
    }

    if (poi.estadoDesafio && !ehEstadoDaTranca(poi.estadoDesafio) && poi.estadoDesafio.travado) {
      throw new Recusa('Este ponto está travado. Aguarde o mestre liberar.');
    }
    // Superado, o desafio não muda mais: tentar de novo só gastaria a ação, o teste e (ao arrombar)
    // 1 PV. Investigar e examinar o ponto continuam valendo.
    // O desafio oculto não existe para o jogador.
    if (
      modo === 'desafio' &&
      !podeConduzirMesa(ctx.quem, ctx.campanha) &&
      desafioOculto(poi.desafio)
    ) {
      throw new Recusa('Este ponto não tem um desafio.');
    }
    if (
      modo === 'desafio' &&
      poi.estadoDesafio &&
      !ehEstadoDaTranca(poi.estadoDesafio) &&
      poi.estadoDesafio.resolvido
    ) {
      throw new Recusa('Este desafio já foi superado.');
    }

    // Fora do combate, investigar é livre; no combate, é a ação importante do turno (turno.ts).
    const eventosDoTurno = gastarAcaoImportante(ctx, pidPedido);

    if (modo === 'interagir') {
      const acao = texto?.trim();
      if (!acao) throw new Recusa('Descreva o que você quer fazer neste ponto.');
      return [
        ...eventosDoTurno,
        {
          type: 'chat.message',
          id: novoId('msg'),
          autorId: ctx.quem.id,
          texto: `[${poi.nome}] ${acao}`,
          para: null,
          narracao: false,
          em: new Date().toISOString(),
        },
      ];
    }

    const personagemId = resolverPersonagemId(ctx, pidPedido);
    const alvo = ctx.fichaNoCaso(personagemId);
    if (!alvo) throw new Recusa('Esse personagem não está neste caso.');
    const ficha = migrarFicha(alvo.ficha);
    const saida: EventoDaMesaSemSeq[] = [...eventosDoTurno];

    if (modo === 'desafio') {
      if (ehDesafioTranca(poi.desafio)) {
        throw new Recusa('Use Destrancar ou Arrombar para abrir esta tranca.');
      }
      const desafioSimples = poi.desafio && !ehDesafioTranca(poi.desafio) ? poi.desafio : null;
      const desafioAtual =
        poi.estadoDesafio && !ehEstadoDaTranca(poi.estadoDesafio)
          ? poi.estadoDesafio
          : criarEstadoDoDesafio(tipoDeDesafio(desafioSimples?.tipo));
      // Arrombar é sempre com Atletismo (Cap. 4), qualquer que seja a perícia pedida ou a do ponto.
      const periciaId =
        desafioAtual.tipo === 'arrombar'
          ? PERICIA_DO_ARROMBAR
          : resolverPericiaDoDesafio(periciaPedida, poi);
      // A DT do desafio é do mestre: sem ela, não há como saber se a tentativa passou.
      const dt = desafioSimples?.dt;
      if (dt === undefined) {
        throw new Recusa('O mestre ainda não definiu a DT deste desafio.');
      }
      const teste = testarPericia(ficha, { periciaId, dt }, ctx.sorteio);
      const registro = ctx.gravarTeste({
        personagemId,
        autorId: ctx.quem.id,
        origem: 'virtual',
        periciaId,
        teste,
      });
      saida.push({ type: 'test.resolved', registro });

      // Força bruta (Trabalhador braçal, p. 9): não gasta 1 PV ao Arrombar.
      if (
        desafioAtual.tipo === 'arrombar' &&
        ocupacaoConhecida(ficha.ocupacao)?.id !== 'trabalhador bracal'
      ) {
        ctx.ajustarRecurso?.(personagemId, 'pv', -1);
      }
      try {
        const passou =
          teste.resultado.veredito === 'sucesso' || teste.resultado.veredito === 'critico';
        // Livro v1.2 (Cap. 4): ao Arrombar, soma-se o Resultado Alto (RA) até atingir os PA.
        const valorObtido =
          desafioAtual.tipo === 'arrombar' ? teste.resultado.ra : teste.resultado.total;
        poi.estadoDesafio = aplicarTentativaDeDesafio(desafioAtual, {
          sucesso: passou,
          valorObtido,
        });
      } catch (erro) {
        if (erro instanceof ErroDeRegra) throw new Recusa(erro.message);
        throw erro;
      }
      saida.push(
        { type: 'character.changed', campanhaId: ctx.campanha.id, personagemId, removido: false },
        { type: 'poi.changed', poiId: poi.id, poi },
      );
      return saida;
    }

    const periciaId = resolverPericiaDaInvestigacao(
      periciaPedida,
      poi,
      podeConduzirMesa(ctx.quem, ctx.campanha),
    );

    // Livro v1.2 (Cap. 4): Examinar exige perícia em d6+, gasta 1 PD (ou Faro 1×/cena) e revela
    // sem rolar dados todas as informações da perícia escolhida com DT <= face do dado. O primeiro
    // examinar de cada ponto sai de graça (investigação generosa, Cap. 7).
    if (modo === 'examinar') {
      const exame = podeExaminar(ficha, periciaId, {
        gratis: examinarGratis(ctx.estado, poi.id),
      });
      if (!exame.pode) throw new Recusa(exame.motivo);
      if (exame.gratis) {
        ctx.estado.poisExaminados = [...(ctx.estado.poisExaminados ?? []), poi.id];
      } else if (exame.usaFaro) {
        ctx.marcarUsadaNaCena?.(personagemId, ID_FARO);
      } else {
        ctx.ajustarRecurso?.(personagemId, 'pd', -1);
      }
      const novas = revelarPorTotal(poi, periciaId, exame.limiteDt);
      // O ponto muda se revelou algo ou se gastou o examinar grátis (o jogador precisa saber).
      if (novas.length > 0 || exame.gratis) saida.push({ type: 'poi.changed', poiId: poi.id, poi });
      if (novas.length > 0) {
        saida.push({
          type: 'poi.infoRevealed',
          poiId: poi.id,
          personagemIds: [personagemId],
          infoIds: novas.map((n) => n.id),
          autorId: ctx.quem.id,
          texto: `${poi.nome}: ${novas.map((n) => n.texto).join(' · ')}`,
        });
      }
      saida.push({
        type: 'character.changed',
        campanhaId: ctx.campanha.id,
        personagemId,
        removido: false,
      });
      return saida;
    }

    // Investigar (v1.2, Cap. 4): rola atributo + perícia de graça e revela tudo com DT <= total
    // (+1 informação extra em crítico). Se não achar nada, não perde PD.
    const dt = menorDtPendente(poi, periciaId);
    if (dt === null) {
      const rolado = testarPericia(ficha, { periciaId, dt: null }, ctx.sorteio);
      const veredito =
        rolado.resultado.veredito === 'falhaCritica'
          ? ('falhaCritica' as const)
          : ('falha' as const);
      const teste = {
        ...rolado,
        resultado: { ...rolado.resultado, veredito },
        efeitos: [...rolado.efeitos, 'Investigar: nada mais a descobrir.'],
      };
      const registro = ctx.gravarTeste({
        personagemId,
        autorId: ctx.quem.id,
        origem: 'virtual',
        periciaId,
        teste,
      });
      saida.push({ type: 'test.resolved', registro });
      saida.push({
        type: 'character.changed',
        campanhaId: ctx.campanha.id,
        personagemId,
        removido: false,
      });
      return saida;
    }

    const teste = testarPericia(ficha, { periciaId, dt }, ctx.sorteio);
    const registro = ctx.gravarTeste({
      personagemId,
      autorId: ctx.quem.id,
      origem: 'virtual',
      periciaId,
      teste,
    });
    saida.push({ type: 'test.resolved', registro });

    const novas = revelarPorTotal(poi, periciaId, teste.resultado.total);
    if (teste.resultado.veredito === 'critico') {
      const extra = [...poi.informacoes]
        .filter((i) => i.periciaId === periciaId && !i.descoberta)
        .sort((a, b) => a.nivel - b.nivel)[0];
      if (extra) {
        extra.descoberta = true;
        novas.push({ id: extra.id, nivel: extra.nivel, texto: extra.texto });
      }
    }

    if (novas.length > 0) {
      saida.push(
        { type: 'poi.changed', poiId: poi.id, poi },
        {
          type: 'poi.infoRevealed',
          poiId: poi.id,
          personagemIds: [personagemId],
          infoIds: novas.map((n) => n.id),
          autorId: ctx.quem.id,
          texto: `${poi.nome}: ${novas.map((n) => n.texto).join(' · ')}`,
        },
      );
    }

    saida.push({
      type: 'character.changed',
      campanhaId: ctx.campanha.id,
      personagemId,
      removido: false,
    });
    return saida;
  },
};
