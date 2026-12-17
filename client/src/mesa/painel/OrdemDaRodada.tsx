// Ordem da rodada no painel esquerdo da mesa (#73), para o mestre e para o jogador. Rodadas só
// existem no combate: lá, é a ordem de iniciativa e o lugar de todos os controles do combate (o topo
// da mesa só mostra o status). No alto, a rodada e o modo de automação; logo abaixo, Anterior e
// Próximo; no rodapé fixo, Adicionar e Encerrar combate. Só o card da vez fica aberto (PV e PD com
// ajuste, o que o turno já gastou e "Atacar"); os outros ficam recolhidos em uma linha, com as barras
// finas, e abrem com um clique. O mestre reordena arrastando a alça ⋮⋮ e tem o resto no "⋯" do card.
// Quem está a 0 PV morrendo (v1.2) não perde a vez: no card dele, "Lutar pela vida" rola o Vigor
// DT 7, e a etiqueta conta os sucessos e as falhas; o mestre estabiliza pelo "⋯".
// As condições (issue 237) ficam numa linha de etiquetas, com quanto falta na dica; o mestre aplica
// pelo "Condições…" do ⋯. No assistido, o dano de fim de rodada espera o mestre logo abaixo do topo.
// Logo abaixo, os rituais ativos (Cap. 6): sustentar, encerrar e a Disciplina de quem sofreu dano.
// Fora do combate, a mesa é livre e o painel só mostra quem está nela e, sem jogadores, o convite.
import { useState, type DragEvent } from 'react';
import {
  avisosDoTurno,
  MODOS_DE_AUTOMACAO,
  type ComandoDaMesa,
  type EstadoDoCombate,
  type Membro,
  type ModoDeAutomacao,
  type Papel,
  type ParticipanteDoCombate,
  type PersonagemNaMesa,
  type PresencaNaMesa,
  type RespostaDoComando,
} from '@membrana/shared';
import { pedir } from '../../auth/api.ts';
import { iniciais, linkDoConvite } from '../../casos/formatos.ts';
import { primeiroNome, TOM_DO_PERFIL } from '../../personagens/formatos.ts';
import {
  Avatar,
  Button,
  cx,
  Icon,
  Input,
  Select,
  useConfirmacao,
  useToast,
} from '../../ui/index.ts';
import { ehMeu, ModalLutaPelaVida, NOMES_DOS_MODOS, podeAtacarNaVez } from '../Ataque.tsx';
import { MenuSuspenso, type ItemDoMenuSuspenso } from '../MenuSuspenso.tsx';
import { ehMinhaVez, quadradosDoTurno, resumoDoTurno, turnoAtual } from '../turno.ts';
import {
  DanoDeFimDeRodadaPendente,
  EtiquetaDaCondicao,
  ModalCondicoes,
} from './CondicoesNoCombate.tsx';
import { RituaisAtivosNoCombate } from '../RituaisAtivos.tsx';
import { VidaNoCombate } from './VidaNoCombate.tsx';

