// Criação de personagem de Ordem Paranormal II · Livro de Regras da Mesa v1.2 (Cap. 1, pp. 7–12):
// perfis, 17 ocupações, passos de atributo e de perícia e os avisos de "fora da regra" (RF-09).
// Usado pela criação guiada e pela ficha em branco, que assim geram a mesma ficha. Fora da regra é
// permitido: os avisos nunca bloqueiam o salvar.
import { VERSAO_DA_FICHA_OP2, type FichaOp2, type PerfilOp2 } from '../../schemas/ficha-op2.ts';
import { DADOS } from '../../sistemas.ts';
import type { Dado } from '../dados.ts';
import { maximosDeRecursos } from './ficha.ts';
import { idDoTexto } from './modificadores.ts';
import {
  ATRIBUTOS_OP2,
  IDS_DAS_PERICIAS_OP2,
  PERICIAS_OP2,
  nomeDaPericia,
  type PericiaOp2,
} from './pericias.ts';

export interface PerfilInfo {
  id: PerfilOp2;
  nome: string;
  habilidade: string;
  regra: string;
}

/** Os três perfis de Ordem 2 · Livro de Regras da Mesa v1.2 (Cap. 1, pp. 7–8). */
export const PERFIS_INFO_OP2: readonly PerfilInfo[] = [
  {
    id: 'executor',
    nome: 'Executor',
    habilidade: 'Ímpeto',
    regra:
      'Barra com 3 espaços; enche 1 ao falhar em um teste de Físico. Gaste 1 para +d4 em um teste, ou 3 para subir um atributo 1 passo até o fim da cena.',
  },
  {
    id: 'analista',
    nome: 'Analista',
    habilidade: 'Plano',
    regra:
      'Barra com 3 espaços; enche 1 ao falhar em um teste de Mente. Gaste 1 para +d4 em um teste, ou 3 para o mestre revelar a próxima informação de um ponto já investigado, sem teste nem ação.',
  },
  {
    id: 'vigilante',
    nome: 'Vigilante',
    habilidade: 'Reflexo',
    regra:
      'Barra com 3 espaços; enche 1 quando é atacado ou surpreendido. Gaste 1 para +d4 em um teste de esquiva, ou 3 para uma ação importante fora do seu turno.',
  },
];

const PERFIS_POR_ID = Object.fromEntries(PERFIS_INFO_OP2.map((p) => [p.id, p])) as Record<
  PerfilOp2,
  PerfilInfo
>;

export function infoDoPerfil(perfil: PerfilOp2): PerfilInfo {
  return PERFIS_POR_ID[perfil];
}

export interface Ocupacao {
  /** O nome sem acento, em minúsculas: casa com o texto da ficha por `idDoTexto`. */
  id: string;
  nome: string;
  exemplos: string;
  habilidade: string;
  regra: string;
  /** Versão melhorada (opção Especializar, a partir do nível 3 — Cap. 5, pp. 36–37). */
  especializacao: { nome: string; regra: string };
  /** Perícias sugeridas na criação (não dão passos grátis; são um norte para o passo 5). */
  pericias: readonly [PericiaOp2, PericiaOp2];
  /** Texto exato das perícias sugeridas no livro (quando inclui campo de Aptidão ou escolha). */
  periciasTexto?: string;
}

