// Uma mesa ao vivo por campanha: o estado em memória, a sequência dos eventos e `aplicar`, por onde
// passa todo comando. A ordem é sempre: valida o contrato, confere a permissão, aplica num
// rascunho, numera os eventos e, só então, troca o estado. Recusado, nada muda.
import {
  arrumarCenas,
  cenaDoUsuario,
  comCenaEmCima,
  estadoVazioDaMesa,
  focar,
  podeVerCampanha,
  rngCripto,
  validarComando,
  type CampanhaComMembros,
  type CenaAberta,
  type EstadoDaMesa,
  type EventoDaMesa,
  type EventoDaMesaSemSeq,
  type Rng,
  type TipoDeEvento,
} from '@membrana/shared';
import { Recusa, tratar, type Contexto } from './comandos/index.ts';

/** Não mudam o estado: não pedem para salvar. */
const TRANSITORIOS: ReadonlySet<TipoDeEvento> = new Set([
  'token.dragging',
  'prop.dragging',
  'board.pinged',
]);

/** Vão para o registro da sessão (`session_log`): a aba Acontecimentos e o resumo. */
const REGISTRADOS: ReadonlySet<TipoDeEvento> = new Set([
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
  'combat.started',
  'combat.initiativesRolled',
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
  'session.started',
  'session.ended',
]);

export const ehRegistrado = (tipo: TipoDeEvento) => REGISTRADOS.has(tipo);
export const ehTransitorio = (tipo: TipoDeEvento) => TRANSITORIOS.has(tipo);

export type ResultadoDoComando =
  | {
      ok: true;
      eventos: EventoDaMesa[];
      /** O estado antes e depois: a projeção usa os dois (um token que sumiu da vista, por exemplo). */
      antes: EstadoDaMesa;
      depois: EstadoDaMesa;
      /** A cena onde o comando aconteceu: com o grupo dividido, os eventos dela vão só a quem está nela. */
      cena: string | null;
    }
  | { ok: false; motivo: string };

/** O comando numa cena fechada (só no banco): o estado à parte, antes e depois, para gravar a cena. */
export type ResultadoNaCenaFechada =
  | { ok: true; eventos: EventoDaMesaSemSeq[]; antes: EstadoDaMesa; depois: EstadoDaMesa }
  | { ok: false; motivo: string };

export interface DependenciasDaMesa {
  /** Os membros do caso agora, lidos a cada comando: quem saiu perde o acesso na hora. */
  membros: () => CampanhaComMembros['membros'];
  /** O dono do personagem, se ele for deste caso. */
  personagem: (personagemId: string) => { donoId: string } | null;
  /** Um mapa deste caso, como está salvo. */
  mapa: Contexto['mapa'];
  /** Os personagens que o grupo usa neste caso. */
  grupo: Contexto['grupo'];
  /** A ficha e as regras do caso para rodar um teste pela mesa. */
  fichaNoCaso: Contexto['fichaNoCaso'];
  /** Grava o resultado do teste oficial e atualiza a ficha no banco. */
  gravarTeste: Contexto['gravarTeste'];
  /** Uma música do caso, para tocar na trilha. */
  faixa?: Contexto['faixa'];
  /** O mestre define a DT de um teste rolado sem ela. */
  julgarTeste?: Contexto['julgarTeste'];
  /** Ajusta PV ou PD da ficha em ações de investigação/desafio. */
  ajustarRecurso?: Contexto['ajustarRecurso'];
  /** Marca uma habilidade de 1×/cena usada pela mesa (ex.: Faro). */
  marcarUsadaNaCena?: Contexto['marcarUsadaNaCena'];
  /** Muda a ficha do personagem (itens na mesa). */
  mudarFicha?: Contexto['mudarFicha'];
  /** Move um item entre duas fichas numa transação atômica (issue 242). */
  transferirItem?: Contexto['transferirItem'];
  /** Remove um item da ficha para largar no chão do mapa (issue 242). */
  largarItem?: Contexto['largarItem'];
  /** Adiciona um item do chão do mapa na ficha (issue 242). */
  pegarItem?: Contexto['pegarItem'];
  /** Grava uma passagem numa cena fora da mesa (a volta). */
  gravarPassagemEm?: Contexto['gravarPassagemEm'];
  /** O sorteio dos dados; sem ele, usa o criptográfico. */
  sorteio?: Rng;
  /**
   * Grava o mapa que está saindo, antes de uma troca: o que entra é lido do banco, e o que sai
   * deixa de estar em memória. Se falhar, a troca não acontece.
   */
  guardarMapa?: (estado: EstadoDaMesa) => void;
  /** O estado mudou: hora de agendar o salvamento. */
  aoMudar?: () => void;
  /** Grava os eventos importantes. Se falhar, o comando inteiro falha e nada muda. */
  registrar?: (eventos: EventoDaMesa[]) => void;
}

