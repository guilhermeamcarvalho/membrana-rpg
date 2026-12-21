// Um cartão da aba Itens da mesa, sempre com o mesmo esqueleto, para o olho achar o botão no
// combate: no topo, o nome (clicar abre a descrição), as cargas, os espaços, o interruptor (quando o
// item liga e desliga) e o "⋯" com o que não é de combate (mostrar no chat, passar, largar). No meio,
// os usos em botões com texto e, quando algum não dá agora, o motivo escrito embaixo (não só no
// tooltip, que o celular não mostra). No rodapé, as etiquetas dos passivos e o Equipar ou Guardar.
// O cartão só desenha: o que cada botão faz e se pode, quem decide é a lista (Inventario.tsx).
import type { ReactNode, Ref } from 'react';
import { textoDosDadosDoItem, type ItemDaFicha } from '@membrana/shared';
import { cx, Icon, type NomeDoIcone } from '../ui/index.ts';
import { MenuSuspenso, type ItemDoMenuSuspenso } from './MenuSuspenso.tsx';

export interface BotaoDoUso {
  chave: string;
  rotulo: string;
  detalhe: string;
  /** O nome acessível: o rótulo com o detalhe entre parênteses. */
  ariaLabel: string;
  title: string;
  desligado: boolean;
  /** Por que não dá agora ("Espere a sua vez", "Sem carga"); some quando dá. */
  motivo: string | null;
  aoClicar: () => void;
}

export interface InterruptorDoItem {
  chave: string;
  ligado: boolean;
  ariaLabel: string;
  title: string;
  desligado: boolean;
  aoClicar: () => void;
}

export interface GestaoDoItem {
  rotulo: 'Sacar' | 'Guardar' | 'Vestir' | 'Tirar';
  desligado: boolean;
  motivo: string | null;
  aoClicar: () => void;
}

const ICONE_DA_GESTAO = {
  Sacar: 'hand',
  Guardar: 'folder',
  Vestir: 'shield',
  Tirar: 'folder',
} as const satisfies Record<GestaoDoItem['rotulo'], NomeDoIcone>;

