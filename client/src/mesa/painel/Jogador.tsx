// Painel esquerdo da mesa (#75 e #73), dividido por papel. O jogador vê o cartão do personagem em
// uso (CartaoDoPersonagem.tsx); o mestre, todas as fichas da mesa e as ameaças do Escudo
// (FichasDoMestre.tsx), além do atalho para o Escudo.
// Os dois veem a Ordem da rodada (OrdemDaRodada.tsx).
import { Link } from 'react-router';
import {
  DT_PADRAO,
  type BlocoDoEscudo,
  type CampanhaDetalhe,
  type ComandoDaMesa,
  type EstadoDoCombate,
  type Membro,
  type Papel,
  type PersonagemNaMesa,
  type PresencaNaMesa,
  type RespostaDoComando,
} from '@membrana/shared';
import { linkDaCampanha } from '../../casos/formatos.ts';
import { Icon } from '../../ui/index.ts';
import { CartaoDoPersonagem } from './CartaoDoPersonagem.tsx';
import { FichasDoMestre } from './FichasDoMestre.tsx';
import { OrdemDaRodada } from './OrdemDaRodada.tsx';

export interface PainelEsquerdoProps {
  campanhaId?: string;
  caso?: CampanhaDetalhe | null | undefined;
  papel: Papel;
  meuPersonagemId: string | null;
  versaoPersonagens: Readonly<Record<string, number>>;
  dtPadrao?: number | undefined;
  combate?: EstadoDoCombate | null;
  meuId?: string;
  membros: readonly Membro[];
  personagens: readonly PersonagemNaMesa[];
  online: readonly PresencaNaMesa[];
  /** As ameaças e NPCs do Escudo (só para o mestre), para a aba dele. */
  ameacas?: readonly BlocoDoEscudo[];
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  aoAbrirDadosAvulsos: () => void;
}

/** O lado do jogador: o personagem em uso ou o convite para escolher um. */
function PainelDoJogador({
  caso,
  meuPersonagemId,
  versaoPersonagens,
  enviar,
  aoAbrirDadosAvulsos,
}: Pick<
  PainelEsquerdoProps,
  'caso' | 'meuPersonagemId' | 'versaoPersonagens' | 'enviar' | 'aoAbrirDadosAvulsos'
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
    />
  );
}

export function Jogador({
  campanhaId,
  caso = null,
  papel,
  meuPersonagemId,
  versaoPersonagens,
  dtPadrao = DT_PADRAO,
  combate = null,
  meuId = '',
  membros,
  personagens,
  online,
  ameacas = [],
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
          enviar={enviar}
          aoAbrirDadosAvulsos={aoAbrirDadosAvulsos}
        />
      ) : (
        <FichasDoMestre
          caso={caso}
          membros={membros}
          personagens={personagens}
          online={online}
          versaoPersonagens={versaoPersonagens}
          dtPadrao={dtPadrao}
          ameacas={ameacas}
          enviar={enviar}
          aoAbrirDadosAvulsos={aoAbrirDadosAvulsos}
        />
      )}

      <div className="mesa-bloco">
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
        />
      </div>

      {campanhaId && papel === 'mestre' && (
        <Link className="btn sm mesa-link-painel" to={linkDaCampanha(campanhaId, 'escudo')}>
          <Icon name="shield" size="sm" />
          Escudo do mestre
        </Link>
      )}
    </div>
  );
}
