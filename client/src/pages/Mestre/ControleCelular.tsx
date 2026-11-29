// Aba Controle do mestre no celular (#98): controla a sessão sem desenhar — encerrar rodada,
// pedir teste, grupo com ajuste rápido, trilha, NPCs (ocultar/mostrar) e pistas (revelar/revogar),
// com aviso fixo de que névoa, salas, props e mapa ficam no computador.
import { Link } from 'react-router';
import type {
  ComandoDaMesa,
  EstadoDaRodada,
  ItemDoInventario,
  Membro,
  PersonagemNaMesa,
  PistaNaMesa,
  PresencaNaMesa,
  RespostaDoComando,
  TokenNaMesa,
  TrilhaTocando,
} from '@membrana/shared';
import { linkDaCampanha } from '../../casos/formatos.ts';
import { Grupo } from '../../mesa/painel/Grupo.tsx';
import { Button, Icon, Note, useToast } from '../../ui/index.ts';

export interface ControleCelularProps {
  campanhaId: string;
  rodada: EstadoDaRodada;
  trilha: TrilhaTocando | null;
  tokens: readonly TokenNaMesa[];
  pistas: readonly PistaNaMesa[];
  inventario: readonly ItemDoInventario[];
  membros: readonly Membro[];
  personagens: readonly PersonagemNaMesa[];
  online: readonly PresencaNaMesa[];
  versaoPersonagens: Readonly<Record<string, number>>;
  dtPadrao?: number;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}

export function ControleCelular({
  campanhaId,
  rodada,
  trilha,
  tokens,
  pistas,
  inventario,
  membros,
  personagens,
  online,
  versaoPersonagens,
  dtPadrao,
  enviar,
}: ControleCelularProps) {
  const avisos = useToast();
  const npcs = tokens.filter((t) => t.donoId === null);

  async function executar(comando: ComandoDaMesa, erroTitulo: string) {
    const r = await enviar(comando);
    if (!r.ok) avisos.show({ type: 'err', title: erroTitulo, text: r.motivo });
  }

  return (
    <div className="col mestre-controle-celular" style={{ gap: 12, padding: '8px 12px 20px' }}>
      <Note role="note">Névoa, salas, props e mapa só no computador.</Note>

      {/* Rodada e Trilha */}
      <section className="col" aria-label="Rodada e trilha" style={{ gap: 8 }}>
        <div className="row between" style={{ alignItems: 'center' }}>
          <span className="lab">Rodada {rodada.numero}</span>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => void executar({ type: 'round.end' }, 'Não deu para encerrar a rodada')}
          >
            Encerrar rodada
          </Button>
        </div>

        <div
          className="row between"
          style={{
            padding: '6px 8px',
            borderRadius: 6,
            border: '1px solid var(--line-2)',
            background: 'var(--panel-2)',
            alignItems: 'center',
          }}
        >
          <span className="small muted">
            Trilha: <b>{trilha ? trilha.faixaId : 'Silêncio'}</b>
          </span>
          {trilha && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void executar({ type: 'audio.stop' }, 'Não deu para parar a trilha')}
            >
              Parar
            </Button>
          )}
        </div>
      </section>

      <hr className="hr" />

      {/* Grupo, testes em grupo, dano emocional e descanso */}
      <Grupo
        membros={membros}
        personagens={personagens}
        online={online.map((o) => o.id)}
        versaoPersonagens={versaoPersonagens}
        {...(dtPadrao !== undefined && { dtPadrao })}
        enviar={enviar}
      />

      <hr className="hr" />

      {/* NPCs */}
      <section className="col" aria-label="NPCs no mapa" style={{ gap: 6 }}>
        <span className="lab">NPCs ({npcs.length})</span>
        {npcs.length === 0 ? (
          <p className="small muted">Nenhum NPC no mapa ativo.</p>
        ) : (
          <div className="col" style={{ gap: 4 }}>
            {npcs.map((npc) => (
              <div
                key={npc.id}
                className="row between"
                style={{
                  padding: '6px 8px',
                  borderRadius: 6,
                  border: '1px solid var(--line-2)',
                  background: 'var(--panel-2)',
                  alignItems: 'center',
                }}
              >
                <span className="small">
                  <b>{npc.nome}</b>{' '}
                  <span className="muted">· {npc.oculto ? 'oculto' : 'visível'}</span>
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    void executar(
                      { type: 'token.update', tokenId: npc.id, oculto: !npc.oculto },
                      'Não deu para atualizar o NPC',
                    )
                  }
                >
                  {npc.oculto ? 'Mostrar' : 'Ocultar'}
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      <hr className="hr" />

      {/* Pistas */}
      <section className="col" aria-label="Pistas no controle" style={{ gap: 6 }}>
        <span className="lab">Pistas ({pistas.length})</span>
        {pistas.length === 0 && inventario.length === 0 ? (
          <p className="small muted">Nenhuma pista cadastrada neste mapa.</p>
        ) : (
          <div className="col" style={{ gap: 4 }}>
            {pistas.map((pista) => (
              <div
                key={pista.id}
                className="row between"
                style={{
                  padding: '6px 8px',
                  borderRadius: 6,
                  border: '1px solid var(--line-2)',
                  background: 'var(--panel-2)',
                  alignItems: 'center',
                }}
              >
                <span className="small">
                  <b>{pista.titulo}</b>{' '}
                  <span className="muted">· {pista.visivel ? 'visível' : 'oculta'}</span>
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    void executar(
                      { type: 'clue.update', pistaId: pista.id, visivel: !pista.visivel },
                      'Não deu para alterar a pista',
                    )
                  }
                >
                  {pista.visivel ? 'Ocultar' : 'Revelar'}
                </Button>
              </div>
            ))}
            {inventario.map((item) => (
              <div
                key={`${item.pistaId}-${item.personagemId}`}
                className="row between"
                style={{
                  padding: '6px 8px',
                  borderRadius: 6,
                  border: '1px solid var(--line-2)',
                  background: 'var(--panel-2)',
                  alignItems: 'center',
                }}
              >
                <span className="small">
                  <b>{item.titulo}</b> <span className="muted">· com jogador</span>
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    void executar(
                      {
                        type: 'clue.revoke',
                        pistaId: item.pistaId,
                        personagemId: item.personagemId,
                      },
                      'Não deu para revogar a pista',
                    )
                  }
                >
                  Revogar
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      <Link className="btn sm mesa-link-painel" to={linkDaCampanha(campanhaId, 'escudo')}>
        <Icon name="shield" size="sm" />
        Abrir Escudo (acordeão)
      </Link>
    </div>
  );
}
