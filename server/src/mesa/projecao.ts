// Re-exporta a projeção única de `@membrana/shared` (usada tanto pelo servidor quanto pelo
// "Ver como jogador" no client, #97), e junta a ela o grupo dividido (#233): cada pessoa recebe a
// cena em que está.
import {
  cenaAberta,
  cenaDoUsuario,
  ehEventoDoCaso,
  focar,
  projetarEstado,
  projetarEventos,
  type Espectador,
  type EstadoDaMesa,
  type EventoDaMesa,
  type VisaoDaMesa,
} from '@membrana/shared';

export {
  pistaParaJogador,
  poiParaJogador,
  projetarEstado,
  projetarEventos,
  projetarRegistro,
  propVisivel,
  tokenVisivel,
  type Espectador,
} from '@membrana/shared';

/** A mesa como a pessoa vê agora: a cena em que ela está. */
export function estadoPara(quem: Espectador, estado: EstadoDaMesa): VisaoDaMesa {
  return projetarEstado(quem, focar(estado, cenaDoUsuario(estado, quem.id)));
}

const mesmaCena = (antes: EstadoDaMesa, depois: EstadoDaMesa, mapaId: string | null) =>
  mapaId === null ||
  JSON.stringify(cenaAberta(antes, mapaId)) === JSON.stringify(cenaAberta(depois, mapaId));

/**
 * O que a pessoa recebe de um comando. Com o grupo junto, a projeção de sempre. Com ele dividido:
 * os eventos da cena do comando, se ela está lá; de outra cena, só os do caso inteiro (conversa,
 * rolagens, trilha); e, se ela mudou de cena ou a cena dela mudou por fora (alguém chegou), a cena
 * inteira de novo.
 */
export function eventosPara(
  quem: Espectador,
  eventos: readonly EventoDaMesa[],
  antes: EstadoDaMesa,
  depois: EstadoDaMesa,
  /** A cena do comando; nula ou ausente nos avisos que não são de cena (presença, ficha). */
  cena: string | null = null,
): EventoDaMesa[] {
  if (!antes.grupoDividido && !depois.grupoDividido) {
    return projetarEventos(quem, eventos, antes, depois);
  }
  const deAntes = cenaDoUsuario(antes, quem.id);
  const agora = cenaDoUsuario(depois, quem.id);
  if (agora === cena && deAntes === agora) {
    return projetarEventos(quem, eventos, focar(antes, cena), focar(depois, cena));
  }
  const doCaso = projetarEventos(
    quem,
    eventos.filter((e) => ehEventoDoCaso(e.type)),
    focar(antes, agora),
    focar(depois, agora),
  );
  const ultimo = eventos.at(-1);
  if (!ultimo || (deAntes === agora && mesmaCena(antes, depois, agora))) return doCaso;
  return [...doCaso, { type: 'mesa.estado', estado: estadoPara(quem, depois), seq: ultimo.seq }];
}
