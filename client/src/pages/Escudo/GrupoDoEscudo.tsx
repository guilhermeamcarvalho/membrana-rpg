// Grupo no Escudo do mestre (RF-61): PV e PD de cada personagem do caso, só para ler. O ajuste
// continua na mesa (painel Grupo) e na ficha; o Escudo acompanha ao vivo.
import type { PersonagemNoEscudo } from '@membrana/shared';
import { ResourceBar } from '../../ui/index.ts';

export function GrupoDoEscudo({ grupo }: { grupo: readonly PersonagemNoEscudo[] }) {
  if (grupo.length === 0) {
    return <p className="small muted">Nenhum personagem no caso ainda.</p>;
  }
  return (
    <ul className="escudo-grupo">
      {grupo.map((p) => (
        <li key={p.id} className="escudo-grupo-item" aria-label={p.nome}>
          <b className="small escudo-grupo-nome" title={p.nome}>
            {p.nome}
          </b>
          <ResourceBar kind="pv" value={p.pv} max={p.pvMax} />
          <ResourceBar kind="pd" value={p.pd} max={p.pdMax} />
        </li>
      ))}
    </ul>
  );
}
