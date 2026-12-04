// Ferramenta "Trilha" do mestre (RF-70 a RF-73): toca um ambiente pronto ou uma música enviada ao
// caso, para a mesa inteira; para; e muda o volume da mesa. Só uma trilha toca por vez, em repetição.
// A régua do volume segue a mão e manda o valor um instante depois de parar, como a da névoa.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  AMBIENTES_PRONTOS,
  LIMITE_DA_MUSICA,
  type ComandoDaMesa,
  type FaixaDoCaso,
  type RespostaDoComando,
  type TrilhaTocando,
} from '@membrana/shared';
import { ErroDaApi, pedir } from '../../auth/api.ts';
import { Button, cx, Icon, useCarga, useConfirmacao, useToast } from '../../ui/index.ts';
import { ESPERA_DA_REGUA_MS } from './Nevoa.tsx';

interface Props {
  campanhaId: string;
  trilha: TrilhaTocando | null;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}

const MB = Math.round(LIMITE_DA_MUSICA / (1024 * 1024));

export function FerramentaDaTrilha({ campanhaId, trilha, enviar }: Props) {
  const avisos = useToast();
  const { confirmar, janela } = useConfirmacao();
  const id = useId();
  const entrada = useRef<HTMLInputElement>(null);
  const [enviando, setEnviando] = useState(false);
  const [volume, setVolume] = useState(trilha?.volume ?? 0.6);
  const pendente = useRef<number | null>(null);
  const url = `/api/campanhas/${encodeURIComponent(campanhaId)}/faixas`;
  const faixas = useCarga(url, (signal) =>
    pedir<{ faixas: FaixaDoCaso[] }>(url, { signal }).then((r) => r.faixas),
  );
  const lista = faixas.carga.estado === 'pronto' ? faixas.carga.dados : [];

  // O volume muda por outro caminho (outra aba do mestre): a régua acompanha, fora de um ajuste.
  useEffect(() => {
    if (pendente.current === null && trilha) setVolume(trilha.volume);
  }, [trilha]);
  useEffect(
    () => () => {
      if (pendente.current !== null) window.clearTimeout(pendente.current);
    },
    [],
  );

  async function executar(comando: ComandoDaMesa, falha: string) {
    const r = await enviar(comando);
    if (!r.ok) avisos.show({ type: 'err', title: falha, text: r.motivo });
  }

  function tocar(faixaId: string) {
    void executar({ type: 'audio.play', faixaId, volume }, 'Não deu para tocar a trilha');
  }

  function aoArrastar(novo: number) {
    setVolume(novo);
    if (pendente.current !== null) window.clearTimeout(pendente.current);
    if (!trilha) return;
    pendente.current = window.setTimeout(() => {
      pendente.current = null;
      void executar({ type: 'audio.volume', volume: novo }, 'Não deu para mudar o volume');
    }, ESPERA_DA_REGUA_MS);
  }

  async function enviarMusica(arquivo: File | undefined) {
    if (!arquivo) return;
    if (arquivo.size > LIMITE_DA_MUSICA) {
      avisos.show({
        type: 'err',
        title: 'Música grande demais',
        text: `A música passa de ${String(MB)} MB. Envie um arquivo menor.`,
      });
      return;
    }
    const corpo = new FormData();
    corpo.append('arquivo', arquivo);
    setEnviando(true);
    try {
      await pedir<{ faixa: FaixaDoCaso }>(url, { method: 'POST', body: corpo });
      faixas.recarregar();
    } catch (erro) {
      avisos.show({
        type: 'err',
        title: 'Não deu para enviar a música',
        text: erro instanceof ErroDaApi ? erro.message : 'Sem conexão. Tente de novo.',
      });
    } finally {
      setEnviando(false);
      if (entrada.current) entrada.current.value = '';
    }
  }

  async function apagar(faixa: FaixaDoCaso) {
    try {
      await pedir(`${url}/${encodeURIComponent(faixa.id)}`, { method: 'DELETE' });
      faixas.mudar((atuais) => atuais.filter((f) => f.id !== faixa.id));
    } catch (erro) {
      avisos.show({
        type: 'err',
        title: 'Não deu para apagar a música',
        text: erro instanceof ErroDaApi ? erro.message : 'Sem conexão. Tente de novo.',
      });
    }
  }

  const linha = (faixaId: string, nome: string, extra?: ReactNode) => {
    const tocando = trilha?.faixaId === faixaId;
    return (
      <li key={faixaId} className={cx('li mesa-trilha-faixa', tocando && 'on')}>
        <Icon name={tocando ? 'volume' : 'music'} size="sm" />
        <span className="grow small">{nome}</span>
        {tocando ? (
          <Button
            size="sm"
            variant="secondary"
            icon={<Icon name="pause" size="sm" />}
            onClick={() => void executar({ type: 'audio.stop' }, 'Não deu para parar a trilha')}
          >
            Parar
          </Button>
        ) : (
          <Button
            size="sm"
            icon={<Icon name="play" size="sm" />}
            aria-label={`Tocar ${nome}`}
            onClick={() => {
              tocar(faixaId);
            }}
          >
            Tocar
          </Button>
        )}
        {extra}
      </li>
    );
  };

  return (
    <>
      {janela}
      <p className="small muted">
        Toca para a mesa inteira, em repetição. Cada jogador ajusta o próprio volume no topo da
        mesa.
      </p>

      <div className="col" style={{ gap: 6 }}>
        <div className="row between">
          <label className="lab" htmlFor={id}>
            Volume da mesa
          </label>
          <span className="small" aria-hidden="true">
            {Math.round(volume * 100)}%
          </span>
        </div>
        <input
          id={id}
          className="mesa-nevoa-regua"
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={volume}
          aria-valuetext={`${String(Math.round(volume * 100))}%`}
          onChange={(e) => {
            aoArrastar(Number(e.target.value));
          }}
        />
      </div>

      <span className="lab">Ambientes</span>
      <ul className="list" aria-label="Ambientes prontos">
        {AMBIENTES_PRONTOS.map((a) => linha(a.id, a.nome))}
      </ul>

      <div className="row between">
        <span className="lab">Músicas do caso</span>
        <Button
          size="sm"
          icon={<Icon name="upload" size="sm" />}
          loading={enviando}
          onClick={() => entrada.current?.click()}
        >
          Enviar música
        </Button>
        <input
          ref={entrada}
          type="file"
          accept="audio/mpeg,audio/ogg,audio/wav,.mp3,.ogg,.wav"
          hidden
          aria-label="Escolher música"
          onChange={(e) => void enviarMusica(e.target.files?.[0])}
        />
      </div>
      {faixas.carga.estado === 'erro' ? (
        <p className="small muted">As músicas não carregaram.</p>
      ) : lista.length === 0 ? (
        <p className="small muted">{`MP3, OGG ou WAV, até ${String(MB)} MB.`}</p>
      ) : (
        <ul className="list" aria-label="Músicas do caso">
          {lista.map((f) =>
            linha(
              f.id,
              f.nome,
              <Button
                size="sm"
                variant="ghost"
                icon={<Icon name="trash" size="sm" />}
                aria-label={`Apagar ${f.nome}`}
                disabled={trilha?.faixaId === f.id}
                onClick={() => {
                  confirmar({
                    titulo: `Apagar ${f.nome}?`,
                    mensagem: 'A música sai do caso.',
                    rotulo: 'Apagar',
                    aoConfirmar: () => apagar(f),
                  });
                }}
              />,
            ),
          )}
        </ul>
      )}
    </>
  );
}
