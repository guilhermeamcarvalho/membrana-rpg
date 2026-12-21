// As mesas em memória, uma por campanha, ligadas ao banco: carregam o último estado salvo,
// agendam o salvamento a cada mudança e gravam os eventos importantes no registro da sessão.
import { cenasAbertas, type Rng } from '@membrana/shared';
import type { Banco } from '../db/index.ts';
import { membrosDe } from '../http/campanhas/dados.ts';
import {
  ajustarRecursoDaFicha,
  mudarFichaDoPersonagem,
  transferirItemEntrePersonagens,
  largarItemDaFicha,
  pegarItemParaFicha,
  donoDoPersonagemNoCaso,
  gravarEstado,
  gravarMapa,
  gravarPassagemEm,
  gravarTesteDaMesa,
  lerEstadoSalvo,
  lerEstadosSalvos,
  julgarTeste,
  lerFaixa,
  lerFichaNoCaso,
  lerMapa,
  marcarHabilidadeUsadaNaCena,
  personagensDoGrupo,
  registrarEventos,
  ultimoSeqRegistrado,
  type EstadoSalvo,
} from './dados.ts';
import { Mesa } from './Mesa.ts';
import { criarAgendador, type Agendador } from './persistencia.ts';

export interface OpcoesDasMesas {
  /** Atraso do salvamento (os testes encurtam). */
  atrasoMs?: number;
  /** O sorteio dos dados (criptográfico no app; semente fixa nos testes). */
  sorteio?: Rng;
  /** Um salvamento falhou: vai para o log e para o Sentry. */
  aoFalhar?: (erro: unknown, campanhaId: string) => void;
}

export class Mesas {
  readonly #db: Banco;
  readonly #mesas = new Map<string, Mesa>();
  readonly #agendador: Agendador;
  readonly #sorteio: Rng | undefined;

  constructor(db: Banco, opcoes: OpcoesDasMesas = {}) {
    this.#db = db;
    this.#sorteio = opcoes.sorteio;
    this.#agendador = criarAgendador((campanhaId) => {
      this.#salvar(campanhaId);
    }, opcoes);
  }

  /** Ao subir: carrega o último estado de cada caso em curso. Devolve quantas mesas carregou. */
  carregarSalvas(): number {
    const salvas = lerEstadosSalvos(this.#db);
    for (const salva of salvas) {
      this.#mesas.set(salva.campanhaId, this.#criar(salva.campanhaId, salva));
    }
    return salvas.length;
  }

  /** A mesa da campanha, carregada do banco (ou vazia) na primeira vez. */
  obter(campanhaId: string): Mesa {
    let mesa = this.#mesas.get(campanhaId);
    if (!mesa) {
      mesa = this.#criar(campanhaId, lerEstadoSalvo(this.#db, campanhaId));
      this.#mesas.set(campanhaId, mesa);
    }
    return mesa;
  }

  /** A mesa, só se já estiver em memória. */
  existente(campanhaId: string): Mesa | undefined {
    return this.#mesas.get(campanhaId);
  }

  /** O caso foi excluído: a mesa sai da memória, sem salvar o que estava pendente. */
  descartar(campanhaId: string) {
    this.#agendador.cancelar(campanhaId);
    this.#mesas.delete(campanhaId);
  }

  /** Os casos cuja mesa em memória usa o arquivo (mapa, token ou prop), salvo ou não. */
  casosQueUsam(nome: string): string[] {
    const casos: string[] = [];
    for (const mesa of this.#mesas.values()) {
      // Com o grupo dividido, todas as cenas abertas contam (#233).
      const usa = cenasAbertas(mesa.estado).some(
        ({ mapa, tokens, props }) =>
          mapa.imagem === nome ||
          tokens.some((t) => t.imagem === nome) ||
          props.some((p) => p.imagem === nome),
      );
      if (usa) casos.push(mesa.campanhaId);
    }
    return casos;
  }

  /** Os casos cuja mesa em memória usa o arquivo numa pista (no mapa ou no inventário). */
  casosComPistaQueUsa(nome: string): string[] {
    const casos: string[] = [];
    for (const mesa of this.#mesas.values()) {
      const pistas = [
        ...cenasAbertas(mesa.estado).flatMap((c) => c.pistas),
        ...(mesa.estado.pistasDoCaso ?? []),
      ];
      const { comAlguem } = mesa.estado;
      if (pistas.some((p) => p.imagem === nome) || comAlguem.some((c) => c.imagem === nome)) {
        casos.push(mesa.campanhaId);
      }
    }
    return casos;
  }

  usaArquivo(nome: string): boolean {
    return this.casosQueUsam(nome).length > 0 || this.casosComPistaQueUsa(nome).length > 0;
  }

  /** Salva agora o que estiver pendente. Chame ao fechar o servidor. */
  salvarTudo() {
    this.#agendador.descarregar();
  }

  get pendentes(): number {
    return this.#agendador.pendentes;
  }

  #criar(campanhaId: string, salvo: EstadoSalvo | null): Mesa {
    const db = this.#db;
    // O registro é gravado na hora; o estado, até 1 s depois. Depois de uma queda, a sequência
    // continua do maior dos dois.
    const seq = Math.max(salvo?.seq ?? 0, ultimoSeqRegistrado(db, campanhaId));
    return new Mesa(
      campanhaId,
      {
        membros: () => membrosDe(db, campanhaId),
        personagem: (personagemId) => donoDoPersonagemNoCaso(db, campanhaId, personagemId),
        grupo: () => personagensDoGrupo(db, campanhaId),
        mapa: (mapaId) => lerMapa(db, campanhaId, mapaId),
        fichaNoCaso: (personagemId) => lerFichaNoCaso(db, campanhaId, personagemId),
        gravarTeste: (entrada) => gravarTesteDaMesa(db, campanhaId, entrada),
        faixa: (faixaId) => lerFaixa(db, campanhaId, faixaId),
        julgarTeste: (testeId, dt) => julgarTeste(db, campanhaId, testeId, dt),
        ajustarRecurso: (personagemId, campo, delta) => {
          ajustarRecursoDaFicha(db, personagemId, campo, delta);
        },
        marcarUsadaNaCena: (personagemId, habilidadeId) => {
          marcarHabilidadeUsadaNaCena(db, personagemId, habilidadeId);
        },
        mudarFicha: (personagemId, mudar) => {
          mudarFichaDoPersonagem(db, personagemId, mudar);
        },
        transferirItem: (origemId, destinoId, itemId) =>
          transferirItemEntrePersonagens(db, origemId, destinoId, itemId),
        largarItem: (personagemId, itemId) => largarItemDaFicha(db, personagemId, itemId),
        pegarItem: (personagemId, item) => pegarItemParaFicha(db, personagemId, item),
        gravarPassagemEm: (mapaId, passagem) => gravarPassagemEm(db, campanhaId, mapaId, passagem),
        ...(this.#sorteio && { sorteio: this.#sorteio }),
        guardarMapa: (estado) => {
          gravarMapa(db, estado);
        },
        aoMudar: () => {
          this.#agendador.agendar(campanhaId);
        },
        registrar: (eventos) => {
          registrarEventos(db, campanhaId, eventos);
        },
      },
      salvo ? { estado: salvo.estado, seq } : { seq },
    );
  }

  #salvar(campanhaId: string) {
    const mesa = this.#mesas.get(campanhaId);
    if (mesa) gravarEstado(this.#db, campanhaId, mesa.estado, mesa.seq);
  }
}
