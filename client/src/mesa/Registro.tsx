// Aba Registro / Acontecimentos da mesa (#72, RF-45, RF-46, RF-74): mostra os marcos da sessão —
// testes e rolagens, pistas apresentadas ao grupo, mudanças de cena/rodada e de trilha — sem
// repetir conversa ou narração do chat, e com filtro por tipo.
import { useState } from 'react';
import {
  fatiar,
  NOMES_DAS_REACOES,
  TEXTO_DO_FIM,
  type EfeitoDaVida,
  type MudancaDeCondicao,
  nomeDaCondicao,
  nomeDaPericia,
  type ComandoDaMesa,
  type RespostaDoComando,
  type EventoDaMesa,
  type Membro,
  type Papel,
  type PersonagemNaMesa,
  type ResultadoDeIniciativa,
  type Veredito,
} from '@membrana/shared';
import {
  cx,
  EmptyState,
  Icon,
  Note,
  Paginacao,
  textoDaDt,
  textoDoTotal,
  textoDoVeredito,
  type NomeDoIcone,
} from '../ui/index.ts';
import { DefinirDt } from './DefinirDt.tsx';
import { textoDasRolagens, textoDoCalculo, textoDoDesfecho } from './textosDoAtaque.ts';
import { CampoBusca } from './CampoBusca.tsx';
import { CartaoItemCompartilhado } from './CartaoItemCompartilhado.tsx';
import { ImagemDaPista } from './ImagemDaPista.tsx';
import { SeloDaCena } from './GrupoDividido.tsx';
import { resumoDoUso, tituloDoUso } from './usosDeItens.ts';

/** Quantos acontecimentos cada página do registro mostra (a primeira é a dos mais novos). */
export const REGISTRO_POR_PAGINA = 20;

export type FiltroDoRegistro = 'todos' | 'testes' | 'pistas' | 'cenas' | 'trilha';

const FILTROS: { id: FiltroDoRegistro; rotulo: string }[] = [
  { id: 'todos', rotulo: 'Todos' },
  { id: 'testes', rotulo: 'Testes' },
  { id: 'pistas', rotulo: 'Pistas' },
  { id: 'cenas', rotulo: 'Cenas' },
  { id: 'trilha', rotulo: 'Trilha' },
];

export type ItemDeAcontecimento = Extract<
  EventoDaMesa,
  {
    type:
      | 'test.resolved'
      | 'dice.rolled'
      | 'poi.infoRevealed'
      | 'poi.lockChanged'
      | 'portal.lockChanged'
      | 'door.lockChanged'
      | 'clue.presented'
      | 'map.activated'
      | 'round.started'
      | 'combat.started'
      | 'combat.roundChanged'
      | 'combat.ended'
      | 'combat.vitalsChanged'
      | 'combat.vitalsUndone'
      | 'combat.conditionsChanged'
      | 'combat.attackResolved'
      | 'item.used'
      | 'item.shared'
      | 'item.transferred'
      | 'item.dropped'
      | 'item.pickedUp'
      | 'ritual.performed'
      | 'ritual.mishap'
      | 'ritual.ended'
      | 'power.used'
      | 'combat.initiativesRolled'
      | 'audio.changed'
      | 'session.started'
      | 'session.ended';
  }
>;

export function ehAcontecimento(evento: EventoDaMesa): evento is ItemDeAcontecimento {
  return (
    evento.type === 'test.resolved' ||
    evento.type === 'dice.rolled' ||
    evento.type === 'poi.infoRevealed' ||
    evento.type === 'poi.lockChanged' ||
    evento.type === 'portal.lockChanged' ||
    evento.type === 'door.lockChanged' ||
    evento.type === 'clue.presented' ||
    evento.type === 'map.activated' ||
    evento.type === 'round.started' ||
    evento.type === 'combat.started' ||
    evento.type === 'combat.roundChanged' ||
    evento.type === 'combat.ended' ||
    evento.type === 'combat.vitalsChanged' ||
    evento.type === 'combat.vitalsUndone' ||
    evento.type === 'combat.conditionsChanged' ||
    evento.type === 'combat.attackResolved' ||
    evento.type === 'item.used' ||
    evento.type === 'item.shared' ||
    evento.type === 'item.transferred' ||
    evento.type === 'item.dropped' ||
    evento.type === 'item.pickedUp' ||
    evento.type === 'ritual.performed' ||
    evento.type === 'ritual.mishap' ||
    evento.type === 'ritual.ended' ||
    evento.type === 'power.used' ||
    evento.type === 'combat.initiativesRolled' ||
    evento.type === 'audio.changed' ||
    evento.type === 'session.started' ||
    evento.type === 'session.ended'
  );
}

