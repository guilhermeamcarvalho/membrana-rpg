// PV e PD no combate · Livro de Regras da Mesa v1.2 (Cap. 4, pp. 29–31): dano e cura, cair a 0 PV
// (Inconsciente; personagens acordam com 1 PV de cura, NPCs não) e ficar Perturbado com os PD abaixo
// da metade (na 1ª vez na cena, rola o Esgotamento mental no d12).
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
}

/** O que mudou sozinho por causa do ajuste, para o registro da mesa. */
export type EfeitoDaVida = 'caiu' | 'acordou' | 'perturbado' | 'recomposto';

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

const com = (lista: string[], id: string) => (lista.includes(id) ? lista : [...lista, id]);
const sem = (lista: string[], id: string) => lista.filter((c) => c !== id);

/** Soma `delta` ao PV ou PD (entre 0 e o máximo) e aplica as condições automáticas. */
export function ajustarVida<T extends VidaNoCombate>(
  alvo: T,
  campo: 'pv' | 'pd',
  delta: number,
): AjusteDaVida<T> {
  const maximo = campo === 'pv' ? alvo.pvMax : alvo.pdMax;
  const antes = alvo[campo];
  const depois = Math.min(maximo, Math.max(0, antes + delta));
  const vida: T = { ...alvo, [campo]: depois };
  const efeitos: EfeitoDaVida[] = [];
  let pedeEsgotamento = false;

  if (campo === 'pv') {
    if (antes > 0 && depois === 0) {
      vida.incapacitado = true;
      vida.condicoes = com(vida.condicoes, 'inconsciente');
      efeitos.push('caiu');
    } else if (antes === 0 && depois > 0 && alvo.tipo === 'jogador') {
      vida.incapacitado = false;
      vida.condicoes = sem(vida.condicoes, 'inconsciente');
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
