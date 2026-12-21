// Painel direito da mesa: Chat, Registro, Pistas e, só para o mestre, Itens e Guia (o jogador tem
// os itens no painel esquerdo, junto da ficha). O mesmo conteúdo
// aparece fixo na lateral ou flutuando por cima (painel recolhido, tela estreita): antes eram duas
// cópias, e a flutuante tinha perdido a aba Guia do mestre.
import type { ReactNode } from 'react';
import type {
  CampanhaDetalhe,
  ComandoDaMesa,
  EventoDaMesa,
  PersonagemNaMesa,
  PistaNaMesa,
  PoiNaMesa,
  PresencaNaMesa,
  RespostaDoComando,
  VisaoDaMesa,
} from '@membrana/shared';
import { AbaPistasNaMesa } from '../../mesa/CartaoPista.tsx';
import { Chat } from '../../mesa/Chat.tsx';
import { AbaItens, type MiraDeArmaPedido, type MiraDeItemPedido } from '../../mesa/Inventario.tsx';
import { Guia } from '../../mesa/painel/Guia.tsx';
import { Registro } from '../../mesa/Registro.tsx';
import { cx, TabPanel, Tabs } from '../../ui/index.ts';

export type AbaLateral = 'chat' | 'registro' | 'pistas' | 'itens' | 'guia';

export interface PainelLateralProps {
  /** Fixo na lateral ou aberto por cima do mapa. */
  flutuante: boolean;
  /** O botão do canto: recolher (fixo) ou fechar (flutuante). */
  acao: ReactNode;
  idAbas: string;
  aba: AbaLateral;
  aoTrocarAba: (aba: AbaLateral) => void;
  novosNoChat: number;
  novosNoRegistro: number;
  campanhaId: string;
  visao: VisaoDaMesa;
  detalhe: CampanhaDetalhe | null;
  meuId: string;
  eventos: readonly EventoDaMesa[];
  personagens: readonly PersonagemNaMesa[];
  online?: readonly PresencaNaMesa[];
  nomesDePersonagens: Readonly<Record<string, string>>;
  versaoPersonagens: Readonly<Record<string, number>>;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  /** Os mapas do caso, para o atalho de um ponto para outro mapa (Guia). */
  mapasDoCaso: readonly { id: string; nome: string }[];
  aoFocarSala: (salaId: string) => void;
  aoAbrirPoi: (poiId: string) => void;
  aoAbrirPista: (pistaId: string) => void;
  aoEditarPista: (pistaId: string) => void;
  aoMirarItem?: (pedido: MiraDeItemPedido) => void;
  aoMirarArma?: (pedido: MiraDeArmaPedido) => void;
}

export function PainelLateral({
  flutuante,
  acao,
  idAbas,
  aba,
  aoTrocarAba,
  novosNoChat,
  novosNoRegistro,
  campanhaId,
  visao,
  detalhe,
  meuId,
  eventos,
  personagens,
  online,
  nomesDePersonagens,
  versaoPersonagens,
  enviar,
  mapasDoCaso,
  aoFocarSala,
  aoAbrirPoi,
  aoAbrirPista,
  aoEditarPista,
  aoMirarItem,
  aoMirarArma,
}: PainelLateralProps) {
  const mestre = visao.papel === 'mestre';
  const membros = detalhe?.membros ?? [];
  const meuPersonagem = detalhe?.meuPersonagem ?? null;
  return (
    <aside
      className={cx('pnl r mesa-lateral', flutuante && 'aberta')}
      aria-label="Chat e registros"
    >
      <div className="mesa-lateral-topo">
        <Tabs
          idBase={idAbas}
          label="Conversa e registro da sessão"
          dense
          value={aba}
          onChange={aoTrocarAba}
          items={[
            {
              id: 'chat',
              label: 'Chat',
              ...(novosNoChat > 0 && { count: novosNoChat, isNew: true }),
            },
            {
              id: 'registro',
              label: 'Registro',
              ...(novosNoRegistro > 0 && { count: novosNoRegistro, isNew: true }),
            },
            {
              id: 'pistas',
              label: 'Pistas',
              ...(visao.inventario.length > 0 && { count: visao.inventario.length }),
            },
            ...(mestre
              ? [
                  { id: 'itens' as const, label: 'Itens' },
                  { id: 'guia' as const, label: 'Guia' },
                ]
              : []),
          ]}
        />
        {acao}
      </div>
      <TabPanel idBase={idAbas} id={aba} className="mesa-aba-corpo">
        {aba === 'chat' && (
          <Chat
            eventos={eventos}
            meuId={meuId}
            papel={visao.papel}
            membros={membros}
            personagens={personagens}
            meuPersonagemNome={meuPersonagem?.nome ?? null}
            enviar={enviar}
          />
        )}
        {aba === 'registro' && (
          <Registro
            eventos={eventos}
            papel={visao.papel}
            membros={membros}
            personagens={personagens}
            enviar={enviar}
          />
        )}
        {aba === 'pistas' && (
          <AbaPistasNaMesa
            inventario={visao.inventario}
            papel={visao.papel}
            meuPersonagemId={meuPersonagem?.id ?? null}
            nomesDePersonagens={nomesDePersonagens}
            enviar={enviar}
          />
        )}
        {mestre && aba === 'itens' && (
          <AbaItens
            personagemId={null}
            versao={0}
            mesa={{
              visao,
              meuId,
              personagens,
              ...(online && { online }),
              versoes: versaoPersonagens,
              enviar,
              ...(aoMirarItem && { aoMirarItem }),
              ...(aoMirarArma && { aoMirarArma }),
            }}
          />
        )}
        {mestre && aba === 'guia' && (
          <Guia
            campanhaId={campanhaId}
            salas={visao.salas ?? []}
            pois={visao.pois.filter((p): p is PoiNaMesa => 'contextoMestre' in p)}
            pistas={visao.pistas.filter((p): p is PistaNaMesa => 'notaMestre' in p)}
            inventario={visao.inventario}
            nomesDePersonagens={nomesDePersonagens}
            enviar={enviar}
            mapas={mapasDoCaso}
            aoFocarSala={aoFocarSala}
            aoAbrirPoi={aoAbrirPoi}
            aoAbrirPista={aoAbrirPista}
            aoEditarPista={aoEditarPista}
          />
        )}
      </TabPanel>
    </aside>
  );
}
