// Administração do servidor (/admin): as pessoas, os casos e o próprio servidor. Só quem o script
// `tornar-admin` marcou vê; para os outros, é "Página não encontrada", como no servidor.
// Daqui o administrador gera uma senha provisória, desconecta alguém e bloqueia ou desbloqueia uma
// conta. Apagar contas ou casos e mexer no que há dentro de um caso continuam fora, de propósito.
import { useEffect, useId, useState } from 'react';
import { useSearchParams } from 'react-router';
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
  backupAtrasado,
  dataEHoraEmTexto,
  dataEmTexto,
  entradasEmTexto,
  filtrarPessoas,
  haQuanto,
  tamanhoEmTexto,
} from './formatos.ts';
import './admin.css';

type Aba = 'pessoas' | 'casos' | 'sistema';
const ABAS: readonly Aba[] = ['pessoas', 'casos', 'sistema'];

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
          O servidor inteiro: as pessoas, os casos e o próprio servidor.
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
            label: 'Pessoas',
            ...(totalDePessoas !== undefined && { count: totalDePessoas }),
          },
          { id: 'casos', label: 'Casos' },
          { id: 'sistema', label: 'Sistema' },
        ]}
      />
      <TabPanel idBase={idAbas} id={aba} className="col admin-aba">
        {aba === 'pessoas' && (
          <Async uso={pessoas} esqueleto={esqueleto} falha="Não deu para carregar as pessoas">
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

/* ---------- Pessoas ---------- */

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
  const [enviando, setEnviando] = useState<string | null>(null);
  const [senha, setSenha] = useState<SenhaProvisoriaNoAdmin | null>(null);
  const idBusca = useId();
  const filtradas = filtrarPessoas(lista, busca);

  async function agir(pessoa: PessoaNoAdmin, caminho: string, sucesso: (r: unknown) => void) {
    setEnviando(pessoa.id);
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
        'A senha de agora deixa de valer, e a pessoa sai de todos os aparelhos. Você manda a senha nova por um canal privado; ela troca no Perfil depois.',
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
      mensagem: 'A pessoa precisa entrar de novo em cada aparelho. Nada da conta é apagado.',
      rotulo: 'Desconectar',
      aoConfirmar: () =>
        agir(p, 'sessoes/encerrar', (resposta) => {
          const r = resposta as { encerradas: number };
          avisos.show({
            type: 'ok',
            title: `${p.nome} foi desconectada`,
            text:
              r.encerradas === 1 ? '1 aparelho saiu.' : `${String(r.encerradas)} aparelhos saíram.`,
          });
        }),
    });
  }

  function bloquear(p: PessoaNoAdmin) {
    confirmar({
      titulo: `Bloquear ${p.nome}?`,
      mensagem:
        'A pessoa sai de todos os aparelhos e não entra mais, nem por senha nem pelo Discord. Os casos e as fichas dela ficam como estão. Dá para desbloquear depois.',
      rotulo: 'Bloquear',
      aoConfirmar: () =>
        agir(p, 'bloquear', () => {
          avisos.show({ type: 'ok', title: `${p.nome} está bloqueada` });
        }),
    });
  }

  function desbloquear(p: PessoaNoAdmin) {
    void agir(p, 'desbloquear', () => {
      avisos.show({ type: 'ok', title: `${p.nome} pode entrar de novo` });
    });
  }

  return (
    <div className="col" style={{ gap: 12 }}>
      {janela}
      <div className="admin-busca">
        <label htmlFor={idBusca} className="sr-only">
          Buscar pessoa por nome ou e-mail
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
      {filtradas.length === 0 && (
        <p className="small muted" role="status">
          Ninguém com “{busca.trim()}”.
        </p>
      )}
      <ul className="admin-lista" aria-label="Pessoas">
        {filtradas.map((p) => {
          const eu = p.id === euId;
          const ocupado = enviando === p.id;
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
                    {p.bloqueadaEm && <Tag tone="red">Bloqueada</Tag>}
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
                  <dt>Criada em</dt>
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
                  <dt>Conectada</dt>
                  <dd>
                    {p.sessoes === 0
                      ? 'Em nenhum aparelho'
                      : p.sessoes === 1
                        ? 'Em 1 aparelho'
                        : `Em ${String(p.sessoes)} aparelhos`}
                  </dd>
                </div>
                {p.bloqueadaEm && (
                  <div>
                    <dt>Bloqueada em</dt>
                    <dd>{dataEHoraEmTexto(p.bloqueadaEm)}</dd>
                  </div>
                )}
              </dl>
              {p.demo ? (
                <p className="small muted">As contas da demo não mudam por aqui.</p>
              ) : (
                <div className="row wrapx admin-acoes">
                  <Button
                    size="sm"
                    icon={<Icon name="key" size="sm" />}
                    disabled={ocupado || !p.email}
                    title={
                      !p.email ? 'Só entra pelo Discord: não há senha para trocar.' : undefined
                    }
                    aria-label={`Redefinir a senha de ${p.nome}`}
                    onClick={() => {
                      redefinirSenha(p);
                    }}
                  >
                    Redefinir senha
                  </Button>
                  {!eu && (
                    <Button
                      size="sm"
                      icon={<Icon name="logout" size="sm" />}
                      disabled={ocupado || p.sessoes === 0}
                      aria-label={`Encerrar as sessões de ${p.nome}`}
                      onClick={() => {
                        encerrarSessoes(p);
                      }}
                    >
                      Encerrar sessões
                    </Button>
                  )}
                  {!eu &&
                    !p.admin &&
                    (p.bloqueadaEm ? (
                      <Button
                        size="sm"
                        icon={<Icon name="lock" size="sm" />}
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
                        variant="ghost"
                        className="btn-excluir"
                        icon={<Icon name="lock" size="sm" />}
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
        Mande para {senha.nome} por um canal privado. Ela entra com o e-mail <b>{senha.email}</b> e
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
  return (
    <ul className="admin-lista" aria-label="Casos">
      {lista.map((c) => (
        <li key={c.id} className="card admin-item">
          <div className="row wrapx" style={{ gap: 6 }}>
            {c.numero !== null && <span className="small muted">{numeroDoCaso(c.numero)}</span>}
            <b>{c.nome}</b>
            {c.encerradoEm && <Tag>Encerrado</Tag>}
            {c.demo && <Tag tone="blue">Demo</Tag>}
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
              <dd>
                {c.cenas} {c.cenas === 1 ? 'cena' : 'cenas'} · {c.personagens}{' '}
                {c.personagens === 1 ? 'personagem' : 'personagens'} · {c.pistas}{' '}
                {c.pistas === 1 ? 'pista' : 'pistas'}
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
          </dl>
        </li>
      ))}
    </ul>
  );
}

/* ---------- Sistema ---------- */

function Ligado({ ligado }: { ligado: boolean }) {
  return <Tag tone={ligado ? 'green' : 'ink'}>{ligado ? 'Ligado' : 'Desligado'}</Tag>;
}

function Sistema({ dados }: { dados: SistemaNoAdmin }) {
  const atrasado = backupAtrasado(dados.ultimoBackupEm);
  return (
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
  );
}
