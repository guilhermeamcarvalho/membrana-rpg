// Os passos do relógio (Cap. 7, "Preparando uma missão": "divida isso em 3 a 5 passos"): o rascunho
// do editor, o que se guarda nas notas e quando o relógio chega num passo que deixa uma pista. Onde
// a pista está e se alguém já tem, quem diz é o servidor (`pistasDosPassos`).
import type { PassoDoRelogio } from '@membrana/shared';
import type { GrupoDeCaminhos } from './caminhos.ts';

const vazio = (p: PassoDoRelogio) => !p.texto.trim() && !p.pista;

/** Um passo por segmento, com os que o relógio já tem (os guardados a mais ficam no fim). */
export function rascunhoDosPassos(
  passos: readonly PassoDoRelogio[] | undefined,
  segmentos: number,
): PassoDoRelogio[] {
  const atuais = [...(passos ?? [])];
  while (atuais.length < segmentos) atuais.push({ texto: '' });
  return atuais;
}

/** O que vai para as notas: até os segmentos, sem os vazios do fim. Tudo vazio: nada. */
export function passosParaGuardar(
  rascunho: readonly PassoDoRelogio[],
  segmentos: number,
): PassoDoRelogio[] | undefined {
  const passos = rascunho
    .slice(0, segmentos)
    .map((p) => (p.pista ? { texto: p.texto.trim(), pista: p.pista } : { texto: p.texto.trim() }));
  while (passos.length > 0 && vazio(passos[passos.length - 1] as PassoDoRelogio)) passos.pop();
  return passos.length > 0 ? passos : undefined;
}

/** Os números (1 = o primeiro) dos passos com algo escrito que saem com menos segmentos. */
export function passosQueSaem(rascunho: readonly PassoDoRelogio[], segmentos: number): number[] {
  return rascunho.flatMap((p, i) => (i >= segmentos && !vazio(p) ? [i + 1] : []));
}

export interface GrupoDePistas {
  titulo: string;
  pistas: { pistaId: string; titulo: string }[];
}

/** As pistas das opções do "Ligar caminho" (de cada cena e do caso), para o passo escolher uma. */
export function gruposDePistas(grupos: readonly GrupoDeCaminhos[]): GrupoDePistas[] {
  return grupos.flatMap((g) => {
    const pistas = g.opcoes.flatMap((o) =>
      o.caminho.tipo === 'pista' ? [{ pistaId: o.caminho.pistaId, titulo: o.titulo }] : [],
    );
    return pistas.length > 0 ? [{ titulo: g.titulo, pistas }] : [];
  });
}

/**
 * O índice do passo a que o relógio acabou de chegar, se ele deixa uma pista. Só avançando: o "−"
 * não desfaz nada nem avisa.
 */
export function chegouNoPasso(
  passos: readonly PassoDoRelogio[] | undefined,
  antes: number,
  depois: number,
): number | null {
  if (depois !== antes + 1) return null;
  const indice = depois - 1;
  return passos?.[indice]?.pista ? indice : null;
}
