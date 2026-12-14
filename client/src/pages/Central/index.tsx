// Central: artboards "02 · Central", "17 · Central carregando" e "Celular · 02".
// O caso em andamento, os convites, a agenda e a lista curta de casos e de sobreviventes.
// Cada bloco carrega e falha sozinho: se a agenda cair, o resto da página continua de pé.
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import {
  tituloDaPagina,
  urlDoArquivo,
  type CampanhaNaLista,
  type ConvitePublico,
  type PersonagemNaLista,
} from '@membrana/shared';
import { ErroDaApi, pedir } from '../../auth/api.ts';
import { usePreferencias } from '../../auth/preferencias.ts';
import { useMe } from '../../auth/sessao.tsx';
import { useCelular } from '../../mesa/celular/useCelular.ts';
import {
  PAPEL,
  agendaEmTexto,
  casoParaContinuar,
  etiquetaDoSistema,
  hora,
  iniciais,
  linkDaCampanha,
  linkDoDossie,
  mesaAbertaHa,
  numeroDoCaso,
  quandoCurto,
  sessaoFutura,
} from '../../casos/formatos.ts';
import { FaixaDaCapa, urlDaCapa } from '../../casos/Capa.tsx';
import { esquecerConvitePendente, useConvitesPendentes } from '../../convites/pendentes.ts';
import { DesdeAUltimaSessao } from '../DesdeAUltimaSessao.tsx';
import {
  NOME_DO_PERFIL,
  TOM_DO_PERFIL,
  linkDaFicha,
  linkDeCriar,
  primeiroNome,
} from '../../personagens/formatos.ts';
import {
  Async,
  Avatar,
  Button,
  Card,
  Chip,
  EmptyState,
  Icon,
  ResourceBar,
  Skeleton,
  Tag,
  useCarga,
  useEnvio,
  useToast,
  type UsoDaCarga,
} from '../../ui/index.ts';
import { opcoesDoFuso, partesNoFuso } from '../../app/preferencias.ts';
import './central.css';
import { linkDoArquivo } from '../../conteudo/link.ts';

type Casos = UsoDaCarga<CampanhaNaLista[]>;

function saudacao(agora: Date): string {
  const h = partesNoFuso(agora).horas;
  if (h >= 5 && h < 12) return 'Bom dia';
  if (h >= 12 && h < 18) return 'Boa tarde';
  return 'Boa noite';
}

/** Uma frase inquietante por dia, sob a saudação. Só ambientação: muda à meia-noite. */
const SUSSURROS = [
  'A Membrana está fina esta noite.',
  'O rádio voltou a chiar às 3h17.',
  'Alguém mexeu nos arquivos enquanto você dormia.',
  'Conte as portas da sua casa. Agora conte de novo.',
  'Não olhe para o corredor por muito tempo.',
  'A foto do grupo tem uma pessoa a mais.',
  'O telefone tocou. Ninguém estava do outro lado.',
];

function sussurro(agora: Date): string {
  const dia = Math.floor(agora.getTime() / 86_400_000);
  return SUSSURROS[dia % SUSSURROS.length] ?? '';
}

/** "Quinta, 19 nov". */
function hoje(agora: Date): string {
  const dia = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', ...opcoesDoFuso() })
    .format(agora)
    .split('-')[0];
  const mes = new Intl.DateTimeFormat('pt-BR', { month: 'short', ...opcoesDoFuso() })
    .format(agora)
    .replace('.', '');
  return `${(dia ?? '').charAt(0).toUpperCase()}${(dia ?? '').slice(1)}, ${String(partesNoFuso(agora).dia)} ${mes}`;
}

/* ---------- Continuar investigação ---------- */

