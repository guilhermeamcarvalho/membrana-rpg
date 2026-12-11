// O mini-Escudo do mestre na mesa (tecla E, issue 246): as ameaças (abrem a ficha rápida na mesma
// gaveta), os relógios (avançam e recuam ali mesmo) e o atalho para os itens, sem sair da mesa.
// O Escudo completo continua na página dele, numa aba nova.
import { useState } from 'react';
import type { NotasDoEscudo, RelogioDoEscudo } from '@membrana/shared';
import { ErroDaApi, pedir } from '../auth/api.ts';
import { linkDaCampanha } from '../casos/formatos.ts';
import { MostradorDoRelogio } from '../pages/Escudo/Relogio.tsx';
import { Async, Button, Icon, Skeleton, Tag, useCarga, useToast } from '../ui/index.ts';
import { temFicha } from './ameacas.ts';

export interface MiniEscudoProps {
  campanhaId: string;
  aoAbrirAmeaca: (ameacaId: string) => void;
  aoAbrirItens: () => void;
}

export function MiniEscudo({ campanhaId, aoAbrirAmeaca, aoAbrirItens }: MiniEscudoProps) {
  const url = `/api/campanhas/${encodeURIComponent(campanhaId)}/escudo/notas`;
  const uso = useCarga(url, (signal) =>
    pedir<{ notas: NotasDoEscudo }>(url, { signal }).then((r) => r.notas),
  );
  return (
    <Async
      uso={uso}
      falha="O Escudo não abriu."
      esqueleto={
        <div className="col">
          <Skeleton />
          <Skeleton width="60%" />
        </div>
      }
    >
      {(notas) => (
        <ConteudoDoMiniEscudo
          url={url}
          inicial={notas}
          campanhaId={campanhaId}
          aoAbrirAmeaca={aoAbrirAmeaca}
          aoAbrirItens={aoAbrirItens}
        />
      )}
    </Async>
  );
}

function ConteudoDoMiniEscudo({
  url,
  inicial,
  campanhaId,
  aoAbrirAmeaca,
  aoAbrirItens,
}: MiniEscudoProps & { url: string; inicial: NotasDoEscudo }) {
  const avisos = useToast();
  const [relogios, setRelogios] = useState(inicial.relogios);
  const { ameacas } = inicial;

  /**
   * Avança ou recua um relógio. Lê as notas de novo antes de gravar: o mestre pode ter mexido no
   * Escudo em outra aba, e a gravação manda as notas inteiras.
   */
  async function mover(relogio: RelogioDoEscudo, passo: 1 | -1) {
    const preenchidos = Math.min(relogio.segmentos, Math.max(0, relogio.preenchidos + passo));
    if (preenchidos === relogio.preenchidos) return;
    const antes = relogios;
    const trocar = (lista: RelogioDoEscudo[]) =>
      lista.map((r) => (r.id === relogio.id ? { ...r, preenchidos } : r));
    setRelogios(trocar);
    try {
      const { notas } = await pedir<{ notas: NotasDoEscudo }>(url);
      const proximas = { ...notas, relogios: trocar(notas.relogios) };
      await pedir(url, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(proximas),
      });
      setRelogios(proximas.relogios);
    } catch (erro) {
      setRelogios(antes);
      avisos.show({
        type: 'err',
        title: 'Não deu para mexer no relógio',
        text: erro instanceof ErroDaApi ? erro.message : 'Tente novamente.',
      });
    }
  }

  return (
    <div className="col mini-escudo" style={{ gap: 18 }}>
      <section aria-label="Ameaças e NPCs" className="col" style={{ gap: 6 }}>
        <h3 className="lab">Ameaças e NPCs ({ameacas.length})</h3>
        {ameacas.length === 0 && <p className="small muted">Nenhuma ameaça anotada no Escudo.</p>}
        {ameacas.map((a) => (
          <button
            key={a.id}
            type="button"
            className="mini-escudo-item"
            onClick={() => {
              aoAbrirAmeaca(a.id);
            }}
          >
            <Icon name="sword" size="sm" />
            <span>{a.titulo}</span>
            {!temFicha(a) && <Tag>sem ficha</Tag>}
          </button>
        ))}
      </section>

      <section aria-label="Relógios" className="col" style={{ gap: 6 }}>
        <h3 className="lab">Relógios ({relogios.length})</h3>
        {relogios.length === 0 && <p className="small muted">Nenhum relógio no Escudo.</p>}
        {relogios.map((r) => (
          <div key={r.id} className="mini-escudo-relogio">
            <MostradorDoRelogio
              segmentos={r.segmentos}
              preenchidos={r.preenchidos}
              titulo={r.titulo}
            />
            <span className="small">
              <b>{r.titulo}</b>
              <span className="muted">
                {' '}
                · {r.preenchidos}/{r.segmentos}
              </span>
            </span>
            <span className="row" style={{ gap: 4 }}>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Recuar ${r.titulo}`}
                disabled={r.preenchidos === 0}
                onClick={() => void mover(r, -1)}
              >
                −
              </Button>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Avançar ${r.titulo}`}
                disabled={r.preenchidos === r.segmentos}
                onClick={() => void mover(r, 1)}
              >
                +
              </Button>
            </span>
          </div>
        ))}
      </section>

      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <Button
          size="sm"
          variant="secondary"
          icon={<Icon name="layers" size="sm" />}
          onClick={aoAbrirItens}
        >
          Itens do Escudo
        </Button>
        <a
          className="btn sm ghost"
          href={linkDaCampanha(campanhaId, 'escudo')}
          target="_blank"
          rel="noreferrer"
        >
          <Icon name="shield" size="sm" />
          Escudo completo
        </a>
      </div>
    </div>
  );
}