/** Filtra os acontecimentos da sessão (sem conversa/narração) e sem repetir `seq`. */
export function filtrarAcontecimentos(
  eventos: readonly EventoDaMesa[],
  filtro: FiltroDoRegistro = 'todos',
): ItemDeAcontecimento[] {
  const vistos = new Set<number>();
  const unicos: ItemDeAcontecimento[] = [];
  for (const evento of eventos) {
    if (!ehAcontecimento(evento) || vistos.has(evento.seq)) continue;
    vistos.add(evento.seq);
    unicos.push(evento);
  }
  if (filtro === 'todos') return unicos;
  return unicos.filter((e) => {
    switch (filtro) {
      case 'testes':
        return e.type === 'test.resolved' || e.type === 'dice.rolled';
      case 'pistas':
        return e.type === 'clue.presented' || e.type === 'poi.infoRevealed';
      case 'cenas':
        return (
          e.type === 'map.activated' ||
          e.type === 'round.started' ||
          e.type === 'combat.started' ||
          e.type === 'combat.roundChanged' ||
          e.type === 'combat.ended' ||
          e.type === 'combat.vitalsChanged' ||
          e.type === 'combat.vitalsUndone' ||
          e.type === 'combat.conditionsChanged' ||
          e.type === 'combat.attackResolved' ||
          e.type === 'item.used' ||
          e.type === 'item.shared' ||
          e.type === 'item.transferred' ||
          e.type === 'item.dropped' ||
          e.type === 'item.pickedUp' ||
          e.type === 'ritual.performed' ||
          e.type === 'ritual.mishap' ||
          e.type === 'ritual.ended' ||
          e.type === 'power.used' ||
          e.type === 'combat.initiativesRolled' ||
          e.type === 'poi.lockChanged' ||
          e.type === 'portal.lockChanged' ||
          e.type === 'door.lockChanged' ||
          e.type === 'session.started' ||
          e.type === 'session.ended'
        );
      case 'trilha':
        return e.type === 'audio.changed';
    }
  });
}

