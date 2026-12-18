// Trilha sonora da mesa (RF-70 a RF-74): o mestre escolhe o que toca, para a mesa inteira, e cada
// jogador controla só o próprio volume. Toca um ambiente pronto (gerado no navegador, sem arquivo)
// ou uma música que o mestre enviou ao caso (MP3, OGG ou WAV), sempre em repetição.

/** RF-70: os quatro ambientes prontos. O id vai no `audio.play`; o som é gerado no navegador. */
export const AMBIENTES_PRONTOS = [
  { id: 'amb:estatica', nome: 'Estática de rádio' },
  { id: 'amb:drone', nome: 'Drone do Outro Lado' },
  { id: 'amb:chuva', nome: 'Chuva na janela' },
  { id: 'amb:coracao', nome: 'Coração acelerado' },
] as const;

export const IDS_AMBIENTES_PRONTOS = [
  'amb:estatica',
  'amb:drone',
  'amb:chuva',
  'amb:coracao',
] as const;

export type IdDeAmbientePronto = (typeof AMBIENTES_PRONTOS)[number]['id'];

const IDS_DE_AMBIENTES: ReadonlySet<string> = new Set(AMBIENTES_PRONTOS.map((a) => a.id));
export const ehAmbientePronto = (id: string): id is IdDeAmbientePronto => IDS_DE_AMBIENTES.has(id);

/** RF-71: os formatos de música aceitos. */
export const FORMATOS_DE_MUSICA = ['mp3', 'ogg', 'wav'] as const;
export type FormatoDeMusica = (typeof FORMATOS_DE_MUSICA)[number];

/** A música enviada fica com o hash do conteúdo no nome, como as imagens. */
export const NOME_DE_MUSICA = /^[0-9a-f]{64}\.(mp3|ogg|wav)$/;

/** Até 15 MB por música (aba Arquitetura técnica). */
export const LIMITE_DA_MUSICA = 15 * 1024 * 1024;

/** O volume da mesa quando o mestre toca sem dizer qual. */
export const VOLUME_PADRAO_DA_TRILHA = 0.6;

/** Uma música enviada ao caso (GET /api/campanhas/:id/faixas, só o mestre). */
export interface FaixaDoCaso {
  id: string;
  nome: string;
  /** `<hash>.mp3`, `.ogg` ou `.wav`. */
  arquivo: string;
  /** ISO. */
  criadoEm: string;
}

/** O nome de cada ambiente pronto, para o topo da mesa e o registro. */
export function nomeDoAmbiente(id: string): string | null {
  return AMBIENTES_PRONTOS.find((a) => a.id === id)?.nome ?? null;
}
