// Perfil. Por enquanto quem entrou, o "Sair" e ligar o Discord; as preferências chegam na Fase 4.
import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { tituloDaPagina } from '@membrana/shared';
import { useMe } from '../auth/sessao.tsx';
import { iniciais } from '../casos/formatos.ts';
import { Avatar, Banner, Button, Card, Icon, useEnvio, useToast } from '../ui/index.ts';
import { ErroDaApi, pedir } from '../auth/api.ts';
import { linkParaLigarDiscord, useOpcoesDeAcesso } from './acesso/comum.tsx';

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

export function Perfil() {
  const { sessao, sair } = useMe();
  const avisos = useToast();
  const opcoes = useOpcoesDeAcesso();
  const discord = opcoes?.discord ?? null;
  const [params] = useSearchParams();
  const resultado =
    RESULTADO_DO_DISCORD[params.get('discord') ?? ''] ??
    RESULTADO_DO_EMAIL[params.get('email') ?? ''];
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
        text: erro instanceof ErroDaApi ? erro.message : 'Sem conexão. Tente de novo.',
      });
    }
  });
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
    <div className="wrap col" style={{ paddingTop: 40, paddingBottom: 64, gap: 24 }}>
      <h1 className="h1">Perfil</h1>
      {resultado && (
        <div style={{ maxWidth: 560 }}>
          <Banner tone={resultado.tom}>{resultado.texto}</Banner>
        </div>
      )}
      <Card pad className="row wrapx" style={{ maxWidth: 560 }}>
        <Avatar initials={iniciais(usuario.nome)} name={usuario.nome} size="lg" />
        <div className="grow col" style={{ gap: 2 }}>
          <b className="h3">{usuario.nome}</b>
          {usuario.email && <span className="small muted">{usuario.email}</span>}
        </div>
        <Button
          icon={<Icon name="logout" size="sm" />}
          loading={saida.enviando}
          onClick={() => void saida.enviar()}
        >
          Sair
        </Button>
      </Card>
      {opcoes?.confirmacaoDeEmail && usuario.email && usuario.emailConfirmado === false && (
        <Card pad className="row wrapx" style={{ maxWidth: 560 }}>
          <div className="grow col" style={{ gap: 2 }}>
            <b>E-mail não confirmado</b>
            <span className="small muted">
              Mandamos um link para {usuario.email} quando você criou a conta.
            </span>
          </div>
          <Button
            size="sm"
            icon={<Icon name="send" size="sm" />}
            loading={reenvio.enviando}
            onClick={() => void reenvio.enviar()}
          >
            Mandar de novo
          </Button>
        </Card>
      )}
      {discord && (
        <Card pad className="row wrapx" style={{ maxWidth: 560 }}>
          <div className="grow col" style={{ gap: 2 }}>
            <b>Discord</b>
            <span className="small muted">
              Ligue o Discord a esta conta para entrar por ele também.
            </span>
          </div>
          <a className="btn" href={linkParaLigarDiscord('/perfil')}>
            <Icon name="chat" size="sm" />
            Ligar ao Discord
          </a>
        </Card>
      )}
    </div>
  );
}
