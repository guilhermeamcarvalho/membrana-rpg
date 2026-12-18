// Passagens entre cenas (issue 230): os nomes e os desenhos usados no palco, no painel e no cartão.
// Os desenhos seguem o padrão dos ícones do app (viewBox 24, traço de 2 px); o palco os desenha
// com Konva, o painel com SVG.
import type {
  AcessoDaPassagem,
  AcessoDaPorta,
  IconeDaPassagem,
  PassagemNaMesa,
  PassagemParaJogador,
  PortaNaMesa,
  PortaParaJogador,
} from '@membrana/shared';

export const NOMES_DOS_ICONES: Record<IconeDaPassagem, string> = {
  porta: 'Porta',
  escada: 'Escada',
  elevador: 'Elevador',
  entrada: 'Entrada',
  saida: 'Saída',
  passagem: 'Passagem',
};

/** Os traços de cada ícone, num quadrado de 24. */
export const DESENHOS_DOS_ICONES: Record<IconeDaPassagem, string> = {
  porta: 'M5 21V3h11v18 M3 21h16 M13 12v.5',
  escada: 'M3 20h5v-5h5v-5h5V5h3',
  elevador: 'M5 3h14v18H5z M9 10l3-3 3 3 M9 14l3 3 3-3',
  entrada: 'M14 4h5v16h-5 M3 12h11 M10 8l4 4-4 4',
  saida: 'M10 4H5v16h5 M9 12h12 M17 8l4 4-4 4',
  passagem: 'M5 21V10a7 7 0 0 1 14 0v11 M3 21h18',
};

export const NOMES_DOS_ACESSOS: Record<AcessoDaPassagem, string> = {
  mestre: 'Só o mestre',
  pedir: 'Jogador pede',
  livre: 'Livre',
};

export const AJUDA_DOS_ACESSOS: Record<AcessoDaPassagem, string> = {
  mestre: 'Os jogadores veem a passagem, mas só você atravessa.',
  pedir: 'O jogador pede para atravessar e você decide.',
  livre: 'Qualquer jogador atravessa com um clique.',
};

export const ehPassagemDoMestre = (
  passagem: PassagemNaMesa | PassagemParaJogador,
): passagem is PassagemNaMesa => 'destinoMapaId' in passagem;

/** O cadeado do selo da passagem trancada (o mesmo ícone do app), num quadrado de 24. */
export const DESENHO_DO_CADEADO = 'M5 11h14v10H5z M8 11V7a4 4 0 0 1 8 0v4';

/** Trancada: tem tranca e ela ainda não abriu (ninguém atravessa). */
export function passagemTrancada(passagem: PassagemNaMesa | PassagemParaJogador): boolean {
  return passagem.tranca !== null && !passagem.estadoTranca?.aberta;
}

export const NOMES_ACESSOS_PORTA: Record<AcessoDaPorta, string> = {
  mestre: 'Só o mestre',
  livre: 'Qualquer jogador',
};

export const ehPortaDoMestre = (porta: PortaNaMesa | PortaParaJogador): porta is PortaNaMesa =>
  'breuIds' in porta;

export function portaTrancada(porta: PortaNaMesa | PortaParaJogador): boolean {
  return porta.tranca !== null && !porta.estadoTranca?.aberta;
}
