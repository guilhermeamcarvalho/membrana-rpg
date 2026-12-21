// A iniciativa rolada por cada um (Ordem 2 v1.2, p. 27: Físico + Percepção). O mestre escolhe quem
// entra e o modo (`combat.prepare`); a mesa fica "rolando iniciativa" e cada jogador rola a do
// próprio personagem: online, pelo sorteio do servidor, ou informando o total dos dados físicos.
// O mestre faz o mesmo pelas ameaças e pelos personagens dele. Quando o último valor entra, o
// combate começa sozinho. O mestre pode começar antes (`combat.startNow`: quem faltou rola pelo
// servidor) ou cancelar. Antes de começar, dá para corrigir: o jogador o próprio valor, o mestre
// qualquer um.
import {
  dadoEfetivo,
  migrarFicha,
  podeConduzirMesa,
  rolar,
  type Dado,
  type EventoDaMesaSemSeq,
  type IniciativaEmAndamento,
  type ParticipanteDoCombate,
  type ResultadoDeIniciativa,
  type RolagemDeIniciativa,
  type VagaDeIniciativa,
} from '@membrana/shared';
import { comecarCombate, exigirMestre, semOsMortos } from './combate.ts';
import { Recusa, type Contexto, type Tratadores } from './contexto.ts';
import { exigirSemCombateEmOutraCena } from './grupo-dividido.ts';

const mestre = (ctx: Contexto) => podeConduzirMesa(ctx.quem, ctx.campanha);

function exigirIniciativa(ctx: Contexto): IniciativaEmAndamento {
  const ini = ctx.estado.iniciativa;
  if (!ini) throw new Recusa('Não há iniciativa sendo rolada nesta mesa.');
  return ini;
}

/** Físico e Percepção: da ficha do personagem, da ficha da ameaça ou, sem ficha, d6 e d6. */
function dadosDaIniciativa(
  ctx: Contexto,
  p: Omit<ParticipanteDoCombate, 'iniciativa'>,
): [Dado, Dado] {
  const ficha = p.personagemId ? ctx.fichaNoCaso(p.personagemId) : null;
  if (ficha) {
    const f = migrarFicha(ficha.ficha);
    return [dadoEfetivo(f, 'fisico'), dadoEfetivo(f, 'percepcao')];
  }
  if (p.ficha) return [p.ficha.fisico, p.ficha.percepcao ?? 'd4'];
  return ['d6', 'd6'];
}

/** Quem rola por este participante: o mestre, ou o jogador dono dele (ou do personagem). */
function controla(ctx: Contexto, p: VagaDeIniciativa['participante']): boolean {
  if (mestre(ctx)) return true;
  if (p.donoId === ctx.quem.id) return true;
  return p.personagemId !== null && ctx.personagem(p.personagemId)?.donoId === ctx.quem.id;
}

function rolarOnline(ctx: Contexto, vaga: VagaDeIniciativa): RolagemDeIniciativa {
  const [a, b] = vaga.dados ?? ['d6', 'd6'];
  const dados: [number, number] = [rolar(a, ctx.sorteio), rolar(b, ctx.sorteio)];
  return { total: dados[0] + dados[1], origem: 'online', dados };
}

/** Com todos prontos, o combate começa na ordem das iniciativas. */
function comecar(ctx: Contexto, ini: IniciativaEmAndamento): EventoDaMesaSemSeq[] {
  const resultados: ResultadoDeIniciativa[] = [];
  const participantes: ParticipanteDoCombate[] = ini.vagas.map((vaga) => {
    const rolagem = vaga.rolagem ?? rolarOnline(ctx, vaga);
    resultados.push({
      participanteId: vaga.participante.id,
      nome: vaga.participante.nome,
      total: rolagem.total,
      origem: rolagem.origem,
      ...(rolagem.dados && { dados: rolagem.dados }),
      oculto: vaga.participante.oculto,
    });
    return { ...vaga.participante, iniciativa: rolagem.total };
  });
  const inicio = comecarCombate(ctx, participantes, ini.modo);
  return [{ type: 'combat.initiativesRolled', resultados }, ...inicio];
}

export const tratadoresDeIniciativa: Tratadores = {
  'combat.prepare'(ctx, cmd) {
    exigirMestre(ctx);
    exigirSemCombateEmOutraCena(ctx);
    if (ctx.estado.combate?.ativo) throw new Recusa('Já há um combate nesta mesa.');
    if (ctx.estado.iniciativa) {
      throw new Recusa('A iniciativa já está sendo rolada: comece ou cancele antes.');
    }
    const iniciativa: IniciativaEmAndamento = {
      modo: cmd.modo ?? 'assistido',
      // Quem morreu (pela ficha) fica de fora: não rola iniciativa.
      vagas: semOsMortos(ctx, cmd.participantes).map((participante) => ({
        participante,
        dados: dadosDaIniciativa(ctx, participante),
        pronto: false,
        rolagem: null,
      })),
    };
    ctx.estado.iniciativa = iniciativa;
    return [{ type: 'combat.initiativeChanged', iniciativa }];
  },

  'combat.rollInitiative'(ctx, cmd) {
    const ini = exigirIniciativa(ctx);
    const vaga = ini.vagas.find((v) => v.participante.id === cmd.participanteId);
    if (!vaga) throw new Recusa('Esse participante não está na iniciativa.');
    if (!controla(ctx, vaga.participante)) {
      throw new Recusa(`Quem rola a iniciativa de ${vaga.participante.nome} é quem joga com ele.`);
    }
    const rolagem: RolagemDeIniciativa =
      cmd.valor === undefined ? rolarOnline(ctx, vaga) : { total: cmd.valor, origem: 'informada' };
    const atualizada: IniciativaEmAndamento = {
      ...ini,
      vagas: ini.vagas.map((v) => (v === vaga ? { ...v, pronto: true, rolagem } : v)),
    };
    ctx.estado.iniciativa = atualizada;
    // A vaga atualizada vai antes do início mesmo no último valor: quem rolou online vê os dados.
    const mudou: EventoDaMesaSemSeq = { type: 'combat.initiativeChanged', iniciativa: atualizada };
    if (atualizada.vagas.every((v) => v.pronto)) return [mudou, ...comecar(ctx, atualizada)];
    return [mudou];
  },

  'combat.startNow'(ctx) {
    exigirMestre(ctx);
    return comecar(ctx, exigirIniciativa(ctx));
  },

  'combat.cancelInitiative'(ctx) {
    exigirMestre(ctx);
    exigirIniciativa(ctx);
    ctx.estado.iniciativa = null;
    return [{ type: 'combat.initiativeChanged', iniciativa: null }];
  },
};