/** Com o grupo dividido, a conversa, as rolagens e os testes dizem de que cena vieram. */
function comCenaDeOrigem(
  evento: EventoDaMesaSemSeq,
  cena: { id: string; nome: string } | null,
): EventoDaMesaSemSeq {
  if (!cena) return evento;
  if (
    evento.type === 'chat.message' ||
    evento.type === 'dice.rolled' ||
    evento.type === 'test.resolved'
  ) {
    return { ...evento, cena };
  }
  return evento;
}

export class Mesa {
  readonly campanhaId: string;
  #estado: EstadoDaMesa;
  #seq: number;
  readonly #deps: DependenciasDaMesa;
  readonly #sorteio: Rng;

  constructor(
    campanhaId: string,
    deps: DependenciasDaMesa,
    salvo?: { estado?: EstadoDaMesa; seq: number },
  ) {
    this.campanhaId = campanhaId;
    this.#deps = deps;
    this.#sorteio = deps.sorteio ?? rngCripto();
    // Campos que vieram depois do último salvamento (uma versão nova do app) nascem vazios.
    const vazio = estadoVazioDaMesa();
    this.#estado = { ...vazio, ...salvo?.estado };
    this.#seq = salvo?.seq ?? 0;
  }

  /** O estado atual. Nunca é mudado no lugar: cada comando troca por um novo. */
  get estado(): EstadoDaMesa {
    return this.#estado;
  }

  /** O número do último evento. */
  get seq(): number {
    return this.#seq;
  }

