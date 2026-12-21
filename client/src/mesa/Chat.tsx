// Conversa da sessão (artboard 10, #71): só mensagens — comum, narração do mestre em Special Elite e
// sussurro tracejado em dourado. Testes e rolagens ficam no Registro, não aqui. O campo ainda aceita
// `/r 2d6+1` e `/rs 2d6` para rolar (o resultado vai para o Registro). Rola a lista até o fim
// apenas se a pessoa não estiver lendo mensagens antigas acima.
import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react';
import {
  lerExpressaoDeDados,
  ErroDeRegra,
  type ComandoDaMesa,
  type EventoDaMesa,
  type Membro,
  type Papel,
  type PersonagemNaMesa,
  type RespostaDoComando,
} from '@membrana/shared';
import { iniciais } from '../casos/formatos.ts';
import { primeiroNome, TOM_DO_PERFIL } from '../personagens/formatos.ts';
import { Avatar, Button, cx, Icon, Input, Select } from '../ui/index.ts';
import { CampoBusca } from './CampoBusca.tsx';
import { SeloDaCena } from './GrupoDividido.tsx';
import { CartaoItemCompartilhado } from './CartaoItemCompartilhado.tsx';

/** Distância máxima do rodapé (em px) em que a lista ainda acompanha novas mensagens sozinha. */
export const FOLGA_DO_FIM_PX = 48;
/** Quantas mensagens/rolagens são exibidas inicialmente no chat; o restante carrega sob demanda. */
export const LOTE_DO_CHAT = 50;

export type FiltroDoChat = 'tudo' | 'falas' | 'sussurros';

const FILTROS_CHAT: { id: FiltroDoChat; rotulo: string }[] = [
  { id: 'tudo', rotulo: 'Tudo' },
  { id: 'falas', rotulo: 'Falas' },
  { id: 'sussurros', rotulo: 'Sussurros' },
];

export type EntradaInterpretada =
  { ok: true; comando: ComandoDaMesa } | { ok: false; motivo: string };

/**
 * Converte o texto digitado no campo do chat em comando da mesa: `/r 2d6+1` vira `dice.roll`,
 * `/rs 2d6` vira `dice.roll` secreta e o resto vira `chat.send`.
 */
export function interpretarEntradaDoChat(
  bruto: string,
  opcoes: { para?: string; narracao?: boolean } = {},
): EntradaInterpretada {
  const texto = bruto.trim();
  if (!texto) return { ok: false, motivo: 'Escreva a mensagem.' };

  const cmdRolagem = /^\/(rs|r|rolar)(?:\s+(.*))?$/i.exec(texto);
  if (cmdRolagem) {
    const [, prefixo = 'r', expressaoBruta = ''] = cmdRolagem;
    const expressao = expressaoBruta.trim();
    if (!expressao) {
      return { ok: false, motivo: 'Diga o que rolar depois de /r, como /r 2d6+1.' };
    }
    try {
      const lida = lerExpressaoDeDados(expressao);
      const secreta = prefixo.toLowerCase() === 'rs';
      return {
        ok: true,
        comando: {
          type: 'dice.roll',
          expressao: lida.expressao,
          ...(secreta && { secreta: true }),
        },
      };
    } catch (erro) {
      if (erro instanceof ErroDeRegra) return { ok: false, motivo: erro.message };
      throw erro;
    }
  }

  return {
    ok: true,
    comando: {
      type: 'chat.send',
      texto,
      ...(opcoes.narracao ? { narracao: true } : opcoes.para ? { para: opcoes.para } : {}),
    },
  };
}

/** O chat traz conversa e itens compartilhados; testes e rolagens ficam no Registro. */
export type ItemDoChat = Extract<EventoDaMesa, { type: 'chat.message' | 'item.shared' }>;

export function filtrarEventosDoChat(eventos: readonly EventoDaMesa[]): ItemDoChat[] {
  return eventos.filter(
    (e): e is ItemDoChat => e.type === 'chat.message' || e.type === 'item.shared',
  );
}

