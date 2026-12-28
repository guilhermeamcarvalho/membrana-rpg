// Administração do servidor (/admin): os usuários, os casos e o próprio servidor. Só quem o script
// `tornar-admin` marcou vê; para os outros, é "Página não encontrada", como no servidor.
// Daqui o administrador gera uma senha provisória, desconecta alguém e bloqueia ou desbloqueia uma
// conta. Apagar contas ou casos e mexer no que há dentro de um caso continuam fora, de propósito.
import { useEffect, useId, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  tituloDaPagina,
  type CasoNoAdmin,
  type PessoaNoAdmin,
  type SenhaProvisoriaNoAdmin,
  type SistemaNoAdmin,
} from '@membrana/shared';
import { NaoEncontrada } from '../../app/NaoEncontrada.tsx';
import { ErroDaApi, pedir } from '../../auth/api.ts';
import { useMe } from '../../auth/sessao.tsx';
import { iniciais, numeroDoCaso } from '../../casos/formatos.ts';
import {
  Async,
  Avatar,
  Button,
  Card,
  EmptyState,
  Icon,
  Input,
  Modal,
  Skeleton,
  TabPanel,
  Tabs,
  Tag,
  useCarga,
  useConfirmacao,
  useToast,
} from '../../ui/index.ts';
import {
  aparelhosEmTexto,
  atividadeDoCaso,
  backupAtrasado,
  contarPorFiltro,
  dataEHoraEmTexto,
  dataEmTexto,
  entradasEmTexto,
  filtrarPessoas,
  FILTROS_DE_PESSOAS,
  haQuanto,
  muitosAparelhos,
  porFiltro,
  tamanhoEmTexto,
  type FiltroDePessoas,
} from './formatos.ts';
import './admin.css';

type Aba = 'pessoas' | 'casos' | 'sistema';
const ABAS: readonly Aba[] = ['pessoas', 'casos', 'sistema'];

const SEMANA = 7 * 24 * 60 * 60 * 1000;

/** "3 casos" / "1 caso": o número e a palavra no plural certo. */
const quantos = (n: number, um: string, varios: string) => (
  <>
    <b>{n}</b> {n === 1 ? um : varios}
  </>
);

/** O resumo compacto no topo de cada aba: números curtos, separados por pontos. */
function Resumo({ rotulo, itens }: { rotulo: string; itens: ReactNode[] }) {
  return (
    <p className="small muted admin-resumo" role="note" aria-label={rotulo}>
      {itens.map((item, i) => (
        // A ordem dos itens é fixa em cada aba.
        <span key={i}>
          {i > 0 && <span aria-hidden="true"> · </span>}
          {item}
        </span>
      ))}
    </p>
  );
}

const esqueleto = (
  <Card pad className="col">
    <Skeleton variant="h" width="40%" />
    <Skeleton />
    <Skeleton width="70%" />
  </Card>
);

export function Admin() {
  const { sessao } = useMe();
  const admin = sessao.estado === 'logado' && sessao.usuario.admin === true;

  useEffect(() => {
    document.title = tituloDaPagina(admin ? 'Administração' : 'Página não encontrada');
  }, [admin]);

  if (!admin) return <NaoEncontrada />;
  return <Administracao euId={sessao.usuario.id} />;
}

