// As preferências do Perfil (4.18) aplicadas no app inteiro. A sessão (auth/sessao.tsx) chama
// `aplicarPreferencias` sempre que a conta muda; o que não é componente React (formatar uma hora,
// decidir se o dado gira, tocar um som) lê daqui.
import { PREFERENCIAS_PADRAO, type Preferencias } from '@membrana/shared';

let atuais: Preferencias = PREFERENCIAS_PADRAO;

export function aplicarPreferencias(preferencias: Preferencias) {
  atuais = preferencias;
}

export function preferenciasAtuais(): Preferencias {
  return atuais;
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

/** Se o dado gira antes do resultado: a preferência, e nunca com "menos movimento" no sistema. */
export function dadosAnimados(): boolean {
  const menosMovimento =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return atuais.animacaoDosDados && !menosMovimento;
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
