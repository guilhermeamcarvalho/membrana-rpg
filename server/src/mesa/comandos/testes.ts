// Testes da ficha pela mesa (`test.resolve` e `test.report` → `test.resolved` + `character.changed`,
// #70). Usa exatamente as mesmas funções de regra e gravação da rota HTTP da ficha: o mesmo teste
// com o mesmo sorteio produz o mesmo resultado, gasta Ímpeto/habilidades, aplica falha crítica e
// avisa toda a sala que a ficha mudou.
import {
  ErroDeRegra,
  migrarFicha,
  podeConduzirMesa,
  podeEditarFicha,
  podeInformarTeste,
  registrarTesteInformado,
  testarPericia,
  type PericiaOp2,
} from '@membrana/shared';
import { conferirIgnorar, participanteDoPersonagem, penalidadesDe } from './condicoes.ts';
import { Recusa, type Contexto, type Tratadores } from './contexto.ts';
import { gastarAcaoDoTeste } from './turno.ts';

function carregarAlvo(ctx: Contexto, personagemId: string) {
  const alvo = ctx.fichaNoCaso(personagemId);
  if (!alvo) throw new Recusa('Esse personagem não está neste caso.');
  return {
    ...alvo,
    ficha: migrarFicha(alvo.ficha),
    minimo: { donoId: alvo.donoId, campanhaId: ctx.campanha.id },
  };
}

/** No combate, as condições do personagem tiram passos do teste (#237). */
function penalidadesDoTeste(
  ctx: Contexto,
  personagemId: string,
  periciaId: PericiaOp2,
  ignorar: string[] | undefined,
) {
  conferirIgnorar(ctx, ignorar);
  const penalidades = penalidadesDe(
    ctx,
    participanteDoPersonagem(ctx, personagemId),
    { periciaId },
    ignorar,
  );
  return penalidades.length > 0 ? { penalidades } : {};
}

/**
 * A DT do teste: nunca automática, sempre do mestre. O mestre manda a dele (ou nenhuma). O jogador
 * não escolhe (nem conhece): vale a do último "pedir teste ao grupo" nessa perícia; sem pedido, o
 * teste sai sem DT (`null`, veredito pendente) e o mestre a define depois (`test.judge`).
 */
export function dtDoTeste(
  ctx: Contexto,
  periciaId: string,
  pedida: number | undefined,
): number | null {
  if (podeConduzirMesa(ctx.quem, ctx.campanha)) return pedida ?? null;
  const pedido = ctx.estado.pedidoDeTeste;
  return pedido?.periciaId === periciaId ? pedido.dt : null;
}

function rodarRegra<T>(regra: () => T): T {
  try {
    return regra();
  } catch (erro) {
    if (erro instanceof ErroDeRegra) throw new Recusa(erro.message);
    throw erro;
  }
}