function ContinuarInvestigacao({
  caso,
  meu,
}: {
  caso: CampanhaNaLista;
  /** O personagem que a pessoa usa neste caso, se for jogador e já tiver escolhido. */
  meu: PersonagemNaLista | null;
}) {
  const papel = PAPEL[caso.papel];
  const mestra = caso.papel === 'mestre';
  const sessao = sessaoFutura(caso);
  const { jogadores, sessoes, online } = caso.contagens;
  const nomeDoMeu = meu ? primeiroNome(meu.ficha.nome) || meu.ficha.nome : null;
  const imagemDoMeu = meu ? (meu.tokenImg ?? meu.foto) : null;
  return (
    <article className="card hl central-continuar" aria-labelledby="continuar-titulo">
      <div className="card-b">
        <div className="row between wrapx">
          <div className="row wrapx">
            <Tag tone="red">Continuar investigação</Tag>
            <Tag tone={papel.tom}>{papel.voce}</Tag>
            {sessoes > 0 && <Tag>Sessão {sessoes}</Tag>}
          </div>
          {caso.mesaAbertaDesde && (
            <Chip status="online">{mesaAbertaHa(caso.mesaAbertaDesde)}</Chip>
          )}
        </div>
        <h2 id="continuar-titulo" className="h1 central-continuar-titulo">
          {caso.nome}
        </h2>
        {caso.gancho && <p className="type central-gancho">{caso.gancho}</p>}
        <div className="row wrapx" style={{ gap: 24 }}>
          {!mestra && caso.mestre && (
            <div className="col" style={{ gap: 6 }}>
              <span className="lab">Mestre</span>
              <b>{caso.mestre.nome}</b>
            </div>
          )}
          {meu && (
            <div className="col" style={{ gap: 6 }}>
              <span className="lab">Seu personagem</span>
              <div className="row" style={{ gap: 10 }}>
                <Avatar
                  initials={iniciais(meu.ficha.nome) || '?'}
                  name={meu.ficha.nome}
                  tone={TOM_DO_PERFIL[meu.ficha.perfil]}
                  src={imagemDoMeu ? urlDoArquivo(imagemDoMeu) : undefined}
                />
                <div className="col" style={{ gap: 0 }}>
                  <b>{meu.ficha.nome}</b>
                  <span className="small muted">
                    {NOME_DO_PERFIL[meu.ficha.perfil]} · PV {meu.ficha.pv}/{meu.ficha.pvMax} · PD{' '}
                    {meu.ficha.pd}/{meu.ficha.pdMax}
                  </span>
                </div>
              </div>
            </div>
          )}
          <div className="col" style={{ gap: 6 }}>
            <span className="lab">
              Grupo
              {caso.mesaAbertaDesde && ` · ${String(online)} de ${String(jogadores + 1)} na mesa`}
            </span>
            <b>
              {jogadores === 0
                ? 'Nenhum jogador ainda'
                : `${String(jogadores)} ${jogadores === 1 ? 'jogador' : 'jogadores'}`}
            </b>
          </div>
          <div className="col" style={{ gap: 6 }}>
            <span className="lab">Próxima sessão</span>
            <b>
              {sessao
                ? quandoCurto(sessao)
                : caso.agenda
                  ? agendaEmTexto(caso.agenda)
                  : 'A combinar'}
            </b>
          </div>
        </div>
        <div className="row wrapx">
          <Link className="btn red central-mesa" to={linkDaCampanha(caso.id, 'mesa')}>
            <Icon name="map" />
            {mestra ? 'Abrir mesa' : 'Entrar na mesa'}
          </Link>
          {mestra ? (
            <Link className="btn" to={linkDaCampanha(caso.id, 'escudo')}>
              <Icon name="shield" size="sm" />
              Escudo
            </Link>
          ) : (
            <Link className="btn" to={linkDaCampanha(caso.id, 'ficha')}>
              <Icon name="user" size="sm" />
              {nomeDoMeu ? `Ficha de ${nomeDoMeu}` : 'Ficha'}
            </Link>
          )}
          <Link className="btn ghost" to={linkDoDossie(caso.id)}>
            <Icon name="folder" size="sm" />
            Dossiê do caso
          </Link>
        </div>
      </div>
    </article>
  );
}

