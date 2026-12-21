// O que cada tratador de comando recebe. O tratador confere a permissão (shared/permissoes.ts),
// muda o rascunho do estado e devolve os eventos; se recusar, lança `Recusa` e nada muda.
import type {
  CampanhaComMembros,
  FichaOp2,
  ItemDaFicha,
  ComandoValidado,
  EstadoDaMesa,
  EventoDaMesaSemSeq,
  PassagemNaMesa,
  RegistroDeTeste,
  Rng,
  TipoDeComando,
} from '@membrana/shared';
import type {
  ConteudoDoMapa,
  EntradaDeTesteDaMesa,
  FichaNoCaso,
  PersonagemDoGrupo,
  ResultadoOperacaoItem,
  ResultadoTransferenciaItem,
} from '../dados.ts';

/** Recusa esperada: a mensagem vai, em português, para quem mandou o comando. */
export class Recusa extends Error {
  override name = 'Recusa';
}

export interface Contexto {
  quem: { id: string };
  campanha: CampanhaComMembros;
  /** Cópia do estado: o tratador muda à vontade; só vira o estado se não houver recusa. */
  estado: EstadoDaMesa;
  /** O sorteio oficial dos dados (criptográfico no app; semente fixa nos testes). */
  sorteio: Rng;
  /** O dono do personagem, se o personagem for deste caso. */
  personagem: (personagemId: string) => { donoId: string } | null;
  /** Os personagens que o grupo usa neste caso (para "Trazer o grupo"). */
  grupo: () => PersonagemDoGrupo[];
  /** Um mapa deste caso, como está salvo (com tokens, props e breu); ou nulo. */
  mapa: (mapaId: string) => ConteudoDoMapa | null;
  /** A ficha e as regras do caso para rodar um teste pela mesa. */
  fichaNoCaso: (personagemId: string) => FichaNoCaso | null;
  /** Persiste a ficha atualizada e o registro do teste oficial. */
  gravarTeste: (entrada: EntradaDeTesteDaMesa) => RegistroDeTeste;
  /** O mestre define a DT de um teste rolado sem ela (`julgarTeste` em dados.ts). */
  julgarTeste: (testeId: string, dt: number) => RegistroDeTeste | 'nao-encontrado' | 'ja-julgado';
  /** Uma música enviada a este caso (RF-71), ou nulo. */
  faixa: (faixaId: string) => { nome: string; arquivo: string } | null;
  /** Ajusta PV ou PD da ficha em ações de investigação/desafio (#84, #85). */
  ajustarRecurso?: (personagemId: string, campo: 'pv' | 'pd', delta: number) => void;
  /** Marca uma habilidade de 1×/cena usada pela mesa (ex.: Faro ao Examinar). */
  marcarUsadaNaCena?: (personagemId: string, habilidadeId: string) => void;
  /**
   * Grava uma passagem numa cena que não está na mesa (a volta, #230). Falso se a cena não for do
   * caso. Chame por último no tratador: o banco muda na hora.
   */
  gravarPassagemEm?: (mapaId: string, passagem: PassagemNaMesa) => boolean;
  /** Muda a ficha do personagem (itens na mesa, issue 240). Chame por último no tratador. */
  mudarFicha?: (personagemId: string, mudar: (ficha: FichaOp2) => FichaOp2) => void;
  /** Move um item entre duas fichas numa transação atômica (issue 242). */
  transferirItem?: (
    origemId: string,
    destinoId: string,
    itemId: string,
  ) => ResultadoTransferenciaItem;
  /** Remove um item da ficha para largar no chão do mapa (issue 242). */
  largarItem?: (personagemId: string, itemId: string) => ResultadoOperacaoItem;
  /** Adiciona um item do chão do mapa na ficha (issue 242). */
  pegarItem?: (personagemId: string, item: ItemDaFicha) => ResultadoOperacaoItem;
}

export type ComandoDo<T extends TipoDeComando> = Extract<ComandoValidado, { type: T }>;

export type Tratador<T extends TipoDeComando> = (
  ctx: Contexto,
  comando: ComandoDo<T>,
) => EventoDaMesaSemSeq[];

export type Tratadores = { [T in TipoDeComando]?: Tratador<T> };

/** Tokens, props e breu são de um mapa: sem mapa na mesa, não há onde pôr. */
export function exigirMapa(ctx: Contexto) {
  if (!ctx.estado.mapa) throw new Recusa('Ponha um mapa na mesa antes.');
  return ctx.estado.mapa;
}
