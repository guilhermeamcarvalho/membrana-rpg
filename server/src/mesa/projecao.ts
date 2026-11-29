// Re-exporta a projeção única de `@membrana/shared` (usada tanto pelo servidor quanto pelo
// "Ver como jogador" no client, #97).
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