/** As 17 ocupações de Ordem 2 · Livro de Regras da Mesa v1.2 (Cap. 1, pp. 8–9; Cap. 5, pp. 36–37). */
export const OCUPACOES_OP2: readonly Ocupacao[] = [
  {
    id: 'academico',
    nome: 'Acadêmico',
    exemplos: 'cientista, professor, pesquisador, estudante',
    habilidade: 'Foco mental',
    regra: 'Em um teste de Mente, gaste 2 PD para somar +d4.',
    especializacao: { nome: 'Método', regra: 'O Foco mental custa 1 PD em vez de 2.' },
    pericias: ['pesquisa', 'aptidao'],
    periciasTexto: 'Pesquisa e Aptidão (Exatas ou Humanas)',
  },
  {
    id: 'agente de saude',
    nome: 'Agente de saúde',
    exemplos: 'médico, enfermeiro, socorrista, veterinário',
    habilidade: 'Primeiros socorros',
    regra:
      'Gaste a ação e faça Medicina (DT 7) em um aliado ao seu lado: ele recupera PV igual à sua RB. Uma vez por cena em cada aliado.',
    especializacao: {
      nome: 'Cirurgião',
      regra: 'O aliado recupera PV igual à sua RA, não à RB.',
    },
    pericias: ['medicina', 'intuicao'],
  },
  {
    id: 'artista',
    nome: 'Artista',
    exemplos: 'músico, ator, escritor, golpista',
    habilidade: 'Língua de prata',
    regra: '+d4 em testes de Enganação.',
    especializacao: {
      nome: 'Plateia na mão',
      regra: 'O +d4 também vale em Persuasão e Aptidão (Artes).',
    },
    pericias: ['aptidao', 'enganacao'],
    periciasTexto: 'Aptidão (Artes) e Enganação',
  },
  {
    id: 'atleta',
    nome: 'Atleta',
    exemplos: 'jogador, lutador, nadador, corredor',
    habilidade: 'Fôlego',
    regra: '+d4 em testes de Acrobacia e Atletismo que não sejam ataques nem esquivas.',
    especializacao: { nome: 'Alto rendimento', regra: 'O +d4 também vale na esquiva.' },
    pericias: ['atletismo', 'acrobacia'],
  },
  {
    id: 'criminoso',
    nome: 'Criminoso',
    exemplos: 'ladrão, contrabandista, receptador',
    habilidade: 'Mão leve',
    regra:
      '+d4 em testes de Crime. Você começa com um item pequeno escondido que nunca é achado em revistas.',
    especializacao: {
      nome: 'Profissional',
      regra:
        'O +d4 também vale em Furtividade, e no destrancar você tem 1 tentativa a mais por rodada.',
    },
    pericias: ['crime', 'furtividade'],
  },
  {
    id: 'explorador',
    nome: 'Explorador',
    exemplos: 'batedor, guia, caçador',
    habilidade: 'Golpe furtivo',
    regra:
      'Ao atacar um alvo que não te viu ou que está lutando com outra pessoa, some +d6 ao dano.',
    especializacao: {
      nome: 'Golpe certeiro',
      regra: 'O bônus vira +d8 e também vale contra alvos Caídos ou Agarrados.',
    },
    pericias: ['furtividade', 'sobrevivencia'],
  },
  {
    id: 'gente do campo',
    nome: 'Gente do campo',
    exemplos: 'agricultor, pescador, sertanejo',
    habilidade: 'Trilhas e rumos',
    regra:
      'Terreno difícil natural não te atrasa, e você recebe +d4 em Sobrevivência para rastrear e se orientar.',
    especializacao: {
      nome: 'Conhece a terra',
      regra:
        'O +d4 vale em toda Sobrevivência, e quem te segue também ignora terreno difícil natural.',
    },
    pericias: ['sobrevivencia', 'atletismo'],
  },
  {
    id: 'hacker',
    nome: 'Hacker',
    exemplos: 'analista de sistemas, programador, técnico de TI',
    habilidade: 'Motor de busca',
    regra:
      'Uma vez por cena, com um aparelho conectado, use Tecnologia no lugar de Pesquisa ou de uma Aptidão ao investigar um ponto de interesse.',
    especializacao: {
      nome: 'Acesso remoto',
      regra:
        'Duas vezes por cena, e o hack técnico funciona sem tocar no aparelho, se ele estiver na mesma rede.',
    },
    pericias: ['tecnologia', 'pesquisa'],
  },
  {
    id: 'herdeiro',
    nome: 'Herdeiro',
    exemplos: 'empresário, filho de família rica, colecionador',
    habilidade: 'Patrocínio',
    regra:
      'Comece com 2 itens comuns a mais. Uma vez por sessão, resolva sem teste um problema que dinheiro resolve: transporte, hospedagem, um suborno pequeno, um item comum.',
    especializacao: {
      nome: 'Portas abertas',
      regra:
        'Duas vezes por sessão, e +d4 em Persuasão com quem se impressiona com dinheiro ou status.',
    },
    pericias: ['persuasao', 'aptidao'],
    periciasTexto: 'Persuasão e Aptidão (Burocracia)',
  },
  {
    id: 'investigador',
    nome: 'Investigador',
    exemplos: 'detetive, jornalista, perito',
    habilidade: 'Faro',
    regra: 'Uma vez por cena, examinar um ponto de interesse não custa PD.',
    especializacao: { nome: 'Fonte segura', regra: 'Funciona duas vezes por cena.' },
    pericias: ['percepcao', 'pesquisa'],
  },
  {
    id: 'lider',
    nome: 'Líder',
    exemplos: 'oficial, treinador, chefe de equipe',
    habilidade: 'Comando',
    regra:
      'Gaste a ação para ajudar (Cap. 4) com Aptidão (Tática) um aliado que possa te ouvir, a qualquer distância.',
    especializacao: {
      nome: 'Leitura de batalha',
      regra:
        'Mantém o Comando e acrescenta: uma vez por cena, faça Mente + Aptidão (Tática) DT 7: se passar, faça 1 pergunta ao mestre sobre um inimigo, +1 a cada 3 pontos acima da DT. Se falhar, perde 1 PD.',
    },
    pericias: ['aptidao', 'persuasao'],
    periciasTexto: 'Aptidão (Tática) e Persuasão',
  },
  {
    id: 'ocultista',
    nome: 'Ocultista',
    exemplos: 'estudioso do oculto, médium, sobrevivente de um ritual',
    habilidade: 'Iniciado',
    regra:
      'Comece com NEX 1 e 2 PD a menos, e escolha um: um ritual de 1º círculo, um poder paranormal I ou um item amaldiçoado (Cap. 6).',
    especializacao: {
      nome: 'Estudo dirigido',
      regra:
        'Escolha mais uma opção do Iniciado: outro ritual de 1º círculo, um poder paranormal I ou um item amaldiçoado.',
    },
    pericias: ['ocultismo', 'disciplina'],
  },
  {
    id: 'policial',
    nome: 'Policial',
    exemplos: 'policial, guarda, agente de segurança',
    habilidade: 'Patrulha',
    regra:
      '+d4 em Percepção para notar uma emboscada, e tiros contra você precisam de DT 8 em vez de 7.',
    especializacao: { nome: 'Treinamento tático', regra: 'Também +d4 na esquiva.' },
    pericias: ['percepcao', 'pontaria'],
  },
  {
    id: 'religioso',
    nome: 'Religioso',
    exemplos: 'padre, pastor, exorcista, líder espiritual',
    habilidade: 'Palavra de conforto',
    regra: 'Gaste a ação: um aliado que possa te ouvir recupera d4 PD. Uma vez por cena.',
    especializacao: {
      nome: 'Fé que sustenta',
      regra: 'O aliado recupera d6 PD, e você pode usar em si mesmo.',
    },
    pericias: ['disciplina', 'aptidao'],
    periciasTexto: 'Disciplina e Aptidão (Humanas)',
  },
  {
    id: 'soldado',
    nome: 'Soldado',
    exemplos: 'militar, mercenário, ex-combatente',
    habilidade: 'Em posição',
    regra:
      'Na primeira rodada de um combate, mover-se e sacar uma arma não gastam ação, e seu primeiro ataque recebe +d4.',
    especializacao: {
      nome: 'Veterano',
      regra:
        'O +d4 vale para todos os seus ataques da primeira rodada, e você nunca fica Abalado no início de um combate.',
    },
    pericias: ['luta', 'aptidao'],
    periciasTexto: 'Luta ou Pontaria e Aptidão (Tática)',
  },
  {
    id: 'tecnico',
    nome: 'Técnico',
    exemplos: 'mecânico, eletricista, engenheiro, inventor',
    habilidade: 'Gambiarra',
    regra: '+d4 em testes de Máquinas e Tecnologia. No hack técnico, você tem 5 segundos a mais.',
    especializacao: {
      nome: 'Tudo tem um jeito',
      regra:
        'O +d4 também vale para destrancar com ferramentas, e no destrancar você tem 1 tentativa a mais por rodada.',
    },
    pericias: ['maquinas', 'tecnologia'],
  },
  {
    id: 'trabalhador bracal',
    nome: 'Trabalhador braçal',
    exemplos: 'operário, estivador, pedreiro',
    habilidade: 'Força bruta',
    regra: 'Em testes para sustentar ou arrombar, +d4 no teste e você não gasta o PV de esforço.',
    especializacao: {
      nome: 'Braço de ferro',
      regra:
        'Também vale para agarrar, empurrar e se soltar, e o primeiro teste para continuar sustentando não perde passo.',
    },
    pericias: ['atletismo', 'vigor'],
  },
];