function EsqueletoDoInicio() {
  return (
    <div className="col" style={{ gap: 24 }}>
      <div className="card col" style={{ padding: 28, gap: 18 }}>
        <div className="row">
          <Skeleton width="180px" />
          <Skeleton width="120px" />
        </div>
        <Skeleton variant="h" width="70%" />
        <Skeleton width="60%" />
        <Skeleton width="40%" />
      </div>
      <div className="g3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="card central-caso">
            <Skeleton width="40%" />
            <Skeleton variant="h" />
            <Skeleton width="60%" />
          </div>
        ))}
      </div>
    </div>
  );
}

function SemCasos() {
  return (
    <Card pad>
      <EmptyState
        icon={<Icon name="folder" size="xl" />}
        title="Nenhum caso ainda"
        action={
          <div className="row wrapx" style={{ justifyContent: 'center' }}>
            <Link className="btn red" to="/casos/novo">
              <Icon name="plus" size="sm" />
              Abrir novo caso
            </Link>
            <Link className="btn" to="/convite">
              <Icon name="key" size="sm" />
              Entrar com código
            </Link>
          </div>
        }
      >
        Abra um caso como mestre ou entre num pelo convite que o mestre mandou.
      </EmptyState>
    </Card>
  );
}

function CartaoDoCaso({ caso }: { caso: CampanhaNaLista }) {
  const papel = PAPEL[caso.papel];
  const sessao = sessaoFutura(caso);
  const { jogadores, sessoes, pistas } = caso.contagens;
  const detalhes = [
    `${String(jogadores)} ${jogadores === 1 ? 'jogador' : 'jogadores'}`,
    sessoes > 0 && `${String(sessoes)} ${sessoes === 1 ? 'sessão' : 'sessões'}`,
    pistas > 0 && `${String(pistas)} ${pistas === 1 ? 'pista' : 'pistas'}`,
    sessao && quandoCurto(sessao),
    caso.situacao === 'encerrado' && 'encerrado',
  ].filter(Boolean);
  return (
    <Link className="card central-caso" to={linkDoDossie(caso.id)}>
      {caso.capa && <FaixaDaCapa url={urlDaCapa(caso.capa)} className="central-caso-capa" />}
      <div className="row between">
        <span className={`lab ${papel.tom}`}>
          Nº {numeroDoCaso(caso.numero)} · {papel.rotulo}
        </span>
        <Tag>{etiquetaDoSistema(caso.sistema)}</Tag>
      </div>
      <b className="h3">{caso.nome}</b>
      <span className="small muted">{detalhes.join(' · ')}</span>
    </Link>
  );
}

function Inicio({
  casos,
  personagens,
}: {
  casos: Casos;
  personagens: UsoDaCarga<PersonagemNaLista[]>;
}) {
  return (
    <Async
      uso={casos}
      falha="Os seus casos não carregaram."
      esqueleto={<EsqueletoDoInicio />}
      vazio={{ se: (lista) => lista.length === 0, mostrar: <SemCasos /> }}
    >
      {(lista) => {
        const continuar = casoParaContinuar(lista);
        return (
          <>
            {continuar ? (
              <ContinuarInvestigacao
                caso={continuar}
                meu={
                  personagens.carga.estado === 'pronto'
                    ? (personagens.carga.dados.find(
                        (p) => p.emUso && p.campanha?.id === continuar.id,
                      ) ?? null)
                    : null
                }
              />
            ) : (
              <Card pad>
                <EmptyState
                  icon={<Icon name="folder" size="xl" />}
                  title="Nenhum caso em curso"
                  action={
                    <Link className="btn red" to="/casos/novo">
                      <Icon name="plus" size="sm" />
                      Abrir novo caso
                    </Link>
                  }
                >
                  Todos os seus casos foram encerrados.
                </EmptyState>
              </Card>
            )}
            <section aria-labelledby="seus-casos">
              <div className="sect-h">
                <h2 id="seus-casos" className="h3">
                  Seus casos
                </h2>
                <Link className="btn ghost sm" to="/casos">
                  Ver todos
                </Link>
              </div>
              <div className="g3">
                {lista.slice(0, 3).map((caso) => (
                  <CartaoDoCaso key={caso.id} caso={caso} />
                ))}
              </div>
            </section>
          </>
        );
      }}
    </Async>
  );
}

