// Painel esquerdo da mesa (#75 e #73), dividido por papel e em abas. O jogador tem Ficha (o cartão
// do personagem em uso, CartaoDoPersonagem.tsx, e as ações da cena), Itens (Inventario.tsx) e Ordem;
// o mestre, Fichas (todas as fichas e as ameaças do Escudo, FichasDoMestre.tsx, e a cena), NPCs
// (criar os NPCs do caso e pô-los no mapa, AbaNpcs.tsx) e Ordem.
// A Ordem (OrdemDaRodada.tsx) é a iniciativa no combate e quem está na mesa fora dele: quando o
// combate começa, a aba abre sozinha. No celular, a gaveta da ficha mostra tudo empilhado, sem abas
// (os itens de lá ficam na gaveta de Pistas).
import { useId, useState, type RefObject } from 'react';
import { Link } from 'react-router';
import {
  type BlocoDoEscudo,
  type CampanhaDetalhe,
  type EstadoDaCena,
  type ComandoDaMesa,
  type EstadoDoCombate,
  type Membro,
  type Papel,
  type PersonagemNaMesa,
  type PresencaNaMesa,
  type RespostaDoComando,
  type VisaoDaMesa,
} from '@membrana/shared';
import { linkDaCampanha, EM_NOVA_GUIA } from '../../casos/formatos.ts';
import { Icon, TabPanel, Tabs } from '../../ui/index.ts';
import { AbaItens, type MiraDeArmaPedido, type MiraDeItemPedido } from '../Inventario.tsx';
import { AcoesDaCenaDoJogador, CenaDoMestre } from './AcoesDaCena.tsx';
import { CartaoDoPersonagem } from './CartaoDoPersonagem.tsx';
import { AbaNpcs } from './AbaNpcs.tsx';
import type { Ponto } from '../camera.ts';
import { divisaoDoGrupo } from '../divisaoDoGrupo.ts';
import { FichasDoMestre } from './FichasDoMestre.tsx';
import { OrdemDaRodada } from './OrdemDaRodada.tsx';

export interface PainelEsquerdoProps {
  campanhaId?: string;
  caso?: CampanhaDetalhe | null | undefined;
  papel: Papel;
  meuPersonagemId: string | null;
  versaoPersonagens: Readonly<Record<string, number>>;
  combate?: EstadoDoCombate | null;
  /** Recapitular e Compartilhar da cena (RF-34). */
  cena?: EstadoDaCena | null | undefined;
  meuId?: string;
  membros: readonly Membro[];
  personagens: readonly PersonagemNaMesa[];
  online: readonly PresencaNaMesa[];
  /** As ameaças e NPCs do Escudo (só para o mestre), para a aba dele. */
  ameacas?: readonly BlocoDoEscudo[];
  /** Grava um NPC no Escudo (a aba NPCs do mestre); sem ela, a aba não aparece. */
  aoSalvarNpc?: (npc: BlocoDoEscudo) => Promise<string | null>;
  /** O meio da tela, em pixels do mapa: onde o NPC posto pela aba aparece. */
  centroRef?: RefObject<Ponto | null>;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  aoAbrirDadosAvulsos: () => void;
  aoAbrirTestesDaFicha: () => void;
  /** Os nomes das cenas do caso: o painel Grupo do mestre diz onde cada um está (issue 233). */
  nomesDasCenas?: Readonly<Record<string, string>>;
  /** Para a aba Itens do jogador. Sem ela (ou com `abas` desligado), o painel fica sem a aba. */
  visao?: VisaoDaMesa;
  /** Falso no celular: tudo empilhado, como antes. */
  abas?: boolean;
  /** Sobe quando alguém pede a aba Ordem (a pílula do combate no topo): ela vem para a frente. */
  pedidoDaOrdem?: number;
  /** Os controles do combate que abrem janelas no topo da mesa (ataque e confirmação de encerrar). */
  aoAtacar?: () => void;
  aoEncerrarCombate?: () => void;
  aoMirarItem?: (pedido: MiraDeItemPedido) => void;
  aoMirarArma?: (pedido: MiraDeArmaPedido) => void;
}

type AbaEsquerda = 'ficha' | 'itens' | 'npcs' | 'ordem';

/** O lado do jogador: o personagem em uso ou o convite para escolher um. */
function PainelDoJogador({
  caso,
  meuPersonagemId,
  versaoPersonagens,
  enviar,
  aoAbrirDadosAvulsos,
  aoAbrirTestesDaFicha,
}: Pick<
  PainelEsquerdoProps,
  | 'caso'
  | 'meuPersonagemId'
  | 'versaoPersonagens'
  | 'enviar'
  | 'aoAbrirDadosAvulsos'
  | 'aoAbrirTestesDaFicha'
>) {
  if (!meuPersonagemId) {
    return (
      <p className="small muted">
        Escolha um personagem em <Link to="/personagens">Personagens</Link> para ver PV, PD e testes
        rápidos aqui.
      </p>
    );
  }
  return (
    <CartaoDoPersonagem
      key={meuPersonagemId}
      personagemId={meuPersonagemId}
      versao={versaoPersonagens[meuPersonagemId] ?? 0}
      caso={caso}
      enviar={enviar}
      aoAbrirDadosAvulsos={aoAbrirDadosAvulsos}
      aoAbrirTestesDaFicha={aoAbrirTestesDaFicha}
    />
  );
}

