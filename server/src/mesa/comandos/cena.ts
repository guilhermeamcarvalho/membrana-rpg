// Recapitular e Compartilhar (RF-34, livro v1.2 p. 25, "Ações de investigação").
//   - Recapitular: o jogador resume em personagem o que o grupo sabe; se o mestre achar coerente,
//     o servidor rola Intuição DT 10. Passou: ganha uma pista nova (o mestre entrega).
//   - Compartilhar: o jogador explica uma pista a um aliado; o aliado faz, sem gastar ação, a melhor
//     dele entre Pesquisa e Intuição, DT 10. Passou: deduz uma pista nova (o mestre entrega).
//   - Nas duas, depois que alguém acerta, ninguém usa de novo na cena. Trocar o mapa, abrir uma
//     sessão ou o "Nova cena" do mestre começam outra cena.
import {
  cenaVazia,
  DT_DAS_ACOES_DA_CENA,
  migrarFicha,
  PERICIA_DO_RECAPITULAR,
  periciaDoCompartilhar,
  podeConduzirMesa,
  testarPericia,
  type AcaoDaCena,
  type EstadoDaCena,
  type EstadoDaMesa,
  type EventoDaMesaSemSeq,
  type PericiaOp2,
} from '@membrana/shared';
import { novoId } from '../../db/ids.ts';
import { Recusa, type Contexto, type Tratadores } from './contexto.ts';
import { resolverPersonagemId } from './investigar.ts';
import { cobrarMaldicoesDeFimDeCena, recarregarItensNaCena } from './itens.ts';
import { gastarAcaoImportante } from './turno.ts';

const NOME_DA_ACAO = { recapitular: 'Recapitular', compartilhar: 'Compartilhar' } as const;

/** A cena da mesa, criada na primeira vez (mesas salvas antes do RF-34 não têm). */
function cenaDe(estado: EstadoDaMesa): EstadoDaCena {
  estado.cena ??= cenaVazia();
  return estado.cena;
}

/**
 * Começa outra cena: as duas ações voltam a valer, os pedidos pendentes saem e os itens que voltam
 * a cada cena (Taser) recarregam (issue 240).
 */
export function novaCena(ctx: Contexto): EventoDaMesaSemSeq[] {
  const { estado } = ctx;
  const tinha = estado.cena;
  estado.cena = cenaVazia();
  const mudou =
    tinha && (tinha.pedidos.length > 0 || Object.values(tinha.acertos).some((a) => a !== null));
  return [
    ...(mudou ? [{ type: 'scene.changed' as const, cena: estado.cena }] : []),
    ...recarregarItensNaCena(ctx),
    ...cobrarMaldicoesDeFimDeCena(ctx, true),
  ];
}

function exigirAberta(cena: EstadoDaCena, acao: AcaoDaCena) {
  if (cena.acertos[acao]) {
    throw new Recusa(`${NOME_DA_ACAO[acao]} já deu certo nesta cena. Espere a próxima cena.`);
  }
}

/** Rola a perícia pelo servidor, grava no histórico e diz se passou da DT 10. */
function rolar(
  ctx: Contexto,
  personagemId: string,
  periciaId: PericiaOp2,
  autorId: string,
): { passou: boolean; eventos: EventoDaMesaSemSeq[] } {
  const alvo = ctx.fichaNoCaso(personagemId);
  if (!alvo) throw new Recusa('Esse personagem não está neste caso.');
  const teste = testarPericia(
    migrarFicha(alvo.ficha),
    { periciaId, dt: DT_DAS_ACOES_DA_CENA },
    ctx.sorteio,
  );
  const registro = ctx.gravarTeste({ personagemId, autorId, origem: 'virtual', periciaId, teste });
  const { veredito } = teste.resultado;
  return {
    passou: veredito === 'sucesso' || veredito === 'critico',
    eventos: [
      { type: 'test.resolved', registro },
      { type: 'character.changed', campanhaId: ctx.campanha.id, personagemId, removido: false },
    ],
  };
}

