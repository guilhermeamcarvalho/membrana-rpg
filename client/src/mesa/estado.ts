// A mesa como o navegador a conhece: o que o servidor mandou, evento por evento. Função pura, sem
// React: cada evento devolve um estado novo (ou o mesmo, se não mudou nada).
// O servidor já filtrou o que esta pessoa pode ver; aqui só se aplica.
import {
  USOS_DE_ITENS_GUARDADOS,
  type EventoDaMesa,
  type PericiaOp2,
  type PresencaNaMesa,
  type RegistroDeTeste,
  type TipoDeEvento,
  type VisaoDaMesa,
} from '@membrana/shared';

/** Eventos que ficam gravados em `session_log` (Chat e Acontecimentos). */
const TIPOS_REGISTRADOS: ReadonlySet<TipoDeEvento> = new Set([
  'chat.message',
  'dice.rolled',
  'test.resolved',
  'poi.infoRevealed',
  'poi.lockChanged',
  'portal.lockChanged',
  'door.lockChanged',
  'clue.presented',
  'map.activated',
  'audio.changed',
  'round.started',
  'combat.started',
  'combat.roundChanged',
  'combat.ended',
  'combat.vitalsChanged',
  'combat.vitalsUndone',
  'combat.conditionsChanged',
  'combat.attackResolved',
  'item.used',
  'item.shared',
  'item.transferred',
  'item.dropped',
  'item.pickedUp',
  'ritual.performed',
  'ritual.mishap',
  'ritual.ended',
  'power.used',
  'combat.initiativesRolled',
]);

export function ehEventoRegistrado(evento: EventoDaMesa): boolean {
  return TIPOS_REGISTRADOS.has(evento.type);
}

/**
 * Une eventos vindos de `GET /api/campanhas/:id/registro` com os que chegaram ao vivo pelo
 * Socket.IO, sem nunca repetir o mesmo `seq` e mantendo a ordem crescente (#72).
 */
export function mesclarEventosRegistrados(
  atuais: readonly EventoDaMesa[],
  novos: readonly EventoDaMesa[],
): EventoDaMesa[] {
  const porSeq = new Map<number, EventoDaMesa>();
  for (const evento of atuais) {
    if (ehEventoRegistrado(evento)) porSeq.set(evento.seq, evento);
  }
  let mudou = false;
  for (const evento of novos) {
    if (!ehEventoRegistrado(evento)) continue;
    if (!porSeq.has(evento.seq)) mudou = true;
    porSeq.set(evento.seq, evento);
  }
  if (!mudou && porSeq.size === atuais.length) return atuais as EventoDaMesa[];
  return [...porSeq.values()].sort((a, b) => a.seq - b.seq);
}

export interface MesaNoCliente {
  /** Nulo até o primeiro `mesa.estado`. */
  visao: VisaoDaMesa | null;
  /** O número do último evento aplicado. */
  seq: number;
  online: PresencaNaMesa[];
  /** Tokens e props no meio de um arrasto de outra pessoa: a posição provisória, que não grava. */
  arrastando: Record<string, { x: number; y: number }>;
  /** Eventos registrados que chegaram ao vivo nesta conexão, sem repetição de `seq`. */
  eventos: EventoDaMesa[];
  /** O último teste resolvido ao vivo na mesa, para o cartão no canto do mapa (#70). */
  ultimoTeste: { seq: number; registro: RegistroDeTeste } | null;
  /** A última rolagem livre ao vivo ("2d6+1"), para o pop-up de quem rolou. */
  ultimaRolagem: {
    seq: number;
    autorId: string;
    expressao: string;
    dados: number[];
    total: number;
    secreta: boolean;
  } | null;
  /** O último ponto marcado no mapa ao vivo (#79). */
  ultimoPulso: { seq: number; autorId: string; x: number; y: number } | null;
  /** Último pedido de teste em grupo feito pelo mestre (#96). */
  ultimoPedidoDeTeste: {
    seq: number;
    autorId: string;
    periciaId: PericiaOp2;
    /** Só o mestre recebe a DT do pedido. */
    dt?: number;
  } | null;
  /** Informações recém-reveladas em um POI, para dar destaque no cartão (#86). */
  ultimasDescobertas: { poiId: string; infoIds: string[] } | null;
  /** Contador por personagem: sobe a cada `character.changed`, para recarregar a ficha aberta. */
  versaoPersonagens: Record<string, number>;
}

