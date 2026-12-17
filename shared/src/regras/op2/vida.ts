// PV e PD no combate · Livro de Regras da Mesa v1.2 (Cap. 4, "Ferimentos, traumas e insanidade"):
// dano e cura, cair a 0 PV (o NPC morre; o personagem fica Inconsciente e acorda com 1 PV de cura) e ficar
// Perturbado com os PD abaixo da metade (na 1ª vez na cena, rola o Esgotamento mental no d12).
//
// 0 PV dos personagens: cai Inconsciente e morrendo. No turno dele, em vez de agir, faz Vigor DT 7:
// 3 sucessos, estabiliza sozinho (Inconsciente até o fim da cena); 3 falhas, morre. Cada dano
// sofrido enquanto morre conta 1 falha; um golpe corpo a corpo ou um tiro à queima-roupa dado de
// propósito mata na hora (execução). Um aliado estabiliza com Medicina DT 10, ou cura e ele acorda.
// Ao estabilizar ou acordar, as marcas se apagam.
import { rolarFaces, type Rng } from '../dados.ts';
import { TABELA_ESGOTAMENTO_MENTAL_OP2 } from './condicoes.ts';

/** O que o combate precisa saber da vida de um participante. */
export interface VidaNoCombate {
  tipo: 'jogador' | 'npc';
  pv: number;
  pvMax: number;
  pd: number;
  pdMax: number;
  incapacitado: boolean;
  condicoes: string[];
  /** Já rolou o Esgotamento mental nesta cena (o combate é a cena). */
  esgotamentoNaCena?: boolean;
  /** Personagem a 0 PV lutando pela vida: as marcas do Vigor DT 7. */
  morrendo?: MarcasDeMorte;
  /** Morreu: 3 falhas ou uma execução. Nada mais muda a vida dele. */
  morto?: boolean;
}

/** Os sucessos e as falhas anotados enquanto o personagem morre. */
export interface MarcasDeMorte {
  sucessos: number;
  falhas: number;
}

/** A DT do teste de Vigor de quem está morrendo. */
export const DT_TESTE_DE_MORTE = 7;
/** Quantas marcas iguais decidem: 3 sucessos estabilizam, 3 falhas matam. */
export const MARCAS_PARA_DECIDIR = 3;

/** O que mudou sozinho por causa do ajuste, para o registro da mesa. */
export type EfeitoDaVida =
  | 'caiu'
  | 'acordou'
  | 'perturbado'
  | 'recomposto'
  /** Dano em quem já estava morrendo: 1 falha anotada. */
  | 'falhaDeMorte'
  /** Vigor DT 7 passou: 1 sucesso anotado. */
  | 'sucessoDeMorte'
  /** 3 sucessos, ou Medicina DT 10 de um aliado. */
  | 'estabilizou'
  /** 3 falhas, ou um golpe de propósito em quem morria. */
  | 'morreu'
  /** Uma cura tirou o Sangrando (#237). */
  | 'estancou'
  /** Chegou a 0 PV por dano não letal: Inconsciente, sem morrer (Cap. 4, "Dano não letal"). */
  | 'desmaiou';

export interface AjusteDaVida<T extends VidaNoCombate> {
  vida: T;
  /** Quanto mudou de fato, depois de limitar entre 0 e o máximo. */
  aplicado: number;
  efeitos: EfeitoDaVida[];
  /** Ficou Perturbado pela 1ª vez na cena: role o Esgotamento mental. */
  pedeEsgotamento: boolean;
}

/** Perturbado: PD abaixo da metade do máximo (Cap. 4, p. 31). */
export const estaPerturbado = (pd: number, pdMax: number): boolean => pd < pdMax / 2;

/** Sobrecarga (Esgotamento mental 10, Cap. 4): habilidades e rituais custam +1 PD. */
export const ESGOTAMENTO_DA_SOBRECARGA = 10;

/** O que a ficha guarda do Esgotamento mental: o d12 rolado e os PD. */
interface EsgotamentoDaFicha {
  esgotamento: number | null;
  pd: number;
  pdMax: number;
}

/**
 * O Esgotamento mental que vale agora: o d12 guardado, enquanto o PD estiver abaixo da metade
 * ("O efeito vale até os PD voltarem acima da metade", Cap. 4); nulo sem ele.
 */