export const tratadoresDaCena: Tratadores = {
  'scene.recap'(ctx, { personagemId: pedido, texto }) {
    const cena = cenaDe(ctx.estado);
    exigirAberta(cena, 'recapitular');
    const personagemId = resolverPersonagemId(ctx, pedido);
    if (cena.pedidos.some((p) => p.personagemId === personagemId)) {
      throw new Recusa('Este personagem já tem uma recapitulação esperando o mestre.');
    }
    // É uma ação de investigação: no combate, gasta a ação importante do turno.
    const eventosDoTurno = gastarAcaoImportante(ctx, personagemId);
    cena.pedidos.push({
      id: novoId('rcp'),
      personagemId,
      autorId: ctx.quem.id,
      texto,
      em: new Date().toISOString(),
    });
    return [...eventosDoTurno, { type: 'scene.changed', cena }];
  },

  'scene.judgeRecap'(ctx, { pedidoId, coerente }) {
    if (!podeConduzirMesa(ctx.quem, ctx.campanha)) {
      throw new Recusa('Só o mestre julga a recapitulação.');
    }
    const cena = cenaDe(ctx.estado);
    const pedido = cena.pedidos.find((p) => p.id === pedidoId);
    if (!pedido) throw new Recusa('Essa recapitulação não está mais esperando.');
    cena.pedidos = cena.pedidos.filter((p) => p.id !== pedidoId);

    if (!coerente) {
      return [
        { type: 'scene.changed', cena },
        {
          type: 'chat.message',
          id: novoId('msg'),
          autorId: ctx.quem.id,
          texto:
            'O mestre não achou a recapitulação coerente. Revejam o que o grupo já sabe e tentem de novo.',
          para: pedido.autorId,
          narracao: false,
          em: new Date().toISOString(),
        },
      ];
    }

    const { passou, eventos } = rolar(
      ctx,
      pedido.personagemId,
      PERICIA_DO_RECAPITULAR,
      pedido.autorId,
    );
    if (passou) {
      cena.acertos.recapitular = {
        personagemId: pedido.personagemId,
        em: new Date().toISOString(),
      };
      // Depois que alguém acerta, ninguém usa de novo na cena: os outros pedidos saem.
      cena.pedidos = [];
    }
    return [...eventos, { type: 'scene.changed', cena }];
  },

  'scene.share'(ctx, { personagemId: pedido, aliadoId, texto }) {
    const cena = cenaDe(ctx.estado);
    exigirAberta(cena, 'compartilhar');
    const personagemId = resolverPersonagemId(ctx, pedido);
    if (aliadoId === personagemId) throw new Recusa('Explique a pista a outro personagem.');
    const aliado = ctx.grupo().find((p) => p.personagemId === aliadoId);
    if (!aliado) throw new Recusa('Esse aliado não está no grupo deste caso.');
    const fichaDoAliado = ctx.fichaNoCaso(aliadoId);
    if (!fichaDoAliado) throw new Recusa('Esse aliado não está no grupo deste caso.');

    // Quem explica gasta a ação (no combate); o aliado rola sem gastar a dele.
    const eventosDoTurno = gastarAcaoImportante(ctx, personagemId);
    const periciaId = periciaDoCompartilhar(migrarFicha(fichaDoAliado.ficha));
    const { passou, eventos } = rolar(ctx, aliadoId, periciaId, ctx.quem.id);
    if (passou) {
      cena.acertos.compartilhar = { personagemId: aliadoId, em: new Date().toISOString() };
    }
    return [
      ...eventosDoTurno,
      {
        type: 'chat.message',
        id: novoId('msg'),
        autorId: ctx.quem.id,
        texto: `[Compartilhar com ${aliado.nome}] ${texto}`,
        para: null,
        narracao: false,
        em: new Date().toISOString(),
      },
      ...eventos,
      ...(passou ? [{ type: 'scene.changed' as const, cena }] : []),
    ];
  },

  'scene.reset'(ctx) {
    if (!podeConduzirMesa(ctx.quem, ctx.campanha)) {
      throw new Recusa('Só o mestre começa outra cena.');
    }
    const eventos = novaCena(ctx);
    // Mesmo sem nada a limpar, todos recebem a cena nova (zerada).
    return eventos.some((e) => e.type === 'scene.changed')
      ? eventos
      : [{ type: 'scene.changed', cena: ctx.estado.cena ?? cenaVazia() }, ...eventos];
  },
};
