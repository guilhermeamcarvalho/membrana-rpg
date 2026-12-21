import { customAlphabet } from 'nanoid';

// Minúsculas e números: cabem em URL e não confundem quem lê em voz alta. 16 caracteres sobram.
const gerar = customAlphabet('0123456789abcdefghijklmnopqrstuvwxyz', 16);

/** Prefixo diz o que é o id só de olhar: usr_…, cmp_…, sys_…, inv_…, chr_…, tst_…, tok_…, prp_…, nev_… (breu), nva_… (névoa por área), itm_… (item do mestre), map_…, msg_…, rom_…, poi_…, pst_…, prt_… (passagem), trk_…, obj_… (objetivo do caso), anot_… (anotação no quadro) */
export type PrefixoDeId =
  | 'usr'
  | 'cmp'
  | 'sys'
  | 'inv'
  | 'chr'
  | 'tst'
  | 'tok'
  | 'prp'
  | 'nev'
  | 'nva'
  | 'itm'
  | 'map'
  | 'msg'
  | 'rom'
  | 'poi'
  | 'pst'
  | 'trk'
  | 'obj'
  | 'anot'
  /** Pedido de Recapitular (RF-34). */
  | 'rcp'
  /** Ajuste de PV/PD no combate, para desfazer (#234). */
  | 'aju'
  /** Ataque em andamento no combate (#235). */
  | 'atq'
  /** Uso de item na mesa (issue 240). */
  | 'uso'
  /** Passagem entre cenas (#230). */
  | 'prt'
  /** Porta interna no mapa (#231). */
  | 'dor'
  /** Item largado no chão do mapa (issue 242). */
  | 'drp'
  /** Pedido do jogador para atravessar uma passagem (#230). */
  | 'ppd'
  /** Dano de fim de rodada esperando o mestre (#237). */
  | 'dfr'
  /** Molde de área no mapa (issue 238). */
  | 'mld'
  /** Efeito em área no combate (issue 238). */
  | 'are'
  /** Ritual ativo no combate (Cap. 6). */
  | 'rat'
  /** Disciplina de quem sofreu dano sustentando um ritual (Cap. 6). */
  | 'sus';

export function novoId(prefixo: PrefixoDeId): string {
  return `${prefixo}_${gerar()}`;
}
