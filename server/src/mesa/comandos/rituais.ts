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
// - Medo: sem componentes; depois de conjurar, Disciplina DT 10, e quem falha sofre d6 de dano
//   mental. Com a Sobrecarga (Esgotamento mental 10), o ritual custa +1 PD.
// - Caminho paranormal (Cap. 5): Acelerar ritual sai como ação menor (uma vez por rodada), Poder
//   do flagelo paga com PV, Ampliar ritual dobra os alvos, Mente sã ajuda na Disciplina do Medo e
//   o Inabalável sofre 2 a menos no dano mental do Medo e do ritual errado.
// - Duração (Cap. 6): os de cena e os sustentados conjurados no combate ficam ativos
//   (rituais-ativos.ts). Dissipar ritual, no combate, escolhe os ativos e rola o teste contra eles.
// - Bônus (Arma atroz, Amaldiçoar arma e tecnologia, Ódio incontrolável, Armadura de sangue,
//   Desacelerar impacto): no combate, quem conjura escolhe o alvo (e a arma dele, e o elemento da
//   maldição); o ritual ativo guarda isso, e o ataque e a proteção leem (bonus-dos-rituais.ts).
// Os outros rituais só pagam o custo: o efeito o mestre narra.
import {
  DANO_MENTAL_DO_MEDO,
  danoDoInabalavel,
  temInabalavel,
  temPassoContraDanoMental,
  DT_DA_DISCIPLINA_DO_MEDO,
  dtDoRitual,
  efeitoDoRitual,
  ErroDeRegra,
  migrarFicha,
  pedidoDoRitual,
  prepararConjuracao,
  registrarTesteDoRitual,
  registrarTesteInformado,
  rolarExpressao,
  armaServeAoRitual,
  ELEMENTOS_OP2,
  ATRIBUTO_DO_RITUAL,
  PERICIA_DO_RITUAL,
  RITUAL_DISSIPAR,
  type AtributoOp2,
  type DadosInformados,
  type EfeitoDoRitual,
  type ElementoOp2,
  type EventoDaMesaSemSeq,
  type FichaOp2,
  type ParticipanteDoCombate,
  type PericiaOp2,
  type RitualDeBonus,
  type RitualDeResistencia,
  type RitualOp2,
  type TesteDaFicha,
} from '@membrana/shared';
import { abrirArea } from './area.ts';
import { exigirAutomacao } from './ataque.ts';
import { aplicarNaVida, comVidaDaFicha, exigirCombateAtivo, exigirMestre } from './combate.ts';
import { participanteDoPersonagem, penalidadesDe } from './condicoes.ts';
import { Recusa, type Contexto, type Tratadores } from './contexto.ts';
import { resolverPersonagemId } from './investigar.ts';
import { gastarAcaoImportante, gastarAcaoMenorDoRitual } from './turno.ts';
import { ativarRitual, dissipar, rituaisADissipar } from './rituais-ativos.ts';

function pelaRegra<T>(regra: () => T): T {
  try {
    return regra();
  } catch (erro) {
    if (erro instanceof ErroDeRegra) throw new Recusa(erro.message);
    throw erro;
  }
}

/** Um ajuste da vida que não pega (já em 0, já cheio) não desfaz o ritual: só não muda nada. */
function talvez(ajuste: () => EventoDaMesaSemSeq[]): EventoDaMesaSemSeq[] {
  try {
    return ajuste();
  } catch (erro) {
    // aplicarNaVida recusa antes de gravar qualquer coisa.
    if (erro instanceof Recusa) return [];
    throw erro;
  }
}

/** Uma cura que não pega (o alvo já está cheio) não desfaz o ritual: só não muda nada. */
const curar = (ctx: Contexto, participanteId: string, pv: number, origem: string) =>
  talvez(() => aplicarNaVida(ctx, participanteId, 'pv', pv, origem));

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
  disciplina?: DadosInformados | undefined;
  alvos?: readonly { participanteId: string; fraco?: boolean | undefined }[] | undefined;
  transfusao?: readonly { participanteId: string; pv: number }[] | undefined;
  arma?: string | undefined;
  elemento?: ElementoOp2 | undefined;
}

/** Em quem o ritual de bônus foi: o alvo (sem ele, quem conjurou), a arma e o elemento. */
export interface AlvoDoBonus {
  alvoId?: string;
  arma?: string;
  elemento?: ElementoOp2;
}