/* ---------- Sobreviventes ---------- */

function CartaoDoSobrevivente({ p }: { p: PersonagemNaLista }) {
  const { ficha, campanha } = p;
  const imagem = p.tokenImg ?? p.foto;
  const nome = primeiroNome(ficha.nome) || ficha.nome;
  return (
    <Link className="card central-sobrevivente" to={linkDaFicha(p.id)}>
      <div className="row">
        <Avatar
          initials={iniciais(ficha.nome) || '?'}
          name={ficha.nome}
          tone={TOM_DO_PERFIL[ficha.perfil]}
          src={imagem ? urlDoArquivo(imagem) : undefined}
        />
        <div className="grow col" style={{ gap: 2, minWidth: 0 }}>
          <div className="row between">
            <b className="h3 central-sobrevivente-nome">{nome}</b>
            {p.emUso && campanha && !campanha.encerrado && <Tag tone="green">Em uso</Tag>}
          </div>
          <span className="small muted">
            {NOME_DO_PERFIL[ficha.perfil]} · {campanha ? campanha.nome : 'Sem caso'}
          </span>
        </div>
      </div>
      <ResourceBar kind="pv" value={ficha.pv} max={ficha.pvMax} />
      <ResourceBar kind="pd" value={ficha.pd} max={ficha.pdMax} />
    </Link>
  );
}

function Sobreviventes({ personagens }: { personagens: UsoDaCarga<PersonagemNaLista[]> }) {
  return (
    <section aria-labelledby="sobreviventes">
      <div className="sect-h">
        <h2 id="sobreviventes" className="h3">
          Seus sobreviventes
        </h2>
        <Link className="btn ghost sm" to="/personagens">
          Ver todos
        </Link>
      </div>
      <Async
        uso={personagens}
        falha="Os seus sobreviventes não carregaram."
        esqueleto={
          <div className="g3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="card central-caso">
                <Skeleton width="40%" />
                <Skeleton variant="h" />
                <Skeleton width="60%" />
              </div>
            ))}
          </div>
        }
        vazio={{
          se: (lista) => lista.length === 0,
          mostrar: (
            <Card pad>
              <EmptyState
                icon={<Icon name="users" size="xl" />}
                title="Nenhum sobrevivente ainda"
                action={
                  <Link className="btn" to={linkDeCriar()}>
                    <Icon name="plus" size="sm" />
                    Criar personagem
                  </Link>
                }
              >
                Os personagens que você criar aparecem aqui, com PV e PD.
              </EmptyState>
            </Card>
          ),
        }}
      >
        {(lista) => (
          <div className="g3">
            {[...lista]
              .sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm))
              .slice(0, 3)
              .map((p) => (
                <CartaoDoSobrevivente key={p.id} p={p} />
              ))}
          </div>
        )}
      </Async>
    </section>
  );
}

/* ---------- Convites ---------- */

/** Confere cada código guardado. Os que não valem mais (sumiram, expiraram, já entrou) somem da lista. */
async function conferirConvites(codigos: readonly string[], signal: AbortSignal) {
  const respostas = await Promise.allSettled(
    codigos.map((c) => pedir<{ convite: ConvitePublico }>(`/api/convites/${c}`, { signal })),
  );
  const validos: ConvitePublico[] = [];
  let falha: unknown = null;
  respostas.forEach((r, i) => {
    const codigo = codigos[i] ?? '';
    if (r.status === 'rejected') {
      if (r.reason instanceof ErroDaApi && r.reason.status === 404) esquecerConvitePendente(codigo);
      else falha ??= r.reason;
      return;
    }
    const { convite } = r.value;
    if (convite.estado === 'valido' && convite.jaParticipa !== true) validos.push(convite);
    else esquecerConvitePendente(codigo);
  });
  // Só falha o bloco se nenhum convite pôde ser conferido.
  if (falha !== null && validos.length === 0) {
    throw falha instanceof Error ? falha : new Error('Os convites não carregaram.');
  }
  return validos;
}