export function Jogador({
  campanhaId,
  caso = null,
  papel,
  meuPersonagemId,
  versaoPersonagens,
  combate = null,
  cena = null,
  meuId = '',
  membros,
  personagens,
  online,
  ameacas = [],
  aoSalvarNpc,
  centroRef,
  enviar,
  aoAbrirDadosAvulsos,
  aoAbrirTestesDaFicha,
  nomesDasCenas,
  visao,
  abas = true,
  pedidoDaOrdem = 0,
  aoAtacar,
  aoEncerrarCombate,
  aoMirarItem,
  aoMirarArma,
}: PainelEsquerdoProps) {
  const idAbas = useId();
  const [aba, setAba] = useState<AbaEsquerda>(combate?.ativo ? 'ordem' : 'ficha');
  // O combate começou: a ordem de iniciativa vem para a frente.
  const emCombate = Boolean(combate?.ativo);
  const [combateVisto, setCombateVisto] = useState(emCombate);
  if (emCombate !== combateVisto) {
    setCombateVisto(emCombate);
    if (emCombate) setAba('ordem');
  }
  const [pedidoVisto, setPedidoVisto] = useState(pedidoDaOrdem);
  if (pedidoDaOrdem !== pedidoVisto) {
    setPedidoVisto(pedidoDaOrdem);
    setAba('ordem');
  }
  const mestre = papel === 'mestre';
  const comItens = !mestre && visao !== undefined;
  const npcs =
    mestre && campanhaId && visao && aoSalvarNpc ? (
      <AbaNpcs
        campanhaId={campanhaId}
        visao={visao}
        npcs={ameacas}
        aoSalvar={aoSalvarNpc}
        enviar={enviar}
        centroRef={centroRef}
      />
    ) : null;

  const ficha = (
    <>
      {mestre ? (
        <FichasDoMestre
          caso={caso}
          membros={membros}
          personagens={personagens}
          online={online}
          versaoPersonagens={versaoPersonagens}
          ameacas={ameacas}
          enviar={enviar}
          aoAbrirDadosAvulsos={aoAbrirDadosAvulsos}
          aoAbrirTestesDaFicha={aoAbrirTestesDaFicha}
          divisao={visao && divisaoDoGrupo(visao, membros, nomesDasCenas ?? {})}
        />
      ) : (
        <PainelDoJogador
          caso={caso}
          meuPersonagemId={meuPersonagemId}
          versaoPersonagens={versaoPersonagens}
          enviar={enviar}
          aoAbrirDadosAvulsos={aoAbrirDadosAvulsos}
          aoAbrirTestesDaFicha={aoAbrirTestesDaFicha}
        />
      )}

      {mestre ? (
        <CenaDoMestre cena={cena} personagens={personagens} enviar={enviar} />
      ) : (
        meuPersonagemId && (
          <AcoesDaCenaDoJogador
            cena={cena}
            personagens={personagens}
            meuPersonagemId={meuPersonagemId}
            enviar={enviar}
          />
        )
      )}
    </>
  );
  const ordem = (
    <OrdemDaRodada
      {...(campanhaId && { campanhaId })}
      papel={papel}
      membros={membros}
      personagens={personagens}
      online={online}
      combate={combate}
      meuId={meuId}
      meuPersonagemId={meuPersonagemId}
      enviar={enviar}
      {...(aoAtacar && { aoAtacar })}
      {...(aoEncerrarCombate && { aoEncerrar: aoEncerrarCombate })}
    />
  );
  const linkDoEscudo = campanhaId && mestre && (
    <Link
      className="btn sm mesa-link-painel"
      to={linkDaCampanha(campanhaId, 'escudo')}
      {...EM_NOVA_GUIA}
    >
      <Icon name="shield" size="sm" />
      Escudo do mestre
    </Link>
  );

  if (!abas) {
    return (
      <div className="col jogador-painel">
        {ficha}
        {npcs && <div className="mesa-bloco">{npcs}</div>}
        <div className="mesa-bloco">{ordem}</div>
        {linkDoEscudo}
      </div>
    );
  }

  const atual = (aba === 'itens' && !comItens) || (aba === 'npcs' && !npcs) ? 'ficha' : aba;
  return (
    <div className="col jogador-painel">
      <div className="jogador-abas">
        <Tabs
          idBase={idAbas}
          label={mestre ? 'Fichas, NPCs e ordem' : 'Ficha, itens e ordem'}
          dense
          value={atual}
          onChange={setAba}
          items={[
            { id: 'ficha', label: mestre ? 'Fichas' : 'Ficha' },
            ...(comItens ? [{ id: 'itens' as const, label: 'Itens' }] : []),
            ...(npcs ? [{ id: 'npcs' as const, label: 'NPCs' }] : []),
            { id: 'ordem', label: emCombate ? 'Ordem' : 'Na mesa' },
          ]}
        />
      </div>
      <TabPanel idBase={idAbas} id={atual} className="col jogador-aba">
        {atual === 'ficha' && (
          <>
            {ficha}
            {linkDoEscudo}
          </>
        )}
        {atual === 'itens' && visao && (
          <AbaItens
            personagemId={meuPersonagemId}
            versao={meuPersonagemId ? (versaoPersonagens[meuPersonagemId] ?? 0) : 0}
            mesa={{
              visao,
              meuId,
              personagens,
              online,
              versoes: versaoPersonagens,
              enviar,
              ...(aoMirarItem && { aoMirarItem }),
              ...(aoMirarArma && { aoMirarArma }),
            }}
          />
        )}
        {atual === 'npcs' && npcs}
        {atual === 'ordem' && ordem}
      </TabPanel>
    </div>
  );
}
