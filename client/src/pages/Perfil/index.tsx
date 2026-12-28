// Perfil (artboard "15 · Perfil e preferências"). Conta, Aparência, Dados e mesa, Som e Privacidade (4.18):
// cada preferência salva sozinha na conta e vale em todo o app. Em Privacidade, baixar os dados e
// excluir a conta (4.19).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  confirmaExclusaoDaConta,
  FUSOS_COMUNS,
  tituloDaPagina,
  type EstiloDeDados,
  type Preferencias,
} from '@membrana/shared';
import { ErroDaApi, pedir } from '../../auth/api.ts';
import { usePreferencias } from '../../auth/preferencias.ts';
import { useMe, type Usuario } from '../../auth/sessao.tsx';
import { suportaWebGL } from '../../app/preferencias.ts';
import { iniciais } from '../../casos/formatos.ts';
import { BandejaDados3d, type PedidoDado3d } from '../../dados3d/index.ts';
import {
  Avatar,
  Banner,
  Button,
  Card,
  cx,
  Die,
  Field,
  Icon,
  Input,
  Modal,
  ModoDados,
  Segmented,
  Select,
  Switch,
  useEnvio,
  useToast,
  type NomeDoIcone,
} from '../../ui/index.ts';
import { linkParaLigarDiscord, useOpcoesDeAcesso } from '../Acesso/comum.tsx';
import './perfil.css';

/** O que o servidor manda de volta em ?discord= depois de ligar a conta. */
const RESULTADO_DO_DISCORD: Record<string, { tom: 'ok' | 'err'; texto: string }> = {
  ligado: { tom: 'ok', texto: 'Discord ligado. Agora você também entra por ele.' },
  'em-uso': { tom: 'err', texto: 'Esse Discord já está ligado a outra conta.' },
};

/** O que o link do e-mail manda de volta em ?email=. */
const RESULTADO_DO_EMAIL: Record<string, { tom: 'ok' | 'err'; texto: string }> = {
  confirmado: { tom: 'ok', texto: 'E-mail confirmado. Obrigado!' },
  invalido: {
    tom: 'err',
    texto: 'Esse link de confirmação venceu ou já foi usado. Peça outro aqui embaixo.',
  },
};

const SECOES: { id: string; titulo: string; icone: NomeDoIcone }[] = [
  { id: 'conta', titulo: 'Conta', icone: 'user' },
  { id: 'aparencia', titulo: 'Aparência', icone: 'image' },
  { id: 'dados-e-mesa', titulo: 'Dados e mesa', icone: 'dice' },
  { id: 'som', titulo: 'Som', icone: 'volume' },
  { id: 'privacidade', titulo: 'Privacidade', icone: 'lock' },
];

const ESTILOS_DADOS: readonly { id: EstiloDeDados; nome: string; descricao: string }[] = [
  { id: 'classico', nome: 'Clássico', descricao: 'Sangue, osso e ouro' },
  { id: 'osso', nome: 'Osso e tinta', descricao: 'Marfim, carvão e latão' },
  { id: 'obsidiana', nome: 'Obsidiana', descricao: 'Pedra escura e brasa' },
  { id: 'membrana', nome: 'Membrana', descricao: 'Esmeralda, abismo e âmbar' },
];

const AMOSTRA_DADOS_3D: readonly PedidoDado3d[] = [
  { tipo: 'd10', valor: 8, papel: 'atributo' },
  { tipo: 'd8', valor: 6, papel: 'pericia' },
  { tipo: 'd6', valor: 4, papel: 'bonus' },
];

const mensagemDoErro = (erro: unknown) =>
  erro instanceof ErroDaApi ? erro.message : 'Sem conexão. Tente de novo.';

/** Uma linha de preferência: o que é e para que serve à esquerda, o controle à direita. */
function Linha({
  titulo,
  ajuda,
  perigo,
  children,
}: {
  titulo: string;
  ajuda?: string;
  perigo?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="row between wrapx perfil-linha">
      <div className="col perfil-linha-texto">
        <b className={perigo ? 'red' : undefined}>{titulo}</b>
        {ajuda && <span className="small muted">{ajuda}</span>}
      </div>
      {children}
    </div>
  );
}

