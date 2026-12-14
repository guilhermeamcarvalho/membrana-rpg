// O mini-Escudo do mestre na mesa (tecla E, issue 246): uma gaveta compacta para usar no meio da
// cena. Três abas: Cena (as ameaças em acordeão, com o PV à mão e a rolagem secreta, e os relógios
// numa linha), Itens (os do Escudo, para entregar a um personagem) e Pistas (as da cena, com a
// visibilidade para os jogadores num toque). O Escudo completo abre numa aba nova pelo cabeçalho.
import { useId, useState } from 'react';
import type {
  BlocoDoEscudo,
  ComandoDaMesa,
  FichaDeAmeaca,
  NotasDoEscudo,
  PersonagemNaMesa,
  PistaNaMesa,
  RelogioDoEscudo,
  RespostaDoComando,
} from '@membrana/shared';
import { ErroDaApi, pedir } from '../auth/api.ts';
import { linkDaCampanha } from '../casos/formatos.ts';
import { RoladorDeAmeaca } from '../pages/Escudo/Ameacas.tsx';
import { MostradorDoRelogio } from '../pages/Escudo/Relogio.tsx';
import {
  Async,
  Button,
  cx,
  Icon,
  Select,
  Skeleton,
  TabPanel,
  Tabs,
  useCarga,
  useToast,
} from '../ui/index.ts';
import { useCombateDaMesa } from './CombateDaMesa.tsx';
import { useDadosDoMestre } from './dadosDoMestre.ts';
import { EntregarDoEscudo } from './EntregarDoEscudo.tsx';
import { GavetaDaMesa } from './MolduraDaGaveta.tsx';
import { CHAVE_POSICAO_DO_ESCUDO } from './posicaoDaGaveta.ts';

type Enviar = (comando: ComandoDaMesa) => Promise<RespostaDoComando>;
type AbaDoEscudo = 'cena' | 'itens' | 'pistas';

export interface MiniEscudoProps {
  campanhaId: string;
  personagens: readonly PersonagemNaMesa[];
  /** A versão de cada ficha, para a entrega de itens reler a ficha que mudou. */
  versoes: Readonly<Record<string, number>>;
  /** As pistas da cena (só as do mestre, com a nota). */
  pistas: readonly PistaNaMesa[];
  enviar: Enviar;
  aoFechar: () => void;
  /** A ficha rápida da ameaça, na mesma gaveta. */
  aoAbrirAmeaca: (ameacaId: string) => void;
  /** A aba Itens do painel da mesa, com os itens de cada personagem. */
  aoAbrirItens: () => void;
  /** Mostra a pista no mapa. */
  aoAbrirPista?: (pistaId: string) => void;
}

export function MiniEscudo(props: MiniEscudoProps) {
  const idAbas = useId();
  const [aba, setAba] = useState<AbaDoEscudo>('cena');
  // O PV contado fora do combate fica aqui, para sobreviver à troca de aba.
  const [pvFora, setPvFora] = useState<Readonly<Record<string, number>>>({});

  return (
    <GavetaDaMesa
      titulo="Escudo"
      compacta
      lembrarPosicaoEm={CHAVE_POSICAO_DO_ESCUDO}
      aoFechar={props.aoFechar}
      acoes={
        <a
          className="mesa-gaveta-link"
          href={linkDaCampanha(props.campanhaId, 'escudo')}
          target="_blank"
          rel="noreferrer"
          title="Abrir o Escudo completo numa aba nova"
        >
          Completo
          <Icon name="externo" size="sm" />
        </a>
      }
      abas={
        <Tabs
          idBase={idAbas}
          label="Escudo"
          dense
          value={aba}
          onChange={setAba}
          items={[
            { id: 'cena', label: 'Cena' },
            { id: 'itens', label: 'Itens' },
            { id: 'pistas', label: 'Pistas' },
          ]}
        />
      }
    >
      <TabPanel idBase={idAbas} id={aba} className="col mini-escudo">
        {aba === 'cena' ? (
          <CenaDoEscudo {...props} pvFora={pvFora} aoContarPv={setPvFora} />
        ) : aba === 'itens' ? (
          <ItensDoEscudo {...props} />
        ) : (
          <PistasDaCena {...props} />
        )}
      </TabPanel>
    </GavetaDaMesa>
  );
}

