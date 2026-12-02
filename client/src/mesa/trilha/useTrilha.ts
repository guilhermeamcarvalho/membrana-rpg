// Toca a trilha da mesa no navegador (RF-70 a RF-73): o ambiente pronto, gerado com Web Audio, ou
// a música do caso, em repetição e a partir do ponto certo para quem chega no meio. O volume é o
// da mesa (do mestre) vezes o de cada um, que fica no Perfil (silenciar vale só neste navegador).
// Navegador que bloqueia som sem um clique antes: `bloqueada` fica verdadeiro até a pessoa chamar `liberar`.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ehAmbientePronto, urlDoArquivo, type TrilhaTocando } from '@membrana/shared';
import { usePreferencias } from '../../auth/preferencias.ts';
import { tocarAmbiente } from './ambientes.ts';

const CHAVE = 'membrana:volume-da-trilha';

export interface VolumeLocal {
  /** De 0 a 1, multiplica o volume da mesa. */
  volume: number;
  mudo: boolean;
}

function lerVolumeLocal(): VolumeLocal {
  try {
    const lido = JSON.parse(localStorage.getItem(CHAVE) ?? '{}') as Partial<VolumeLocal>;
    return {
      volume: typeof lido.volume === 'number' ? Math.min(1, Math.max(0, lido.volume)) : 1,
      mudo: lido.mudo === true,
    };
  } catch {
    return { volume: 1, mudo: false };
  }
}

/** Quantos segundos da faixa já tocaram desde `iniciadaEm`, para entrar no ponto certo. */
export function segundosTocados(iniciadaEm: string, duracao: number, agora = Date.now()): number {
  const decorrido = Math.max(0, (agora - Date.parse(iniciadaEm)) / 1000);
  return Number.isFinite(duracao) && duracao > 0 ? decorrido % duracao : 0;
}

/** O volume que sai de fato: o da mesa vezes o de cada um; mudo é zero. */
export function volumeFinal(trilha: Pick<TrilhaTocando, 'volume'>, local: VolumeLocal): number {
  return local.mudo ? 0 : Math.min(1, Math.max(0, trilha.volume * local.volume));
}

/** Espera o controle parar antes de gravar o volume no Perfil. */
const ESPERA_PARA_SALVAR_MS = 600;

export function useTrilha(trilha: TrilhaTocando | null) {
  // O volume de cada um é do Perfil (4.18), vale em todo aparelho; silenciar é só deste navegador.
  const { preferencias, salvar } = usePreferencias();
  const [local, setLocal] = useState<VolumeLocal>(() => ({
    ...lerVolumeLocal(),
    volume: preferencias.volumeDaTrilha,
  }));
  const salvarVolume = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (salvarVolume.current !== null) window.clearTimeout(salvarVolume.current);
    },
    [],
  );
  const [bloqueada, setBloqueada] = useState(false);
  const contexto = useRef<AudioContext | null>(null);
  const ganho = useRef<GainNode | null>(null);
  const elemento = useRef<HTMLAudioElement | null>(null);

  const mudarLocal = useCallback(
    (novo: VolumeLocal) => {
      setLocal(novo);
      if (novo.volume !== preferencias.volumeDaTrilha) {
        if (salvarVolume.current !== null) window.clearTimeout(salvarVolume.current);
        salvarVolume.current = window.setTimeout(() => {
          salvarVolume.current = null;
          // Falhou (sem rede): o volume continua valendo nesta aba.
          salvar({ volumeDaTrilha: novo.volume }).catch(() => undefined);
        }, ESPERA_PARA_SALVAR_MS);
      }
      try {
        localStorage.setItem(CHAVE, JSON.stringify(novo));
      } catch {
        // Sem armazenamento: vale só nesta aba.
      }
    },
    [preferencias.volumeDaTrilha, salvar],
  );

  // Troca de faixa: para o que tocava e começa o novo. O volume é ajustado no efeito de baixo.
  const faixaId = trilha?.faixaId ?? null;
  const iniciadaEm = trilha?.iniciadaEm ?? null;
  const arquivo = trilha?.arquivo ?? null;
  useEffect(() => {
    if (!faixaId || !iniciadaEm) return;
    if (arquivo) {
      if (typeof Audio === 'undefined') return;
      const audio = new Audio(urlDoArquivo(arquivo));
      audio.loop = true;
      audio.volume = 0;
      audio.addEventListener('loadedmetadata', () => {
        audio.currentTime = segundosTocados(iniciadaEm, audio.duration);
      });
      elemento.current = audio;
      audio.play().then(
        () => {
          setBloqueada(false);
        },
        () => {
          setBloqueada(true);
        },
      );
      return () => {
        audio.pause();
        audio.removeAttribute('src');
        elemento.current = null;
      };
    }
    if (!ehAmbientePronto(faixaId) || typeof AudioContext === 'undefined') return;
    contexto.current ??= new AudioContext();
    const ctx = contexto.current;
    const saida = ctx.createGain();
    saida.gain.value = 0;
    saida.connect(ctx.destination);
    ganho.current = saida;
    const som = tocarAmbiente(ctx, saida, faixaId);
    setBloqueada(ctx.state === 'suspended');
    return () => {
      som.parar();
      saida.disconnect();
      ganho.current = null;
    };
  }, [faixaId, iniciadaEm, arquivo]);

  // Volume: o da mesa vezes o de cada um.
  const alvo = trilha ? volumeFinal(trilha, local) : 0;
  useEffect(() => {
    if (elemento.current) elemento.current.volume = alvo;
    const ctx = contexto.current;
    if (ganho.current && ctx) ganho.current.gain.setTargetAtTime(alvo, ctx.currentTime, 0.1);
  }, [alvo, faixaId]);

  // Fecha o áudio ao sair da mesa.
  useEffect(
    () => () => {
      void contexto.current?.close();
      contexto.current = null;
    },
    [],
  );

  /** Depois de um clique: o navegador deixa tocar. */
  const liberar = useCallback(() => {
    void contexto.current?.resume();
    void elemento.current?.play().catch(() => undefined);
    setBloqueada(false);
  }, []);

  // Qualquer toque ou tecla na mesa já conta como o clique que o navegador pede: quem mexe no mapa
  // ou no chat passa a ouvir sem procurar o botão.
  useEffect(() => {
    if (!bloqueada) return;
    const aoInteragir = () => {
      liberar();
    };
    document.addEventListener('pointerdown', aoInteragir, { once: true });
    document.addEventListener('keydown', aoInteragir, { once: true });
    return () => {
      document.removeEventListener('pointerdown', aoInteragir);
      document.removeEventListener('keydown', aoInteragir);
    };
  }, [bloqueada, liberar]);

  return { local, mudarLocal, bloqueada, liberar };
}
