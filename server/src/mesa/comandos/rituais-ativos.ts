// Rituais ativos no combate (Cap. 6, "Duração e sustentação" e Dissipar ritual):
// - Conjurar um ritual de cena ou sustentado no combate o põe na lista (`combate.rituaisAtivos`),
//   com o total do teste (contra o qual se dissipa). A lista acaba com o combate: o fim da cena.
// - Sustentar (`ritual.sustain`) é a ação menor da rodada, na vez de quem conjurou (a rodada do
//   conjurar já conta). No fim da rodada, o sustentado que não foi mantido acaba, e o de "máx. N
//   rodadas" acaba na N-ésima.
// - Dano em quem sustenta (não o custo que ele mesmo paga) pede Disciplina DT 7 + metade do dano
//   (`ritual.concentrate`); falhou, os rituais que ele sustenta acabam.
// - Quem conjurou (ou o mestre) encerra quando quiser (`ritual.end`).
// - Dissipar ritual: o teste oposto contra o total de cada ritual escolhido (DT 10 sem total).
// As ações menores não passam pelo app (turno.ts): sustentar não confere quantas sobraram.
import {
  dissipa,
  dtDaSustentacao,
  duracaoDoRitual,
  fimNaRodada,
  type EstadoDoCombate,
  type EventoDaMesaSemSeq,
  type FimDoRitual,
  type LadoDoTeste,
  type RitualAtivo,
  type RitualOp2,
} from '@membrana/shared';
import { novoId } from '../../db/ids.ts';
import { conferirDados, controla, ehMestre, participante, rolar } from './ataque.ts';
import { comVidaDaFicha, exigirCombateAtivo } from './combate.ts';
import { penalidadesDe } from './condicoes.ts';
import { Recusa, type Contexto, type Tratadores } from './contexto.ts';
import { exigirAVez } from './turno.ts';

const agora = () => new Date().toISOString();

function gravar(ctx: Contexto, combate: EstadoDoCombate): EventoDaMesaSemSeq {
  const limpo = { ...combate };
  if (limpo.rituaisAtivos?.length === 0) delete limpo.rituaisAtivos;
  if (limpo.sustentacao?.length === 0) delete limpo.sustentacao;
  ctx.estado.combate = limpo;
  return { type: 'combat.updated', combate: limpo };
}

const sustenta = (combate: EstadoDoCombate, participanteId: string) =>
  (combate.rituaisAtivos ?? []).some(
    (r) => r.participanteId === participanteId && r.duracao === 'sustentada',
  );

/**
 * Encerra os rituais ativos escolhidos, com o motivo no registro. Quem não sustenta mais nada sai
 * da fila da Disciplina.
 */
export function encerrarRituais(
  ctx: Contexto,
  acabam: readonly { ativo: RitualAtivo; motivo: FimDoRitual }[],
): EventoDaMesaSemSeq[] {
  const combate = ctx.estado.combate;
  if (!combate || acabam.length === 0) return [];
  const ids = new Set(acabam.map((a) => a.ativo.id));
  const ficam = (combate.rituaisAtivos ?? []).filter((r) => !ids.has(r.id));
  const semRitual: EstadoDoCombate = { ...combate, rituaisAtivos: ficam };
  const sustentacao = (combate.sustentacao ?? []).filter((p) =>
    sustenta(semRitual, p.participanteId),
  );
  return [
    gravar(ctx, { ...semRitual, sustentacao }),
    ...acabam.map(({ ativo, motivo }): EventoDaMesaSemSeq => ({
      type: 'ritual.ended',
      ritualNome: ativo.ritualNome,
      personagemNome: ativo.nome,
      motivo,
      em: agora(),
    })),
  ];
}