/**
 * Confere, antes de gravar qualquer coisa, o alvo do ritual de bônus no combate: pessoal, em quem
 * conjura; de toque, em um participante (você ou um aliado); de arma, numa arma dele que sirva.
 */
function conferirBonus(
  ctx: Contexto,
  efeito: RitualDeBonus,
  conjurador: ParticipanteDoCombate,
  cmd: PedidoDoRitual,
): AlvoDoBonus {
  if (efeito.alvo === 'pessoal') return {};
  const combate = exigirCombateAtivo(ctx);
  const [escolhido, ...mais] = cmd.alvos ?? [];
  if (!escolhido) throw new Recusa('Escolha em quem vai o ritual.');
  if (mais.length > 0) throw new Recusa('Esse ritual vai em um alvo só.');
  const alvo = combate.participantes.find((p) => p.id === escolhido.participanteId);
  if (!alvo) throw new Recusa('Esse alvo não está no combate.');
  const alvoId = alvo.id === conjurador.id ? {} : { alvoId: alvo.id };
  if (efeito.alvo === 'aliado') return alvoId;
  if (efeito.elemento && !cmd.elemento) throw new Recusa('Escolha o elemento da maldição.');
  const elemento = efeito.elemento && cmd.elemento ? { elemento: cmd.elemento } : {};
  if (!cmd.arma) {
    if (efeito.semArma) return { ...alvoId, ...elemento };
    throw new Recusa(`Escolha a arma de ${alvo.nome}.`);
  }
  const arma = comVidaDaFicha(ctx, alvo).armas?.find((a) => a.nome === cmd.arma);
  if (!arma) throw new Recusa(`${alvo.nome} não tem essa arma.`);
  if (!armaServeAoRitual(efeito, arma)) {
    throw new Recusa(
      efeito.arma === 'corpo'
        ? 'Esse ritual vai numa arma de corpo a corpo.'
        : efeito.arma === 'distancia'
          ? 'Esse ritual vai numa arma de fogo.'
          : 'Esse ritual vai numa arma.',
    );
  }
  return { ...alvoId, arma: arma.nome, ...elemento };
}