export const tratadoresDeTestes: Tratadores = {
  'test.resolve'(ctx, comando) {
    const { personagemId, periciaId, dt: dtPedida, ajuda, impeto, habilidades } = comando;
    const comPenalidades = penalidadesDoTeste(
      ctx,
      personagemId,
      periciaId,
      comando.ignorarCondicoes,
    );
    const pedido = {
      periciaId,
      ...(dtPedida !== undefined && { dt: dtPedida }),
      ...(ajuda !== undefined && { ajuda }),
      ...(impeto !== undefined && { impeto }),
      ...(habilidades !== undefined && { habilidades }),
      ...(comando.afinidade !== undefined && { afinidade: comando.afinidade }),
      ...(comando.menteSa !== undefined && { menteSa: comando.menteSa }),
      ...comPenalidades,
    };
    const alvo = carregarAlvo(ctx, personagemId);
    if (!podeEditarFicha(ctx.quem, alvo.minimo, ctx.campanha)) {
      throw new Recusa('Só quem joga com este personagem ou o mestre do caso pode testar por ele.');
    }
    // O modo da ficha é do jogador; o mestre escolhe os próprios dados (virtuais aqui).
    const mestre = podeConduzirMesa(ctx.quem, ctx.campanha);
    if (!mestre && alvo.ficha.modoDados === 'fisico') {
      throw new Recusa(
        'Esta ficha está no modo de dados físicos: role na mão e informe o resultado.',
      );
    }
    // Antes de rolar: no combate, na sua vez, o teste é a ação importante (turno.ts).
    const eventosDoTurno = gastarAcaoDoTeste(ctx, personagemId);
    const dt = dtDoTeste(ctx, periciaId, pedido.dt);
    const teste = rodarRegra(() => testarPericia(alvo.ficha, { ...pedido, dt }, ctx.sorteio));
    const registro = ctx.gravarTeste({
      personagemId,
      autorId: ctx.quem.id,
      origem: 'virtual',
      periciaId: pedido.periciaId,
      teste,
    });
    return [
      ...eventosDoTurno,
      { type: 'test.resolved', registro },
      { type: 'character.changed', campanhaId: ctx.campanha.id, personagemId, removido: false },
    ];
  },

  // A DT nunca é automática: num teste rolado sem ela, o mestre a define depois de ver o total.
  'test.judge'(ctx, { testeId, dt }) {
    if (!podeConduzirMesa(ctx.quem, ctx.campanha)) {
      throw new Recusa('Só o mestre define a DT de um teste.');
    }
    const registro = rodarRegra(() => {
      const r = ctx.julgarTeste(testeId, dt);
      if (r === 'nao-encontrado') throw new Recusa('Esse teste não é deste caso.');
      if (r === 'ja-julgado') throw new Recusa('Este teste já tem veredito.');
      return r;
    });
    return [
      { type: 'test.judged', registro },
      {
        type: 'character.changed',
        campanhaId: ctx.campanha.id,
        personagemId: registro.personagemId,
        removido: false,
      },
    ];
  },

  'test.report'(ctx, comando) {
    const {
      personagemId,
      periciaId,
      dt: dtPedida,
      ajuda,
      impeto,
      habilidades,
      resultado,
      falhaCritica,
    } = comando;
    const comPenalidades = penalidadesDoTeste(
      ctx,
      personagemId,
      periciaId,
      comando.ignorarCondicoes,
    );
    const pedido = {
      periciaId,
      ...(dtPedida !== undefined && { dt: dtPedida }),
      ...(ajuda !== undefined && { ajuda }),
      ...(impeto !== undefined && { impeto }),
      ...(habilidades !== undefined && { habilidades }),
      ...(comando.afinidade !== undefined && { afinidade: comando.afinidade }),
      ...(comando.menteSa !== undefined && { menteSa: comando.menteSa }),
      ...comPenalidades,
    };
    const alvo = carregarAlvo(ctx, personagemId);
    if (!podeInformarTeste(ctx.quem, alvo.minimo, ctx.campanha)) {
      throw new Recusa('Só quem joga com este personagem ou o mestre pode informar dados físicos.');
    }
    // O mestre rola na mão quando quiser, em qualquer ficha: o modo da ficha e a opção "dados
    // físicos" do caso valem para os jogadores.
    const mestre = podeConduzirMesa(ctx.quem, ctx.campanha);
    if (!mestre && alvo.ficha.modoDados !== 'fisico') {
      throw new Recusa('Esta ficha está no modo de dados virtuais: quem rola é o app.');
    }
    if (!mestre && !alvo.dadosFisicos) {
      throw new Recusa(
        'O mestre deste caso não permite dados físicos. Troque a ficha para dados virtuais.',
      );
    }
    const eventosDoTurno = gastarAcaoDoTeste(ctx, personagemId);
    const dt = dtDoTeste(ctx, periciaId, pedido.dt);
    const teste = rodarRegra(() =>
      registrarTesteInformado(
        alvo.ficha,
        { ...pedido, dt },
        { resultado, ...(falhaCritica && { falhaCritica }) },
      ),
    );
    const registro = ctx.gravarTeste({
      personagemId,
      autorId: ctx.quem.id,
      origem: 'fisico',
      periciaId: pedido.periciaId,
      teste,
    });
    return [
      ...eventosDoTurno,
      { type: 'test.resolved', registro },
      { type: 'character.changed', campanhaId: ctx.campanha.id, personagemId, removido: false },
    ];
  },
};
