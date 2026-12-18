// As preferências do Perfil (4.18) aplicadas no app inteiro. A sessão (auth/sessao.tsx) chama
// `aplicarPreferencias` sempre que a conta muda; o que não é componente React (formatar uma hora,
// decidir se o dado gira, tocar um som) lê daqui.
import {
  ESTILOS_DE_DADOS,
  PREFERENCIAS_PADRAO,
  type EstiloDeDados,
  type ModoModalDados3d,
  type Preferencias,
  type Tema,
  type VisibilidadeDados3d,
} from '@membrana/shared';

let atuais: Preferencias = PREFERENCIAS_PADRAO;

export function aplicarPreferencias(preferencias: Preferencias) {
  atuais = preferencias;
  aplicarTema(preferencias.tema);
  aplicarEstiloDados(preferencias.estiloDados);
}

export function preferenciasAtuais(): Preferencias {
  return atuais;
}

/* ---------- Tema ---------- */

const CHAVE_DO_TEMA = 'membrana:tema';
let corOriginalDaBarra: string | null = null;

/**
 * Troca as cores do app (o bloco `data-tema='papel'` do tokens.css). Guarda a escolha no aparelho
 * para o próximo carregamento já abrir no tema certo, antes de a sessão responder.
 */
export function aplicarTema(tema: Tema) {
  if (typeof document === 'undefined') return;
  const raiz = document.documentElement;
  if (tema === 'papel') raiz.dataset['tema'] = 'papel';
  else delete raiz.dataset['tema'];
  try {
    localStorage.setItem(CHAVE_DO_TEMA, tema);
  } catch {
    // Sem armazenamento (aba privada): o tema vale só até recarregar.
  }
  // A barra do navegador no celular acompanha o fundo da página.
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  corOriginalDaBarra ??= meta.getAttribute('content');
  const fundo = getComputedStyle(raiz).getPropertyValue('--bg').trim();
  const cor = tema === 'papel' && fundo ? fundo : corOriginalDaBarra;
  if (cor) meta.setAttribute('content', cor);
}

/** O tema da última visita neste aparelho (o escuro, se não houver). */
export function temaGuardado(): Tema {
  try {
    return localStorage.getItem(CHAVE_DO_TEMA) === 'papel' ? 'papel' : 'escuro';
  } catch {
    return 'escuro';
  }
}

/* ---------- Estilo dos dados ---------- */

const CHAVE_DO_ESTILO_DADOS = 'membrana:estilo-dados';

/**
 * Troca cor e acabamento dos dados (`[data-estilo-dados='...']` em tokens.css). Guarda no aparelho
 * para o próximo carregamento já abrir com o estilo escolhido.
 */
export function aplicarEstiloDados(estilo: EstiloDeDados) {
  if (typeof document === 'undefined') return;
  const raiz = document.documentElement;
  if (estilo === 'classico') delete raiz.dataset['estiloDados'];
  else raiz.dataset['estiloDados'] = estilo;
  try {
    localStorage.setItem(CHAVE_DO_ESTILO_DADOS, estilo);
  } catch {
    // Sem armazenamento (aba privada): o estilo vale só até recarregar.
  }
}

/** O estilo dos dados da última visita neste aparelho ("classico", se não houver). */
export function estiloDadosGuardado(): EstiloDeDados {
  try {
    const lido = localStorage.getItem(CHAVE_DO_ESTILO_DADOS);
    return ESTILOS_DE_DADOS.includes(lido as EstiloDeDados) ? (lido as EstiloDeDados) : 'classico';
  } catch {
    return 'classico';
  }
}

/* ---------- Fuso horário ---------- */

/** Para os `Intl.DateTimeFormat`: o fuso escolhido no Perfil, ou o do aparelho. */
export function opcoesDoFuso(): { timeZone?: string } {
  return atuais.fuso ? { timeZone: atuais.fuso } : {};
}