function Administracao({ euId }: { euId: string }) {
  const [params, setParams] = useSearchParams();
  const pedida = params.get('aba');
  const aba: Aba = ABAS.find((a) => a === pedida) ?? 'pessoas';
  const idAbas = useId();

  const pessoas = useCarga('/api/admin/pessoas', (signal) =>
    pedir<{ pessoas: PessoaNoAdmin[] }>('/api/admin/pessoas', { signal }).then((r) => r.pessoas),
  );
  const casos = useCarga(aba === 'casos' ? '/api/admin/casos' : null, (signal) =>
    pedir<{ casos: CasoNoAdmin[] }>('/api/admin/casos', { signal }).then((r) => r.casos),
  );
  const sistema = useCarga(aba === 'sistema' ? '/api/admin/sistema' : null, (signal) =>
    pedir<SistemaNoAdmin>('/api/admin/sistema', { signal }),
  );

  function trocar(nova: Aba) {
    const proximos = new URLSearchParams(params);
    if (nova === 'pessoas') proximos.delete('aba');
    else proximos.set('aba', nova);
    setParams(proximos, { replace: true });
  }

  const totalDePessoas = pessoas.carga.estado === 'pronto' ? pessoas.carga.dados.length : undefined;

  return (
    <div className="wrap col admin">
      <section className="col admin-cabeca">
        <h1 className="h1">Administração</h1>
        <span className="muted">
          O servidor inteiro: os usuários, os casos e o próprio servidor.
        </span>
      </section>

      <Tabs
        idBase={idAbas}
        label="Partes da administração"
        value={aba}
        onChange={trocar}
        items={[
          {
            id: 'pessoas',
            label: 'Usuários',
            ...(totalDePessoas !== undefined && { count: totalDePessoas }),
          },
          { id: 'casos', label: 'Casos' },
          { id: 'sistema', label: 'Sistema' },
        ]}
      />
      <TabPanel idBase={idAbas} id={aba} className="col admin-aba">
        {aba === 'pessoas' && (
          <Async uso={pessoas} esqueleto={esqueleto} falha="Não deu para carregar os usuários">
            {(lista) => <Pessoas lista={lista} euId={euId} aoMudar={pessoas.recarregar} />}
          </Async>
        )}
        {aba === 'casos' && (
          <Async
            uso={casos}
            esqueleto={esqueleto}
            falha="Não deu para carregar os casos"
            vazio={{
              se: (lista) => lista.length === 0,
              mostrar: (
                <EmptyState icon={<Icon name="folder" />} title="Nenhum caso ainda">
                  Quando alguém criar um caso, ele aparece aqui.
                </EmptyState>
              ),
            }}
          >
            {(lista) => <Casos lista={lista} />}
          </Async>
        )}
        {aba === 'sistema' && (
          <Async uso={sistema} esqueleto={esqueleto} falha="Não deu para ler o estado do servidor">
            {(dados) => <Sistema dados={dados} />}
          </Async>
        )}
      </TabPanel>
    </div>
  );
}

/* ---------- Usuários ---------- */

/** O rótulo do botão: o inteiro, e um curto para quando o cartão fica estreito (o CSS escolhe). */
function Rotulo({ longo, curto }: { longo: string; curto: string }) {
  return (
    <>
      <span className="admin-acao-longo">{longo}</span>
      <span className="admin-acao-curto" aria-hidden="true">
        {curto}
      </span>
    </>
  );
}

