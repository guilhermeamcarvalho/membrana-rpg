// Conjurar um ritual pela mesa (#236, Cap. 6 "Conjurar"): o personagem conhece o ritual, tem o NEX
// e o PD; paga o custo (+1 PD sem o kit de componentes, mais o da forma ampliada) e, no combate,
// gasta a ação importante na sua vez. No combate, o PD sai pelo mesmo caminho do dano mental:
// Perturbado e colapso valem.
// O efeito (Cap. 6, "Teste do ritual" e "Resultado"):
// - Ritual que o alvo resiste: Emoção + Ocultismo uma vez; o total é a DT para todos os alvos
//   (+3 no sucesso crítico). No combate, os alvos que quem conjura escolheu resistem numa área:
//   quem passa evita o efeito ou sofre metade; quem falha fica com a condição do ritual.
// - Falha crítica: o PD já foi gasto e o ritual sai errado; o mestre escolhe (`ritual.mishap`):
//   atinge um aliado, quem conjurou sofre d6 de dano mental, ou chama a atenção do Outro Lado.
// - Cura (Cicatrização) e Transfusão vital: sem teste, em quem aceita.
// Os outros rituais só pagam o custo: o efeito o mestre narra.
import {
  dtDoRitual,
  efeitoDoRitual,
  ErroDeRegra,
  migrarFicha,
  pedidoDoRitual,
  prepararConjuracao,
  registrarTesteDoRitual,
  rolarExpressao,
  ATRIBUTO_DO_RITUAL,
  PERICIA_DO_RITUAL,
  type DadosInformados,
  type EfeitoDoRitual,
  type EventoDaMesaSemSeq,
  type FichaOp2,
  type ParticipanteDoCombate,
  type RitualDeResistencia,
  type RitualOp2,
} from '@membrana/shared';
import { abrirArea } from './area.ts';
import { exigirAutomacao } from './ataque.ts';
import { aplicarNaVida, comVidaDaFicha, exigirCombateAtivo, exigirMestre } from './combate.ts';
import { participanteDoPersonagem, penalidadesDe } from './condicoes.ts';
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

/** Uma cura que não pega (o alvo já está cheio) não desfaz o ritual: só não muda nada. */
function curar(ctx: Contexto, participanteId: string, pv: number, origem: string) {
  try {
    return aplicarNaVida(ctx, participanteId, 'pv', pv, origem);
  } catch (erro) {
    // aplicarNaVida recusa antes de gravar qualquer coisa.
    if (erro instanceof Recusa) return [];
    throw erro;
  }
}

/** Rola uma expressão do ritual (dano, cura, o d6 do erro) à vista de todos. */
function rolarDoRitual(ctx: Contexto, expressao: string) {
  const rolagem = rolarExpressao(expressao, ctx.sorteio);
  const evento: EventoDaMesaSemSeq = {
    type: 'dice.rolled',
    autorId: ctx.quem.id,
    expressao: rolagem.expressao,
    dados: rolagem.dados,
    total: rolagem.total,
    secreta: false,
  };
  return { total: rolagem.total, evento };
}

const textoDoEfeito = (ritual: RitualOp2, ampliado: boolean) =>
  ampliado ? `${ritual.efeito} Ampliado: ${ritual.ampliado}` : ritual.efeito;

interface PedidoDoRitual {
  dados?: DadosInformados | undefined;
  alvos?: readonly { participanteId: string; fraco?: boolean | undefined }[] | undefined;
  transfusao?: readonly { participanteId: string; pv: number }[] | undefined;
}

