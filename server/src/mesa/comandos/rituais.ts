// Conjurar um ritual pela mesa (#236, Cap. 6 "Conjurar"): o personagem conhece o ritual, tem o NEX
// e o PD; paga o custo (+1 PD sem o kit de componentes, mais o da forma ampliada) e, no combate,
// gasta a ação importante na sua vez. O efeito o mestre narra (casa: o app não rola o teste do
// ritual). No combate, o PD sai pelo mesmo caminho do dano mental: Perturbado e colapso valem.
import {
  ErroDeRegra,
  migrarFicha,
  prepararConjuracao,
  type EventoDaMesaSemSeq,
} from '@membrana/shared';
import { aplicarNaVida } from './combate.ts';
import { Recusa, type Tratadores } from './contexto.ts';
import { resolverPersonagemId } from './investigar.ts';
import { gastarAcaoImportante } from './turno.ts';

export const tratadoresDeRituais: Tratadores = {
  'ritual.cast'(ctx, { ritualId, personagemId: pidPedido, ampliado }) {
    const personagemId = resolverPersonagemId(ctx, pidPedido);
    const noCaso = ctx.fichaNoCaso(personagemId);
    if (!noCaso) throw new Recusa('Esse personagem não está neste caso.');
    const ficha = migrarFicha(noCaso.ficha);
    let conjuracao;
    try {
      conjuracao = prepararConjuracao(ficha, ritualId, { ampliado });
    } catch (erro) {
      if (erro instanceof ErroDeRegra) throw new Recusa(erro.message);
      throw erro;
    }
    const { ritual, custo } = conjuracao;

    // Conjurar é a ação importante (Cap. 4, "Ações"); fora do combate, é livre.
    const saida: EventoDaMesaSemSeq[] = gastarAcaoImportante(ctx, personagemId);
    const origem = `Ritual: ${ritual.nome}`;
    const noCombate = ctx.estado.combate?.ativo
      ? ctx.estado.combate.participantes.find((p) => p.personagemId === personagemId)
      : undefined;
    if (noCombate) {
      saida.push(...aplicarNaVida(ctx, noCombate.id, 'pd', -custo, origem));
    } else {
      ctx.ajustarRecurso?.(personagemId, 'pd', -custo);
      saida.push({
        type: 'character.changed',
        campanhaId: ctx.campanha.id,
        personagemId,
        removido: false,
      });
    }
    saida.push({
      type: 'ritual.performed',
      personagemId,
      personagemNome: ficha.nome,
      ritualId: ritual.id,
      ritualNome: ritual.nome,
      custo,
      ampliado: conjuracao.ampliado,
      semKit: conjuracao.semKit,
      autorId: ctx.quem.id,
      em: new Date().toISOString(),
    });
    return saida;
  },
};
