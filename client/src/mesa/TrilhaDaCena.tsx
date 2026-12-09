// Trilha da cena no topo da mesa, só para o mestre (issue 229): Rua › Hospital › Necrotério. Clicar numa
// cena de cima troca a mesa para ela; se a cena ativa tem subcenas, dá para descer para uma delas.
import type { ComandoDaMesa, RespostaDoComando } from '@membrana/shared';
import { Select, useToast } from '../ui/index.ts';
import { caminhoDaCena, subcenasDe, type NoDeCena } from './cenas.ts';

export interface TrilhaDaCenaProps {
  cenas: readonly NoDeCena[];
  /** A cena que está na mesa. */
  mapaId: string;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}

export function TrilhaDaCena({ cenas, mapaId, enviar }: TrilhaDaCenaProps) {
  const avisos = useToast();
  const caminho = caminhoDaCena(cenas, mapaId);
  const subcenas = subcenasDe(cenas, mapaId);
  // Cena solta, sem pai nem subcenas: a trilha só repetiria o nome.
  if (caminho.length === 0 || (caminho.length === 1 && subcenas.length === 0)) return null;

  async function irPara(id: string) {
    const r = await enviar({ type: 'map.activate', mapaId: id });
    if (!r.ok) avisos.show({ type: 'err', title: 'Não deu para trocar a cena', text: r.motivo });
  }

  return (
    <nav className="mesa-trilha-cena" aria-label="Trilha da cena">
      <ol>
        {caminho.map((cena, i) => {
          const atual = i === caminho.length - 1;
          return (
            <li key={cena.id}>
              {atual ? (
                <span aria-current="location">{cena.nome}</span>
              ) : (
                <button
                  type="button"
                  title={`Ir para ${cena.nome}`}
                  onClick={() => void irPara(cena.id)}
                >
                  {cena.nome}
                </button>
              )}
            </li>
          );
        })}
        {subcenas.length > 0 && (
          <li>
            <Select
              className="xs"
              aria-label="Ir para uma subcena"
              value=""
              onChange={(e) => {
                if (e.target.value) void irPara(e.target.value);
              }}
            >
              <option value="">Subcenas…</option>
              {subcenas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </Select>
          </li>
        )}
      </ol>
    </nav>
  );
}