/** Confere, antes de gravar qualquer coisa, os alvos que o efeito pede. */
function conferirAlvos(
  ctx: Contexto,
  efeito: EfeitoDoRitual | null,
  conjurador: ParticipanteDoCombate | null,
  ficha: FichaOp2,
  cmd: PedidoDoRitual,
): void {
  if (efeito?.tipo === 'resistencia' && !cmd.dados) {
    throw new Recusa('Role o teste do ritual (Emoção + Ocultismo) antes de conjurar.');
  }
  if (!conjurador) return;
  const combate = exigirCombateAtivo(ctx);
  if (comVidaDaFicha(ctx, conjurador).morto) throw new Recusa(`${conjurador.nome} morreu.`);
  const existe = (id: string) => {
    if (!combate.participantes.some((p) => p.id === id)) {
      throw new Recusa('Esse alvo não está no combate.');
    }
  };
  if (efeito?.tipo === 'resistencia' && cmd.alvos && cmd.alvos.length > 0) {
    exigirAutomacao(combate);
    if (combate.area) throw new Recusa('Já há uma área em andamento: encerre-a antes.');
    if (efeito.alvos !== null && cmd.alvos.length > efeito.alvos) {
      throw new Recusa(
        `Esse ritual afeta no máximo ${String(efeito.alvos)} ${efeito.alvos === 1 ? 'alvo' : 'alvos'}.`,
      );
    }
    cmd.alvos.forEach((a) => {
      existe(a.participanteId);
    });
  }
  if (efeito?.tipo === 'cura' && cmd.alvos && cmd.alvos.length > 1) {
    throw new Recusa('A cura do ritual vai para um alvo só.');
  }
  if (efeito?.tipo === 'cura') {
    cmd.alvos?.forEach((a) => {
      existe(a.participanteId);
    });
  }
  if (efeito?.tipo === 'transfusao' && cmd.transfusao) {
    const soma = cmd.transfusao.reduce((t, a) => t + a.pv, 0);
    if (soma > efeito.maximo) {
      throw new Recusa(`Você perde no máximo ${String(efeito.maximo)} PV nesse ritual.`);
    }
    if (soma > ficha.pv) throw new Recusa(`${ficha.nome} só tem ${String(ficha.pv)} PV.`);
    for (const a of cmd.transfusao) {
      existe(a.participanteId);
      if (a.participanteId === conjurador.id) {
        throw new Recusa('A transfusão vai para os aliados, não para quem conjura.');
      }
    }
  }
}

/** O nome de um participante do combate, para o registro. */
const nomeDe = (ctx: Contexto, id: string) =>
  ctx.estado.combate?.participantes.find((p) => p.id === id)?.nome ?? '';