/** Depois de conjurar no combate: o ritual de cena ou sustentado entra na lista. */
export function ativarRitual(
  ctx: Contexto,
  ritual: RitualOp2,
  conjurador: { id: string; nome: string },
  personagemId: string,
  teste: LadoDoTeste | null,
  alvos: readonly string[],
  /** Os rituais de bônus: em quem, a arma e o elemento; e se foi ampliado. */
  extra: Pick<RitualAtivo, 'alvoId' | 'arma' | 'elemento' | 'ampliado'> = {},
): EventoDaMesaSemSeq[] {
  const duracao = duracaoDoRitual(ritual);
  const combate = ctx.estado.combate;
  if (!combate || (duracao.tipo !== 'cena' && duracao.tipo !== 'sustentada')) return [];
  const ativo: RitualAtivo = {
    id: novoId('rat'),
    ritualId: ritual.id,
    ritualNome: ritual.nome,
    participanteId: conjurador.id,
    personagemId,
    nome: conjurador.nome,
    duracao: duracao.tipo,
    ...(duracao.tipo === 'sustentada' &&
      duracao.maxRodadas !== undefined && { maxRodadas: duracao.maxRodadas }),
    desdeRodada: combate.rodada,
    sustentadoNaRodada: combate.rodada,
    total: teste?.total ?? null,
    ...(teste?.critico && { critico: true as const }),
    ...(alvos.length > 0 && { alvos: [...alvos] }),
    ...extra,
  };
  return [gravar(ctx, { ...combate, rituaisAtivos: [...(combate.rituaisAtivos ?? []), ativo] })];
}

/** Os rituais ativos que o Dissipar escolheu: confere antes de gravar qualquer coisa. */
export function rituaisADissipar(
  ctx: Contexto,
  ids: readonly string[],
  ampliado: boolean,
): RitualAtivo[] {
  const combate = exigirCombateAtivo(ctx);
  if (!ampliado && ids.length > 1) {
    throw new Recusa('Dissipar encerra um ritual; ampliado, todos os da área.');
  }
  return ids.map((id) => {
    const ativo = combate.rituaisAtivos?.find((r) => r.id === id);
    if (!ativo) throw new Recusa('Esse ritual não está mais ativo.');
    return ativo;
  });
}

/** Dissipar ritual: cada ritual escolhido contra o teste; os vencidos acabam. */
export function dissipar(
  ctx: Contexto,
  alvos: readonly RitualAtivo[],
  teste: LadoDoTeste,
): { eventos: EventoDaMesaSemSeq[]; resultado: { ritualNome: string; dissipado: boolean }[] } {
  const resultado = alvos.map((ativo) => ({ ativo, dissipado: dissipa(teste, ativo) }));
  const eventos = encerrarRituais(
    ctx,
    resultado.filter((r) => r.dissipado).map((r) => ({ ativo: r.ativo, motivo: 'dissipado' })),
  );
  return {
    eventos,
    resultado: resultado.map((r) => ({ ritualNome: r.ativo.ritualNome, dissipado: r.dissipado })),
  };
}

/** Dano em quem sustenta um ritual: a Disciplina entra na fila. */
export function pedirSustentacao(
  ctx: Contexto,
  participanteId: string,
  dano: number,
): EventoDaMesaSemSeq[] {
  const combate = ctx.estado.combate;
  if (!combate || dano <= 0 || !sustenta(combate, participanteId)) return [];
  const p = combate.participantes.find((x) => x.id === participanteId);
  if (!p) return [];
  const pedido = {
    id: novoId('sus'),
    participanteId,
    nome: p.nome,
    dano,
    dt: dtDaSustentacao(dano),
  };
  return [gravar(ctx, { ...combate, sustentacao: [...(combate.sustentacao ?? []), pedido] })];
}

/** O fim da rodada: os sustentados sem manter, ou no máximo de rodadas, acabam. */
export function fimDaRodadaDosRituais(ctx: Contexto, rodada: number): EventoDaMesaSemSeq[] {
  const ativos = ctx.estado.combate?.rituaisAtivos ?? [];
  const acabam = ativos.flatMap((ativo) => {
    const motivo = fimNaRodada(ativo, rodada);
    return motivo ? [{ ativo, motivo }] : [];
  });
  return encerrarRituais(ctx, acabam);
}