function Pessoas({
  lista,
  euId,
  aoMudar,
}: {
  lista: PessoaNoAdmin[];
  euId: string;
  aoMudar: () => void;
}) {
  const avisos = useToast();
  const { confirmar, janela } = useConfirmacao();
  const [busca, setBusca] = useState('');
  // A ação em curso: o botão dela gira, e os outros do mesmo cartão esperam.
  const [enviando, setEnviando] = useState<{ id: string; caminho: string } | null>(null);
  const [senha, setSenha] = useState<SenhaProvisoriaNoAdmin | null>(null);
  const [filtro, setFiltro] = useState<FiltroDePessoas>('todos');
  const idBusca = useId();
  // As contas dos filtros acompanham a busca: dizem quantas aparecem ao apertar cada um.
  const achadas = filtrarPessoas(lista, busca);
  const contas = contarPorFiltro(achadas);
  const filtradas = porFiltro(achadas, filtro);
  const termo = busca.trim();
  // A hora da carga basta para o resumo e a atividade; a lista recarrega ao agir.
  const [agora] = useState(() => Date.now());

  async function agir(pessoa: PessoaNoAdmin, caminho: string, sucesso: (r: unknown) => void) {
    setEnviando({ id: pessoa.id, caminho });
    try {
      const r = await pedir<unknown>(
        `/api/admin/pessoas/${encodeURIComponent(pessoa.id)}/${caminho}`,
        {
          method: 'POST',
        },
      );
      sucesso(r);
      aoMudar();
    } catch (erro) {
      avisos.show({
        type: 'err',
        title: 'Não deu',
        text: erro instanceof ErroDaApi ? erro.message : 'Tente novamente.',
      });
    } finally {
      setEnviando(null);
    }
  }

  function redefinirSenha(p: PessoaNoAdmin) {
    confirmar({
      titulo: `Gerar uma senha provisória para ${p.nome}?`,
      mensagem:
        'A senha de agora deixa de valer, e o usuário sai de todos os aparelhos. Você manda a senha nova por um canal privado; ele troca no Perfil depois.',
      rotulo: 'Gerar senha',
      aoConfirmar: () =>
        agir(p, 'senha', (r) => {
          setSenha(r as SenhaProvisoriaNoAdmin);
        }),
    });
  }

  function encerrarSessoes(p: PessoaNoAdmin) {
    confirmar({
      titulo: `Desconectar ${p.nome} de todos os aparelhos?`,
      mensagem: 'O usuário precisa entrar de novo em cada aparelho. Nada da conta é apagado.',
      rotulo: 'Desconectar',
      aoConfirmar: () =>
        agir(p, 'sessoes/encerrar', (resposta) => {
          const r = resposta as { encerradas: number };
          avisos.show({
            type: 'ok',
            title: `${p.nome} saiu de todos os aparelhos`,
            text:
              r.encerradas === 1
                ? '1 aparelho desconectado.'
                : `${String(r.encerradas)} aparelhos desconectados.`,
          });
        }),
    });
  }

  function bloquear(p: PessoaNoAdmin) {
    confirmar({
      titulo: `Bloquear ${p.nome}?`,
      mensagem:
        'O usuário sai de todos os aparelhos e não entra mais, nem por senha nem pelo Discord. Os casos e as fichas dele ficam como estão. Dá para desbloquear depois.',
      rotulo: 'Bloquear',
      aoConfirmar: () =>
        agir(p, 'bloquear', () => {
          avisos.show({ type: 'ok', title: `Conta de ${p.nome} bloqueada` });
        }),
    });
  }

  function desbloquear(p: PessoaNoAdmin) {
    void agir(p, 'desbloquear', () => {
      avisos.show({ type: 'ok', title: `${p.nome} pode entrar de novo` });
    });
  }

  return (
    <div className="col admin-secao">
      {janela}
      <Resumo
        rotulo="Resumo dos usuários"
        itens={[
          quantos(contarPorFiltro(lista).reais, 'usuário real', 'usuários reais'),
          quantos(lista.filter((p) => p.sessoes > 0).length, 'conectado agora', 'conectados agora'),
          quantos(
            lista.filter((p) => p.ultimoAcessoEm && agora - Date.parse(p.ultimoAcessoEm) <= SEMANA)
              .length,
            'entrou nos últimos 7 dias',
            'entraram nos últimos 7 dias',
          ),
        ]}
      />
      <div className="row wrapx admin-ferramentas">
        <div className="admin-busca">
          <label htmlFor={idBusca} className="sr-only">
            Buscar usuário por nome ou e-mail
          </label>
          <Input
            id={idBusca}
            type="search"
            placeholder="Buscar por nome ou e-mail…"
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value);
            }}
          />
        </div>
        <div className="row wrapx admin-filtros" role="group" aria-label="Filtrar usuários">
          {FILTROS_DE_PESSOAS.map((f) => (
            <button
              key={f.id}
              type="button"
              className="chip"
              aria-pressed={filtro === f.id}
              onClick={() => {
                setFiltro(f.id);
              }}
            >
              {f.rotulo}
              <span className="admin-filtro-conta">{contas[f.id]}</span>
            </button>
          ))}
        </div>
      </div>
      {filtradas.length === 0 && (
        <p className="small muted" role="status">
          {termo
            ? `Nenhum usuário com “${termo}”${filtro === 'todos' ? '' : ' neste filtro'}.`
            : 'Nenhum usuário neste filtro.'}
        </p>
      )}
      <ul className="admin-lista" aria-label="Usuários">
        {filtradas.map((p) => {
          const eu = p.id === euId;
          const ocupado = enviando?.id === p.id;
          const girando = (caminho: string) => ocupado && enviando.caminho === caminho;
          // Só aparece o que vale agora: sem forma de entrar ou sem e-mail, não há senha para
          // trocar; sem aparelho conectado, não há sessão para encerrar.
          const semEntrada = p.entradas.length === 0;
          const podeSenha = !semEntrada && p.email !== null;
          const podeEncerrar = !eu && !semEntrada && p.sessoes > 0;
          const podeBloquear = !eu && !p.admin;
          const algumaAcao = podeSenha || podeEncerrar || podeBloquear;
          return (
            <li key={p.id} className="card admin-item">
              <div className="row admin-item-topo">
                <Avatar initials={iniciais(p.nome)} name={p.nome} />
                <div className="col grow" style={{ gap: 2, minWidth: 0 }}>
                  <div className="row wrapx" style={{ gap: 6 }}>
                    <b>{p.nome}</b>
                    {eu && <Tag>Você</Tag>}
                    {p.admin && <Tag tone="gold">Administrador</Tag>}
                    {p.demo && <Tag tone="blue">Demo</Tag>}
                    {p.bloqueadaEm && <Tag tone="red">Bloqueado</Tag>}
                  </div>
                  <span className="small muted admin-quebra">{p.email ?? 'Sem e-mail'}</span>
                </div>
              </div>
              <dl className="admin-dados small">
                <div>
                  <dt>Entra por</dt>
                  <dd>{entradasEmTexto(p.entradas)}</dd>
                </div>
                <div>
                  <dt>Criado em</dt>
                  <dd>{dataEmTexto(p.criadaEm)}</dd>
                </div>
                <div>
                  <dt>Último acesso</dt>
                  <dd>{p.ultimoAcessoEm ? haQuanto(p.ultimoAcessoEm) : 'Ainda não anotado'}</dd>
                </div>
                <div>
                  <dt>Casos</dt>
                  <dd>
                    Mestra {p.casos.mestre} · joga {p.casos.jogador}
                  </dd>
                </div>
                <div>
                  <dt>Conectado</dt>
                  <dd>
                    {muitosAparelhos(p.sessoes) ? (
                      <span
                        className="admin-alerta"
                        title="Muitos aparelhos: pode ser conta emprestada ou sessões esquecidas."
                      >
                        <Icon name="alert" size="sm" />
                        {aparelhosEmTexto(p.sessoes)}
                      </span>
                    ) : (
                      aparelhosEmTexto(p.sessoes)
                    )}
                  </dd>
                </div>
                {p.bloqueadaEm && (
                  <div>
                    <dt>Bloqueado em</dt>
                    <dd>{dataEHoraEmTexto(p.bloqueadaEm)}</dd>
                  </div>
                )}
              </dl>
              <div className="admin-rodape">
                {p.demo ? (
                  <p className="small muted row admin-aviso">
                    <Icon name="lock" size="sm" />
                    As contas da demo não mudam por aqui.
                  </p>
                ) : !algumaAcao ? (
                  <p className="small muted">Nenhuma ação vale para esta conta.</p>
                ) : (
                  <div className="admin-acoes">
                    {podeSenha && (
                      <Button
                        size="sm"
                        className="admin-acao"
                        icon={<Icon name="key" size="sm" />}
                        loading={girando('senha')}
                        disabled={ocupado}
                        aria-label={`Redefinir a senha de ${p.nome}`}
                        onClick={() => {
                          redefinirSenha(p);
                        }}
                      >
                        <Rotulo longo="Redefinir senha" curto="Nova senha" />
                      </Button>
                    )}
                    {podeEncerrar && (
                      <Button
                        size="sm"
                        className="admin-acao"
                        icon={<Icon name="logout" size="sm" />}
                        loading={girando('sessoes/encerrar')}
                        disabled={ocupado}
                        title={aparelhosEmTexto(p.sessoes)}
                        aria-label={`Desconectar ${p.nome} de todos os aparelhos`}
                        onClick={() => {
                          encerrarSessoes(p);
                        }}
                      >
                        Desconectar
                      </Button>
                    )}
                    {podeBloquear &&
                      (p.bloqueadaEm ? (
                        <Button
                          size="sm"
                          className="admin-acao"
                          icon={<Icon name="check" size="sm" />}
                          loading={girando('desbloquear')}
                          disabled={ocupado}
                          aria-label={`Desbloquear ${p.nome}`}
                          onClick={() => {
                            desbloquear(p);
                          }}
                        >
                          Desbloquear
                        </Button>
                      ) : (
                        <Button
                          size="sm"
                          className="admin-acao admin-acao-perigo"
                          icon={<Icon name="lock" size="sm" />}
                          loading={girando('bloquear')}
                          disabled={ocupado}
                          aria-label={`Bloquear ${p.nome}`}
                          onClick={() => {
                            bloquear(p);
                          }}
                        >
                          Bloquear
                        </Button>
                      ))}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <Modal
        open={senha !== null}
        title={senha ? `Senha provisória de ${senha.nome}` : ''}
        onClose={() => {
          setSenha(null);
        }}
        footer={
          <Button
            variant="primary"
            onClick={() => {
              setSenha(null);
            }}
          >
            Pronto
          </Button>
        }
      >
        {senha && <SenhaGerada senha={senha} />}
      </Modal>
    </div>
  );
}

function SenhaGerada({ senha }: { senha: SenhaProvisoriaNoAdmin }) {
  const avisos = useToast();
  return (
    <div className="col" style={{ gap: 10 }}>
      <p className="small">
        Mande para {senha.nome} por um canal privado. Ele entra com o e-mail <b>{senha.email}</b> e
        esta senha, e troca no Perfil depois. A senha não aparece de novo.
      </p>
      <div className="row admin-senha">
        <code aria-label="Senha provisória">{senha.senha}</code>
        <Button
          size="sm"
          icon={<Icon name="copy" size="sm" />}
          onClick={() => {
            void navigator.clipboard.writeText(senha.senha).then(
              () => {
                avisos.show({ type: 'ok', title: 'Senha copiada' });
              },
              () => {
                avisos.show({ type: 'err', title: 'Não deu para copiar: selecione e copie à mão' });
              },
            );
          }}
        >
          Copiar
        </Button>
      </div>
    </div>
  );
}

/* ---------- Casos ---------- */

function Casos({ lista }: { lista: CasoNoAdmin[] }) {
  // A hora da carga basta para o resumo e a atividade; a lista recarrega ao agir.
  const [agora] = useState(() => Date.now());
  const atividades = new Map(lista.map((c) => [c.id, atividadeDoCaso(c, agora)]));
  const comEstado = (estado: string) =>
    lista.filter((c) => atividades.get(c.id)?.estado === estado).length;
  return (
    <div className="col admin-secao">
      <Resumo
        rotulo="Resumo dos casos"
        itens={[
          quantos(lista.length, 'caso', 'casos'),
          quantos(comEstado('ativo'), 'ativo', 'ativos'),
          quantos(comEstado('encerrado'), 'encerrado', 'encerrados'),
        ]}
      />
      <ul className="admin-lista" aria-label="Casos">
        {lista.map((c) => {
          const atividade = atividades.get(c.id) ?? atividadeDoCaso(c, agora);
          return (
            <li key={c.id} className="card admin-item">
              <div className="row admin-caso-topo">
                {c.numero !== null && (
                  <span className="admin-codigo">Nº {numeroDoCaso(c.numero)}</span>
                )}
                <b className="grow admin-quebra">{c.nome}</b>
                <span className="admin-atividade" data-estado={atividade.estado}>
                  {atividade.rotulo}
                </span>
              </div>
              <dl className="admin-dados small">
                <div>
                  <dt>Mestre</dt>
                  <dd>{c.mestre ?? 'Saiu do caso'}</dd>
                </div>
                <div>
                  <dt>Jogadores</dt>
                  <dd>{c.jogadores}</dd>
                </div>
                <div>
                  <dt>Conteúdo</dt>
                  <dd className="admin-contagem">
                    <span>
                      {c.cenas} {c.cenas === 1 ? 'cena' : 'cenas'}
                    </span>{' '}
                    ·{' '}
                    <span>
                      {c.personagens} {c.personagens === 1 ? 'personagem' : 'personagens'}
                    </span>{' '}
                    ·{' '}
                    <span>
                      {c.pistas} {c.pistas === 1 ? 'pista' : 'pistas'}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt>Última sessão</dt>
                  <dd>{c.ultimaSessaoEm ? dataEmTexto(c.ultimaSessaoEm) : 'Nenhuma ainda'}</dd>
                </div>
                <div>
                  <dt>Criado em</dt>
                  <dd>{dataEmTexto(c.criadoEm)}</dd>
                </div>
                {c.encerradoEm && (
                  <div>
                    <dt>Encerrado em</dt>
                    <dd>{dataEmTexto(c.encerradoEm)}</dd>
                  </div>
                )}
              </dl>
              <div className="row admin-rodape admin-rodape-caso">
                <code className="small muted admin-id" title="Identificador do caso">
                  {c.id}
                </code>
                {c.meuPapel ? (
                  <Link
                    className="btn ghost sm"
                    to={`/casos/${encodeURIComponent(c.id)}`}
                    aria-label={`Abrir o dossiê de ${c.nome}`}
                  >
                    Abrir dossiê
                    <Icon name="next" size="sm" />
                  </Link>
                ) : (
                  <span className="small muted">Você não está neste caso</span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------- Sistema ---------- */

function Ligado({ ligado }: { ligado: boolean }) {
  return <Tag tone={ligado ? 'green' : 'ink'}>{ligado ? 'Ligado' : 'Desligado'}</Tag>;
}

function Sistema({ dados }: { dados: SistemaNoAdmin }) {
  const atrasado = backupAtrasado(dados.ultimoBackupEm);
  return (
    <div className="col admin-secao">
      <Resumo
        rotulo="Resumo do sistema"
        itens={[
          <span
            key="estado"
            className="admin-atividade"
            data-estado={atrasado ? 'alerta' : 'ativo'}
          >
            {atrasado ? 'Backup atrasado' : 'Tudo em ordem'}
          </span>,
          <>No ar {haQuanto(dados.ligadoDesde)}</>,
          dados.ultimoBackupEm ? (
            <>Último backup {haQuanto(dados.ultimoBackupEm)}</>
          ) : (
            <>Nenhum backup anotado</>
          ),
        ]}
      />
      <Card pad className="col">
        <dl className="admin-dados admin-sistema">
          <div>
            <dt>Versão no ar</dt>
            <dd>
              <code>{dados.versao}</code>
            </dd>
          </div>
          <div>
            <dt>Node</dt>
            <dd>
              <code>{dados.node}</code>
            </dd>
          </div>
          <div>
            <dt>Ligado desde</dt>
            <dd>{dataEHoraEmTexto(dados.ligadoDesde)}</dd>
          </div>
          <div>
            <dt>E-mail (SMTP)</dt>
            <dd>
              <Ligado ligado={dados.smtp} />
            </dd>
          </div>
          <div>
            <dt>Entrar pelo Discord</dt>
            <dd>
              <Ligado ligado={dados.discord} />
            </dd>
          </div>
          <div>
            <dt>Demo (/demo)</dt>
            <dd>
              <Ligado ligado={dados.demo} />
            </dd>
          </div>
          <div>
            <dt>Banco</dt>
            <dd>{tamanhoEmTexto(dados.bancoBytes)}</dd>
          </div>
          <div>
            <dt>Uploads</dt>
            <dd>
              {dados.uploads.arquivos} {dados.uploads.arquivos === 1 ? 'arquivo' : 'arquivos'} ·{' '}
              {tamanhoEmTexto(dados.uploads.bytes)}
            </dd>
          </div>
          <div>
            <dt>Último backup</dt>
            <dd className="row wrapx" style={{ gap: 6 }}>
              {dados.ultimoBackupEm ? dataEHoraEmTexto(dados.ultimoBackupEm) : 'Sem anotação'}
              {atrasado && <Tag tone="red">Atrasado: veja os logs do backup</Tag>}
            </dd>
          </div>
        </dl>
      </Card>
    </div>
  );
}
