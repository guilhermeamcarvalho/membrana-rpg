// Entrar: artboards "01 · Entrar" e "Celular · 01 · Entrar".
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import { tituloDaPagina } from '@membrana/shared';
import { useMe } from '../../auth/sessao.tsx';
import { ErroDaApi, pedir } from '../../auth/api.ts';
import {
  Banner,
  Button,
  Checkbox,
  Field,
  Icon,
  Input,
  Marca,
  Note,
  useEnvio,
} from '../../ui/index.ts';
import {
  AvisoDeFalha,
  BotaoDiscord,
  CampoSenha,
  caminhoSeguro,
  linkDoDiscord,
  Ou,
  interpretarFalha,
  TelaDeAcesso,
  type Falha,
  useOpcoesDeAcesso,
  useEntrarPorEmail,
} from './comum.tsx';

/** Credencial errada: lembra o limite de tentativas, como no canvas. */
const extraDaRecusa = (mensagem: string) =>
  mensagem.includes('não conferem') ? ' Depois de 5 tentativas, espere 1 minuto.' : '';

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Erros que o login pelo Discord manda de volta em ?erro=. */
const ERROS_DO_DISCORD: Record<string, string> = {
  'estado-invalido': 'O login expirou ou veio de outra aba. Tente de novo.',
  'discord-cancelado': 'Você cancelou no Discord. Tudo bem, é só tentar de novo.',
  'discord-falhou': 'O Discord não respondeu como esperado. Tente de novo em instantes.',
  'discord-indisponivel': 'O login com Discord não está configurado neste servidor.',
  'discord-email-com-senha':
    'Já existe uma conta com o e-mail do seu Discord. Entre com o e-mail e a senha; depois, ligue o Discord no seu perfil.',
  'conta-bloqueada': 'Esta conta está bloqueada. Fale com quem cuida do servidor.',
};

/**
 * Visualização dedicada de "Recuperar senha" (4.21): substitui o formulário de login e manda
 * um link de uso único válido por 30 minutos. Se o e-mail não tem conta, o aviso aparece no campo.
 */
function VistaRecuperarSenha({
  emailInicial,
  comSmtp,
  aoVoltar,
}: {
  emailInicial: string;
  comSmtp: boolean;
  aoVoltar: () => void;
}) {
  const [email, setEmail] = useState(emailInicial.trim());
  const [enviado, setEnviado] = useState<string | null>(null);
  const [falha, setFalha] = useState<Falha | null>(null);
  const campoEmail = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = tituloDaPagina('Recuperar senha');
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (comSmtp && !emailInicial.trim()) {
      campoEmail.current?.focus();
    }
  }, [comSmtp, emailInicial]);

  const emailLimpo = email.trim();
  const emailValido = EMAIL_VALIDO.test(emailLimpo);

  const envio = useEnvio(async () => {
    setFalha(null);
    try {
      await pedir('/api/auth/esqueci', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: emailLimpo }),
      });
      setEnviado(emailLimpo);
    } catch (erro) {
      setFalha(interpretarFalha(erro));
    }
  });

  const camposComErro = falha?.tipo === 'campos' ? falha.campos : {};

  return (
    <>
      {comSmtp && !enviado && (
        <button type="button" className="acesso-voltar" onClick={aoVoltar}>
          <Icon name="back" size="sm" />
          <span>Voltar para o login</span>
        </button>
      )}

      <div className="col acesso-titulo" style={{ gap: 6 }}>
        <h1 className="h1">Recuperar senha</h1>
        <p className="muted">
          Informe o e-mail da sua conta. Enviaremos um link para você criar uma nova senha.
        </p>
      </div>

      {!comSmtp ? (
        <div className="col" style={{ gap: 16 }}>
          <Note>
            Peça ao mestre do seu grupo para redefinir sua senha. Ele recebe uma senha provisória
            para mandar a você.
          </Note>
          <Button
            type="button"
            variant="secondary"
            wide
            className="grande"
            icon={<Icon name="back" size="sm" />}
            onClick={aoVoltar}
          >
            Voltar para o login
          </Button>
        </div>
      ) : enviado ? (
        <div className="col" style={{ gap: 16 }}>
          <Banner tone="ok">
            Link enviado para {enviado}. Verifique sua caixa de entrada e spam.
          </Banner>
          <p className="small muted">O link vale por 30 minutos e funciona uma vez só.</p>
          <Button
            type="button"
            variant="secondary"
            wide
            className="grande"
            icon={<Icon name="back" size="sm" />}
            onClick={aoVoltar}
          >
            Voltar para o login
          </Button>
        </div>
      ) : (
        <>
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (emailValido) void envio.enviar();
            }}
          >
            <Field label="E-mail da conta" error={camposComErro['email']}>
              <Input
                ref={campoEmail}
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                }}
              />
            </Field>
            <Button
              type="submit"
              variant="primary"
              wide
              className="grande"
              icon={<Icon name="send" size="sm" />}
              loading={envio.enviando}
              disabled={!emailValido}
            >
              Enviar link
            </Button>
          </form>
          <AvisoDeFalha falha={falha} tentarDeNovo={() => void envio.enviar()} />
        </>
      )}
    </>
  );
}