function ativoDe(combate: EstadoDoCombate, ativoId: string): RitualAtivo {
  const ativo = combate.rituaisAtivos?.find((r) => r.id === ativoId);
  if (!ativo) throw new Recusa('Esse ritual não está mais ativo.');
  return ativo;
}

export const tratadoresDeRituaisAtivos: Tratadores = {
  'ritual.sustain'(ctx, cmd) {
    const combate = exigirCombateAtivo(ctx);
    const ativo = ativoDe(combate, cmd.ativoId);
    const conjurador = participante(combate, ativo.participanteId);
    if (!controla(ctx, conjurador))
      throw new Recusa(`Quem sustenta é quem joga com ${ativo.nome}.`);
    if (ativo.duracao !== 'sustentada') {
      throw new Recusa(`${ativo.ritualNome} dura a cena: não precisa ser sustentado.`);
    }
    if (ativo.sustentadoNaRodada >= combate.rodada) {
      throw new Recusa(`${ativo.ritualNome} já foi sustentado nesta rodada.`);
    }
    if (comVidaDaFicha(ctx, conjurador).incapacitado) {
      throw new Recusa(`${conjurador.nome} não age: não sustenta o ritual.`);
    }
    // A ação menor é na vez de quem conjurou; o mestre não é barrado.
    exigirAVez(ctx, ativo.personagemId);
    const atual = ctx.estado.combate ?? combate;
    return [
      gravar(ctx, {
        ...atual,
        rituaisAtivos: (atual.rituaisAtivos ?? []).map((r) =>
          r.id === ativo.id ? { ...r, sustentadoNaRodada: atual.rodada } : r,
        ),
      }),
    ];
  },

  'ritual.end'(ctx, cmd) {
    const combate = exigirCombateAtivo(ctx);
    const ativo = ativoDe(combate, cmd.ativoId);
    const conjurador = combate.participantes.find((p) => p.id === ativo.participanteId);
    if (conjurador ? !controla(ctx, conjurador) : !ehMestre(ctx)) {
      throw new Recusa(`Quem encerra é quem conjurou ${ativo.ritualNome}, ou o mestre.`);
    }
    return encerrarRituais(ctx, [{ ativo, motivo: 'encerrado' }]);
  },

  'ritual.concentrate'(ctx, cmd) {
    const combate = exigirCombateAtivo(ctx);
    const pedido = combate.sustentacao?.find((p) => p.id === cmd.pedidoId);
    if (!pedido) throw new Recusa('Essa Disciplina já foi feita.');
    const p = comVidaDaFicha(ctx, participante(combate, pedido.participanteId));
    if (!controla(ctx, p)) throw new Recusa(`Quem rola é quem joga com ${p.nome}.`);

    const eventos: EventoDaMesaSemSeq[] = [];
    let passou: boolean;
    if (cmd.dados) {
      const penalidades = penalidadesDe(ctx, p, { periciaId: 'disciplina' });
      const dados = conferirDados(ctx, p, 'disciplina', {}, cmd.dados, penalidades);
      const teste = rolar(ctx, p, 'disciplina', pedido.dt, {}, dados, penalidades);
      eventos.push(...teste.eventos);
      const v = teste.rolagem.veredito;
      passou = v === 'sucesso' || v === 'critico';
    } else {
      // Sem os dados, só o mestre diz como foi (rolado na mão).
      if (cmd.passou === undefined || !ehMestre(ctx)) {
        throw new Recusa(`Role a Disciplina de ${p.nome} antes de mandar.`);
      }
      passou = cmd.passou;
    }
    const atual = ctx.estado.combate ?? combate;
    eventos.push(
      gravar(ctx, {
        ...atual,
        sustentacao: (atual.sustentacao ?? []).filter((x) => x.id !== pedido.id),
      }),
    );
    if (!passou) {
      const acabam = (atual.rituaisAtivos ?? [])
        .filter((r) => r.participanteId === p.id && r.duracao === 'sustentada')
        .map((ativo) => ({ ativo, motivo: 'dano' as const }));
      eventos.push(...encerrarRituais(ctx, acabam));
    }
    return eventos;
  },
};