/* ---------- Cena: ameaças e relógios ---------- */

function CenaDoEscudo({
  campanhaId,
  enviar,
  aoAbrirAmeaca,
  pvFora,
  aoContarPv,
}: MiniEscudoProps & {
  pvFora: Readonly<Record<string, number>>;
  aoContarPv: (mudar: (atual: Readonly<Record<string, number>>) => Record<string, number>) => void;
}) {
  const url = `/api/campanhas/${encodeURIComponent(campanhaId)}/escudo/notas`;
  const uso = useCarga(url, (signal) =>
    pedir<{ notas: NotasDoEscudo }>(url, { signal }).then((r) => r.notas),
  );
  return (
    <Async
      uso={uso}
      falha="O Escudo não abriu."
      esqueleto={
        <div className="col">
          <Skeleton />
          <Skeleton width="60%" />
        </div>
      }
    >
      {(notas) => (
        <>
          <AmeacasDaCena
            ameacas={notas.ameacas}
            enviar={enviar}
            aoAbrirAmeaca={aoAbrirAmeaca}
            pvFora={pvFora}
            aoContarPv={aoContarPv}
          />
          <RelogiosDaCena url={url} inicial={notas.relogios} />
        </>
      )}
    </Async>
  );
}

const atributosDaAmeaca = (ficha: FichaDeAmeaca) =>
  `FÍS ${ficha.fisico} · MEN ${ficha.mente} · EMO ${ficha.emocao}`;

