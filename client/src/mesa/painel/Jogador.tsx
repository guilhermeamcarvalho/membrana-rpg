// Painel esquerdo da mesa (#75 e #73), dividido por papel. O jogador vê o cartão do personagem em
// uso (CartaoDoPersonagem.tsx); o mestre, todas as fichas da mesa e as ameaças do Escudo
// (FichasDoMestre.tsx), além do atalho para o Escudo.
// Os dois veem a Ordem da rodada (OrdemDaRodada.tsx) e as ações da cena, Recapitular e
// Compartilhar (AcoesDaCena.tsx): o jogador pede, o mestre julga e começa outra cena.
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
} from '@membrana/shared';
import { linkDaCampanha } from '../../casos/formatos.ts';
import { Icon } from '../../ui/index.ts';
import { AcoesDaCenaDoJogador, CenaDoMestre } from './AcoesDaCena.tsx';
import { CartaoDoPersonagem } from './CartaoDoPersonagem.tsx';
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
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  aoAbrirDadosAvulsos: () => void;
  aoAbrirTestesDaFicha: () => void;
}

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
  enviar,
  aoAbrirDadosAvulsos,
  aoAbrirTestesDaFicha,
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
          aoAbrirTestesDaFicha={aoAbrirTestesDaFicha}
        />
      ) : (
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
        />
      )}

      {papel === 'mestre' ? (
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
