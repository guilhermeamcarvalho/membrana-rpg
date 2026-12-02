// A gaveta Chat no celular (4.16): o chat e, numa segunda aba, o Registro da sessão. O campo de
// escrever fica no pé da gaveta; com o teclado aberto, a mesa encolhe até acima dele
// (useAlturaVisivel e o `interactive-widget` do index.html), e o campo continua à vista.
import { useId } from 'react';
import type {
  ComandoDaMesa,
  EventoDaMesa,
  Membro,
  Papel,
  PersonagemNaMesa,
  RespostaDoComando,
} from '@membrana/shared';
import { Chat } from '../Chat.tsx';
import { Registro } from '../Registro.tsx';
import { TabPanel, Tabs } from '../../ui/index.ts';

export type AbaDaConversa = 'chat' | 'registro';

export function ConversaNoCelular({
  aba,
  aoTrocarAba,
  novosNoRegistro,
  eventos,
  meuId,
  papel,
  membros,
  personagens,
  meuPersonagemNome,
  enviar,
}: {
  aba: AbaDaConversa;
  aoTrocarAba: (aba: AbaDaConversa) => void;
  novosNoRegistro: number;
  eventos: readonly EventoDaMesa[];
  meuId: string;
  papel: Papel;
  membros: readonly Membro[];
  personagens: readonly PersonagemNaMesa[];
  meuPersonagemNome: string | null;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}) {
  const idAbas = useId();
  return (
    <div className="col mesa-conversa-celular">
      <Tabs
        idBase={idAbas}
        label="Conversa e registro da sessão"
        dense
        value={aba}
        onChange={aoTrocarAba}
        items={[
          { id: 'chat', label: 'Chat' },
          {
            id: 'registro',
            label: 'Registro',
            ...(novosNoRegistro > 0 && { count: novosNoRegistro, isNew: true }),
          },
        ]}
      />
      <TabPanel idBase={idAbas} id={aba} className="mesa-aba-corpo">
        {aba === 'chat' ? (
          <Chat
            eventos={eventos}
            meuId={meuId}
            papel={papel}
            membros={membros}
            personagens={personagens}
            meuPersonagemNome={meuPersonagemNome}
            enviar={enviar}
          />
        ) : (
          <Registro
            eventos={eventos}
            papel={papel}
            membros={membros}
            personagens={personagens}
            enviar={enviar}
          />
        )}
      </TabPanel>
    </div>
  );
}