/** Um interruptor que salva sozinho. O nome acessível é o título da linha. */
function Interruptor({
  titulo,
  ligado,
  disabled,
  aoMudar,
}: {
  titulo: string;
  ligado: boolean;
  disabled?: boolean;
  aoMudar: (ligado: boolean) => void;
}) {
  return (
    <Switch
      checked={ligado}
      disabled={disabled ?? false}
      onChange={aoMudar}
      label={<span className="sr-only">{titulo}</span>}
    />
  );
}

/* ---------- Conta ---------- */

function Conta({ usuario }: { usuario: Usuario }) {
  const { atualizarUsuario } = useMe();
  const avisos = useToast();
  const opcoes = useOpcoesDeAcesso();
  const [nome, setNome] = useState(usuario.nome);
  const [email, setEmail] = useState(usuario.email ?? '');
  const [erros, setErros] = useState<Record<string, string>>({});
  const mudou =
    nome.trim() !== usuario.nome || email.trim().toLowerCase() !== (usuario.email ?? '');

  const salvar = useEnvio(async () => {
    try {
      const { usuario: novo } = await pedir<{ usuario: Usuario }>('/api/perfil', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ...(nome.trim() !== usuario.nome && { nome }),
          ...(email.trim() && email.trim().toLowerCase() !== (usuario.email ?? '') && { email }),
        }),
      });
      atualizarUsuario(novo);
      setNome(novo.nome);
      setEmail(novo.email ?? '');
      setErros({});
      avisos.show({
        type: 'ok',
        title: 'Conta salva',
        text:
          novo.email !== usuario.email && opcoes?.confirmacaoDeEmail
            ? `Mandamos um link para confirmar ${novo.email ?? ''}.`
            : 'Seu nome e e-mail já valem em todos os casos.',
      });
    } catch (erro) {
      if (erro instanceof ErroDaApi && erro.campos) {
        setErros(erro.campos);
        return;
      }
      avisos.show({ type: 'err', title: 'Não deu para salvar', text: mensagemDoErro(erro) });
    }
  });

  const reenvio = useEnvio(async () => {
    try {
      await pedir('/api/auth/reenviar-confirmacao', { method: 'POST' });
      avisos.show({
        type: 'ok',
        title: 'Mandamos o link de novo',
        text: 'Confira a caixa de entrada (e a de spam).',
      });
    } catch (erro) {
      avisos.show({
        type: 'err',
        title: 'Não deu para mandar o e-mail',
        text: mensagemDoErro(erro),
      });
    }
  });

  return (
    <Card pad id="conta" className="col perfil-secao" aria-labelledby="perfil-conta">
      <h2 id="perfil-conta" className="h3">
        Conta
      </h2>
      <form
        className="col"
        style={{ gap: 14 }}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (mudou) void salvar.enviar();
        }}
      >
        <div className="g2">
          <Field label="Nome que aparece na mesa" error={erros['nome']}>
            <Input
              value={nome}
              maxLength={60}
              autoComplete="nickname"
              onChange={(e) => {
                setNome(e.target.value);
              }}
            />
          </Field>
          <Field label="E-mail para avisos e para entrar" error={erros['email']}>
            <Input
              type="email"
              value={email}
              autoComplete="email"
              onChange={(e) => {
                setEmail(e.target.value);
              }}
            />
          </Field>
        </div>
        <div className="row">
          <Button type="submit" size="sm" disabled={!mudou} loading={salvar.enviando}>
            Salvar nome e e-mail
          </Button>
        </div>
      </form>

      {opcoes?.confirmacaoDeEmail && usuario.email && usuario.emailConfirmado === false && (
        <Linha
          titulo="E-mail não confirmado"
          ajuda={`Mandamos um link para ${usuario.email}. Sem confirmar, o Discord com o mesmo e-mail não se liga sozinho.`}
        >
          <Button
            size="sm"
            icon={<Icon name="send" size="sm" />}
            loading={reenvio.enviando}
            onClick={() => void reenvio.enviar()}
          >
            Mandar de novo
          </Button>
        </Linha>
      )}

      {opcoes?.discord && (
        <Linha titulo="Discord" ajuda="Ligue o Discord a esta conta para entrar por ele também.">
          <a className="btn sm" href={linkParaLigarDiscord('/perfil')}>
            <Icon name="chat" size="sm" />
            Ligar ao Discord
          </a>
        </Linha>
      )}
    </Card>
  );
}