export function Entrar() {
  const { sessao } = useMe();
  const [params] = useSearchParams();
  const voltar = caminhoSeguro(params.get('voltar'));
  const erroDoDiscord = params.get('erro');
  const statusEmail = params.get('email');
  const opcoes = useOpcoesDeAcesso();
  const discord = opcoes ? opcoes.discord : null;

  const [manter, setManter] = useState(true);
  const { email, setEmail, senha, setSenha, enviando, falha, enviar, camposComErro } =
    useEntrarPorEmail(manter);
  const [modo, setModo] = useState<'login' | 'recuperar'>('login');
  const [reenvioLogin, setReenvioLogin] = useState<
    { estado: 'ocioso' | 'enviando' | 'enviado' } | { estado: 'erro'; mensagem: string }
  >({ estado: 'ocioso' });
  const primeiroCampo = useRef<HTMLInputElement>(null);
  const emailRef = useRef(email);

  useEffect(() => {
    emailRef.current = email;
  }, [email]);

  useEffect(() => {
    if (modo !== 'login') return;
    document.title = tituloDaPagina('Entrar');
    if (!emailRef.current.trim()) {
      primeiroCampo.current?.focus();
    }
  }, [modo]);

  function trocarModo(proximo: 'login' | 'recuperar') {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setModo(proximo);
  }

  async function reenviarDoLogin() {
    const limpo = email.trim();
    if (!limpo || reenvioLogin.estado === 'enviando') return;
    setReenvioLogin({ estado: 'enviando' });
    try {
      await pedir('/api/auth/reenviar-confirmacao', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: limpo }),
      });
      setReenvioLogin({ estado: 'enviado' });
    } catch (erro) {
      setReenvioLogin({
        estado: 'erro',
        mensagem:
          erro instanceof ErroDaApi
            ? erro.message
            : 'Não deu para reenviar o e-mail. Tente de novo.',
      });
    }
  }

  // Ao entrar, a sessão vira "logado" e este <Navigate> leva à página pedida.
  if (sessao.estado === 'logado') return <Navigate to={voltar} replace />;

  return (
    <TelaDeAcesso
      ambiente={
        <>
          <span className="eyebrow">Mesa online para investigação paranormal</span>
          <p className="h1">A porta do Estúdio B continua trancada.</p>
          <p className="type">
            Entre para voltar aos seus casos, como jogador ou como mestre. Uma conta só serve para
            os dois.
          </p>
        </>
      }
    >
      <div className="so-cel">
        <Marca />
      </div>

      {modo === 'recuperar' ? (
        <VistaRecuperarSenha
          emailInicial={email}
          comSmtp={opcoes?.recuperarSenha === true}
          aoVoltar={() => {
            trocarModo('login');
          }}
        />
      ) : (
        <>
          <div className="col acesso-titulo" style={{ gap: 6 }}>
            <h1 className="h1">Entrar</h1>
            <p className="muted so-pc">Bem-vindo de volta à MEMBRANA.</p>
            <p className="small muted so-cel">Uma conta serve para jogar e para mestrar.</p>
          </div>

          {statusEmail === 'confirmado' && (
            <Banner tone="ok">E-mail confirmado! Agora você já pode entrar na sua conta.</Banner>
          )}
          {statusEmail === 'invalido' && (
            <Banner tone="err">
              Este link de confirmação é inválido ou expirou. Tente entrar para pedir um novo link.
            </Banner>
          )}

          {erroDoDiscord && (
            <Banner tone="err">
              {ERROS_DO_DISCORD[erroDoDiscord] ?? 'Não deu para entrar. Tente de novo.'}
            </Banner>
          )}

          {discord !== false && (
            <>
              <BotaoDiscord href={linkDoDiscord(manter, voltar)}>Entrar com Discord</BotaoDiscord>
              <Ou />
            </>
          )}

          <form
            noValidate
            onSubmit={(e) => {
              setReenvioLogin({ estado: 'ocioso' });
              void enviar(e);
            }}
          >
            <Field label="E-mail" error={camposComErro['email']}>
              <Input
                ref={primeiroCampo}
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setReenvioLogin({ estado: 'ocioso' });
                }}
              />
            </Field>
            <Field
              label="Senha"
              error={camposComErro['senha']}
              labelExtra={
                <button
                  type="button"
                  className="acesso-link"
                  onClick={() => {
                    trocarModo('recuperar');
                  }}
                >
                  <span className="so-pc">Esqueci a senha</span>
                  <span className="so-cel">Esqueci</span>
                </button>
              }
            >
              <CampoSenha
                autoComplete="current-password"
                value={senha}
                onChange={(e) => {
                  setSenha(e.target.value);
                }}
              />
            </Field>
            <div className="so-pc">
              <Checkbox
                label="Manter conectado neste aparelho"
                checked={manter}
                onChange={(e) => {
                  setManter(e.target.checked);
                }}
              />
            </div>
            <Button type="submit" variant="primary" wide loading={enviando} className="grande">
              Entrar
            </Button>
          </form>

          <AvisoDeFalha falha={falha} tentarDeNovo={() => void enviar()} extra={extraDaRecusa} />

          {falha?.tipo === 'recusa' && falha.codigo === 'EMAIL_NAO_CONFIRMADO' && (
            <div className="col" style={{ gap: 8 }}>
              <Button
                type="button"
                variant="secondary"
                wide
                loading={reenvioLogin.estado === 'enviando'}
                disabled={!email.trim() || reenvioLogin.estado === 'enviado'}
                onClick={() => {
                  void reenviarDoLogin();
                }}
              >
                Reenviar e-mail de confirmação
              </Button>
              {reenvioLogin.estado === 'enviado' && (
                <Note>
                  Enviamos um novo link de confirmação para {email.trim()}. Confira a caixa de
                  entrada e o spam.
                </Note>
              )}
              {reenvioLogin.estado === 'erro' && (
                <Banner tone="err">{reenvioLogin.mensagem}</Banner>
              )}
            </div>
          )}

          <hr className="hr so-pc" />
          <div className="rodape">
            <p>
              <span className="so-pc">Ainda não tem conta? </span>
              <span className="so-cel">Não tem conta? </span>
              <Link
                to={`/criar-conta${voltar === '/' ? '' : `?voltar=${encodeURIComponent(voltar)}`}`}
              >
                Criar conta
              </Link>
            </p>
            <p className="small muted">
              <span className="so-pc">Recebeu um convite? Abra o link do convite ou </span>
              <span className="so-cel">Tem convite? </span>
              <Link to="/convite">
                <span className="so-pc">digite o código</span>
                <span className="so-cel">Digite o código</span>
              </Link>
              <span className="so-pc">.</span>
            </p>
            {opcoes?.demo && (
              <p className="small muted">
                Quer testar com contas prontas? <Link to="/demo">Abrir modo demo</Link>.
              </p>
            )}
          </div>
        </>
      )}
    </TelaDeAcesso>
  );
}
