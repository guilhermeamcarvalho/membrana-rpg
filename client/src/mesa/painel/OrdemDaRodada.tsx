// Ordem da rodada no painel esquerdo da mesa (#73), para o mestre e para o jogador. Rodadas só
// existem no combate: lá, é a ordem de iniciativa (o mestre reordena, acrescenta e tira
// participantes; todos veem de quem é a vez e o que ela já gastou no turno). Fora dele, a mesa é
// livre e o painel só mostra quem está nela e, sem jogadores, o convite.
import { useState } from 'react';
import {
  type ComandoDaMesa,
  type EstadoDoCombate,
  type Membro,
  type Papel,
  type ParticipanteDoCombate,
  type PersonagemNaMesa,
  type PresencaNaMesa,
  type RespostaDoComando,
} from '@membrana/shared';
import { pedir } from '../../auth/api.ts';
import { iniciais, linkDoConvite } from '../../casos/formatos.ts';
import { primeiroNome, TOM_DO_PERFIL } from '../../personagens/formatos.ts';
import { Avatar, Button, cx, Icon, Input, Tag, useConfirmacao, useToast } from '../../ui/index.ts';
import { ehMinhaVez, resumoDoTurno, turnoAtual } from '../turno.ts';
import { VidaNoCombate } from './VidaNoCombate.tsx';

export interface OrdemDaRodadaProps {
  membros: readonly Membro[];
  personagens: readonly PersonagemNaMesa[];
  online: readonly PresencaNaMesa[];
  combate?: EstadoDoCombate | null;
  meuId?: string;
  meuPersonagemId?: string | null;
  enviar?: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}