/* ---------- Preferências ---------- */

/** O fuso do aparelho, como o navegador informa ("America/Sao_Paulo"). */
function fusoDoAparelho(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return '';
  }
}

function Fuso({
  valor,
  aoMudar,
}: {
  valor: string | null;
  aoMudar: (fuso: string | null) => void;
}) {
  const aparelho = fusoDoAparelho();
  const opcoes = [...FUSOS_COMUNS];
  if (valor && !opcoes.some((f) => f.id === valor)) opcoes.push({ id: valor, nome: valor });
  return (
    <Select
      aria-label="Fuso horário"
      className="perfil-controle"
      value={valor ?? ''}
      onChange={(e) => {
        aoMudar(e.target.value || null);
      }}
    >
      <option value="">Do aparelho{aparelho ? ` (${aparelho})` : ''}</option>
      {opcoes.map((f) => (
        <option key={f.id} value={f.id}>
          {f.nome}
        </option>
      ))}
    </Select>
  );
}

/** O controle de volume: muda na hora e salva quando a pessoa para de mexer. */
function Volume({ valor, aoSalvar }: { valor: number; aoSalvar: (volume: number) => void }) {
  const [local, setLocal] = useState(valor);
  const espera = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (espera.current !== null) window.clearTimeout(espera.current);
    },
    [],
  );
  return (
    <div className="row perfil-controle" style={{ gap: 10 }}>
      <input
        type="range"
        className="grow perfil-volume"
        aria-label="Volume da trilha"
        min={0}
        max={100}
        step={5}
        value={Math.round(local * 100)}
        onChange={(e) => {
          const novo = Number(e.target.value) / 100;
          setLocal(novo);
          if (espera.current !== null) window.clearTimeout(espera.current);
          espera.current = window.setTimeout(() => {
            espera.current = null;
            aoSalvar(novo);
          }, 500);
        }}
      />
      <span className="small muted perfil-volume-valor">{Math.round(local * 100)}%</span>
    </div>
  );
}