/** Sinônimos de profissões antigas ou exemplos do livro que correspondem a uma ocupação oficial. */
const ALIAS_DE_OCUPACAO: Readonly<Record<string, string>> = {
  mecanico: 'tecnico',
  cientista: 'academico',
};

/** A ocupação conhecida pelo texto da ficha ("Agente de saúde", "agente de saude"), ou nenhuma. */
export function ocupacaoConhecida(texto: string): Ocupacao | null {
  const bruto = idDoTexto(texto);
  const id = ALIAS_DE_OCUPACAO[bruto] ?? bruto;
  return OCUPACOES_OP2.find((o) => o.id === id) ?? null;
}

/** "Sugeridas: Percepção e Pesquisa". */
export function textoDoBonus(ocupacao: Ocupacao): string {
  if (ocupacao.periciasTexto) return `Sugeridas: ${ocupacao.periciasTexto}`;
  const [a, b] = ocupacao.pericias.map(nomeDaPericia);
  return `Sugeridas: ${String(a)} e ${String(b)}`;
}

/* ---------- Passos ---------- */

export const ATRIBUTO_INICIAL: Dado = 'd4';
/** 5 passos para distribuir entre os 3 atributos a partir de d4. */
export const PASSOS_DE_ATRIBUTO = 5;
/** Na criação, nenhum atributo passa de d10 (d12 só por evolução). */
export const LIMITE_DE_ATRIBUTO: Dado = 'd10';

