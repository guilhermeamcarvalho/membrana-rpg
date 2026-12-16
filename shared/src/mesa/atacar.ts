// Dá para atacar agora? A mesma conferência que o servidor faz ao declarar o ataque
// (combat.attackDeclare, com a ação importante de turno.ts e a carga de itens.ts), feita antes, no
// cliente: quem tenta atacar fica sabendo o porquê na hora, sem abrir a janela do ataque. As
// mensagens são as do servidor, que continua conferindo tudo de verdade.
import { alcanceDoAtaque, type ArmaOp2 } from '../regras/op2/ataque.ts';
import { travasDoTurno } from '../regras/op2/condicoes-no-combate.ts';
import { TURNO_NOVO, type EstadoDoCombate, type ParticipanteDoCombate } from '../schemas/mesa.ts';

export interface TentativaDeAtaque {
  combate: EstadoDoCombate;
  atacante: ParticipanteDoCombate;
  /** O mestre ataca pela ameaça: não gasta a ação importante nem espera a vez de ninguém. */
  mestre: boolean;
  /** O alvo, quando já foi escolhido. */
  alvo?: ParticipanteDoCombate | null;
  /** A arma, quando já foi escolhida. */
  arma?: ArmaOp2 | null;
  /** Distância de quem ataca ao alvo, em quadrados; nula sem mapa ou sem os tokens. */
  distancia?: number | null;
  /** O item de onde a arma tira carga (Rajada, dardos), quando ela gasta carga. */
  carga?: { nome: string; atual: number } | null;
}

/** A ação importante do turno já foi, ou as condições a tiram (Cap. 4); `null` quando ainda dá. */
function motivoSemAcaoImportante(
  combate: EstadoDoCombate,
  p: ParticipanteDoCombate,
): string | null {
  const turno = combate.turno ?? TURNO_NOVO;
  if (turno.acaoImportante) {
    return 'Você já usou a ação importante deste turno. Mova-se ou encerre o turno.';
  }
  const travas = travasDoTurno(p.condicoes);
  if (travas.semAcao) return `${p.nome} está Inconsciente: não age.`;
  if (travas.lento && turno.inicio !== null) {
    return 'Lento: quem andou neste turno não usa a ação importante.';
  }
  return null;
}

/**
 * Dá para conjurar agora? Conjurar é a ação importante (Cap. 4, "Ações"; Cap. 6): a mesma
 * conferência do ataque (`ritual.cast` com `gastarAcaoImportante`), feita antes, no cliente.
 */
export function motivoParaNaoConjurar(
  combate: EstadoDoCombate,
  conjurador: ParticipanteDoCombate,
): string | null {
  if (conjurador.incapacitado) return `${conjurador.nome} está incapacitado.`;
  if (combate.participantes[combate.turnoIndex]?.id !== conjurador.id) {
    return 'Só dá para conjurar na sua vez.';
  }
  return motivoSemAcaoImportante(combate, conjurador);
}

/** Por que não dá para atacar agora, ou `null` quando dá. */
export function motivoParaNaoAtacar(t: TentativaDeAtaque): string | null {
  const { combate, atacante, mestre, alvo, arma, distancia, carga } = t;
  if ((combate.modoAutomacao ?? 'assistido') === 'manual') {
    return 'O combate está no modo manual: role e aplique o dano à mão.';
  }
  if (combate.ataque) return 'Há um ataque esperando resolução: termine-o antes.';
  if (atacante.incapacitado) return `${atacante.nome} está incapacitado.`;

  if (!mestre) {
    if (combate.participantes[combate.turnoIndex]?.id !== atacante.id) {
      return 'Só dá para atacar na sua vez.';
    }
    // Na vez do personagem, atacar é a ação importante (Cap. 4); as condições podem tirá-la.
    if (atacante.personagemId) {
      const semAcao = motivoSemAcaoImportante(combate, atacante);
      if (semAcao) return semAcao;
    }
  }

  if (alvo) {
    if (alvo.id === atacante.id) return 'Escolha outro alvo.';
    if (alvo.morto) return `${alvo.nome} já morreu.`;
  }
  if (arma && alvo && distancia !== undefined && distancia !== null) {
    if (!alcanceDoAtaque(arma, distancia).dentro) {
      const quadrados = (Math.round(distancia * 10) / 10).toLocaleString('pt-BR');
      return `${alvo.nome} está fora do alcance de ${arma.nome} (${quadrados} quadrados).`;
    }
  }
  if (carga && carga.atual <= 0) return `${carga.nome} está sem carga: recarregue antes.`;
  return null;
}
