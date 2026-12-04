// Capa do caso (RF-04): escolher a imagem no assistente e na edição, e mostrá-la no cartão, no
// dossiê e no convite. Sem capa, quem mostra cai na capa padrão (o fundo de sempre).
import { useEffect, useId, useRef, useState } from 'react';
import { urlDoArquivo, type CampanhaDetalhe } from '@membrana/shared';
import { pedir } from '../auth/api.ts';
import { Button, cx, Icon, problemaDoArquivo, TIPOS_ACEITOS } from '../ui/index.ts';
import './capa.css';

/** Envia a capa do caso e devolve o caso atualizado (com os convites, como o PATCH). */
export function enviarCapa(
  campanhaId: string,
  arquivo: File,
): Promise<{ campanha: CampanhaDetalhe }> {
  const corpo = new FormData();
  corpo.append('arquivo', arquivo);
  return pedir(`/api/campanhas/${encodeURIComponent(campanhaId)}/capa`, {
    method: 'POST',
    body: corpo,
  });
}

/** Tira a capa: o caso volta à capa padrão. */
export function tirarCapa(campanhaId: string): Promise<{ campanha: CampanhaDetalhe }> {
  return pedir(`/api/campanhas/${encodeURIComponent(campanhaId)}/capa`, { method: 'DELETE' });
}

/**
 * Um arquivo escolhido e o endereço temporário para mostrá-lo antes de enviar. O endereço antigo é
 * liberado ao trocar de arquivo e ao sair da página.
 */
export function useArquivoComPrevia() {
  const [escolhido, setEscolhido] = useState<{ arquivo: File; previa: string } | null>(null);
  const atual = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (atual.current) URL.revokeObjectURL(atual.current);
    },
    [],
  );
  function escolher(arquivo: File | null) {
    if (atual.current) URL.revokeObjectURL(atual.current);
    const previa = arquivo ? URL.createObjectURL(arquivo) : null;
    atual.current = previa;
    setEscolhido(arquivo && previa ? { arquivo, previa } : null);
  }
  return { arquivo: escolhido?.arquivo ?? null, previa: escolhido?.previa ?? null, escolher };
}

/** O endereço da capa de um caso para quem é do caso; nulo sem capa. */
export const urlDaCapa = (capa: string | null): string | null => (capa ? urlDoArquivo(capa) : null);

/**
 * A faixa da capa no topo de um cartão. Sem imagem (ou se ela não carregar), mostra a capa padrão:
 * o fundo escuro com o ícone, como antes de haver capa.
 */
export function FaixaDaCapa({ url, className }: { url: string | null; className?: string }) {
  /** A imagem que não carregou: cai na capa padrão até vir outro endereço. */
  const [quebrada, setQuebrada] = useState<string | null>(null);
  const mostrar = url !== null && url !== quebrada;
  return (
    <div className={cx('faixa-da-capa', mostrar && 'com-imagem', className)} aria-hidden="true">
      {mostrar ? (
        <img
          src={url}
          alt=""
          onError={() => {
            setQuebrada(url);
          }}
        />
      ) : (
        <Icon name="image" size="xl" />
      )}
    </div>
  );
}

/**
 * Escolher a capa: a miniatura (ou o ícone), o texto de ajuda, "Escolher"/"Trocar" e "Tirar".
 * Confere tipo e tamanho no navegador antes de qualquer envio.
 */
export function EscolherCapa({
  previa,
  titulo,
  aoEscolher,
  aoTirar,
  enviando = false,
  erro,
}: {
  /** O que mostrar na miniatura: a capa atual ou o arquivo escolhido. */
  previa: string | null;
  /** A linha em negrito: o nome do arquivo, "Capa do caso" ou "Capa padrão". */
  titulo: string;
  aoEscolher: (arquivo: File) => void;
  aoTirar?: (() => void) | undefined;
  enviando?: boolean;
  erro?: string | null | undefined;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const id = useId();
  const [problema, setProblema] = useState<string | null>(null);
  const aviso = problema ?? erro ?? null;
  return (
    <div className="field">
      <span className="flabel" id={`${id}-rotulo`}>
        Imagem de capa
      </span>
      <div className="escolher-capa" role="group" aria-labelledby={`${id}-rotulo`}>
        <FaixaDaCapa url={previa} className="escolher-capa-miniatura" />
        <div className="grow col" style={{ gap: 2, minWidth: 0 }}>
          <b className="escolher-capa-titulo">{titulo}</b>
          <div className="help">
            JPG, PNG ou WebP até 5 MB. Aparece no cartão do caso, no dossiê e no convite.
          </div>
        </div>
        <div className="row" style={{ gap: 6 }}>
          {aoTirar && previa && (
            <Button size="sm" variant="ghost" disabled={enviando} onClick={aoTirar}>
              Tirar
            </Button>
          )}
          <Button
            size="sm"
            icon={<Icon name="upload" size="sm" />}
            loading={enviando}
            onClick={() => entrada.current?.click()}
          >
            {previa ? 'Trocar' : 'Escolher'}
          </Button>
        </div>
        <input
          ref={entrada}
          type="file"
          accept={TIPOS_ACEITOS}
          hidden
          aria-label="Arquivo da capa"
          onChange={(e) => {
            const arquivo = e.target.files?.[0];
            e.target.value = '';
            if (!arquivo) return;
            const motivo = problemaDoArquivo(arquivo);
            setProblema(motivo);
            if (!motivo) aoEscolher(arquivo);
          }}
        />
      </div>
      {aviso && (
        <span className="ferr" role="alert">
          <Icon name="alert" size="sm" />
          {aviso}
        </span>
      )}
    </div>
  );
}
