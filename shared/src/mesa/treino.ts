// O caso de treino do tutorial (aprender a mestrar): o que o servidor semeia e o cliente precisa
// saber para marcar as tarefas sozinho. Uma casa abandonada: a sala à vista, o resto no breu.
import type { AreaDoBreu } from '../schemas/mesa.ts';

const retangulo = (x: number, y: number, largura: number, altura: number) => ({
  tipo: 'retangulo' as const,
  x,
  y,
  largura,
  altura,
});

/** O mapa pronto da casa (2240 × 1600, quadrados de 80). */
export const MAPA_DO_TREINO = 'mapa:casa';

/** Onde os dois investigadores começam: na sala, perto da porta da frente. */
export const POSICOES_DO_TREINO: readonly { x: number; y: number }[] = [
  { x: 360, y: 440 },
  { x: 360, y: 520 },
];

/** A cozinha com o corredor e os três cômodos de baixo começam cobertos. */
export const BREU_DO_TREINO: readonly AreaDoBreu[] = [
  { id: 'breu_treino_cozinha', modo: 'cobrir', forma: retangulo(1120, 160, 960, 720) },
  { id: 'breu_treino_fundos', modo: 'cobrir', forma: retangulo(160, 880, 1920, 560) },
];

/** O mestre revelou alguma parte da casa: tirou uma área do breu inicial ou abriu uma nova. */
export function revelouNoTreino(breu: readonly AreaDoBreu[]): boolean {
  return (
    breu.some((a) => a.modo === 'revelar') ||
    BREU_DO_TREINO.some((inicial) => !breu.some((a) => a.id === inicial.id))
  );
}

/** Algum investigador saiu do lugar em que começou. */
export function moveuNoTreino(posicoes: readonly { x: number; y: number }[]): boolean {
  return posicoes.some((p) => !POSICOES_DO_TREINO.some((i) => i.x === p.x && i.y === p.y));
}

/** Os ids da Rita e do vulto no combate do treino de jogador (o Mestre do treino os escolhe). */
export const ID_DA_RITA_NO_COMBATE = 'treino_rita';
export const ID_DO_VULTO_NO_COMBATE = 'treino_vulto';
