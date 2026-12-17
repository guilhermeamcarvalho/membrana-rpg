// Usar um poder paranormal pela mesa (Cap. 6, "Poderes paranormais"): o personagem tem o poder,
// paga o custo (PD, PV; +1 PD com a Sobrecarga) e, no combate, gasta a ação importante na sua vez
// quando o poder pede ação. O que a mesa aplica:
// - Fúria rubra: até o fim do combate, +d6 de dano nos ataques e sem esquivar (ataque.ts).
// - Faísca: d4 de dano num alvo do combate (sem alvo, o aparelho fica com o mestre).
// - Descarga: 4d6 em quem está na área, Acrobacia DT 10 reduz à metade (regra da casa: o livro diz
//   RA + 2d6, mas o poder não tem teste de onde tirar a RA).
// - Compreensão súbita: uma vez por cena.
// - Adiar a morte: quem morreu volta com 1 PV, perde o XP e sobe +1 de NEX; uma vez por sessão.
// Pele de cicatriz e Toque do tempo vão pelo ataque. Os outros pagam e vão ao mestre como aviso.
import {
  adiarAMorte,
  DANO_DA_DESCARGA,
  DANO_DA_FAISCA,
  DT_DA_DESCARGA,
  ErroDeRegra,
  marcaDoPoderNaCena,
  migrarFicha,
  PODERES_DO_ATAQUE,
  prepararPoder,
  type EventoDaMesaSemSeq,
  type ParticipanteDoCombate,
} from '@membrana/shared';
import { abrirArea } from './area.ts';
import { exigirAutomacao } from './ataque.ts';
import { aplicarNaVida, exigirCombateAtivo } from './combate.ts';
import { participanteDoPersonagem } from './condicoes.ts';
import { Recusa, type Contexto, type Tratadores } from './contexto.ts';
import { resolverPersonagemId } from './investigar.ts';
import { gastarAcaoImportante } from './turno.ts';

function pelaRegra<T>(regra: () => T): T {
  try {
    return regra();
  } catch (erro) {
    if (erro instanceof ErroDeRegra) throw new Recusa(erro.message);
    throw erro;
  }
}

/** O que o app não aplica: vai ao mestre junto do registro. */
const AVISOS: Record<string, string> = {
  banquete:
    'Durante a cena, cada inimigo derrubado devolve PV igual à RA do ataque: o mestre soma.',
  'passo-lento': 'O alvo fica com −1 passo em Acrobacia e na esquiva por 1 rodada: o mestre marca.',
  'ler-intencoes':
    'O mestre diz o que a pessoa quer agora; ela percebe algo estranho com Intuição DT 10.',
  'compreensao-subita':
    'O mestre revela a informação de menor DT que ainda não tinham, num ponto de interesse.',
  'ordem-mental':
    'O alvo faz Disciplina DT 13; se falhar, obedece a uma ordem de até cinco palavras.',
  faisca: 'Liga, desliga ou queima um aparelho à vista: o mestre narra.',
  desvio: 'O ataque à distância erra e atinge outro alvo a até 2 quadrados, à escolha do mestre.',
};

/** Quem morreu e volta (Adiar a morte): no combate, sem as marcas da morte e com 1 PV. */
function voltarNoCombate(ctx: Contexto, p: ParticipanteDoCombate): EventoDaMesaSemSeq[] {
  const combate = exigirCombateAtivo(ctx);
  const vivo: ParticipanteDoCombate = {
    ...p,
    pv: 1,
    incapacitado: false,
    condicoes: p.condicoes.filter((c) => c !== 'inconsciente'),
  };
  delete vivo.morto;
  delete vivo.morrendo;
  ctx.estado.combate = {
    ...combate,
    participantes: combate.participantes.map((x) => (x.id === p.id ? vivo : x)),
  };
  return [{ type: 'combat.updated', combate: ctx.estado.combate }];
}