export interface OrdemDaRodadaProps {
  membros: readonly Membro[];
  personagens: readonly PersonagemNaMesa[];
  online: readonly PresencaNaMesa[];
  combate?: EstadoDoCombate | null;
  meuId?: string;
  meuPersonagemId?: string | null;
  enviar?: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
  /** "Atacar" no card da vez: abre a janela de ataque (que mora no topo da mesa). */
  aoAtacar?: () => void;
  /** "Encerrar combate" no rodapé: abre a confirmação. */
  aoEncerrar?: () => void;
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
  aoAtacar,
  aoEncerrar,
}: OrdemDaRodadaProps & { campanhaId?: string; papel?: Papel }) {
  const avisos = useToast();
  const { confirmar, janela } = useConfirmacao();
  const [copiando, setCopiando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [adicionando, setAdicionando] = useState(false);
  const [novoNome, setNovoNome] = useState('');
  const [novaInic, setNovaInic] = useState('10');
  // Cards abertos ou fechados à mão; sem escolha, só o da vez fica aberto. Na vez seguinte, recomeça.
  const [abertos, setAbertos] = useState<Readonly<Record<string, boolean>>>({});
  const vez = combate ? `${String(combate.rodada)}:${String(combate.turnoIndex)}` : '';
  const [vezVista, setVezVista] = useState(vez);
  if (vez !== vezVista) {
    setVezVista(vez);
    setAbertos({});
  }
  // O arrasto da alça ⋮⋮: quem está sendo arrastado e sobre quem está.
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  // Quem está rolando o Vigor da luta pela vida.
  const [lutando, setLutando] = useState<string | null>(null);
  // De quem o mestre está mexendo nas condições.
  const [condicionando, setCondicionando] = useState<string | null>(null);

  async function cmdCombate(comando: ComandoDaMesa) {
    if (!enviar) return;
    const r = await enviar(comando);
    if (!r.ok) avisos.show({ type: 'err', title: 'Ação de combate recusada', text: r.motivo });
  }

  if (combate?.ativo) {
    const mestre = papel === 'mestre';
    const meuTurno = !mestre && ehMinhaVez(combate, meuId, meuPersonagemId);
    const turno = turnoAtual(combate);
    const resumo = resumoDoTurno(
      turno,
      quadradosDoTurno(combate, combate.participantes[combate.turnoIndex]),
    );
    const modo: ModoDeAutomacao = combate.modoAutomacao ?? 'assistido';
    const podeAtacar =
      aoAtacar !== undefined && podeAtacarNaVez(combate, mestre, meuId, meuPersonagemId);

    function mover(index: number, delta: number) {
      if (!combate) return;
      const destino = index + delta;
      if (delta === 0 || destino < 0 || destino >= combate.participantes.length) return;
      const ids = combate.participantes.map((p) => p.id);
      const [item] = ids.splice(index, 1);
      if (item) ids.splice(destino, 0, item);
      void cmdCombate({ type: 'combat.reorder', ordem: ids });
    }

    function soltarEm(destino: number) {
      const origem = combate?.participantes.findIndex((p) => p.id === arrastando) ?? -1;
      setArrastando(null);
      setSobre(null);
      if (origem >= 0) mover(origem, destino - origem);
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

    // A luta pela vida, no menu do mestre: Medicina DT 10 de um aliado a qualquer hora; o Vigor
    // rolado fora do app, só na vez de quem morre.
    const acoesDaMorte = (p: ParticipanteDoCombate, ativo: boolean): ItemDoMenuSuspenso[] =>
      p.morrendo
        ? [
            {
              rotulo: 'Estabilizar (Medicina DT 10)',
              icone: 'check',
              aoEscolher: () => void cmdCombate({ type: 'combat.stabilize', participanteId: p.id }),
            },
            ...(ativo
              ? ([
                  {
                    rotulo: 'Vigor rolado na mão: passou',
                    aoEscolher: () =>
                      void cmdCombate({
                        type: 'combat.deathSave',
                        participanteId: p.id,
                        passou: true,
                      }),
                  },
                  {
                    rotulo: 'Vigor rolado na mão: falhou',
                    aoEscolher: () =>
                      void cmdCombate({
                        type: 'combat.deathSave',
                        participanteId: p.id,
                        passou: false,
                      }),
                  },
                ] satisfies ItemDoMenuSuspenso[])
              : []),
            { tipo: 'separador' },
          ]
        : [];

    const acoesDoCard = (p: ParticipanteDoCombate, idx: number): ItemDoMenuSuspenso[] => [
      ...acoesDaMorte(p, idx === combate.turnoIndex),
      {
        rotulo: 'Condições…',
        icone: 'flag',
        aoEscolher: () => {
          setCondicionando(p.id);
        },
      },
      {
        rotulo: p.oculto ? 'Mostrar aos jogadores' : 'Ocultar dos jogadores',
        icone: p.oculto ? 'eye' : 'eyeoff',
        aoEscolher: () =>
          void cmdCombate({ type: 'combat.updateParticipant', id: p.id, oculto: !p.oculto }),
      },
      {
        rotulo: p.incapacitado ? 'Reativar' : 'Marcar incapacitado',
        icone: 'shield',
        aoEscolher: () =>
          void cmdCombate({
            type: 'combat.updateParticipant',
            id: p.id,
            incapacitado: !p.incapacitado,
          }),
      },
      { tipo: 'separador' },
      // O arrasto é de mouse: pelo teclado (e no toque), sobe e desce por aqui.
      {
        rotulo: 'Subir na ordem',
        desligado: idx === 0,
        aoEscolher: () => {
          mover(idx, -1);
        },
      },
      {
        rotulo: 'Descer na ordem',
        desligado: idx === combate.participantes.length - 1,
        aoEscolher: () => {
          mover(idx, 1);
        },
      },
      { tipo: 'separador' },
      {
        rotulo: 'Remover do combate',
        icone: 'close',
        perigo: true,
        aoEscolher: () => {
          confirmar({
            titulo: `Remover ${p.nome} do combate?`,
            mensagem: `${p.nome} sai da ordem de iniciativa.`,
            rotulo: 'Remover',
            aoConfirmar: () => cmdCombate({ type: 'combat.removeParticipant', id: p.id }),
          });
        },
      },
    ];

    return (
      <div className="col jogador-secao ordem-combate">
        <div className="ordem-cabecalho">
          <span className="lab red">Rodada {combate.rodada}</span>
          {mestre && (
            <Select
              className="xs ordem-modo"
              aria-label="Automação do combate"
              title="Manual: tudo à mão. Assistido: o app rola e calcula, você aplica. Automático: aplica direto."
              value={modo}
              onChange={(e) => {
                void cmdCombate({
                  type: 'combat.setMode',
                  modo: e.target.value as ModoDeAutomacao,
                });
              }}
            >
              {MODOS_DE_AUTOMACAO.map((m) => (
                <option key={m} value={m}>
                  {NOMES_DOS_MODOS[m]}
                </option>
              ))}
            </Select>
          )}
        </div>

        {mestre && (
          <div className="row ordem-turnos">
            <Button
              size="sm"
              className="mesa-btn-secundario ordem-voltar"
              aria-label="Turno anterior"
              title="Turno anterior"
              onClick={() => void cmdCombate({ type: 'combat.prevTurn' })}
            >
              ←
            </Button>
            <Button
              size="sm"
              variant="primary"
              className="grow"
              title="Próximo turno (tecla ])"
              aria-keyshortcuts="]"
              onClick={() => void cmdCombate({ type: 'combat.nextTurn' })}
            >
              Próximo turno →
            </Button>
          </div>
        )}

        {meuTurno && (
          <div className="combate-meu-turno" role="status">
            <span className="small col">
              <b>É o seu turno!</b>
              <span className="muted">{resumo}</span>
              {avisosDoTurno(combate.participantes[combate.turnoIndex]?.condicoes ?? []).map(
                (aviso) => (
                  <span key={aviso} className="combate-aviso">
                    {aviso}
                  </span>
                ),
              )}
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

        {mestre && combate.danoContinuo && (
          <DanoDeFimDeRodadaPendente
            fila={combate.danoContinuo}
            enviar={(comando) => void cmdCombate(comando)}
          />
        )}

        {enviar && (
          <RituaisAtivosNoCombate
            combate={combate}
            mestre={mestre}
            meuId={meuId}
            meuPersonagemId={meuPersonagemId}
            enviar={enviar}
          />
        )}

        {janela}
        {condicionando !== null &&
          (() => {
            const quem = combate.participantes.find((p) => p.id === condicionando);
            return quem ? (
              <ModalCondicoes
                participante={quem}
                rodada={combate.rodada}
                aoSalvar={(comando) => void cmdCombate(comando)}
                aoFechar={() => {
                  setCondicionando(null);
                }}
              />
            ) : null;
          })()}
        {lutando !== null &&
          enviar &&
          (() => {
            const quem = combate.participantes.find((p) => p.id === lutando);
            return quem?.morrendo ? (
              <ModalLutaPelaVida
                participante={quem}
                enviar={enviar}
                aoFechar={() => {
                  setLutando(null);
                }}
              />
            ) : null;
          })()}
        <div className="ordem-lista" role="list" aria-label="Ordem de iniciativa">
          {combate.participantes.map((p, idx) => {
            const ativo = idx === combate.turnoIndex;
            const aberto = abertos[p.id] ?? ativo;
            // As etiquetas vão numa linha só delas: o nome nunca some atrás delas.
            const estado = [
              p.oculto ? 'Oculto' : '',
              p.morto ? 'Morto' : p.incapacitado && !p.morrendo ? 'Incapacitado' : '',
              // A carga da ficha (Cap. 3): anda menos, ou não sai do lugar.
              p.carga === 'sobrecarregado' ? 'Sobrecarregado' : '',
              p.carga === 'imobilizado' ? 'Carga demais' : '',
            ].filter(Boolean);
            const temEtiquetas =
              p.morrendo !== undefined || estado.length > 0 || p.condicoes.length > 0;
            // Na vez de quem morre: o dono ou o mestre rola o Vigor.
            const podeLutar =
              ativo && p.morrendo !== undefined && (mestre || ehMeu(p, meuId, meuPersonagemId));
            const abrir = () => {
              setAbertos((agora) => ({ ...agora, [p.id]: !aberto }));
            };
            return (
              <div
                key={p.id}
                role="listitem"
                aria-current={ativo ? 'true' : undefined}
                className={cx(
                  'combate-item',
                  ativo && 'on',
                  p.incapacitado && !p.morrendo && 'ausente',
                  p.morrendo && 'morrendo',
                  !aberto && 'recolhido',
                  arrastando === p.id && 'arrastando',
                  arrastando !== null && sobre === p.id && arrastando !== p.id && 'alvo',
                )}
                {...(mestre && {
                  onDragOver: (e: DragEvent) => {
                    if (arrastando === null) return;
                    e.preventDefault();
                    if (sobre !== p.id) setSobre(p.id);
                  },
                  onDrop: (e: DragEvent) => {
                    e.preventDefault();
                    soltarEm(idx);
                  },
                })}
              >
                {/* O cabeçalho do card é a alça do arrasto (do mestre): nada empurra a iniciativa. */}
                <div
                  className="combate-card-topo"
                  {...(mestre && {
                    draggable: true,
                    title: 'Arraste para mudar a ordem',
                    onDragStart: (e: DragEvent<HTMLDivElement>) => {
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', p.id);
                      const card = e.currentTarget.closest('.combate-item');
                      if (card) e.dataTransfer.setDragImage(card, 16, 16);
                      setArrastando(p.id);
                    },
                    onDragEnd: () => {
                      setArrastando(null);
                      setSobre(null);
                    },
                  })}
                >
                  <span className="combate-inic" title="Iniciativa">
                    {p.iniciativa}
                  </span>
                  <button
                    type="button"
                    className="combate-card-nome"
                    aria-expanded={aberto}
                    title={aberto ? 'Recolher' : 'Abrir os controles'}
                    onClick={abrir}
                  >
                    <b>{p.nome}</b>
                  </button>
                  {ativo && <span className="combate-vez">Turno</span>}
                  {mestre && (
                    <MenuSuspenso
                      rotulo={`Ações de ${p.nome}`}
                      rotuloDoBotao={`Ações de ${p.nome}`}
                      className="ghost combate-mais"
                      conteudo={<Icon name="more" size="sm" />}
                      titulo={p.nome}
                      itens={acoesDoCard(p, idx)}
                    />
                  )}
                </div>
                {temEtiquetas && (
                  <div className="combate-condicoes">
                    {p.morrendo && (
                      <span
                        className="combate-tag morrendo"
                        title="Lutando pela vida: 3 sucessos estabilizam, 3 falhas matam"
                      >
                        Morrendo · <span className="sucessos">{p.morrendo.sucessos}✓</span>{' '}
                        <span className="falhas">{p.morrendo.falhas}✗</span>
                      </span>
                    )}
                    {estado.map((e) => (
                      <span key={e} className="combate-tag">
                        {e}
                      </span>
                    ))}
                    {p.condicoes.map((id) => (
                      <EtiquetaDaCondicao
                        key={id}
                        id={id}
                        duracao={p.duracoes?.[id]}
                        rodada={combate.rodada}
                      />
                    ))}
                  </div>
                )}
                {aberto ? (
                  <div className="combate-vida">
                    <VidaNoCombate
                      participante={p}
                      mestre={mestre}
                      enviar={(comando) => void cmdCombate(comando)}
                    />
                    {podeLutar && (
                      <Button
                        size="sm"
                        variant="primary"
                        className="combate-lutar"
                        icon={<Icon name="shield" size="sm" />}
                        onClick={() => {
                          setLutando(p.id);
                        }}
                      >
                        Lutar pela vida · Vigor DT 7
                      </Button>
                    )}
                    {!podeLutar && ativo && (p.tipo === 'jogador' || podeAtacar) && (
                      <div className="combate-turno">
                        {/* O limite do turno só vale para jogadores: o mestre move os NPCs à vontade. */}
                        {p.tipo === 'jogador' ? (
                          <span className="small combate-resumo" title={resumo}>
                            <span className={cx(turno.acaoImportante && 'usada')}>
                              {turno.acaoImportante ? '✓ Ação usada' : 'Ação livre'}
                            </span>
                            {' · '}
                            {quadradosDoTurno(combate, p)} quad.
                          </span>
                        ) : (
                          <span />
                        )}
                        {podeAtacar && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="combate-atacar"
                            icon={<Icon name="sword" size="sm" />}
                            onClick={aoAtacar}
                          >
                            Atacar
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  // Recolhido, clicar nos valores também abre (o nome é o caminho pelo teclado).
                  <div className="combate-vida" onClick={abrir} role="presentation">
                    <VidaNoCombate
                      participante={p}
                      mestre={mestre}
                      compacta
                      enviar={(comando) => void cmdCombate(comando)}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {mestre && adicionando && (
          <div className="col combate-add-form" style={{ gap: 6 }}>
            <div className="row" style={{ gap: 6 }}>
              <Input
                placeholder="Nome do NPC…"
                aria-label="Nome do participante"
                value={novoNome}
                autoFocus
                onChange={(e) => {
                  setNovoNome(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') adicionarManual();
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

        {mestre && (
          <div className="ordem-rodape">
            <Button
              size="sm"
              variant="ghost"
              className="ordem-adicionar"
              icon={<Icon name="plus" size="sm" />}
              title="Adicionar participante ao combate"
              aria-expanded={adicionando}
              onClick={() => {
                setAdicionando((v) => !v);
              }}
            >
              Adicionar
            </Button>
            {aoEncerrar && (
              <Button
                size="sm"
                variant="ghost"
                className="ordem-encerrar"
                icon={<Icon name="flag" size="sm" />}
                aria-label="Encerrar combate"
                title="Encerrar combate"
                onClick={aoEncerrar}
              >
                Encerrar
              </Button>
            )}
          </div>
        )}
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