export const PERICIA_INICIAL: Dado = 'd4';
/** 7 passos no nível 1 (8 no nível 2) a partir de d4. */
export const PASSOS_DE_PERICIA = 7;
export const PASSOS_DE_PERICIA_NIVEL_2 = 8;
/** Na criação, nenhuma perícia passa de d8. */
export const LIMITE_DE_PERICIA: Dado = 'd8';

/**
 * A troca da criação (Cap. 1, "Distribuição"): "uma vez, você pode trocar 1 passo de atributo por 1
 * de perícia, ou o contrário. O total de passos não muda."
 */
export const PASSOS_DA_TROCA = 1;
/** Os níveis em que se cria o personagem (Cap. 1, "Nível inicial"): 1 (campanha) ou 2 (one shot). */
export const NIVEL_MAXIMO_DA_CRIACAO = 2;

export const passosDePericiaParaNivel = (nivel: number): number =>
  PASSOS_DE_PERICIA + Math.max(0, nivel - 1);

const indice = (dado: Dado) => DADOS.indexOf(dado);

/** Todas as 20 perícias começam em d4 (a ocupação sugere, não dá passo grátis). */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function basesDasPericias(_ocupacao: string): Record<PericiaOp2, Dado> {
  return Object.fromEntries(IDS_DAS_PERICIAS_OP2.map((id) => [id, PERICIA_INICIAL])) as Record<
    PericiaOp2,
    Dado
  >;
}

/** Quanto cada perícia pode chegar na criação (d8). */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function limiteDaPericia(_base: Dado): Dado {
  return LIMITE_DE_PERICIA;
}

/** Passos gastos nos atributos a partir de d4. */
export function passosEmAtributos(atributos: FichaOp2['atributos']): number {
  return Object.values(atributos).reduce(
    (soma, dado) => soma + Math.max(0, indice(dado) - indice(ATRIBUTO_INICIAL)),
    0,
  );
}

/** Passos gastos nas perícias a partir de d4. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function passosEmPericias(pericias: FichaOp2['pericias'], _ocupacao: string): number {
  return IDS_DAS_PERICIAS_OP2.reduce(
    (soma, id) => soma + Math.max(0, indice(pericias[id]) - indice(PERICIA_INICIAL)),
    0,
  );
}

/* ---------- Avisos (RF-09) ---------- */

export interface AvisoDaCriacao {
  /** Onde mostrar: "atributos", "atributos.mente", "pericias", "pericias.luta". */
  campo: string;
  mensagem: string;
}

/**
 * O que foge da regra de criação. Lista vazia: tudo certo. Nunca bloqueia: a ficha pode ser salva
 * assim, e o mestre vê os mesmos avisos.
 */