function Preferencias() {
  const avisos = useToast();
  const { preferencias: p, salvar } = usePreferencias();
  const [previaChave, setPreviaChave] = useState(0);
  const [previaAberta, setPreviaAberta] = useState(false);
  const previaTimer = useRef<number | null>(null);
  const [webglOk] = useState(() => suportaWebGL());
  const usar3d = p.animacaoDosDados && p.dados3d;

  useEffect(
    () => () => {
      if (previaTimer.current !== null) window.clearTimeout(previaTimer.current);
    },
    [],
  );
  const mudar = (mudancas: Partial<Preferencias>) => {
    salvar(mudancas).catch((erro: unknown) => {
      avisos.show({
        type: 'err',
        title: 'Não deu para salvar a preferência',
        text: mensagemDoErro(erro),
      });
    });
  };

  return (
    <>
      <Card pad className="col perfil-secao">
        <Linha titulo="Fuso horário" ajuda="Usado na agenda e nos horários das sessões">
          <Fuso
            valor={p.fuso}
            aoMudar={(fuso) => {
              mudar({ fuso });
            }}
          />
        </Linha>
      </Card>

      <Card pad id="aparencia" className="col perfil-secao" aria-labelledby="perfil-aparencia">
        <h2 id="perfil-aparencia" className="h3">
          Aparência
        </h2>
        <Linha
          titulo="Tema"
          ajuda="Escuro, como um porão à noite, ou claro, como papel. O mapa não muda"
        >
          <div className="perfil-controle">
            <Segmented
              label="Tema"
              value={p.tema}
              options={[
                { value: 'escuro', label: 'Escuro' },
                { value: 'papel', label: 'Papel' },
              ]}
              onChange={(tema) => {
                mudar({ tema });
              }}
            />
          </div>
        </Linha>
        <div className="col perfil-bloco">
          <div className="col perfil-bloco-texto">
            <b>Estilo dos dados</b>
            <span className="small muted">
              Cor e acabamento dos dados na mesa, na ficha e nas rolagens
            </span>
          </div>
          <div className="perfil-estilos" role="group" aria-label="Estilo dos dados">
            {ESTILOS_DADOS.map((opcao) => {
              const ativo = p.estiloDados === opcao.id;
              return (
                <button
                  key={opcao.id}
                  type="button"
                  className={cx('perfil-estilo', ativo && 'on')}
                  aria-pressed={ativo}
                  data-estilo-dados={opcao.id}
                  onClick={() => {
                    if (!ativo) mudar({ estiloDados: opcao.id });
                  }}
                >
                  <span className="perfil-estilo-amostra" aria-hidden="true">
                    <Die type="d10" value={8} role="atributo" />
                    <Die type="d8" value={6} role="pericia" />
                    <Die type="d6" value={4} role="bonus" />
                  </span>
                  <span className="perfil-estilo-nome">{opcao.nome}</span>
                  <span className="small muted">{opcao.descricao}</span>
                </button>
              );
            })}
          </div>
          <div className="col perfil-previa-3d">
            <div className="row wrapx" style={{ gap: 10 }}>
              <Button
                size="sm"
                variant="secondary"
                icon={<Icon name="dice" size="sm" />}
                disabled={!webglOk}
                onClick={() => {
                  if (previaTimer.current !== null) {
                    window.clearTimeout(previaTimer.current);
                    previaTimer.current = null;
                  }
                  setPreviaAberta(true);
                  setPreviaChave((n) => n + 1);
                }}
              >
                Testar dados 3D
              </Button>
              {!webglOk && (
                <span className="small muted">
                  Seu navegador não tem WebGL ativo para mostrar os dados 3D.
                </span>
              )}
            </div>
            {previaAberta && previaChave > 0 && webglOk && (
              <BandejaDados3d
                chave={`perfil-${p.estiloDados}-${String(previaChave)}`}
                dados={AMOSTRA_DADOS_3D}
                estilo={p.estiloDados}
                modo="bandeja"
                aoTerminar={() => {
                  if (previaTimer.current !== null) window.clearTimeout(previaTimer.current);
                  previaTimer.current = window.setTimeout(() => {
                    previaTimer.current = null;
                    setPreviaAberta(false);
                  }, 3500);
                }}
              />
            )}
          </div>
        </div>
      </Card>

      <Card pad id="dados-e-mesa" className="col perfil-secao" aria-labelledby="perfil-dados">
        <h2 id="perfil-dados" className="h3">
          Dados e mesa
        </h2>
        <Linha
          titulo="Modo de dados padrão"
          ajuda="Vale para personagens novos; cada ficha pode mudar"
        >
          <div className="perfil-controle">
            <ModoDados
              value={p.modoDados}
              onChange={(modoDados) => {
                mudar({ modoDados });
              }}
            />
          </div>
        </Linha>
        <Linha
          titulo="Animação dos dados"
          ajuda="Desliga sozinha se o sistema pedir menos movimento"
        >
          <Interruptor
            titulo="Animação dos dados"
            ligado={p.animacaoDosDados}
            aoMudar={(animacaoDosDados) => {
              mudar({ animacaoDosDados });
            }}
          />
        </Linha>
        <Linha
          titulo="Dados em 3D"
          ajuda="Arremesso com física na mesa. Sem WebGL, cai para a animação simples"
        >
          <Interruptor
            titulo="Dados em 3D"
            ligado={p.dados3d}
            disabled={!p.animacaoDosDados}
            aoMudar={(dados3d) => {
              mudar({ dados3d });
            }}
          />
        </Linha>
        <Linha
          titulo="Ver dados 3D na mesa"
          ajuda="Rolagens secretas do mestre e de outros jogadores continuam ocultas"
        >
          <div className="perfil-controle">
            <Segmented
              label="Ver dados 3D na mesa"
              disabled={!usar3d}
              value={p.verDadosDosOutros}
              options={[
                { value: 'todos', label: 'Todos na mesa' },
                { value: 'meus', label: 'Só os meus' },
              ]}
              onChange={(verDadosDosOutros) => {
                mudar({ verDadosDosOutros });
              }}
            />
          </div>
        </Linha>
        <Linha titulo="Rolagem 3D no modal" ajuda="Ao rolar ataques, reações e rituais pelo modal">
          <div className="perfil-controle">
            <Segmented
              label="Rolagem 3D no modal"
              disabled={!usar3d}
              value={p.rolagemNoModal3d}
              options={[
                { value: 'mapa', label: 'Sobre o mapa' },
                { value: 'bandeja', label: 'Bandeja no modal' },
              ]}
              onChange={(rolagemNoModal3d) => {
                mudar({ rolagemNoModal3d });
              }}
            />
          </div>
        </Linha>
        <Linha
          titulo="Transição entre cenas"
          ajuda="Cartão breve com o nome do local ao trocar de cena. Desliga com menos movimento"
        >
          <Interruptor
            titulo="Transição entre cenas"
            ligado={p.transicaoDeCena}
            aoMudar={(transicaoDeCena) => {
              mudar({ transicaoDeCena });
            }}
          />
        </Linha>
        <Linha titulo="Abrir o celular direto na mesa" ajuda="Quando o mestre estiver na mesa">
          <Interruptor
            titulo="Abrir o celular direto na mesa"
            ligado={p.abrirNaMesa}
            aoMudar={(abrirNaMesa) => {
              mudar({ abrirNaMesa });
            }}
          />
        </Linha>
      </Card>

      <Card pad id="som" className="col perfil-secao" aria-labelledby="perfil-som">
        <h2 id="perfil-som" className="h3">
          Som
        </h2>
        <Linha titulo="Volume da trilha" ajuda="Só para você; o mestre controla o volume geral">
          <Volume
            valor={p.volumeDaTrilha}
            aoSalvar={(volumeDaTrilha) => {
              mudar({ volumeDaTrilha });
            }}
          />
        </Linha>
        <Linha titulo="Som dos dados e avisos">
          <Interruptor
            titulo="Som dos dados e avisos"
            ligado={p.som}
            aoMudar={(som) => {
              mudar({ som });
            }}
          />
        </Linha>
      </Card>
    </>
  );
}