export function esgotamentoAtivo(ficha: EsgotamentoDaFicha) {
  if (ficha.esgotamento === null || !estaPerturbado(ficha.pd, ficha.pdMax)) return null;
  return TABELA_ESGOTAMENTO_MENTAL_OP2.find((e) => e.d12 === ficha.esgotamento) ?? null;
}

/** Com Sobrecarga, o que custa PD custa +1. */
export function comSobrecarga(ficha: EsgotamentoDaFicha, pd: number): number {
  return pd > 0 && esgotamentoAtivo(ficha)?.d12 === ESGOTAMENTO_DA_SOBRECARGA ? pd + 1 : pd;
}

const com = (lista: string[], id: string) => (lista.includes(id) ? lista : [...lista, id]);
const sem = (lista: string[], id: string) => lista.filter((c) => c !== id);

/** Tira as marcas, em vez de deixá-las `undefined` (o estado vai como JSON). */
function semMarcas<T extends VidaNoCombate>(vida: T): T {
  const copia = { ...vida };
  delete copia.morrendo;
  return copia;
}

/** Morre: fica incapacitado para sempre e as marcas saem. */
function morrer<T extends VidaNoCombate>(vida: T): T {
  return { ...semMarcas(vida), morto: true, incapacitado: true };
}

/** Anota uma marca em quem está morrendo e decide, se chegar a 3. */
export function anotarMarcaDeMorte<T extends VidaNoCombate>(
  alvo: T,
  sucesso: boolean,
): { vida: T; efeitos: EfeitoDaVida[] } {
  const atual = alvo.morrendo ?? { sucessos: 0, falhas: 0 };
  const marcas = sucesso
    ? { ...atual, sucessos: atual.sucessos + 1 }
    : { ...atual, falhas: atual.falhas + 1 };
  const efeito: EfeitoDaVida = sucesso ? 'sucessoDeMorte' : 'falhaDeMorte';
  if (marcas.falhas >= MARCAS_PARA_DECIDIR)
    return { vida: morrer(alvo), efeitos: [efeito, 'morreu'] };
  if (marcas.sucessos >= MARCAS_PARA_DECIDIR) {
    return { vida: semMarcas(alvo), efeitos: [efeito, 'estabilizou'] };
  }
  return { vida: { ...alvo, morrendo: marcas }, efeitos: [efeito] };
}

/** Medicina DT 10 de um aliado: para de morrer na hora, Inconsciente até o fim da cena. */
export function estabilizar<T extends VidaNoCombate>(
  alvo: T,
): { vida: T; efeitos: EfeitoDaVida[] } {
  if (!alvo.morrendo) return { vida: alvo, efeitos: [] };
  return { vida: semMarcas(alvo), efeitos: ['estabilizou'] };
}

/** Um personagem de jogador a 0 PV que ainda não morreu (morrendo ou estabilizado). */
const caidoVivo = (alvo: VidaNoCombate) => alvo.tipo === 'jogador' && alvo.pv === 0 && !alvo.morto;

export interface OpcoesDoAjuste {
  /** Golpe corpo a corpo ou tiro à queima-roupa dado de propósito: em quem morre, mata na hora. */
  execucao?: boolean;
  /** A automação do combate está ligada: qualquer cura de PV tira o Sangrando (#237). */
  estancaSangramento?: boolean;
  /**
   * Dano não letal (Cap. 4): nunca deixa os PV abaixo de 0; quem chega a 0 fica Inconsciente, sem
   * testes de Vigor (personagem) e sem morrer (NPC). Em quem já está a 0 PV, não faz nada.
   */
  naoLetal?: boolean;
}

