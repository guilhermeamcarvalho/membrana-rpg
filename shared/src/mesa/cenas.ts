// Grupo dividido (#233): várias cenas abertas ao mesmo tempo. O estado tem sempre uma cena em cima
// (os campos de `CAMPOS_DA_CENA`) e as outras em `outrasCenas`. Para agir ou olhar uma cena, ela
// vai para cima com `focar`; o resto do estado (trilha, sessão, chat, pistas com alguém) é do caso
// inteiro e não muda de lugar.
import {
  CAMPOS_DA_CENA,
  type CenaAberta,
  type EstadoDaMesa,
  type EventoDaMesaSemSeq,
} from '../schemas/mesa.ts';

type TipoDeEvento = EventoDaMesaSemSeq['type'];

/** A cena de cima do estado, separada do resto; nula sem mapa na mesa. */
export function cenaDoEstado(estado: EstadoDaMesa): CenaAberta | null {
  if (!estado.mapa) return null;
  const cena: Record<string, unknown> = {};
  for (const campo of CAMPOS_DA_CENA) {
    if (estado[campo] !== undefined) cena[campo] = estado[campo];
  }
  return cena as CenaAberta;
}

/** O estado com `cena` em cima, no lugar da que estava (campo a campo, inclusive os ausentes). */
export function comCenaEmCima(estado: EstadoDaMesa, cena: CenaAberta): EstadoDaMesa {
  const daCena = new Set<string>(CAMPOS_DA_CENA);
  const resto = Object.entries(estado).filter(([campo]) => !daCena.has(campo));
  return { ...Object.fromEntries(resto), ...cena } as unknown as EstadoDaMesa;
}

/**
 * O estado com a cena `mapaId` em cima; a que estava em cima vai para `outrasCenas`. Já em cima,
 * sem id ou sem essa cena aberta: o próprio estado.
 */
export function focar(estado: EstadoDaMesa, mapaId: string | null): EstadoDaMesa {
  if (mapaId === null || estado.mapa?.id === mapaId) return estado;
  const alvo = estado.outrasCenas?.[mapaId];
  if (!alvo) return estado;
  const outras = Object.fromEntries(
    Object.entries(estado.outrasCenas ?? {}).filter(([id]) => id !== mapaId),
  );
  const atual = cenaDoEstado(estado);
  if (atual) outras[atual.mapa.id] = atual;
  return { ...comCenaEmCima(estado, alvo), outrasCenas: outras };
}

/** A cena em que a pessoa está: com o grupo junto, a de cima, para todos. */
export function cenaDoUsuario(estado: EstadoDaMesa, usuarioId: string): string | null {
  const deCima = estado.mapa?.id ?? null;
  if (!estado.grupoDividido) return deCima;
  return estado.cenaDe?.[usuarioId] ?? estado.cenaPrincipal ?? deCima;
}

/** Todas as cenas abertas: a de cima e as outras. */
export function cenasAbertas(estado: EstadoDaMesa): CenaAberta[] {
  const deCima = cenaDoEstado(estado);
  return [...(deCima ? [deCima] : []), ...Object.values(estado.outrasCenas ?? {})];
}

/** A cena aberta com o id, em cima ou não; nula se não estiver aberta. */
export function cenaAberta(estado: EstadoDaMesa, mapaId: string): CenaAberta | null {
  if (estado.mapa?.id === mapaId) return cenaDoEstado(estado);
  return estado.outrasCenas?.[mapaId] ?? null;
}

/**
 * Os eventos do caso inteiro: com o grupo dividido, vão para todos, em qualquer cena (o chat e as
 * rolagens com a cena de origem). Os outros são da cena onde o comando aconteceu.
 */
const EVENTOS_DO_CASO: ReadonlySet<TipoDeEvento> = new Set<TipoDeEvento>([
  'presence.changed',
  'character.changed',
  'campaign.deleted',
  'audio.changed',
  'audio.volumeChanged',
  'chat.message',
  'dice.rolled',
  'test.resolved',
  'test.judged',
  'session.started',
  'session.ended',
  'group.testRequested',
  'group.scenesChanged',
  'clue.received',
  'clue.revoked',
  'clue.presented',
  'clue.caseChanged',
  'item.used',
  'item.shared',
  'item.transferred',
  'ritual.performed',
  'ritual.mishap',
  'ritual.ended',
  'power.used',
]);

export const ehEventoDoCaso = (tipo: TipoDeEvento) => EVENTOS_DO_CASO.has(tipo);

/**
 * Arruma o estado depois de um comando: a cena principal volta para cima; quem saiu do caso e quem
 * está na principal saem de `cenaDe`; e fecham as outras cenas sem ninguém (a de combate fica).
 * Com o grupo junto, só a de cima fica aberta. Devolve as cenas que fecharam, para gravar.
 */
export function arrumarCenas(
  estado: EstadoDaMesa,
  membros: ReadonlySet<string>,
): { estado: EstadoDaMesa; fechadas: CenaAberta[] } {
  if (!estado.grupoDividido) {
    if (!estado.outrasCenas && !estado.cenaDe && estado.cenaPrincipal === undefined) {
      return { estado, fechadas: [] };
    }
    const junto = { ...estado };
    delete junto.outrasCenas;
    delete junto.cenaDe;
    delete junto.cenaPrincipal;
    return { estado: junto, fechadas: Object.values(estado.outrasCenas ?? {}) };
  }
  const arrumado = focar(estado, estado.cenaPrincipal ?? null);
  const principal = arrumado.mapa?.id;
  const outras = arrumado.outrasCenas ?? {};
  const cenaDe: Record<string, string> = {};
  for (const [usuario, mapaId] of Object.entries(arrumado.cenaDe ?? {})) {
    if (membros.has(usuario) && mapaId !== principal && mapaId in outras) cenaDe[usuario] = mapaId;
  }
  const ocupadas = new Set(Object.values(cenaDe));
  const abertas: Record<string, CenaAberta> = {};
  const fechadas: CenaAberta[] = [];
  for (const [mapaId, cena] of Object.entries(outras)) {
    if (ocupadas.has(mapaId) || cena.combate?.ativo) abertas[mapaId] = cena;
    else fechadas.push(cena);
  }
  return { estado: { ...arrumado, cenaDe, outrasCenas: abertas }, fechadas };
}