/* ---------- Privacidade ---------- */

function ExcluirConta({ usuario }: { usuario: Usuario }) {
  const { recarregar } = useMe();
  const avisos = useToast();
  const [aberto, setAberto] = useState(false);
  const [digitado, setDigitado] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const confere = confirmaExclusaoDaConta(digitado, usuario.nome);
  const fechar = () => {
    setAberto(false);
    setDigitado('');
    setErro(null);
  };
  const envio = useEnvio(async () => {
    try {
      await pedir('/api/perfil', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ nome: digitado }),
      });
      fechar();
      // Sem sessão, o ExigirLogin leva para a tela de entrar.
      await recarregar();
    } catch (e) {
      if (e instanceof ErroDaApi && e.campos?.['nome']) {
        setErro(e.campos['nome']);
        return;
      }
      avisos.show({ type: 'err', title: 'Não deu para excluir a conta', text: mensagemDoErro(e) });
    }
  });

  return (
    <>
      <Button
        size="sm"
        variant="danger"
        onClick={() => {
          setAberto(true);
        }}
      >
        Excluir conta
      </Button>
      <Modal
        open={aberto}
        onClose={fechar}
        title="Excluir conta"
        footer={
          <>
            <Button variant="ghost" onClick={fechar}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              disabled={!confere}
              loading={envio.enviando}
              onClick={() => void envio.enviar()}
            >
              Excluir para sempre
            </Button>
          </>
        }
      >
        <form
          className="col"
          style={{ gap: 14 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (confere) void envio.enviar();
          }}
        >
          <p>
            Suas fichas, anotações do diário e itens somem, junto com os casos que você mestra. Nos
            casos de outros mestres, o que você disse e fez na mesa continua, sem o seu nome. Isso
            não dá para desfazer: se quiser guardar alguma coisa, baixe seus dados antes.
          </p>
          <Field label="Digite seu nome para confirmar" error={erro}>
            <Input
              value={digitado}
              autoComplete="off"
              placeholder={usuario.nome}
              onChange={(e) => {
                setDigitado(e.target.value);
                setErro(null);
              }}
            />
          </Field>
        </form>
      </Modal>
    </>
  );
}