export const tratadoresDePoderes: Tratadores = {
  'power.use'(ctx, cmd) {
    const personagemId = resolverPersonagemId(ctx, cmd.personagemId);
    const noCaso = ctx.fichaNoCaso(personagemId);
    if (!noCaso) throw new Recusa('Esse personagem não está neste caso.');
    const ficha = migrarFicha(noCaso.ficha);
    if (PODERES_DO_ATAQUE.has(cmd.poderId)) {
      throw new Recusa(
        cmd.poderId === 'toque-do-tempo'
          ? 'Toque do tempo é um ataque: escolha-o como arma ao atacar.'
          : 'Pele de cicatriz é a reação a um golpe: use-a na janela do ataque.',
      );
    }
    // "Uma vez por sessão": a sessão aberta (ou a última).
    const sessao = ctx.estado.sessao?.numero ?? ctx.estado.sessoes ?? 0;
    const uso = pelaRegra(() => prepararPoder(ficha, cmd.poderId, sessao));
    const { poder } = uso;
    const adiar = poder.id === 'adiar-a-morte';
    if (adiar && !ficha.morto) throw new Recusa(`${ficha.nome} não morreu.`);
    if (!adiar && ficha.morto) throw new Recusa(`${ficha.nome} morreu.`);

    const participante = participanteDoPersonagem(ctx, personagemId);
    const alvos = cmd.alvos ?? [];
    const comAlvos = poder.id === 'faisca' || poder.id === 'descarga';
    if (alvos.length > 0) {
      if (!comAlvos) throw new Recusa(`${poder.nome} não escolhe alvos pela mesa.`);
      if (!participante) throw new Recusa('Os alvos são do combate: entre no combate antes.');
      const combate = exigirCombateAtivo(ctx);
      exigirAutomacao(combate);
      if (combate.area) throw new Recusa('Já há uma área em andamento: encerre-a antes.');
      if (poder.id === 'faisca' && alvos.length > 1) {
        throw new Recusa('A Faísca atinge um alvo só.');
      }
      for (const id of alvos) {
        if (!combate.participantes.some((p) => p.id === id)) {
          throw new Recusa('Esse alvo não está no combate.');
        }
      }
    }

    // O poder com ação é a ação importante (Cap. 4); fora do combate, é livre.
    const saida: EventoDaMesaSemSeq[] =
      uso.uso.acao === 'acao' ? gastarAcaoImportante(ctx, personagemId) : [];
    const origem = `Poder: ${poder.nome}`;

    // O custo: no combate, pelo mesmo caminho do dano (Perturbado e colapso valem).
    const pagar = (campo: 'pv' | 'pd', valor: number) => {
      if (valor <= 0) return;
      if (participante) {
        saida.push(...aplicarNaVida(ctx, participante.id, campo, -valor, origem, { custo: true }));
      } else {
        ctx.ajustarRecurso?.(personagemId, campo, -valor);
        saida.push({
          type: 'character.changed',
          campanhaId: ctx.campanha.id,
          personagemId,
          removido: false,
        });
      }
    };
    pagar('pd', uso.pd);
    pagar('pv', uso.pv);

    const nomes: string[] = [];
    const nomeDe = (id: string) =>
      ctx.estado.combate?.participantes.find((p) => p.id === id)?.nome ?? '';
    if (poder.id === 'furia-rubra' && participante) {
      const combate = exigirCombateAtivo(ctx);
      ctx.estado.combate = {
        ...combate,
        participantes: combate.participantes.map((p) =>
          p.id === participante.id ? { ...p, furiaRubra: true as const } : p,
        ),
      };
      saida.push({ type: 'combat.updated', combate: ctx.estado.combate });
    }
    if (comAlvos && alvos.length > 0) {
      const faisca = poder.id === 'faisca';
      saida.push(
        ...abrirArea(ctx, {
          nome: origem,
          alvos: alvos.map((participanteId) => ({ participanteId })),
          periciaId: faisca ? null : 'acrobacia',
          dt: faisca ? 0 : DT_DA_DESCARGA,
          sucesso: 'metade',
          protecao: true,
          dano: faisca ? DANO_DA_FAISCA : DANO_DA_DESCARGA,
          elemento: 'energia',
          // Dano de poder paranormal: o Inabalável sofre 2 a menos.
          paranormal: true,
        }),
      );
      nomes.push(...alvos.map(nomeDe));
    }
    if (adiar && participante) saida.push(...voltarNoCombate(ctx, participante));

    const aviso = poder.id === 'faisca' && alvos.length > 0 ? undefined : AVISOS[poder.id];
    saida.push({
      type: 'power.used',
      personagemId,
      personagemNome: ficha.nome,
      poderId: poder.id,
      poderNome: poder.nome,
      pd: uso.pd,
      pv: uso.pv,
      efeito: poder.efeito,
      ...(nomes.length > 0 && { alvos: nomes }),
      ...(aviso && { aviso }),
      autorId: ctx.quem.id,
      em: new Date().toISOString(),
    });

    // Por último, o que grava a ficha direto no banco.
    if (uso.uso.limite === 'cena') {
      ctx.marcarUsadaNaCena?.(personagemId, marcaDoPoderNaCena(poder.id));
    }
    if (adiar) {
      ctx.mudarFicha?.(personagemId, (f) => adiarAMorte(f, sessao));
      saida.push({
        type: 'character.changed',
        campanhaId: ctx.campanha.id,
        personagemId,
        removido: false,
      });
    }
    return saida;
  },
};