export function CartaoDeItem({
  item,
  naMesa,
  refDoCartao,
  equipado,
  focado,
  ocupado,
  aberto,
  aoAlternarAberto,
  usos,
  interruptores,
  recarregar,
  gestao,
  menu,
  etiquetas,
  estado,
  children,
}: {
  item: ItemDaFicha;
  /** Com a mesa, o cartão é um grupo de ações; sem ela (só a lista), não. */
  naMesa: boolean;
  refDoCartao?: Ref<HTMLLIElement>;
  equipado: boolean;
  focado: boolean;
  /** Um comando deste item está a caminho do servidor. */
  ocupado: boolean;
  aberto: boolean;
  aoAlternarAberto: () => void;
  /** Sem a mesa (só a lista), não há usos, interruptores, gestão nem menu. */
  usos: readonly BotaoDoUso[];
  interruptores: readonly InterruptorDoItem[];
  recarregar: (() => void) | null;
  gestao: GestaoDoItem | null;
  menu: readonly ItemDoMenuSuspenso[];
  /** As etiquetas dos passivos ("Proteção 2", "−1 em Furtividade"). */
  etiquetas: readonly string[];
  /** O estado do interruptor ("Luz 6q · Acesa"), quando há. */
  estado: { texto: string; ligado: boolean } | null;
  /** Os quadros de preparo (alvo, aliado), embaixo do cartão. */
  children?: ReactNode;
}) {
  const cargas = item.cargas;
  const dados = item.dados?.length ? textoDosDadosDoItem(item.dados) : '';
  const temDetalhes = Boolean(item.descricao || dados || item.maldicao);
  const idDetalhes = `item-detalhes-${item.id}`;
  const motivos = [...new Set(usos.map((u) => u.motivo).filter((m): m is string => Boolean(m)))];
  const temUso = usos.length > 0 || recarregar !== null;
  const temRodape =
    etiquetas.length > 0 || estado !== null || Boolean(item.maldicao) || gestao !== null;

  const meta = (
    <>
      <span className="item-cartao-nome" title={item.nome}>
        {item.nome}
      </span>
      <span className="item-cartao-metas">
        {cargas && (
          <>
            <span className={cx('item-cartao-meta', cargas.atual === 0 && 'vazio')}>
              {cargas.atual}/{cargas.maxima} {cargas.maxima === 1 ? 'carga' : 'cargas'}
            </span>
            <span className="item-cartao-sep" aria-hidden="true">
              ·
            </span>
          </>
        )}
        <span className="item-cartao-meta">{item.espacos} esp.</span>
      </span>
    </>
  );

  return (
    <li
      ref={refDoCartao}
      className={cx(
        'item-cartao',
        equipado && 'equipado',
        focado && 'focado',
        ocupado && 'ocupado',
      )}
      aria-busy={ocupado || undefined}
    >
      <div
        className="item-cartao-conteudo"
        {...(naMesa ? { role: 'group', 'aria-label': `Ações de ${item.nome}` } : {})}
      >
        <div className="item-cartao-cabeca">
          {temDetalhes ? (
            <button
              type="button"
              className="item-cartao-topo"
              aria-expanded={aberto}
              aria-controls={idDetalhes}
              onClick={aoAlternarAberto}
            >
              {meta}
              <span className={cx('item-cartao-seta', aberto && 'aberta')} aria-hidden="true">
                <Icon name="down" size="sm" />
              </span>
            </button>
          ) : (
            <div className="item-cartao-topo">{meta}</div>
          )}
          {interruptores.map((s) => (
            <button
              key={s.chave}
              type="button"
              role="switch"
              aria-checked={s.ligado}
              aria-label={s.ariaLabel}
              title={s.title}
              disabled={s.desligado}
              className={cx('item-switch-header', s.ligado && 'ligado')}
              onClick={s.aoClicar}
            >
              <span className="item-switch-trilho" aria-hidden="true">
                <span className="item-switch-bola" />
              </span>
            </button>
          ))}
          {menu.length > 0 && (
            <MenuSuspenso
              rotulo={`Mais ações de ${item.nome}`}
              rotuloDoBotao={`Mais ações de ${item.nome}`}
              title="Mais ações"
              className="ghost item-mais"
              conteudo={<Icon name="more" size="sm" />}
              titulo={item.nome}
              itens={menu}
            />
          )}
        </div>

        {temDetalhes && aberto && (
          <div id={idDetalhes} className="col item-cartao-detalhes">
            {item.descricao && <p className="small muted">{item.descricao}</p>}
            {dados && <p className="small muted">{dados}</p>}
            {item.maldicao && <p className="small muted">Maldição: {item.maldicao.descricao}</p>}
          </div>
        )}

        {temUso && (
          <div className="item-cartao-uso">
            {usos.map((u) => (
              <button
                key={u.chave}
                type="button"
                className="item-acao"
                aria-label={u.ariaLabel}
                title={u.title}
                disabled={u.desligado}
                onClick={u.aoClicar}
              >
                <span className="item-acao-rotulo">{u.rotulo}</span>
                {u.detalhe && <span className="item-acao-detalhe">{u.detalhe}</span>}
              </button>
            ))}
            {recarregar && (
              <button
                type="button"
                className="item-acao secundaria"
                disabled={ocupado}
                title={`Recarregar ${item.nome}`}
                onClick={recarregar}
              >
                <Icon name="refresh" size="sm" />
                <span className="item-acao-rotulo">Recarregar</span>
              </button>
            )}
          </div>
        )}
        {motivos.length > 0 && <p className="item-motivo">{motivos.join(' · ')}</p>}

        {temRodape && (
          <div className="item-cartao-rodape">
            <span className="item-etiquetas-do-cartao">
              {estado && (
                <span className={cx('item-etiqueta', 'estado', estado.ligado && 'ligado')}>
                  {estado.texto}
                </span>
              )}
              {etiquetas.map((e) => (
                <span key={e} className="item-etiqueta" title={e}>
                  {e}
                </span>
              ))}
              {item.maldicao && <span className="item-etiqueta maldicao">Amaldiçoado</span>}
            </span>
            {gestao && (
              <button
                type="button"
                className="item-gestao"
                title={gestao.motivo ?? gestao.rotulo}
                disabled={gestao.desligado}
                onClick={gestao.aoClicar}
              >
                <Icon name={ICONE_DA_GESTAO[gestao.rotulo]} size="sm" />
                {gestao.rotulo}
              </button>
            )}
          </div>
        )}
        {gestao?.motivo && <p className="item-motivo">{gestao.motivo}</p>}
      </div>
      {children}
    </li>
  );
}