/** Confere, antes de gravar qualquer coisa, os alvos que o efeito pede. */
function conferirAlvos(
  ctx: Contexto,
  efeito: EfeitoDoRitual | null,
  conjurador: ParticipanteDoCombate | null,
  ficha: FichaOp2,
  cmd: PedidoDoRitual,
  medo: boolean,
  ampliarConduite: boolean,
): void {
  if (efeito?.tipo === 'resistencia' && !cmd.dados) {
    throw new Recusa('Role o teste do ritual (Emoção + Ocultismo) antes de conjurar.');
  }
  if (medo && !cmd.disciplina) {
    throw new Recusa('Ritual de Medo: role a Disciplina DT 10 antes de conjurar.');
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
    // Ampliar ritual (Conduíte): o número de alvos dobra.
    const limite = efeito.alvos === null ? null : efeito.alvos * (ampliarConduite ? 2 : 1);
    if (limite !== null && cmd.alvos.length > limite) {
      throw new Recusa(
        `Esse ritual afeta no máximo ${String(limite)} ${limite === 1 ? 'alvo' : 'alvos'}.`,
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
      prepararConjuracao(ficha, cmd.ritualId, {
        ampliado: cmd.ampliado,
        ampliarConduite: cmd.ampliarConduite,
        acelerar: cmd.acelerar,
        pagarComPv: cmd.pagarComPv,
      }),
    );
    const { ritual, custo, custoPv } = conjuracao;
    const efeito = efeitoDoRitual(ritual.id, conjuracao.ampliado);
    const conjurador = participanteDoPersonagem(ctx, personagemId);
    conferirAlvos(ctx, efeito, conjurador, ficha, cmd, conjuracao.medo, conjuracao.ampliarConduite);
    // Ritual de bônus no combate: o alvo, a arma e o elemento, conferidos antes de gastar.
    const bonus =
      efeito?.tipo === 'bonus' && conjurador ? conferirBonus(ctx, efeito, conjurador, cmd) : null;
    // Dissipar ritual no combate: os rituais ativos escolhidos, e o teste contra eles.
    if (cmd.dissipar && ritual.id !== RITUAL_DISSIPAR) {
      throw new Recusa(`${ritual.nome} não encerra rituais.`);
    }
    if (cmd.dissipar && !conjurador) {
      throw new Recusa('Dissipar um ritual ativo é no combate, com quem conjura nele.');
    }
    const aDissipar = cmd.dissipar
      ? rituaisADissipar(ctx, cmd.dissipar, conjuracao.ampliado)
      : null;
    if (aDissipar && !cmd.dados) {
      throw new Recusa('Role o teste do ritual (Emoção + Ocultismo) antes de conjurar.');
    }

    // Conjurar é a ação importante (Cap. 4, "Ações"); acelerado, a menor; fora do combate, é livre.
    const saida: EventoDaMesaSemSeq[] = conjuracao.acelerado
      ? gastarAcaoMenorDoRitual(ctx, personagemId)
      : gastarAcaoImportante(ctx, personagemId);
    const origem = `Ritual: ${ritual.nome}`;

    // Os testes vêm antes do PD: cada um grava a ficha inteira, e o PD sai depois, por diferença.
    // Os dois são calculados antes de gravar qualquer um: dado errado recusa sem gastar nada.
    let fichaAtual = ficha;
    let doRitual: TesteDaFicha | null = null;
    if ((efeito?.tipo === 'resistencia' || aDissipar) && cmd.dados) {
      const dados = cmd.dados;
      const penalidades = penalidadesDe(ctx, conjurador, {
        periciaId: PERICIA_DO_RITUAL,
        atributo: ATRIBUTO_DO_RITUAL,
      });
      doRitual = pelaRegra(() =>
        registrarTesteDoRitual(
          fichaAtual,
          pedidoDoRitual(fichaAtual, { penalidades }),
          dados.valores,
        ),
      );
      fichaAtual = doRitual.ficha;
    }
    // Medo (Cap. 6): depois de conjurar, Disciplina DT 10.
    let doMedo: TesteDaFicha | null = null;
    if (conjuracao.medo && cmd.disciplina) {
      const dados = cmd.disciplina;
      const penalidades = penalidadesDe(ctx, conjurador, { periciaId: 'disciplina' });
      doMedo = pelaRegra(() =>
        registrarTesteInformado(
          fichaAtual,
          {
            periciaId: 'disciplina',
            dt: DT_DA_DISCIPLINA_DO_MEDO,
            ...(penalidades.length > 0 && { penalidades }),
            // Mente sã (Intuitivo 1) e NEX 7 (Cap. 5): a Disciplina contra o dano mental do
            // Medo sobe 1 passo cada.
            ...(temPassoContraDanoMental(fichaAtual) && { menteSa: true }),
          },
          {
            resultado: { modo: 'dados', valores: dados.valores },
            ...(dados.falhaCritica && { falhaCritica: dados.falhaCritica }),
          },
        ),
      );
    }
    const gravar = (
      resultado: TesteDaFicha,
      dados: DadosInformados,
      periciaId: PericiaOp2,
      atributo?: AtributoOp2,
    ) => {
      const registro = ctx.gravarTeste({
        personagemId,
        autorId: ctx.quem.id,
        origem: dados.origem === 'mao' ? 'fisico' : 'virtual',
        periciaId,
        ...(atributo && { atributo }),
        teste: resultado,
      });
      saida.push(
        { type: 'test.resolved', registro },
        { type: 'character.changed', campanhaId: ctx.campanha.id, personagemId, removido: false },
      );
    };
    let teste: { total: number; dt: number; critico: boolean; falhaCritica: boolean } | null = null;
    if (doRitual && cmd.dados) {
      gravar(doRitual, cmd.dados, PERICIA_DO_RITUAL, ATRIBUTO_DO_RITUAL);
      const { veredito, total } = doRitual.resultado;
      teste = {
        total,
        dt: dtDoRitual(total, veredito === 'critico'),
        critico: veredito === 'critico',
        falhaCritica: veredito === 'falhaCritica',
      };
    }
    if (doMedo && cmd.disciplina) gravar(doMedo, cmd.disciplina, 'disciplina');

    // Poder do flagelo: o custo sai do PV (2 por PD).
    const [recurso, valor] = custoPv > 0 ? (['pv', custoPv] as const) : (['pd', custo] as const);
    if (conjurador) {
      saida.push(...aplicarNaVida(ctx, conjurador.id, recurso, -valor, origem, { custo: true }));
    } else {
      ctx.ajustarRecurso?.(personagemId, recurso, -valor);
      saida.push({
        type: 'character.changed',
        campanhaId: ctx.campanha.id,
        personagemId,
        removido: false,
      });
    }

    // Medo: quem falhou na Disciplina sofre d6 de dano mental, depois de pagar o PD.
    let medo: { total: number; passou: boolean; dano?: number } | null = null;
    if (doMedo) {
      const { veredito, total } = doMedo.resultado;
      const passou = veredito === 'sucesso' || veredito === 'critico';
      medo = { total, passou };
      if (!passou) {
        const rolagem = rolarDoRitual(ctx, DANO_MENTAL_DO_MEDO);
        saida.push(rolagem.evento);
        // Inabalável (Intuitivo 3): o dano mental cai 2.
        const total = danoDoInabalavel(rolagem.total, temInabalavel(ficha));
        medo.dano = total;
        const dano = `Medo: ${ritual.nome}`;
        if (total > 0) {
          if (conjurador)
            saida.push(...talvez(() => aplicarNaVida(ctx, conjurador.id, 'pd', -total, dano)));
          else ctx.ajustarRecurso?.(personagemId, 'pd', -total);
        }
      }
    }

    const alvos: string[] = [];
    let cura: number | null = null;
    let dissipados: { ritualNome: string; dissipado: boolean }[] | null = null;
    if ((efeito?.tipo === 'resistencia' || aDissipar) && teste && conjurador) {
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
      } else if (aDissipar) {
        const r = dissipar(ctx, aDissipar, { total: teste.total, critico: teste.critico });
        saida.push(...r.eventos);
        dissipados = r.resultado;
      } else if (efeito?.tipo === 'resistencia' && cmd.alvos && cmd.alvos.length > 0) {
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
      saida.push(...aplicarNaVida(ctx, conjurador.id, 'pv', -soma, origem, { custo: true }));
      for (const a of cmd.transfusao) {
        saida.push(...curar(ctx, a.participanteId, a.pv, origem));
        alvos.push(nomeDe(ctx, a.participanteId));
      }
      cura = soma;
    }

    if (bonus) {
      // "Ana (Faca, Sangue)": em quem, a arma e o elemento da maldição, para a lista e o registro.
      const em = nomeDe(ctx, bonus.alvoId ?? conjurador?.id ?? '');
      const elemento = ELEMENTOS_OP2.find((e) => e.id === bonus.elemento)?.nome;
      const detalhes = [bonus.arma, elemento].filter((d) => d !== undefined);
      alvos.push(detalhes.length > 0 ? `${em} (${detalhes.join(', ')})` : em);
    }

    // De cena ou sustentado, no combate: fica ativo (o que saiu errado, não).
    if (conjurador && !teste?.falhaCritica) {
      const lado = teste && { total: teste.total, critico: teste.critico };
      saida.push(
        ...ativarRitual(ctx, ritual, conjurador, personagemId, lado, alvos, {
          ...bonus,
          ...(conjuracao.ampliado && { ampliado: true }),
        }),
      );
    }

    saida.push({
      type: 'ritual.performed',
      personagemId,
      personagemNome: ficha.nome,
      ritualId: ritual.id,
      ritualNome: ritual.nome,
      custo,
      ...(custoPv > 0 && { custoPv }),
      ...(conjuracao.acelerado && { acelerado: true as const }),
      ampliado: conjuracao.ampliado,
      semKit: conjuracao.semKit,
      autorId: ctx.quem.id,
      em: new Date().toISOString(),
      efeito: textoDoEfeito(ritual, conjuracao.ampliado),
      ...(teste && { teste }),
      ...(alvos.length > 0 && { alvos }),
      ...(cura !== null && { cura }),
      ...(conjuracao.sobrecarga && { sobrecarga: true as const }),
      ...(medo && { medo }),
      ...(dissipados && { dissipar: dissipados }),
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
      // Inabalável (Intuitivo 3): o dano mental cai 2.
      const dano = danoDoInabalavel(
        rolagem.total,
        comVidaDaFicha(ctx, conjurador).inabalavel === true,
      );
      saida.push(rolagem.evento);
      if (dano > 0) {
        saida.push(
          ...aplicarNaVida(ctx, conjurador.id, 'pd', -dano, `Ritual errado: ${errado.ritualNome}`),
        );
      } else {
        saida.push({ type: 'combat.updated', combate: ctx.estado.combate });
      }
      texto = `${nome} sofre ${String(dano)} de dano mental.`;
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
    elemento: efeito.elemento,
    // Dano de ritual: o Inabalável sofre 2 a menos.
    paranormal: true,
  });
}