function horarioCurto(iso: string | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function iconeDo(tipo: ItemDeAcontecimento['type']): NomeDoIcone {
  switch (tipo) {
    case 'test.resolved':
      return 'target';
    case 'dice.rolled':
      return 'dice';
    case 'clue.presented':
    case 'poi.infoRevealed':
      return 'clue';
    case 'poi.lockChanged':
    case 'portal.lockChanged':
    case 'door.lockChanged':
      return 'lock';
    case 'map.activated':
      return 'map';
    case 'round.started':
    case 'combat.started':
    case 'combat.roundChanged':
    case 'combat.ended':
    case 'session.started':
    case 'session.ended':
      return 'flag';
    case 'combat.vitalsChanged':
    case 'combat.vitalsUndone':
    case 'combat.conditionsChanged':
      return 'heart';
    case 'combat.attackResolved':
      return 'sword';
    case 'item.used':
    case 'item.shared':
    case 'item.transferred':
    case 'item.dropped':
    case 'item.pickedUp':
      return 'key';
    case 'ritual.performed':
    case 'ritual.mishap':
    case 'ritual.ended':
    case 'power.used':
      return 'eye';
    case 'combat.initiativesRolled':
      return 'dice';
    case 'audio.changed':
      return 'music';
  }
}

function categoriaDo(tipo: ItemDeAcontecimento['type']): string {
  switch (tipo) {
    case 'test.resolved':
      return 'teste';
    case 'dice.rolled':
      return 'rolagem';
    case 'clue.presented':
    case 'poi.infoRevealed':
      return 'pista';
    case 'map.activated':
    case 'round.started':
    case 'combat.started':
    case 'combat.roundChanged':
    case 'combat.ended':
    case 'combat.vitalsChanged':
    case 'combat.vitalsUndone':
    case 'combat.conditionsChanged':
    case 'combat.attackResolved':
    case 'item.used':
    case 'item.shared':
    case 'item.transferred':
    case 'item.dropped':
    case 'item.pickedUp':
    case 'ritual.performed':
    case 'ritual.mishap':
    case 'ritual.ended':
    case 'power.used':
    case 'combat.initiativesRolled':
    case 'session.started':
    case 'session.ended':
    case 'poi.lockChanged':
    case 'portal.lockChanged':
    case 'door.lockChanged':
      return 'cena';
    case 'audio.changed':
      return 'trilha';
  }
}

/** O teste, os alvos e a cura do ritual: "teste 9 · DT 9 · em Zumbi". */
export function detalheDoRitual(
  item: Extract<ItemDeAcontecimento, { type: 'ritual.performed' }>,
): string {
  const partes: string[] = [];
  const t = item.teste;
  if (t) {
    partes.push(`teste ${String(t.total)}`);
    if (t.falhaCritica) partes.push('falha crítica: o ritual sai errado');
    else if (t.dt !== undefined)
      partes.push(`DT ${String(t.dt)}${t.critico ? ' (crítico, +3)' : ''}`);
  }
  if (item.medo) {
    partes.push(
      `Disciplina ${String(item.medo.total)}: ${item.medo.passou ? 'passou' : `falhou, ${String(item.medo.dano ?? 0)} de dano mental`}`,
    );
  }
  if (item.cura !== undefined) partes.push(`${String(item.cura)} PV`);
  if (item.alvos?.length) partes.push(`em ${item.alvos.join(', ')}`);
  for (const d of item.dissipar ?? []) {
    partes.push(`${d.ritualNome} ${d.dissipado ? 'dissipado' : 'resistiu'}`);
  }
  return partes.join(' · ');
}

function tomDoVeredito(v: Veredito): 'ok' | 'crit' | 'ko' {
  if (v === 'critico') return 'crit';
  if (v === 'sucesso') return 'ok';
  return 'ko';
}

const EFEITO_DO_AJUSTE: Record<EfeitoDaVida, string> = {
  caiu: 'caiu inconsciente',
  acordou: 'acordou',
  perturbado: 'ficou Perturbado',
  recomposto: 'deixou de estar Perturbado',
  falhaDeMorte: 'anotou 1 falha (morrendo)',
  sucessoDeMorte: 'anotou 1 sucesso (morrendo)',
  estabilizou: 'se estabilizou',
  morreu: 'morreu',
  estancou: 'parou de sangrar',
  desmaiou: 'desmaiou (dano não letal)',
};

const MOTIVO_DA_MUDANCA: Record<MudancaDeCondicao['motivo'], string> = {
  venceu: 'saiu',
  'perdeu-a-acao': 'perdeu a ação importante e saiu',
  'sofreu-o-ataque': 'saiu depois do ataque',
};

/** "Davi: Exposto saiu · Zumbi: Paralisado perdeu a ação importante e saiu". */
export function textoDasCondicoes(
  item: Extract<EventoDaMesa, { type: 'combat.conditionsChanged' }>,
): string {
  return item.mudancas
    .map((m) => `${m.nome}: ${nomeDaCondicao(m.condicaoId)} ${MOTIVO_DA_MUDANCA[m.motivo]}`)
    .join(' · ');
}

/** "Davi: 14 (8 + 6)" online; "Eva: 9 (dados físicos)" quando informada. */
export function textoDaIniciativa(r: ResultadoDeIniciativa): string {
  const como = r.dados
    ? `${String(r.dados[0])} + ${String(r.dados[1])}`
    : r.origem === 'informada'
      ? 'dados físicos'
      : 'online';
  return `${r.nome}: ${String(r.total)} (${como})`;
}

/** "Zumbi sofreu 5 de dano (Machado) · caiu inconsciente"; sem o valor quando é segredo. */
export function textoDoAjuste(item: Extract<EventoDaMesa, { type: 'combat.vitalsChanged' }>) {
  const recurso = item.campo === 'pv' ? 'PV' : 'PD';
  const origem = item.origem ? ` (${item.origem})` : '';
  const efeitos = item.efeitos.map((e) => ` · ${EFEITO_DO_AJUSTE[e]}`).join('');
  // Sem mudar os números (a luta pela vida a 0 PV): só o que aconteceu.
  if (item.aplicado === 0 && item.efeitos.length > 0) {
    return `${item.nome}${origem}${efeitos.replace(/^ ·/, ':')}`;
  }
  const dano = item.aplicado === undefined ? null : item.aplicado < 0;
  const quanto = item.aplicado === undefined ? '' : ` ${String(Math.abs(item.aplicado))}`;
  const acao =
    dano === null
      ? `teve os ${recurso} alterados`
      : dano
        ? `perdeu${quanto} ${recurso}`
        : `recuperou${quanto} ${recurso}`;
  return `${item.nome} ${acao}${origem}${efeitos}`;
}

function horarioDoItem(item: ItemDeAcontecimento): string {
  if (item.type === 'test.resolved') return horarioCurto(item.registro.em);
  if (item.type === 'clue.presented') return horarioCurto(item.item.em);
  if (item.type === 'audio.changed') return horarioCurto(item.trilha?.iniciadaEm);
  if (item.type === 'session.started') return horarioCurto(item.sessao.iniciadaEm);
  if (
    item.type === 'session.ended' ||
    item.type === 'poi.lockChanged' ||
    item.type === 'portal.lockChanged' ||
    item.type === 'door.lockChanged' ||
    item.type === 'item.shared' ||
    item.type === 'item.transferred' ||
    item.type === 'item.dropped' ||
    item.type === 'item.pickedUp' ||
    item.type === 'ritual.performed' ||
    item.type === 'ritual.mishap' ||
    item.type === 'ritual.ended' ||
    item.type === 'power.used'
  )
    return horarioCurto(item.em);
  return '';
}

export interface RegistroProps {
  eventos: readonly EventoDaMesa[];
  papel: Papel;
  membros: readonly Membro[];
  personagens: readonly PersonagemNaMesa[];
  /** Para o mestre definir a DT de um teste rolado sem ela (`test.judge`). */
  enviar?: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}

export function Registro({ eventos, papel, membros, personagens, enviar }: RegistroProps) {
  const [filtro, setFiltro] = useState<FiltroDoRegistro>('todos');
  const [busca, setBusca] = useState('');
  const [paginaPedida, setPaginaPedida] = useState(1);

  const todos = filtrarAcontecimentos(eventos, 'todos');
  const porTipo = filtrarAcontecimentos(eventos, filtro);

  const nomesDeUsuarios = Object.fromEntries(membros.map((m) => [m.id, m.nome]));
  const nomesDePersonagens = Object.fromEntries(personagens.map((p) => [p.id, p.nome]));

  const termo = busca.trim().toLowerCase();
  const filtrados = termo
    ? porTipo.filter((item) => {
        switch (item.type) {
          case 'test.resolved': {
            const quem =
              item.registro.personagemNome ??
              nomesDePersonagens[item.registro.personagemId] ??
              item.registro.autor?.nome ??
              '';
            return (
              quem.toLowerCase().includes(termo) ||
              nomeDaPericia(item.registro.periciaId).toLowerCase().includes(termo) ||
              item.registro.efeitos.join(' ').toLowerCase().includes(termo)
            );
          }
          case 'dice.rolled':
            return (
              (nomesDeUsuarios[item.autorId] ?? '').toLowerCase().includes(termo) ||
              item.expressao.toLowerCase().includes(termo) ||
              String(item.total).includes(termo)
            );
          case 'poi.infoRevealed':
            return item.texto.toLowerCase().includes(termo);
          case 'poi.lockChanged':
          case 'portal.lockChanged':
          case 'door.lockChanged':
            return (
              (item.type === 'poi.lockChanged' ? item.poiNome : item.rotulo)
                .toLowerCase()
                .includes(termo) || item.estado.toLowerCase().includes(termo)
            );
          case 'clue.presented':
            return (
              item.item.titulo.toLowerCase().includes(termo) ||
              item.item.texto.toLowerCase().includes(termo) ||
              (nomesDePersonagens[item.item.personagemId] ?? '').toLowerCase().includes(termo)
            );
          case 'map.activated':
            return (item.mapa?.nome ?? 'mapa recolhido').toLowerCase().includes(termo);
          case 'round.started':
            return `rodada ${String(item.numero)}`.includes(termo);
          case 'session.started':
            return `sessão ${String(item.sessao.numero)}`.includes(termo);
          case 'session.ended':
            return `sessão ${String(item.numero)}`.includes(termo);
          case 'audio.changed':
            return (item.trilha?.nome ?? 'trilha parada').toLowerCase().includes(termo);
          case 'item.used':
            return tituloDoUso(item.uso).toLowerCase().includes(termo);
          case 'item.shared':
            return `${item.personagemNome} ${item.item.nome} ${item.item.categoria ?? ''} ${item.item.descricao}`
              .toLowerCase()
              .includes(termo);
          case 'item.transferred':
            return `${item.origemNome} ${item.destinoNome} ${item.itemNome} ${item.sobrecargaDestino ?? ''}`
              .toLowerCase()
              .includes(termo);
          case 'item.dropped':
            return `${item.personagemNome} ${item.itemNome} largou`.toLowerCase().includes(termo);
          case 'item.pickedUp':
            return `${item.personagemNome} ${item.itemNome} pegou ${item.sobrecarga ?? ''}`
              .toLowerCase()
              .includes(termo);
          case 'ritual.performed':
            return `${item.personagemNome} ${item.ritualNome}`.toLowerCase().includes(termo);
          case 'ritual.ended':
            return `${item.personagemNome} ${item.ritualNome}`.toLowerCase().includes(termo);
          case 'ritual.mishap':
            return `${item.personagemNome} ${item.ritualNome} ${item.texto}`
              .toLowerCase()
              .includes(termo);
          case 'power.used':
            return `${item.personagemNome} ${item.poderNome}`.toLowerCase().includes(termo);
          case 'combat.initiativesRolled':
            return `iniciativa ${item.resultados.map((r) => r.nome).join(' ')}`
              .toLowerCase()
              .includes(termo);
        }
      })
    : porTipo;

  const ordenados = [...filtrados].reverse();
  const { itens: visiveis, pagina } = fatiar(ordenados, paginaPedida, REGISTRO_POR_PAGINA);

  return (
    <div className="registro-coluna">
      <div className="col registro-topo">
        {(todos.length > 0 || termo !== '') && (
          <CampoBusca
            label="Buscar no registro"
            placeholder="Buscar no registro…"
            value={busca}
            onChange={(texto) => {
              setBusca(texto);
              setPaginaPedida(1);
            }}
          />
        )}
        <div
          className="prontos-categorias registro-filtros"
          role="group"
          aria-label="Filtrar registro"
        >
          {FILTROS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={cx('chip', filtro === f.id && 'on')}
              aria-pressed={filtro === f.id}
              onClick={() => {
                setFiltro(f.id);
                setPaginaPedida(1);
              }}
            >
              {f.rotulo}
            </button>
          ))}
        </div>
      </div>

      {visiveis.length === 0 ? (
        <div className="registro-vazio">
          <EmptyState
            icon={<Icon name="log" size="xl" />}
            title={todos.length === 0 ? 'Nada registrado ainda' : 'Nada encontrado'}
          >
            {todos.length === 0
              ? 'Testes, pistas apresentadas, cenas, rodadas e trilhas aparecem aqui.'
              : 'Nenhum acontecimento combina com o filtro atual.'}
          </EmptyState>
        </div>
      ) : (
        <ol className="registro-lista" aria-label="Acontecimentos da sessão">
          {visiveis.map((item) => {
            const hora = horarioDoItem(item);
            return (
              <li key={item.seq} className="registro-item">
                <span className={cx('registro-icone', categoriaDo(item.type))} aria-hidden="true">
                  <Icon name={iconeDo(item.type)} size="sm" />
                </span>
                <div className="registro-corpo">
                  {item.type === 'test.resolved' && (
                    <>
                      <div className="row between" style={{ gap: 8 }}>
                        <span className="small">
                          <b>
                            {item.registro.personagemNome ??
                              nomesDePersonagens[item.registro.personagemId] ??
                              item.registro.autor?.nome ??
                              'Personagem'}
                          </b>{' '}
                          · {nomeDaPericia(item.registro.periciaId)}
                        </span>
                        {hora && <span className="registro-hora">{hora}</span>}
                      </div>
                      <div className="row between wrapx" style={{ gap: 6 }}>
                        <span
                          className="small muted"
                          title={
                            papel === 'mestre' && item.registro.origem !== 'fisico'
                              ? 'Dados virtuais'
                              : undefined
                          }
                        >
                          {textoDoTotal(item.registro.resultado.total)}
                          {papel === 'mestre' && item.registro.resultado.dt !== undefined
                            ? ` · ${textoDaDt(item.registro.resultado.dt)}`
                            : ''}
                          {item.registro.origem === 'fisico' && ' · dados físicos'}
                        </span>
                        {papel === 'mestre' && item.registro.resultado.veredito && (
                          <span
                            className={cx(
                              'reg-selo',
                              tomDoVeredito(item.registro.resultado.veredito),
                            )}
                          >
                            {textoDoVeredito(item.registro.resultado.veredito)}
                          </span>
                        )}
                      </div>
                      {item.registro.efeitos.length > 0 && (
                        <span className="small">{item.registro.efeitos.join(' ')}</span>
                      )}
                      {papel === 'mestre' &&
                        enviar &&
                        item.registro.resultado.veredito === 'pendente' && (
                          <DefinirDt
                            aoDefinir={(dt) =>
                              enviar({ type: 'test.judge', testeId: item.registro.id, dt })
                            }
                          />
                        )}
                    </>
                  )}

                  {item.type === 'dice.rolled' && (
                    <>
                      <div className="row between" style={{ gap: 8 }}>
                        <span className="small">
                          <b>{nomesDeUsuarios[item.autorId] ?? 'Alguém'}</b> rolou{' '}
                          <b>{item.expressao}</b>
                          {item.dados.length === 1 && !/[+-]/.test(item.expressao) ? (
                            <>
                              {' '}
                              → <b>{item.total}</b>
                            </>
                          ) : (
                            <>
                              : {item.dados.join(', ')} = <b>{item.total}</b>
                            </>
                          )}
                        </span>
                        {hora && <span className="registro-hora">{hora}</span>}
                      </div>
                      {item.secreta && <span className="small gold">Rolagem secreta</span>}
                    </>
                  )}

                  {item.type === 'poi.infoRevealed' && (
                    <div className="row between" style={{ gap: 8 }}>
                      <Note className="registro-pista grow">
                        <b>Informação descoberta</b>
                        <br />
                        {item.texto}
                      </Note>
                      {hora && <span className="registro-hora">{hora}</span>}
                    </div>
                  )}

                  {(item.type === 'poi.lockChanged' ||
                    item.type === 'portal.lockChanged' ||
                    item.type === 'door.lockChanged') && (
                    <div className="row between" style={{ gap: 8 }}>
                      <span className="small">
                        <b>{item.type === 'poi.lockChanged' ? item.poiNome : item.rotulo}</b>:{' '}
                        {item.estado === 'aberta'
                          ? item.motivo === 'chave'
                            ? 'tranca aberta com a chave'
                            : item.motivo === 'arrombar'
                              ? 'tranca arrombada'
                              : 'tranca aberta'
                          : 'tranca emperrou'}
                      </span>
                      {hora && <span className="registro-hora">{hora}</span>}
                    </div>
                  )}

                  {item.type === 'clue.presented' && (
                    <>
                      <div className="row between" style={{ gap: 8 }}>
                        <span className="small">
                          <b>{nomesDePersonagens[item.item.personagemId] ?? 'Alguém'}</b>{' '}
                          compartilhou uma pista
                        </span>
                        {hora && <span className="registro-hora">{hora}</span>}
                      </div>
                      <div className="note registro-pista col" style={{ gap: 6 }}>
                        <b>{item.item.titulo}</b>
                        {item.item.imagem && (
                          <ImagemDaPista
                            imagem={item.item.imagem}
                            titulo={item.item.titulo}
                            compacta
                          />
                        )}
                        {item.item.texto && <span>{item.item.texto}</span>}
                      </div>
                    </>
                  )}

                  {item.type === 'map.activated' && (
                    <div className="row between" style={{ gap: 8 }}>
                      <span className="small">
                        {item.mapa ? (
                          <>
                            Cena aberta: <b>{item.mapa.nome}</b>
                          </>
                        ) : (
                          'Mapa recolhido da mesa'
                        )}
                      </span>
                      {hora && <span className="registro-hora">{hora}</span>}
                    </div>
                  )}

                  {item.type === 'round.started' && (
                    <div className="row between" style={{ gap: 8 }}>
                      <span className="small">
                        <b>Rodada {item.numero}</b> iniciada
                      </span>
                      {hora && <span className="registro-hora">{hora}</span>}
                    </div>
                  )}

                  {item.type === 'session.started' && (
                    <div className="row between" style={{ gap: 8 }}>
                      <span className="small">
                        <b>Sessão {item.sessao.numero}</b> começou
                      </span>
                      {hora && <span className="registro-hora">{hora}</span>}
                    </div>
                  )}

                  {item.type === 'session.ended' && (
                    <div className="row between" style={{ gap: 8 }}>
                      <span className="small">
                        <b>Sessão {item.numero}</b> encerrada
                      </span>
                      {hora && <span className="registro-hora">{hora}</span>}
                    </div>
                  )}

                  {item.type === 'combat.initiativesRolled' && (
                    <div className="col" style={{ gap: 2 }}>
                      <span className="small">
                        <b>Iniciativa</b>
                      </span>
                      {item.resultados.map((r) => (
                        <span key={r.participanteId} className="small muted">
                          {textoDaIniciativa(r)}
                        </span>
                      ))}
                    </div>
                  )}

                  {item.type === 'combat.started' && (
                    <div className="row between" style={{ gap: 8 }}>
                      <span className="small">
                        <b>Combate iniciado</b> · Rodada {item.rodada}
                      </span>
                      {hora && <span className="registro-hora">{hora}</span>}
                    </div>
                  )}

                  {item.type === 'combat.roundChanged' && (
                    <div className="row between" style={{ gap: 8 }}>
                      <span className="small">
                        <b>Combate · Rodada {item.rodada}</b>
                      </span>
                      {hora && <span className="registro-hora">{hora}</span>}
                    </div>
                  )}

                  {item.type === 'combat.vitalsChanged' && (
                    <div className="col" style={{ gap: 2 }}>
                      <span className="small">{textoDoAjuste(item)}</span>
                      {item.esgotamento && (
                        <span className="small muted">
                          Esgotamento mental (d12 = {item.esgotamento.d12}):{' '}
                          <b>{item.esgotamento.nome}</b> · {item.esgotamento.efeito}
                        </span>
                      )}
                    </div>
                  )}

                  {item.type === 'combat.attackResolved' && (
                    <div className="col" style={{ gap: 2 }}>
                      <span className="small">
                        <b>{item.atacanteNome}</b> atacou <b>{item.alvoNome}</b> ({item.arma}) ·{' '}
                        {NOMES_DAS_REACOES[item.reacao]}
                      </span>
                      <span className="small muted">{textoDasRolagens(item)}</span>
                      <span className="small">{textoDoDesfecho(item)}</span>
                      {item.calculo && (
                        <span className="small muted">{textoDoCalculo(item.calculo)}</span>
                      )}
                    </div>
                  )}

                  {item.type === 'item.used' && (
                    <div className="col" style={{ gap: 2 }}>
                      <span className="small">{tituloDoUso(item.uso)}</span>
                      {resumoDoUso(item.uso) && (
                        <span className="small muted">{resumoDoUso(item.uso)}</span>
                      )}
                      {item.uso.detalhes.map((d) => (
                        <span key={d} className="small muted">
                          {d}
                        </span>
                      ))}
                    </div>
                  )}

                  {item.type === 'item.shared' && (
                    <div className="col" style={{ gap: 2 }}>
                      <div className="row between" style={{ gap: 8 }}>
                        <span className="small">
                          <b>{item.personagemNome}</b> mostrou <b>{item.item.nome}</b>
                        </span>
                        {hora && <span className="registro-hora">{hora}</span>}
                      </div>
                      <CartaoItemCompartilhado item={item.item} />
                    </div>
                  )}

                  {item.type === 'item.transferred' && (
                    <div className="col" style={{ gap: 2 }}>
                      <div className="row between" style={{ gap: 8 }}>
                        <span className="small">
                          <b>{item.origemNome}</b> passou <b>{item.itemNome}</b> para{' '}
                          <b>{item.destinoNome}</b>
                        </span>
                        {hora && <span className="registro-hora">{hora}</span>}
                      </div>
                      {item.sobrecargaDestino && (
                        <span className="small muted">
                          {item.destinoNome}: {item.sobrecargaDestino}
                          {item.espacosDestino
                            ? ` (${String(item.espacosDestino.ocupados)}/${String(item.espacosDestino.maximo)} esp.)`
                            : ''}
                        </span>
                      )}
                    </div>
                  )}

                  {item.type === 'item.dropped' && (
                    <div className="row between" style={{ gap: 8 }}>
                      <span className="small">
                        <b>{item.personagemNome}</b> largou <b>{item.itemNome}</b> no mapa
                      </span>
                      {hora && <span className="registro-hora">{hora}</span>}
                    </div>
                  )}

                  {item.type === 'item.pickedUp' && (
                    <div className="col" style={{ gap: 2 }}>
                      <div className="row between" style={{ gap: 8 }}>
                        <span className="small">
                          <b>{item.personagemNome}</b> pegou <b>{item.itemNome}</b> do mapa
                        </span>
                        {hora && <span className="registro-hora">{hora}</span>}
                      </div>
                      {item.sobrecarga && (
                        <span className="small muted">
                          {item.personagemNome}: {item.sobrecarga}
                          {item.espacos
                            ? ` (${String(item.espacos.ocupados)}/${String(item.espacos.maximo)} esp.)`
                            : ''}
                        </span>
                      )}
                    </div>
                  )}

                  {item.type === 'ritual.performed' && (
                    <div className="col" style={{ gap: 2 }}>
                      <div className="row between" style={{ gap: 8 }}>
                        <span className="small">
                          <b>{item.personagemNome}</b> conjurou <b>{item.ritualNome}</b>
                          {item.ampliado ? ' (ampliado)' : ''}
                          {item.acelerado ? ' (acelerado)' : ''} ·{' '}
                          {item.custoPv
                            ? `−${String(item.custoPv)} PV`
                            : `−${String(item.custo)} PD`}
                          {item.semKit ? ' (sem o kit)' : ''}
                          {item.sobrecarga ? ' (Sobrecarga)' : ''}
                        </span>
                        {hora && <span className="registro-hora">{hora}</span>}
                      </div>
                      {detalheDoRitual(item) && (
                        <span className="small muted">{detalheDoRitual(item)}</span>
                      )}
                    </div>
                  )}

                  {item.type === 'ritual.mishap' && (
                    <div className="row between" style={{ gap: 8 }}>
                      <span className="small">
                        <b>{item.ritualNome}</b> de <b>{item.personagemNome}</b> saiu errado:{' '}
                        {item.texto}
                      </span>
                      {hora && <span className="registro-hora">{hora}</span>}
                    </div>
                  )}

                  {item.type === 'ritual.ended' && (
                    <div className="row between" style={{ gap: 8 }}>
                      <span className="small">
                        <b>{item.ritualNome}</b> de <b>{item.personagemNome}</b> acabou:{' '}
                        {TEXTO_DO_FIM[item.motivo]}.
                      </span>
                      {hora && <span className="registro-hora">{hora}</span>}
                    </div>
                  )}

                  {item.type === 'power.used' && (
                    <div className="col" style={{ gap: 2 }}>
                      <div className="row between" style={{ gap: 8 }}>
                        <span className="small">
                          <b>{item.personagemNome}</b> usou <b>{item.poderNome}</b>
                          {item.pd > 0 && ` · −${String(item.pd)} PD`}
                          {item.pv > 0 && ` · −${String(item.pv)} PV`}
                          {item.alvos?.length ? ` · em ${item.alvos.join(', ')}` : ''}
                        </span>
                        {hora && <span className="registro-hora">{hora}</span>}
                      </div>
                      {item.aviso && <span className="small muted">{item.aviso}</span>}
                    </div>
                  )}

                  {item.type === 'combat.conditionsChanged' && (
                    <span className="small">{textoDasCondicoes(item)}</span>
                  )}

                  {item.type === 'combat.vitalsUndone' && (
                    <span className="small">
                      Ajuste de <b>{item.nome}</b> desfeito
                    </span>
                  )}

                  {item.type === 'combat.ended' && (
                    <div className="row between" style={{ gap: 8 }}>
                      <span className="small">
                        <b>Combate encerrado</b> (Rodada {item.rodada})
                      </span>
                      {hora && <span className="registro-hora">{hora}</span>}
                    </div>
                  )}

                  {item.type === 'audio.changed' && (
                    <div className="row between" style={{ gap: 8 }}>
                      <span className="small">
                        {item.trilha ? (
                          <>
                            Trilha tocando: <b>{item.trilha.nome}</b>
                          </>
                        ) : (
                          'Trilha sonora parada'
                        )}
                      </span>
                      {hora && <span className="registro-hora">{hora}</span>}
                    </div>
                  )}
                  {/* Com o grupo dividido (issue 233), a cena de onde veio a rolagem ou o teste. */}
                  {'cena' in item && <SeloDaCena cena={item.cena} />}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <Paginacao
        className="registro-paginacao"
        pagina={pagina}
        rotulo="Páginas do registro"
        aoMudar={setPaginaPedida}
      />
    </div>
  );
}