export function avisosDaCriacao(ficha: FichaOp2): AvisoDaCriacao[] {
  const avisos: AvisoDaCriacao[] = [];

  for (const { id, nome } of ATRIBUTOS_OP2) {
    const dado = ficha.atributos[id];
    if (indice(dado) > indice(LIMITE_DE_ATRIBUTO)) {
      avisos.push({
        campo: `atributos.${id}`,
        mensagem: `${nome} ${dado} passa do limite da criação (${LIMITE_DE_ATRIBUTO}).`,
      });
    }
  }

  for (const { id, nome } of PERICIAS_OP2) {
    const dado = ficha.pericias[id];
    if (indice(dado) > indice(LIMITE_DE_PERICIA)) {
      avisos.push({
        campo: `pericias.${id}`,
        mensagem: `${nome} ${dado} passa do limite da criação (${LIMITE_DE_PERICIA}).`,
      });
    }
  }

  const passosA = passosEmAtributos(ficha.atributos);
  const passosP = passosEmPericias(ficha.pericias, ficha.ocupacao);
  const metaPericias = passosDePericiaParaNivel(ficha.nivel);
  const totalUsado = passosA + passosP;
  const totalPermitido = PASSOS_DE_ATRIBUTO + metaPericias;

  if (totalUsado > totalPermitido) {
    if (passosA > PASSOS_DE_ATRIBUTO) {
      avisos.push({
        campo: 'atributos',
        mensagem: `Os atributos usam ${String(passosA)} passos; a regra dá ${String(PASSOS_DE_ATRIBUTO)} (ou 1 a mais, trocando 1 passo com as perícias, uma vez).`,
      });
    }
    if (passosP > metaPericias) {
      avisos.push({
        campo: 'pericias',
        mensagem: `As perícias usam ${String(passosP)} passos; no nível ${String(ficha.nivel)} a regra dá ${String(metaPericias)} (ou 1 a mais, trocando 1 passo com os atributos, uma vez).`,
      });
    }
  } else if (ficha.nivel <= NIVEL_MAXIMO_DA_CRIACAO) {
    // O total fecha, mas a troca entre atributos e perícias é de 1 passo só.
    if (passosA > PASSOS_DE_ATRIBUTO + PASSOS_DA_TROCA) {
      avisos.push({
        campo: 'atributos',
        mensagem: `Os atributos usam ${String(passosA)} passos: a troca com as perícias vale 1 passo, uma vez (até ${String(PASSOS_DE_ATRIBUTO + PASSOS_DA_TROCA)}).`,
      });
    } else if (passosP > metaPericias + PASSOS_DA_TROCA) {
      avisos.push({
        campo: 'pericias',
        mensagem: `As perícias usam ${String(passosP)} passos: a troca com os atributos vale 1 passo, uma vez (até ${String(metaPericias + PASSOS_DA_TROCA)}).`,
      });
    }
  }
  return avisos;
}

/* ---------- Ficha nova ---------- */

export interface InicioDaFicha {
  nome?: string;
  nivel?: number;
  perfil?: PerfilOp2;
  ocupacao?: string;
}

/**
 * A ficha de partida, igual na criação guiada e na ficha em branco: atributos em d4, perícias em d4,
 * PV e PD cheios e calculados pela regra de Ordem 2 v1.2 (PV = 8 + Físico, PD = 28 − PV no nível 1).
 */
export function fichaNova({
  nome = '',
  nivel = 1,
  perfil = 'executor',
  ocupacao = '',
}: InicioDaFicha = {}): FichaOp2 {
  const atributos = { fisico: ATRIBUTO_INICIAL, mente: ATRIBUTO_INICIAL, emocao: ATRIBUTO_INICIAL };
  const ehOcultista = idDoTexto(ocupacao) === 'ocultista';
  return comRecursosCheios({
    versao: VERSAO_DA_FICHA_OP2,
    nome,
    nivel,
    ocupacao,
    perfil,
    idade: null,
    origem: '',
    atributos,
    pericias: basesDasPericias(ocupacao),
    modificadores: [],
    pv: 0,
    pvMax: 1,
    pd: 0,
    pdMax: 1,
    ajustePvPd: 0,
    ganhosEmPv: 0,
    xp: 0,
    nex: ehOcultista ? 1 : 0,
    impeto: 0,
    impetoAtributo: null,
    usadasNaCena: [],
    condicoes: [],
    aptidoes: [],
    especializado: false,
    caminho: null,
    marcas: [],
    morto: false,
    esgotamento: null,
    afinidade: null,
    caminhoParanormal: null,
    passosParanormais: 0,
    poderes: [],
    adiouAMorteNaSessao: null,
    disciplinasDoNex: 0,
    pdPerdidoNoNex: 0,
    rituais: [],
    itens: [],
    anotacoes: '',
    modoDados: 'virtual',
  });
}

/** PV e PD máximos recalculados pelos atributos/nível/ocupação, e os atuais cheios. */
export function comRecursosCheios(ficha: FichaOp2): FichaOp2 {
  const { pvMax, pdMax } = maximosDeRecursos(ficha.atributos, {
    nivel: ficha.nivel,
    ocupacao: ficha.ocupacao,
    ajustePvPd: ficha.ajustePvPd,
    ganhosEmPv: ficha.ganhosEmPv,
    nex: ficha.nex,
    pdPerdidoNoNex: ficha.pdPerdidoNoNex,
    caminho: ficha.caminho,
  });
  return { ...ficha, pv: pvMax, pvMax, pd: pdMax, pdMax };
}