export function OrdemDaRodada({
  campanhaId,
  papel,
  membros,
  personagens,
  online,
  combate = null,
  meuId = '',
  meuPersonagemId = null,
  enviar,
}: OrdemDaRodadaProps & { campanhaId?: string; papel?: Papel }) {
  const avisos = useToast();
  const { confirmar, janela } = useConfirmacao();
  const [copiando, setCopiando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [adicionando, setAdicionando] = useState(false);
  const [novoNome, setNovoNome] = useState('');
  const [novaInic, setNovaInic] = useState('10');

  async function cmdCombate(comando: ComandoDaMesa) {
    if (!enviar) return;
    const r = await enviar(comando);
    if (!r.ok) avisos.show({ type: 'err', title: 'Ação de combate recusada', text: r.motivo });
  }

  if (combate?.ativo) {
    const mestre = papel === 'mestre';
    const meuTurno = !mestre && ehMinhaVez(combate, meuId, meuPersonagemId);
    const resumo = resumoDoTurno(turnoAtual(combate));
    // O ajuste mais novo é sempre o último do participante dele: dá para desfazer.
    const ultimoAjuste = mestre ? combate.ajustes?.at(-1) : undefined;
    const nomeDoUltimo = ultimoAjuste
      ? combate.participantes.find((p) => p.id === ultimoAjuste.participanteId)?.nome
      : undefined;

    function mover(index: number, delta: number) {
      if (!combate) return;
      const destino = index + delta;
      if (destino < 0 || destino >= combate.participantes.length) return;
      const ids = combate.participantes.map((p) => p.id);
      const [item] = ids.splice(index, 1);
      if (item) ids.splice(destino, 0, item);
      void cmdCombate({ type: 'combat.reorder', ordem: ids });
    }

    function adicionarManual() {
      const nome = novoNome.trim();
      if (!nome) return;
      const inic = Number(novaInic);
      const novo: ParticipanteDoCombate = {
        id: `npc:${Date.now().toString(36)}`,
        tipo: 'npc',
        nome,
        tokenId: null,
        donoId: null,
        personagemId: null,
        iniciativa: Number.isInteger(inic) ? inic : 10,
        oculto: false,
        incapacitado: false,
        condicoes: [],
      };
      void cmdCombate({ type: 'combat.addParticipant', participante: novo });
      setNovoNome('');
      setAdicionando(false);
    }

    return (
      <div className="col jogador-secao">
        <div className="row between">
          <span className="lab red">Iniciativa · Rodada {combate.rodada}</span>
          {mestre && (
            <button
              type="button"
              className="btn ghost sm"
              title="Adicionar participante ao combate"
              onClick={() => {
                setAdicionando((v) => !v);
              }}
            >
              <Icon name="plus" size="sm" />
            </button>
          )}
        </div>

        {mestre && (
          <div className="row" style={{ gap: 6 }}>
            <Button
              size="sm"
              className="grow mesa-btn-secundario"
              onClick={() => void cmdCombate({ type: 'combat.prevTurn' })}
            >
              ← Anterior
            </Button>
            <Button
              size="sm"
              variant="primary"
              className="grow"
              onClick={() => void cmdCombate({ type: 'combat.nextTurn' })}
            >
              Próximo →
            </Button>
          </div>
        )}

        {ultimoAjuste && (
          <Button
            size="sm"
            variant="ghost"
            icon={<Icon name="refresh" size="sm" />}
            title="Desfaz o último dano ou cura (e o que ele disparou sozinho)"
            onClick={() =>
              void cmdCombate({ type: 'combat.undoDamage', registroId: ultimoAjuste.id })
            }
          >
            Desfazer ajuste{nomeDoUltimo ? ` de ${nomeDoUltimo}` : ''}
          </Button>
        )}

        {meuTurno && (
          <div className="combate-meu-turno" role="status">
            <span className="small col">
              <b>É o seu turno!</b>
              <span className="muted">{resumo}</span>
            </span>
            <Button
              size="sm"
              variant="primary"
              onClick={() => void cmdCombate({ type: 'combat.finishTurn' })}
            >
              Encerrar turno
            </Button>
          </div>
        )}

        {mestre && adicionando && (
          <div className="col combate-add-form" style={{ gap: 6 }}>
            <div className="row" style={{ gap: 6 }}>
              <Input
                placeholder="Nome do NPC…"
                value={novoNome}
                onChange={(e) => {
                  setNovoNome(e.target.value);
                }}
              />
              <Input
                type="number"
                value={novaInic}
                style={{ width: 62 }}
                aria-label="Iniciativa"
                onChange={(e) => {
                  setNovaInic(e.target.value);
                }}
              />
            </div>
            <div className="row end" style={{ gap: 6 }}>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setAdicionando(false);
                }}
              >
                Cancelar
              </Button>
              <Button
                size="sm"
                variant="primary"
                onClick={adicionarManual}
                disabled={!novoNome.trim()}
              >
                Incluir
              </Button>
            </div>
          </div>
        )}

        {janela}
        <div className="list" role="list" aria-label="Ordem de iniciativa">
          {combate.participantes.map((p, idx) => {
            const ativo = idx === combate.turnoIndex;
            return (
              <div
                key={p.id}
                role="listitem"
                className={cx(
                  'li jogador-ordem-item combate-item',
                  ativo && 'on',
                  p.incapacitado && 'ausente',
                )}
              >
                <span className="combate-inic" title="Iniciativa">
                  {p.iniciativa}
                </span>
                <div className="col grow" style={{ gap: 2, minWidth: 0 }}>
                  <b className="small" style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {p.nome}
                  </b>
                  {(p.oculto || p.incapacitado || p.condicoes.length > 0) && (
                    <span className="small muted">
                      {[
                        p.oculto ? 'oculto' : '',
                        p.incapacitado ? 'incapacitado' : '',
                        ...p.condicoes,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  )}
                </div>
                {ativo && <Tag tone="red">Turno</Tag>}
                {mestre && (
                  <div className="row combate-acoes" style={{ gap: 2 }}>
                    <button
                      type="button"
                      className="btn ghost sm"
                      aria-label={`Subir ${p.nome}`}
                      disabled={idx === 0}
                      onClick={() => {
                        mover(idx, -1);
                      }}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="btn ghost sm"
                      aria-label={`Descer ${p.nome}`}
                      disabled={idx === combate.participantes.length - 1}
                      onClick={() => {
                        mover(idx, 1);
                      }}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="btn ghost sm"
                      title={p.oculto ? 'Mostrar aos jogadores' : 'Ocultar dos jogadores'}
                      onClick={() =>
                        void cmdCombate({
                          type: 'combat.updateParticipant',
                          id: p.id,
                          oculto: !p.oculto,
                        })
                      }
                    >
                      <Icon name={p.oculto ? 'eyeoff' : 'eye'} size="sm" />
                    </button>
                    <button
                      type="button"
                      className="btn ghost sm"
                      title={p.incapacitado ? 'Reativar' : 'Marcar incapacitado'}
                      onClick={() =>
                        void cmdCombate({
                          type: 'combat.updateParticipant',
                          id: p.id,
                          incapacitado: !p.incapacitado,
                        })
                      }
                    >
                      <Icon name="shield" size="sm" />
                    </button>
                    <button
                      type="button"
                      className="btn ghost sm"
                      aria-label={`Remover ${p.nome}`}
                      onClick={() => {
                        confirmar({
                          titulo: `Remover ${p.nome} do combate?`,
                          mensagem: `${p.nome} sai da ordem de iniciativa.`,
                          rotulo: 'Remover',
                          aoConfirmar: () =>
                            cmdCombate({ type: 'combat.removeParticipant', id: p.id }),
                        });
                      }}
                    >
                      <Icon name="close" size="sm" />
                    </button>
                  </div>
                )}
                {/* Linha própria, na largura toda: na coluna do nome, espremia tudo. */}
                <div className="combate-vida">
                  <VidaNoCombate
                    participante={p}
                    mestre={mestre}
                    enviar={(comando) => void cmdCombate(comando)}
                  />
                  {/* O limite do turno só vale para jogadores: o mestre move os NPCs à vontade. */}
                  {ativo && p.tipo === 'jogador' && <span className="small muted">{resumo}</span>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  async function copiarConvite() {
    if (!campanhaId || copiando) return;
    setCopiando(true);
    try {
      const r = await pedir<{ convite: { codigo: string } }>(
        `/api/campanhas/${encodeURIComponent(campanhaId)}/convites`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: '{}',
        },
      );
      // A página do convite é /c/:codigo (a mesma que o servidor e os Casos geram).
      const url = linkDoConvite(r.convite.codigo);
      if (typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(url);
      }
      setCopiado(true);
      avisos.show({ type: 'ok', title: 'Link de convite copiado', text: r.convite.codigo });
      setTimeout(() => {
        setCopiado(false);
      }, 2500);
    } catch {
      avisos.show({ type: 'err', title: 'Não foi possível gerar o convite' });
    } finally {
      setCopiando(false);
    }
  }

  const jogadores = membros.filter((m) => m.papel === 'jogador');
  if (jogadores.length === 0) {
    return (
      <div className="col jogador-secao">
        <span className="lab">Na mesa</span>
        <p className="small muted">Ninguém do grupo entrou ainda.</p>
        {campanhaId && papel === 'mestre' && (
          <Button
            size="sm"
            className="mesa-btn-secundario"
            icon={<Icon name={copiado ? 'check' : 'copy'} size="sm" />}
            loading={copiando}
            onClick={() => {
              void copiarConvite();
            }}
          >
            {copiado ? 'Link copiado!' : 'Copiar link de convite'}
          </Button>
        )}
      </div>
    );
  }

  const onlineIds = new Set(online.map((p) => p.id));
  const personagemPorDono = Object.fromEntries(personagens.map((p) => [p.donoId, p]));

  return (
    <div className="col jogador-secao">
      <div className="row between">
        <span className="lab">Na mesa</span>
        <span className="small muted">Ações livres</span>
      </div>
      <div className="list" role="list" aria-label="Quem está na mesa">
        {jogadores.map((j) => {
          const pers = personagemPorDono[j.id];
          const nome = pers ? primeiroNome(pers.nome) || pers.nome : j.nome;
          const tom = pers?.perfil ? TOM_DO_PERFIL[pers.perfil] : 'red';
          const presente = onlineIds.has(j.id);
          return (
            <div
              key={j.id}
              role="listitem"
              className={cx('li jogador-ordem-item', !presente && 'ausente')}
            >
              <Avatar initials={iniciais(nome) || '?'} name={nome} tone={tom} size="sm" />
              <b className="grow small">{nome}</b>
              <span className="small muted">{presente ? 'na mesa' : 'ausente'}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