  /**
   * Valida, confere a permissão e aplica o comando de `quem`, na cena em que ele está (com o grupo
   * dividido, #233) ou em `opcoes.cena`, se ela estiver aberta (uma rota que mexe numa cena).
   */
  aplicar(
    quem: { id: string },
    entrada: unknown,
    opcoes: { cena?: string } = {},
  ): ResultadoDoComando {
    const validacao = validarComando(entrada);
    if (!validacao.ok) return validacao;

    const campanha: CampanhaComMembros = {
      id: this.campanhaId,
      membros: this.#deps.membros(),
    };
    if (!podeVerCampanha(quem, campanha)) return { ok: false, motivo: 'Você não está neste caso.' };

    const foco = opcoes.cena ?? cenaDoUsuario(this.#estado, quem.id);
    const trabalho = {
      estado: focar(structuredClone(this.#estado), foco),
    };
    const cena = trabalho.estado.mapa?.id ?? null;
    let saida: EventoDaMesaSemSeq[];
    try {
      saida = tratar(this.#contexto(quem, campanha, trabalho), validacao.comando);
    } catch (erro) {
      if (erro instanceof Recusa) return { ok: false, motivo: erro.message };
      throw erro;
    }

    // Nada a fazer (como ativar o mapa que já está na mesa): o estado fica como está.
    if (saida.length === 0) {
      return { ok: true, eventos: [], antes: this.#estado, depois: this.#estado, cena };
    }

    const dividido = this.#estado.grupoDividido === true || trabalho.estado.grupoDividido === true;
    const origem =
      dividido && trabalho.estado.mapa
        ? { id: trabalho.estado.mapa.id, nome: trabalho.estado.mapa.nome }
        : null;
    const { estado: rascunho, fechadas } = arrumarCenas(
      trabalho.estado,
      new Set(campanha.membros.map((m) => m.userId)),
    );

    let seq = this.#seq;
    const eventos = saida.map((evento) => ({
      ...comCenaDeOrigem(evento, origem),
      seq: ++seq,
    })) as EventoDaMesa[];
    if (this.#estado.mapa && eventos.some((e) => e.type === 'map.activated')) {
      this.#deps.guardarMapa?.(this.#estado);
    }
    // Cenas que ficaram sem ninguém (grupo dividido): gravadas antes de sair da memória.
    for (const fechada of fechadas) this.#deps.guardarMapa?.(comCenaEmCima(rascunho, fechada));
    const importantes = eventos.filter((e) => REGISTRADOS.has(e.type));
    if (importantes.length > 0) this.#deps.registrar?.(importantes);

    const antes = this.#estado;
    this.#estado = rascunho;
    this.#seq = seq;
    if (eventos.some((e) => !TRANSITORIOS.has(e.type))) this.#deps.aoMudar?.();
    return { ok: true, eventos, antes, depois: rascunho, cena };
  }

  /**
   * O estado do caso com uma cena fechada em cima (lida do banco), para o Escudo olhar ou preparar
   * a cena sem abri-la na mesa. É uma cópia à parte: as outras cenas abertas e o grupo dividido
   * ficam de fora, e o estado da mesa não muda.
   */
  estadoComCenaFechada(cena: CenaAberta): EstadoDaMesa {
    const comACena = comCenaEmCima(structuredClone(this.#estado), structuredClone(cena));
    delete comACena.outrasCenas;
    delete comACena.cenaDe;
    delete comACena.cenaPrincipal;
    return { ...comACena, grupoDividido: false };
  }

  /**
   * Aplica o comando de `quem` numa cena fechada, sobre `estadoComCenaFechada`: valida e confere a
   * permissão como `aplicar`, mas não troca o estado da mesa nem numera eventos (ninguém está na
   * cena). Quem chama grava a cena que volta em `depois`.
   */
  aplicarNaCenaFechada(
    quem: { id: string },
    entrada: unknown,
    cena: CenaAberta,
  ): ResultadoNaCenaFechada {
    const validacao = validarComando(entrada);
    if (!validacao.ok) return validacao;
    const campanha: CampanhaComMembros = { id: this.campanhaId, membros: this.#deps.membros() };
    if (!podeVerCampanha(quem, campanha)) return { ok: false, motivo: 'Você não está neste caso.' };
    const antes = this.estadoComCenaFechada(cena);
    const trabalho = { estado: structuredClone(antes) };
    try {
      const eventos = tratar(this.#contexto(quem, campanha, trabalho), validacao.comando);
      return { ok: true, eventos, antes, depois: trabalho.estado };
    } catch (erro) {
      if (erro instanceof Recusa) return { ok: false, motivo: erro.message };
      throw erro;
    }
  }

  /** O contexto dos tratadores sobre `trabalho.estado`, que o tratador pode trocar (grupo dividido). */
  #contexto(
    quem: { id: string },
    campanha: CampanhaComMembros,
    trabalho: { estado: EstadoDaMesa },
  ): Contexto {
    return {
      quem,
      campanha,
      get estado() {
        return trabalho.estado;
      },
      set estado(estado) {
        trabalho.estado = estado;
      },
      sorteio: this.#sorteio,
      personagem: this.#deps.personagem,
      grupo: this.#deps.grupo,
      mapa: this.#deps.mapa,
      fichaNoCaso: this.#deps.fichaNoCaso,
      gravarTeste: this.#deps.gravarTeste,
      faixa: this.#deps.faixa ?? (() => null),
      julgarTeste: this.#deps.julgarTeste ?? (() => 'nao-encontrado'),
      ...(this.#deps.ajustarRecurso && { ajustarRecurso: this.#deps.ajustarRecurso }),
      ...(this.#deps.marcarUsadaNaCena && { marcarUsadaNaCena: this.#deps.marcarUsadaNaCena }),
      ...(this.#deps.mudarFicha && { mudarFicha: this.#deps.mudarFicha }),
      ...(this.#deps.transferirItem && { transferirItem: this.#deps.transferirItem }),
      ...(this.#deps.largarItem && { largarItem: this.#deps.largarItem }),
      ...(this.#deps.pegarItem && { pegarItem: this.#deps.pegarItem }),
      ...(this.#deps.gravarPassagemEm && { gravarPassagemEm: this.#deps.gravarPassagemEm }),
    };
  }

  /** Dá número a um evento que não nasceu de um comando (presença, ficha editada numa rota). */
  carimbar(evento: EventoDaMesaSemSeq): EventoDaMesa {
    this.#seq += 1;
    return { ...evento, seq: this.#seq };
  }
}
