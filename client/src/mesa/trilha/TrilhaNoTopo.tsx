// A trilha no topo da mesa, para todos (RF-73): o nome da faixa, o próprio volume e silenciar. Toca
// a trilha da mesa (useTrilha). Se o navegador bloquear o som até um clique, oferece "Ativar som".
import { useId } from 'react';
import type { TrilhaTocando } from '@membrana/shared';
import { Button, Icon } from '../../ui/index.ts';
import { useTrilha } from './useTrilha.ts';

export function TrilhaNoTopo({ trilha }: { trilha: TrilhaTocando | null }) {
  const id = useId();
  const { local, mudarLocal, bloqueada, liberar } = useTrilha(trilha);
  if (!trilha) return null;

  return (
    <div className="row mesa-trilha-topo" role="group" aria-label="Trilha sonora">
      <Icon name="music" size="sm" />
      <span className="small mesa-trilha-nome" title={trilha.nome}>
        {trilha.nome}
      </span>
      {bloqueada ? (
        <>
          <span className="small mesa-trilha-bloqueada" role="status">
            O navegador bloqueou o som
          </span>
          {/* Secundário: é um aviso do navegador, não a ação principal da mesa. */}
          <Button size="sm" icon={<Icon name="volume" size="sm" />} onClick={liberar}>
            Ativar som
          </Button>
        </>
      ) : (
        <>
          <label className="sr-only" htmlFor={id}>
            Meu volume da trilha
          </label>
          <input
            id={id}
            className="mesa-trilha-volume"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={local.mudo ? 0 : local.volume}
            aria-valuetext={
              local.mudo ? 'Silenciada' : `${String(Math.round(local.volume * 100))}%`
            }
            onChange={(e) => {
              mudarLocal({ volume: Number(e.target.value), mudo: false });
            }}
          />
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name={local.mudo ? 'volume' : 'pause'} size="sm" />}
            aria-pressed={local.mudo}
            onClick={() => {
              mudarLocal({ ...local, mudo: !local.mudo });
            }}
          >
            {local.mudo ? 'Ouvir' : 'Silenciar'}
          </Button>
        </>
      )}
    </div>
  );
}