export const MESA_VAZIA: MesaNoCliente = {
  visao: null,
  seq: 0,
  online: [],
  arrastando: {},
  eventos: [],
  ultimoTeste: null,
  ultimaRolagem: null,
  ultimoPulso: null,
  ultimoPedidoDeTeste: null,
  ultimasDescobertas: null,
  versaoPersonagens: {},
};

function semArrasto(arrastando: MesaNoCliente['arrastando'], tokenId: string) {
  if (!(tokenId in arrastando)) return arrastando;
  return Object.fromEntries(Object.entries(arrastando).filter(([id]) => id !== tokenId));
}

/** Troca o item de mesmo id (ou acrescenta); `null` remove. */
function trocar<T extends { id: string }>(lista: T[], id: string, item: T | null): T[] {
  if (item === null) return lista.filter((x) => x.id !== id);
  return lista.some((x) => x.id === id)
    ? lista.map((x) => (x.id === id ? item : x))
    : [...lista, item];
}

export function aplicarEvento(mesa: MesaNoCliente, evento: EventoDaMesa): MesaNoCliente {
  // O estado completo sempre vale: é o que chega ao entrar, ao voltar de uma queda e ao trocar de mapa.
  if (evento.type === 'mesa.estado') {
    return { ...mesa, visao: evento.estado, seq: evento.seq, arrastando: {}, ultimoPulso: null };
  }

  const eventos = ehEventoRegistrado(evento)
    ? mesclarEventosRegistrados(mesa.eventos, [evento])
    : mesa.eventos;

  if (evento.type === 'character.changed') {
    const atual = mesa.versaoPersonagens[evento.personagemId] ?? 0;
    return {
      ...mesa,
      seq: Math.max(mesa.seq, evento.seq),
      eventos,
      versaoPersonagens: { ...mesa.versaoPersonagens, [evento.personagemId]: atual + 1 },
    };
  }

  if (evento.type === 'test.resolved') {
    // O do ataque já aparece no modal de rolagem e no cartão do ataque: fica só no registro.
    if (evento.doAtaque) return { ...mesa, seq: Math.max(mesa.seq, evento.seq), eventos };
    return {
      ...mesa,
      seq: Math.max(mesa.seq, evento.seq),
      eventos,
      ultimoTeste: { seq: evento.seq, registro: evento.registro },
    };
  }

  // O mestre definiu a DT de um teste rolado sem ela: o mesmo teste, agora com o veredito, no
  // registro desta sessão e no cartão do resultado (o servidor já gravou no histórico).
  if (evento.type === 'test.judged') {
    const { registro } = evento;
    return {
      ...mesa,
      seq: Math.max(mesa.seq, evento.seq),
      eventos: mesa.eventos.map((e) =>
        e.type === 'test.resolved' && e.registro.id === registro.id ? { ...e, registro } : e,
      ),
      ultimoTeste:
        mesa.ultimoTeste?.registro.id === registro.id
          ? { ...mesa.ultimoTeste, registro }
          : mesa.ultimoTeste,
    };
  }

  if (evento.type === 'dice.rolled') {
    const { autorId, expressao, dados, total, secreta } = evento;
    return {
      ...mesa,
      seq: Math.max(mesa.seq, evento.seq),
      eventos,
      ultimaRolagem: { seq: evento.seq, autorId, expressao, dados, total, secreta },
    };
  }

  if (evento.type === 'group.testRequested') {
    return {
      ...mesa,
      seq: Math.max(mesa.seq, evento.seq),
      eventos,
      ultimoPedidoDeTeste: {
        seq: evento.seq,
        autorId: evento.autorId,
        periciaId: evento.periciaId,
        ...(evento.dt !== undefined && { dt: evento.dt }),
      },
    };
  }

  // Atrasado (de antes do último estado completo): o estado já está contado nele; só preserva registro.
  if (evento.seq < mesa.seq) {
    return eventos === mesa.eventos ? mesa : { ...mesa, eventos };
  }

  const seq = evento.seq;
  if (evento.type === 'presence.changed') return { ...mesa, seq, eventos, online: evento.online };

  const { visao } = mesa;
  if (!visao) return { ...mesa, seq, eventos };

  switch (evento.type) {
    case 'token.moved':
      return {
        ...mesa,
        seq,
        eventos,
        arrastando: semArrasto(mesa.arrastando, evento.tokenId),
        visao: {
          ...visao,
          tokens: visao.tokens.map((t) =>
            t.id === evento.tokenId ? { ...t, x: evento.x, y: evento.y } : t,
          ),
        },
      };
    case 'token.dragging':
      return {
        ...mesa,
        seq,
        eventos,
        arrastando: { ...mesa.arrastando, [evento.tokenId]: { x: evento.x, y: evento.y } },
      };
    case 'token.changed':
      return {
        ...mesa,
        seq,
        eventos,
        arrastando: semArrasto(mesa.arrastando, evento.tokenId),
        visao: { ...visao, tokens: trocar(visao.tokens, evento.tokenId, evento.token) },
      };
    case 'prop.dragging':
      return {
        ...mesa,
        seq,
        eventos,
        arrastando: { ...mesa.arrastando, [evento.propId]: { x: evento.x, y: evento.y } },
      };
    case 'prop.changed':
      return {
        ...mesa,
        seq,
        eventos,
        arrastando: semArrasto(mesa.arrastando, evento.propId),
        visao: {
          ...visao,
          props: trocar(visao.props, evento.propId, evento.prop).sort((a, b) => a.ordem - b.ordem),
        },
      };
    case 'darkness.changed':
      return { ...mesa, seq, eventos, visao: { ...visao, breu: evento.breu } };
    case 'mist.changed':
      return { ...mesa, seq, eventos, visao: { ...visao, nevoa: evento.nivel } };
    case 'mist.areasChanged':
      return { ...mesa, seq, eventos, visao: { ...visao, nevoaAreas: evento.areas } };
    case 'template.changed':
      return { ...mesa, seq, eventos, visao: { ...visao, moldes: evento.moldes } };
    case 'map.activated':
      // O mapa novo, com tudo o que está sobre ele, chega logo depois num `mesa.estado`.
      return { ...mesa, seq, eventos, ultimoPulso: null };
    case 'board.pinged':
      return {
        ...mesa,
        seq,
        eventos,
        ultimoPulso: {
          seq,
          autorId: evento.autorId,
          x: evento.x,
          y: evento.y,
          ...(evento.puxarCamera && { puxarCamera: true }),
        },
      };
    case 'map.changed':
      return { ...mesa, seq, eventos, visao: { ...visao, mapa: evento.mapa } };
    // Legado: rodadas fora do combate (o registro de sessões antigas ainda as traz).
    case 'round.started':
    case 'round.acted':
      return { ...mesa, seq, eventos };
    case 'combat.updated':
      return { ...mesa, seq, eventos, visao: { ...visao, combate: evento.combate } };
    case 'combat.started':
    case 'combat.roundChanged':
    case 'combat.ended':
    case 'combat.vitalsChanged':
    case 'combat.vitalsUndone':
    case 'combat.conditionsChanged':
    case 'combat.attackResolved':
      return { ...mesa, seq, eventos };
    case 'session.started':
      return { ...mesa, seq, eventos, visao: { ...visao, sessao: evento.sessao } };
    case 'session.ended':
      return { ...mesa, seq, eventos, visao: { ...visao, sessao: null } };
    case 'scene.changed':
      return { ...mesa, seq, eventos, visao: { ...visao, cena: evento.cena } };
    // Grupo dividido (issue 233): o jogador recebe só se está ligado; o mestre, onde cada um está.
    case 'group.scenesChanged':
      return {
        ...mesa,
        seq,
        eventos,
        visao: {
          ...visao,
          grupoDividido: evento.grupoDividido,
          ...(visao.papel === 'mestre' && {
            cenaPrincipal: evento.cenaPrincipal,
            cenaDe: evento.cenaDe,
          }),
        },
      };
    case 'combat.initiativeChanged':
      return { ...mesa, seq, eventos, visao: { ...visao, iniciativa: evento.iniciativa } };
    case 'item.used': {
      const usos = visao.usosDeItens ?? [];
      const { uso } = evento;
      const usosDeItens = usos.some((u) => u.id === uso.id)
        ? usos.map((u) => (u.id === uso.id ? uso : u))
        : [...usos, uso].slice(-USOS_DE_ITENS_GUARDADOS);
      return { ...mesa, seq, eventos, visao: { ...visao, usosDeItens } };
    }
    case 'room.updated':
      return {
        ...mesa,
        seq,
        eventos,
        visao: { ...visao, salas: trocar(visao.salas ?? [], evento.salaId, evento.sala) },
      };
    case 'poi.changed':
      return {
        ...mesa,
        seq,
        eventos,
        visao: {
          ...visao,
          pois: trocar(visao.pois, evento.poiId, evento.poi).sort((a, b) => a.numero - b.numero),
        },
      };
    case 'portal.changed':
      return {
        ...mesa,
        seq,
        eventos,
        visao: {
          ...visao,
          passagens: trocar(visao.passagens, evento.passagemId, evento.passagem),
        },
      };
    case 'portal.requestsChanged':
      return { ...mesa, seq, eventos, visao: { ...visao, pedidosDePassagem: evento.pedidos } };
    case 'door.changed':
      return {
        ...mesa,
        seq,
        eventos,
        visao: { ...visao, portas: trocar(visao.portas ?? [], evento.portaId, evento.porta) },
      };
    case 'item.groundChanged':
      return {
        ...mesa,
        seq,
        eventos,
        visao: {
          ...visao,
          itensNoChao: trocar(visao.itensNoChao ?? [], evento.itemChaoId, evento.itemNoChao),
        },
      };
    case 'poi.infoRevealed':
      return {
        ...mesa,
        seq,
        eventos,
        ultimasDescobertas: {
          poiId: evento.poiId,
          infoIds: evento.infoIds ?? [],
        },
      };
    case 'clue.changed':
      return {
        ...mesa,
        seq,
        eventos,
        visao: { ...visao, pistas: trocar(visao.pistas, evento.pistaId, evento.pista) },
      };
    case 'clue.caseChanged':
      return {
        ...mesa,
        seq,
        eventos,
        visao: {
          ...visao,
          pistasDoCaso: trocar(visao.pistasDoCaso ?? [], evento.pistaId, evento.pista),
        },
      };
    case 'clue.received':
    case 'clue.presented': {
      const existe = visao.inventario.some(
        (i) => i.pistaId === evento.item.pistaId && i.personagemId === evento.item.personagemId,
      );
      const inventario = existe
        ? visao.inventario.map((i) =>
            i.pistaId === evento.item.pistaId && i.personagemId === evento.item.personagemId
              ? evento.item
              : i,
          )
        : [...visao.inventario, evento.item];
      return { ...mesa, seq, eventos, visao: { ...visao, inventario } };
    }
    case 'clue.revoked':
      return {
        ...mesa,
        seq,
        eventos,
        visao: {
          ...visao,
          inventario: visao.inventario.filter(
            (i) => !(i.pistaId === evento.pistaId && i.personagemId === evento.personagemId),
          ),
        },
      };
    case 'audio.changed':
      return { ...mesa, seq, eventos, visao: { ...visao, trilha: evento.trilha } };
    case 'audio.volumeChanged':
      return visao.trilha
        ? {
            ...mesa,
            seq,
            eventos,
            visao: { ...visao, trilha: { ...visao.trilha, volume: evento.volume } },
          }
        : { ...mesa, seq, eventos };
    default:
      return { ...mesa, seq, eventos };
  }
}