export const tratadoresDeRituais: Tratadores = {
  'ritual.cast'(ctx, cmd) {
    const personagemId = resolverPersonagemId(ctx, cmd.personagemId);
    const noCaso = ctx.fichaNoCaso(personagemId);
    if (!noCaso) throw new Recusa('Esse personagem não está neste caso.');
    const ficha = migrarFicha(noCaso.ficha);
    const conjuracao = pelaRegra(() =>
      prepararConjuracao(ficha, cmd.ritualId, { ampliado: cmd.ampliado }),
    );
    const { ritual, custo } = conjuracao;
    const efeito = efeitoDoRitual(ritual.id, conjuracao.ampliado);
    const conjurador = participanteDoPersonagem(ctx, personagemId);
    conferirAlvos(ctx, efeito, conjurador, ficha, cmd);

    // Conjurar é a ação importante (Cap. 4, "Ações"); fora do combate, é livre.
    const saida: EventoDaMesaSemSeq[] = gastarAcaoImportante(ctx, personagemId);
    const origem = `Ritual: ${ritual.nome}`;

    // O teste vem antes do PD: ele grava a ficha inteira, e o PD sai depois, por diferença.
    let teste: { total: number; dt: number; critico: boolean; falhaCritica: boolean } | null = null;
    if (efeito?.tipo === 'resistencia' && cmd.dados) {
      const dados = cmd.dados;
      const penalidades = penalidadesDe(ctx, conjurador, {
        periciaId: PERICIA_DO_RITUAL,
        atributo: ATRIBUTO_DO_RITUAL,
      });
      const resultado = pelaRegra(() =>
        registrarTesteDoRitual(ficha, pedidoDoRitual({ penalidades }), dados.valores),
      );
      const registro = ctx.gravarTeste({
        personagemId,
        autorId: ctx.quem.id,
        origem: dados.origem === 'mao' ? 'fisico' : 'virtual',
        periciaId: PERICIA_DO_RITUAL,
        atributo: ATRIBUTO_DO_RITUAL,
        teste: resultado,
      });
      saida.push(
        { type: 'test.resolved', registro },
        { type: 'character.changed', campanhaId: ctx.campanha.id, personagemId, removido: false },
      );
      const { veredito, total } = resultado.resultado;
      teste = {
        total,
        dt: dtDoRitual(total, veredito === 'critico'),
        critico: veredito === 'critico',
        falhaCritica: veredito === 'falhaCritica',
      };
    }

    if (conjurador) {
      saida.push(...aplicarNaVida(ctx, conjurador.id, 'pd', -custo, origem));
    } else {
      ctx.ajustarRecurso?.(personagemId, 'pd', -custo);
      saida.push({
        type: 'character.changed',
        campanhaId: ctx.campanha.id,
        personagemId,
        removido: false,
      });
    }

    const alvos: string[] = [];
    let cura: number | null = null;
    if (efeito?.tipo === 'resistencia' && teste && conjurador) {
      const combate = exigirCombateAtivo(ctx);
      if (teste.falhaCritica) {
        // O mestre escolhe o que sai errado; o ritual não atinge os alvos.
        ctx.estado.combate = {
          ...combate,
          ritualErrado: {
            participanteId: conjurador.id,
            personagemId,
            ritualId: ritual.id,
            ritualNome: ritual.nome,
            ampliado: conjuracao.ampliado,
            total: teste.total,
          },
        };
        saida.push({ type: 'combat.updated', combate: ctx.estado.combate });
      } else if (cmd.alvos && cmd.alvos.length > 0) {
        saida.push(...areaDoRitual(ctx, ritual, efeito, teste.dt, cmd.alvos));
        alvos.push(...cmd.alvos.map((a) => nomeDe(ctx, a.participanteId)));
      }
    }
    if (efeito?.tipo === 'cura') {
      const rolagem = rolarDoRitual(ctx, efeito.cura);
      saida.push(rolagem.evento);
      cura = rolagem.total;
      const alvo = cmd.alvos?.[0]?.participanteId ?? conjurador?.id;
      if (conjurador && alvo) {
        saida.push(...curar(ctx, alvo, rolagem.total, origem));
        alvos.push(nomeDe(ctx, alvo));
      }
    }
    if (efeito?.tipo === 'transfusao' && conjurador && cmd.transfusao?.length) {
      const soma = cmd.transfusao.reduce((t, a) => t + a.pv, 0);
      saida.push(...aplicarNaVida(ctx, conjurador.id, 'pv', -soma, origem));
      for (const a of cmd.transfusao) {
        saida.push(...curar(ctx, a.participanteId, a.pv, origem));
        alvos.push(nomeDe(ctx, a.participanteId));
      }
      cura = soma;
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
      efeito: textoDoEfeito(ritual, conjuracao.ampliado),
      ...(teste && { teste }),
      ...(alvos.length > 0 && { alvos }),
      ...(cura !== null && { cura }),
    });
    return saida;
  },

  'ritual.mishap'(ctx, cmd) {
    exigirMestre(ctx);
    const combate = exigirCombateAtivo(ctx);
    const errado = combate.ritualErrado;
    if (!errado) throw new Recusa('Nenhum ritual saiu errado agora.');
    const conjurador = combate.participantes.find((p) => p.id === errado.participanteId);
    const nome = conjurador?.nome ?? '';
    ctx.estado.combate = { ...combate, ritualErrado: null };
    const saida: EventoDaMesaSemSeq[] = [];
    let texto: string;
    if (cmd.escolha === 'aliado') {
      const aliado = combate.participantes.find((p) => p.id === cmd.aliadoId);
      if (!aliado) throw new Recusa('Escolha o aliado que o ritual atinge.');
      const efeito = efeitoDoRitual(errado.ritualId, errado.ampliado);
      if (efeito?.tipo !== 'resistencia') throw new Recusa('Esse ritual não atinge ninguém.');
      const ritual = { nome: errado.ritualNome };
      saida.push(
        ...areaDoRitual(ctx, ritual, efeito, errado.total, [{ participanteId: aliado.id }]),
      );
      texto = `O ritual atinge ${aliado.nome}.`;
    } else if (cmd.escolha === 'mental') {
      if (!conjurador) throw new Recusa('Quem conjurou não está mais no combate.');
      const rolagem = rolarDoRitual(ctx, '1d6');
      saida.push(
        rolagem.evento,
        ...aplicarNaVida(
          ctx,
          conjurador.id,
          'pd',
          -rolagem.total,
          `Ritual errado: ${errado.ritualNome}`,
        ),
      );
      texto = `${nome} sofre ${String(rolagem.total)} de dano mental.`;
    } else {
      saida.push({ type: 'combat.updated', combate: ctx.estado.combate });
      texto = 'O ritual chama a atenção de algo do Outro Lado.';
    }
    saida.push({
      type: 'ritual.mishap',
      personagemNome: nome,
      ritualNome: errado.ritualNome,
      escolha: cmd.escolha,
      texto,
      autorId: ctx.quem.id,
      em: new Date().toISOString(),
    });
    return saida;
  },
};

/** A área do ritual: os alvos resistem com a perícia dele contra a DT do teste. */
function areaDoRitual(
  ctx: Contexto,
  ritual: { nome: string },
  efeito: RitualDeResistencia,
  dt: number,
  alvos: readonly { participanteId: string; fraco?: boolean | undefined }[],
): EventoDaMesaSemSeq[] {
  return abrirArea(ctx, {
    nome: `Ritual: ${ritual.nome}`,
    alvos,
    periciaId: efeito.pericia,
    dt,
    sucesso: efeito.sucesso,
    // Proteção não reduz rituais (Cap. 3).
    protecao: false,
    dano: efeito.dano,
    // Sem a automação, a condição fica com o mestre (areaResist confere).
    condicaoNaFalha: efeito.condicao,
    aviso: efeito.aviso,
  });
}