function ConviteNaLista({ convite, aoEntrar }: { convite: ConvitePublico; aoEntrar: () => void }) {
  const avisos = useToast();
  const aceite = useEnvio(async () => {
    try {
      await pedir(`/api/convites/${convite.codigo}/aceitar`, { method: 'POST' });
      esquecerConvitePendente(convite.codigo);
      avisos.show({ type: 'ok', title: 'Você entrou no caso', text: convite.campanha.nome });
      aoEntrar();
    } catch (erro) {
      if (erro instanceof ErroDaApi && erro.codigo === 'JA_PARTICIPA') {
        esquecerConvitePendente(convite.codigo);
        aoEntrar();
        return;
      }
      avisos.show({
        type: 'err',
        title: 'Não deu para aceitar o convite',
        text: erro instanceof ErroDaApi ? erro.message : 'Sem conexão. Tente de novo.',
      });
    }
  });
  const vagas = `${String(convite.vagasRestantes)} ${convite.vagasRestantes === 1 ? 'vaga' : 'vagas'}`;
  const detalhes = [
    convite.mestre.nome,
    convite.proximaSessao && quandoCurto(convite.proximaSessao),
    vagas,
  ].filter(Boolean);
  return (
    <li className="li central-convite">
      <div>
        <b>{convite.campanha.nome}</b>
        <div className="small muted">{detalhes.join(' · ')}</div>
      </div>
      {convite.campanha.gancho && <p className="type small">“{convite.campanha.gancho}”</p>}
      <div className="row">
        <Button
          variant="primary"
          size="sm"
          icon={<Icon name="check" size="sm" />}
          loading={aceite.enviando}
          onClick={() => void aceite.enviar()}
        >
          Aceitar
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={aceite.enviando}
          onClick={() => {
            esquecerConvitePendente(convite.codigo);
            avisos.show({ type: 'info', title: 'Convite recusado', text: convite.campanha.nome });
          }}
        >
          Recusar
        </Button>
      </div>
    </li>
  );
}

function ConvitesPendentes({ aoEntrar }: { aoEntrar: () => void }) {
  const codigos = useConvitesPendentes();
  const uso = useCarga(codigos.join(','), (signal) => conferirConvites(codigos, signal));
  const pronto = uso.carga.estado === 'pronto' ? uso.carga.dados : null;
  return (
    <section id="convites" className="card" aria-labelledby="convites-titulo">
      <div className="card-h">
        <h2 id="convites-titulo" className="lab">
          Convites
        </h2>
        {pronto && pronto.length > 0 && (
          <span className="cnt new">
            {pronto.length}
            <span className="sr-only"> esperando resposta</span>
          </span>
        )}
      </div>
      <div className="card-b">
        <Async
          uso={uso}
          falha="Os convites não carregaram."
          esqueleto={
            <div className="col">
              <Skeleton variant="h" />
              <Skeleton width="70%" />
            </div>
          }
          vazio={{
            se: (lista) => lista.length === 0,
            mostrar: (
              <div className="col" style={{ gap: 10 }}>
                <p className="small muted">Nenhum convite esperando resposta.</p>
                <div>
                  <Link className="btn sm" to="/convite">
                    <Icon name="key" size="sm" />
                    Entrar com código
                  </Link>
                </div>
              </div>
            ),
          }}
        >
          {(lista) => (
            <ul className="list lista-no-cartao">
              {lista.map((convite) => (
                <ConviteNaLista key={convite.codigo} convite={convite} aoEntrar={aoEntrar} />
              ))}
            </ul>
          )}
        </Async>
      </div>
    </section>
  );
}

/* ---------- Agenda ---------- */

