// Painel esquerdo da mesa (#75 e #73), dividido por papel. O jogador vê o cartão do personagem em
// uso (CartaoDoPersonagem.tsx); o mestre, o resumo do grupo (Grupo.tsx) e o atalho para o Escudo.
// Os dois veem a Ordem da rodada (OrdemDaRodada.tsx).
import { Link } from 'react-router';
import {
  DT_PADRAO,
  type CampanhaDetalhe,
  type ComandoDaMesa,
  type EstadoDaRodada,
  type EstadoDoCombate,
  type Membro,
  type Papel,
  type PersonagemNaMesa,
  type PresencaNaMesa,
  type RespostaDoComando,
} from '@membrana/shared';
import { linkDaCampanha } from '../../casos/formatos.ts';
import { Button, Icon } from '../../ui/index.ts';
import { CartaoDoPersonagem } from './CartaoDoPersonagem.tsx';
import { Grupo } from './Grupo.tsx';
import { OrdemDaRodada } from './OrdemDaRodada.tsx';

export interface PainelEsquerdoProps {
  campanhaId?: string;
  caso?: CampanhaDetalhe | null | undefined;
  papel: Papel;
  meuPersonagemId: string | null;
  versaoPersonagens: Readonly<Record<string, number>>;
  dtPadrao?: number | undefined;
  rodadas: boolean;
  rodada: EstadoDaRodada;
  combate?: EstadoDoCombate | null;
  meuId?: string;
  membros: readonly Membro[];
  personagens: readonly PersonagemNaMesa[];
  online: readonly PresencaNaMesa[];
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  aoAbrirDadosAvulsos: () => void;
}

/** O lado do jogador: o personagem em uso ou o convite para escolher um. */
function PainelDoJogador({
  caso,
  meuPersonagemId,
  versaoPersonagens,
  dtPadrao,
  enviar,
  aoAbrirDadosAvulsos,
}: Pick<
  PainelEsquerdoProps,
  'caso' | 'meuPersonagemId' | 'versaoPersonagens' | 'enviar' | 'aoAbrirDadosAvulsos'
> & { dtPadrao: number }) {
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
      dtPadrao={dtPadrao}
      enviar={enviar}
      aoAbrirDadosAvulsos={aoAbrirDadosAvulsos}
    />
  );
}

/** O lado do mestre: rolagem secreta e o resumo do grupo. */
function PainelDoMestre({
  membros,
  personagens,
  online,
  versaoPersonagens,
  dtPadrao,
  enviar,
  aoAbrirDadosAvulsos,
}: Pick<
  PainelEsquerdoProps,
  'membros' | 'personagens' | 'online' | 'versaoPersonagens' | 'enviar' | 'aoAbrirDadosAvulsos'
> & { dtPadrao: number }) {
  return (
    <div className="col jogador-secao" style={{ gap: 10 }}>
      <Button
        size="sm"
        className="mesa-btn-secundario"
        icon={<Icon name="dice" size="sm" />}
        onClick={aoAbrirDadosAvulsos}
      >
        Rolagem secreta ou testes
      </Button>
      <Grupo
        membros={membros}
        personagens={personagens}
        online={online.map((o) => o.id)}
        versaoPersonagens={versaoPersonagens}
        dtPadrao={dtPadrao}
        enviar={enviar}
      />
    </div>
  );
}

export function Jogador({
  campanhaId,
  caso = null,
  papel,
  meuPersonagemId,
  versaoPersonagens,
  dtPadrao = DT_PADRAO,
  rodadas,
  rodada,
  combate = null,
  meuId = '',
  membros,
  personagens,
  online,
  enviar,
  aoAbrirDadosAvulsos,
}: PainelEsquerdoProps) {
  return (
    <div className="col jogador-painel">
      {papel === 'jogador' ? (
        <PainelDoJogador
          caso={caso}
          meuPersonagemId={meuPersonagemId}
          versaoPersonagens={versaoPersonagens}
          dtPadrao={dtPadrao}
          enviar={enviar}
          aoAbrirDadosAvulsos={aoAbrirDadosAvulsos}
        />
      ) : (
        <PainelDoMestre
          membros={membros}
          personagens={personagens}
          online={online}
          versaoPersonagens={versaoPersonagens}
          dtPadrao={dtPadrao}
          enviar={enviar}
          aoAbrirDadosAvulsos={aoAbrirDadosAvulsos}
        />
      )}

      <hr className="hr" />

      <OrdemDaRodada
        {...(campanhaId && { campanhaId })}
        papel={papel}
        membros={membros}
        personagens={personagens}
        online={online}
        rodada={rodada}
        rodadas={rodadas}
        combate={combate}
        meuId={meuId}
        meuPersonagemId={meuPersonagemId}
        enviar={enviar}
      />

      {campanhaId && papel === 'mestre' && (
        <Link className="btn sm mesa-link-painel" to={linkDaCampanha(campanhaId, 'escudo')}>
          <Icon name="shield" size="sm" />
          Escudo do mestre
        </Link>
      )}
    </div>
  );
}