const DIAS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Dia da semana (0 = domingo), dia, mês, hora e minuto no fuso escolhido. */
export function partesNoFuso(d: Date) {
  if (!atuais.fuso) {
    return {
      diaDaSemana: d.getDay(),
      dia: d.getDate(),
      mes: d.getMonth() + 1,
      horas: d.getHours(),
      minutos: d.getMinutes(),
    };
  }
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: atuais.fuso,
      weekday: 'short',
      day: 'numeric',
      month: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      hourCycle: 'h23',
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  return {
    diaDaSemana: Math.max(0, DIAS.indexOf(partes['weekday'] ?? '')),
    dia: Number(partes['day']),
    mes: Number(partes['month']),
    horas: Number(partes['hour']) % 24,
    minutos: Number(partes['minute']),
  };
}

/* ---------- Dados ---------- */

function menosMovimentoNoSistema(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Se o dado gira antes do resultado: a preferência, e nunca com "menos movimento" no sistema. */
export function dadosAnimados(): boolean {
  return atuais.animacaoDosDados && !menosMovimentoNoSistema();
}

/** Se o cartão breve de transição aparece ao trocar de cena (issue 231). */
export function transicaoDeCenaAtiva(): boolean {
  return atuais.transicaoDeCena && !menosMovimentoNoSistema();
}

let webglCache: { fn: unknown; suportado: boolean } | null = null;

/** Se o aparelho consegue abrir um contexto WebGL (necessário para a cena de dados 3D). */
export function suportaWebGL(): boolean {
  if (typeof document === 'undefined' || typeof HTMLCanvasElement === 'undefined') return false;
  const fn = (HTMLCanvasElement.prototype as unknown as Record<string, unknown>)['getContext'];
  if (webglCache && webglCache.fn === fn) return webglCache.suportado;

  let suportado = false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (gl) {
      (gl as { getExtension?: (nome: string) => { loseContext?: () => void } | null })
        .getExtension?.('WEBGL_lose_context')
        ?.loseContext?.();
      suportado = true;
    }
  } catch {
    suportado = false;
  }
  webglCache = { fn, suportado };
  return suportado;
}

/** Se a rolagem usa dados 3D com física: animação ligada, preferência 3D ligada e WebGL ativo. */
export function dados3dAtivos(): boolean {
  return dadosAnimados() && atuais.dados3d && suportaWebGL();
}

export function verDadosDosOutros(): VisibilidadeDados3d {
  return atuais.verDadosDosOutros;
}

export function rolagemNoModal3d(): ModoModalDados3d {
  return atuais.rolagemNoModal3d;
}

/* ---------- Som ---------- */

let contexto: AudioContext | null = null;

/**
 * Um som curto, gerado na hora (sem arquivo): `dado` é um estalo seco; `aviso`, um tom suave.
 * Só toca com "Som dos dados e avisos" ligado. Sem Web Audio (testes, navegador antigo), nada.
 */
export function tocarSom(tipo: 'dado' | 'aviso') {
  if (!atuais.som || typeof window === 'undefined' || typeof AudioContext !== 'function') return;
  try {
    contexto ??= new AudioContext();
    const ctx = contexto;
    const agora = ctx.currentTime;
    const ganho = ctx.createGain();
    ganho.connect(ctx.destination);
    const osc = ctx.createOscillator();
    osc.connect(ganho);
    if (tipo === 'dado') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(320, agora);
      osc.frequency.exponentialRampToValueAtTime(90, agora + 0.08);
      ganho.gain.setValueAtTime(0.25 * atuais.volumeDaTrilha + 0.05, agora);
      ganho.gain.exponentialRampToValueAtTime(0.001, agora + 0.12);
      osc.start(agora);
      osc.stop(agora + 0.13);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, agora);
      ganho.gain.setValueAtTime(0.0001, agora);
      ganho.gain.exponentialRampToValueAtTime(0.12, agora + 0.02);
      ganho.gain.exponentialRampToValueAtTime(0.0001, agora + 0.35);
      osc.start(agora);
      osc.stop(agora + 0.36);
    }
  } catch {
    // Navegador que bloqueia som sem um clique antes: fica em silêncio.
  }
}