/** Para quem chega: os guias do Arquivo que ensinam a jogar e a mestrar, do zero. */
function PrimeirosPassos() {
  const navigate = useNavigate();
  const avisos = useToast();
  const [criando, setCriando] = useState(false);

  async function praticarComoMestre() {
    setCriando(true);
    try {
      const { campanhaId } = await pedir<{ campanhaId: string }>('/api/treino', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ papel: 'mestre' }),
      });
      void navigate(`/campanhas/${campanhaId}/mesa`);
    } catch (erro) {
      setCriando(false);
      avisos.show({
        type: 'err',
        title: 'Não deu para abrir o treino',
        text: erro instanceof ErroDaApi ? erro.message : 'Confira a conexão e tente de novo.',
      });
    }
  }

  return (
    <section className="card" aria-labelledby="primeiros-passos-titulo">
      <div className="card-h">
        <h2 id="primeiros-passos-titulo" className="lab">
          Primeiros passos
        </h2>
        <Icon name="book" size="sm" />
      </div>
      <div className="card-b col" style={{ gap: 10 }}>
        <p className="small muted">
          Nunca jogou, ou é novo no Membrana? Os guias explicam o jogo e mostram onde fica cada
          coisa.
        </p>
        <div className="row wrapx" style={{ gap: 8 }}>
          <Link className="btn sm" to={linkDoArquivo('como-jogar')}>
            <Icon name="user" size="sm" />
            Como jogar
          </Link>
          <Link className="btn sm" to={linkDoArquivo('como-mestrar')}>
            <Icon name="shield" size="sm" />
            Como mestrar
          </Link>
        </div>
        <p className="small muted">
          Quer mestrar? Treine por conta própria num caso pequeno e pronto: a mesa mostra o que
          fazer, passo a passo, e explica o porquê.
        </p>
        <Button
          size="sm"
          variant="primary"
          icon={<Icon name="target" size="sm" />}
          loading={criando}
          onClick={() => void praticarComoMestre()}
        >
          Praticar como mestre
        </Button>
      </div>
    </section>
  );
}

