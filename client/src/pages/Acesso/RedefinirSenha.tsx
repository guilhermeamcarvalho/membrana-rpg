// Redefinir a senha (4.21): a página do link de "Esqueci a senha". A pessoa escolhe a senha nova,
// confirma, e já entra; as outras sessões dela deixam de valer.
import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import { senhaValida, tituloDaPagina } from '@membrana/shared';
import { pedir } from '../../auth/api.ts';
import { useMe } from '../../auth/sessao.tsx';
import { Banner, Button, Field, Icon, Marca } from '../../ui/index.ts';
import {
  AvisoDeFalha,
  CampoSenha,
  ForcaDaSenha,
  interpretarFalha,
  TelaDeAcesso,
  type Falha,
} from './comum.tsx';

export function RedefinirSenha() {
  const { sessao, recarregar } = useMe();
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [falha, setFalha] = useState<Falha | null>(null);
  const [pronta, setPronta] = useState(false);
  const primeiroCampo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = tituloDaPagina('Redefinir senha');
    primeiroCampo.current?.focus();
  }, []);

  // Terminou: a sessão nova já está aberta.
  if (pronta && sessao.estado === 'logado') return <Navigate to="/" replace />;

  const diferentes = confirmacao !== '' && confirmacao !== senha;
  const podeEnviar = token !== '' && senhaValida(senha) && confirmacao === senha;

  async function enviar(evento?: SyntheticEvent) {
    evento?.preventDefault();
    if (!podeEnviar) return;
    setEnviando(true);
    setFalha(null);
    try {
      await pedir('/api/auth/redefinir', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, senha }),
      });
      setPronta(true);
      await recarregar();
    } catch (erro) {
      setFalha(interpretarFalha(erro));
      setEnviando(false);
    }
  }

  const campos = falha?.tipo === 'campos' ? falha.campos : {};
  return (
    <TelaDeAcesso
      ambiente={
        <>
          <span className="eyebrow">Recuperar o acesso</span>
          <p className="h1">Uma chave nova para a mesma porta.</p>
          <p className="type">
            Escolha uma senha nova. Ao terminar, você já entra, e qualquer outro aparelho onde sua
            conta estava aberta vai pedir a senha de novo.
          </p>
        </>
      }
    >
      <div className="so-cel">
        <Marca />
      </div>
      <div className="col acesso-titulo" style={{ gap: 6 }}>
        <h1 className="h1">Senha nova</h1>
        <p className="muted">O link vale por 30 minutos e funciona uma vez só.</p>
      </div>

      {!token ? (
        <Banner tone="err" icon={<Icon name="alert" size="sm" />}>
          <span className="small">
            Este endereço está incompleto. Abra o link do e-mail de novo ou peça outro em “Esqueci a
            senha”.
          </span>
        </Banner>
      ) : (
        <form noValidate onSubmit={(e) => void enviar(e)}>
          <Field label="Senha nova" error={campos['senha']}>
            <CampoSenha
              ref={primeiroCampo}
              autoComplete="new-password"
              value={senha}
              onChange={(e) => {
                setSenha(e.target.value);
              }}
            />
            <ForcaDaSenha senha={senha} />
          </Field>
          <Field
            label="Repita a senha nova"
            error={diferentes ? 'As duas senhas não são iguais.' : undefined}
          >
            <CampoSenha
              autoComplete="new-password"
              value={confirmacao}
              onChange={(e) => {
                setConfirmacao(e.target.value);
              }}
            />
          </Field>
          <Button
            type="submit"
            variant="primary"
            wide
            className="grande"
            disabled={!podeEnviar}
            loading={enviando}
          >
            Salvar e entrar
          </Button>
        </form>
      )}

      <AvisoDeFalha falha={falha} tentarDeNovo={() => void enviar()} />

      <hr className="hr" />
      <p className="small muted">
        <Link to="/entrar">Voltar para entrar</Link>
      </p>
    </TelaDeAcesso>
  );
}
