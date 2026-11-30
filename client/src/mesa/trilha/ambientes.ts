// Os quatro ambientes prontos da trilha (RF-70), gerados no navegador com Web Audio, sem arquivo
// nenhum: ruído filtrado e osciladores. Cada um devolve como parar; o volume é do nó de destino.
import type { IdDeAmbientePronto } from '@membrana/shared';

export interface SomTocando {
  parar: () => void;
}

/** Um segundo de ruído branco, para tocar em repetição. */
function ruido(ctx: AudioContext): AudioBufferSourceNode {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const dados = buffer.getChannelData(0);
  for (let i = 0; i < dados.length; i++) dados[i] = Math.random() * 2 - 1;
  const fonte = ctx.createBufferSource();
  fonte.buffer = buffer;
  fonte.loop = true;
  return fonte;
}

function filtro(ctx: AudioContext, tipo: BiquadFilterType, frequencia: number, q = 0.7) {
  const f = ctx.createBiquadFilter();
  f.type = tipo;
  f.frequency.value = frequencia;
  f.Q.value = q;
  return f;
}

/** Um oscilador lento que faz `alvo` oscilar `profundidade` em volta do valor atual. */
function lfo(ctx: AudioContext, alvo: AudioParam, frequencia: number, profundidade: number) {
  const osc = ctx.createOscillator();
  osc.frequency.value = frequencia;
  const ganho = ctx.createGain();
  ganho.gain.value = profundidade;
  osc.connect(ganho).connect(alvo);
  osc.start();
  return osc;
}

/** Estática de rádio: ruído na faixa de voz, que vai e volta como sintonia ruim. */
function estatica(ctx: AudioContext, destino: AudioNode): SomTocando {
  const fonte = ruido(ctx);
  const volume = ctx.createGain();
  volume.gain.value = 0.35;
  fonte
    .connect(filtro(ctx, 'bandpass', 1800, 0.6))
    .connect(volume)
    .connect(destino);
  const oscila = lfo(ctx, volume.gain, 0.4, 0.15);
  fonte.start();
  return {
    parar: () => {
      fonte.stop();
      oscila.stop();
    },
  };
}

/** Drone do Outro Lado: duas notas graves quase iguais (o batimento incomoda) num filtro que respira. */
function drone(ctx: AudioContext, destino: AudioNode): SomTocando {
  const corte = filtro(ctx, 'lowpass', 320, 4);
  const volume = ctx.createGain();
  volume.gain.value = 0.25;
  corte.connect(volume).connect(destino);
  const osciladores = [55, 55.6, 82.4].map((frequencia) => {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = frequencia;
    osc.connect(corte);
    osc.start();
    return osc;
  });
  const respira = lfo(ctx, corte.frequency, 0.06, 180);
  return {
    parar: () => {
      for (const osc of [...osciladores, respira]) osc.stop();
    },
  };
}

/** Chuva na janela: ruído abafado e contínuo. */
function chuva(ctx: AudioContext, destino: AudioNode): SomTocando {
  const fonte = ruido(ctx);
  const volume = ctx.createGain();
  volume.gain.value = 0.5;
  fonte
    .connect(filtro(ctx, 'highpass', 400))
    .connect(filtro(ctx, 'lowpass', 2500))
    .connect(volume)
    .connect(destino);
  fonte.start();
  return {
    parar: () => {
      fonte.stop();
    },
  };
}

/** Coração acelerado: "tum-tum" grave a 110 batidas por minuto, agendado um pouco à frente. */
function coracao(ctx: AudioContext, destino: AudioNode): SomTocando {
  const intervalo = 60 / 110;
  let proximo = ctx.currentTime + 0.1;
  const batida = (quando: number, forca: number) => {
    const osc = ctx.createOscillator();
    osc.frequency.value = 52;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, quando);
    env.gain.exponentialRampToValueAtTime(forca, quando + 0.02);
    env.gain.exponentialRampToValueAtTime(0.0001, quando + 0.18);
    osc.connect(env).connect(destino);
    osc.start(quando);
    osc.stop(quando + 0.2);
  };
  const agendar = () => {
    while (proximo < ctx.currentTime + 0.5) {
      batida(proximo, 0.9);
      batida(proximo + 0.16, 0.6);
      proximo += intervalo;
    }
  };
  agendar();
  const timer = window.setInterval(agendar, 200);
  return {
    parar: () => {
      window.clearInterval(timer);
    },
  };
}

const AMBIENTES: Record<IdDeAmbientePronto, (ctx: AudioContext, destino: AudioNode) => SomTocando> =
  {
    'amb:estatica': estatica,
    'amb:drone': drone,
    'amb:chuva': chuva,
    'amb:coracao': coracao,
  };

export function tocarAmbiente(
  ctx: AudioContext,
  destino: AudioNode,
  id: IdDeAmbientePronto,
): SomTocando {
  return AMBIENTES[id](ctx, destino);
}