function Agenda({ casos }: { casos: Casos }) {
  return (
    <section className="card" aria-labelledby="agenda-titulo">
      <div className="card-h">
        <h2 id="agenda-titulo" className="lab">
          Agenda
        </h2>
        <Icon name="cal" size="sm" />
      </div>
      <div className="card-b">
        <Async
          uso={casos}
          falha="A agenda não carregou."
          esqueleto={
            <div className="col">
              <Skeleton variant="h" />
              <Skeleton variant="h" />
            </div>
          }
        >
          {(lista) => {
            const marcadas = lista
              .filter((c) => c.situacao === 'em-curso' && sessaoFutura(c) !== null)
              .sort((a, b) => (a.proximaSessao ?? '').localeCompare(b.proximaSessao ?? ''));
            if (marcadas.length === 0) {
              return <p className="small muted">Nenhuma sessão marcada.</p>;
            }
            return (
              <ul className="list lista-no-cartao">
                {marcadas.map((caso) => {
                  const d = new Date(caso.proximaSessao ?? '');
                  const dia = new Intl.DateTimeFormat('pt-BR', {
                    weekday: 'long',
                    ...opcoesDoFuso(),
                  })
                    .format(d)
                    .split('-')[0];
                  const mes = new Intl.DateTimeFormat('pt-BR', {
                    month: 'short',
                    ...opcoesDoFuso(),
                  })
                    .format(d)
                    .replace('.', '');
                  return (
                    <li key={caso.id} className="li">
                      <div className="col central-dia">
                        <b className="h3">{partesNoFuso(d).dia}</b>
                        <span className="lab">{mes}</span>
                      </div>
                      <div className="grow">
                        <b>
                          {caso.nome} · sessão {caso.contagens.sessoes + 1}
                        </b>
                        <div className="small muted">
                          {(dia ?? '').charAt(0).toUpperCase()}
                          {(dia ?? '').slice(1)} · {hora(d)} ·{' '}
                          {caso.papel === 'mestre' ? (
                            <span className="gold">você mestra</span>
                          ) : (
                            'jogador'
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            );
          }}
        </Async>
      </div>
    </section>
  );
}

/* ---------- Página ---------- */

const ABRIU_NA_MESA = 'membrana.abriu-na-mesa';

/** O caso cuja mesa está aberta agora (a aberta há menos tempo, se houver mais de uma). */
export function mesaAbertaAgora(casos: readonly CampanhaNaLista[]): CampanhaNaLista | null {
  let escolhido: CampanhaNaLista | null = null;
  for (const caso of casos) {
    if (caso.situacao !== 'em-curso' || !caso.mesaAbertaDesde) continue;
    if (!escolhido || caso.mesaAbertaDesde > (escolhido.mesaAbertaDesde ?? '')) escolhido = caso;
  }
  return escolhido;
}

/**
 * "Abrir o celular direto na mesa" (Perfil, 4.18): no celular, com o mestre na mesa, a Central
 * leva até ela. Uma vez por aba: voltar para a Central depois não leva de novo.
 */
function useAbrirNaMesa(casos: UsoDaCarga<CampanhaNaLista[]>) {
  const { preferencias } = usePreferencias();
  const celular = useCelular();
  const navegar = useNavigate();
  const aberta = casos.carga.estado === 'pronto' ? mesaAbertaAgora(casos.carga.dados) : null;
  const ligado = preferencias.abrirNaMesa && celular;
  useEffect(() => {
    if (!ligado || !aberta) return;
    try {
      if (sessionStorage.getItem(ABRIU_NA_MESA)) return;
      sessionStorage.setItem(ABRIU_NA_MESA, '1');
    } catch {
      // Sem armazenamento: melhor não levar sempre.
      return;
    }
    void navegar(linkDaCampanha(aberta.id, 'mesa'));
  }, [ligado, aberta, navegar]);
}

export function Central() {
  const { sessao, sair } = useMe();
  const avisos = useToast();
  const local = useLocation();
  const saida = useEnvio(async () => {
    try {
      await sair();
    } catch {
      avisos.show({ type: 'err', title: 'Não deu para sair', text: 'Tente de novo.' });
    }
  });
  const casos = useCarga('/api/campanhas', (signal) =>
    pedir<{ campanhas: CampanhaNaLista[] }>('/api/campanhas', { signal }).then((r) => r.campanhas),
  );
  const personagens = useCarga('/api/me/personagens', (signal) =>
    pedir<{ personagens: PersonagemNaLista[] }>('/api/me/personagens', { signal }).then(
      (r) => r.personagens,
    ),
  );
  useAbrirNaMesa(casos);

  useEffect(() => {
    document.title = tituloDaPagina('Central');
  }, []);

  // "Ver convites", das notificações, leva até o bloco.
  useEffect(() => {
    if (local.hash === '#convites') document.getElementById('convites')?.scrollIntoView();
  }, [local.hash]);

  if (sessao.estado !== 'logado') return null;
  const agora = new Date();

  return (
    <div className="wrap col central">
      <section className="row between wrapx" style={{ alignItems: 'flex-end' }}>
        <div className="col" style={{ gap: 6 }}>
          <span className="lab">{hoje(agora)}</span>
          <h1 className="h1">
            {saudacao(agora)}, <span className="red">{sessao.usuario.nome}</span>.
          </h1>
          <p className="sussurro">{sussurro(agora)}</p>
        </div>
        <div className="row wrapx">
          <Link className="btn" to={linkDeCriar()}>
            <Icon name="user" size="sm" />
            Criar personagem
          </Link>
          <Link className="btn red" to="/casos/novo">
            <Icon name="plus" size="sm" />
            Abrir novo caso
          </Link>
          <Button
            variant="ghost"
            icon={<Icon name="logout" size="sm" />}
            loading={saida.enviando}
            onClick={() => void saida.enviar()}
          >
            Sair
          </Button>
        </div>
      </section>

      <div className="split">
        <div className="main col" style={{ gap: 24 }}>
          <Inicio casos={casos} personagens={personagens} />
          <Sobreviventes personagens={personagens} />
        </div>
        <aside
          className="side col"
          style={{ gap: 24 }}
          aria-label="Convites, agenda, o que houve na última sessão e os primeiros passos"
        >
          <ConvitesPendentes aoEntrar={casos.recarregar} />
          <Agenda casos={casos} />
          <DesdeAUltimaSessao />
          <PrimeirosPassos />
        </aside>
      </div>
    </div>
  );
}
