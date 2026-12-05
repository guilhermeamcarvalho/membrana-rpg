// Entrar: artboards "01 · Entrar" e "Celular · 01 · Entrar".
import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import { tituloDaPagina } from '@membrana/shared';
import { useMe } from '../auth/sessao.tsx';
import { pedir } from '../auth/api.ts';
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
} from '../ui/index.ts';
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
} from './acesso/comum.tsx';

/** Credencial errada: lembra o limite de tentativas, como no canvas. */
const extraDaRecusa = (mensagem: string) =>
  mensagem.includes('não conferem') ? ' Depois de 5 tentativas, espere 1 minuto.' : '';

/** Erros que o login pelo Discord manda de volta em ?erro=. */
const ERROS_DO_DISCORD: Record<string, string> = {
  'estado-invalido': 'O login expirou ou veio de outra aba. Tente de novo.',
  'discord-cancelado': 'Você cancelou no Discord. Tudo bem, é só tentar de novo.',
  'discord-falhou': 'O Discord não respondeu como esperado. Tente de novo em instantes.',
  'discord-indisponivel': 'O login com Discord não está configurado neste servidor.',
  'discord-email-com-senha':
    'Já existe uma conta com o e-mail do seu Discord. Entre com o e-mail e a senha; depois, ligue o Discord no seu perfil.',
};

/**
 * "Esqueci a senha" com SMTP (4.21): manda um link de uso único, que vale 30 minutos. A resposta é
 * a mesma exista a conta ou não.
 */
function PedirLink({ emailInicial }: { emailInicial: string }) {
  const [email, setEmail] = useState(emailInicial);
  const [enviado, setEnviado] = useState<string | null>(null);
  const [falha, setFalha] = useState<Falha | null>(null);
  const envio = useEnvio(async () => {
    setFalha(null);
    try {
      await pedir('/api/auth/esqueci', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      setEnviado(email.trim());
    } catch (erro) {
      setFalha(interpretarFalha(erro));
    }
  });

  if (enviado) {
    return (
      <Note>
        Se houver uma conta com {enviado}, mandamos um link para criar uma senha nova. Ele vale por
        30 minutos e funciona uma vez só. Confira também a caixa de spam.
      </Note>
    );
  }
  const camposComErro = falha?.tipo === 'campos' ? falha.campos : {};
  return (
    <div className="col" style={{ gap: 10 }} role="group" aria-label="Recuperar a senha">
      <Field
        label="E-mail da conta"
        help="Mandamos um link para você criar uma senha nova."
        error={camposComErro['email']}
      >
        <Input
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
          }}
        />
      </Field>
      <Button
        size="sm"
        icon={<Icon name="send" size="sm" />}
        loading={envio.enviando}
        disabled={!email.trim()}
        onClick={() => void envio.enviar()}
      >
        Mandar link
      </Button>
      <AvisoDeFalha falha={falha} tentarDeNovo={() => void envio.enviar()} />
    </div>
  );
}

export function Entrar() {
  const { sessao } = useMe();
  const [params] = useSearchParams();
  const voltar = caminhoSeguro(params.get('voltar'));
  const erroDoDiscord = params.get('erro');
  const opcoes = useOpcoesDeAcesso();
  const discord = opcoes ? opcoes.discord : null;

  const [manter, setManter] = useState(true);
  const { email, setEmail, senha, setSenha, enviando, falha, enviar, camposComErro } =
    useEntrarPorEmail(manter);
  const [esqueci, setEsqueci] = useState(false);
  const primeiroCampo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = tituloDaPagina('Entrar');
    primeiroCampo.current?.focus();
  }, []);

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
      <div className="col acesso-titulo" style={{ gap: 6 }}>
        <h1 className="h1">Entrar</h1>
        <p className="muted so-pc">Bem-vindo de volta à MEMBRANA.</p>
        <p className="small muted so-cel">Uma conta serve para jogar e para mestrar.</p>
      </div>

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

      <form noValidate onSubmit={(e) => void enviar(e)}>
        <Field label="E-mail" error={camposComErro['email']}>
          <Input
            ref={primeiroCampo}
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
            }}
          />
        </Field>
        <div className="col" style={{ gap: 10 }}>
          <Field
            label="Senha"
            error={camposComErro['senha']}
            labelExtra={
              <button
                type="button"
                className="acesso-link"
                aria-expanded={esqueci}
                onClick={() => {
                  setEsqueci(!esqueci);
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
          {esqueci &&
            (opcoes?.recuperarSenha ? (
              <PedirLink emailInicial={email} />
            ) : (
              <Note>
                Peça ao mestre do seu grupo para redefinir sua senha. Ele recebe uma senha
                provisória para mandar a você.
              </Note>
            ))}
        </div>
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

      <hr className="hr so-pc" />
      <div className="rodape">
        <p>
          <span className="so-pc">Ainda não tem conta? </span>
          <span className="so-cel">Não tem conta? </span>
          <Link to={`/criar-conta${voltar === '/' ? '' : `?voltar=${encodeURIComponent(voltar)}`}`}>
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
    </TelaDeAcesso>
  );
}
