// A gaveta Pistas no celular (4.16, artboard Celular · 10b): Minhas, Do grupo e Itens. Em Minhas,
// cada pista que só você tem traz "Apresentar ao grupo". O mestre vê o inventário de todos, com
// os filtros de sempre.
import { useId, useState } from 'react';
import type { ComandoDaMesa, ItemDoInventario, Papel, RespostaDoComando } from '@membrana/shared';
import type { MesaDosItens } from '../Inventario.tsx';
import { AbaPistasNaMesa } from '../CartaoPista.tsx';
import { AbaItens } from '../Inventario.tsx';
import { Icon, TabPanel, Tabs } from '../../ui/index.ts';

type AbaDasPistas = 'minhas' | 'apresentadas' | 'itens';

export function PistasNoCelular({
  inventario,
  papel,
  meuPersonagemId,
  versaoDoPersonagem,
  nomesDePersonagens,
  enviar,
  mesa,
}: {
  inventario: readonly ItemDoInventario[];
  papel: Papel;
  meuPersonagemId: string | null;
  versaoDoPersonagem: number;
  nomesDePersonagens: Readonly<Record<string, string>>;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  /** Com ela, a aba Itens ganha os botões (usar, equipar, recarregar). */
  mesa?: MesaDosItens;
}) {
  const idAbas = useId();
  const [aba, setAba] = useState<AbaDasPistas>('minhas');

  if (papel === 'mestre') {
    return (
      <AbaPistasNaMesa
        inventario={inventario}
        papel={papel}
        meuPersonagemId={meuPersonagemId}
        nomesDePersonagens={nomesDePersonagens}
        enviar={enviar}
      />
    );
  }

  const minhas = inventario.filter((i) => i.personagemId === meuPersonagemId);
  const naoApresentadas = minhas.filter((i) => !i.apresentada).length;
  const doGrupo = inventario.filter((i) => i.apresentada).length;

  return (
    <div className="col mesa-pistas-celular">
      <Tabs
        idBase={idAbas}
        label="Pistas"
        value={aba}
        onChange={setAba}
        items={[
          {
            id: 'minhas',
            label: 'Minhas',
            ...(naoApresentadas > 0 && { count: naoApresentadas, isNew: true }),
          },
          { id: 'apresentadas', label: 'Do grupo', ...(doGrupo > 0 && { count: doGrupo }) },
          { id: 'itens', label: 'Itens' },
        ]}
      />
      <TabPanel idBase={idAbas} id={aba} className="col mesa-pistas-celular-corpo">
        {aba === 'itens' ? (
          <AbaItens
            personagemId={meuPersonagemId}
            versao={versaoDoPersonagem}
            {...(mesa && { mesa })}
          />
        ) : (
          <>
            <AbaPistasNaMesa
              inventario={inventario}
              papel={papel}
              meuPersonagemId={meuPersonagemId}
              nomesDePersonagens={nomesDePersonagens}
              enviar={enviar}
              filtroFixo={aba}
            />
            {aba === 'minhas' && naoApresentadas > 0 && (
              <p className="row small muted mesa-pistas-dica">
                <Icon name="info" size="sm" />
                Apresentar mostra a pista a todos e registra no Registro. Ela continua com você.
              </p>
            )}
          </>
        )}
      </TabPanel>
    </div>
  );
}