function Privacidade({ usuario }: { usuario: Usuario }) {
  const avisos = useToast();
  const { preferencias: p, salvar } = usePreferencias();
  return (
    <Card pad id="privacidade" className="col perfil-secao" aria-labelledby="perfil-privacidade">
      <h2 id="perfil-privacidade" className="h3">
        Privacidade
      </h2>
      <Linha
        titulo="Outros jogadores podem ver minhas fichas"
        ajuda="Quando o caso deixar. O mestre sempre vê"
      >
        <Interruptor
          titulo="Outros jogadores podem ver minhas fichas"
          ligado={p.fichasVisiveis}
          aoMudar={(fichasVisiveis) => {
            salvar({ fichasVisiveis }).catch((erro: unknown) => {
              avisos.show({
                type: 'err',
                title: 'Não deu para salvar a preferência',
                text: mensagemDoErro(erro),
              });
            });
          }}
        />
      </Linha>
      <Linha titulo="Baixar meus dados" ajuda="Fichas, diários e anotações em um arquivo">
        <a className="btn sm" href="/api/perfil/dados" download>
          <Icon name="down" size="sm" />
          Baixar
        </a>
      </Linha>
      <Linha
        titulo="Excluir conta"
        perigo
        ajuda="Suas fichas somem; os casos de outros mestres mantêm o histórico"
      >
        <ExcluirConta usuario={usuario} />
      </Linha>
    </Card>
  );
}

/* ---------- Página ---------- */

export function Perfil() {
  const { sessao, sair } = useMe();
  const avisos = useToast();
  const [params] = useSearchParams();
  const resultado =
    RESULTADO_DO_DISCORD[params.get('discord') ?? ''] ??
    RESULTADO_DO_EMAIL[params.get('email') ?? ''];
  const saida = useEnvio(async () => {
    try {
      // A sessão vira anônima e o ExigirLogin leva para /entrar, sem ?voltar.
      await sair();
    } catch {
      avisos.show({ type: 'err', title: 'Não deu para sair', text: 'Tente de novo.' });
    }
  });

  useEffect(() => {
    document.title = tituloDaPagina('Perfil');
  }, []);

  if (sessao.estado !== 'logado') return null;
  const { usuario } = sessao;

  return (
    <div className="wrap col perfil">
      <section className="row wrapx perfil-topo">
        <Avatar initials={iniciais(usuario.nome)} name={usuario.nome} size="xl" />
        <div className="col grow" style={{ gap: 4 }}>
          <span className="lab">Perfil</span>
          <h1 className="h1">{usuario.nome}</h1>
          {usuario.email && <span className="muted">{usuario.email}</span>}
        </div>
        {usuario.admin && (
          <Link className="btn" to="/admin">
            <Icon name="shield" size="sm" />
            Administração
          </Link>
        )}
        <Button
          variant="ghost"
          icon={<Icon name="logout" size="sm" />}
          loading={saida.enviando}
          onClick={() => void saida.enviar()}
        >
          Sair
        </Button>
      </section>
      {resultado && <Banner tone={resultado.tom}>{resultado.texto}</Banner>}
      <div className="perfil-corpo">
        <nav className="steps perfil-secoes" aria-label="Seções do perfil">
          {SECOES.map((s) => (
            <a key={s.id} className="step" href={`#${s.id}`}>
              <span className="n">
                <Icon name={s.icone} size="sm" />
              </span>
              <b>{s.titulo}</b>
            </a>
          ))}
        </nav>
        <div className="col perfil-cartoes">
          <Conta usuario={usuario} />
          <Preferencias />
          <Privacidade usuario={usuario} />
        </div>
      </div>
    </div>
  );
}