/** Soma `delta` ao PV ou PD (entre 0 e o máximo) e aplica as condições automáticas. */
export function ajustarVida<T extends VidaNoCombate>(
  alvo: T,
  campo: 'pv' | 'pd',
  delta: number,
  opcoes: OpcoesDoAjuste = {},
): AjusteDaVida<T> {
  // Quem morreu não muda mais.
  if (alvo.morto) return { vida: alvo, aplicado: 0, efeitos: [], pedeEsgotamento: false };
  const dano = campo === 'pv' && delta < 0;
  // Dano não letal em quem já está a 0 PV: nada (ele nunca leva os PV abaixo de 0).
  if (dano && opcoes.naoLetal && alvo.pv === 0) {
    return { vida: alvo, aplicado: 0, efeitos: [], pedeEsgotamento: false };
  }
  // NPC desmaiado por dano não letal: o dano letal mata na hora (Cap. 4, "0 PV de NPCs").
  if (dano && alvo.tipo === 'npc' && alvo.pv === 0) {
    return { vida: morrer(alvo), aplicado: 0, efeitos: ['morreu'], pedeEsgotamento: false };
  }
  // Dano em quem já está a 0 PV: 1 falha (estabilizado volta a morrer), ou a execução.
  if (dano && caidoVivo(alvo)) {
    if (opcoes.execucao) {
      return { vida: morrer(alvo), aplicado: 0, efeitos: ['morreu'], pedeEsgotamento: false };
    }
    const r = anotarMarcaDeMorte(alvo, false);
    return { vida: r.vida, aplicado: 0, efeitos: r.efeitos, pedeEsgotamento: false };
  }
  const maximo = campo === 'pv' ? alvo.pvMax : alvo.pdMax;
  const antes = alvo[campo];
  const depois = Math.min(maximo, Math.max(0, antes + delta));
  const vida: T = { ...alvo, [campo]: depois };
  const efeitos: EfeitoDaVida[] = [];
  let pedeEsgotamento = false;

  if (campo === 'pv') {
    if (antes > 0 && depois === 0 && opcoes.naoLetal) {
      // Só derrubar: Inconsciente até o fim da cena, sem morrer (o NPC não acorda com cura).
      vida.incapacitado = true;
      vida.condicoes = com(vida.condicoes, 'inconsciente');
      efeitos.push('desmaiou');
    } else if (antes > 0 && depois === 0 && alvo.tipo === 'npc') {
      // NPC e ameaça não ficam morrendo: com dano letal, morrem na hora (Cap. 4, "0 PV de NPCs").
      vida.incapacitado = true;
      vida.morto = true;
      efeitos.push('morreu');
    } else if (antes > 0 && depois === 0) {
      // Personagem cai Inconsciente e morrendo.
      vida.incapacitado = true;
      vida.condicoes = com(vida.condicoes, 'inconsciente');
      vida.morrendo = { sucessos: 0, falhas: 0 };
      efeitos.push('caiu');
    } else if (antes === 0 && depois > 0 && alvo.tipo === 'jogador') {
      vida.incapacitado = false;
      vida.condicoes = sem(vida.condicoes, 'inconsciente');
      delete vida.morrendo;
      efeitos.push('acordou');
    }
  } else {
    const estava = vida.condicoes.includes('perturbado');
    const fica = estaPerturbado(depois, alvo.pdMax);
    if (fica && !estava) {
      vida.condicoes = com(vida.condicoes, 'perturbado');
      efeitos.push('perturbado');
      pedeEsgotamento = !alvo.esgotamentoNaCena;
      vida.esgotamentoNaCena = true;
    } else if (!fica && estava) {
      vida.condicoes = sem(vida.condicoes, 'perturbado');
      efeitos.push('recomposto');
    }
  }

  if (
    campo === 'pv' &&
    delta > 0 &&
    opcoes.estancaSangramento &&
    vida.condicoes.includes('sangrando')
  ) {
    vida.condicoes = sem(vida.condicoes, 'sangrando');
    efeitos.push('estancou');
  }

  return { vida, aplicado: depois - antes, efeitos, pedeEsgotamento };
}

/** Como o jogador vê a saúde de quem não é dele: sem os números. */
export type EstadoDeSaude = 'ileso' | 'ferido' | 'machucado' | 'critico' | 'caido';

export const NOMES_DO_ESTADO_DE_SAUDE: Record<EstadoDeSaude, string> = {
  ileso: 'Ileso',
  ferido: 'Ferido',
  machucado: 'Machucado',
  critico: 'Crítico',
  caido: 'Caído',
};

export function estadoDeSaude(pv: number, pvMax: number): EstadoDeSaude {
  if (pv <= 0) return 'caido';
  if (pvMax <= 0 || pv >= pvMax) return 'ileso';
  if (pv > pvMax / 2) return 'ferido';
  if (pv > pvMax / 4) return 'machucado';
  return 'critico';
}

/** Rola o d12 da tabela de Esgotamento mental. */
export function rolarEsgotamentoMental(rng: Rng) {
  const d12 = rolarFaces(12, rng);
  const [primeira, ...resto] = TABELA_ESGOTAMENTO_MENTAL_OP2;
  return resto.find((linha) => linha.d12 === d12) ?? primeira;
}