function AmeacasDaCena({
  ameacas,
  enviar,
  aoAbrirAmeaca,
  pvFora,
  aoContarPv,
}: {
  ameacas: readonly BlocoDoEscudo[];
  enviar: Enviar;
  aoAbrirAmeaca: (ameacaId: string) => void;
  pvFora: Readonly<Record<string, number>>;
  aoContarPv: (mudar: (atual: Readonly<Record<string, number>>) => Record<string, number>) => void;
}) {
  const idBase = useId();
  const avisos = useToast();
  const combate = useCombateDaMesa();
  const [modo] = useDadosDoMestre();
  // Acordeão: uma aberta por vez, para a gaveta não crescer.
  const [aberta, setAberta] = useState<string | null>(null);

  async function ajustar(participanteId: string, passo: 1 | -1) {
    const r = await enviar({
      type: passo < 0 ? 'combat.applyDamage' : 'combat.applyHeal',
      participanteId,
      valor: 1,
      tipo: 'pv',
    });
    if (!r.ok) avisos.show({ type: 'err', title: 'Não deu para mexer no PV', text: r.motivo });
  }

  return (
    <section aria-label="Ameaças e NPCs" className="col mini-escudo-secao">
      <h3 className="lab">Ameaças e NPCs ({ameacas.length})</h3>
      {ameacas.length === 0 && <p className="small muted">Nenhuma ameaça anotada no Escudo.</p>}
      {ameacas.map((a) => {
        const { ficha } = a;
        const estaAberta = aberta === a.id;
        const idDetalhe = `${idBase}-${a.id}`;
        // No combate, o PV é o do participante que veio desta ameaça; fora dele, conta-se aqui.
        const participante = combate?.ativo
          ? combate.participantes.find((p) => p.ameacaId === a.id && p.pvMax !== undefined)
          : undefined;
        const pvMax = participante?.pvMax ?? ficha?.pvMax ?? 0;
        const pv = participante ? (participante.pv ?? pvMax) : (pvFora[a.id] ?? pvMax);
        function mudarPv(passo: 1 | -1) {
          if (participante) {
            void ajustar(participante.id, passo);
            return;
          }
          aoContarPv((atual) => ({
            ...atual,
            [a.id]: Math.min(pvMax, Math.max(0, pv + passo)),
          }));
        }
        return (
          <div key={a.id} className={cx('mini-escudo-ameaca', estaAberta && 'aberta')}>
            <div className="mini-escudo-linha">
              <button
                type="button"
                className={cx('mini-escudo-nome', !ficha && 'muted')}
                aria-expanded={estaAberta}
                aria-controls={idDetalhe}
                onClick={() => {
                  setAberta(estaAberta ? null : a.id);
                }}
              >
                {a.titulo}
              </button>
              {ficha && (
                <>
                  <span
                    className="mini-escudo-passos"
                    role="group"
                    aria-label={`PV de ${a.titulo}`}
                  >
                    <button
                      type="button"
                      aria-label={`Tirar 1 PV de ${a.titulo}`}
                      disabled={pv <= 0}
                      onClick={() => {
                        mudarPv(-1);
                      }}
                    >
                      −
                    </button>
                    <span className="mini-escudo-pv">{`PV ${String(pv)}/${String(pvMax)}`}</span>
                    <button
                      type="button"
                      aria-label={`Curar 1 PV de ${a.titulo}`}
                      disabled={pv >= pvMax}
                      onClick={() => {
                        mudarPv(1);
                      }}
                    >
                      +
                    </button>
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="mini-escudo-dado"
                    icon={<Icon name="dice" size="sm" />}
                    aria-label={`Rolar ${a.titulo}`}
                    title={`Rolar ${a.titulo} em segredo`}
                    onClick={() => {
                      setAberta(a.id);
                    }}
                  />
                </>
              )}
            </div>
            {estaAberta && (
              <div id={idDetalhe} className="col mini-escudo-detalhe">
                {ficha ? (
                  <>
                    <span className="small">{atributosDaAmeaca(ficha)}</span>
                    {a.texto && <p className="small muted mini-escudo-nota">{a.texto}</p>}
                    <RoladorDeAmeaca nome={a.titulo} ficha={ficha} fisico={modo === 'fisico'} />
                    <Button
                      size="sm"
                      variant="ghost"
                      className="mini-escudo-ficha"
                      onClick={() => {
                        aoAbrirAmeaca(a.id);
                      }}
                    >
                      Ficha completa
                    </Button>
                  </>
                ) : (
                  <>
                    {a.texto && <p className="small muted mini-escudo-nota">{a.texto}</p>}
                    <p className="small muted">
                      Sem ficha de combate: monte no Escudo completo para rolar e pôr no combate.
                    </p>
                  </>
                )}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}

function RelogiosDaCena({ url, inicial }: { url: string; inicial: RelogioDoEscudo[] }) {
  const avisos = useToast();
  const [relogios, setRelogios] = useState(inicial);

  /**
   * Avança ou recua um relógio. Lê as notas de novo antes de gravar: o mestre pode ter mexido no
   * Escudo em outra aba, e a gravação manda as notas inteiras.
   */
  async function mover(relogio: RelogioDoEscudo, passo: 1 | -1) {
    const preenchidos = Math.min(relogio.segmentos, Math.max(0, relogio.preenchidos + passo));
    if (preenchidos === relogio.preenchidos) return;
    const antes = relogios;
    const trocar = (lista: RelogioDoEscudo[]) =>
      lista.map((r) => (r.id === relogio.id ? { ...r, preenchidos } : r));
    setRelogios(trocar);
    try {
      const { notas } = await pedir<{ notas: NotasDoEscudo }>(url);
      const proximas = { ...notas, relogios: trocar(notas.relogios) };
      await pedir(url, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(proximas),
      });
      setRelogios(proximas.relogios);
    } catch (erro) {
      setRelogios(antes);
      avisos.show({
        type: 'err',
        title: 'Não deu para mexer no relógio',
        text: erro instanceof ErroDaApi ? erro.message : 'Tente novamente.',
      });
    }
  }

  return (
    <section aria-label="Relógios" className="col mini-escudo-secao">
      <h3 className="lab">Relógios ({relogios.length})</h3>
      {relogios.length === 0 && <p className="small muted">Nenhum relógio no Escudo.</p>}
      {relogios.map((r) => (
        <div
          key={r.id}
          className="mini-escudo-relogio"
          role="group"
          aria-label={`Relógio ${r.titulo}`}
        >
          <MostradorDoRelogio
            segmentos={r.segmentos}
            preenchidos={r.preenchidos}
            titulo={r.titulo}
          />
          <span className="mini-escudo-relogio-titulo">{r.titulo}</span>
          <span className="small muted">{`${String(r.preenchidos)}/${String(r.segmentos)}`}</span>
          <span className="mini-escudo-passos">
            <button
              type="button"
              aria-label={`Recuar ${r.titulo}`}
              disabled={r.preenchidos === 0}
              onClick={() => void mover(r, -1)}
            >
              −
            </button>
            <button
              type="button"
              aria-label={`Avançar ${r.titulo}`}
              disabled={r.preenchidos === r.segmentos}
              onClick={() => void mover(r, 1)}
            >
              +
            </button>
          </span>
        </div>
      ))}
    </section>
  );
}

/* ---------- Itens ---------- */

function ItensDoEscudo({ personagens, versoes, aoAbrirItens }: MiniEscudoProps) {
  const [escolhido, setEscolhido] = useState<string | null>(null);
  // O escolhido pode ter saído do caso: volta ao primeiro.
  const id = personagens.find((p) => p.id === escolhido)?.id ?? personagens[0]?.id ?? null;
  return (
    <div className="col mini-escudo-secao">
      {id ? (
        <>
          <Select
            aria-label="Entregar para qual personagem"
            value={id}
            onChange={(e) => {
              setEscolhido(e.target.value);
            }}
          >
            {personagens.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
              </option>
            ))}
          </Select>
          <EntregarDoEscudo key={id} personagemId={id} versao={versoes[id] ?? 0} />
        </>
      ) : (
        <p className="small muted">
          Quando o grupo escolher os personagens deste caso, dá para entregar itens a eles aqui.
        </p>
      )}
      <Button
        size="sm"
        variant="ghost"
        icon={<Icon name="layers" size="sm" />}
        onClick={aoAbrirItens}
      >
        Itens dos personagens
      </Button>
    </div>
  );
}

/* ---------- Pistas ---------- */

function PistasDaCena({ pistas, enviar, aoAbrirPista }: MiniEscudoProps) {
  const avisos = useToast();

  async function alternar(pista: PistaNaMesa) {
    const r = await enviar({ type: 'clue.update', pistaId: pista.id, visivel: !pista.visivel });
    if (!r.ok)
      avisos.show({ type: 'err', title: 'Não deu para atualizar a pista', text: r.motivo });
  }

  if (pistas.length === 0) return <p className="small muted">Nenhuma pista nesta cena.</p>;
  return (
    <ul className="col mini-escudo-secao mini-escudo-pistas">
      {pistas.map((p) => (
        <li key={p.id} className="mini-escudo-linha">
          {aoAbrirPista ? (
            <button
              type="button"
              className="mini-escudo-nome"
              title="Mostrar no mapa"
              onClick={() => {
                aoAbrirPista(p.id);
              }}
            >
              {p.titulo}
            </button>
          ) : (
            <span className="mini-escudo-nome">{p.titulo}</span>
          )}
          <Button
            size="sm"
            variant="ghost"
            className={cx('mini-escudo-olho', p.visivel && 'on')}
            icon={<Icon name={p.visivel ? 'eye' : 'eyeoff'} size="sm" />}
            aria-pressed={p.visivel}
            aria-label={`Visível para os jogadores: ${p.titulo}`}
            title={p.visivel ? 'Esconder dos jogadores' : 'Mostrar aos jogadores'}
            onClick={() => void alternar(p)}
          />
        </li>
      ))}
    </ul>
  );
}