function horarioCurto(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function autorEh(item: ItemDoChat | undefined, meuId: string): boolean {
  return item?.autorId === meuId;
}

export interface ChatProps {
  eventos: readonly EventoDaMesa[];
  meuId: string;
  papel: Papel;
  membros: readonly Membro[];
  personagens: readonly PersonagemNaMesa[];
  meuPersonagemNome: string | null;
  enviar: (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
}

export function Chat({
  eventos,
  meuId,
  papel,
  membros,
  personagens,
  meuPersonagemNome,
  enviar,
}: ChatProps) {
  const idCampo = useId();
  const [texto, setTexto] = useState('');
  const [para, setPara] = useState('');
  const [narracao, setNarracao] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState<FiltroDoChat>('tudo');
  const [limite, setLimite] = useState(LOTE_DO_CHAT);

  const listaRef = useRef<HTMLDivElement | null>(null);
  const campoRef = useRef<HTMLInputElement | null>(null);
  const pertoDoFimRef = useRef(true);
  const [lendoAcima, setLendoAcima] = useState(false);
  const [seqNoFim, setSeqNoFim] = useState(0);

  const itens = filtrarEventosDoChat(eventos);
  const ultimo = itens.at(-1);
  const ultimoSeq = ultimo?.seq ?? 0;

  const nomesDeUsuarios = Object.fromEntries(membros.map((m) => [m.id, m.nome]));
  const papeisDeUsuarios = Object.fromEntries(membros.map((m) => [m.id, m.papel]));
  const personagemDoUsuario = Object.fromEntries(personagens.map((p) => [p.donoId, p]));

  const termo = busca.trim().toLowerCase();
  const filtrados = itens.filter((item) => {
    if (item.type === 'chat.message') {
      if (filtro === 'falas' && item.para !== null) return false;
      if (filtro === 'sussurros' && item.para === null) return false;
    } else if (filtro === 'sussurros') {
      return false;
    }
    if (!termo) return true;
    const autorNome = autorDe(item.autorId).nome.toLowerCase();
    if (item.type === 'item.shared') {
      const alvo =
        `${item.personagemNome} ${item.item.nome} ${item.item.categoria ?? ''} ${item.item.descricao}`.toLowerCase();
      return autorNome.includes(termo) || alvo.includes(termo);
    }
    return item.texto.toLowerCase().includes(termo) || autorNome.includes(termo);
  });

  const filtrando = termo !== '' || filtro !== 'tudo';
  const visiveis = filtrando ? filtrados : filtrados.slice(-limite);
  const ocultos = filtrando ? 0 : filtrados.length - visiveis.length;

  function autorDe(userId: string): {
    nome: string;
    iniciais: string;
    tom: 'red' | 'blue' | 'green' | 'gold' | 'none';
  } {
    const papelDoAutor = papeisDeUsuarios[userId];
    const pers = personagemDoUsuario[userId];
    if (papelDoAutor === 'mestre') {
      const nome = nomesDeUsuarios[userId] ?? 'Mestre';
      return { nome, iniciais: iniciais(nome) || 'M', tom: 'gold' };
    }
    if (pers) {
      const nome = primeiroNome(pers.nome) || pers.nome;
      return {
        nome,
        iniciais: iniciais(pers.nome) || '?',
        tom: pers.perfil ? TOM_DO_PERFIL[pers.perfil] : 'red',
      };
    }
    const nome = nomesDeUsuarios[userId] ?? 'Alguém';
    return { nome, iniciais: iniciais(nome) || '?', tom: 'none' };
  }

  useEffect(() => {
    const el = listaRef.current;
    if (!el) return;
    if (pertoDoFimRef.current || autorEh(ultimo, meuId)) {
      el.scrollTop = el.scrollHeight;
      pertoDoFimRef.current = true;
    }
  }, [ultimoSeq, ultimo, meuId]);

  function aoRolarLista() {
    const el = listaRef.current;
    if (!el) return;
    const noFim = el.scrollHeight - el.scrollTop - el.clientHeight <= FOLGA_DO_FIM_PX;
    pertoDoFimRef.current = noFim;
    setLendoAcima(!noFim);
    if (noFim) setSeqNoFim(ultimoSeq);
  }

  function irParaOFim() {
    const el = listaRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    pertoDoFimRef.current = true;
    setLendoAcima(false);
    setSeqNoFim(ultimoSeq);
  }

  async function submeter(e: SyntheticEvent) {
    e.preventDefault();
    if (enviando) return;
    const interpretado = interpretarEntradaDoChat(texto, {
      ...(para && { para }),
      ...(papel === 'mestre' && narracao && { narracao: true }),
    });
    if (!interpretado.ok) {
      setErro(interpretado.motivo);
      return;
    }
    setErro(null);
    setEnviando(true);
    try {
      const r = await enviar(interpretado.comando);
      if (!r.ok) {
        setErro(r.motivo);
        return;
      }
      setTexto('');
    } finally {
      setEnviando(false);
    }
  }

  const destinatarios = membros.filter((m) => m.id !== meuId);
  const temNovasAbaixo = lendoAcima && ultimoSeq > seqNoFim;
  const quemFala =
    papel === 'mestre'
      ? narracao
        ? 'Narre a cena…'
        : 'Fale com a mesa… (/r para rolar)'
      : meuPersonagemNome
        ? `Fale como ${primeiroNome(meuPersonagemNome) || meuPersonagemNome}… (/r para rolar)`
        : 'Mensagem… (/r para rolar)';

  return (
    <div className="chat-coluna">
      {(itens.length > 4 || filtrando) && (
        <div className="col chat-barra">
          <CampoBusca
            label="Buscar no chat"
            placeholder="Buscar no chat…"
            value={busca}
            onChange={setBusca}
          />
          <div className="prontos-categorias" role="group" aria-label="Filtrar chat">
            {FILTROS_CHAT.map((f) => (
              <button
                key={f.id}
                type="button"
                className={cx('chip', filtro === f.id && 'on')}
                aria-pressed={filtro === f.id}
                onClick={() => {
                  setFiltro(f.id);
                }}
              >
                {f.rotulo}
              </button>
            ))}
          </div>
        </div>
      )}

      <div
        ref={listaRef}
        className="chat-lista"
        role="log"
        aria-live="polite"
        aria-label="Mensagens do chat"
        onScroll={aoRolarLista}
      >
        {ocultos > 0 && (
          <button
            type="button"
            className="chat-carregar-mais small"
            onClick={() => {
              setLimite((n) => n + LOTE_DO_CHAT);
            }}
          >
            Carregar mais antigas ({ocultos})
          </button>
        )}

        {itens.length === 0 ? (
          <p className="small muted chat-vazio">
            Nenhuma mensagem ainda. Escreva abaixo; <code>/r 2d6</code> rola dados, e o resultado
            aparece no Registro.
          </p>
        ) : visiveis.length === 0 ? (
          <p className="small muted chat-vazio">Nenhuma mensagem encontrada com esse filtro.</p>
        ) : (
          visiveis.map((item) => {
            if (item.type === 'item.shared') {
              const autor = autorDe(item.autorId);
              return (
                <div key={item.seq} className="msg">
                  <Avatar initials={autor.iniciais} name={autor.nome} tone={autor.tom} size="sm" />
                  <div className="msg-corpo">
                    <b>{autor.nome}</b>{' '}
                    <span className="small muted">mostrou um item · {horarioCurto(item.em)}</span>
                    <CartaoItemCompartilhado item={item.item} />
                  </div>
                </div>
              );
            }
            if (item.narracao) {
              return (
                <div key={item.seq} className="narr">
                  {item.texto}
                </div>
              );
            }
            const autor = autorDe(item.autorId);
            if (item.para !== null) {
              const dest = autorDe(item.para).nome;
              const rotulo =
                item.para === meuId
                  ? `${autor.nome} · só para você`
                  : item.autorId === meuId
                    ? `Você para ${dest} · sussurro`
                    : `${autor.nome} para ${dest} · sussurro`;
              return (
                <div key={item.seq} className="msg sussurro">
                  <Avatar initials={autor.iniciais} name={autor.nome} tone={autor.tom} size="sm" />
                  <div className="msg-corpo">
                    <b className="gold">{rotulo}</b>{' '}
                    <span className="small muted">{horarioCurto(item.em)}</span>{' '}
                    <SeloDaCena cena={item.cena} />
                    <p>{item.texto}</p>
                  </div>
                </div>
              );
            }
            return (
              <div key={item.seq} className="msg">
                <Avatar initials={autor.iniciais} name={autor.nome} tone={autor.tom} size="sm" />
                <div className="msg-corpo">
                  <b>{autor.nome}</b> <span className="small muted">{horarioCurto(item.em)}</span>{' '}
                  <SeloDaCena cena={item.cena} />
                  <p>{item.texto}</p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {temNovasAbaixo && (
        <button type="button" className="chat-novas small" onClick={irParaOFim}>
          Novas mensagens abaixo
        </button>
      )}

      <form className="chat-form chat-composer" onSubmit={(e) => void submeter(e)} noValidate>
        {(papel === 'mestre' || destinatarios.length > 0) && (
          <div className="row chat-modos">
            {papel === 'mestre' && (
              <button
                type="button"
                className={cx('chip chat-modo', narracao && 'on')}
                aria-pressed={narracao}
                onClick={() => {
                  setNarracao((n) => {
                    const novo = !n;
                    if (novo) setPara('');
                    return novo;
                  });
                }}
              >
                {narracao ? 'Narrando' : 'Narrar'}
              </button>
            )}
            {destinatarios.length > 0 && !narracao && (
              <Select
                aria-label="Destinatário"
                className="chat-destino"
                value={para}
                onChange={(e) => {
                  setPara(e.target.value);
                }}
              >
                <option value="">Para todos</option>
                {destinatarios.map((m) => (
                  <option key={m.id} value={m.id}>
                    Sussurrar para {m.nome}
                  </option>
                ))}
              </Select>
            )}
          </div>
        )}

        {erro && (
          <p className="err chat-erro" role="alert">
            <Icon name="alert" size="sm" />
            <span>{erro}</span>
          </p>
        )}

        <div className="row chat-envio">
          <label htmlFor={idCampo} className="sr-only">
            Mensagem
          </label>
          <Input
            ref={campoRef}
            id={idCampo}
            value={texto}
            maxLength={2000}
            placeholder={quemFala}
            // A tecla / da mesa foca este campo (Mesa/index.tsx).
            data-atalho="chat"
            aria-keyshortcuts="/"
            onChange={(e) => {
              setTexto(e.target.value);
              if (erro) setErro(null);
            }}
          />
          <Button
            type="button"
            variant="secondary"
            icon={<Icon name="dice" size="sm" />}
            aria-label="Rolar dado"
            title="Rolar dado (/r)"
            onClick={() => {
              setTexto((t) => (t.startsWith('/r') ? t : `/r ${t}`));
              campoRef.current?.focus();
            }}
          />
          <Button
            type="submit"
            variant="primary"
            icon={<Icon name="send" />}
            aria-label="Enviar"
            disabled={enviando}
          />
        </div>
      </form>
    </div>
  );
}
